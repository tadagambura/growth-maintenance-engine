"""Procedural sound for story episodes: a mood-driven score and a synthesised effects library.

Everything here is generated locally with numpy (no paid services, no samples to license). The score follows the
plan's scene moods with crossfades; effects are rendered per cue ({name, t, dur?, gain?}) from the renderer.
Deterministic: the same plan and cues always give the same audio.
"""
from __future__ import annotations

import numpy as np

SR = 48_000
TAU = 2 * np.pi


# ---------- basics ----------
def _t(dur: float) -> np.ndarray:
    return np.arange(int(max(0.0, dur) * SR)) / SR


def _seed(key) -> int:
    h = 2166136261
    for ch in "|".join(str(k) for k in key):
        h = ((h ^ ord(ch)) * 16777619) & 0xFFFFFFFF
    return h


def _filt(x: np.ndarray, lo: float = 0.0, hi: float | None = None, soft: float = 0.15) -> np.ndarray:
    """Band-limit by FFT mask with soft edges (lo/hi in Hz)."""
    if len(x) < 8:
        return x
    n = len(x)
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    m = np.ones_like(f)
    if lo > 0:
        m *= np.clip((f - lo * (1 - soft)) / (lo * 2 * soft + 1e-9), 0, 1)
    if hi is not None:
        m *= np.clip((hi * (1 + soft) - f) / (hi * 2 * soft + 1e-9), 0, 1)
    return np.fft.irfft(X * m, n)


def _noise(dur: float, rng: np.random.Generator) -> np.ndarray:
    return rng.standard_normal(int(dur * SR))


def _env(n: int, a: float = 0.005, r: float = 0.1, shape: float = 1.0) -> np.ndarray:
    t = np.arange(n) / SR
    dur = n / SR
    e = np.minimum(1.0, t / max(a, 1e-4)) * np.clip((dur - t) / max(r, 1e-4), 0, 1)
    return e ** shape


def _decay(n: int, k: float, a: float = 0.002) -> np.ndarray:
    t = np.arange(n) / SR
    return np.minimum(1.0, t / a) * np.exp(-t * k)


def _norm(x: np.ndarray, peak: float = 1.0) -> np.ndarray:
    m = np.max(np.abs(x)) if len(x) else 0
    return x * (peak / m) if m > 0 else x


def _tone(freq, dur: float, kind: str = "sine", phase: float = 0.0) -> np.ndarray:
    t = _t(dur)
    f = np.broadcast_to(freq, t.shape) if np.ndim(freq) else np.full_like(t, freq)
    ph = TAU * np.cumsum(f) / SR + phase
    if kind == "sine":
        return np.sin(ph)
    if kind == "tri":
        return 2 / np.pi * np.arcsin(np.sin(ph))
    if kind == "saw":   # band-limited-ish saw from a few partials
        return sum(np.sin(ph * k) / k for k in range(1, 9)) * 0.6
    if kind == "square":
        return sum(np.sin(ph * k) / k for k in range(1, 12, 2)) * 0.9
    raise ValueError(kind)


def _place(buf: np.ndarray, x: np.ndarray, t: float, gain: float = 1.0) -> None:
    i = int(t * SR)
    if i >= len(buf) or len(x) == 0:
        return
    if i < 0:
        x, i = x[-i:], 0
    j = min(len(buf), i + len(x))
    buf[i:j] += x[: j - i] * gain


def _hz(midi: float) -> float:
    return 440.0 * 2 ** ((midi - 69) / 12)


