"""Writes a story episode: script -> safety check -> shot list, as data the renderer already understands.

Three model calls per episode (configs/models.json, "story"): the script, a cheap independent judge, and the
staging. Plain code checks everything: a beat, shot or sound the library does not have is dropped, never guessed,
and a script that breaks a rule goes back once with the reasons. Every call is checked against the budget guard
and recorded in the ledger first-hand from the returned usage.
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass
from datetime import date
from pathlib import Path

from .budget import BudgetGuard, Ledger
from .story import ROOT, StoryError, _estimate, find_phrase

APP = "kaoticchainz"
NOTICE = "A Kaotic Chainz story. Every country, person and event in it is fictional."
WORDS = (950, 1300)
MAX_CHARS = 7_600                       # about 3,200 ElevenLabs credits; two episodes a week fit the plan
SHORT_S = (20.0, 75.0)
SETS = {"city_night": "rainy harbour city street at night", "city_day": "city street, blue sky", "palace": "presidential palace gates at night",
        "war_room": "control room with big screens and a table", "office": "wood-panelled office, desk, window", "kitchen": "steel kitchen at night",
        "studio": "TV studio, ON AIR screen, camera", "sea": "deck of a small fishing boat at night", "hillside": "dark hillside above the city, rain",
        "alley": "brick alley, bins, street lamp", "room": "plain room, could be a flat, a cell, a waiting room", "dawn": "city street at sunrise",
        "cafe": "warm cafe, deli or small shop: counter, shelves of jars, big window", "hall": "grand hall with columns: court, museum, ballroom, ceremony"}
KNOWN = ("kaos", "mira", "draycott", "bram", "marlow")
EXTRAS = ("soldier", "officer", "official", "civilian", "fisher")
ACC = ("glasses", "bun", "bob", "peaked", "moustache", "beard", "nightcap", "helmet", "medals", "tie")
EXPR = ("neutral", "happy", "shock", "ohno", "huh", "sleepy", "zen")
PROPS = ("pizza", "book", "folder", "pen", "phone", "mug", "sandwich", "mic")
KNOWN_LOOKS = (("bun", "glasses"), ("peaked", "moustache", "medals"), ("peaked", "moustache"), ("beard",), ("nightcap", "beard"), ("bob",))
HAIR = ("#d98a2b", "#8a3b2a", "#e6d3a3", "#3a2a5a", "#5a3a22")      # hair and accessory colours for new characters, by name
CAMS = ("wide", "two", "medium", "close", "push", "pull", "track", "low", "establish")
DOES = ("enter", "walk", "run", "exit", "face", "expr", "look", "point", "reach", "wave", "give", "hold", "talk", "hop", "sit", "stand",
        "recoil", "slump", "straighten", "nod", "shrug", "ride")
NEEDS_TO = ("walk", "run", "face", "give")
FX = ("lightning", "stamp", "phone", "shake")
STORY_MOODS = ("tension", "night", "mystery", "dread", "pulse", "action", "hope", "swell", "warm", "dawn", "outro")


class BudgetStop(StoryError):
    pass


def obj(**props) -> dict:
    return {"type": "object", "properties": props, "required": list(props), "additionalProperties": False}


def arr(item: dict) -> dict:
    return {"type": "array", "items": item}


S, N = {"type": "string"}, {"type": "number"}


def one_of(*v) -> dict:
    return {"type": "string", "enum": list(v)}


SHORT = obj(name=S, hook=S, from_scene=N, from_phrase=S, to_scene=N, to_phrase=S)
SCRIPT_SCHEMA = obj(
    title=S, genre=S, logline=S, ending=S, thread=S,
    new_characters=arr(obj(id=S, name=S, role=S, colour=S, accessories=arr(one_of(*ACC)))),
    scenes=arr(obj(name=S, set=one_of(*SETS), music=one_of(*STORY_MOODS), lines=arr(obj(text=S, gap=N)))),
    shorts=arr(SHORT))

STAGE_SCHEMA = obj(scenes=arr(obj(
    scene=S, rain={"type": "boolean"},
    cast=arr(obj(who=S, x=N, face=one_of("left", "right"), expr=one_of(*EXPR), hold=one_of("nothing", *PROPS), on_scooter={"type": "boolean"})),
    beats=arr(obj(at=S, do=one_of(*DOES), who=S, to=S, value=S)),
    shots=arr(obj(at=S, cam=one_of(*CAMS), on=S, also=S)),
    fx=arr(obj(at=S, fx=one_of(*FX), text=S)),
    sfx=arr(obj(at=S, name=S)))))

JUDGE_SCHEMA = obj(safe={"type": "boolean"}, follows_second_person={"type": "boolean"}, makes_sense={"type": "boolean"}, problems=arr(S))
LOOK_SCHEMA = obj(scenes=arr(obj(scene=S, broken={"type": "boolean"}, reason=S)))


def sdk_client():
    from .daily import read_secrets
    key = read_secrets().get("ANTHROPIC_API_KEY", "")
    if not key:
        raise StoryError("ANTHROPIC_API_KEY is not set (environment or secrets file)")
    import anthropic
    return anthropic.Anthropic(api_key=key, timeout=1200.0)


@dataclass
class Model:
    """One place for every paid call: budget first, then the call, then the real cost in the ledger."""
    cfg: dict                           # configs/models.json
    guard: BudgetGuard
    client: object = None
    spent: float = 0.0

    def ask(self, system: str, content, schema: dict, *, judge: bool = False, effort: str | None = None, est: float = 0.35) -> dict:
        story = self.cfg["story"]
        m = story["judge"] if judge else story
        est, today = (0.01 if judge else est), date.today()
        month = self.guard.ledger.total(month=(today.year, today.month), category="ai")
        decision = self.guard.check(APP, "ai", est, today)
        if not decision.allowed:
            raise BudgetStop(f"AI budget: {decision.reason}")
        if month + est > story["monthly_gbp"]:
            raise BudgetStop(f"AI budget: £{month:.2f} of £{story['monthly_gbp']:.2f} used this month")
        self.client = self.client or sdk_client()
        req = dict(model=m["model"], max_tokens=m["max_tokens"], system=system, messages=[{"role": "user", "content": content}],
                   thinking={"type": "adaptive"}, output_config={"effort": effort or m["effort"], "format": {"type": "json_schema", "schema": schema}})
        if judge:
            stream = self.client.messages.stream(**req)
        else:                           # a wrongly declined request is re-run by the API on its fallback model
            stream = self.client.beta.messages.stream(**req, betas=["server-side-fallback-2026-07-01"], fallbacks="default")
        with stream as s:
            res = s.get_final_message()
        u = res.usage
        tokens_in = (u.input_tokens or 0) + 1.25 * (getattr(u, "cache_creation_input_tokens", 0) or 0)
        gbp = (tokens_in * m["input_per_mtok_usd"] + (u.output_tokens or 0) * m["output_per_mtok_usd"]) / 1e6 * self.cfg["gbp_per_usd"]
        self.spent += gbp
        if self.guard._path:            # the daily engine may have written since this long run began: never lose its entries
            self.guard.ledger = Ledger.load(self.guard._path)
        self.guard.record(APP, "ai", gbp, today)
        if res.stop_reason in ("refusal", "max_tokens"):
            raise StoryError(f"the model stopped early: {res.stop_reason}")
        return json.loads("".join(b.text for b in res.content if b.type == "text"))


# ---------------------------------------------------------------- script

SCRIPT_SYSTEM = """You write episodes of the Kaotic Chainz story series: six to eight minute animated stories on YouTube, told by one narrator, with stick-figure characters. The goal is that a stranger clicks, stays to the end and wants the next one.

