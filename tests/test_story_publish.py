from datetime import datetime, timezone
from pathlib import Path

import pytest

from gme.config import load_all
from gme.queue import Queue
from gme.story import load_episode
from gme.story_publish import LONDON, StoryPublishError, next_release, queue_episode

ROOT = Path(__file__).resolve().parent.parent
APPS = load_all(ROOT / "configs/apps")
EP = {**load_episode(ROOT / "story/episodes/ep001-night-shift-president"),
      "shorts": [{"id": f"sh{k}", "part": k, "of": 7, "hook": "You have one pen."} for k in range(1, 8)]}
NOW = datetime(2026, 12, 15, 0, 30, tzinfo=timezone.utc)        # Tuesday, just after midnight


def files(tmp_path, ep_id="ep001"):
    d = tmp_path / "story" / ep_id
    d.mkdir(parents=True, exist_ok=True)
    e = d / f"{ep_id}-episode.mp4"
    e.write_bytes(b"mp4")
    shorts = {}
    for sh in EP["shorts"]:
        p = d / f"{ep_id}-{sh['id']}-x.mp4"
        p.write_bytes(b"mp4")
        shorts[sh["id"]] = p
    return {"episode": e, "shorts": shorts}


def test_release_is_the_next_tuesday_or_friday_evening():
    r = next_release(NOW).astimezone(LONDON)
    assert (r.weekday(), r.hour) == (1, 19) and r.date().day == 15
    late = datetime(2026, 12, 15, 18, 30, tzinfo=timezone.utc)
    assert next_release(late).astimezone(LONDON).weekday() == 4      # too close: Friday


def test_episode_goes_to_youtube_and_shorts_to_every_short_platform(tmp_path):
    q = Queue()
    out = queue_episode(EP, files(tmp_path), q, APPS, lambda p: True, NOW)
    assert out["qa_failed"] == []
    rows = q.db.execute("SELECT platform, media, scheduled_for FROM posts").fetchall()
    eps = [r for r in rows if r[1].endswith("episode.mp4")]
    assert [r[0] for r in eps] == ["youtube"]
    platforms = {r[0] for r in rows}
    assert platforms == {"youtube", "instagram", "facebook", "threads", "bluesky"}      # no TikTok, X, Pinterest
    assert len(rows) == 1 + 7 * 5
    release = datetime.fromisoformat(eps[0][2])
    assert all(datetime.fromisoformat(r[2]) > release for r in rows if r not in eps)


def test_queueing_twice_adds_nothing_and_next_episode_takes_later_slots(tmp_path):
    q = Queue()
    queue_episode(EP, files(tmp_path), q, APPS, lambda p: True, NOW)
    again = queue_episode(EP, files(tmp_path), q, APPS, lambda p: True, NOW)
    assert again["added"] == [] and len(again["already_queued"]) == 36
    ep2 = {**EP, "id": "ep002"}
    queue_episode(ep2, files(tmp_path, "ep002"), q, APPS, lambda p: True, NOW, release=next_release(NOW))
    slots = [r[0] for r in q.db.execute("SELECT scheduled_for FROM posts WHERE platform='instagram'").fetchall()]
    halves = {(datetime.fromisoformat(s).astimezone(LONDON).date(), datetime.fromisoformat(s).astimezone(LONDON).hour < 16) for s in slots}
    assert len(halves) == 14                                         # fourteen parts, fourteen different slots


def test_unconnected_platforms_are_skipped(tmp_path):
    q = Queue()
    queue_episode(EP, files(tmp_path), q, APPS, lambda p: p == "youtube", NOW)
    assert {r[0] for r in q.db.execute("SELECT platform FROM posts")} == {"youtube"}


def test_missing_files_stop_everything(tmp_path):
    f = files(tmp_path)
    f["episode"].unlink()
    with pytest.raises(StoryPublishError):
        queue_episode(EP, f, Queue(), APPS, lambda p: True, NOW)


