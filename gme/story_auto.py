"""The autopilot: one call makes the next episode end to end and schedules it. Run by gme-story.timer.

    python -m gme story auto            write -> stage -> narrate -> render -> look -> parts -> thumbnail -> queue
    python -m gme story report          weekly summary (Telegram + stdout)

Generated episodes live in $GME_HOME/story/episodes/, the series memory in $GME_HOME/story/series.json. A run that
stops half way is picked up by the next one at the stage it reached; nothing paid for is paid for twice. An episode
that fails three runs is set aside and the next run starts a new one. Nothing reaches the queue unless the automated
checks pass, and nothing runs while the engine is paused.
"""
from __future__ import annotations

import json
import shutil
import subprocess
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from . import story, story_publish, story_writer as sw
from .story import ROOT, StoryError

MAX_TRIES = 3
SECONDS = (330.0, 690.0)


def series_path() -> Path:
    return story.story_home() / "series.json"


def load_series() -> dict:
    p = series_path()
    return json.loads((p if p.exists() else ROOT / "story" / "series.json").read_text(encoding="utf-8"))


def save_series(series: dict) -> None:
    p = series_path()
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(series, indent=1, ensure_ascii=False))
    tmp.replace(p)


def _job(series: dict) -> dict:
    """The unfinished episode, or a new one."""
    job = series.get("in_progress")
    if job and job["tries"] < MAX_TRIES:
        return job
    if job:
        series.setdefault("set_aside", []).append(job)
    # numbers are never reused: ids name the work folders and the queued files
    ids = [e["id"] for e in series["episodes"]] + [j["id"] for j in series.get("set_aside", [])]
    n = max(int(i[2:]) for i in ids) + 1
    series["in_progress"] = {"id": f"ep{n:03d}", "tries": 0, "started": date.today().isoformat()}
    return series["in_progress"]


def next_genre(series: dict) -> str:
    rot = series["genre_rotation"]
    used = [e.get("genre") for e in series["episodes"]]
    last = lambda g: len(used) - 1 - used[::-1].index(g) if g in used else -1
    return min(rot, key=lambda g: (last(g), rot.index(g)))


def frame_sheets(picture: Path, plan: dict, out: Path, per_sheet: int = 8) -> list[tuple[Path, list[str]]]:
    """Contact sheets of the rendered picture: two frames per narrated scene, labelled by order."""
    scenes = [s for s in plan["scenes"] if s["lines"]]
    out.mkdir(parents=True, exist_ok=True)
    sheets = []
    for k in range(0, len(scenes), per_sheet):
        part, files = scenes[k:k + per_sheet], []
        for s in part:
            for f in (0.35, 0.8):
                p = out / f"{s['id']}-{int(f * 100)}.jpg"
                subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{s['start'] + s['dur'] * f:.2f}", "-i", str(picture), "-frames:v", "1",
                                "-vf", "scale=640:-2", str(p)], check=True)
                files.append(p)
        sheet = out / f"sheet{k // per_sheet + 1}.jpg"
        cols, n = 4, len(files)
        layout = "|".join(f"{(i % cols) * 640}_{(i // cols) * 360}" for i in range(n))
        subprocess.run(["ffmpeg", "-v", "error", "-y", *[x for p in files for x in ("-i", str(p))], "-filter_complex",
                        f"xstack=inputs={n}:layout={layout}:fill=black", "-frames:v", "1", str(sheet)], check=True)
        sheets.append((sheet, [s["id"] for s in part]))
    return sheets