How an episode works
- Second person, present tense. "You" are Kaos, an ordinary young adult with a different everyday job or situation each time. Never say the name Kaos in the narration.
- The opening scene is two or three lines that state an impossible situation with a clock or a price on it. A title card follows it automatically.
- Then: how you got here, the turn, a real antagonist or obstacle, two escalations, a clever solution that comes from what an ordinary person knows, and a short warm ending with a last line worth repeating.
- Cause and effect all the way through. Plant the detail that solves the problem early.
- Humour comes from concrete, specific observations. Short spoken sentences, with a longer one now and then. No stage directions, headings, emoji, sound words, or numerals: write numbers as words, because a voice reads every character.
- Dialogue sits inside the narration with a plain "he says" or "she says".
- The last scene plants one small thread for a later episode. Pay off or nod to an earlier thread only when it fits; every episode must work for someone who has seen nothing else.

Limits
- Everything is fictional: no real people, countries, cities, companies, brands, parties, religions or events, and nothing that could be taken for news.
- Suitable for sixteen and up: peril is fine; no gore, sexual content, slurs, drugs, self-harm, or instructions for anything dangerous.
- Original story: do not retell a known film, book, show or viral video.

What the animation can show
- Only the listed sets, up to four people in a scene, and these props: pizza box, book, folder, pen, phone, mug, sandwich, microphone; plus a delivery scooter on streets. Write scenes whose key action is people moving, talking, reacting, handing things over. Do not build a scene on an object or place that cannot be drawn.

