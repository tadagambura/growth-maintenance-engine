"""YouTube's own numbers, which Postiz does not pass on: where viewers stop watching, how they found the video,
who they are, and what they wrote.

Read only, approved by the owner on 15 Dec 2026. It borrows the one-hour access token Postiz keeps for the Kaotic
Chainz channel; it never reads the long-lived refresh token, and the token is never stored, logged or put in a URL.
Comment authors are not stored.
"""
from __future__ import annotations

import json
import re
import sqlite3
import subprocess
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta
from typing import Callable

SCHEMA = """
CREATE TABLE IF NOT EXISTS yt_video (video TEXT NOT NULL, day TEXT NOT NULL, metric TEXT NOT NULL, value REAL NOT NULL, PRIMARY KEY (video, day, metric));
CREATE TABLE IF NOT EXISTS yt_audience (video TEXT NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL, key TEXT NOT NULL, value REAL NOT NULL,
  PRIMARY KEY (video, day, kind, key));
CREATE TABLE IF NOT EXISTS yt_retention (video TEXT NOT NULL, at_ratio REAL NOT NULL, watching REAL NOT NULL, relative REAL, day TEXT NOT NULL,
  PRIMARY KEY (video, at_ratio));
CREATE TABLE IF NOT EXISTS yt_comments (id TEXT PRIMARY KEY, video TEXT, posted_at TEXT, text TEXT NOT NULL, likes INTEGER NOT NULL);
"""
REPORTS = "https://youtubeanalytics.googleapis.com/v2/reports"
DATA = "https://www.googleapis.com/youtube/v3/"
METRICS = "views,engagedViews,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,likes,comments,shares,subscribersGained,subscribersLost"
BREAKDOWNS = {"traffic": ("insightTrafficSourceType", "views"), "country": ("country", "views"), "device": ("deviceType", "views"),
              "subscribed": ("subscribedStatus", "views"), "age_gender": ("ageGroup,gender", "viewerPercentage")}
Get = Callable[[str, dict], dict]


