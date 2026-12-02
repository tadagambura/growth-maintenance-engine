"""Platform holds and human-like timing.

A platform that flags the account (Instagram's "we think you are a bot", a checkpoint, a suspension, an
expired login) must not be hammered with retries: that is what turns a temporary suspension into a ban.
So the first blocked-looking failure puts that platform on HOLD. Posts for it stay queued, every other
platform carries on, and the owner gets one Telegram message. `gme release <platform>` lifts a hold.

Timing is also kept un-robotic: each platform posts at its own slightly different minute, shifting a little
each day, instead of every platform firing in the same second at exactly 17:30.
"""
from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path

DEFAULT_HOLD_HOURS = 24
# words platforms use when they have flagged, limited or logged out the account (case-insensitive)
BLOCKED = re.compile(
    r"suspend|disabled|checkpoint|challenge|automated|bot\b|spam|action.?blocked|temporar|restrict|"
    r"verify.{0,20}(identity|account|human)|confirm.{0,20}(you|identity)|not.{0,10}authori[sz]ed|"
    r"unauthori[sz]ed|forbidden|invalid.{0,10}token|token.{0,20}(expired|invalid|revoked)|"
    r"session.{0,20}(expired|invalid)|login.?required|re-?connect|refresh.{0,12}needed|re-?authenticate|connected user|rate.?limit|too many|HTTP 40[13]|HTTP 429",
    re.I)


def looks_blocked(error: str) -> bool:
    return bool(BLOCKED.search(error or ""))


class Holds:
    """platform -> {"until": iso, "reason": text}. A small JSON file in $GME_HOME."""

    def __init__(self, path: Path):
        self.path = Path(path)

    def _load(self) -> dict:
        return json.loads(self.path.read_text()) if self.path.exists() else {}

    def _save(self, data: dict) -> None:
        self.path.write_text(json.dumps(data, indent=1))

    def hold(self, platform: str, now: datetime, hours: float = DEFAULT_HOLD_HOURS, reason: str = "") -> None:
        data = self._load()
        data[platform] = {"until": (now + timedelta(hours=hours)).astimezone(timezone.utc).isoformat(), "reason": reason[:300]}
        self._save(data)

    def release(self, platform: str) -> bool:
        data = self._load()
        gone = data.pop(platform, None) is not None
        self._save(data)
        return gone

    def active(self, now: datetime) -> dict[str, dict]:
        """Holds that have not run out yet. An expired hold just stops applying (one gentle retry follows)."""
        return {p: h for p, h in self._load().items() if datetime.fromisoformat(h["until"]) > now}

    def is_held(self, platform: str, now: datetime) -> bool:
        return platform in self.active(now)


def minute_offset(day_iso: str, platform: str, spread: int = 40) -> int:
    """Stable 0..spread-1 minute offset for a platform on a day, so no two platforms post in the same minute
    and the minute is different tomorrow."""
    h = hashlib.sha256(f"{day_iso}:{platform}".encode()).digest()
    return h[0] % spread
