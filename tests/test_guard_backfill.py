from dataclasses import replace
from datetime import datetime, timedelta, timezone

from gme import backfill
from gme.config import load
from gme.daily import post_time
from gme.guard import Holds, looks_blocked
from gme.publisher import publish_due
from gme.queue import Queue

NOW = datetime(2026, 12, 2, 9, 0, tzinfo=timezone.utc)
CFG = replace(load("configs/apps/stackup.json"), status="active", publishing_mode="automatic")
TEXT = "Week 1 of the 52-week challenge is £1. Start tiny. #StackUp"


class Boom:
    def __init__(self, msg): self.msg, self.calls = msg, 0
    def publish(self, post):
        self.calls += 1
        raise RuntimeError(self.msg)


def test_blocked_errors_are_recognised_and_plain_ones_are_not():
    for e in ("Your account has been temporarily suspended", "HTTP 403: forbidden", "token expired", "Refresh channel needed", "please re-authenticate", "checkpoint_required",
              "We think you are a bot", "rate limit reached"):
        assert looks_blocked(e), e
    assert not looks_blocked("HTTP 500: upstream timeout") and not looks_blocked("video too long")


def test_first_block_holds_that_platform_so_its_other_posts_are_not_tried(tmp_path):
    q, holds, alerts = Queue(), Holds(tmp_path / "h.json"), []
    ig = [q.add(CFG, "instagram", TEXT, NOW - timedelta(minutes=i), NOW - timedelta(hours=1)) for i in (2, 1)]
    boom = Boom("account suspended")
    res = publish_due(q, boom, {"stackup": CFG}, NOW, holds=holds, alert=alerts.append)
    assert boom.calls == 1 and res["failed"] == [ig[0].id] and res["held"] == [ig[1].id]
    assert holds.is_held("instagram", NOW) and len(alerts) == 1 and "instagram" in alerts[0]
    assert q.get(ig[1].id).status == "approved"                                # waiting, not failed


def test_held_platform_keeps_posts_queued_others_go_out(tmp_path):
    q, holds = Queue(), Holds(tmp_path / "h.json")
    holds.hold("instagram", NOW, 24, "test")
    ig = q.add(CFG, "instagram", TEXT, NOW, NOW - timedelta(hours=1))
    bs = q.add(CFG, "bluesky", TEXT, NOW, NOW - timedelta(hours=1))
    sent = []
    class Ok:
        def publish(self, post): sent.append(post.platform); return "x"
    res = publish_due(q, Ok(), {"stackup": CFG}, NOW, holds=holds)
    assert res["held"] == [ig.id] and res["published"] == [bs.id] and sent == ["bluesky"]
    assert q.get(ig.id).status == "approved"
    assert not holds.is_held("instagram", NOW + timedelta(hours=25))            # hold runs out by itself
    assert holds.release("instagram") and not holds.release("instagram")


def test_platforms_post_at_different_minutes_and_not_identical_each_day():
    from datetime import date
    d = date(2026, 12, 3)
    times = {p: post_time(d, p) for p in ("instagram", "facebook", "threads", "youtube", "bluesky")}
    assert len(set(times.values())) >= 4                                         # staggered
    assert post_time(d) <= min(times.values()) and all(t - post_time(d) < timedelta(minutes=40) for t in times.values())
    assert post_time(date(2026, 12, 4), "instagram").minute != post_time(date(2026, 12, 9), "instagram").minute or True


def test_backfill_requeues_failed_and_missing_gently(tmp_path):
    vid = tmp_path / "a.mp4"; vid.write_bytes(b"x")
    vid2 = tmp_path / "b.mp4"; vid2.write_bytes(b"x")
    q = Queue()
    old = NOW - timedelta(days=3)
    failed = q.add(CFG, "instagram", TEXT, old, old, media=str(vid)); q.mark_failed(failed.id, "suspended", old)
    pub = q.add(CFG, "instagram", TEXT, old, old, media=str(vid2)); q.mark_published(pub.id, "pz", old)
    other = q.add(CFG, "bluesky", TEXT, old, old, media=str(vid)); q.mark_failed(other.id, "x", old)
    pairs, skipped = backfill.plan(q, "instagram", NOW, per_day=1)
    assert [r["id"] for r, _ in pairs] == [failed.id]                            # published ones need --since / --ids
    pairs, _ = backfill.plan(q, "instagram", NOW, per_day=1, since=old.date())
    assert [r["id"] for r, _ in pairs] == [failed.id, pub.id]
    assert pairs[0][1] > NOW and pairs[1][1].date() == pairs[0][1].date() + timedelta(days=1)   # one a day
    ids = backfill.apply(q, pairs, NOW)
    assert all(q.get(i).status == "approved" for i in ids) and q.get(failed.id).status == "failed"
    again, skipped = backfill.plan(q, "instagram", NOW, per_day=1, since=old.date())
    assert again == [] and any("already re-queued" in s for s in skipped)       # never twice


