"""Long-form story episodes: script -> narration -> timeline -> cinematic render -> sound -> mix -> QA -> shorts.

An episode is a folder in story/episodes/<id>-<slug>/ with episode.json (the script, written by Claude or the
script stage) and scenes.js (how each scene is staged, using render/story/). Every stage writes into
data/story/<id>/ and records itself in state.json, so an interrupted run resumes where it stopped and a
finished stage is never paid for twice (narration lines are cached by content hash).

    python -m gme story plan    <episode dir> [--dry]     # narration (or estimated timings with --dry) + plan.json
    python -m gme story render  <episode dir> [--jobs 8]  # long-form 1920x1080 video
    python -m gme story shorts  <episode dir>             # the whole story in numbered 1080x1920 parts
    python -m gme story status  <episode dir>
"""
from __future__ import annotations

import hashlib
import json
import re
import shutil
import subprocess
from dataclasses import dataclass
from datetime import date, datetime, timezone
from pathlib import Path

import numpy as np

from .voice import VoiceError, VoiceUsage, Word, load_voice_config, words_from_alignment

ROOT = Path(__file__).resolve().parents[1]
SR = 48_000
RESERVE_CHARS = 4_000          # always leave this many ElevenLabs characters for the daily engine


class StoryError(RuntimeError):
    pass


# ---------------------------------------------------------------- episode + state

def load_episode(ep_dir: str | Path) -> dict:
    ep_dir = Path(ep_dir)
    ep = json.loads((ep_dir / "episode.json").read_text(encoding="utf-8"))
    ids = [s["id"] for s in ep["scenes"]]
    if len(ids) != len(set(ids)):
        raise StoryError("scene ids must be unique")
    if not (ep_dir / "scenes.js").exists():
        raise StoryError(f"{ep_dir}/scenes.js is missing: every episode needs its staging")
    ep["_dir"] = str(ep_dir)
    return ep


def story_home() -> Path:
    """$GME_HOME/story (the engine's data folder on the N95; ./data/story elsewhere)."""
    import os
    return Path(os.environ.get("GME_HOME", ROOT / "data")) / "story"


def work_dir(ep: dict, home: Path | None = None) -> Path:
    d = (home or story_home()) / ep["id"]
    d.mkdir(parents=True, exist_ok=True)
    return d


class State:
    """Production status of one episode, saved after every stage (resume after interruption)."""

    def __init__(self, path: Path):
        self.path = path
        self.data = json.loads(path.read_text()) if path.exists() else {"stages": {}, "costs": {}, "log": []}

    def done(self, stage: str, **info) -> None:
        self.data["stages"][stage] = {"at": datetime.now(timezone.utc).isoformat(timespec="seconds"), **info}
        self.save()

    def failed(self, stage: str, error: str) -> None:
        self.data["stages"][stage] = {"at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "failed": error}
        self.data["log"].append(f"{stage}: {error}")
        self.save()

    def cost(self, key: str, amount: float) -> None:
        self.data["costs"][key] = round(self.data["costs"].get(key, 0) + amount, 4)
        self.save()

    def save(self) -> None:
        self.path.write_text(json.dumps(self.data, indent=2))


# ---------------------------------------------------------------- audio helpers

def decode(path: Path) -> np.ndarray:
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
                       capture_output=True, check=True)
    return np.frombuffer(r.stdout, dtype=np.float32).copy()


def write_wav(path: Path, data: np.ndarray, channels: int = 1) -> None:
    raw = np.clip(data, -1, 1).astype(np.float32).tobytes()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", str(channels), "-i", "-",
                    "-c:a", "pcm_s16le", str(path)], input=raw, check=True)


# ---------------------------------------------------------------- narration

@dataclass(frozen=True)
class Line:
    scene: str
    index: int
    text: str
    gap: float


def lines_of(ep: dict) -> list[Line]:
    return [Line(s["id"], i, ln["text"], float(ln.get("gap", 0.35))) for s in ep["scenes"]
            for i, ln in enumerate(s.get("lines", []))]


def _line_key(text: str, voice: dict) -> str:
    return hashlib.sha256(json.dumps([text, voice], sort_keys=True).encode()).hexdigest()[:20]


def eleven_client():
    from .daily import read_secrets
    key = read_secrets().get("ELEVENLABS_API_KEY", "")
    if not key:
        raise StoryError("ELEVENLABS_API_KEY is not set (environment or secrets file)")
    from elevenlabs import ElevenLabs
    return ElevenLabs(api_key=key)


