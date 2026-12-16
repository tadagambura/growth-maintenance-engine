"""Reconcile: find out what Postiz really delivered, and fix the queue when it did not.

The engine marks a post `published` the moment Postiz accepts it. Postiz then tries the platform later and
may end in state ERROR (suspended account, expired login, rejected video). Without this step the engine
believes those posts are live. Reconcile reads Postiz's own record for recent posts and, for each ERROR:
  1. flips the engine row to `failed` with Postiz's error text,
  2. puts the platform on hold if the error looks like a block or logged-out channel (guard.py) and alerts once,
  3. re-queues the post gently via backfill (one a day), at most twice per video per platform.
It reads Postiz's database through `docker exec` (no password in the engine; the container supplies its own).
"""
from __future__ import annotations

import re
import subprocess
from datetime import datetime, timedelta
from typing import Callable

from . import backfill
from .guard import Holds, looks_blocked
from .queue import Queue, _iso

MAX_ATTEMPTS = 2                      # the original post plus one re-queue, per video per platform
Fetch = Callable[[list[str]], dict[str, tuple[str, str]]]      # postiz post ids -> {id: (state, error)}
# YouTube took the video and refused only its thumbnail or title: the video is live, so sending it again would post it twice
LIVE_ANYWAY = re.compile(r"uploaded your video but|uploaded to YouTube successfully", re.I)
_ID = re.compile(r"^[A-Za-z0-9_-]+$")


def postiz_fetch(container: str = "postiz-postgres") -> Fetch:
    def fetch(ids: list[str]) -> dict[str, tuple[str, str]]:
        ids = [i for i in ids if _ID.match(i)]                      # ids go into SQL: only plain tokens pass
        if not ids:
            return {}
        sql = ('SELECT id, state, replace(replace(coalesce(error::text, \'\'), E\'\\n\', \' \'), \'|\', \'/\') '
               'FROM "Post" WHERE id IN (' + ",".join(f"'{i}'" for i in ids) + ")")
        out = subprocess.run(["docker", "exec", container, "sh", "-c",
                              'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -F "|" -c "$0"', sql],
                             capture_output=True, text=True, timeout=60, check=True).stdout
        res = {}
        for line in out.splitlines():
            pid, _, rest = line.partition("|")
            state, _, err = rest.partition("|")
            res[pid] = (state, err)
        return res
    return fetch


def reconcile(queue: Queue, fetch: Fetch, holds: Holds, now: datetime, alert: Callable[[str], None] | None = None,
              window_days: int = 4) -> dict[str, list]:
    since = _iso(now - timedelta(days=window_days))
    rows = queue.db.execute("SELECT * FROM posts WHERE status = 'published' AND external_id IS NOT NULL "
                            "AND scheduled_for >= ?", (since,)).fetchall()
    states = fetch([r["external_id"] for r in rows])
    out: dict[str, list] = {"undelivered": [], "requeued": [], "gave_up": []}
    touched: dict[str, list[int]] = {}
    for r in rows:
        state, err = states.get(r["external_id"], ("", ""))
        if state != "ERROR" or LIVE_ANYWAY.search(err):
            continue
        error = f"Postiz delivery failed: {err or 'no reason given'}"[:500]
        queue.db.execute("UPDATE posts SET status = 'failed', error = ?, updated_at = ? WHERE id = ?", (error, _iso(now), r["id"]))
        out["undelivered"].append(r["id"])
        touched.setdefault(r["platform"], []).append(r["id"])
        if looks_blocked(err) and not holds.is_held(r["platform"], now):
            holds.hold(r["platform"], now, reason=error)
            if alert:
                try:
                    alert(f"{r['platform']}: Postiz could not deliver post {r['id']} ({err[:160]}). Looks blocked or "
                          f"logged out, so {r['platform']} is on hold for 24h. Re-link the channel in Postiz, then "
                          f"`gme release {r['platform']}`. The missed posts are re-queued automatically, one a day.")
                except Exception:
                    pass
    queue.db.commit()
    for platform, ids in touched.items():
        pairs, _ = backfill.plan(queue, platform, now, per_day=1, ids=ids)
        keep = []
        for post, when in pairs:
            tries = queue.db.execute("SELECT COUNT(*) FROM posts WHERE platform = ? AND media IS ?",
                                     (platform, post["media"])).fetchone()[0]
            (out["gave_up"] if tries >= MAX_ATTEMPTS else keep).append(post["id"] if tries >= MAX_ATTEMPTS else (post, when))
        out["requeued"] += backfill.apply(queue, keep, now)
    return out
