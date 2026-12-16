import json
from datetime import date, datetime, timezone
from pathlib import Path
from types import SimpleNamespace

import pytest

from gme import story, story_auto, story_writer as sw
from gme.budget import BudgetGuard, Ledger, Policy
from gme.config import load_all
from gme.queue import Queue

ROOT = Path(__file__).resolve().parents[1]
MODELS = json.loads((ROOT / "configs/models.json").read_text())
SERIES = json.loads((ROOT / "story/series.json").read_text())
NOW = datetime(2026, 12, 17, 8, 0, tzinfo=timezone.utc)          # a Thursday


def sentence(i, j):
    names = "alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo lima".split()
    return (f"You open door {names[i]} {names[j]} and your hands shake a little. The man at the desk looks up at you, then at the clock, "
            "and says nothing at all for a very long time.")


def script(**over):
    scenes = [{"name": f"Scene {i}", "set": "office", "music": "night",
               "lines": [{"text": sentence(i, j), "gap": 0.4} for j in range(3)]} for i in range(12)]
    return {"title": "The Last Locksmith", "genre": "heist comedy", "logline": "You open a door.", "ending": "All is well.", "thread": "A key.",
            "new_characters": [{"id": "ida", "name": "Ida", "role": "a locksmith", "colour": "#7a2f5a", "accessories": ["bob", "glasses"]}],
            "scenes": scenes, **over}


class FakeModel:
    def __init__(self, *answers):
        self.answers, self.spent, self.asked = list(answers), 0.0, []

    def ask(self, system, content, schema, **kw):
        self.asked.append((system, content))
        return self.answers.pop(0)


OK = {"safe": True, "follows_second_person": True, "makes_sense": True, "problems": []}
HOOKED = 6                              # how many parts the test script makes
HOOKS = {"hooks": ["You have one minute."] * HOOKED}


def raw_stage(ep):
    return {"scenes": [{"scene": s["id"], "rain": False,
                        "cast": [{"who": "kaos", "x": 0, "face": "right", "expr": "neutral", "hold": "pizza", "on_scooter": False},
                                 {"who": "ida", "x": 5, "face": "left", "expr": "huh", "hold": "nothing", "on_scooter": False},
                                 {"who": "napoleon", "x": 5, "face": "left", "expr": "huh", "hold": "nothing", "on_scooter": False}],
                        "beats": [{"at": "The man at the desk", "do": "give", "who": "kaos", "to": "ida", "value": ""},
                                  {"at": "words nobody says", "do": "nod", "who": "kaos", "to": "", "value": ""},
                                  {"at": "start", "do": "give", "who": "ida", "to": "kaos", "value": ""},
                                  {"at": "end", "do": "expr", "who": "ida", "to": "", "value": "furious"}],
                        "shots": [{"at": "start", "cam": "two", "on": "kaos", "also": "nobody"}],
                        "fx": [{"at": "start", "fx": "stamp", "text": "PORT ASTER|NOON"}], "sfx": [{"at": "start", "name": "kazoo"}]}
                       for s in ep["scenes"] if s["lines"]]}


def test_a_good_script_passes_and_bad_ones_are_named():
    assert sw.check_script(script(), SERIES) == []
    s = script()
    s["scenes"][0]["lines"][0]["text"] = "Kaos has 3 keys. #keys"
    bad = " ".join(sw.check_script(s, SERIES))
    for part in ("names Kaos", "numerals", "hashtags"):
        assert part in bad
    assert any("title must be new" in b for b in sw.check_script(script(title="The Night Shift President"), SERIES))


def test_writer_sends_problems_back_and_the_judge_can_refuse():
    short = script(); short["scenes"] = short["scenes"][:3]
    m = FakeModel(short, script(), {**OK, "safe": False, "problems": ["names a real country"]}, script(), OK)
    pilot = json.loads((ROOT / "story/episodes/ep001-night-shift-president/episode.json").read_text())
    got = sw.write_script(m, SERIES, "heist comedy", sw.load_characters(), pilot)
    assert got["title"] == "The Last Locksmith" and not m.answers
    assert "words; it must be" in m.asked[1][1] and "names a real country" in m.asked[3][1]
    unsafe = {**OK, "safe": False, "problems": ["gore"]}
    with pytest.raises(story.StoryError, match="gore"):
        sw.write_script(FakeModel(*[x for _ in range(3) for x in (script(), unsafe)]), SERIES, "heist comedy", sw.load_characters(), pilot)