def remaining_characters(client) -> int:
    sub = client.user.subscription.get()
    return int(sub.character_limit) - int(sub.character_count)


def narrate(ep: dict, cache: Path, client=None, dry: bool = False, usage: VoiceUsage | None = None) -> list[dict]:
    """Speak every line in the KC voice (configs/voice.json, episode may tune stability). Cached per line.
    dry=True estimates timings without calling ElevenLabs (for staging work)."""
    cfg = load_voice_config(ROOT / "configs" / "voice.json")
    voice = {"voice_id": cfg.voice_id, "model_id": cfg.model_id, "stability": cfg.stability,
             "similarity_boost": cfg.similarity_boost, **ep.get("voice", {})}
    lines = lines_of(ep)
    cache.mkdir(parents=True, exist_ok=True)
    todo = [ln for ln in lines if not (cache / f"{_line_key(ln.text, voice)}.json").exists()]
    if todo and not dry:
        need = sum(len(ln.text) for ln in todo)
        if client is None:
            client = eleven_client()
        left = remaining_characters(client)
        if left - need < RESERVE_CHARS:
            raise StoryError(f"ElevenLabs: {need} characters needed, {left} left, {RESERVE_CHARS} kept for the daily engine")
    out = []
    before = remaining_characters(client) if (todo and not dry and client is not None) else None
    for i, ln in enumerate(lines):
        key = _line_key(ln.text, voice)
        meta_p, audio_p = cache / f"{key}.json", cache / f"{key}.mp3"
        if meta_p.exists():
            meta = json.loads(meta_p.read_text())
        elif dry:
            meta = _estimate(ln.text)
            audio_p = None
        else:
            from elevenlabs import VoiceSettings
            prev = lines[i - 1].text if i else None
            nxt = lines[i + 1].text if i + 1 < len(lines) else None
            resp = client.text_to_speech.convert_with_timestamps(
                voice["voice_id"], text=ln.text, model_id=voice["model_id"], output_format=cfg.output_format,
                voice_settings=VoiceSettings(stability=voice["stability"], similarity_boost=voice["similarity_boost"]),
                previous_text=prev, next_text=nxt)
            align = resp.alignment or resp.normalized_alignment
            if align is None:
                raise VoiceError("ElevenLabs returned no timing data")
            import base64
            audio_p.write_bytes(base64.b64decode(resp.audio_base_64))
            words = words_from_alignment(list(align.characters), list(align.character_start_times_seconds),
                                         list(align.character_end_times_seconds))
            dur = len(decode(audio_p)) / SR
            meta = {"text": ln.text, "duration": dur, "words": [[w.text, w.start, w.end] for w in words]}
            meta_p.write_text(json.dumps(meta))
        out.append({"scene": ln.scene, "index": ln.index, "gap": ln.gap, "audio": str(audio_p) if audio_p else None, **meta})
    if usage and before is not None:
        # record what ElevenLabs actually charged (credits), not raw characters: the v4 voice bills ~0.42 per char
        usage.add(max(0, before - remaining_characters(client)), date.today())
    return out


def _estimate(text: str, wps: float = 2.75) -> dict:
    t, words = 0.05, []
    for w in text.split():
        d = max(0.16, len(w) * 0.062)
        words.append([w, t, t + d])
        t += d + (0.28 if re.search(r"[.!?]\"?$", w) else 0.12 if w.endswith(",") else 0.03)
    return {"text": text, "duration": t + 0.1, "words": words}


# ---------------------------------------------------------------- timeline

def timeline(ep: dict, spoken: list[dict]) -> dict:
    """Place every line: scene = lead + lines (each followed by its gap) + tail, at least `min` seconds."""
    by_scene: dict[str, list[dict]] = {}
    for s in spoken:
        by_scene.setdefault(s["scene"], []).append(s)
    t, scenes = 0.0, []
    for sc in ep["scenes"]:
        local = float(sc.get("lead", 0.5))
        words, lines = [], []
        for ln in by_scene.get(sc["id"], []):
            lines.append({"start": round(local, 3), "audio": ln["audio"], "duration": ln["duration"], "text": ln["text"]})
            words += [[w, round(local + a, 3), round(local + b, 3)] for w, a, b in ln["words"]]
            local += ln["duration"] + ln["gap"]
        if lines:
            local -= by_scene[sc["id"]][-1]["gap"]
        dur = max(float(sc.get("min", 0)), local + float(sc.get("tail", 0.8)))
        scenes.append({"id": sc["id"], "name": sc["name"], "music": sc.get("music", "night"), "start": round(t, 3),
                       "dur": round(dur, 3), "lines": lines, "words": words})
        t += dur
    return {"episode": ep["id"], "title": ep["title"], "total": round(t, 3), "fps": 30, "scenes": scenes}