def visual_check(model, ep: dict, ep_dir: Path, notes: list[str]):
    """A check for render_episode: scenes that look broken are restaged simply. Too many broken scenes fail the run."""
    def check(picture: Path, plan: dict) -> bool:
        broken: dict[str, str] = {}
        shown = 0
        for sheet, ids in frame_sheets(picture, plan, picture.parent / "frames"):
            broken |= sw.look(model, [sheet], ids)
            shown += len(ids)
        notes.extend(f"{k}: {v}" for k, v in broken.items())
        if len(broken) > max(3, shown // 3):
            (ep_dir / "staging.json").unlink()           # the next run stages it afresh
            raise StoryError(f"visual check: {len(broken)} of {shown} scenes look broken: " + "; ".join(notes[-6:]))
        if not broken:
            return False
        doc = json.loads((ep_dir / "staging.json").read_text())
        by = {s["id"]: s for s in ep["scenes"]}
        for sid in broken:
            doc["scenes"][sid] = sw.simple_staging(by[sid])
        sw.save_staging(doc, ep_dir)
        return True
    return check


def run(env, jobs: int = 3, queue: bool = True, now: datetime | None = None, model=None, ahead: bool = True) -> dict:
    """ahead: skip when the next release slot is already filled (the timers rely on this)."""
    from .daily import _alert
    clock = (lambda: now) if now else (lambda: datetime.now(timezone.utc))
    if (env.home / "PAUSED").exists():
        return {"skipped": "the engine is paused"}
    connected = getattr(env.publisher, "connected", None)
    if queue and connected is None:
        return {"failed": "real posting is off (configs/postiz.json)"}
    series = load_series()
    release = story_publish.next_release(clock())
    if queue and ahead and story_publish.free_release(env.queue, clock()) != release:
        return {"skipped": f"the next release ({_london(release.isoformat())}) already has its episode"}
    job = _job(series)
    job["tries"] += 1
    save_series(series)
    model = model or sw.Model(env.models, env.guard)
    notes: list[str] = []
    stage = "write"
    try:
        ep_dir = story.story_home() / "episodes" / job["id"]
        ep_dir.mkdir(parents=True, exist_ok=True)
        chars = sw.load_characters()
        ep_p = ep_dir / "episode.json"
        if not ep_p.exists():
            pilot = json.loads((ROOT / "story/episodes/ep001-night-shift-president/episode.json").read_text(encoding="utf-8"))
            sc = sw.write_script(model, series, next_genre(series), chars, pilot, learned=_learned(env, clock()))
            ep_p.write_text(json.dumps(sw.to_episode(sc, job["id"]), indent=1, ensure_ascii=False))
        ep = json.loads(ep_p.read_text(encoding="utf-8"))
        job["title"] = ep["title"]
        stage = "stage"
        if not (ep_dir / "staging.json").exists():
            doc, bad = sw.stage_episode(model, ep, chars, series)
            sw.save_staging(doc, ep_dir)
            notes += bad
        stage = "narrate"
        ep = story.load_episode(ep_dir)
        wd = story.work_dir(ep)
        est = story.timeline(ep, story.narrate(ep, story.story_home() / "voice-cache", dry=True))["total"]
        if not SECONDS[0] <= est <= SECONDS[1]:
            raise StoryError(f"estimated length {est:.0f}s is outside {SECONDS[0]:.0f}-{SECONDS[1]:.0f}s")
        story.write_plan(ep, wd)
        stage = "render"
        if "qa" not in story.State(wd / "state.json").data["stages"]:
            story.render_episode(ep_dir, jobs=jobs, check=visual_check(model, ep, ep_dir, notes))
        stage = "shorts"
        notes += sw.add_parts(model, ep, json.loads((wd / "plan.json").read_text()), ep_dir)
        ep = story.load_episode(ep_dir)
        story.render_shorts(ep_dir, jobs=jobs)
        try:
            story.thumbnail(ep_dir, sw.pick_frame(model, ep))
        except Exception as e:                           # YouTube then picks a frame itself
            notes.append(f"no thumbnail: {e}"[:300])
        out: dict = {"episode": ep["id"], "title": ep["title"], "ai_gbp": round(model.spent, 3), "notes": notes}
        if not queue:
            return {**out, "queued": False}
        stage = "queue"
        bad = text_problems(ep, env.apps[story_publish.APP])          # all or nothing: check every text before queueing any
        if bad:
            raise StoryError("the text checks refused a post: " + "; ".join(bad[:3]))
        q = story_publish.queue_episode(ep, story.finished_files(ep_dir), env.queue, env.apps, connected, clock(),
                                        story_publish.free_release(env.queue, clock()))
        series["episodes"].append({"id": ep["id"], "title": ep["title"], "genre": ep["genres"][0], "logline": ep["logline"],
                                   "ending": ep["ending"], "thread": ep["thread"], "release": q["release"][0]})
        series.setdefault("characters", {}).update(ep["new_characters"])
        series.pop("in_progress", None)
        save_series(series)
        tidy(wd)
        _alert(env, f"Story ready: \"{ep['title']}\" goes to YouTube on {_london(q['release'][0])}, then in {len(ep['shorts'])} parts, in order. "
                    f"To stop everything: gme pause.")
        return {**out, **q}
    except Exception as e:
        save_series(series)
        (env.home / "story" / "last-failure.json").write_text(json.dumps({"at": clock().isoformat(), "job": job, "stage": stage, "error": str(e)[:3000], "notes": notes}, indent=1))
        left = MAX_TRIES - job["tries"]
        _alert(env, f"Story {job['id']} stopped at {stage}: {str(e)[:300]}\nNothing was posted. " +
                    (f"It will resume on the next run ({left} tries left)." if left > 0 else "It is set aside; the next run starts a new story."))
        return {"failed": str(e)[:1500], "stage": stage, "episode": job["id"], "notes": notes, "ai_gbp": round(model.spent, 3)}


def _learned(env, now: datetime) -> str:
    """What viewers responded to. Missing results never stop an episode."""
    from . import metrics
    try:
        return metrics.learned(metrics.open_db(env.home / "metrics.db"), now)
    except Exception:
        return ""


def text_problems(ep: dict, cfg) -> list[str]:
    from . import qa
    out = [f"episode: {p}" for p in qa.check(story_publish.episode_text(ep), "youtube", cfg)]
    for sh in ep["shorts"]:
        for platform in story_publish.SHORT_PLATFORMS:
            out += [f"{sh['id']} {platform}: {p}" for p in qa.check(story_publish.short_text(ep, sh, platform), platform, cfg)]
    return out


def _london(iso: str) -> str:
    return datetime.fromisoformat(iso).astimezone(story_publish.LONDON).strftime("%A %d %B at %H:%M")


def tidy(wd: Path) -> None:
    """Free the working files of a queued episode (about 1 GB); the finished videos, script and plan stay."""
    for d in ("segments", "segments-v", "frames"):
        shutil.rmtree(wd / d, ignore_errors=True)
    for p in [wd / "picture.mp4", *wd.glob("mix_*"), *wd.glob("*.overlay.json")]:
        p.unlink(missing_ok=True)


def report(env, now: datetime | None = None, send: bool = True) -> str:
    """What the story operation did this week: made, posted, failed, coming up and spent. Only facts the engine holds."""
    from .daily import _alert
    now = now or datetime.now(timezone.utc)
    since, until = (now - timedelta(days=7)).isoformat(), (now + timedelta(days=7)).isoformat()
    count = {}
    for platform, status, n in env.queue.db.execute(
            "SELECT platform, status, COUNT(*) FROM posts WHERE media LIKE '%/story/%' AND scheduled_for BETWEEN ? AND ? GROUP BY 1, 2", (since, until)):
        count.setdefault(status, {})[platform] = n
    series, month = load_series(), (now.year, now.month)
    lines = ["Kaotic Chainz stories, last 7 and next 7 days"]
    for status, by in sorted(count.items()):
        lines.append(f"{status}: " + ", ".join(f"{p} {n}" for p, n in sorted(by.items())))
    if not count:
        lines.append("no story posts")
    for e in series["episodes"][-2:]:
        lines.append(f"{e['id']} \"{e['title']}\"" + (f", {_london(e['release'])}" if e.get("release") else ""))
    if series.get("in_progress"):
        lines.append(f"unfinished: {series['in_progress']['id']} after {series['in_progress']['tries']} tries")
    lines.append(f"AI this month: £{env.guard.ledger.total(month=month, category='ai'):.2f} of £{env.models['story']['monthly_gbp']:.2f}")
    from . import metrics
    try:
        lines += metrics.summary(metrics.open_db(env.home / "metrics.db"), now)
    except Exception as e:
        lines.append(f"results could not be read: {type(e).__name__}: {e}"[:200])
    text = "\n".join(lines)
    if send:
        _alert(env, text)
    return text