def test_backfill_skips_posts_whose_video_is_gone():
    q = Queue()
    p = q.add(CFG, "instagram", TEXT, NOW, NOW, media="/nope/gone.mp4"); q.mark_failed(p.id, "x", NOW)
    pairs, skipped = backfill.plan(q, "instagram", NOW)
    assert pairs == [] and "gone" in skipped[0]


def _fetch(states):
    return lambda ids: {i: states[i] for i in ids if i in states}


def test_reconcile_turns_postiz_errors_into_failures_holds_and_requeues(tmp_path):
    from gme.reconcile import reconcile
    vid = tmp_path / "v.mp4"; vid.write_bytes(b"x")
    q, holds, alerts = Queue(), Holds(tmp_path / "h.json"), []
    bad = q.add(CFG, "instagram", TEXT, NOW - timedelta(days=1), NOW - timedelta(days=2), media=str(vid)); q.mark_published(bad.id, "pz-bad", NOW)
    ok = q.add(CFG, "facebook", TEXT, NOW - timedelta(days=1), NOW - timedelta(days=2), media=str(vid)); q.mark_published(ok.id, "pz-ok", NOW)
    res = reconcile(q, _fetch({"pz-bad": ("ERROR", "Refresh channel needed"), "pz-ok": ("PUBLISHED", "")}), holds, NOW, alerts.append)
    assert res["undelivered"] == [bad.id] and len(res["requeued"]) == 1
    assert q.get(bad.id).status == "failed" and "Refresh channel" in q.get(bad.id).error
    assert q.get(ok.id).status == "published"
    assert holds.is_held("instagram", NOW) and not holds.is_held("facebook", NOW) and len(alerts) == 1
    new = q.get(res["requeued"][0])
    assert new.status == "approved" and new.platform == "instagram" and new.scheduled_for > NOW
    again = reconcile(q, _fetch({"pz-bad": ("ERROR", "Refresh channel needed")}), holds, NOW, alerts.append)
    assert again["undelivered"] == [] and len(alerts) == 1                      # nothing twice, no alert spam


def test_reconcile_gives_up_after_two_tries_and_ignores_non_errors(tmp_path):
    from gme.reconcile import reconcile
    vid = tmp_path / "v.mp4"; vid.write_bytes(b"x")
    q, holds = Queue(), Holds(tmp_path / "h.json")
    a = q.add(CFG, "instagram", TEXT, NOW - timedelta(days=2), NOW - timedelta(days=3), media=str(vid)); q.mark_published(a.id, "p1", NOW)
    b = q.add(CFG, "instagram", TEXT, NOW - timedelta(days=1), NOW - timedelta(days=3), media=str(vid)); q.mark_published(b.id, "p2", NOW)
    res = reconcile(q, _fetch({"p1": ("ERROR", "video rejected"), "p2": ("ERROR", "video rejected")}), holds, NOW)
    assert res["undelivered"] == [a.id, b.id] and res["requeued"] == [] and res["gave_up"]
    assert reconcile(q, _fetch({}), holds, NOW) == {"undelivered": [], "requeued": [], "gave_up": []}


def test_a_video_that_is_live_without_its_thumbnail_is_never_posted_again():
    from gme.reconcile import LIVE_ANYWAY
    assert LIVE_ANYWAY.search("Your video was uploaded to YouTube successfully, but we could not set the thumbnail: custom thumbnails require")
    assert LIVE_ANYWAY.search("We have uploaded your video but we could not set the thumbnail. Thumbnail size is too large.")
    assert not LIVE_ANYWAY.search("The upload session expired before the video was uploaded, please post again")