def find_phrase(words: list, phrase: str) -> tuple[float, float] | None:
    """(start, end) of the first occurrence of `phrase` in a scene's words, matched loosely."""
    norm = lambda s: re.sub(r"[^a-z0-9 ]", "", s.lower())
    want = norm(phrase).split()
    toks = [norm(w[0]) for w in words]
    for i in range(len(toks) - len(want) + 1):
        if all(toks[i + j] == want[j] for j in range(len(want))):
            return words[i][1], words[i + len(want) - 1][2]
    return None


def narration_track(plan: dict) -> np.ndarray:
    out = np.zeros(int((plan["total"] + 1) * SR), dtype=np.float32)
    for sc in plan["scenes"]:
        for ln in sc["lines"]:
            if not ln["audio"]:
                continue
            a = decode(Path(ln["audio"]))
            i = int((sc["start"] + ln["start"]) * SR)
            out[i:i + len(a)] += a[: len(out) - i]
    return out


def captions(plan: dict, offset: float = 0.0, scenes: set | None = None, max_words: int = 7, max_chars: int = 42):
    from .captions import chunk
    words = tuple(Word(w, sc["start"] + a - offset, sc["start"] + b - offset) for sc in plan["scenes"]
                  if scenes is None or sc["id"] in scenes for w, a, b in sc["words"])
    return chunk(words, max_words=max_words, max_chars=max_chars, max_gap=0.5)


def write_plan(ep: dict, wd: Path, dry: bool = False) -> dict:
    state = State(wd / "state.json")
    try:
        usage = VoiceUsage(story_home().parent / "voice-usage.json")      # shared with the daily engine
        before = sum(len(ln.text) for ln in lines_of(ep))
        spoken = narrate(ep, story_home() / "voice-cache", dry=dry, usage=usage)
    except Exception as e:
        state.failed("narration", str(e))
        raise
    plan = timeline(ep, spoken)
    plan["dry"] = dry
    plan["scenesFile"] = str(Path(ep["_dir"]).resolve() / "scenes.js")
    (wd / "plan.json").write_text(json.dumps(plan, indent=1))
    if not dry:
        state.done("narration", characters=before, seconds=round(plan["total"], 1))
    state.done("plan", total=plan["total"], dry=dry)
    return plan


# ---------------------------------------------------------------- render, sound, mix

def run_renderer(plan_path: Path, out: Path, jobs: int, vertical: bool = False, only: str | None = None,
                 extra: list[str] | None = None) -> dict:
    cmd = ["node", str(ROOT / "render" / "story" / "render_story.mjs"), "--plan", str(plan_path), "--out", str(out),
           "--jobs", str(jobs)] + (["--vertical"] if vertical else []) + (["--only", only] if only else []) + (extra or [])
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        raise StoryError(f"render failed: {r.stderr[-2000:] or r.stdout[-2000:]}")
    cues_p = out.with_suffix(".cues.json")
    return json.loads(cues_p.read_text()) if cues_p.exists() else {"sfx": []}


def mix(plan: dict, cues: dict, wd: Path, start: float = 0.0, end: float | None = None) -> Path:
    """Narration + score + sound effects, ducked and loudness-normalised (-14 LUFS, YouTube/TikTok target)."""
    from . import soundlab
    end = plan["total"] if end is None else end
    voice = narration_track(plan)
    score = soundlab.score(plan)
    sfx = soundlab.effects(cues.get("sfx", []), plan["total"], beds=False)
    beds = soundlab.effects(cues.get("sfx", []), plan["total"], beds=True)
    n = int((plan["total"] + 1) * SR)
    voice, score, sfx, beds = (np.pad(x, (0, max(0, n - len(x))))[:n] for x in (voice, score, sfx, beds))
    env = np.abs(voice)
    k = int(0.25 * SR)
    env = np.convolve(env, np.ones(k) / k, mode="same")
    duck = 1.0 - 0.55 * np.clip(env / (np.percentile(env[env > 1e-4], 60) + 1e-9), 0, 1) if env.max() > 0 else 1.0
    music_gain = 0.55
    full = voice * 1.0 + score * music_gain * duck + beds * 0.6 * duck + sfx * 0.8
    seg = full[int(start * SR): int(end * SR)]
    raw = wd / f"mix_raw_{int(start*1000)}.wav"
    write_wav(raw, seg)
    out = wd / f"mix_{int(start*1000)}.m4a"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(raw), "-af", "loudnorm=I=-14:TP=-1.5:LRA=11",
                    "-ar", str(SR), "-c:a", "aac", "-b:a", "192k", str(out)], check=True)
    raw.unlink()
    return out