# ---------- score ----------
# progression: (root midi, chord intervals) per bar; tempo in bpm; layers on/off
MINOR, MAJOR, SUS, DIM = (0, 3, 7, 10), (0, 4, 7, 11), (0, 5, 7, 10), (0, 3, 6, 10)
MOODS = {
    "tension":    dict(bpm=84,  bars=[(45, MINOR), (41, MAJOR), (43, SUS), (44, DIM)], pad=0.5, bass=0.5, pulse=0.35, perc=0.25, bell=0.0, bright=900),
    "sting":      dict(bpm=90,  bars=[(45, MINOR)], pad=0.6, bass=0.6, pulse=0, perc=0, bell=0.3, bright=1400, hit=True),
    "night":      dict(bpm=70,  bars=[(45, MINOR), (48, MAJOR), (43, MAJOR), (41, MAJOR)], pad=0.55, bass=0.4, pulse=0.0, perc=0.0, bell=0.25, bright=1100),
    "mystery":    dict(bpm=76,  bars=[(40, MINOR), (40, SUS), (43, MAJOR), (42, DIM)], pad=0.5, bass=0.35, pulse=0.2, perc=0.0, bell=0.35, bright=1000),
    "dread":      dict(bpm=60,  bars=[(38, MINOR), (39, MAJOR), (38, MINOR), (37, DIM)], pad=0.6, bass=0.55, pulse=0.0, perc=0.1, bell=0.0, bright=600),
    "pulse":      dict(bpm=100, bars=[(45, MINOR), (45, SUS), (41, MAJOR), (43, MAJOR)], pad=0.4, bass=0.5, pulse=0.55, perc=0.35, bell=0.0, bright=1300),
    "action":     dict(bpm=132, bars=[(45, MINOR), (41, MAJOR), (43, MAJOR), (40, MINOR)], pad=0.35, bass=0.6, pulse=0.6, perc=0.7, bell=0.0, bright=1800),
    "hope":       dict(bpm=84,  bars=[(48, MAJOR), (43, MAJOR), (45, MINOR), (41, MAJOR)], pad=0.55, bass=0.4, pulse=0.25, perc=0.15, bell=0.3, bright=1600),
    "swell":      dict(bpm=80,  bars=[(41, MAJOR), (43, MAJOR), (45, MINOR), (48, MAJOR)], pad=0.75, bass=0.5, pulse=0.3, perc=0.3, bell=0.35, bright=2200, rise=True),
    "warm":       dict(bpm=78,  bars=[(43, MAJOR), (48, MAJOR), (40, MINOR), (45, SUS)], pad=0.5, bass=0.35, pulse=0.0, perc=0.0, bell=0.3, bright=1500),
    "dawn":       dict(bpm=72,  bars=[(48, MAJOR), (45, MINOR), (41, MAJOR), (43, SUS)], pad=0.6, bass=0.35, pulse=0.0, perc=0.0, bell=0.45, bright=2000),
    "outro":      dict(bpm=104, bars=[(48, MAJOR), (43, MAJOR), (45, MINOR), (41, MAJOR)], pad=0.45, bass=0.5, pulse=0.35, perc=0.45, bell=0.4, bright=2200),
    "outro_tail": dict(bpm=104, bars=[(48, MAJOR), (41, MAJOR), (43, MAJOR), (48, MAJOR)], pad=0.5, bass=0.45, pulse=0.2, perc=0.2, bell=0.5, bright=2200),
}


def _pad_chord(root: int, chord, dur: float, bright: float, rng) -> np.ndarray:
    out = np.zeros(int(dur * SR))
    for k, iv in enumerate(chord):
        for det in (-0.06, 0.06):
            f = _hz(root + 12 + iv + det)
            out += _tone(f, dur, "saw", phase=rng.uniform(0, TAU)) * (0.9 if k == 0 else 0.6)
    out = _filt(out, 80, bright)
    return out * _env(len(out), a=min(0.9, dur * 0.3), r=min(0.9, dur * 0.3)) * 0.12


def _bass_note(root: int, dur: float) -> np.ndarray:
    f = _hz(root)
    x = _tone(f, dur, "tri") + 0.3 * _tone(2 * f, dur, "sine")
    return x * _env(len(x), 0.01, min(0.3, dur * 0.4)) * 0.35


def _kick() -> np.ndarray:
    t = _t(0.35)
    f = 50 + 90 * np.exp(-t * 30)
    return np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t * 9) * 0.9