def test_an_episode_whose_title_looks_like_a_short_still_holds_its_release_slot(tmp_path):
    """'ep001-night-shift-president' contains '-sh': it was once mistaken for a short, and two episodes took one slot."""
    from gme.story_publish import _taken_short_slots, free_release
    q, now = Queue(str(tmp_path / "q.db")), datetime(2026, 12, 15, 10, 0, tzinfo=timezone.utc)
    cfg = load_all(ROOT / "configs/apps")["kaoticchainz"]
    q.add(cfg, "youtube", "x", datetime(2026, 12, 15, 19, 5, tzinfo=timezone.utc), now, media="/d/story/ep001/ep001-night-shift-president.mp4")
    q.add(cfg, "youtube", "x", datetime(2026, 12, 16, 12, 35, tzinfo=timezone.utc), now, media="/d/story/ep001/ep001-sh1-the-doorstep-clause.mp4")
    assert free_release(q, now) == datetime(2026, 12, 18, 19, 0, tzinfo=timezone.utc)
    assert _taken_short_slots(q) == {"2026-12-16A"}


def test_an_ordinary_publishing_failure_is_reported(tmp_path):
    from gme.publisher import publish_due
    q, now, said = Queue(str(tmp_path / "q.db")), datetime(2026, 12, 15, 19, 10, tzinfo=timezone.utc), []
    q.add(APPS["kaoticchainz"], "youtube", "The Night Shift President", now, now, media="/d/story/ep001/ep001-x.mp4")

    class Down:
        def publish(self, post):
            raise TimeoutError("upload timed out")
    out = publish_due(q, Down(), APPS, now, alert=said.append)
    assert len(out["failed"]) == 1 and "Night Shift President" in said[0] and "timed out" in said[0]


def test_parts_go_out_in_order_from_release_evening_and_stories_never_mix(tmp_path):
    q = Queue()
    queue_episode(EP, files(tmp_path), q, APPS, lambda p: True, NOW)
    queue_episode({**EP, "id": "ep002"}, files(tmp_path, "ep002"), q, APPS, lambda p: True, NOW, release=datetime(2026, 12, 18, 19, 0, tzinfo=timezone.utc))
    for platform in ("youtube", "instagram", "bluesky"):
        rows = q.db.execute("SELECT media, scheduled_for FROM posts WHERE platform = ? AND media GLOB '*-sh[0-9]*' ORDER BY scheduled_for", (platform,)).fetchall()
        assert [Path(r[0]).name[:9] for r in rows] == [f"ep00{e}-sh{k}" for e in (1, 2) for k in range(1, 8)]
    assert rows[0][1].startswith("2026-12-15T20:3") and rows[7][1].startswith("2026-12-19T12:3")


def test_unsent_shorts_can_be_replaced_without_touching_sent_ones(tmp_path):
    from gme.story_publish import withdraw_unsent_shorts
    q, f = Queue(), files(tmp_path)
    queue_episode(EP, f, q, APPS, lambda p: True, NOW)
    sent = q.db.execute("SELECT id FROM posts WHERE media LIKE '%-sh1-%' AND platform = 'youtube'").fetchone()[0]
    q.mark_published(sent, "x", NOW)
    assert withdraw_unsent_shorts(q, "ep001", set(), NOW) == 34
    assert q.get(sent).status == "published"
    assert q.db.execute("SELECT COUNT(*) FROM posts WHERE status = 'approved'").fetchone()[0] == 1       # the episode itself
    out = queue_episode(EP, f, q, APPS, lambda p: True, NOW, release=datetime(2026, 12, 25, 19, 0, tzinfo=timezone.utc))
    assert len(out["added"]) == 34 and out["release"][0].startswith("2026-12-15T19:")      # the episode keeps its time


def test_every_caption_says_which_part_it_is(tmp_path):
    from gme import qa
    from gme.story_publish import SHORT_PLATFORMS, short_text
    long = "You have four minutes on live television to stop a coup tonight before everyone else finds out about it"
    for sh in (EP["shorts"][0], EP["shorts"][6], {**EP["shorts"][2], "hook": ""}, {**EP["shorts"][2], "hook": long}):
        for platform in SHORT_PLATFORMS:
            t = short_text(EP, sh, platform)
            assert t.startswith(f"The Night Shift President, part {sh['part']} of 7") and len(t.splitlines()[0]) <= 95
            assert qa.check(t, platform, APPS["kaoticchainz"]) == []
    assert "Part 2 is up next" in short_text(EP, EP["shorts"][0], "threads") and "up next" not in short_text(EP, EP["shorts"][6], "threads")