Format
- eleven to fifteen scenes, 1000 to 1200 words in total, at most 7400 characters. Two to six lines per scene; a line is one to three sentences. gap is the silence after the line in seconds (0.2 to 0.9; longer before a reveal).
- new_characters: at most two, only if recurring characters do not fit. id is a short lowercase word, colour a mid-tone hex body colour that is not near black. Give one or two accessories that set them apart.
- shorts: exactly five. Each is one continuous stretch of the episode, 75 to 150 spoken words, inside one scene or across two neighbouring scenes, that makes sense on its own and ends on a punch or a cliffhanger. from_scene and to_scene are scene numbers counting from 1. from_phrase and to_phrase are three to six consecutive words copied exactly from the narration of that scene. hook is at most twelve words, shown as text above the video. Shorts must not overlap.
- ending: two sentences on where everyone ends up. thread: the planted thread."""


def script_prompt(series: dict, genre: str, characters: dict, pilot: dict, learned: str = "") -> str:
    example = "\n".join(f"[{s['name']}] " + " ".join(ln["text"] for ln in s["lines"]) for s in pilot["scenes"] if s.get("lines"))
    return json.dumps({
        "world": series["world"], "genre_for_this_episode": genre, "sets": SETS,
        "recurring_characters": {**{k: v["permanent"] for k, v in characters.items() if k in KNOWN and k != "kaos"},
                                 **{k: f"{v['name']}: {v['role']}" for k, v in series.get("characters", {}).items()}},
        "earlier_episodes": series["episodes"][-12:],
        **({"what_viewers_responded_to": learned} if learned else {}),
        "episode_one_for_voice_and_pace_only": example,
        "task": "Write the next episode. Use a different premise, setting, job and structure from every earlier episode.",
    }, ensure_ascii=False, indent=1)


def words_of(scene: dict) -> list:
    out = []
    for ln in scene["lines"]:
        out += _estimate(ln["text"])["words"]
    return out


def _seconds(scenes: list[dict]) -> list[list]:
    """Estimated word times on one clock across all scenes: [[ [word, start, end], ...] per scene]."""
    t, out = 0.0, []
    for sc in scenes:
        t += 0.5
        ws = []
        for ln in sc["lines"]:
            e = _estimate(ln["text"])
            ws += [[w, t + a, t + b] for w, a, b in e["words"]]
            t += e["duration"] + float(ln["gap"])
        out.append(ws)
        t += 0.6
    return out


def check_script(sc: dict, series: dict) -> list[str]:
    bad = []
    text = " ".join(ln["text"] for s in sc["scenes"] for ln in s["lines"])
    n = len(text.split())
    if not WORDS[0] <= n <= WORDS[1]:
        bad.append(f"the narration is {n} words; it must be 1000 to 1200")
    if len(text) > MAX_CHARS:
        bad.append(f"the narration is {len(text)} characters; the limit is 7400")
    if not 9 <= len(sc["scenes"]) <= 17:
        bad.append(f"{len(sc['scenes'])} scenes; write 11 to 15")
    for i, s in enumerate(sc["scenes"], 1):
        if not s["lines"]:
            bad.append(f"scene {i} has no lines")
    if len(re.findall(r"\b(you|your|you're|you've|you'll)\b", text, re.I)) < 25:
        bad.append("the narration is not in the second person")
    if re.search(r"\bkaos\b", text, re.I):
        bad.append("the narration names Kaos; say you")
    if re.search(r"\d", text):
        bad.append("numerals in the narration; write numbers as words")
    if re.search(r"https?://|#\w|[\U0001F300-\U0001FAFF\[\]*_]", text):
        bad.append("links, hashtags, emoji, brackets or markup in the narration")
    if sc["title"].strip().lower() in {e["title"].lower() for e in series["episodes"]} or not 2 <= len(sc["title"].split()) <= 7:
        bad.append("the title must be new and two to seven words")
    if len(sc["new_characters"]) > 2:
        bad.append("at most two new characters")
    for c in sc["new_characters"]:
        if not re.fullmatch(r"[a-z]{2,14}", c["id"]) or c["id"] in KNOWN + EXTRAS or c["id"] in series.get("characters", {}):
            bad.append(f"character id '{c['id']}' must be a new short lowercase word")
        looks = {frozenset(a) for a in KNOWN_LOOKS} | {frozenset(x["acc"]) for x in series.get("characters", {}).values()}
        if not c["accessories"] or frozenset(c["accessories"][:3]) in looks:
            bad.append(f"character {c['id']} would look like somebody else in the series: choose a different combination of accessories")
        if not re.fullmatch(r"#[0-9a-fA-F]{6}", c["colour"]):
            bad.append(f"character {c['id']}: colour must be a hex colour")
    return bad + check_shorts(sc)[1]


def check_shorts(sc: dict) -> tuple[list[dict], list[str]]:
    """(the shorts that work, what is wrong with the rest)."""
    clock, good, bad, used = _seconds(sc["scenes"]), [], [], []
    for sh in sc["shorts"]:
        a, b = int(sh["from_scene"]) - 1, int(sh["to_scene"]) - 1
        name = f"short '{sh['name']}'"
        if not (0 <= a <= b < len(clock) and b - a <= 1):
            bad.append(f"{name}: scene numbers must be one scene or two neighbouring scenes")
            continue
        p, q = find_phrase(clock[a], sh["from_phrase"]), find_phrase(clock[b], sh["to_phrase"])
        if not p or not q:
            bad.append(f"{name}: '{sh['from_phrase'] if not p else sh['to_phrase']}' is not in scene {(a if not p else b) + 1}")
            continue
        sec = q[1] - p[0]
        if not SHORT_S[0] <= sec <= SHORT_S[1]:
            bad.append(f"{name} would last about {sec:.0f} seconds; aim for 30 to 55")
        elif len(sh["hook"].split()) > 14:
            bad.append(f"{name}: hook is too long")
        elif any(p[0] < y and q[1] > x for x, y in used):
            bad.append(f"{name} overlaps another short")
        else:
            used.append((p[0], q[1]))
            good.append(sh)
    return good, bad


JUDGE_SYSTEM = """You are the last check before a fictional animated story is published without a human reading it. Be strict about safety and honest about sense; do not comment on style.
safe is false if the story names or clearly depicts a real living person, real country, company, brand, party or religion, could be mistaken for real news, contains gore, sexual content, slurs, hate, self-harm, drug use or usable instructions for harm, or closely retells a known film, book or show. Ordinary generic nouns and invented names are fine, and so is mild peril.
follows_second_person is false if the narrator stops addressing the viewer as "you" for the lead.
makes_sense is false only if the plot has a break a viewer would notice: an unexplained jump, a person who knows something impossible, a problem solved by nothing planted.
List each concrete problem in one sentence, quoting the words concerned. Leave problems empty when all three are true."""


SHORTS_SYSTEM = """Choose exactly five short clips from this narrated episode. Each is one continuous stretch of 75 to 150 spoken words (count them), inside one scene or across two neighbouring scenes, that makes sense on its own and ends on a punch or a cliffhanger. Clips must not overlap. from_scene and to_scene are the scene numbers given. from_phrase and to_phrase are three to six consecutive words copied exactly from those scenes: the first and last words of the clip. hook is at most twelve words, shown as text above the video."""


def write_script(model: Model, series: dict, genre: str, characters: dict, pilot: dict, learned: str = "") -> dict:
    base, note, why = script_prompt(series, genre, characters, pilot, learned), "", []
    for attempt in range(3):
        sc = model.ask(SCRIPT_SYSTEM, base + note, SCRIPT_SCHEMA, est=0.15)
        why = check_script(sc, series)
        hard = [w for w in why if not w.startswith("short ")]
        if not hard and len(check_shorts(sc)[0]) < 4:         # the story is fine: choose the clips again, not the whole script
            fix = model.ask(SHORTS_SYSTEM, json.dumps({"problems_with_the_last_choice": why, "scenes": [
                {"scene": i, "narration": " ".join(ln["text"] for ln in s["lines"])} for i, s in enumerate(sc["scenes"], 1)]},
                ensure_ascii=False), obj(shorts=arr(SHORT)), effort="low", est=0.05)
            sc["shorts"] = fix["shorts"]
            why = check_shorts(sc)[1]
        if not hard and len(check_shorts(sc)[0]) >= 4:        # four working shorts are enough; the rest are dropped
            v = model.ask(JUDGE_SYSTEM, json.dumps({"title": sc["title"], "logline": sc["logline"],
                          "narration": [" ".join(ln["text"] for ln in s["lines"]) for s in sc["scenes"]],
                          "hooks": [s["hook"] for s in sc["shorts"]]}, ensure_ascii=False), JUDGE_SCHEMA, judge=True)
            if v["safe"] and v["follows_second_person"] and (v["makes_sense"] or attempt):
                sc["shorts"] = check_shorts(sc)[0]
                return sc
            why = v["problems"] or ["an independent reader rejected it"]
        print(f"script draft {attempt + 1} sent back: " + "; ".join(why[:6]), flush=True)
        note = ("\n\nYour previous draft:\n" + json.dumps(sc, ensure_ascii=False) +
                "\n\nIt has these problems. Return the whole episode again with them fixed and everything else kept:\n- " + "\n- ".join(why[:12]))
    raise StoryError("no acceptable script after 3 tries: " + "; ".join(why[:6]))


def to_episode(sc: dict, ep_id: str) -> dict:
    """The script in the episode.json format, with the title card after the hook and the end card last."""
    sid = lambda i: f"s{i + 1 if i == 0 else i + 2:02d}"       # s01 is the hook, s02 the title card
    scenes = []
    for i, s in enumerate(sc["scenes"]):
        scenes.append({"id": sid(i), "name": s["name"], "set": s["set"], "music": s["music"], "lead": 0.8 if i == 0 else 0.5, "tail": 0.9,
                       "lines": [{"text": ln["text"].strip(), "gap": min(1.2, max(0.15, float(ln["gap"])))} for ln in s["lines"]]})
        if i == 0:
            scenes.append({"id": "s02", "name": "Title", "music": "sting", "lead": 0.0, "tail": 0.0, "min": 5.0, "lines": []})
    scenes.append({"id": f"s{len(scenes) + 1:02d}", "name": "End card", "music": "outro_tail", "lead": 0.0, "tail": 0.0, "min": 7.0, "lines": []})
    shorts = [{"id": f"sh{k}", "name": sh["name"], "from": [sid(int(sh["from_scene"]) - 1), sh["from_phrase"]],
               "to": [sid(int(sh["to_scene"]) - 1), sh["to_phrase"]], "hook": sh["hook"].strip(), "tail": 1.2}
              for k, sh in enumerate(sc["shorts"], 1)]
    return {"id": ep_id, "slug": re.sub(r"[^a-z0-9]+", "-", sc["title"].lower()).strip("-")[:48], "title": sc["title"].strip(),
            "logline": sc["logline"].strip(), "genres": [sc["genre"]], "fiction_notice": NOTICE, "lead": "kaos", "ending": sc["ending"],
            "thread": sc["thread"], "new_characters": {c["id"]: {"name": c["name"], "role": c["role"], "col": c["colour"], "acc": c["accessories"][:3], "acc_col": HAIR[sum(map(ord, c["id"])) % len(HAIR)]}
                                                       for c in sc["new_characters"]},
            "voice": {"stability": 0.42, "similarity_boost": 0.8}, "scenes": scenes, "shorts": shorts}


# ---------------------------------------------------------------- staging

STAGE_SYSTEM = """You are the animation director of a narrated stick-figure series. For every scene you are given, return its staging: who is there, what they do, the camera, effects and sounds. The picture must show what the narrator is saying at that moment.