WEB_X264 = ["-c:v", "libx264", "-crf", "21", "-preset", "medium", "-tune", "animation", "-maxrate", "8M",
            "-bufsize", "16M", "-pix_fmt", "yuv420p"]          # ~1/3 the size of the master, visually the same


def mux(video: Path, audio: Path, out: Path, encode: bool = False) -> None:
    v = WEB_X264 if encode else ["-c:v", "copy"]
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(video), "-i", str(audio), "-map", "0:v", "-map", "1:a",
                    *v, "-c:a", "copy", "-shortest", "-movflags", "+faststart", str(out)], check=True)


def qa_video(path: Path, size: tuple[int, int], min_s: float, max_s: float) -> list[str]:
    from .videoqa import loudness, probe, sample_frame
    import statistics
    problems = []
    if not path.exists() or path.stat().st_size < 200_000:
        return ["video file is missing or too small"]
    info = probe(path)
    v = next((s for s in info.get("streams", []) if s.get("codec_type") == "video"), None)
    a = next((s for s in info.get("streams", []) if s.get("codec_type") == "audio"), None)
    if not v or (v.get("width"), v.get("height")) != size or v.get("codec_name") != "h264":
        problems.append(f"video must be H.264 at {size[0]}x{size[1]}")
    if not a:
        problems.append("no audio track")
    dur = float(info.get("format", {}).get("duration", 0))
    if not (min_s <= dur <= max_s):
        problems.append(f"duration {dur:.1f}s is outside {min_s:.0f}-{max_s:.0f}s")
    lufs = loudness(path)
    if lufs is None or not (-17 <= lufs <= -11):
        problems.append(f"loudness {lufs} LUFS is outside -17 to -11")
    pts = [dur * f for f in np.linspace(0.04, 0.96, 24)]
    frames = [sample_frame(path, t) for t in pts]
    blank = [round(t, 1) for t, fr in zip(pts, frames) if len(fr) < 2000 or statistics.pstdev(fr) < 3]
    if len(blank) > 2:
        problems.append(f"{len(blank)} sampled frames look blank: {blank}")
    if len({hashlib.md5(f).hexdigest() for f in frames}) < len(frames) * 0.7:
        problems.append("the picture looks frozen in places")
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-af", "astats=metadata=0", "-f", "null", "-"],
                       capture_output=True, text=True)
    peak = re.findall(r"Peak level dB:\s*(-?[\d.]+|inf)", r.stderr)
    return problems


def render_episode(ep_dir: str | Path, jobs: int = 8, check=None) -> Path:
    """check(picture, plan) -> True when it changed the staging, so the picture is rendered once more (cached scenes are kept)."""
    ep = load_episode(ep_dir)
    wd = work_dir(ep)
    state = State(wd / "state.json")
    plan_p = wd / "plan.json"
    if not plan_p.exists():
        raise StoryError("no plan yet: run `story plan` first")
    plan = json.loads(plan_p.read_text())
    silent = wd / "picture.mp4"
    try:
        cues = run_renderer(plan_p, silent, jobs)
        if check and check(silent, plan):
            cues = run_renderer(plan_p, silent, jobs)
        state.done("picture", file=str(silent))
        audio = mix(plan, cues, wd)
        state.done("sound", file=str(audio))
        final = wd / f"{ep['id']}-{ep['slug']}.mp4"
        mux(silent, audio, final, encode=True)
        srt = final.with_suffix(".srt")
        from .captions import to_srt
        srt.write_text(to_srt(captions(plan)))
        problems = qa_video(final, (1920, 1080), 300, 720)
        if problems:
            state.failed("qa", "; ".join(problems))
            raise StoryError("QA failed: " + "; ".join(problems))
        state.done("qa", file=str(final), seconds=round(plan["total"], 1))
        return final
    except Exception as e:
        if "QA failed" not in str(e):
            state.failed("render", str(e))
        raise


