"""Backfill: put posts that never reached a platform back in the queue, gently.

Why it exists: the engine marks a post "published" when Postiz accepts it, not when the platform shows it.
If Instagram suspends the account in between, the engine thinks the post is live and it is not. Backfill
re-queues those posts as NEW rows (the originals stay as history), oldest first, a few per day with the
platform's own minute offset, so a catch-up never looks like a burst of bot activity.

Which posts: every `failed` post on the platform, plus (with since / ids) posts the engine marked published
that the owner has seen are missing. Nothing already re-queued is queued twice.
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from .daily import post_time
from .queue import Queue, _iso


@dataclass(frozen=True)
class Planned:
    source_id: int
    when: datetime
    media: str | None


def candidates(queue: Queue, platform: str, since: date | None, ids: list[int] | None) -> list[dict]:
    rows = queue.db.execute("SELECT * FROM posts WHERE platform = ? ORDER BY scheduled_for, id", (platform,)).fetchall()
    out = []
    for r in rows:
        picked = r["status"] == "failed"
        if ids and r["id"] in ids:
            picked = True
        if since and r["status"] == "published" and datetime.fromisoformat(r["scheduled_for"]).date() >= since:
            picked = True
        if picked:
            out.append(dict(r))
    return out


def plan(queue: Queue, platform: str, now: datetime, per_day: int = 1, since: date | None = None,
         ids: list[int] | None = None) -> tuple[list[tuple[dict, datetime]], list[str]]:
    """Return (post, new time) pairs and a list of skipped-with-reason lines. Pure: writes nothing."""
    skipped: list[str] = []
    todo = []
    for r in candidates(queue, platform, since, ids):
        if r["media"] and not Path(r["media"]).is_file():
            skipped.append(f'#{r["id"]}: video file is gone ({r["media"]})')
        elif queue.db.execute("SELECT 1 FROM posts WHERE platform = ? AND media IS ? AND id > ? AND status IN "
                              "('approved','pending_approval','published') AND created_at > ?",
                              (platform, r["media"], r["id"], r["updated_at"])).fetchone():
            skipped.append(f'#{r["id"]}: already re-queued')
        else:
            todo.append(r)
    day, used, pairs = now.date(), 0, []
    for r in todo:
        when = post_time(day, platform)
        while when <= now or used >= per_day:
            if used >= per_day or when <= now:
                day, used = day + timedelta(days=1), 0
            when = post_time(day, platform)
        pairs.append((r, when))
        used += 1
    return pairs, skipped


def apply(queue: Queue, pairs: list[tuple[dict, datetime]], now: datetime) -> list[int]:
    new_ids = []
    for r, when in pairs:
        cur = queue.db.execute(
            "INSERT INTO posts (app_id, platform, text, media, scheduled_for, status, problems, created_at, updated_at)"
            " VALUES (?, ?, ?, ?, ?, 'approved', '[]', ?, ?)",
            (r["app_id"], r["platform"], r["text"], r["media"], _iso(when), _iso(now), _iso(now)))
        new_ids.append(cur.lastrowid)
    queue.db.commit()
    return new_ids
