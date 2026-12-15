from datetime import datetime, timezone

from gme import metrics, youtube_insights as yt

NOW = datetime(2026, 12, 16, 3, 20, tzinfo=timezone.utc)


def test_collects_each_report_and_one_refusal_does_not_stop_the_rest():
    db = metrics.open_db(":memory:")
    db.execute("INSERT INTO post_info VALUES (1,'youtube','k','2026-12-15T19:05:00+00:00','https://www.youtube.com/watch?v=QplGvn7ETL0','a.mp4','h','story','short','ep001','heist',40)")
    asked = []

    def get(url, p):
        asked.append(p)
        if url.endswith("channels"):
            return {"items": [{"id": "C", "statistics": {"subscriberCount": "7", "viewCount": "100", "videoCount": "20"}}]}
        if url.endswith("commentThreads"):
            return {"items": [{"id": "c1", "snippet": {"topLevelComment": {"snippet": {"videoId": "QplGvn7ETL0", "textDisplay": "lol", "likeCount": 2, "authorDisplayName": "Someone"}}}}]}
        d = p["dimensions"]
        if d == "video":
            return {"rows": [["QplGvn7ETL0", *range(10)]]}
        if d == "elapsedVideoTimeRatio":
            return {"rows": [[0.01, 1.2, 0.5], [0.5, 0.4, 0.6]]}
        if d == "country":
            raise RuntimeError("refused")
        if d == "ageGroup,gender":
            return {"rows": [["age18-24", "male", 40.0]]}
        return {"rows": [["SHORTS", 90], ["SUBSCRIBER", 10]]}
    out = yt.collect(db, get, NOW)
    assert (out["videos"], out["retention"], out["comments"], len(out["errors"])) == (1, 1, 1, 1)
    assert "Someone" not in str([tuple(r) for r in db.execute("SELECT * FROM yt_comments")])
    assert db.execute("SELECT value FROM yt_audience WHERE kind = 'age_gender'").fetchone()[0] == 40
    assert yt.summary(db) == ["YouTube subscribers in total: 7", "YouTube views found through: shorts 90%, subscriber 10%"]
    n = len(asked)
    assert "skipped" in yt.collect(db, get, NOW) and len(asked) == n            # once a day


def test_video_ids():
    assert yt.video_id("https://www.youtube.com/watch?v=a2lIGo5-_so") == "a2lIGo5-_so" and yt.video_id("") is None
