// CINE: the cinematic layer for long-form Kaotic Chainz stories.
// FluidStick (vendor/fluidstick.js) still draws and animates every character; CINE adds what a story needs on
// top: a camera (tracking, pans, zooms, shake), shots and cuts inside a scene, parallax environments, lighting
// (glows, grades, rim light on characters), weather, post (vignette, grain, fades) and sound cues.
// Deterministic: seeded random numbers and fixed 1/120 s physics steps, so a scene always renders the same.
// A scene file registers scenes with CINE.scene(id, build). render_story.mjs drives setup() then frame(n).
(() => {
  "use strict";
  const PI = Math.PI, TAU = PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = {
    lin: (t) => t, io: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    out: (t) => 1 - Math.pow(1 - t, 3), in: (t) => t * t * t, sine: (t) => 0.5 - 0.5 * Math.cos(PI * t),
    outBack: (t) => { const c = 1.4; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  };
  const scenes = {};
  function rngOf(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const hash = (s) => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  // smooth value noise for handheld camera, flicker, wind
  const noise1 = (x, seed = 0) => { const i = Math.floor(x), f = x - i, r = (n) => { const s = Math.sin((n + seed * 131.7) * 127.1) * 43758.5453; return s - Math.floor(s); }; const u = f * f * (3 - 2 * f); return lerp(r(i), r(i + 1), u) * 2 - 1; };

  let cv, g, FW, FH, V, fps, sp, K, shots, frameNo, simT, grainCv, envelope, plan;

  // ---------------------------------------------------------------- keyframed camera
  // keys: [[t, x, y, z, easeName?], ...]  -> f(t) = {x, y, z}
  function track(keys) {
    return (t) => {
      if (t <= keys[0][0]) return { x: keys[0][1], y: keys[0][2], z: keys[0][3] };
      for (let i = 0; i < keys.length - 1; i++) {
        const a = keys[i], b = keys[i + 1];
        if (t <= b[0]) { const k = (ease[b[4] || "io"])(clamp((t - a[0]) / Math.max(1e-6, b[0] - a[0]), 0, 1)); return { x: lerp(a[1], b[1], k), y: lerp(a[2], b[2], k), z: lerp(a[3], b[3], k) }; }
      }
      const l = keys[keys.length - 1]; return { x: l[1], y: l[2], z: l[3] };
    };
  }
  // tween a number over time: tw([[t,v,ease],...])(t)
  function tw(keys) { const f = track(keys.map(([t, v, e]) => [t, v, 0, 0, e])); return (t) => f(t).x; }

  // ---------------------------------------------------------------- the drawing context handed to shots
  function makeD(cam, t) {
    const base = V ? FW / 105 : FH / 110;
    const s = base * cam.z;
    const sx = (cam.shake || 0) * noise1(t * 17, 3) * base, sy = (cam.shake || 0) * noise1(t * 19, 7) * base;
    const hx = (cam.hand || 0) * noise1(t * 0.7, 11) * base, hy = (cam.hand || 0) * noise1(t * 0.6, 13) * base;
    const D = {
      g, t, cam, s, W: FW, H: FH, vertical: V,
      // world units visible
      view() { return { x0: cam.x - FW / 2 / s, x1: cam.x + FW / 2 / s, y0: cam.y - FH / 2 / s, y1: cam.y + FH / 2 / s }; },
      layer(p, fn, py = p, ls = 1) {   // parallax layer: p = 1 moves with the world, p = 0 is fixed to the screen; ls < 1 draws it smaller (further away)
        const k = s * ls;
        g.save(); g.setTransform(k, 0, 0, k, FW / 2 + sx + hx - cam.x * p * k, FH / 2 + sy + hy - cam.y * py * k);
        if (cam.rot) { g.translate(cam.x * p, cam.y * py); g.rotate(cam.rot); g.translate(-cam.x * p, -cam.y * py); }
        fn(g, D); g.restore();
      },
      world(opts = {}) {      // characters, props and FluidStick effects, optionally rim-lit
        D.layer(1, () => {
          if (opts.rim) { g.shadowColor = opts.rim; g.shadowBlur = (opts.blur || 9) * s / 9; }
          if (opts.filter) g.filter = opts.filter;
          K.w.draw(g);
        });
      },
      screen(fn) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); fn(g, FW, FH); g.restore(); },
      sky(stops, starAlpha = 0) {
        D.screen(() => {
          const gr = g.createLinearGradient(0, 0, 0, FH); stops.forEach(([o, c]) => gr.addColorStop(o, c));
          g.fillStyle = gr; g.fillRect(0, 0, FW, FH);
          if (starAlpha > 0) { const r = rngOf(9); g.fillStyle = "#fff"; for (let i = 0; i < 140; i++) { g.globalAlpha = starAlpha * (0.3 + 0.7 * r()) * (0.75 + 0.25 * Math.sin(t * 2 + i)); g.fillRect(r() * FW, r() * FH * 0.6, 2, 2); } g.globalAlpha = 1; }
        });
      },
      grade(color, alpha = 1, mode = "multiply") { if (alpha <= 0) return; D.screen(() => { g.globalCompositeOperation = mode; g.globalAlpha = alpha; g.fillStyle = color; g.fillRect(0, 0, FW, FH); }); },
      glowAt(x, y, r, color, a = 1, mode = "lighter") {   // inside a layer: world coords
        if (a <= 0) return; g.save(); g.globalCompositeOperation = mode; g.globalAlpha = clamp(a, 0, 1);
        const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, color); gr.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore();
      },
      beam(x, y, ang, spread, len, color, a = 0.35) {   // a soft cone of light, inside a layer
        g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = a;
        const gr = g.createRadialGradient(x, y, 0, x, y, len); gr.addColorStop(0, color); gr.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = gr; g.beginPath(); g.moveTo(x, y); g.arc(x, y, len, ang - spread, ang + spread); g.closePath(); g.fill(); g.restore();
      },
      rain(amount = 1, wind = -0.25, color = "rgba(190,210,255,0.55)", speed = 1) {
        if (amount <= 0) return;
        D.screen(() => {
          const r = rngOf(42), n = Math.round(260 * amount); g.lineCap = "round";
          for (let i = 0; i < n; i++) {
            const depth = 0.35 + r() * 0.65, sp = (1400 + 900 * depth) * speed, len = (26 + 34 * depth) * (FH / 1080);
            const x0 = r() * (FW + 400) - 200, y0 = r() * FH, y = ((y0 + t * sp) % (FH + len)) - len, x = x0 + (y + t * 60) * wind;
            g.strokeStyle = color; g.globalAlpha = 0.25 + 0.6 * depth; g.lineWidth = (1 + depth * 1.6) * (FH / 1080);
            g.beginPath(); g.moveTo(x, y); g.lineTo(x + wind * len, y + len); g.stroke();
          }
          g.globalAlpha = 1;
        });
      },
      splashes(y, x0, x1, amount = 1) {   // rain hitting the ground, inside a layer
        const r = rngOf(77 + Math.floor(t * 12)), n = Math.round(30 * amount);
        g.save(); g.strokeStyle = "rgba(200,220,255,0.5)"; g.lineWidth = 0.4;
        for (let i = 0; i < n; i++) { const x = lerp(x0, x1, r()), k = r(); g.globalAlpha = 0.6 * (1 - k); g.beginPath(); g.ellipse(x, y + 0.5, 0.8 + k * 2.2, 0.3 + k * 0.6, 0, PI, TAU); g.stroke(); }
        g.restore();
      },
      flash(a, color = "#dfe8ff") { if (a <= 0.01) return; D.screen(() => { g.globalCompositeOperation = "screen"; g.globalAlpha = clamp(a, 0, 1); g.fillStyle = color; g.fillRect(0, 0, FW, FH); }); },
      vignette(k = 0.55, color = "0,0,0") {
        D.screen(() => { const gr = g.createRadialGradient(FW / 2, FH / 2, Math.min(FW, FH) * 0.3, FW / 2, FH / 2, Math.hypot(FW, FH) * 0.62); gr.addColorStop(0, `rgba(${color},0)`); gr.addColorStop(1, `rgba(${color},${k})`); g.fillStyle = gr; g.fillRect(0, 0, FW, FH); });
      },
      fog(y, h, color, a = 0.3) {   // a band of haze, inside a layer
        g.save(); const gr = g.createLinearGradient(0, y - h, 0, y + h); gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(0.5, color); gr.addColorStop(1, "rgba(0,0,0,0)");
        g.globalAlpha = a; g.fillStyle = gr; const v = D.view(); g.fillRect(v.x0 - 2000, y - h, v.x1 - v.x0 + 4000, h * 2); g.restore();
      },
      letterbox(k = 1) { if (k <= 0 || V) return; D.screen(() => { const h = FH * 0.12 * k; g.fillStyle = "#000"; g.fillRect(0, 0, FW, h); g.fillRect(0, FH - h, FW, h); }); },
      stamp(lines, t0, dur = 3.2) {   // typewriter location / time card, lower left
        const k = t - t0; if (k < 0 || k > dur) return;
        D.screen(() => {
          const a = clamp(Math.min(k / 0.25, (dur - k) / 0.4), 0, 1), sz = V ? 40 : 34, x = V ? 70 : 90, y0 = V ? FH * 0.16 : FH - 150;
          g.globalAlpha = a; g.font = `bold ${sz}px "DejaVu Sans Mono", monospace`; g.textBaseline = "alphabetic";
          lines.forEach((ln, i) => {
            const shown = ln.slice(0, Math.floor(clamp((k - i * 0.35) * 28, 0, ln.length)));
            g.fillStyle = "rgba(0,0,0,0.55)"; g.fillText(shown, x + 3, y0 + i * sz * 1.35 + 3);
            g.fillStyle = i === 0 ? "#f6f1e7" : "#c6f432"; g.fillText(shown, x, y0 + i * sz * 1.35);
          });
          g.fillStyle = "#ff4d2e"; g.fillRect(x - 22, y0 - sz * 0.8, 6, sz * 1.35 * lines.length);
        });
      },
    };
    return D;
  }

  // ---------------------------------------------------------------- scene context handed to build()
  function makeK(spec, w) {
    const words = spec.words || [];
    const norm = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, "");
    const find = (phrase) => {
      const want = norm(phrase).split(" ").filter(Boolean), toks = words.map((x) => norm(x[0]));
      for (let i = 0; i + want.length <= toks.length; i++) if (want.every((p, j) => toks[i + j] === p)) return [words[i][1], words[i + want.length - 1][2]];
      return null;
    };
    const sfx = [];
    const k = {
      w, tl: w.tl, dur: spec.dur, id: spec.id, rng: rngOf(hash(spec.id)), vertical: V, ease, lerp, clamp, track, tw, noise1, PI, TAU,
      // when a phrase is spoken (scene seconds); fallback is a fraction of the scene, so staging never breaks
      at(phrase, frac = 0.5) { const r = find(phrase); if (!r) { console.warn(`cue not found: ${spec.id} "${phrase}"`); return spec.dur * frac; } return r[0]; },
      end(phrase, frac = 0.5) { const r = find(phrase); return r ? r[1] : spec.dur * frac; },
      sfx(name, t, opts = {}) { if (t >= 0 && t < spec.dur + 2) sfx.push({ name, t: spec.start + t, ...opts }); },
      env(t) { return envelope ? envelope[clamp(Math.round(t * fps), 0, envelope.length - 1)] || 0 : 0; },
      talking: [],
      talk(man, t0, t1, fn = null) { k.talking.push({ man, t0, t1, fn }); },   // mouth follows the narration, or fn(t)
      updates: [],
      every(fn) { k.updates.push(fn); },          // fn(t, dt): called before every physics step
      _sfx: sfx,
    };
    return k;
  }

  // ---------------------------------------------------------------- setup / frame
  async function setup(opts) {
    plan = opts.plan; V = !!opts.vertical; FW = V ? 1080 : 1920; FH = V ? 1920 : 1080; fps = plan.fps || 30;
    sp = plan.scenes.find((s) => s.id === opts.scene); envelope = opts.envelope || null;
    cv = document.getElementById("c"); cv.width = FW; cv.height = FH; g = cv.getContext("2d");
    const seed = hash(sp.id); const r = rngOf(seed); Math.random = r;
    await document.fonts.load('64px "Bagel Fat One"');
    const w = new FS.World(6000); w.ground = false;
    K = makeK(sp, w);
    const def = scenes[sp.id];
    if (!def) throw new Error(`scene ${sp.id} has no staging in scenes.js`);
    shots = def(K).sort((a, b) => a.start - b.start);
    grainCv = document.createElement("canvas"); grainCv.width = grainCv.height = 256;
    const gx = grainCv.getContext("2d"), id = gx.createImageData(256, 256), rr = rngOf(5);
    for (let i = 0; i < id.data.length; i += 4) { const v = 110 + rr() * 40; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
    gx.putImageData(id, 0, 0);
    frameNo = 0; simT = 0;
    return { frames: Math.ceil(sp.dur * fps), sfx: K._sfx };
  }

  function stepTo(t) {
    const dt = 1 / 120;
    while (simT + dt <= t + 1e-9) {
      for (const u of K.updates) u(simT, dt);
      K.w.step(dt); simT += dt;
    }
  }

  function frame(n) {
    const t = n / fps;
    stepTo(t);
    for (const m of K.w.men) m.mouthOpen = 0;
    for (const tk of K.talking) if (t >= tk.t0 && t <= tk.t1) tk.man.mouthOpen = tk.fn ? tk.fn(t) : K.env(t);
    let shot = shots[0];
    for (const s of shots) if (t >= s.start) shot = s;
    const st = t - shot.start;
    const cam = Object.assign({ x: 0, y: 60, z: 1, shake: 0, hand: 0.25, rot: 0 }, shot.cam ? shot.cam(t, st) : {});
    if (V && shot.vcam) Object.assign(cam, shot.vcam(t, st, cam));
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; g.filter = "none";
    g.fillStyle = "#000"; g.fillRect(0, 0, FW, FH);
    const D = makeD(cam, t);
    shot.draw(D, t, st);
    // post: grain, then fades from/to black
    D.screen(() => {
      g.globalCompositeOperation = "overlay"; g.globalAlpha = shot.grain ?? 0.22;
      const ox = Math.floor(rngOf(n * 7 + 3)() * 256), oy = Math.floor(rngOf(n * 13 + 5)() * 256);
      g.translate(-ox, -oy); g.fillStyle = g.createPattern(grainCv, "repeat"); g.fillRect(0, 0, FW + 256, FH + 256);
    });
    const fi = shot.fadeIn ?? 0, fo = shot.fadeOut ?? 0, next = shots[shots.indexOf(shot) + 1], shotEnd = next ? next.start : sp.dur;
    let black = 0;
    if (fi > 0 && st < fi) black = 1 - st / fi;
    if (fo > 0 && t > shotEnd - fo) black = Math.max(black, (t - (shotEnd - fo)) / fo);
    if (black > 0) D.screen(() => { g.globalAlpha = clamp(black, 0, 1); g.fillStyle = "#000"; g.fillRect(0, 0, FW, FH); });
    return cv.toDataURL("image/jpeg", 0.9).slice(23);
  }

  window.CINE = { scene: (id, fn) => { scenes[id] = fn; }, setup, frame, track, tw, ease, rngOf, noise1, clamp, lerp, hash };
})();