def _hat(rng, open_: bool = False) -> np.ndarray:
    n = _noise(0.25 if open_ else 0.06, rng)
    return _filt(n, 6000, 16000) * _decay(len(n), 18 if open_ else 60) * 0.18


def _snare(rng) -> np.ndarray:
    n = _filt(_noise(0.22, rng), 1200, 9000) * _decay(int(0.22 * SR), 18)
    t = _t(0.22)
    return (n * 0.35 + np.sin(TAU * 185 * t) * np.exp(-t * 25) * 0.3)


def _bell(midi: int, dur: float = 1.6) -> np.ndarray:
    t = _t(dur)
    f = _hz(midi)
    x = np.sin(TAU * f * t) + 0.4 * np.sin(TAU * f * 2.76 * t) * np.exp(-t * 3) + 0.2 * np.sin(TAU * f * 5.4 * t) * np.exp(-t * 6)
    return x * _decay(len(x), 2.2) * 0.16


def _scene_music(mood: str, dur: float, key: str) -> np.ndarray:
    m = MOODS.get(mood, MOODS["night"])
    rng = np.random.default_rng(_seed(("score", key, mood)))
    beat = 60 / m["bpm"]
    bar = beat * 4
    out = np.zeros(int((dur + 2) * SR))
    nb = int(np.ceil(dur / bar)) + 1
    for b in range(nb):
        root, chord = m["bars"][b % len(m["bars"])]
        t0 = b * bar
        grow = (0.55 + 0.45 * min(1.0, b / max(1, nb - 1))) if m.get("rise") else 1.0
        if m["pad"]:
            _place(out, _pad_chord(root, chord, bar + 0.6, m["bright"] * grow, rng), t0 - 0.3, m["pad"] * grow)
        if m["bass"]:
            if m["pulse"] >= 0.5:      # driving eighths
                for i in range(8):
                    _place(out, _bass_note(root - 12 + (12 if i % 4 == 3 else 0), beat / 2 * 0.9), t0 + i * beat / 2, m["bass"] * 0.8)
            else:
                _place(out, _bass_note(root - 12, bar * 0.95), t0, m["bass"])
        if m["pulse"] and m["pulse"] < 0.5:   # soft ticking arpeggio
            for i in range(8):
                iv = chord[i % len(chord)]
                note = _tone(_hz(root + 24 + iv), beat / 2 * 0.8, "tri") * _decay(int(beat / 2 * 0.8 * SR), 9)
                _place(out, _filt(note, 0, 3000) * 0.07, t0 + i * beat / 2, m["pulse"])
        if m["perc"]:
            for i in range(4):
                bt = t0 + i * beat
                if i in (0, 2) or (m["bpm"] > 120 and i == 3):
                    _place(out, _kick(), bt, m["perc"] * 0.9)
                if i in (1, 3) and m["perc"] >= 0.4:
                    _place(out, _snare(rng), bt, m["perc"] * 0.7)
                _place(out, _hat(rng), bt + beat / 2, m["perc"])
                if m["perc"] >= 0.6:
                    _place(out, _hat(rng), bt, m["perc"] * 0.6)
        if m["bell"] and b % 2 == 0:
            for i, iv in enumerate(rng.choice(chord, size=3)):
                _place(out, _bell(root + 24 + int(iv)), t0 + i * beat * (1 + (b % 3 == 0)), m["bell"])
    if m.get("hit"):
        t = _t(2.5)
        boom = np.sin(TAU * np.cumsum(40 + 60 * np.exp(-t * 6)) / SR) * np.exp(-t * 1.6)
        _place(out, boom * 0.9, 0.0)
        _place(out, _filt(_noise(2.5, rng), 200, 4000) * np.exp(-t * 2.5) * 0.25, 0.0)
    return out[: int(dur * SR)]


