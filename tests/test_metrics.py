import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

from gme import metrics
from gme.config import load_all
from gme.queue import Queue

APPS = load_all(Path(__file__).resolve().parent.parent / "configs/apps")
NOW = datetime(2026, 12, 20, 9, 0, tzinfo=timezone.utc)


def published(q, platform, media, days, ext):
    t = NOW - timedelta(days=days)
    p = q.add(APPS["kaoticchainz"], platform, f"Hook {ext}\n\nmore", t, t, media=media)
    q.db.execute("UPDATE posts SET status = 'published', external_id = ? WHERE id = ?", (ext, p.id))
    q.db.commit()


def s(label, *totals):
    return {"label": label, "data": [{"total": v, "date": f"2026-12-{10 + i}"} for i, v in enumerate(totals)]}


def test_collects_posts_channels_and_bluesky_and_survives_one_failure(tmp_path):
    q, db = Queue(), metrics.open_db(tmp_path / "m.db")
    published(q, "youtube", "/d/story/ep001/ep001-sh1-x.mp4", 4, "yt1")
    published(q, "facebook", "/d/story/ep001/ep001-sh1-x.mp4", 4, "fb1")
    published(q, "bluesky", "/d/story/ep001/ep001-sh1-x.mp4", 4, "bs1")
    (tmp_path / "ep001").mkdir()
    (tmp_path / "ep001/episode.json").write_text(json.dumps({"genres": ["heist"]}))

    def postiz(path):
        if "fb1" in path:
            raise TimeoutError("slow")
        if "/post/" in path:
            return [s("Views", "227"), s("Likes", "1")]
        return [s("Reach", 5, 6), s("Likes", 7)]

    def sky(url):
        if "getProfile" in url:
            return {"followersCount": 12}
        return {"posts": [{"uri": "at://did:plc:a/app.bsky.feed.post/1", "likeCount": 3}]}
    rel = {"yt1": ("v1", "https://youtu.be/v1"), "bs1": ("at://did:plc:a/app.bsky.feed.post/1", "https://bsky.app/x")}
    out = metrics.collect(q, db, postiz, {"youtube": "Y", "tiktok": "", "bluesky": "B"}, lambda ids: rel, NOW, episodes=tmp_path, get=sky, pause=0)
    assert out["posts"] == 2 and out["channels"] == ["bluesky", "youtube"] and len(out["errors"]) == 1 and "slow" in out["errors"][0]
    posts = {p["platform"]: p for p in metrics.latest(db)}
    assert posts["youtube"]["m"] == {"views": 227, "likes": 1} and posts["bluesky"]["m"]["likes"] == 3
    assert (posts["youtube"]["genre"], posts["youtube"]["format"], posts["youtube"]["url"]) == ("heist", "short", "https://youtu.be/v1")
    ch = {(r["metric"], r["value"]) for r in db.execute("SELECT * FROM channel_metrics WHERE platform = 'youtube'")}
    assert {("reach", 5), ("reach", 6), ("likes_last_7_days", 7), ("likes_last_30_days", 7)} == ch


def test_old_posts_are_read_less_often():
    d, h = (lambda n: timedelta(days=n)), (lambda n: timedelta(hours=n))
    assert metrics.due(d(1), h(6)) and not metrics.due(d(10), h(6)) and metrics.due(d(10), h(24))
    assert not metrics.due(d(60), d(2)) and metrics.due(d(60), d(7)) and metrics.due(d(60), None)


def fill(db, n, series="story", platform="youtube", views=lambda i: 100 * (i + 1), days=5):
    for i in range(n):
        pid = db.execute("SELECT COUNT(*) FROM post_info").fetchone()[0] + 1
        db.execute("INSERT INTO post_info VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", (pid, platform, "kaoticchainz", (NOW - timedelta(days=days)).isoformat(), "u",
                   f"ep00{i}-sh1-a.mp4", f"hook {i}", series, "short", f"ep00{i}", "heist", 40))
        db.execute("INSERT INTO post_metrics VALUES (?,?,?,?)", (pid, NOW.isoformat(), "views", views(i)))


def test_the_writer_learns_only_from_enough_settled_posts_with_real_numbers():
    db = metrics.open_db(":memory:")
    fill(db, 4)
    assert metrics.learned(db, NOW) == ""                    # too few
    db = metrics.open_db(":memory:")
    fill(db, 6, days=1)
    assert metrics.learned(db, NOW) == ""                    # too fresh
    db = metrics.open_db(":memory:")
    fill(db, 6, platform="facebook", views=lambda i: i)
    assert metrics.learned(db, NOW) == ""                    # numbers too small to mean anything
    db = metrics.open_db(":memory:")
    fill(db, 6)
    note = metrics.learned(db, NOW)
    assert note.index("hook 5") < note.index("Least watched") < note.index("hook 0")
    assert "youtube" not in "".join(metrics.summary(metrics.open_db(":memory:"), NOW))


def test_app_videos_are_described_from_the_history():
    q = Queue()
    published(q, "youtube", "/d/videos/2026-12-13-stackup-myth_truth.mp4", 7, "a")
    d = metrics.describe(q.db.execute("SELECT * FROM posts").fetchone(), [{"day": "2026-12-13", "app_id": "stackup", "kind": "lesson"}], Path("."))
    assert (d["series"], d["format"], d["genre"], d["hook"]) == ("apps", "myth_truth", "lesson", "Hook a")
