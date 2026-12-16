"""Queue a finished story episode and its shorts through the normal queue (same QA gate, same Postiz publisher).

- The episode (landscape) goes to YouTube only, at the release slot: 19:00 London on the next Tuesday or Friday.
- The whole story then goes to every connected short-video platform as numbered parts, in order, one part per slot
  (12:30 and 20:30 London), starting the evening of the release and after the last part of the story before it.
Queueing twice adds nothing (a post is identified by its platform and video file).
"""
from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

from .config import AppConfig
from .guard import minute_offset
from .queue import Queue

LONDON = ZoneInfo("Europe/London")
EPISODE_PLATFORMS = ("youtube",)
SHORT_PLATFORMS = ("youtube", "instagram", "facebook", "threads", "bluesky")   # TikTok on hold; X and Pinterest dropped
RELEASE_DAYS = (1, 4)                       # Tuesday, Friday
RELEASE_AT = time(19, 0)
SHORT_SLOTS = (time(12, 30), time(20, 30))
APP = "kaoticchainz"


class StoryPublishError(ValueError):
    pass


def next_release(now: datetime) -> datetime:
    """The next Tuesday or Friday 19:00 London that is at least two hours away."""
    d = now.astimezone(LONDON).date()
    for i in range(0, 8):
        day = d + timedelta(days=i)
        if day.weekday() in RELEASE_DAYS:
            at = datetime.combine(day, RELEASE_AT, tzinfo=LONDON)
            if at - now >= timedelta(hours=2):
                return at.astimezone(timezone.utc)
    raise AssertionError("unreachable")


def free_release(queue: Queue, now: datetime) -> datetime:
    """The next release slot that no other story episode already holds."""
    rows = queue.db.execute("SELECT scheduled_for FROM posts WHERE platform = 'youtube' AND media LIKE '%/story/%' "
                            "AND media NOT GLOB '*/ep*-sh[0-9]*-*' AND status NOT IN ('rejected', 'qa_failed')").fetchall()
    taken = {datetime.fromisoformat(r[0]).astimezone(LONDON).date() for r in rows}
    at = next_release(now)
    while at.astimezone(LONDON).date() in taken:
        at = next_release(at)
    return at


def episode_text(ep: dict) -> str:
    title = ep.get("youtube_title") or f'{ep["title"]} | A Kaotic Chainz Story'
    return (f"{title}\n\n{ep['logline']}\n\n{ep['fiction_notice']}\n\n"
            "New Kaotic Chainz stories every Tuesday and Friday. Subscribe so you don't miss the next one.\n\n"
            "#animation #story")


def short_text(ep: dict, sh: dict, platform: str) -> str:
    """The part number comes first everywhere, so nobody takes the middle of the story for the beginning."""
    k, n, hook = sh["part"], sh["of"], sh.get("hook", "")
    head = f"{ep['title']}, part {k} of {n}"
    if hook and len(head) + 2 + len(hook) <= 95:
        head, hook = f"{head}: {hook}", ""
    nxt = f"Part {k + 1} is up next." if k < n else "That's the end of this one. New stories every Tuesday and Friday."
    where = "Full episode on the channel." if platform == "youtube" else "Full episode on YouTube: Kaotic Chainz."
    tags = {"youtube": "\n\n#shorts #animation", "bluesky": ""}.get(platform, "\n\n#animation #storytime")
    return "\n\n".join(x for x in (head, hook, f"{nxt} {where}") if x) + tags


def withdraw_unsent_shorts(queue: Queue, ep_id: str, keep: set[str], now: datetime) -> int:
    """Take an episode's unsent shorts out of the queue, except the files in `keep`. Sent posts are never touched."""
    rows = queue.db.execute("SELECT id, media FROM posts WHERE status IN ('approved', 'pending_approval') AND media GLOB ?",
                            (f"*/story/{ep_id}/{ep_id}-sh[0-9]*-*",)).fetchall()
    gone = [r["id"] for r in rows if r["media"] not in keep]
    for i in gone:
        queue.reject(i, now)
    return len(gone)


def _taken_short_slots(queue: Queue) -> set[str]:
    rows = queue.db.execute("SELECT scheduled_for, media FROM posts WHERE media GLOB '*/story/*/ep*-sh[0-9]*-*' "
                            "AND status NOT IN ('rejected', 'qa_failed')").fetchall()
    out = set()
    for r in rows:
        t = datetime.fromisoformat(r[0]).astimezone(LONDON)
        out.add(t.strftime("%Y-%m-%d") + ("A" if t.hour < 16 else "B"))
    return out


def short_slots(after: datetime, taken: set[str], n: int) -> list[datetime]:
    """The first n free short slots at least an hour after `after`, in order, behind every slot already taken: a later
    story never starts in a gap in the middle of an earlier one."""
    if taken:
        d, k = date.fromisoformat(max(taken)[:10]), max(taken)[10]
        after = max(after, datetime.combine(d, SHORT_SLOTS["AB".index(k)], tzinfo=LONDON))
    d = after.astimezone(LONDON).date()
    out = []
    while len(out) < n:
        for k, t in zip("AB", SHORT_SLOTS):
            at = datetime.combine(d, t, tzinfo=LONDON)
            if at - after >= timedelta(hours=1) and len(out) < n:
                out.append(at.astimezone(timezone.utc))
        d += timedelta(days=1)
    return out


def queue_episode(ep: dict, files: dict, queue: Queue, apps: dict[str, AppConfig], connected, now: datetime,
                  release: datetime | None = None) -> dict:
    """files: {"episode": Path, "shorts": {short_id: Path}}. Returns what was added, skipped or failed QA."""
    cfg = apps[APP]
    missing = [str(p) for p in [files["episode"], *files["shorts"].values()] if not Path(p).is_file()]
    if missing:
        raise StoryPublishError(f"files missing: {', '.join(missing)}")
    held = queue.db.execute("SELECT scheduled_for FROM posts WHERE platform = 'youtube' AND media = ? AND status NOT IN ('rejected', 'qa_failed')",
                            (str(files["episode"]),)).fetchone()
    release = datetime.fromisoformat(held[0]) if held else release or next_release(now)      # an episode already queued keeps its time
    out: dict[str, list] = {"added": [], "already_queued": [], "qa_failed": [], "release": [release.isoformat()]}

    def add(platform: str, text: str, when: datetime, media: Path, label: str):
        if platform not in cfg.platforms or cfg.platforms[platform] <= 0 or not connected(platform):
            return
        if queue.db.execute("SELECT 1 FROM posts WHERE platform = ? AND media = ? AND status != 'rejected'", (platform, str(media))).fetchone():
            out["already_queued"].append(label)
            return
        when = when + timedelta(minutes=minute_offset(when.date().isoformat(), platform, 12))
        post = queue.add(cfg, platform, text, when, now, media=str(media))
        (out["qa_failed"] if post.status == "qa_failed" else out["added"]).append(
            f"{label} {platform} @ {when.isoformat()}" + (f": {'; '.join(post.problems)}" if post.status == "qa_failed" else ""))

    for platform in EPISODE_PLATFORMS:
        add(platform, episode_text(ep), release, Path(files["episode"]), ep["id"])
    shorts = [sh for sh in ep.get("shorts", []) if sh["id"] in files["shorts"]]
    for sh, when in zip(shorts, short_slots(release, _taken_short_slots(queue), len(shorts))):
        for platform in SHORT_PLATFORMS:
            add(platform, short_text(ep, sh, platform), when, Path(files["shorts"][sh["id"]]), f"{ep['id']}-{sh['id']}")
    return out