def score(plan: dict) -> np.ndarray:
    """One continuous music bed for the plan, with crossfades at scene changes."""
    total = plan["total"]
    out = np.zeros(int((total + 1) * SR))
    fade = 1.2
    for sc in plan["scenes"]:
        start, dur = sc["start"], sc["dur"]
        seg = _scene_music(sc.get("music", "night"), dur + fade, f'{plan.get("episode")}/{sc["id"]}')
        n = len(seg)
        e = np.ones(n)
        k = int(fade * SR)
        if start > 0:
            e[:k] = np.linspace(0, 1, k) ** 0.8
        e[-k:] *= np.linspace(1, 0, k) ** 0.8
        _place(out, seg * e, start - (fade / 2 if start > 0 else 0))
    # end of film: fade the last 2 s out
    k = int(2 * SR)
    end = int(total * SR)
    out[max(0, end - k): end] *= np.linspace(1, 0, min(k, end))
    out[end:] = 0
    return _norm(out, 0.5)


# ---------- effects ----------
def _rain(dur, rng):
    n = _noise(dur, rng)
    body = _filt(n, 400, 9000) * 0.25
    drops = np.zeros_like(n)
    for t in rng.uniform(0, dur, int(dur * 40)):
        _place(drops, _filt(_noise(0.02, rng), 2000, 9000) * _decay(int(0.02 * SR), 200), t, rng.uniform(0.05, 0.25))
    return (body + drops) * _env(len(n), 0.6, 0.8)


def _whoosh(dur, rng, lo=300, hi=3000):
    n = _noise(dur, rng)
    t = _t(dur)
    sweep = np.sin(np.pi * t / dur) ** 2
    return (_filt(n, lo, hi) * sweep) * 0.6


def _engine(dur, rng, f0=38, rev=0.0, rough=0.3):
    t = _t(dur)
    f = f0 * (1 + rev * np.clip(t / max(0.5, dur * 0.3), 0, 1)) * (1 + 0.04 * np.sin(TAU * 0.7 * t))
    x = _tone(f, dur, "saw") + 0.5 * _tone(f * 2.01, dur, "square") * 0.4
    x = _filt(x + rough * _filt(_noise(dur, rng), 80, 600), 30, 1400)
    return x * _env(len(x), 0.15, 0.3) * 0.35


def _ring(dur, f1=1250, f2=1550, on=0.4, off=0.2):
    t = _t(dur)
    gate = ((t % (on + off)) < on).astype(float)
    trill = ((t * 20) % 1 < 0.5).astype(float)
    x = (np.sin(TAU * f1 * t) * trill + np.sin(TAU * f2 * t) * (1 - trill)) * gate
    return _filt(x, 300, 4000) * 0.25 * _env(len(t), 0.01, 0.05)


def _steps(dur, rng, rate=2.0, lo=80, hi=1500, k=40, gain=0.5):
    out = np.zeros(int(dur * SR))
    t = 0.0
    while t < dur:
        s = _filt(_noise(0.08, rng), lo, hi) * _decay(int(0.08 * SR), k)
        _place(out, s, t, gain * rng.uniform(0.6, 1.0))
        t += 1 / rate * rng.uniform(0.85, 1.15)
    return out


def _thunder(dur, rng):
    dur = max(dur, 4.0)
    t = _t(dur)
    crack = _filt(_noise(dur, rng), 800, 8000) * np.exp(-t * 14) * 0.6
    rumble = _filt(_noise(dur, rng), 20, 220) * (np.exp(-t * 0.9) * (1 + 0.5 * np.sin(TAU * 1.3 * t))) * 1.6
    return _norm(crack + rumble, 0.9)


def _boom(rng, dur=2.0):
    t = _t(dur)
    sub = np.sin(TAU * np.cumsum(30 + 70 * np.exp(-t * 8)) / SR) * np.exp(-t * 2)
    return sub * 0.9 + _filt(_noise(dur, rng), 60, 900) * np.exp(-t * 4) * 0.4


def _hit(rng, f=60):
    t = _t(1.2)
    return np.sin(TAU * np.cumsum(f + 40 * np.exp(-t * 20)) / SR) * np.exp(-t * 4) * 0.9 + _filt(_noise(1.2, rng), 100, 2000) * np.exp(-t * 10) * 0.3


