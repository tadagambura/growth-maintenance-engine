"""Results: collect what every post and channel did, keep the history, and say what worked.

Sources (read only, no extra accounts or spend):
  Postiz public API   per post and per channel numbers for YouTube, Instagram, Facebook and Threads
  Bluesky public API  post and profile counts (Postiz has no Bluesky analytics; no login needed)
  Postiz database     each post's public id and link, read the same way reconcile.py reads delivery state
The platforms only give running totals per post, so each collection is stored as a dated snapshot: growth over time
exists only because we keep it. Everything is in $GME_HOME/metrics.db.
"""
from __future__ import annotations

import json
import re
import sqlite3
import subprocess
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from statistics import median
from typing import Callable

from .queue import Queue
from .reconcile import _ID

SCHEMA = """
CREATE TABLE IF NOT EXISTS post_info (post_id INTEGER PRIMARY KEY, platform TEXT NOT NULL, app_id TEXT NOT NULL,
  posted_at TEXT NOT NULL, url TEXT, video TEXT, hook TEXT, series TEXT NOT NULL, format TEXT, episode TEXT, genre TEXT, seconds REAL);
CREATE TABLE IF NOT EXISTS post_metrics (post_id INTEGER NOT NULL, at TEXT NOT NULL, metric TEXT NOT NULL, value REAL NOT NULL,
  PRIMARY KEY (post_id, at, metric));
CREATE TABLE IF NOT EXISTS channel_metrics (platform TEXT NOT NULL, day TEXT NOT NULL, metric TEXT NOT NULL, value REAL NOT NULL,
  PRIMARY KEY (platform, day, metric));
"""
BSKY = "https://public.api.bsky.app/xrpc/"
SETTLED = timedelta(days=3)           # a post is compared with others only once it has had this long
MIN_MEDIAN = 20                       # below this a platform's numbers are too small to compare videos
MIN_VIDEOS = 5                        # fewer settled story videos than this teach the writer nothing
Get = Callable[[str], object]


def open_db(path: Path | str) -> sqlite3.Connection:
    db = sqlite3.connect(path)
    db.row_factory = sqlite3.Row
    db.executescript(SCHEMA)
    return db


def _name(label: str) -> str:
    n = re.sub(r"[^a-z0-9]+", "_", label.lower()).strip("_")
    return {"plays": "views"}.get(n, n)                 # Facebook calls a reel's views "plays"


def parse(res: object) -> list[tuple[str, str, float]]:
    """Postiz analytics -> [(metric, day, value)]. Anything that is not a number is dropped."""
    out = []
    for s in res if isinstance(res, list) else []:
        for p in s.get("data") or []:
            try:
                out.append((_name(s["label"]), str(p["date"])[:10], float(p["total"])))
            except (KeyError, TypeError, ValueError):
                continue
    return out


def due(age: timedelta, last: timedelta | None) -> bool:
    """New posts every run, then daily for a month, then weekly. `last`: time since the previous snapshot."""
    if last is None or age < timedelta(days=3):
        return True
    return last >= (timedelta(hours=20) if age < timedelta(days=30) else timedelta(days=6, hours=20))


def describe(post: sqlite3.Row, history: list[dict], episodes: Path) -> dict:
    """What the post was, so results can be compared by kind of video."""
    video = Path(post["media"] or "").name
    d = {"video": video, "hook": post["text"].strip().splitlines()[0][:200] if post["text"].strip() else "", "series": "apps",
         "format": None, "episode": None, "genre": None}
    if m := re.match(r"(ep\d{3})-(sh\d+)?", video):
        d |= {"series": "story", "episode": m[1], "format": "short" if m[2] else "episode"}
        try:
            d["genre"] = json.loads((episodes / m[1] / "episode.json").read_text(encoding="utf-8"))["genres"][0]
        except (OSError, ValueError, KeyError, IndexError):
            pass
    elif m := re.match(r"(\d{4}-\d\d-\d\d)-([a-z0-9]+)-(.+)\.mp4$", video):
        d["format"] = m[3]
        slot = next((h for h in history if h.get("day") == m[1] and h.get("app_id") == m[2]), None)
        d["genre"] = slot.get("kind") if slot else None
    return d


def _seconds(media: str | None) -> float | None:
    if not media or not Path(media).is_file():
        return None
    try:
        return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", media],
                                    capture_output=True, text=True, timeout=60, check=True).stdout)
    except (subprocess.SubprocessError, ValueError, OSError):
        return None