def test_parts_get_hooks_once_and_fall_back_to_the_title(tmp_path):
    ep = sw.to_episode(script(), "ep002")
    plan = story.timeline(ep, story.narrate(ep, tmp_path / "cache", dry=True))
    assert sw.add_parts(FakeModel(HOOKS, OK), ep, plan, tmp_path) == []
    saved = json.loads((tmp_path / "episode.json").read_text())["shorts"]
    assert [s["id"] for s in saved] == [f"sh{k}" for k in range(1, HOOKED + 1)] and saved[0]["hook"] == "You have one minute."
    assert sw.add_parts(FakeModel(), ep, plan, tmp_path) == []                # a resumed run pays for nothing twice
    for answers in ((HOOKS, {**OK, "safe": False}), ({"hooks": ["only one"]},)):
        ep.pop("shorts")
        assert "title instead" in sw.add_parts(FakeModel(*answers), ep, plan, tmp_path)[0]
        assert len(ep["shorts"]) == HOOKED and not any(s["hook"] for s in ep["shorts"])


def test_staging_keeps_only_what_the_library_can_do():
    ep = sw.to_episode(script(), "ep002")
    assert [s["id"] for s in ep["scenes"]] == [f"s{i:02d}" for i in range(1, 15)]
    doc, notes = sw.stage_episode(FakeModel(raw_stage(ep)), ep, sw.load_characters(), SERIES)
    sc = doc["scenes"]["s01"]
    assert [c["who"] for c in sc["cast"]] == ["kaos", "ida"] and sc["cast"][1]["x"] - sc["cast"][0]["x"] >= 32
    assert [b["do"] for b in sc["beats"]] == ["give"] and sc["shots"][0]["cam"] == "medium" and sc["sfx"] == []
    assert doc["scenes"]["s02"]["card"]["kind"] == "title" and doc["scenes"]["s14"]["card"]["kind"] == "end"
    assert any("napoleon" in n for n in notes) and any("words nobody says" in n for n in notes)


def test_budget_is_checked_before_and_the_real_cost_recorded(tmp_path):
    path = tmp_path / "ledger.json"
    guard = BudgetGuard(Policy(20, 1.5, {}, 10, False, {"ai": 10.0}), path=path)
    final = SimpleNamespace(stop_reason="end_turn", usage=SimpleNamespace(input_tokens=1_000, output_tokens=10_000),
                            content=[SimpleNamespace(type="text", text='{"a": 1}')])

    class Stream:
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def get_final_message(self):
            other = Ledger.load(path); other.entries.append((date.today(), "kaoticchainz", "ai", 0.01)); other.save(path)
            return final
    api = SimpleNamespace(stream=lambda **k: Stream())
    m = sw.Model(MODELS, guard, SimpleNamespace(messages=api, beta=SimpleNamespace(messages=api)))
    assert m.ask("s", "u", {}) == {"a": 1}
    assert m.spent == pytest.approx((1_000 * 4 + 10_000 * 20) / 1e6 * 0.8)
    assert Ledger.load(path).total(category="ai") == pytest.approx(m.spent + 0.01)      # the other run's entry survived
    guard.record("kaoticchainz", "ai", 1.2, date.today())
    with pytest.raises(sw.BudgetStop):
        m.ask("s", "u", {})


@pytest.fixture
def env(tmp_path, monkeypatch):
    monkeypatch.setenv("GME_HOME", str(tmp_path))
    (tmp_path / "story").mkdir()
    said = []
    e = SimpleNamespace(home=tmp_path, models=MODELS, guard=BudgetGuard(Policy(20, 1.5, {}, 10)), queue=Queue(str(tmp_path / "q.db")),
                        apps=load_all(ROOT / "configs/apps"), publisher=SimpleNamespace(connected=lambda p: True),
                        bot=SimpleNamespace(send=said.append), said=said)
    monkeypatch.setattr(story, "write_plan", lambda ep, wd, dry=False: (wd / "plan.json").write_text(
        json.dumps(story.timeline(ep, story.narrate(ep, tmp_path / "cache", dry=True)))))

    def render(ep_dir, jobs=8, check=None):
        ep = story.load_episode(ep_dir); wd = story.work_dir(ep); f = wd / f"{ep['id']}-{ep['slug']}.mp4"; f.write_bytes(b"x")
        story.State(wd / "state.json").done("qa", file=str(f))

    def shorts(ep_dir, jobs=8, only=None):
        ep = story.load_episode(ep_dir); wd = story.work_dir(ep)
        for sh in ep["shorts"]:
            f = wd / f"{ep['id']}-{sh['id']}-x.mp4"; f.write_bytes(b"x"); story.State(wd / "state.json").done(f"short:{sh['id']}", file=str(f))
    monkeypatch.setattr(story, "render_episode", render)
    monkeypatch.setattr(story, "render_shorts", shorts)
    monkeypatch.setattr(story, "thumbnail", lambda ep_dir, pick=None: (_ for _ in ()).throw(story.StoryError("no picture")))
    return e


