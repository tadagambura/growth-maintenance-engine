"""Publishing: take due, approved posts and send them. The only place that talks to a platform.

`Publisher` is the seam. DryRunPublisher records what would go out and is the default, so the
engine can run end to end with no keys. The Postiz publisher is added once the N95 stack is up
and the pinned Postiz version's API has been checked against a real instance.
"""
from __future__ import annotations

from datetime import datetime
from typing import Callable, Protocol

from .config import AppConfig
from .guard import Holds, looks_blocked
from .queue import Post, Queue


class Publisher(Protocol):
    def publish(self, post: Post) -> str:
        """Send the post and return the platform's id for it. Raise on failure."""


class DryRunPublisher:
    def __init__(self) -> None:
        self.sent: list[Post] = []

    def publish(self, post: Post) -> str:
        self.sent.append(post)
        return f"dryrun-{post.id}"


def publish_due(queue: Queue, publisher: Publisher, apps: dict[str, AppConfig], now: datetime,
                paused: bool = False, holds: Holds | None = None,
                alert: Callable[[str], None] | None = None) -> dict[str, list[int]]:
    """Publish everything due. An app only publishes while it is 'active' and its mode is not 'off'.
    When paused (the owner ran `gme pause`) every due post is skipped and stays queued.
    A platform on hold (see guard.py) is skipped too, and a failure that looks like a block, suspension or
    expired login puts that platform on hold so the engine stops knocking on a flagged account."""
    result: dict[str, list[int]] = {"published": [], "failed": [], "skipped": [], "held": []}
    for post in queue.due(now):
        if paused:
            result["skipped"].append(post.id)
            continue
        if holds is not None and holds.is_held(post.platform, now):
            result["held"].append(post.id)                  # stays approved, goes out after the hold ends
            continue
        cfg = apps.get(post.app_id)
        if cfg is None or cfg.status != "active" or cfg.publishing_mode == "off":
            result["skipped"].append(post.id)
            continue
        try:
            external = publisher.publish(post)
        except Exception as e:  # one bad post must not stop the rest
            error = f"{type(e).__name__}: {e}"
            queue.mark_failed(post.id, error, now)
            result["failed"].append(post.id)
            if holds is not None and looks_blocked(error):
                holds.hold(post.platform, now, reason=error)
                if alert:
                    try:
                        alert(f"{post.platform} looks blocked or logged out, so it is on hold for 24h and the other "
                              f"platforms carry on. Fix it in the app, then `gme release {post.platform}` and "
                              f"`gme backfill --platform {post.platform}`.\n{error[:300]}")
                    except Exception:
                        pass
            elif alert:                                     # any other failure: say so once, the post will not retry by itself
                try:
                    alert(f"A {post.platform} post for {cfg.name} failed and was not published (post {post.id}): "
                          f"\"{post.text.strip().splitlines()[0][:80]}\"\n{error[:300]}")
                except Exception:
                    pass
        else:
            queue.mark_published(post.id, external, now)
            result["published"].append(post.id)
    return result