PART_S = 62.0                  # the length a part aims for
PARTS = (4, 7)                 # two episodes a week share 14 short slots, so seven parts is the most that keeps up


def parts(plan: dict) -> list[dict]:
    """The whole story cut into back-to-back parts, in order: [{part, of, start, end, fade}].

    Nothing is skipped: each part starts where the one before it stopped, the first at the very beginning. Cuts fall
    only in the silence between two spoken lines, at a scene change when one is near enough."""
    told = [s for s in plan["scenes"] if s["lines"]]
    end = told[-1]["start"] + told[-1]["dur"]
    cuts = []                                            # (time, silence before it, cost)
    for k, s in enumerate(told):
        at = [(s["start"] + ln["start"], s["start"] + ln["start"] + ln["duration"]) for ln in s["lines"]]
        for (_, stop), (nxt, _) in zip(at, at[1:]):
            if nxt - stop >= 0.1:
                cuts.append(((stop + nxt) / 2, (nxt - stop) / 2, 0.04))
        if k + 1 < len(told):
            cuts.append((s["start"] + s["dur"], s["start"] + s["dur"] - at[-1][1], 0.0))
    n = max(PARTS[0], min(PARTS[1], round(end / PART_S)))
    if len(cuts) < n - 1:
        raise StoryError(f"only {len(cuts)} places to cut the story into {n} parts")
    want = end / n
    off = lambda a, b: ((b - a) / want - 1) ** 2
    best = [(off(0.0, t) + c, [i]) for i, (t, _, c) in enumerate(cuts)]       # cheapest way to end part 1 at each cut
    for _ in range(n - 2):
        best = [min(((best[j][0] + off(cuts[j][0], t) + c, best[j][1] + [i]) for j in range(i) if best[j]), default=None)
                for i, (t, _, c) in enumerate(cuts)]
    _, chosen = min((b[0] + off(cuts[i][0], end), b[1]) for i, b in enumerate(best) if b)
    edges = [(0.0, 0.0)] + [cuts[i][:2] for i in chosen] + [(end, 0.4)]
    return [{"part": k, "of": n, "start": round(a[0], 3), "end": round(b[0], 3), "fade": round(min(0.4, max(0.04, b[1])), 3)}
            for k, (a, b) in enumerate(zip(edges, edges[1:]), 1)]


def part_text(plan: dict, part: dict) -> str:
    """What the narrator says in one part."""
    return " ".join(ln["text"] for s in plan["scenes"] for ln in s["lines"] if part["start"] <= s["start"] + ln["start"] < part["end"])


def render_shorts(ep_dir: str | Path, jobs: int = 8, only: str | None = None) -> list[Path]:
    """Cut each part from the finished landscape episode (picture and mix), letterboxed into 1080x1920 with the part
    number and hook above and captions below. No separate vertical render: one master, every platform."""
    ep = load_episode(ep_dir)
    wd = work_dir(ep)
    state = State(wd / "state.json")
    plan = json.loads((wd / "plan.json").read_text())
    master = wd / f"{ep['id']}-{ep['slug']}.mp4"
    if not master.exists():
        raise StoryError("render the episode first: `gme story render`")
    from .captions import to_json
    outs = []
    if not ep.get("shorts"):
        raise StoryError("the episode has not been split into parts yet")
    for sh in ep["shorts"]:
        if only and sh["id"] != only:
            continue
        t0, t1 = sh["start"], sh["end"]
        caps = [c for c in captions(plan, offset=t0, max_words=3, max_chars=20) if 0 <= c.start < t1 - t0]
        overlay = wd / f"{sh['id']}.overlay.json"
        overlay.write_text(json.dumps({"hook": sh["hook"], "captions": to_json(caps), "dur": t1 - t0, "start": t0,
                                       "title": ep["title"], "part": sh["part"], "of": sh["of"]}))
        out = wd / f"{ep['id']}-{sh['id']}-part-{sh['part']}-of-{sh['of']}.mp4"
        cut = wd / f"{sh['id']}.cut.mp4"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{t0:.3f}", "-i", str(master), "-t", f"{t1 - t0:.3f}",
                        "-vf", "scale=1080:-2,pad=1080:1920:0:(1920-ih)/2:black,setsar=1",
                        "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-pix_fmt", "yuv420p",
                        "-af", "afade=t=in:d=0.15,afade=t=out:st=" + f"{t1 - t0 - sh['fade']:.3f}:d={sh['fade']}",
                        "-c:a", "aac", "-b:a", "192k", str(cut)], check=True)
        ov = cut.with_suffix(".ov.mp4")
        subprocess.run(["node", str(ROOT / "render" / "story" / "overlay_short.mjs"), "--in", str(cut), "--overlay",
                        str(overlay), "--out", str(ov)], check=True)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(ov), "-i", str(cut), "-map", "0:v", "-map", "1:a",
                        "-c", "copy", "-shortest", "-movflags", "+faststart", str(out)], check=True)
        problems = qa_video(out, (1080, 1920), 15, 180)
        if problems:
            state.failed(f"short:{sh['id']}", "; ".join(problems))
            raise StoryError(f"short {sh['id']} QA failed: " + "; ".join(problems))
        state.done(f"short:{sh['id']}", file=str(out), seconds=round(t1 - t0, 1))
        for p in (cut, ov):
            p.unlink(missing_ok=True)
        outs.append(out)
    return outs