def _beep(f, dur, k=0.0):
    t = _t(dur)
    return np.sin(TAU * f * t) * _env(len(t), 0.005, 0.02) * (np.exp(-t * k) if k else 1) * 0.3


def _click(rng, hi=6000, k=300, g=0.6):
    return _filt(_noise(0.03, rng), 1000, hi) * _decay(int(0.03 * SR), k) * g


def _chirp(f0, f1, dur, k=0.0):
    t = _t(dur)
    f = f0 * (f1 / f0) ** (t / dur)
    return np.sin(TAU * np.cumsum(f) / SR) * _env(len(t), 0.01, 0.05) * (np.exp(-t * k) if k else 1)


def _crowd(dur, rng, n=6, f0=140):
    out = np.zeros(int(dur * SR))
    for i in range(n):
        f = f0 * rng.uniform(0.8, 1.6)
        t = _t(dur)
        syll = (0.5 + 0.5 * np.sin(TAU * rng.uniform(3, 6) * t + rng.uniform(0, TAU))) ** 3
        pitch = f * (1 + 0.1 * np.sin(TAU * rng.uniform(0.5, 2) * t))
        v = _tone(pitch, dur, "saw") * syll
        out += _filt(v, 200, 2500) * 0.15
    return out * _env(len(out), 0.2, 0.4)


def _sea(dur, rng):
    t = _t(dur)
    swell = 0.55 + 0.45 * np.sin(TAU * t / 5.5) ** 2
    return _filt(_noise(dur, rng), 100, 2500) * swell * 0.3 * _env(len(t), 1, 1)


def _gull(rng):
    out = np.zeros(int(1.6 * SR))
    for i in range(3):
        c = _chirp(2200, 1300, 0.3, 2) + 0.3 * _chirp(4400, 2600, 0.3, 2)
        _place(out, c * 0.15, i * 0.4 + rng.uniform(0, 0.1))
    return out


def _bird(dur, rng):
    out = np.zeros(int(dur * SR))
    for t in rng.uniform(0, dur, int(dur * 2.5)):
        f = rng.uniform(2500, 4500)
        _place(out, _chirp(f, f * rng.uniform(1.2, 1.6), rng.uniform(0.05, 0.12), 8) * 0.08, t)
    return out


def _sheep(rng):
    t = _t(0.9)
    vib = 1 + 0.08 * np.sin(TAU * 7 * t)
    x = _tone(310 * vib, 0.9, "saw")
    return _filt(x, 200, 2800) * _env(len(t), 0.05, 0.25) * 0.4