def access_token(container: str = "postiz-postgres") -> str:
    sql = ('SELECT token FROM "Integration" WHERE "providerIdentifier" = \'youtube\' AND "deletedAt" IS NULL AND "tokenExpiration" > now() '
           'ORDER BY "updatedAt" DESC LIMIT 1')
    out = subprocess.run(["docker", "exec", container, "sh", "-c", 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -c "$0"', sql],
                         capture_output=True, text=True, timeout=60, check=True).stdout.strip()
    if not out or out.startswith("enc:"):
        raise RuntimeError("Postiz has no usable YouTube access token right now")
    return out


def client(token: str) -> Get:
    def get(url: str, params: dict) -> dict:
        req = urllib.request.Request(f"{url}?{urllib.parse.urlencode(params)}", headers={"Authorization": f"Bearer {token}"})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:  # noqa: S310 (fixed Google hosts)
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            try:
                why = json.loads(e.read())["error"]["message"]
            except (ValueError, KeyError, TypeError):
                why = "no reason given"
            raise RuntimeError(f"YouTube HTTP {e.code}: {why[:200]}") from None
    return get


def video_id(url: str | None) -> str | None:
    m = re.search(r"(?:v=|youtu\.be/|shorts/)([A-Za-z0-9_-]{11})", url or "")
    return m[1] if m else None


def collect(db: sqlite3.Connection, get: Get, now: datetime, start: str = "2026-11-01") -> dict:
    """Once a day. Each report stands alone: one that YouTube refuses is listed and the rest still run."""
    db.executescript(SCHEMA)
    day, out = now.date().isoformat(), {"videos": 0, "retention": 0, "comments": 0, "errors": []}
    if db.execute("SELECT 1 FROM yt_video WHERE day = ? LIMIT 1", (day,)).fetchone():
        return {"skipped": "already collected today"}

    def report(**p) -> list[list]:
        return get(REPORTS, {"ids": "channel==MINE", "startDate": start, "endDate": day, **p}).get("rows") or []

    def attempt(what: str, f) -> None:
        try:
            f()
        except Exception as e:
            out["errors"].append(f"{what}: {e}"[:250])

    def channel():
        st = get(DATA + "channels", {"part": "statistics", "mine": "true"})["items"][0]
        for m, f in (("subscribers_total", "subscriberCount"), ("views_total", "viewCount"), ("videos_total", "videoCount")):
            db.execute("INSERT OR REPLACE INTO channel_metrics VALUES ('youtube', ?, ?, ?)", (day, m, float(st["statistics"][f])))
        for t in get(DATA + "commentThreads", {"part": "snippet", "allThreadsRelatedToChannelId": st["id"], "maxResults": 100, "textFormat": "plainText"}).get("items", []):
            s = t["snippet"]["topLevelComment"]["snippet"]
            db.execute("INSERT OR REPLACE INTO yt_comments VALUES (?, ?, ?, ?, ?)",
                       (t["id"], s.get("videoId"), s.get("publishedAt"), s.get("textDisplay", ""), int(s.get("likeCount", 0))))
            out["comments"] += 1

    def videos():
        for r in report(metrics=METRICS, dimensions="video", sort="-views", maxResults=200):
            db.executemany("INSERT OR REPLACE INTO yt_video VALUES (?, ?, ?, ?)", [(r[0], day, m, float(v or 0)) for m, v in zip(METRICS.split(","), r[1:])])
            out["videos"] += 1

    def audience(video: str, kind: str):
        dims, metric = BREAKDOWNS[kind]
        n = len(dims.split(","))
        for r in report(metrics=metric, dimensions=dims, **({"filters": f"video=={video}"} if video else {})):
            db.execute("INSERT OR REPLACE INTO yt_audience VALUES (?, ?, ?, ?, ?)", (video, day, kind, " ".join(map(str, r[:n])), float(r[n])))

    def retention(video: str):
        rows = report(metrics="audienceWatchRatio,relativeRetentionPerformance", dimensions="elapsedVideoTimeRatio", filters=f"video=={video}")
        db.executemany("INSERT OR REPLACE INTO yt_retention VALUES (?, ?, ?, ?, ?)", [(video, r[0], r[1], r[2], day) for r in rows])
        out["retention"] += bool(rows)

    attempt("channel and comments", channel)
    attempt("videos", videos)
    for kind in BREAKDOWNS:
        attempt(f"channel {kind}", lambda: audience("", kind))
    since = (now - timedelta(days=45)).isoformat()
    for r in db.execute("SELECT url FROM post_info WHERE platform = 'youtube' AND posted_at >= ?", (since,)).fetchall():
        if v := video_id(r[0]):
            attempt(f"{v} retention", lambda: retention(v))
            attempt(f"{v} traffic", lambda: audience(v, "traffic"))
    db.commit()
    return out


def summary(db: sqlite3.Connection) -> list[str]:
    """What stands out, for the weekly report."""
    db.executescript(SCHEMA)
    lines, day = [], db.execute("SELECT MAX(day) FROM yt_audience").fetchone()[0]
    subs = db.execute("SELECT value FROM channel_metrics WHERE platform = 'youtube' AND metric = 'subscribers_total' ORDER BY day DESC LIMIT 1").fetchone()
    if subs:
        lines.append(f"YouTube subscribers in total: {int(subs[0])}")
    for kind, label in (("traffic", "found through"), ("country", "watched from")):
        rows = db.execute("SELECT key, value FROM yt_audience WHERE video = '' AND day = ? AND kind = ? ORDER BY value DESC", (day, kind)).fetchall()
        if total := sum(r[1] for r in rows):
            lines.append(f"YouTube views {label}: " + ", ".join(f"{r[0].replace('_', ' ').lower() if kind == 'traffic' else r[0]} {r[1] / total:.0%}" for r in rows[:3]))
    return lines