def postiz_releases(container: str = "postiz-postgres") -> Callable[[list[str]], dict[str, tuple[str, str]]]:
    """Postiz post ids -> (the platform's own id, public link)."""
    def fetch(ids: list[str]) -> dict[str, tuple[str, str]]:
        ids = [i for i in ids if _ID.match(i)]          # ids go into SQL: only plain tokens pass
        if not ids:
            return {}
        sql = ('SELECT id, coalesce("releaseId", \'\'), coalesce("releaseURL", \'\') FROM "Post" WHERE id IN ('
               + ",".join(f"'{i}'" for i in ids) + ")")
        out = subprocess.run(["docker", "exec", container, "sh", "-c", 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -F "|" -c "$0"', sql],
                             capture_output=True, text=True, timeout=60, check=True).stdout
        return {p[0]: (p[1], p[2]) for p in (line.split("|", 2) for line in out.splitlines()) if len(p) == 3}
    return fetch


def http_get(url: str) -> object:
    with urllib.request.urlopen(url, timeout=30) as r:  # noqa: S310 (fixed https host)
        return json.loads(r.read())


def bluesky_posts(uris: list[str], get: Get) -> dict[str, list[tuple[str, float]]]:
    out = {}
    for k in range(0, len(uris), 25):                   # the API takes at most 25 at a time
        q = urllib.parse.urlencode([("uris", u) for u in uris[k:k + 25]])
        for p in get(f"{BSKY}app.bsky.feed.getPosts?{q}").get("posts", []):
            out[p["uri"]] = [(m, float(p.get(f, 0))) for m, f in (("likes", "likeCount"), ("replies", "replyCount"), ("reposts", "repostCount"),
                                                                 ("quotes", "quoteCount"), ("saves", "bookmarkCount"))]
    return out


def collect(queue: Queue, db: sqlite3.Connection, postiz: Get, integrations: dict[str, str], releases, now: datetime,
            history: list[dict] = (), episodes: Path = Path("."), get: Get = http_get, pause: float = 0.5) -> dict:
    """One pass over every delivered post and connected channel. One failing source never stops the rest."""
    at, out = now.isoformat(timespec="seconds"), {"posts": 0, "no_data": 0, "channels": [], "errors": []}
    rows = queue.db.execute("SELECT * FROM posts WHERE status = 'published' AND external_id IS NOT NULL ORDER BY id").fetchall()
    last = {r[0]: datetime.fromisoformat(r[1]) for r in db.execute("SELECT post_id, MAX(at) FROM post_metrics GROUP BY 1")}
    rows = [r for r in rows if due(now - datetime.fromisoformat(r["scheduled_for"]), now - last[r["id"]] if r["id"] in last else None)]

    def error(what: str, e: Exception) -> None:
        out["errors"].append(f"{what}: {type(e).__name__}: {e}"[:300])

    def save(r: sqlite3.Row, pairs: list[tuple[str, float]]) -> None:
        db.executemany("INSERT OR REPLACE INTO post_metrics VALUES (?, ?, ?, ?)", [(r["id"], at, m, v) for m, v in pairs])
        out["posts" if pairs else "no_data"] += 1

    try:
        rel = releases([r["external_id"] for r in rows])
    except Exception as e:
        error("post links", e)
        rel = {}
    known = {r[0] for r in db.execute("SELECT post_id FROM post_info WHERE url IS NOT NULL AND url != ''")}
    for r in rows:
        if r["id"] not in known:
            d = describe(r, list(history), episodes)
            db.execute("INSERT OR REPLACE INTO post_info VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                       (r["id"], r["platform"], r["app_id"], r["scheduled_for"], rel.get(r["external_id"], ("", ""))[1], d["video"], d["hook"],
                        d["series"], d["format"], d["episode"], d["genre"], _seconds(r["media"])))
        if r["platform"] == "bluesky":
            continue
        try:
            save(r, [(m, v) for m, _, v in parse(postiz(f"/analytics/post/{r['external_id']}?date=30"))])
        except Exception as e:
            error(f"post {r['id']} {r['platform']}", e)
        time.sleep(pause)
    db.commit()

    sky = {rel[r["external_id"]][0]: r for r in rows if r["platform"] == "bluesky" and rel.get(r["external_id"], ("",))[0].startswith("at://")}
    if sky:
        try:
            got = bluesky_posts(list(sky), get)
            for uri, r in sky.items():
                save(r, got.get(uri, []))
            did = next(iter(sky)).split("/")[2]
            p = get(f"{BSKY}app.bsky.actor.getProfile?{urllib.parse.urlencode({'actor': did})}")
            db.execute("INSERT OR REPLACE INTO channel_metrics VALUES ('bluesky', ?, 'followers_total', ?)", (at[:10], float(p["followersCount"])))
            out["channels"].append("bluesky")
        except Exception as e:
            error("bluesky", e)
    for platform, channel in integrations.items():
        if not channel or platform == "bluesky":
            continue
        try:
            # A series has one value per day. A single value is the total of the window asked for, so ask for both windows.
            got = 0
            for days in (30, 7):
                for s in postiz(f"/analytics/{channel}?date={days}") or []:
                    pts = parse([s])
                    rows_ = [(platform, d, m, v) for m, d, v in pts] if len(pts) > 1 else [(platform, d, f"{m}_last_{days}_days", v) for m, d, v in pts]
                    db.executemany("INSERT OR REPLACE INTO channel_metrics VALUES (?, ?, ?, ?)", rows_)
                    got += len(rows_)
            if got:
                out["channels"].append(platform)
            else:
                out["errors"].append(f"{platform} channel: no data")
        except Exception as e:
            error(f"{platform} channel", e)
    db.commit()
    return out