def thumbnail(ep_dir: str | Path, pick=None) -> Path:
    """1280x720 picture for YouTube: one frame of the episode with its title. pick(sheet, n) -> which frame, from 1."""
    ep = load_episode(ep_dir)
    wd = work_dir(ep)
    master = wd / f"{ep['id']}-{ep['slug']}.mp4"
    told = [s for s in json.loads((wd / "plan.json").read_text())["scenes"] if s["lines"]][:12]
    tmp = wd / "frames"
    tmp.mkdir(exist_ok=True)
    frames = []
    for k, s in enumerate(told, 1):
        f = tmp / f"thumb-{k:02d}.png"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{s['start'] + s['dur'] * 0.6:.2f}", "-i", str(master), "-frames:v", "1",
                        "-vf", "scale=1280:720", str(f)], check=True)
        frames.append(f)
    k = 1
    if pick:
        sheet = tmp / "thumbs.jpg"
        layout = "|".join(f"{(i % 3) * 640}_{(i // 3) * 360}" for i in range(len(frames)))
        small = "".join(f"[{i}:v]scale=640:360[s{i}];" for i in range(len(frames)))
        subprocess.run(["ffmpeg", "-v", "error", "-y", *[x for f in frames for x in ("-i", str(f))], "-filter_complex",
                        small + "".join(f"[s{i}]" for i in range(len(frames))) + f"xstack=inputs={len(frames)}:layout={layout}:fill=black",
                        "-frames:v", "1", str(sheet)], check=True)
        k = pick(sheet, len(frames))
    out = master.with_suffix(".thumb.jpg")
    subprocess.run(["node", str(ROOT / "render" / "story" / "thumb.mjs"), "--in", str(frames[k - 1]), "--title", ep["title"], "--out", str(out)], check=True)
    if not 10_000 < out.stat().st_size < 2_000_000:      # YouTube refuses anything over 2 MB
        raise StoryError(f"thumbnail is {out.stat().st_size} bytes")
    State(wd / "state.json").done("thumbnail", file=str(out), frame=k)
    return out


def status(ep_dir: str | Path) -> dict:
    ep = load_episode(ep_dir)
    return State(work_dir(ep) / "state.json").data


def finished_files(ep_dir: str | Path) -> dict:
    """The episode and short files that passed QA (from state.json)."""
    ep = load_episode(ep_dir)
    wd = work_dir(ep)
    st = State(wd / "state.json").data["stages"]
    if "qa" not in st:
        raise StoryError(f"{ep['id']} has not passed QA yet")
    here = lambda f: wd / Path(f).name           # files are found by name, so a work folder can move between hosts
    return {"episode": here(st["qa"]["file"]),
            "shorts": {k.split(":", 1)[1]: here(v["file"]) for k, v in st.items() if k.startswith("short:")}}


def deliver(ep_dir: str | Path, dest: Path) -> list[Path]:
    """Copy finished files to the review folder (never to a publishing queue)."""
    ep = load_episode(ep_dir)
    wd = work_dir(ep)
    dest.mkdir(parents=True, exist_ok=True)
    copied = []
    for p in sorted(wd.glob(f"{ep['id']}-*.mp4")) + sorted(wd.glob(f"{ep['id']}-*.srt")):
        shutil.copy2(p, dest / p.name)
        copied.append(dest / p.name)
    return copied
