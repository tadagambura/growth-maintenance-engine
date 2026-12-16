"""Control link: `python -m gme <command>`. This is how the owner (or Claude, over SSH) talks to the engine.

  status   what the engine is doing: today's costume, apps, queue counts, paused or not
  pause    stop all publishing (a flag file; the scheduler checks it before every run)
  resume   start publishing again
  costume  Kaos's costume for a date (default today), plus what's coming up
  plan     Build the content calendar (default 180 days from the start date) and save it to data/calendar.json
  run-day  Make, check, queue and publish today's video (what the timer runs). --date YYYY-MM-DD for another day
  postiz   `postiz channels` lists the channels connected in Postiz (their ids go in configs/postiz.json)
  voice    Kaos's voice: `voice previews` (makes 3 samples, spends a little credit), `voice save <id>`
           (keeps the one you picked), `voice say "text"` (speaks a line and writes captions)
  hold     `hold <platform> [--hours N]` stops one platform (the engine does this itself when a platform blocks it);
           `release <platform>` lifts it
  backfill Re-queue posts that never reached a platform, gently (default 1 a day): `backfill --platform instagram
           [--since YYYY-MM-DD] [--ids 12,13] [--per-day N] [--apply]`. Shows the plan unless --apply is given.
  reconcile Check what Postiz really delivered; posts it failed to deliver are marked failed, the platform is held
           if it looks blocked, and they are re-queued one a day. `publish-due` does this first, every run.
  campaign Queue ready-made posts from configs/campaigns/<name>.json (videos in data/campaigns/<name>/).
           Refuses while real posting is off, because the dry run would use the posts up.

Data lives in $GME_HOME (default ./data): the queue database and the PAUSED flag.
The CLI cannot change spending limits or the constitution: those are files changed by reviewed commits.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import date
from pathlib import Path

from .config import load_all
from .queue import Queue
from .seasons import Calendar

ROOT = Path(__file__).resolve().parent.parent


def home() -> Path:
    h = Path(os.environ.get("GME_HOME", ROOT / "data"))
    h.mkdir(parents=True, exist_ok=True)
    return h


def is_paused(h: Path) -> bool:
    return (h / "PAUSED").exists()


def status(h: Path, today: date) -> dict:
    cal = Calendar.load(ROOT / "configs/seasons.json")
    apps = load_all(ROOT / "configs/apps")
    db = h / "queue.db"
    counts: dict[str, int] = {}
    if db.exists():
        for status_, n in Queue(str(db)).db.execute("SELECT status, COUNT(*) FROM posts GROUP BY status"):
            counts[status_] = n
    from datetime import datetime, timezone
    from .guard import Holds
    return {"date": today.isoformat(), "paused": is_paused(h), "holds": Holds(h / "holds.json").active(datetime.now(timezone.utc)), "costume": cal.costume_for(today),
            "upcoming": [o.id for o in cal.upcoming(today)],
            "apps": {k: {"status": v.status, "publishing": v.publishing_mode} for k, v in apps.items()},
            "queue": counts}


def _voice(a, h: Path) -> int:
    from . import captions
    from .voice import (VoiceError, VoiceUsage, design_previews, load_voice_config, make_client, save_voice,
                        synthesize)
    cfg = load_voice_config(ROOT / "configs/voice.json")
    try:
        client = make_client(str(ROOT / ".env"))
        if a.vcmd == "previews":
            for gid, path, secs in design_previews(cfg, client, h / "voice-previews"):
                print(f"{gid}  {secs:.1f}s  {path}")
            print("Listen, pick one, then: python -m gme voice save <id>")
        elif a.vcmd == "save":
            print("voice_id:", save_voice(cfg, client, a.generated_voice_id))
            print("Put it in configs/voice.json and commit it (the engine never writes that file).")
        else:
            r = synthesize(a.text, a.out, cfg, client, VoiceUsage(h / "voice-usage.json"), date.today())
            Path(a.out).with_suffix(".captions.json").write_text(
                json.dumps(captions.to_json(captions.chunk(r.words)), indent=2))
            print(f"{a.out}  {r.duration:.1f}s  {r.characters} characters")
    except VoiceError as e:
        print(f"voice: {e}", file=sys.stderr)
        return 1
    return 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="gme", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("status"); sub.add_parser("pause"); sub.add_parser("resume")
    c = sub.add_parser("costume"); c.add_argument("--date", help="YYYY-MM-DD")
    rd = sub.add_parser("run-day"); rd.add_argument("--date")
    sub.add_parser("publish-due"); sub.add_parser("reconcile")
    hd = sub.add_parser("hold"); hd.add_argument("platform"); hd.add_argument("--hours", type=float, default=24)
    rl = sub.add_parser("release"); rl.add_argument("platform")
    bf = sub.add_parser("backfill"); bf.add_argument("--platform", required=True); bf.add_argument("--since")
    bf.add_argument("--ids"); bf.add_argument("--per-day", type=int, default=1); bf.add_argument("--apply", action="store_true")
    pz = sub.add_parser("postiz"); pz.add_argument("what", choices=["channels"])
    pl = sub.add_parser("plan"); pl.add_argument("--days", type=int); pl.add_argument("--from", dest="start")
    cp = sub.add_parser("campaign"); cp.add_argument("name")
    v = sub.add_parser("voice"); vs = v.add_subparsers(dest="vcmd", required=True)
    vs.add_parser("previews"); vsave = vs.add_parser("save"); vsave.add_argument("generated_voice_id")
    vsay = vs.add_parser("say"); vsay.add_argument("text"); vsay.add_argument("--out", default="kaos-line.mp3")
    mt = sub.add_parser("metrics", help="collect results for every post and channel, or show what is stored")
    mt.add_argument("action", choices=["collect", "show"])
    st = sub.add_parser("story", help="story episodes: plan, render, shorts, status, deliver (review only; never publishes)")
    st.add_argument("action", choices=["plan", "render", "shorts", "status", "deliver", "queue", "auto", "report", "thumbnail"])
    st.add_argument("--release", help="ISO time for the episode (default: next Tue/Fri 19:00 London)")
    st.add_argument("episode", nargs="?", help="episode folder, e.g. story/episodes/ep001-night-shift-president")
    st.add_argument("--dry", action="store_true", help="plan with estimated timings, no ElevenLabs spend")
    st.add_argument("--jobs", type=int, default=8)
    st.add_argument("--only", help="one short id")
    st.add_argument("--no-queue", action="store_true", help="auto: make everything but schedule nothing")
    st.add_argument("--to", help="review folder for deliver")
    st.add_argument("--replace", action="store_true", help="queue: withdraw this episode's unsent shorts that are not in the new set")
    a = ap.parse_args(argv)
    if a.cmd == "story":
        return _story(a)
    h = home()
    if a.cmd == "metrics":
        from datetime import datetime, timezone
        from . import metrics
        if a.action == "show":
            db, now = metrics.open_db(h / "metrics.db"), datetime.now(timezone.utc)
            print("\n".join(metrics.summary(db, now)))
            for v in metrics.scores(metrics.latest(db), now):
                print(f"{v['score']:5.1f}x {v['views']:6d} views  {v['series']}/{v['format']}/{v['genre']}  {v['hook'][:70]}")
            return 0
        from .daily import build_env
        out = metrics.run(build_env(ROOT, h))
        print(json.dumps(out, indent=1))
        return 1 if out.get("errors") and not out["posts"] else 0    # some gaps are normal; nothing at all is a fault
    if a.cmd == "pause":
        (h / "PAUSED").write_text(date.today().isoformat())
        print("paused: nothing will publish until `gme resume`")
    elif a.cmd == "resume":
        (h / "PAUSED").unlink(missing_ok=True)
        print("resumed")
    elif a.cmd in ("hold", "release"):
        from datetime import datetime, timezone
        from .guard import Holds
        holds = Holds(h / "holds.json")
        if a.cmd == "hold":
            holds.hold(a.platform, datetime.now(timezone.utc), a.hours, "held by the owner")
            print(f"{a.platform} on hold for {a.hours:g}h: its posts stay queued")
        else:
            print(f"{a.platform} released" if holds.release(a.platform) else f"{a.platform} was not on hold")
    elif a.cmd == "reconcile":
        from datetime import datetime, timezone
        from .daily import build_env
        from .guard import Holds
        from .reconcile import postiz_fetch, reconcile
        env = build_env(ROOT, h)
        print(json.dumps(reconcile(env.queue, postiz_fetch(), Holds(h / "holds.json"), datetime.now(timezone.utc),
                                   alert=lambda t: env.bot and env.bot.send(t))))
    elif a.cmd == "backfill":
        from datetime import datetime, timezone
        from . import backfill
        now = datetime.now(timezone.utc)
        q = Queue(str(h / "queue.db"))
        pairs, skipped = backfill.plan(q, a.platform, now, a.per_day, date.fromisoformat(a.since) if a.since else None,
                                       [int(x) for x in a.ids.split(",")] if a.ids else None)
        for r, when in pairs:
            print(f'#{r["id"]} ({r["status"]}, was {r["scheduled_for"][:10]}) -> {when:%a %d %b %H:%M} UTC')
        for line in skipped:
            print("skipped", line)
        if a.apply:
            print("queued as", backfill.apply(q, pairs, now))
        else:
            print(f"{len(pairs)} to re-queue. Nothing changed: add --apply to do it.")
    elif a.cmd == "run-day":
        from .daily import build_env, run_day
        out = run_day(build_env(ROOT, h), date.fromisoformat(a.date) if a.date else date.today())
        print(json.dumps(out, indent=2, default=str))
        return 0 if out["status"] in ("ok", "already done", "nothing planned") else 1
    elif a.cmd == "postiz":
        from .daily import read_secrets
        from .planner import load_json
        from .postiz import PostizPublisher, http_transport
        cfg, sec = load_json(ROOT / "configs/postiz.json"), read_secrets()
        if not sec.get("POSTIZ_API_KEY"):
            print("POSTIZ_API_KEY is not in the secrets file", file=sys.stderr); return 1
        for ch in PostizPublisher(cfg, http_transport(cfg["base_url"], sec["POSTIZ_API_KEY"])).channels():
            print(f'{ch.get("identifier", "?"):12} {ch.get("id")}  {ch.get("name", "")}  {"(disabled)" if ch.get("disabled") else ""}')
    elif a.cmd == "campaign":
        from datetime import datetime, timezone
        from .campaign import CampaignError, add_campaign
        from .daily import build_env
        from .planner import load_json
        env = build_env(ROOT, h)
        connected = getattr(env.publisher, "connected", None)       # only a real publisher has channels
        if connected is None:
            print("campaign: real posting is off (configs/postiz.json). Switch it on first.", file=sys.stderr)
            return 1
        path = ROOT / "configs/campaigns" / f"{Path(a.name).name}.json"
        if not path.is_file():
            print(f"campaign: no {path}", file=sys.stderr)
            return 1
        try:
            out = add_campaign(load_json(path), env.queue, {x.app_id: x for x in env.apps.values()},
                               h / "campaigns" / Path(a.name).name, connected, datetime.now(timezone.utc))
        except CampaignError as e:
            print(f"campaign: {e}", file=sys.stderr)
            return 1
        print(json.dumps(out, indent=2))
        return 1 if out["qa_failed"] else 0
    elif a.cmd == "publish-due":
        from datetime import datetime, timezone
        from .daily import build_env
        from .publisher import publish_due
        env = build_env(ROOT, h)
        from .guard import Holds
        from .reconcile import postiz_fetch, reconcile
        now = datetime.now(timezone.utc)
        if hasattr(env.publisher, "connected"):                     # real publishing only
            try:
                rec = reconcile(env.queue, postiz_fetch(), Holds(h / "holds.json"), now,
                                alert=lambda t: env.bot and env.bot.send(t))
                if rec["undelivered"]:
                    print("reconcile:", json.dumps(rec))
            except Exception as e:                                   # never stop publishing because the check failed
                print(f"reconcile skipped: {type(e).__name__}: {e}", file=sys.stderr)
        print(json.dumps(publish_due(env.queue, env.publisher, env.apps, datetime.now(timezone.utc), paused=is_paused(h),
                                     holds=Holds(h / "holds.json"), alert=lambda t: env.bot and env.bot.send(t))))
    elif a.cmd == "plan":
        from .planner import plan_from_files
        p = plan_from_files(ROOT, date.fromisoformat(a.start) if a.start else None, a.days)
        (h / "calendar.json").write_text(p.to_json())
        print(f"planned {len(p.slots)} videos: {p.slots[0].day} to {p.slots[-1].day} -> {h / 'calendar.json'}")
    elif a.cmd == "voice":
        return _voice(a, h)
    elif a.cmd == "costume":
        day = date.fromisoformat(a.date) if a.date else date.today()
        cal = Calendar.load(ROOT / "configs/seasons.json")
        print(json.dumps({"date": day.isoformat(), "costume": cal.costume_for(day),
                          "active": [o.id for o in cal.active(day)], "upcoming": [o.id for o in cal.upcoming(day)]}))
    else:
        print(json.dumps(status(h, date.today()), indent=2))
    return 0


def _story_model():
    from .daily import build_env
    from .story_writer import Model
    env = build_env(ROOT, home())
    return Model(env.models, env.guard)


def _story(a) -> int:
    from . import story
    if a.action in ("auto", "report"):
        from .daily import build_env
        from . import story_auto
        env = build_env(ROOT, home())
        if a.action == "report":
            print(story_auto.report(env))
            return 0
        out = story_auto.run(env, jobs=a.jobs, queue=not a.no_queue)
        print(json.dumps(out, indent=2))
        return 3 if out.get("failed") else 0        # 3: stopped, and the owner has been told
    if not a.episode:
        print("story: which episode folder?", file=sys.stderr)
        return 2
    if a.action == "plan":
        ep = story.load_episode(a.episode)
        plan = story.write_plan(ep, story.work_dir(ep), dry=a.dry)
        print(json.dumps({"total": plan["total"], "scenes": len(plan["scenes"]), "dry": plan["dry"]}))
    elif a.action == "render":
        print(story.render_episode(a.episode, jobs=a.jobs))
    elif a.action == "shorts":
        from . import story_writer as sw
        ep = story.load_episode(a.episode)
        for note in sw.add_parts(_story_model(), ep, json.loads((story.work_dir(ep) / "plan.json").read_text()), Path(a.episode)):
            print(note, file=sys.stderr)
        for p in story.render_shorts(a.episode, jobs=a.jobs, only=a.only):
            print(p)
    elif a.action == "thumbnail":
        from . import story_writer as sw
        print(story.thumbnail(a.episode, sw.pick_frame(_story_model(), story.load_episode(a.episode))))
    elif a.action == "deliver":
        if not a.to:
            print("--to is required for deliver", file=sys.stderr)
            return 2
        for p in story.deliver(a.episode, Path(a.to)):
            print(p)
    elif a.action == "queue":
        from datetime import datetime, timezone
        from .daily import build_env
        from .story_publish import queue_episode, withdraw_unsent_shorts
        env = build_env(ROOT, home())
        connected = getattr(env.publisher, "connected", None)
        if connected is None:
            print("story queue: real posting is off (configs/postiz.json)", file=sys.stderr)
            return 1
        ep = story.load_episode(a.episode)
        release = datetime.fromisoformat(a.release) if a.release else None
        files = story.finished_files(a.episode)
        if a.replace:
            from .story_auto import text_problems
            if bad := text_problems(ep, env.apps["kaoticchainz"]):
                print("story queue: nothing changed, the text checks refused: " + "; ".join(bad), file=sys.stderr)
                return 1
            print("withdrawn:", withdraw_unsent_shorts(env.queue, ep["id"], {str(p) for p in files["shorts"].values()}, datetime.now(timezone.utc)))
        out = queue_episode(ep, files, env.queue, {x.app_id: x for x in env.apps.values()},
                            connected, datetime.now(timezone.utc), release)
        print(json.dumps(out, indent=2))
        return 1 if out["qa_failed"] else 0
    else:
        print(json.dumps(story.status(a.episode), indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