def latest(db: sqlite3.Connection) -> list[dict]:
    """Every post with its newest numbers."""
    posts = {r["post_id"]: {**dict(r), "m": {}} for r in db.execute("SELECT * FROM post_info")}
    for r in db.execute("SELECT post_id, metric, value FROM post_metrics p WHERE at = (SELECT MAX(at) FROM post_metrics WHERE post_id = p.post_id)"):
        if r["post_id"] in posts:
            posts[r["post_id"]]["m"][r["metric"]] = r["value"]
    return list(posts.values())


def scores(posts: list[dict], now: datetime) -> list[dict]:
    """Each video's views against the normal (median) video of the same kind on the same platform: 1.0 is normal.
    Only settled posts count, and only platforms with enough views for the comparison to mean anything."""
    groups: dict[tuple, list[dict]] = {}
    for p in posts:
        if "views" in p["m"] and now - datetime.fromisoformat(p["posted_at"]) >= SETTLED:
            groups.setdefault((p["platform"], p["series"], p["format"] == "episode"), []).append(p)
    videos: dict[str, dict] = {}
    for (platform, *_), ps in groups.items():
        mid = median(p["m"]["views"] for p in ps)
        if len(ps) < 3 or mid < MIN_MEDIAN:
            continue
        for p in ps:
            v = videos.setdefault(p["video"], {**{k: p[k] for k in ("video", "hook", "series", "format", "episode", "genre", "seconds")}, "x": [], "views": 0})
            v["x"].append(p["m"]["views"] / mid)
            v["views"] += int(p["m"]["views"])
    return sorted(({**v, "score": sum(v["x"]) / len(v["x"])} for v in videos.values()), key=lambda v: -v["score"])


def learned(db: sqlite3.Connection, now: datetime) -> str:
    """A note for the story writer. Empty until enough story shorts have settled."""
    v = [s for s in scores(latest(db), now) if s["series"] == "story" and s["format"] == "short"]
    if len(v) < MIN_VIDEOS:
        return ""
    line = lambda s: f"{s['score']:.1f}x normal views ({s['genre'] or 'unknown genre'}): {s['hook']}"
    k = min(4, len(v) // 2)
    return (f"From {len(v)} published shorts. This is a small sample, so treat it as a hint about hooks and subjects, never copy a hook.\n"
            "Most watched:\n" + "\n".join(map(line, v[:k])) + "\nLeast watched:\n" + "\n".join(map(line, v[-k:])))


def summary(db: sqlite3.Connection, now: datetime) -> list[str]:
    """Lines for the weekly report. Says nothing it has no numbers for."""
    posts = latest(db)
    if not posts:
        return ["results: nothing collected yet"]
    week, lines = now - timedelta(days=7), []
    recent = [p for p in posts if datetime.fromisoformat(p["posted_at"]) >= week]
    by: dict[str, list[dict]] = {}
    for p in recent:
        if p["m"]:
            by.setdefault(p["platform"], []).append(p)
    for platform, ps in sorted(by.items()):
        t = lambda m: int(sum(p["m"].get(m, 0) for p in ps))
        react = t("likes") + t("reactions") + t("comments") + t("replies") + t("shares") + t("reposts") + t("saves")
        lines.append(f"{platform}: {len(ps)} posts, " + (f"{t('views')} views, " if any("views" in p["m"] for p in ps) else "") + f"{react} reactions")
    if lines:
        lines.insert(0, "Results of this week's posts (all KC videos)")
    since = week.date().isoformat()
    gain = db.execute("SELECT SUM(CASE metric WHEN 'subscribers_gained' THEN value ELSE -value END) FROM channel_metrics WHERE platform = 'youtube' "
                      "AND metric IN ('subscribers_gained', 'subscribers_lost') AND day >= ?", (since,)).fetchone()[0]
    if gain is not None:
        lines.append(f"YouTube subscribers: {int(gain):+d} (YouTube reports about 3 days late)")
    from . import youtube_insights
    lines += youtube_insights.summary(db)
    top = scores(posts, now)
    if top:
        lines.append(f"Best so far: \"{top[0]['hook'][:70]}\", {top[0]['score']:.1f}x normal views")
    return lines


def run(env, now: datetime | None = None) -> dict:
    now = now or datetime.now(timezone.utc)
    if not hasattr(env.publisher, "connected"):
        return {"skipped": "real posting is off (configs/postiz.json)"}
    hist = env.home / "history.json"
    db = open_db(env.home / "metrics.db")
    try:
        out = collect(env.queue, db, lambda path: env.publisher._call("GET", path), env.publisher.cfg["integrations"], postiz_releases(), now,
                       json.loads(hist.read_text()) if hist.exists() else [], env.home / "story" / "episodes")
        from . import youtube_insights as yt
        try:                                            # after collect: Postiz has just refreshed its one-hour token
            out["youtube"] = yt.collect(db, yt.client(yt.access_token()), now)
        except Exception as e:
            out["errors"].append(f"youtube insights: {type(e).__name__}"[:200])
        return out
    finally:
        db.close()