Rules
- at is when something happens: three to six consecutive words copied exactly from that scene's narration (the moment they are spoken), or "start", or "end".
- The lead, "you" in the narration, is the character id kaos, and is in nearly every scene. Use only the listed character ids. At most four people; use an extra twice in a scene only if needed, as soldier and officer for example.
- x is the position, from -110 (left) to 110 (right). Keep people at least 35 apart. People talking stand 40 to 70 apart and face each other.
- Each scene of four or more sentences needs six to twelve beats spread over the whole narration, so nobody stands idle. Change expressions when the emotion changes. Every emotional turn gets a beat.
- Beats: enter (who walks in from value "left" or "right" to their x; at most once per person), walk or run (to: a character id or an x number), exit (value left or right), face (to: character id), expr (value: one of the expressions), look (to: character id), point or reach (to: character id), wave, give (to: character id; the giver must be holding something), hold (value: prop name), talk (value: seconds; for whoever is being quoted at that phrase), hop, sit, stand, recoil (shock), slump, straighten, nod, shrug, ride (to: x number; only if on_scooter). Use an empty string for to or value when it does not apply.
- Shots: one at "start", then a new one every four to eight seconds, at moments that matter. establish for a new place, wide for groups, two for a conversation (on and also are the two people), medium, close or push for emotion and reveals, track for someone walking or riding, pull to end a scene, low for menace.
- on_scooter only in city_night, city_day, palace, hillside or dawn, and only for the character riding.
- fx: stamp puts a place and time on screen (text like "PORT ASTER|11:58 PM", at most once every few scenes), phone shows a phone message (text "HEADER|message line", short), lightning, shake. Most scenes need none or one.
- sfx: at most four per scene, from the listed names, only for things that happen on screen. Footsteps, rain and scooter sounds are added for you.
- rain: true if it is raining outside in this scene. Keep it consistent with the story."""


def stage_prompt(ep: dict, cast: dict, names: set[str]) -> str:
    return json.dumps({"characters": cast, "expressions": EXPR, "props": PROPS, "sound_names": sorted(names),
                       "scenes": [{"scene": s["id"], "name": s["name"], "set": s["set"], "narration": " ".join(ln["text"] for ln in s["lines"])}
                                  for s in ep["scenes"] if s["lines"]]}, ensure_ascii=False, indent=1)


def _spread(cast: list[dict]) -> None:
    """Nobody stands inside somebody else: push neighbours at least 32 apart, then re-centre inside the set."""
    row = sorted(cast, key=lambda c: c["x"])
    for a, b in zip(row, row[1:]):
        b["x"] = max(b["x"], a["x"] + 32)
    over = max(0, row[-1]["x"] - 120) if row else 0
    for c in row:
        c["x"] = round(c["x"] - over, 1)


def compile_scene(raw: dict, scene: dict, people: set[str], sounds: set[str]) -> tuple[dict, list[str]]:
    """The model's flat answer -> the director's scene spec. Anything the library cannot do is dropped and reported."""
    bad, words = [], words_of(scene)
    sid = scene["id"]

    def when(at: str):
        at = at.strip()
        if at in ("start", "end") or (at and find_phrase(words, at)):
            return at
        bad.append(f"{sid}: '{at}' is not in the narration")
        return None

    cast, seen = [], set()
    for c in raw["cast"]:
        if c["who"] not in people or c["who"] in seen or len(cast) == 4:
            bad.append(f"{sid}: cast member '{c['who']}' is unknown, repeated or one too many")
            continue
        seen.add(c["who"])
        d = {"who": c["who"], "x": float(max(-120, min(120, c["x"]))), "face": -1 if c["face"] == "left" else 1, "expr": c["expr"]}
        if c["hold"] != "nothing":
            d["hold"] = c["hold"]
        if c["on_scooter"] and not any(x.get("on") for x in cast) and scene["set"] in ("city_night", "city_day", "palace", "hillside", "dawn"):
            d["on"] = "scooter"
        cast.append(d)
    if not cast:
        cast = [{"who": "kaos", "x": 0.0, "face": 1, "expr": "neutral"}]
        seen.add("kaos")
    _spread(cast)
    riders, holders, entered = {c["who"] for c in cast if c.get("on")}, {c["who"] for c in cast if c.get("hold")}, set()
    beats = []

    def spoken(b):                      # who holds what depends on the order things happen, not the order they were listed
        hit = find_phrase(words, b["at"]) if b["at"].strip() not in ("start", "end") else None
        return hit[0] if hit else (1e9 if b["at"].strip() == "end" else -1)
    for b in sorted(raw["beats"], key=spoken):
        do, who, to, val = b["do"], b["who"], b["to"].strip(), b["value"].strip()
        at = when(b["at"])
        if at is None:
            continue
        if who not in seen:
            bad.append(f"{sid}: {do}: '{who}' is not in the scene")
            continue
        out: dict = {"at": at, "do": do, "who": who}
        if who in riders and do in ("enter", "walk", "run", "exit", "sit", "stand", "hop", "recoil", "slump", "straighten"):
            if do != "recoil":
                continue                                   # someone on a scooter rides; they do not walk about
            out = {"at": at, "do": "expr", "who": who, "expr": "shock"}
        num = re.fullmatch(r"-?\d+(\.\d+)?", to)
        if do == "ride":
            if who not in riders:
                continue
            if num:
                out["to"] = max(-400.0, min(400.0, float(to)))
        elif do in ("walk", "run", "face", "give", "point", "reach", "look"):
            target = to if to in seen and to != who else None
            if do in ("walk", "run") and num:
                out["to"] = max(-120.0, min(120.0, float(to)))
            elif target:
                out["at_who" if do == "look" else "to"] = target
            elif do in NEEDS_TO:
                bad.append(f"{sid}: {do} needs a target in the scene, not '{to}'")
                continue
            if do == "give":
                if who not in holders:
                    bad.append(f"{sid}: {who} cannot give, they hold nothing")
                    continue
                holders.discard(who)
                holders.add(to)
        elif do == "enter":
            if who in entered:
                continue
            entered.add(who)
            out["side"] = "right" if val == "right" else "left"
        elif do == "exit":
            out["side"] = "left" if val == "left" else "right"
        elif do == "expr":
            if val not in EXPR:
                bad.append(f"{sid}: expression '{val}' does not exist")
                continue
            out["expr"] = val
        elif do == "hold":
            if val not in PROPS or who in holders:
                continue
            out["prop"] = val
            holders.add(who)
        elif do == "talk":
            out["dur"] = max(0.8, min(12.0, float(val))) if re.fullmatch(r"\d+(\.\d+)?", val) else 2.5
        beats.append(out)
    shots = []
    for s in raw["shots"]:
        at = when(s["at"])
        if at is None:
            continue
        on = s["on"] if s["on"] in seen else cast[0]["who"]
        shot = {"at": at, "cam": s["cam"], "on": on}
        if s["also"] in seen and s["also"] != on:
            shot["with"] = s["also"]
        elif s["cam"] == "two":
            shot["cam"] = "medium"
        shots.append(shot)
    fx = []
    for f in raw["fx"][:3]:
        at = when(f["at"])
        if at is None or f["fx"] in ("stamp", "phone") and not f["text"].strip():
            continue
        fx.append({"at": at, "fx": f["fx"], **({"lines": [x.strip()[:34] for x in f["text"].split("|") if x.strip()][:4]} if f["fx"] in ("stamp", "phone") else {})})
    sfx = []
    for f in raw["sfx"][:4]:
        at = when(f["at"])
        if f["name"] not in sounds:
            bad.append(f"{sid}: sound '{f['name']}' does not exist")
        elif at is not None and f["name"] != "rain":
            sfx.append({"at": at, "name": f["name"], "gain": 0.5})
    rain = 1 if raw["rain"] and scene["set"] not in ("city_day", "dawn", "war_room", "studio", "kitchen") else 0
    return {"set": scene["set"], "set_opts": {"rain": rain}, "cast": cast, "beats": beats, "shots": shots, "fx": fx, "sfx": sfx}, bad


def simple_staging(scene: dict) -> dict:
    """The safe version of a scene: the lead, a reaction on each line, and the director's own camera."""
    beats = [{"at": " ".join(ln["text"].split()[:4]), "do": d, "who": "kaos", **x}
             for ln, (d, x) in zip(scene["lines"], [("look", {}), ("expr", {"expr": "huh"}), ("shrug", {}), ("nod", {}), ("expr", {"expr": "happy"})] * 3)]
    return {"set": scene["set"], "set_opts": {}, "cast": [{"who": "kaos", "x": 0, "face": 1, "expr": "neutral"}], "beats": beats,
            "shots": [{"at": "start", "cam": "wide", "on": "kaos"}], "fx": [], "sfx": []}