def effect(name: str, dur: float, rng: np.random.Generator) -> np.ndarray:
    d = dur
    if name in ("rain", "rain_inside"):
        x = _rain(d, rng)
        return _filt(x, 0, 1800) * 1.2 if name == "rain_inside" else x
    if name in ("scooter", "scooter_idle"):
        return _engine(d, rng, 42 if name == "scooter" else 30, rough=0.2)
    if name == "scooter_rev":
        return _engine(d, rng, 40, rev=0.7)
    if name in ("truck", "truck_chase"):
        return _engine(d, rng, 26, rev=0.3 if name == "truck_chase" else 0.05, rough=0.6) * 1.3
    if name == "engine_off":
        t = _t(1.2)
        return _engine(1.2, rng, 40) * np.exp(-t * 4)
    if name == "plane_storm":
        return (_engine(d, rng, 55, rough=0.8) * 0.6 + _filt(_noise(d, rng), 200, 3000) * 0.2) * _env(int(d * SR), 0.8, 0.8)
    if name == "plane_land":
        t = _t(d)
        return _filt(_noise(d, rng), 150, 2500) * (np.sin(np.pi * np.clip(t / d, 0, 1)) ** 1.5) * 0.4
    if name == "thunder":
        return _thunder(d, rng)
    if name in ("whoosh", "memory_whoosh"):
        return _whoosh(max(d, 0.6), rng, *((600, 5000) if name == "whoosh" else (300, 2400)))
    if name == "rewind":
        t = _t(1.4)
        return (_tone(400 * (1 + 6 * t), 1.4, "saw") * 0.15 + _filt(_noise(1.4, rng), 1000, 7000) * 0.2) * _env(len(t), 0.05, 0.2)
    if name in ("boom", "crash"):
        x = _boom(rng, 2.5)
        if name == "crash":
            for i in range(14):
                _place(x, _filt(_noise(0.15, rng), 2000, 12000) * _decay(int(0.15 * SR), 25) * 0.5, rng.uniform(0.02, 0.9))
        return x
    if name in ("low_hit", "sting", "sting_soft", "logo_sting"):
        x = _hit(rng, 50 if name == "low_hit" else 70)
        if name != "low_hit":
            for iv in (0, 7, 12, 16):
                _place(x, _bell(72 + iv, 1.2) * (0.6 if name == "sting_soft" else 1.0), 0.02 + iv * (0.04 if name == "logo_sting" else 0))
        return x * (0.5 if name == "sting_soft" else 1.0)
    if name == "phone_ring":
        return _ring(max(d, 1.2))
    if name == "phones":
        out = np.zeros(int(d * SR))
        for i in range(5):
            _place(out, _ring(d, 1100 + i * 140, 1400 + i * 160, 0.35 + i * 0.05, 0.25), rng.uniform(0, 0.4), 0.5)
        return out
    if name == "phone_buzz":
        t = _t(0.9)
        return np.sin(TAU * 180 * t) * ((t % 0.45) < 0.3) * 0.25
    if name in ("footsteps_run", "footsteps_soft", "footsteps_wet", "footsteps_boots"):
        cfg = {"footsteps_run": (4.2, 80, 2000, 35, 0.5), "footsteps_soft": (1.8, 100, 1200, 50, 0.3),
               "footsteps_wet": (2.0, 200, 5000, 25, 0.45), "footsteps_boots": (2.2, 60, 1500, 30, 0.7)}[name]
        return _steps(d, rng, *cfg)
    if name in ("crowd_argue",):
        return _crowd(d, rng, 7, 130)
    if name == "laugh_soft":
        return _crowd(1.4, rng, 3, 200) * 0.6
    if name == "radar_blip":
        out = np.zeros(int(max(d, 1) * SR))
        for t in np.arange(0, max(d, 1), 1.0):
            _place(out, _beep(1200, 0.12, 20), t)
        return out
    if name == "flatline":
        return _beep(1000, max(d, 2.0)) * 0.8
    if name == "tick":
        out = np.zeros(int(max(d, 1) * SR))
        for i, t in enumerate(np.arange(0, max(d, 1), 0.5)):
            _place(out, _click(rng, 8000, 400, 0.5 if i % 2 else 0.7), t)
        return out
    if name == "clock_chime":
        out = np.zeros(int(4 * SR))
        for i, m in enumerate((76, 72, 74, 67)):
            _place(out, _bell(m, 2.0) * 2, i * 0.6)
        return out
    if name in ("page_turn", "paper"):
        t = _t(0.45)
        return _filt(_noise(0.45, rng), 1500, 9000) * np.sin(np.pi * t / 0.45) ** 2 * 0.3
    if name == "sad_trombone_soft":
        out = np.zeros(int(2.6 * SR))
        for i, m in enumerate((58, 57, 56)):
            _place(out, _filt(_tone(_hz(m), 0.5, "saw"), 100, 1500) * _env(int(0.5 * SR), 0.03, 0.1) * 0.15, i * 0.55)
        t = _t(1.0)
        _place(out, _filt(_tone(_hz(55) * (1 + 0.03 * np.sin(TAU * 6 * t)), 1.0, "saw"), 100, 1500) * _env(len(t), 0.03, 0.4) * 0.15, 1.65)
        return out
    if name in ("pen_click", "switch", "lock"):
        x = np.pad(_click(rng, 9000, 250, 0.8), (0, int(0.2 * SR)))
        if name == "lock":
            _place(x, _click(rng, 5000, 150, 0.9), 0.08)
        return x
    if name == "switches":
        out = np.zeros(int(d * SR))
        for t in np.sort(rng.uniform(0, d, int(d * 5))):
            _place(out, _click(rng, 9000, 300, 0.4), t)
        return out
    if name == "coin":
        return np.concatenate([_beep(1975, 0.08), _beep(2637, 0.4, 6)])
    if name == "grumble":
        return _crowd(1.2, rng, 1, 95) * 2
    if name == "keypad":
        out = np.zeros(int(1.5 * SR))
        for i in range(5):
            _place(out, _beep(rng.choice([697, 770, 852, 941]), 0.1) + _beep(rng.choice([1209, 1336, 1477]), 0.1), i * 0.22)
        return out
    if name == "door_slam":
        x = _boom(rng, 0.8) * 0.8
        _place(x, _click(rng, 3000, 80, 0.8), 0)
        return x
    if name in ("door_creak", "door_open"):
        t = _t(1.1)
        f = 300 + 200 * np.sin(TAU * 0.6 * t)
        creak = _filt(_tone(f, 1.1, "saw") * (0.5 + 0.5 * np.sin(TAU * 30 * t)), 300, 2500) * _env(len(t), 0.1, 0.3) * 0.12
        return creak if name == "door_creak" else creak * 0.6 + _filt(_noise(1.1, rng), 100, 1000) * _decay(len(t), 6) * 0.2
    if name == "dead_line":
        return _beep(480, max(d, 1.5)) * 0.6
    if name == "error_beep":
        return np.concatenate([_beep(330, 0.18), np.zeros(int(0.06 * SR)), _beep(262, 0.3)])
    if name == "heartbeat":
        out = np.zeros(int(d * SR))
        for t in np.arange(0, d, 0.95):
            _place(out, _hit(rng, 45) * 0.5, t)
            _place(out, _hit(rng, 42) * 0.35, t + 0.25)
        return _filt(out, 20, 300)
    if name in ("fridge_hum", "studio_hum"):
        t = _t(d)
        x = np.sin(TAU * 50 * t) * 0.3 + np.sin(TAU * 100 * t) * 0.15 + _filt(_noise(d, rng), 80, 400) * 0.1
        return x * 0.3 * _env(len(t), 0.5, 0.5)
    if name == "splash":
        out = np.zeros(int(d * SR))
        for t in rng.uniform(0, d, int(d * 6)):
            _place(out, _filt(_noise(0.2, rng), 400, 6000) * _decay(int(0.2 * SR), 15) * 0.4, t)
        return out + _filt(_noise(d, rng), 200, 3000) * 0.15
    if name == "stairs_bumps":
        out = np.zeros(int(d * SR))
        for i, t in enumerate(np.arange(0, d, d / 10)):
            _place(out, _hit(rng, 70 + i % 2 * 10) * 0.5, t)
        return out
    if name == "horn":
        x = _tone(233, 1.0, "saw") + _tone(294, 1.0, "saw")
        return _filt(x, 150, 2500) * _env(int(SR), 0.03, 0.1) * 0.2
    if name == "debris":
        out = np.zeros(int(d * SR))
        for t in rng.exponential(d / 6, 30):
            if t < d:
                _place(out, _filt(_noise(0.06, rng), 1500, 10000) * _decay(int(0.06 * SR), 60) * 0.3, t)
        return out
    if name == "wind":
        t = _t(d)
        return _filt(_noise(d, rng), 150, 900) * (0.6 + 0.4 * np.sin(TAU * 0.15 * t + 1)) * 0.4 * _env(len(t), 1, 1)
    if name == "tv_static":
        return _filt(_noise(d, rng), 2000, 12000) * 0.12 * _env(int(d * SR), 0.05, 0.2)
    if name == "radio_static":
        x = _filt(_noise(1.0, rng), 500, 5000) * 0.18
        return x * _env(len(x), 0.02, 0.3)
    if name == "rifle_lower":
        return np.concatenate([_click(rng, 6000, 120, 0.6), np.zeros(int(0.1 * SR)), _filt(_noise(0.25, rng), 200, 2500) * _decay(int(0.25 * SR), 15) * 0.3])
    if name == "gasp":
        t = _t(0.5)
        return _filt(_noise(0.5, rng), 600, 4000) * np.sin(np.pi * t / 0.5) * 0.25
    if name == "snore":
        out = np.zeros(int(d * SR))
        for t0 in np.arange(0, d, 2.6):
            t = _t(1.2)
            x = _filt(_tone(70 * (1 + 0.2 * np.sin(TAU * 25 * t)), 1.2, "saw") + _noise(1.2, rng) * 0.3, 60, 900)
            _place(out, x * np.sin(np.pi * t / 1.2) * 0.25, t0)
        return out
    if name == "sea":
        return _sea(d, rng)
    if name == "gulls":
        return _gull(rng)
    if name == "birds":
        return _bird(d, rng)
    if name == "sheep":
        return _sheep(rng)
    if name == "munch":
        out = np.zeros(int(1.6 * SR))
        for t in (0, 0.35, 0.7, 1.05):
            _place(out, _filt(_noise(0.12, rng), 800, 6000) * _decay(int(0.12 * SR), 30) * 0.3, t)
        return out
    if name == "city_day":
        t = _t(d)
        return (_filt(_noise(d, rng), 100, 1500) * 0.12 + _crowd(d, rng, 4, 160) * 0.2) * _env(len(t), 1, 1)
    if name == "typing":
        out = np.zeros(int(d * SR))
        for t in np.cumsum(rng.uniform(0.06, 0.16, int(d * 10))):
            if t < d:
                _place(out, _click(rng, 7000, 350, 0.35), t)
        return out
    raise KeyError(name)