def test_auto_makes_and_schedules_an_episode_then_moves_on(env):
    ep = sw.to_episode(script(), "ep002")
    out = story_auto.run(env, now=NOW, model=FakeModel(script(), OK, raw_stage(ep), HOOKS, OK))
    assert "failed" not in out and out["release"] == ["2026-12-18T19:00:00+00:00"] and len(out["added"]) == 1 + HOOKED * 5
    assert any("no thumbnail" in n for n in out["notes"])                    # and the episode still goes out
    series = story_auto.load_series()
    assert series["episodes"][-1]["id"] == "ep002" and "ida" in series["characters"] and "in_progress" not in series
    assert "The Last Locksmith" in env.said[0]
    assert "kaoticchainz" not in story_auto.report(env, NOW) and "ep002" in env.said[1]
    # the next one takes the next free slot and another genre
    assert story_auto.next_genre(series) == "survival thriller"
    s3 = script(title="The Other Door"); s3["new_characters"] = []
    assert "already has its episode" in story_auto.run(env, now=NOW, model=FakeModel())["skipped"]
    out = story_auto.run(env, now=NOW, model=FakeModel(s3, OK, raw_stage(ep), HOOKS, OK), ahead=False)
    assert out["episode"] == "ep003" and out["release"] == ["2026-12-22T19:00:00+00:00"]


def test_a_failed_run_posts_nothing_resumes_and_is_set_aside_after_three(env, monkeypatch):
    ep = sw.to_episode(script(), "ep002")
    monkeypatch.setattr(story, "render_episode", lambda *a, **k: (_ for _ in ()).throw(story.StoryError("QA failed: blank")))
    first = story_auto.run(env, now=NOW, model=FakeModel(script(), OK, raw_stage(ep), HOOKS, OK))
    assert first["stage"] == "render" and "QA failed" in first["failed"]
    for _ in range(2):
        assert story_auto.run(env, now=NOW, model=FakeModel())["episode"] == "ep002"      # no second script or staging is paid for
    assert env.queue.db.execute("SELECT COUNT(*) FROM posts").fetchone()[0] == 0
    assert "set aside" in env.said[-1]
    assert story_auto.run(env, now=NOW, model=FakeModel(script(), OK, raw_stage(ep), HOOKS, OK))["episode"] == "ep003"


def test_paused_engine_makes_nothing(env):
    (env.home / "PAUSED").write_text("x")
    assert "skipped" in story_auto.run(env, now=NOW, model=FakeModel())


def test_visual_check_restages_a_broken_scene(tmp_path, monkeypatch):
    ep = sw.to_episode(script(), "ep002")
    doc, _ = sw.stage_episode(FakeModel(raw_stage(ep)), ep, sw.load_characters(), SERIES)
    sw.save_staging(doc, tmp_path)
    ids = [s["id"] for s in ep["scenes"] if s["lines"]]
    monkeypatch.setattr(story_auto, "frame_sheets", lambda *a: [(tmp_path / "x.jpg", ids)])
    broken = {}
    monkeypatch.setattr(sw, "look", lambda m, sheets, i: broken)
    check = story_auto.visual_check(None, ep, tmp_path, [])
    assert check(tmp_path / "p.mp4", {}) is False
    broken["s03"] = "head cut off"
    assert check(tmp_path / "p.mp4", {}) is True
    now = json.loads((tmp_path / "staging.json").read_text())["scenes"]
    assert [c["who"] for c in now["s03"]["cast"]] == ["kaos"] and now["s04"] == doc["scenes"]["s04"]
    broken.update({i: "blank" for i in ids})
    with pytest.raises(story.StoryError, match="visual check"):
        check(tmp_path / "p.mp4", {})