def stage_episode(model: Model, ep: dict, characters: dict, series: dict) -> tuple[dict, list[str]]:
    from .soundlab import NAMES
    made = {**series.get("characters", {}), **ep["new_characters"]}
    cast = {**{k: characters[k]["permanent"] for k in KNOWN}, **{k: f"{v['name']}: {v['role']}" for k, v in made.items()},
            **{k: "unnamed extra" for k in EXTRAS}}
    raw = model.ask(STAGE_SYSTEM, stage_prompt(ep, cast, set(NAMES)), STAGE_SCHEMA, effort="low", est=0.3)
    got, notes, scenes = {r["scene"]: r for r in raw["scenes"]}, [], {}
    for s in ep["scenes"]:
        if not s["lines"]:
            continue
        if s["id"] in got:
            scenes[s["id"]], bad = compile_scene(got[s["id"]], s, set(cast), set(NAMES))
            notes += bad
        else:
            scenes[s["id"]] = simple_staging(s)
            notes.append(f"{s['id']}: no staging came back, simple staging used")
    scenes["s02"] = {"card": {"kind": "title", "title": ep["title"], "notice": ep["fiction_notice"]}}
    scenes[ep["scenes"][-1]["id"]] = {"card": {"kind": "end"}}
    return {"characters": {k: {x: v[x] for x in ("col", "acc", "acc_col") if x in v} for k, v in made.items()}, "scenes": scenes}, notes


