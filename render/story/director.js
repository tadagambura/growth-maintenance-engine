// DIRECTOR: turns a declarative shot list (JSON, written by the story writer) into CINE scenes.
// No code per episode: a scene is a set, a cast, beats cued by spoken phrases, shots, effects and sound cues.
//
// scene = {
//   set: "city_night" | ... (SETS.names()), set_opts: {rain, flash, night, live, doorOpen, gateOpen, alarm, dawn, sign},
//   cast: [{id, who, x, face, expr, hold, on: "scooter"}],
//   beats: [{at, do, who, ...}], shots: [{at, cam, on, with}], fx: [{at, fx, ...}], sfx: [{at, name, dur, gain}],
//   card: {kind: "title"|"document"|"end", ...}             (a full-screen card scene instead of a set)
// }
// at: a phrase from the scene's narration (when it is spoken), a number of seconds, "start" or "end".
var DIRECTOR = (() => {
  const { clamp, lerp, ease } = CINE;
  const smooth = (t, a, b) => ease.sine(clamp((t - a) / Math.max(1e-6, b - a), 0, 1));
  const PROPS = { pizza: "pizzaBox", pizzaBox: "pizzaBox", book: "book", folder: "folder", pen: "pen", rifle: "rifle", phone: "phoneHand",
    mug: "mug", sandwich: "sandwich", mic: "mic" };
  const WALK = 54, RUN = 115, COME = 190;                       // world units per second
  const wrap = (s, n) => s.split(" ").reduce((a, w) => { const l = a[a.length - 1]; if (l && (l + " " + w).length <= n) a[a.length - 1] = l + " " + w; else a.push(w); return a; }, []);
  const HEAD = 76;                                 // head height above the floor for a man of scale 1

  function scooter(K, x0) {
    const prop = K.w.prop(KIT.scooter, { x: x0, y: 106, z: 0.5, face: 1, lamp: true, box: true });
    const legs = [];                               // [t0, t1, x0, x1]
    const xAt = (t) => { let x = x0; for (const [a, b, p, q] of legs) { if (t >= b) x = q; else if (t > a) x = lerp(p, q, ease.io((t - a) / (b - a))); } return x; };
    K.every((t) => { const x = xAt(t); prop.spin = (prop.spin || 0) + (x - prop.x) / 5; if (x !== prop.x) prop.face = x > prop.x ? 1 : -1; prop.x = x; });
    return { prop, legs, xAt, state: () => ({ x: prop.x, y: prop.y, face: prop.face, lean: 0 }) };
  }

  function card(K, spec) {
    const end = spec.kind === "end";
    let kaos = null;
    if (end) { kaos = CAST.make(K, "kaos", { x: 0, face: 1, expr: "happy" }); for (let t = 0.6; t < K.dur - 0.6; t += 1.0) { kaos.reach(K.tl, t, 0.25, "r", [16, 20], -4); kaos.reach(K.tl, t + 0.5, 0.25, "r", [10, 22], -4); } K.sfx("logo_sting", 0.3, { gain: 0.7 }); }
    else K.sfx(spec.kind === "title" ? "sting" : "paper", 0.2, { gain: 0.6 });
    return [{ start: 0, fadeIn: 0.4, fadeOut: 0.6, grain: 0.1, cam: () => ({ x: 0, y: 70, z: 1 }), draw: (D, t) => {
      D.sky([[0, "#141414"], [1, "#141414"]]);
      const W = D.W, H = D.H, a = clamp((t - 0.2) / 0.5, 0, 1);
      if (end) {
        const cw = W * 0.34, ch = cw * 0.62, cx = (W - cw) / 2, cy = H * 0.12;
        D.screen((g) => { g.fillStyle = "#c0ecd8"; g.beginPath(); g.roundRect(cx, cy, cw, ch, 30); g.fill(); });
        D.g.save(); D.g.beginPath(); D.g.roundRect(cx, cy, cw, ch, 30); D.g.clip();
        const s = ch / 104; D.g.setTransform(s, 0, 0, s, cx + cw / 2, cy - 6 * s); K.w.draw(D.g); D.g.restore();
        D.screen((g) => { g.textAlign = "center"; g.globalAlpha = a;
          g.fillStyle = "#f6f1e7"; g.font = '70px "Bagel Fat One"'; g.fillText("A Kaotic Chainz Production", W / 2, cy + ch + 120);
          g.fillStyle = "#c6f432"; g.font = '44px "Bagel Fat One"'; g.fillText(spec.next || "New stories every Tuesday and Friday", W / 2, cy + ch + 200);
          g.fillStyle = "#ff4d2e"; g.font = '34px "Bagel Fat One"'; g.fillText("Subscribe so you don't miss the next one", W / 2, cy + ch + 260);
          g.textAlign = "left"; });
        return;
      }
      D.screen((g) => {
        g.textAlign = "center"; g.globalAlpha = a;
        if (spec.kind === "title") {
          g.fillStyle = "#f6f1e7"; g.font = `${Math.round(H * 0.11)}px "Bagel Fat One"`; g.fillText(spec.title || "", W / 2, H * 0.47);
          g.fillStyle = "#c6f432"; g.font = `${Math.round(H * 0.04)}px "Bagel Fat One"`; g.fillText(spec.sub || "A KAOTIC CHAINZ STORY", W / 2, H * 0.57);
          g.fillStyle = "#8a8a8a"; g.font = `${Math.round(H * 0.022)}px "DejaVu Sans Mono", monospace`; g.fillText(spec.notice || "", W / 2, H * 0.88);
        } else {                                   // document: a paper card with a heading and a body
          const cw = W * 0.5, ch = H * 0.66, x = (W - cw) / 2, y = (H - ch) / 2;
          g.fillStyle = "#e9dcb8"; g.beginPath(); g.roundRect(x, y, cw, ch, 10); g.fill(); g.strokeStyle = "#6b5a3a"; g.lineWidth = 4; g.strokeRect(x + 16, y + 16, cw - 32, ch - 32);
          g.fillStyle = "#3a2a1a"; g.font = `bold ${Math.round(H * 0.05)}px serif`; g.fillText(spec.title || "", W / 2, y + ch * 0.18);
          g.font = `${Math.round(H * 0.03)}px serif`; const words = (spec.body || "").split(" "); let line = "", ly = y + ch * 0.32; const shown = Math.floor(words.length * clamp((t - 0.6) / Math.max(1, K.dur * 0.6), 0, 1));
          words.slice(0, shown).forEach((w) => { const tt = line ? line + " " + w : w; if (g.measureText(tt).width > cw * 0.78) { g.fillText(line, W / 2, ly); ly += H * 0.045; line = w; } else line = tt; });
          if (line) g.fillText(line, W / 2, ly);
        }
        g.textAlign = "left";
      });
    } }];
  }

  function build(spec) {
    return (K) => {
      const T = (at, dflt = 0) => at === undefined || at === null ? dflt : typeof at === "number" ? clamp(at, 0, K.dur) : at === "start" ? 0 : at === "end" ? Math.max(0, K.dur - 0.6) : K.at(at, dflt / Math.max(1, K.dur));
      const Tend = (at) => typeof at === "string" && !["start", "end"].includes(at) ? K.end(at) : T(at, K.dur);
      if (spec.card) return card(K, spec.card);
      const set = SETS[spec.set] || SETS.city_night, o = { ...(spec.set_opts || {}) };
      const men = {}, props = {};
      let sc = null;
      for (const c of spec.cast || []) {
        // someone who enters during the scene starts off screen
        const ent = (spec.beats || []).find((b) => b.do === "enter" && b.who === (c.id || c.who)), home = ent?.to ?? c.x ?? 0;
        const x0 = ent ? home + (ent.side === "right" ? COME : -COME) : c.x ?? 0;
        const m = CAST.make(K, c.who, { x: x0, face: ent ? (ent.side === "right" ? -1 : 1) : c.face ?? 1, expr: c.expr || "neutral", y: set.floor ?? null });
        m._home = home; m._off = x0; m._in = ent ? T(ent.at, 0) : -1; m._there = ent ? m._in + COME / (ent.run ? RUN : WALK) : -1; m._out = Infinity;
        men[c.id || c.who] = m; m._x = x0;      // _x: where the plan has put them so far (for distances)
        if (c.hold && PROPS[c.hold]) { const p = K.w.prop(KIT[PROPS[c.hold]], { z: 2, steam: c.hold.startsWith("pizza") ? 1 : 0 }); p.w = K.w; p.attach(m, "r", 0, 0, 0); if (c.on !== "scooter") m.carry(K.tl, 0, "r", 11, -36); props[c.id || c.who] = p; }
        if (c.on === "scooter") { sc = sc || scooter(K, (c.x ?? 0) + 6); const riding = { on: true }; m._ride = riding; CAST.ride(K, m, () => (riding.on ? sc.state() : null), { back: !!c.back }); }
      }
      const who = (id) => men[id] || Object.values(men).find((m) => m.who === id);
      const posX = (id) => { const m = who(id); return m ? m.rx.v : (typeof id === "number" ? id : 0); };
      const planX = (id) => who(id)?._x ?? 0;
      // ---- beats, in the order they happen
      spec.beats = (spec.beats || []).map((b) => ({ ...b, _t: T(b.at, 0) })).sort((a, b) => a._t - b._t);
      for (const b of spec.beats || []) {
        const m = who(b.who), t = T(b.at, 0);
        if (!m && !["ride"].includes(b.do)) continue;
        switch (b.do) {
          case "enter": { const x1 = m._home; m.walk(K.tl, t, Math.abs(x1 - m._x) / (b.run ? RUN : WALK), x1); m._x = x1; K.sfx(b.run ? "footsteps_run" : "footsteps_soft", t, { dur: Math.abs(x1 - m._off) / (b.run ? RUN : WALK), gain: 0.35 }); break; }
          case "walk": case "run": { const tx = typeof b.to === "string" ? planX(b.to) : b.to ?? m._x, x1 = typeof b.to === "string" ? tx - (b.gap ?? 34) * (Math.sign(tx - m._x) || 1) : tx; const d = Math.max(0.4, Math.abs(x1 - m._x) / (b.do === "run" ? RUN : WALK)); m.walk(K.tl, t, d, x1); m._x = x1; K.sfx(b.do === "run" ? "footsteps_run" : "footsteps_soft", t, { dur: d, gain: 0.35 }); break; }
          case "exit": { m._out = t + 0.8; const x1 = m._x + (b.side === "left" ? -300 : 300); m._x = x1; m.walk(K.tl, t, 300 / (b.run ? RUN : WALK), x1); break; }
          case "face": K.tl.at(t, () => { m.face = typeof b.to === "string" ? Math.sign(posX(b.to) - m.rx.v) || 1 : (b.dir ?? 1); }); break;
          case "expr": m.face_(K.tl, t, b.expr || "neutral"); break;
          case "look": K.tl.at(t, () => m.to(K.tl, t, 0.4, { look: [typeof b.at_who === "string" ? posX(b.at_who) : m.rx.v + m.face * 60, b.up ? 0 : (who(b.at_who)?.floor.v ?? 106) - HEAD] })); break;
          case "point": case "reach": { const tx = typeof b.to === "string" ? m._x + Math.sign(planX(b.to) - m._x) * 30 : m._x + (b.dir ?? m.face) * 30, ty = m.floor.v - (b.do === "point" ? 62 : 50); m.reach(K.tl, t, 0.35, b.hand || "r", [tx, ty], -4); m.relax(K.tl, t + (b.hold ?? 1.4), b.hand || "r"); break; }
          case "wave": for (let k = 0; k < 3; k++) { m.reach(K.tl, t + k * 0.5, 0.25, "r", [m._x + 14, m.floor.v - 96], -4); m.reach(K.tl, t + k * 0.5 + 0.25, 0.25, "r", [m._x + 8, m.floor.v - 92], -4); } m.relax(K.tl, t + 1.6, "r"); break;
          case "give": { const p = props[b.who] || props[Object.keys(men).find((k) => men[k] === m)]; const to = who(b.to); if (p && to) { CAST.pass(K, m, to, p, t); props[b.to] = p; } break; }
          case "hold": { const p = K.w.prop(KIT[PROPS[b.prop] || "phoneHand"], { z: 2, x: -9999 }); p.w = K.w; K.tl.at(t, () => p.attach(m, b.hand || "r", 0, 0, 0)); m.carry(K.tl, t, b.hand || "r", 11, -40); props[b.who] = p; break; }
          case "talk": K.talk(m, t, b.until ? Tend(b.until) : Math.min(K.dur, t + (b.dur ?? 3))); break;
          case "hop": m.hop(K.tl, t, b.h ?? 14); break;
          case "sit": m._seat = CAST.sit(K, m, t, m._x); break;
          case "stand": { const seat = m._seat; K.tl.at(t, () => { if (seat) seat.on = false; }); m.stand(K.tl, t); break; }
          case "recoil": m.face_(K.tl, t, "shock"); m.to(K.tl, t, 0.15, { lean: -0.22 * m.face, crouch: 4 }); m.to(K.tl, t + 0.7, 0.6, { lean: 0, crouch: 0 }); K.sfx("gasp", t, { gain: 0.4 }); break;
          case "slump": m.face_(K.tl, t, b.expr || "ohno"); m.to(K.tl, t, 1.2, { crouch: 6, lean: 0.12 * m.face, tilt: 0.2 }); break;
          case "straighten": m.face_(K.tl, t, b.expr || "neutral"); m.to(K.tl, t, 1.0, { crouch: 0, lean: -0.03 * m.face, tilt: 0 }); break;
          case "nod": m.to(K.tl, t, 0.2, { tilt: 0.25 }); m.to(K.tl, t + 0.25, 0.25, { tilt: 0 }); break;
          case "shrug": m.reach(K.tl, t, 0.25, "l", [m._x - 14, m.floor.v - 70], 6); m.reach(K.tl, t, 0.25, "r", [m._x + 14, m.floor.v - 70], -6); m.relax(K.tl, t + 0.9, "l"); m.relax(K.tl, t + 0.9, "r"); break;
          case "ride": if (sc) { const x0 = sc.xAt(t), x1 = b.to ?? x0 + 300, d = b.dur ?? Math.max(1, Math.abs(x1 - x0) / 90); sc.legs.push([t, t + d, x0, x1]); K.sfx("scooter_rev", t, { dur: d, gain: 0.5 }); } break;
          case "dismount": if (m._ride) K.tl.at(t, () => { m._ride.on = false; }); break;
          case "mount": if (m._ride) K.tl.at(t, () => { m._ride.on = true; }); break;
        }
      }
      // idle life: everyone breathes, each at their own pace
      Object.values(men).forEach((m, i) => { let was = 0; K.every((t) => { if (m._ride?.on) return; const now = 0.45 * Math.sin(t * (1.9 + i * 0.23) + i * 1.7); m.crouch.t += now - was; was = now; }); });
      // ---- effects that change the set over time
      const strikes = (spec.fx || []).filter((f) => f.fx === "lightning").map((f) => T(f.at, 1));
      const flashAt = strikes.length ? KIT.strikes(strikes) : () => 0;
      strikes.forEach((s) => K.sfx("thunder", s + 0.3, { gain: 0.8 }));
      const stamps = (spec.fx || []).filter((f) => f.fx === "stamp").map((f) => ({ t: T(f.at, 0.5), lines: f.lines || [f.text || ""], dur: f.dur ?? 3.2 }));
      const phones = (spec.fx || []).filter((f) => f.fx === "phone").map((f) => ({ t: T(f.at, 0.5), dur: f.dur ?? 4, lines: f.lines || [] }));
      const shakes = (spec.fx || []).filter((f) => f.fx === "shake").map((f) => ({ t: T(f.at, 0.5), dur: f.dur ?? 0.6, k: f.k ?? 3 }));
      const switches = (spec.fx || []).filter((f) => f.fx === "set").map((f) => ({ t: T(f.at, 0.5), opts: f.opts || {} }));
      for (const s of spec.sfx || []) K.sfx(s.name, T(s.at, 0), { dur: s.dur ?? 1.5, gain: s.gain ?? 0.7 });
      if (o.rain ?? (["city_night", "palace", "hillside", "alley"].includes(spec.set) ? 1 : 0)) K.sfx("rain", 0, { dur: K.dur, gain: 0.6 });
      const opts = (t) => { const r = { ...o, flash: flashAt(t) }; for (const s of switches) if (t >= s.t) Object.assign(r, s.opts); return r; };
      const draw = (D, t) => {
        const oo = opts(t);
        set.back(D, t, oo);
        if (sc && !["city_day", "dawn"].includes(spec.set)) D.layer(1, () => KIT.headlights(D, sc.prop.x + 18 * sc.prop.face, 79.5, sc.prop.face, 1, 130));
        D.world({ rim: set.rim, blur: 5 });
        set.front(D, t, oo);
        for (const s of stamps) D.stamp(s.lines, s.t, s.dur);
        for (const p of phones) if (t >= p.t && t < p.t + p.dur) D.screen((g, W, H) => { const k = ease.outBack(clamp((t - p.t) / 0.45, 0, 1)), h = H * 0.74 * k; if (h > 10) KIT.phoneUI(g, W / 2, H / 2, h, [{ kind: "head", text: p.lines[0] || "NEW ORDER" }, ...p.lines.slice(1).flatMap((x) => wrap(x, 17)).map((x) => ({ text: x, size: 0.04, gap: 0.06 }))]); });
      };
      // ---- camera
      const ids = Object.keys(men);
      // frame the people who are in the scene at that point: someone still on the way in counts as arrived, someone gone does not count
      const at = (id, t) => { const m = men[id]; return t < m._there ? m._home : m.rx.v; };
      const here = (t) => { const l = ids.filter((id) => men[id]._in <= t + 1.5 && men[id]._out > t + 0.5); return l.length ? l : ids; };
      const centre = (list, t) => { const xs = list.map((i) => at(i, t)); return xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0; };
      const span = (list, t) => { const xs = list.map((i) => at(i, t)); return xs.length ? Math.max(...xs) - Math.min(...xs) : 0; };
      const floorOf = (id) => who(id)?.floor.v ?? 106;
      const shake = (t) => shakes.reduce((a, s) => a + (t >= s.t && t < s.t + s.dur ? s.k * (1 - (t - s.t) / s.dur) : 0), 0);
      const idOf = (id) => (men[id] ? id : ids.find((k) => men[k].who === id));
      const frame = (sh, start = 0) => (t, st) => {
        const all = here(start), on = all.includes(idOf(sh.on)) ? idOf(sh.on) : all[0], wid = all.includes(idOf(sh.with)) && idOf(sh.with) !== on ? idOf(sh.with) : null;
        const m = men[on], s = m ? m.s : 1, f = floorOf(on), x = on ? m.rx.v : 0, cx = centre(all, t), d = sh.dur ?? 4;
        const sat = m && m._seat?.on ? 13 * s : 0, head = f - HEAD * s + sat;          // a seated head is lower
        let c;
        switch (sh.cam) {
          case "wide": c = { x: cx, y: 46, z: clamp(150 / (span(all, t) + 110), 0.55, 1.1) }; break;
          case "two": { const l = [on, wid].filter(Boolean); c = { x: centre(l, t), y: f - 54, z: clamp(120 / (span(l, t) + 70), 0.9, 1.45) }; break; }
          case "close": c = { x: x + m.face * 6, y: head + 6, z: 2.6 / s }; break;
          case "push": c = { x, y: lerp(head + 22, head + 6, smooth(st, 0, d)), z: lerp(1.3, 2.4, smooth(st, 0, d)) / s }; break;
          case "pull": c = { x: lerp(x, cx, smooth(st, 0, d)), y: lerp(head + 6, 34, smooth(st, 0, d)), z: lerp(2.4, 0.75, smooth(st, 0, d)) }; break;
          case "track": c = { x: x + m.face * 26, y: f - 50, z: sh.z ?? 1.25, hand: 0.6 }; break;
          case "low": c = { x, y: f - 47 * s, z: 1.15 / s }; break;
          case "establish": c = { x: lerp(cx - 60, cx, smooth(st, 0, 5)), y: 20, z: lerp(0.6, 0.72, smooth(st, 0, 6)) }; break;
          default: c = { x, y: head + 24 * s, z: 1.45 / s };          // medium
        }
        c.shake = (c.shake || 0) + shake(t);
        return c;
      };
      let shots = (spec.shots || []).map((sh) => ({ start: T(sh.at, 0), cam: frame(sh, T(sh.at, 0)), draw }));
      if (!shots.length || shots[0].start > 0) shots.unshift({ start: 0, cam: frame({ cam: "wide" }), draw });
      shots.sort((a, b) => a.start - b.start);
      shots = shots.filter((sh, i) => !i || sh.start - shots[i - 1].start > 0.8);
      // keep it moving: a shot that would hold longer than 9 s gets extra angles on whoever is in the scene
      const extra = ["medium", "wide", "push", ids.length > 1 ? "two" : "low"], full = [];
      shots.forEach((sh, i) => {
        full.push(sh);
        const until = shots[i + 1]?.start ?? K.dur, n = Math.ceil((until - sh.start) / 9) - 1;
        for (let k = 1; k <= n; k++) { const j = full.length, on = ids[j % Math.max(1, ids.length)]; full.push({ start: sh.start + (k * (until - sh.start)) / (n + 1), cam: frame({ cam: extra[j % extra.length], on, with: ids.find((x) => x !== on), dur: 6 }, sh.start + (k * (until - sh.start)) / (n + 1)), draw }); }
      });
      shots = full;
      shots[0].fadeIn = spec.fade_in ?? 0.4;
      shots[shots.length - 1].fadeOut = spec.fade_out ?? 0.3;
      return shots;
    };
  }

  function stage(doc) {
    for (const [name, look] of Object.entries(doc.characters || {})) CAST.define(name, look);
    for (const [id, spec] of Object.entries(doc.scenes || {})) CINE.scene(id, build(spec));
  }
  return { stage, build, PROPS };
})();
