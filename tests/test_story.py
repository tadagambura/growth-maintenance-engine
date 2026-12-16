"""Story pipeline: episode loading, narration budget guard, timeline, phrase cues, parts, sound."""
import json
from pathlib import Path

import numpy as np
import pytest

from gme import soundlab, story

EP = Path(__file__).resolve().parents[1] / "story" / "episodes" / "ep001-night-shift-president"


def _ep(tmp_path, scenes, shorts=()):
    d = tmp_path / "ep"
    d.mkdir()
    (d / "episode.json").write_text(json.dumps({"id": "t1", "slug": "t", "title": "T", "scenes": scenes, "shorts": list(shorts)}))
    (d / "scenes.js").write_text("// staging")
    return story.load_episode(d)


def test_the_pilot_splits_into_parts_that_tell_the_whole_story_in_order(tmp_path):
    ep = story.load_episode(EP)
    plan = story.timeline(ep, story.narrate(ep, tmp_path / "cache", dry=True))
    assert 360 <= plan["total"] <= 720          # a 6-12 minute episode, even from estimates
    cut = story.parts(plan)
    assert cut[0]["start"] == 0 and [p["part"] for p in cut] == list(range(1, cut[0]["of"] + 1)) and 4 <= len(cut) <= 7
    assert all(a["end"] == b["start"] for a, b in zip(cut, cut[1:]))          # nothing skipped, nothing twice
    assert all(35 <= p["end"] - p["start"] <= 110 for p in cut)
    assert " ".join(story.part_text(plan, p) for p in cut) == " ".join(ln.text for ln in story.lines_of(ep))
    words = [(s["start"] + a, s["start"] + b) for s in plan["scenes"] for _, a, b in s["words"]]
    assert not any(a < p["end"] < b for p in cut for a, b in words)           # never cut through a word


def test_every_scene_has_a_known_music_mood():
    ep = story.load_episode(EP)
    assert {s.get("music", "night") for s in ep["scenes"]} <= set(soundlab.MOODS)


def test_duplicate_scene_ids_are_rejected(tmp_path):
    with pytest.raises(story.StoryError):
        _ep(tmp_path, [{"id": "a", "name": "A"}, {"id": "a", "name": "B"}])


def test_missing_staging_is_rejected(tmp_path):
    d = tmp_path / "ep"
    d.mkdir()
    (d / "episode.json").write_text(json.dumps({"id": "x", "scenes": []}))
    with pytest.raises(story.StoryError):
        story.load_episode(d)


def test_timeline_places_lines_with_lead_gap_tail_and_minimum(tmp_path):
    ep = _ep(tmp_path, [{"id": "a", "name": "A", "lead": 1.0, "tail": 0.5, "lines": [{"text": "one two", "gap": 0.4}, {"text": "three"}]},
                        {"id": "b", "name": "B", "min": 6, "lines": []}])
    spoken = [{"scene": "a", "index": 0, "gap": 0.4, "audio": None, "text": "one two", "duration": 1.0, "words": [["one", 0.1, 0.4], ["two", 0.5, 0.9]]},
              {"scene": "a", "index": 1, "gap": 0.35, "audio": None, "text": "three", "duration": 0.6, "words": [["three", 0.0, 0.5]]}]
    plan = story.timeline(ep, spoken)
    a, b = plan["scenes"]
    assert [ln["start"] for ln in a["lines"]] == [1.0, 2.4]
    assert a["dur"] == pytest.approx(1.0 + 1.0 + 0.4 + 0.6 + 0.5)
    assert b["start"] == pytest.approx(a["dur"]) and b["dur"] == 6
    assert a["words"][2] == ["three", 2.4, 2.9]


def test_find_phrase_ignores_case_and_punctuation():
    words = [["You", 0, 0.2], ["are", 0.2, 0.4], ["the", 0.4, 0.5], ["President,", 0.5, 1.0], ["now.", 1.0, 1.3]]
    assert story.find_phrase(words, "the president now") == (0.4, 1.3)
    assert story.find_phrase(words, "prime minister") is None


def test_line_cache_key_changes_with_text_and_voice():
    v = {"voice_id": "x", "stability": 0.4}
    assert story._line_key("hi", v) == story._line_key("hi", dict(v))
    assert story._line_key("hi", v) != story._line_key("hi!", v)
    assert story._line_key("hi", v) != story._line_key("hi", {**v, "stability": 0.5})


class _Sub:
    def __init__(self, limit, used):
        self.character_limit, self.character_count = limit, used


class _Client:
    def __init__(self, limit, used):
        sub = _Sub(limit, used)
        self.user = type("U", (), {"subscription": type("S", (), {"get": staticmethod(lambda: sub)})()})()


def test_narration_refuses_to_eat_the_daily_engine_reserve(tmp_path):
    ep = _ep(tmp_path, [{"id": "a", "name": "A", "lines": [{"text": "x" * 500}]}])
    with pytest.raises(story.StoryError, match="kept for the daily engine"):
        story.narrate(ep, tmp_path / "cache", client=_Client(10_000, 10_000 - story.RESERVE_CHARS - 100))


def test_dry_narration_spends_nothing(tmp_path):
    ep = _ep(tmp_path, [{"id": "a", "name": "A", "lines": [{"text": "Hello there. You are late."}]}])
    out = story.narrate(ep, tmp_path / "cache", dry=True)
    assert out[0]["audio"] is None and out[0]["duration"] > 1 and len(out[0]["words"]) == 5
    assert not list((tmp_path / "cache").iterdir())


def test_every_sound_cue_in_the_pilot_has_a_recipe():
    import re
    names = set()
    for f in EP.glob("scenes*.js"):
        names |= set(re.findall(r'K\.sfx\("([a-z_]+)"', f.read_text()))
    assert names and names <= set(soundlab.NAMES)


def test_effects_are_deterministic_and_bounded():
    cues = [{"name": "thunder", "t": 0.5}, {"name": "rain", "t": 0, "dur": 3}, {"name": "nope", "t": 1}]
    a = soundlab.effects(cues, 4.0)
    b = soundlab.effects(cues, 4.0)
    assert np.array_equal(a, b)
    assert np.abs(a).max() <= 0.9 + 1e-9 and np.abs(a).max() > 0.05
    assert soundlab.effects.missing == ["nope"]


def test_score_follows_the_plan_length():
    plan = {"episode": "t", "total": 6.0, "scenes": [{"id": "a", "music": "hope", "start": 0, "dur": 3}, {"id": "b", "music": "action", "start": 3, "dur": 3}]}
    s = soundlab.score(plan)
    assert len(s) == int(7.0 * soundlab.SR)
    assert np.abs(s[: int(5.5 * soundlab.SR)]).max() > 0.05
    assert np.abs(s[int(6.0 * soundlab.SR):]).max() == 0


def test_ambience_beds_are_split_from_spot_effects():
    cues = [{"name": "rain", "t": 0, "dur": 3}, {"name": "thunder", "t": 0.5}]
    beds = soundlab.effects(cues, 4.0, beds=True)
    spots = soundlab.effects(cues, 4.0, beds=False)
    assert np.abs(beds).max() > 0 and np.abs(spots).max() > 0
    assert np.abs(beds).max() < np.abs(spots).max()      # rain sits under the story