DEFAULT_DUR = 1.5
# Continuous beds sit under the story: quieter, and ducked under the narration with the music (see story.mix).
BEDS = {"rain": 0.32, "rain_inside": 0.35, "wind": 0.45, "sea": 0.5, "fridge_hum": 0.5, "studio_hum": 0.5,
        "city_day": 0.5, "scooter": 0.6, "scooter_idle": 0.6, "tv_static": 0.5}


def effects(cues: list[dict], total: float, beds: bool | None = None) -> np.ndarray:
    """Mix cues into one track. beds=True: only continuous beds; False: only spot effects; None: all.
    Unknown names are skipped (listed in `effects.missing`)."""
    out = np.zeros(int((total + 3) * SR))
    missing: set[str] = set()
    for i, c in enumerate(cues):
        name, t = c["name"], float(c["t"])
        if beds is not None and (name in BEDS) != beds:
            continue
        dur = float(c.get("dur", DEFAULT_DUR))
        rng = np.random.default_rng(_seed(("sfx", name, round(t, 3), i)))
        try:
            x = effect(name, max(0.05, dur), rng)
        except KeyError:
            missing.add(name)
            continue
        _place(out, _norm(x, 1.0) * 0.5 * float(c.get("gain", 1.0)) * BEDS.get(name, 1.0), t)
    effects.missing = sorted(missing)
    out = out[: int((total + 1) * SR)]
    m = np.max(np.abs(out)) if len(out) else 0
    return out / m * 0.9 if m > 0.9 else out


effects.missing = []
NAMES = ("rain rain_inside scooter scooter_idle scooter_rev truck truck_chase engine_off plane_storm plane_land thunder whoosh "
         "memory_whoosh rewind boom crash low_hit sting sting_soft logo_sting phone_ring phones phone_buzz footsteps_run "
         "footsteps_soft footsteps_wet footsteps_boots crowd_argue laugh_soft radar_blip flatline tick clock_chime page_turn paper "
         "sad_trombone_soft pen_click switch lock switches coin grumble keypad door_slam door_creak door_open dead_line error_beep "
         "heartbeat fridge_hum studio_hum splash stairs_bumps horn debris wind tv_static radio_static rifle_lower gasp snore sea "
         "gulls birds sheep munch city_day typing").split()