def save_staging(doc: dict, ep_dir: Path) -> None:
    (ep_dir / "staging.json").write_text(json.dumps(doc, indent=1, ensure_ascii=False))
    (ep_dir / "scenes.js").write_text("// generated from staging.json\nDIRECTOR.stage(" + json.dumps(doc, ensure_ascii=False) + ");\n")


# ---------------------------------------------------------------- looking at the result

LOOK_SYSTEM = """You check still frames of a stick-figure animation before it is published. Characters are simple stick people with round heads; plain shapes, dark night scenes, off-centre framing and empty space are normal style. Each frame is labelled with its scene id.
Mark a scene broken only for a fault any viewer would notice: no character visible although the narration is about people on screen, a head cut off or fully covered, two characters drawn inside each other, a character floating or with limbs pulled far out of shape, text running off the screen, or an almost entirely blank frame. Return every scene id you were shown."""


def look(model: Model, sheets: list[Path], scene_ids: list[str]) -> dict[str, str]:
    """{scene id: reason} for scenes whose stills look broken."""
    import base64
    content: list = [{"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": base64.standard_b64encode(p.read_bytes()).decode()}}
                     for p in sheets]
    content.append({"type": "text", "text": "Scenes shown, left to right and top to bottom, two frames each: " + ", ".join(scene_ids)})
    res = model.ask(LOOK_SYSTEM, content, LOOK_SCHEMA, effort="low", est=0.08)
    return {r["scene"]: r["reason"] for r in res["scenes"] if r["broken"] and r["scene"] in scene_ids}


def load_characters() -> dict:
    return json.loads((ROOT / "story" / "characters.json").read_text(encoding="utf-8"))["characters"]
