// KIT: reusable environments and props for KC stories, drawn as vector shapes in world units
// (the FluidStick stage: ground at y = 106, a character is about 80 units tall).
// Near objects get the brand's ink outline; distant ones are flat silhouettes that fade into the air,
// which is what gives the world depth without changing the stickman look.
(() => {
  "use strict";
  const PI = Math.PI, TAU = PI * 2, INK = "#141414";
  const { rngOf, clamp, lerp, noise1 } = CINE;
  const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  const fillStroke = (g, fill, lw = 1.2, stroke = INK) => { if (fill) { g.fillStyle = fill; g.fill(); } if (lw) { g.lineWidth = lw; g.strokeStyle = stroke; g.lineJoin = "round"; g.lineCap = "round"; g.stroke(); } };
  const vgrad = (g, y0, y1, stops) => { const gr = g.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; };

  const K = {};

  // ---------------- skies and weather
  K.clouds = (g, D, { y = -40, color = "#1b2233", alpha = 0.9, seed = 1, speed = 4, scale = 1, count = 14, lit = 0, litColor = "#b9c8ff" } = {}) => {
    const r = rngOf(seed), v = D.view();
    g.save();
    for (let i = 0; i < count; i++) {
      const w = (80 + r() * 140) * scale, cx = v.x0 - 200 + ((r() * 2400 + D.t * speed * (0.5 + r())) % 2400) * ((v.x1 - v.x0 + 400) / 2400);
      const cy = y + r() * 40 * scale;
      for (let j = 0; j < 5; j++) {
        const bx = cx + (j - 2) * w * 0.22, by = cy + Math.sin(j * 1.7 + i) * 6 * scale, br = w * (0.18 + 0.1 * Math.sin(j + i));
        const gr = g.createRadialGradient(bx, by, 0, bx, by, br);
        gr.addColorStop(0, color); gr.addColorStop(1, "rgba(0,0,0,0)");
        g.globalAlpha = alpha; g.fillStyle = gr; g.fillRect(bx - br, by - br, br * 2, br * 2);
        if (lit > 0) { g.globalCompositeOperation = "lighter"; const lg = g.createRadialGradient(bx, by - br * 0.3, 0, bx, by, br); lg.addColorStop(0, litColor); lg.addColorStop(1, "rgba(0,0,0,0)"); g.globalAlpha = lit * 0.5; g.fillStyle = lg; g.fillRect(bx - br, by - br, br * 2, br * 2); g.globalCompositeOperation = "source-over"; }
      }
    }
    g.restore();
  };
  K.bolt = (g, x, y0, y1, seed, a = 1, width = 1.6) => {
    if (a <= 0.02) return;
    const r = rngOf(seed); const pts = [[x, y0]]; let cx = x;
    for (let y = y0; y < y1; y += 6 + r() * 8) { cx += (r() - 0.5) * 14; pts.push([cx, y]); }
    g.save(); g.globalCompositeOperation = "lighter"; g.lineCap = "round"; g.lineJoin = "round";
    for (const [lw, al, col] of [[width * 6, 0.18, "#7f93ff"], [width * 2.5, 0.5, "#c9d4ff"], [width, 1, "#ffffff"]]) {
      g.globalAlpha = a * al; g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.stroke();
      const b = Math.floor(pts.length * 0.4); if (pts[b]) { g.beginPath(); g.moveTo(pts[b][0], pts[b][1]); let bx = pts[b][0], by = pts[b][1]; for (let i = 0; i < 5; i++) { bx += 4 + r() * 8; by += 6 + r() * 6; g.lineTo(bx, by); } g.stroke(); }
    }
    g.restore();
  };
  // lightning intensity over time from a list of strike times
  K.strikes = (times) => (t) => { let a = 0; for (const s of times) { const k = t - s; if (k >= 0 && k < 0.9) a = Math.max(a, k < 0.06 ? 1 : k < 0.12 ? 0.35 : k < 0.18 ? 0.85 : Math.exp(-(k - 0.18) * 6) * 0.7); } return a; };

  // ---------------- city
  // buildings between x0..x1 standing on `base`; lit(x, y, i) decides whether a window glows (0..1)
  K.skyline = (g, { seed = 1, x0 = -600, x1 = 1600, base = 106, hMin = 60, hMax = 200, wMin = 30, wMax = 70, color = "#141a28", win = null, edge = null, spires = 0.15, antenna = 0.2, cull = null } = {}) => {
    const r = rngOf(seed); let x = x0; const out = [];
    while (x < x1) {
      const w = lerp(wMin, wMax, r()), h = lerp(hMin, hMax, Math.pow(r(), 1.4)), top = base - h;
      if (cull && (x + w < cull[0] - 30 || x > cull[1] + 30)) {   // off screen: use the same random numbers, draw nothing
        r(); r(); if (win) { const cols = Math.max(2, Math.floor(w / (win.size * 2.6))), rows = Math.floor((h - 8) / (win.size * 2.4)); for (let i = 0; i < rows * cols; i++) r(); }
        x += w + (r() < 0.3 ? r() * 12 : 0.5); continue;
      }
      g.fillStyle = color; g.fillRect(x, top, w + 0.6, h + 400);
      const kind = r();
      if (kind < spires) { g.beginPath(); g.moveTo(x + w * 0.3, top); g.lineTo(x + w / 2, top - h * 0.25); g.lineTo(x + w * 0.7, top); g.fill(); }
      else if (kind < spires + 0.2) { g.fillRect(x + w * 0.2, top - 8, w * 0.6, 8); }
      if (r() < antenna) { g.fillRect(x + w * 0.5 - 0.4, top - 22, 0.8, 22); out.push({ x: x + w * 0.5, y: top - 22, blink: true }); }
      if (edge) { g.fillStyle = edge; g.fillRect(x, top, w, 1.2); g.fillStyle = color; }
      if (win) {
        const cols = Math.max(2, Math.floor(w / (win.size * 2.6))), rows = Math.floor((h - 8) / (win.size * 2.4)), gx = w / cols;
        for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
          const wx = x + gx * j + gx * 0.3, wy = top + 6 + i * win.size * 2.4, key = r();
          const l = win.lit(wx, wy, key);
          if (l > 0.02) { g.globalAlpha = l; g.fillStyle = key < 0.5 ? win.color : (win.color2 || win.color); g.fillRect(wx, wy, gx * 0.4, win.size * 1.3); g.globalAlpha = 1; }
          else if (win.dark) { g.fillStyle = win.dark; g.fillRect(wx, wy, gx * 0.4, win.size * 1.3); }
        }
        g.fillStyle = color;
      }
      x += w + (r() < 0.3 ? r() * 12 : 0.5);
    }
    return out;
  };
  K.road = (g, D, { y = 106, top = "#1d2230", bottom = "#0b0d14", curb = "#2a3142", markings = true, wet = 0.6 } = {}) => {
    const v = D.view();
    g.fillStyle = vgrad(g, y, y + 140, [[0, top], [1, bottom]]); g.fillRect(v.x0 - 50, y, v.x1 - v.x0 + 100, 600);
    g.fillStyle = curb; g.fillRect(v.x0 - 50, y, v.x1 - v.x0 + 100, 1.6);
    if (markings) { g.fillStyle = "rgba(230,220,180,0.35)"; for (let x = Math.floor(v.x0 / 40) * 40; x < v.x1 + 40; x += 40) g.fillRect(x, y + 18, 18, 1.2); }
    if (wet > 0) { g.fillStyle = `rgba(160,180,255,${0.04 * wet})`; g.fillRect(v.x0 - 50, y + 2, v.x1 - v.x0 + 100, 30); }
  };
  // a light's wobbly reflection on wet ground
  K.reflect = (g, x, y, color, a = 0.5, len = 40, w = 3, t = 0) => {
    g.save(); g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 10; i++) { const k = i / 10; g.globalAlpha = a * (1 - k) * 0.6; g.fillStyle = color; g.fillRect(x - w / 2 + Math.sin(t * 3 + i) * 0.8, y + k * len, w * (1 - k * 0.5), len / 10 * 0.7); }
    g.restore();
  };
  K.lamp = (g, D, x, y = 106, { on = 1, color = "#ffd28a", h = 70, wet = true } = {}) => {
    g.save(); g.strokeStyle = "#0d0f14"; g.lineWidth = 1.6; g.lineCap = "round";
    g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - h); g.quadraticCurveTo(x, y - h - 6, x + 8, y - h - 6); g.stroke();
    g.fillStyle = "#0d0f14"; g.beginPath(); g.moveTo(x + 4, y - h - 7); g.lineTo(x + 13, y - h - 7); g.lineTo(x + 11, y - h - 4); g.lineTo(x + 6, y - h - 4); g.fill();
    g.restore();
    if (on > 0) {
      D.glowAt(x + 8.5, y - h - 3, 14, color, 0.9 * on);
      D.beam(x + 8.5, y - h - 4, PI / 2, 0.42, h + 6, color, 0.22 * on);
      D.glowAt(x + 8.5, y + 1, 22, color, 0.25 * on);
      if (wet) K.reflect(g, x + 8.5, y + 2, color, 0.55 * on, 46, 4, D.t);
    }
  };

  // ---------------- palace (neoclassical facade), origin = bottom centre
  K.palace = (g, D, x, y, s = 1, { lit = 1, flash = 0, t = 0, flag = true } = {}) => {
    g.save(); g.translate(x, y); g.scale(s, s);
    const stone = "#2a2f3d", stone2 = "#353b4c", dark = "#151821";
    // wings
    g.fillStyle = stone; g.fillRect(-260, -120, 520, 120);
    g.fillStyle = stone2; g.fillRect(-260, -124, 520, 6);
    // central block, portico, pediment, dome
    g.fillStyle = stone2; g.fillRect(-90, -170, 180, 170);
    g.fillStyle = "#3d4456"; g.beginPath(); g.moveTo(-100, -170); g.lineTo(0, -215); g.lineTo(100, -170); g.closePath(); g.fill();
    g.fillStyle = dark; g.beginPath(); g.moveTo(-80, -174); g.lineTo(0, -207); g.lineTo(80, -174); g.closePath(); g.fill();
    g.fillStyle = stone2; g.fillRect(-40, -250, 80, 40);
    g.beginPath(); g.ellipse(0, -250, 44, 40, 0, PI, TAU); g.fillStyle = "#3a4254"; g.fill();
    g.fillRect(-2, -300, 4, 14); g.beginPath(); g.arc(0, -302, 4, 0, TAU); g.fill();
    if (flag) { const wv = (k) => Math.sin(t * 5 + k * 3) * 3; g.fillStyle = "#b8343a"; g.beginPath(); g.moveTo(1, -330); for (let k = 0; k <= 1; k += 0.25) g.lineTo(1 + k * 34, -330 + wv(k)); for (let k = 1; k >= 0; k -= 0.25) g.lineTo(1 + k * 34, -314 + wv(k)); g.fill(); g.fillStyle = "#111"; g.fillRect(-0.8, -332, 1.6, 30); }
    // columns
    for (let i = 0; i < 8; i++) { const cx = -78 + i * 22.3; g.fillStyle = "#454d61"; g.fillRect(cx - 4, -166, 8, 150); g.fillStyle = "#4f5870"; g.fillRect(cx - 6, -170, 12, 5); g.fillRect(cx - 6, -18, 12, 5); }
    // steps
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? "#2c3242" : "#323949"; g.fillRect(-110 - i * 8, -14 + i * 3.5, 220 + i * 16, 3.5); }
    // windows: warm when lit
    const win = (wx, wy, w, h, on) => { g.fillStyle = dark; g.fillRect(wx, wy, w, h); if (on > 0) { g.globalAlpha = on; g.fillStyle = "#ffcf7a"; g.fillRect(wx + 1, wy + 1, w - 2, h - 2); g.globalAlpha = 1; } };
    const r = rngOf(31);
    for (const side of [-1, 1]) for (let row = 0; row < 2; row++) for (let i = 0; i < 6; i++) {
      const wx = side * (110 + i * 24) - (side < 0 ? 12 : 0), wy = -106 + row * 50; const on = lit * (r() < 0.75 ? 1 : 0.15); win(wx, wy, 12, 28, on);
      if (on > 0.5) D.glowAt(wx + 6 + x / s * 0, wy + 14, 16, "#ffb64a", 0.18 * on);
    }
    for (let i = 0; i < 3; i++) win(-36 + i * 27, -120, 18, 50, lit * 0.95);
    if (flash > 0) { g.globalAlpha = flash * 0.35; g.fillStyle = "#c9d4ff"; g.fillRect(-260, -335, 520, 335); g.globalAlpha = 1; }
    g.restore();
  };
  K.fence = (g, x0, x1, y, h = 30, gate = null) => {
    g.save(); g.strokeStyle = "#0e1016"; g.fillStyle = "#0e1016"; g.lineWidth = 1;
    g.fillRect(x0, y - h + 3, x1 - x0, 1.4); g.fillRect(x0, y - 4, x1 - x0, 1.4);
    for (let x = x0; x <= x1; x += 4) { if (gate && x > gate.x0 && x < gate.x1) continue; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - h); g.stroke(); g.beginPath(); g.moveTo(x - 1, y - h); g.lineTo(x, y - h - 3); g.lineTo(x + 1, y - h); g.fill(); }
    if (gate) { // gate leaves swing open (open 0..1)
      const gw = (gate.x1 - gate.x0) / 2, o = gate.open || 0;
      for (const side of [0, 1]) { const hx = side ? gate.x1 : gate.x0, dir = side ? -1 : 1, w = gw * Math.cos(o * 1.3);
        for (let k = 0; k <= 1.001; k += 0.2) { const px = hx + dir * w * k; g.beginPath(); g.moveTo(px, y); g.lineTo(px, y - h - 4); g.stroke(); }
        g.fillRect(Math.min(hx, hx + dir * w), y - h, Math.abs(w), 1.4); }
      g.fillStyle = "#1a1d26"; g.fillRect(gate.x0 - 5, y - h - 10, 5, h + 10); g.fillRect(gate.x1, y - h - 10, 5, h + 10);
    }
    g.restore();
  };
  K.booth = (g, D, x, y, { light = 1, phone = 0, t = 0 } = {}) => {
    rr(g, x, y - 70, 40, 70, 2); fillStroke(g, "#232836", 1.2);
    rr(g, x + 5, y - 62, 30, 24, 1); fillStroke(g, light ? "#ffe4a8" : "#0f1218", 1);
    g.fillStyle = "#1a1e29"; g.fillRect(x - 3, y - 76, 46, 7);
    if (light) D.glowAt(x + 20, y - 50, 40, "#ffcc77", 0.45 * light);
    if (phone) K.ringLines(g, x + 26, y - 46, t, 1);
  };
  K.ringLines = (g, x, y, t, s = 1) => {
    const on = Math.sin(t * 22) > 0 && (t % 1.4) < 0.8; if (!on) return;
    g.save(); g.strokeStyle = "#ffd23f"; g.lineWidth = 0.9 * s; g.lineCap = "round";
    for (const d of [-1, 1]) for (let i = 0; i < 3; i++) { const a = -PI / 2 + d * (0.5 + i * 0.35); g.beginPath(); g.moveTo(x + Math.cos(a) * 6 * s, y + Math.sin(a) * 6 * s); g.lineTo(x + Math.cos(a) * 10 * s, y + Math.sin(a) * 10 * s); g.stroke(); }
    g.restore();
  };

  // ---------------- interiors
  K.room = (g, D, { x0 = -400, x1 = 400, floor = 106, ceil = -60, wall = "#2b2f3a", wall2 = "#242833", trim = "#3a4050", floorTop = "#3a3430", floorBot = "#1d1a18", panel = true } = {}) => {
    const v = D.view(); const a = Math.max(x0, v.x0 - 20), b = Math.min(x1, v.x1 + 20);
    g.fillStyle = vgrad(g, ceil, floor, [[0, wall2], [1, wall]]); g.fillRect(a, ceil - 400, b - a, floor - ceil + 400);
    if (panel) { g.strokeStyle = trim; g.lineWidth = 0.8; for (let x = Math.floor(x0 / 46) * 46; x < x1; x += 46) { if (x < a - 50 || x > b) continue; g.strokeRect(x + 4, floor - 34, 38, 26); } g.fillStyle = trim; g.fillRect(a, floor - 40, b - a, 2.2); g.fillRect(a, floor - 4, b - a, 4); }
    g.fillStyle = vgrad(g, floor, floor + 120, [[0, floorTop], [1, floorBot]]); g.fillRect(a, floor, b - a, 600);
    g.strokeStyle = "rgba(0,0,0,0.25)"; g.lineWidth = 0.5; for (let x = Math.floor(a / 24) * 24; x < b; x += 24) { g.beginPath(); g.moveTo(x, floor); g.lineTo(x + (x - D.cam.x) * 0.6, floor + 120); g.stroke(); }
  };
  K.door = (g, x, y, { open = 0, w = 34, h = 78, col = "#4a3527", frame = "#2a1f18", lit = null } = {}) => {
    g.fillStyle = frame; g.fillRect(x - w / 2 - 4, y - h - 4, w + 8, h + 4);
    g.fillStyle = lit || "#0b0b0e"; g.fillRect(x - w / 2, y - h, w, h);
    for (const side of [-1, 1]) { const leaf = w / 2 * (1 - open * 0.85), hx = x + side * w / 2; g.fillStyle = col; g.fillRect(Math.min(hx, hx - side * leaf), y - h, leaf, h); g.strokeStyle = "rgba(0,0,0,0.35)"; g.lineWidth = 0.6; g.strokeRect(Math.min(hx, hx - side * leaf) + 2, y - h + 4, leaf - 4, h * 0.42); g.strokeRect(Math.min(hx, hx - side * leaf) + 2, y - h * 0.5, leaf - 4, h * 0.44); }
    if (open < 0.1) { g.fillStyle = "#c9a45a"; g.beginPath(); g.arc(x - 3, y - h * 0.48, 1.1, 0, TAU); g.arc(x + 3, y - h * 0.48, 1.1, 0, TAU); g.fill(); }
  };
  K.clock = (g, x, y, r, hours, minutes, { face = "#efe6d2", rim = "#6b5a3a" } = {}) => {
    g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); fillStroke(g, face, r * 0.12, rim);
    g.strokeStyle = INK; g.lineCap = "round";
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.lineWidth = r * (i % 3 ? 0.03 : 0.06); g.beginPath(); g.moveTo(x + Math.sin(a) * r * 0.78, y - Math.cos(a) * r * 0.78); g.lineTo(x + Math.sin(a) * r * 0.9, y - Math.cos(a) * r * 0.9); g.stroke(); }
    const ha = ((hours % 12) + minutes / 60) / 12 * TAU, ma = minutes / 60 * TAU;
    g.lineWidth = r * 0.08; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(ha) * r * 0.5, y - Math.cos(ha) * r * 0.5); g.stroke();
    g.lineWidth = r * 0.05; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(ma) * r * 0.75, y - Math.cos(ma) * r * 0.75); g.stroke();
    g.fillStyle = "#b8343a"; g.beginPath(); g.arc(x, y, r * 0.06, 0, TAU); g.fill(); g.restore();
  };
  K.window = (g, D, x, y, w, h, { sky = "#10162a", flash = 0, rain = 1, frame = "#1c1a1f", inside = null, t = 0 } = {}) => {
    g.save(); g.fillStyle = frame; g.fillRect(x - 3, y - 3, w + 6, h + 6);
    g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.fillStyle = sky; g.fillRect(x, y, w, h);
    if (inside) inside(g, x, y, w, h);
    if (flash > 0) { g.globalAlpha = flash; g.fillStyle = "#cdd8ff"; g.fillRect(x, y, w, h); g.globalAlpha = 1; }
    if (rain) { const r = rngOf(3); g.strokeStyle = "rgba(200,215,255,0.35)"; g.lineWidth = 0.4; for (let i = 0; i < 26 * rain; i++) { const dx = x + r() * w, dy = y + ((r() * h + t * (30 + r() * 30)) % h); g.beginPath(); g.moveTo(dx, dy); g.lineTo(dx, dy + 2 + r() * 3); g.stroke(); } }
    g.restore();
    g.fillStyle = frame; g.fillRect(x + w / 2 - 1, y, 2, h); g.fillRect(x, y + h / 2 - 1, w, 2);
  };
  K.table = (g, x, y, w, { top = "#4a3a2c", h = 26 } = {}) => {
    rr(g, x - w / 2, y - h, w, 4, 1); fillStroke(g, top, 1);
    g.fillStyle = "#1a1612"; g.fillRect(x - w / 2 + 4, y - h + 4, 2.4, h - 4); g.fillRect(x + w / 2 - 6.4, y - h + 4, 2.4, h - 4);
  };
  K.deskPhone = (g, x, y, t, ring = true) => {
    rr(g, x - 6, y - 5, 12, 5, 1.5); fillStroke(g, "#2b2b30", 0.8);
    rr(g, x - 7, y - 8 + (ring && Math.sin(t * 40) > 0 && (t % 1.4) < 0.8 ? -0.6 : 0), 14, 3, 1.5); fillStroke(g, "#1d1d22", 0.8);
    if (ring) K.ringLines(g, x, y - 10, t, 0.7);
  };
  // wall of monitors: content(g, w, h, i) draws inside each screen; returns nothing
  K.screens = (g, D, x, y, cols, rows, sw, sh, content, { glow = "#4da3ff", power = 1 } = {}) => {
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const sx = x + j * (sw + 3), sy = y + i * (sh + 3);
      g.fillStyle = "#0b0d12"; g.fillRect(sx - 1.5, sy - 1.5, sw + 3, sh + 3);
      g.save(); g.beginPath(); g.rect(sx, sy, sw, sh); g.clip(); g.translate(sx, sy); g.fillStyle = "#06121f"; g.fillRect(0, 0, sw, sh);
      if (power > 0) { g.globalAlpha = power; content(g, sw, sh, i * cols + j); }
      g.restore();
    }
    if (power > 0) D.glowAt(x + cols * (sw + 3) / 2, y + rows * (sh + 3) / 2, Math.max(cols * sw, rows * sh) * 0.9, glow, 0.35 * power);
  };
  // a sea map with a coastline and a plane track
  K.map = (g, w, h, t, { blink = true, lost = false, kesh = 0, planeAt = 0.62 } = {}) => {
    g.fillStyle = "#071a2e"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(77,163,255,0.18)"; g.lineWidth = 0.3; for (let i = 0; i < w; i += w / 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); } for (let i = 0; i < h; i += h / 5) { g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
    const land = (pts, col) => { g.fillStyle = col; g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo(a * w, b * h) : g.moveTo(a * w, b * h))); g.closePath(); g.fill(); };
    land([[0, 0.55], [0.18, 0.5], [0.3, 0.62], [0.25, 0.8], [0.32, 1], [0, 1]], "#123a2a");
    land([[0.7, 0], [1, 0], [1, 0.5], [0.86, 0.42], [0.78, 0.2]], "#123a2a");
    if (kesh) { g.globalAlpha *= kesh; land([[0.7, 0], [1, 0], [1, 0.5], [0.86, 0.42], [0.78, 0.2]], "rgba(255,77,46,0.45)"); g.globalAlpha = 1;
      g.fillStyle = "#ff4d2e"; g.font = `bold ${h * 0.09}px "DejaVu Sans Mono", monospace`; g.fillText("KESH", w * 0.82, h * 0.18); }
    g.fillStyle = "rgba(198,244,50,0.85)"; g.font = `bold ${h * 0.07}px "DejaVu Sans Mono", monospace`; g.fillText("MEROVIA", w * 0.04, h * 0.92);
    // the plane's track
    g.setLineDash([w * 0.012, w * 0.012]); g.strokeStyle = "rgba(255,255,255,0.55)"; g.lineWidth = w * 0.006;
    g.beginPath(); g.moveTo(w * 0.15, h * 0.6); g.quadraticCurveTo(w * 0.45, h * 0.3, w * planeAt, h * 0.38); g.stroke(); g.setLineDash([]);
    const px = w * planeAt, py = h * 0.38;
    const sweep = (t * 0.6) % 1; g.strokeStyle = "rgba(77,163,255,0.35)"; g.lineWidth = w * 0.004; g.beginPath(); g.arc(px, py, w * 0.25 * sweep, 0, TAU); g.globalAlpha = (1 - sweep) * g.globalAlpha; g.stroke(); g.globalAlpha = 1;
    if (!lost) { if (!blink || Math.sin(t * 7) > -0.2) { g.fillStyle = "#fff"; g.save(); g.translate(px, py); g.rotate(-0.15); K.planeIcon(g, w * 0.03); g.restore(); } }
    else { g.strokeStyle = "#ff4d2e"; g.lineWidth = w * 0.006; g.beginPath(); g.arc(px, py, w * 0.04, 0, TAU); g.stroke(); if (Math.sin(t * 5) > 0) { g.fillStyle = "#ff4d2e"; g.font = `bold ${h * 0.085}px "DejaVu Sans Mono", monospace`; g.fillText("SIGNAL LOST", px - w * 0.18, py + h * 0.17); } }
  };
  K.planeIcon = (g, s) => { g.beginPath(); g.moveTo(s, 0); g.lineTo(-s * 0.6, -s * 0.15); g.lineTo(-s * 0.4, -s * 0.9); g.lineTo(-s * 0.15, -s * 0.9); g.lineTo(s * 0.15, -s * 0.15); g.lineTo(s * 0.15, s * 0.15); g.lineTo(-s * 0.15, s * 0.9); g.lineTo(-s * 0.4, s * 0.9); g.lineTo(-s * 0.6, s * 0.15); g.lineTo(-s, s * 0.35); g.lineTo(-s, -s * 0.35); g.lineTo(-s * 0.6, -s * 0.15); g.closePath(); g.fill(); };
  K.dataScreen = (g, w, h, t, i, col = "#4da3ff") => {
    const r = rngOf(i * 17 + 3); g.fillStyle = col;
    for (let k = 0; k < 7; k++) { g.globalAlpha = 0.25 + r() * 0.5; g.fillRect(w * 0.08, h * (0.12 + k * 0.11), w * (0.2 + r() * 0.6) * (0.85 + 0.15 * Math.sin(t * 2 + k)), h * 0.05); }
    g.globalAlpha = 0.8; g.strokeStyle = col; g.lineWidth = h * 0.02; g.beginPath(); for (let k = 0; k <= 20; k++) { const x = w * (0.08 + k * 0.042), y = h * (0.88 - 0.12 * (0.5 + 0.5 * Math.sin(k * 0.9 + t * 2 + i))); k ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); g.globalAlpha = 1;
  };

  // ---------------- vehicles (draw functions for FluidStick props: origin at the ground under the middle)
  K.scooter = (c, p) => {
    const f = p.face || 1, spin = p.spin || 0; c.save(); c.scale(f, 1);
    c.lineJoin = "round"; c.lineCap = "round";
    const wheel = (x) => { c.beginPath(); c.arc(x, -5, 5, 0, TAU); fillStroke(c, "#1b1b1f", 1.3); c.strokeStyle = "#6c6f7a"; c.lineWidth = 0.7; for (let i = 0; i < 3; i++) { const a = spin + i * TAU / 3; c.beginPath(); c.moveTo(x, -5); c.lineTo(x + Math.cos(a) * 3.6, -5 + Math.sin(a) * 3.6); c.stroke(); } };
    wheel(-15); wheel(16);
    c.beginPath(); c.moveTo(-20, -9); c.quadraticCurveTo(-21, -19, -10, -20); c.lineTo(4, -20); c.quadraticCurveTo(9, -12, 12, -9); c.lineTo(-20, -9); fillStroke(c, "#ff4d2e", 1.3);
    c.beginPath(); c.moveTo(-15, -21); c.lineTo(1, -21); c.lineTo(0, -24); c.lineTo(-14, -24); c.closePath(); fillStroke(c, "#1d1d22", 1.1);   // seat
    c.lineWidth = 1.8; c.strokeStyle = INK; c.beginPath(); c.moveTo(12, -9); c.lineTo(16, -5); c.moveTo(12, -9); c.lineTo(9, -36); c.stroke();   // fork, stem
    c.beginPath(); c.moveTo(5, -37); c.lineTo(13, -35); c.stroke();
    c.beginPath(); c.moveTo(10, -30); c.lineTo(17, -29); c.lineTo(17, -24); c.lineTo(12, -23); c.closePath(); fillStroke(c, "#ff4d2e", 1.1);
    if (p.box !== false) { rr(c, -27, -40, 17, 16, 1.5); fillStroke(c, "#c6f432", 1.3); c.strokeStyle = INK; c.lineWidth = 0.8; c.beginPath(); c.arc(-20.5, -32, 2.4, 0, TAU); c.moveTo(-14.3, -32); c.arc(-16.5, -32, 2.4, 0, TAU); c.stroke(); }
    if (p.lamp) { c.fillStyle = "#fff6d0"; c.beginPath(); c.arc(17.5, -26.5, 1.6, 0, TAU); c.fill(); }
    c.restore();
  };
  K.truck = (c, p) => {
    const f = p.face || 1; c.save(); c.scale(f, 1);
    const body = p.col || "#3f4a2c";
    rr(c, -60, -52, 78, 44, 2); fillStroke(c, body, 1.4);                     // canvas back
    c.strokeStyle = "rgba(0,0,0,0.35)"; c.lineWidth = 0.6; for (let x = -52; x < 18; x += 12) { c.beginPath(); c.moveTo(x, -52); c.lineTo(x, -8); c.stroke(); }
    c.beginPath(); c.moveTo(20, -8); c.lineTo(20, -38); c.lineTo(38, -38); c.lineTo(46, -22); c.lineTo(48, -8); c.closePath(); fillStroke(c, body, 1.4);  // cab
    c.beginPath(); c.moveTo(24, -35); c.lineTo(36, -35); c.lineTo(42, -23); c.lineTo(24, -23); c.closePath(); fillStroke(c, "#11151c", 0.9);
    for (const x of [-44, -26, 34]) { c.beginPath(); c.arc(x, -7, 7.5, 0, TAU); fillStroke(c, "#141418", 1.3); c.fillStyle = "#3a3d44"; c.beginPath(); c.arc(x, -7, 3, 0, TAU); c.fill(); }
    c.fillStyle = "#e8e2c8"; c.fillRect(45, -18, 3, 4);
    c.restore();
  };
  K.van = (c, p) => {
    const f = p.face || 1; c.save(); c.scale(f, 1);
    c.beginPath(); c.moveTo(-34, -8); c.lineTo(-34, -40); c.lineTo(18, -40); c.lineTo(30, -24); c.lineTo(32, -8); c.closePath(); fillStroke(c, p.col || "#d8d3c4", 1.3);
    c.beginPath(); c.moveTo(19, -37); c.lineTo(28, -25); c.lineTo(19, -25); c.closePath(); fillStroke(c, "#11151c", 0.8);
    for (const x of [-22, 20]) { c.beginPath(); c.arc(x, -7, 6, 0, TAU); fillStroke(c, "#141418", 1.2); }
    if (p.label) { c.fillStyle = "#2d2d2d"; c.font = '7px "Bagel Fat One"'; c.fillText(p.label, -28, -22); }
    c.restore();
  };
  K.headlights = (D, x, y, dir, a = 1, len = 160) => { D.beam(x, y, dir > 0 ? 0.03 : PI - 0.03, 0.16, len, "#fff3c4", 0.32 * a); D.glowAt(x, y, 10, "#fff6d8", 0.9 * a); };
  K.plane = (g, x, y, s = 1, rot = 0, { lights = 0, t = 0, col = "#e9ecf2" } = {}) => {
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s); g.lineJoin = "round";
    g.beginPath(); g.moveTo(-50, -2); g.quadraticCurveTo(-52, -8, -44, -8); g.lineTo(38, -8); g.quadraticCurveTo(52, -6, 54, 0); g.quadraticCurveTo(50, 4, 38, 4); g.lineTo(-44, 4); g.closePath(); fillStroke(g, col, 1.2);
    g.beginPath(); g.moveTo(-40, -8); g.lineTo(-50, -26); g.lineTo(-42, -26); g.lineTo(-28, -8); g.closePath(); fillStroke(g, col, 1.2);
    g.beginPath(); g.moveTo(-6, 0); g.lineTo(-22, 22); g.lineTo(-12, 22); g.lineTo(12, 0); g.closePath(); fillStroke(g, "#cfd4de", 1.2);
    g.fillStyle = "#1d2a44"; for (let i = 0; i < 9; i++) g.fillRect(-30 + i * 7, -5, 3, 3);
    g.fillStyle = "#b8343a"; g.fillRect(-50, -24, 6, 5); g.fillStyle = "#1d2a44"; g.font = "bold 6px 'DejaVu Sans Mono'"; g.fillText("UNITY ONE", -14, 2.6);
    if (lights && Math.sin(t * 8) > 0.6) { g.fillStyle = "#ff3030"; g.beginPath(); g.arc(-14, 22, 1.5, 0, TAU); g.fill(); }
    g.restore();
  };
  K.boat = (g, D, x, y, t, { lamp = 1 } = {}) => {
    const rock = Math.sin(t * 1.3) * 0.05, bob = Math.sin(t * 1.7) * 1.5;
    g.save(); g.translate(x, y + bob); g.rotate(rock);
    g.beginPath(); g.moveTo(-60, -14); g.lineTo(60, -16); g.lineTo(46, 6); g.lineTo(-50, 6); g.closePath(); fillStroke(g, "#7a2e24", 1.4);
    g.fillStyle = "#e9e1cc"; g.fillRect(-56, -16, 114, 3);
    rr(g, -8, -40, 34, 25, 1); fillStroke(g, "#d9d2bf", 1.3); g.fillStyle = "#ffd98a"; g.fillRect(-3, -35, 10, 8); g.fillRect(12, -35, 10, 8);
    g.strokeStyle = INK; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-30, -16); g.lineTo(-30, -70); g.lineTo(10, -40); g.stroke();
    g.restore();
    if (lamp) { D.glowAt(x + 7, y - 31 + bob, 30, "#ffcf7a", 0.5 * lamp); K.reflect(g, x + 7, y + 6, "#ffcf7a", 0.4 * lamp, 50, 6, t); }
  };
  K.sheep = (g, x, y, t, k = 0) => {
    const bob = Math.abs(Math.sin(t * 2 + k)) * 0.6;
    g.save(); g.translate(x, y - bob);
    g.strokeStyle = INK; g.lineWidth = 1.1; g.lineCap = "round"; for (const lx of [-5, -2, 3, 6]) { g.beginPath(); g.moveTo(lx, -6); g.lineTo(lx, 0); g.stroke(); }
    g.fillStyle = "#f3efe4"; for (const [cx, cy, r] of [[-5, -10, 4], [0, -12, 4.6], [5, -10, 4], [0, -8, 4.5], [-3, -13, 3.6], [3, -13, 3.6]]) { g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill(); }
    g.beginPath(); g.ellipse(8.5, -11, 2.6, 2, 0.3, 0, TAU); fillStroke(g, "#2b2b2b", 0.8);
    g.restore();
  };

  // ---------------- landscape, water, tower
  K.hill = (g, D, { x0 = -800, x1 = 800, y = 106, peakX = 0, peakH = 60, width = 300, color = "#0f1420" } = {}) => {
    g.fillStyle = color; g.beginPath(); g.moveTo(x0, y + 400); g.lineTo(x0, y);
    for (let x = x0; x <= x1; x += 6) { const d = (x - peakX) / width; g.lineTo(x, y - peakH * Math.exp(-d * d * 2.2) + Math.sin(x * 0.05) * 1.2); }
    g.lineTo(x1, y + 400); g.closePath(); g.fill();
  };
  K.tower = (g, D, x, y, h = 220, { t = 0, blink = 1, color = "#0c0f16", lit = 0 } = {}) => {
    g.save(); g.strokeStyle = color; g.lineWidth = 1.6; g.lineCap = "round";
    const wAt = (k) => lerp(26, 3, k);
    g.beginPath(); g.moveTo(x - wAt(0), y); g.lineTo(x - wAt(1), y - h); g.moveTo(x + wAt(0), y); g.lineTo(x + wAt(1), y - h); g.stroke();
    g.lineWidth = 0.8;
    for (let k = 0; k < 1; k += 0.08) { const a = y - h * k, b = y - h * (k + 0.08); g.beginPath(); g.moveTo(x - wAt(k), a); g.lineTo(x + wAt(k + 0.08), b); g.moveTo(x + wAt(k), a); g.lineTo(x - wAt(k + 0.08), b); g.moveTo(x - wAt(k), a); g.lineTo(x + wAt(k), a); g.stroke(); }
    g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y - h); g.lineTo(x, y - h - 30); g.stroke();
    for (const k of [0.45, 0.75]) { g.fillStyle = color; g.fillRect(x - 6, y - h * k - 6, 12, 12); }
    g.restore();
    const on = Math.sin(t * 3) > 0.3 ? 1 : 0.15;
    for (const yy of [y - h - 30, y - h * 0.6]) { g.fillStyle = `rgba(255,60,60,${on})`; g.beginPath(); g.arc(x, yy, 1.8, 0, TAU); g.fill(); D.glowAt(x, yy, 18, "#ff3a3a", 0.7 * on * blink); }
    // studio block at the foot
    g.fillStyle = "#151a24"; g.fillRect(x - 46, y - 46, 92, 46);
    g.fillStyle = lit ? "#ffcf7a" : "#232a38"; for (let i = 0; i < 5; i++) g.fillRect(x - 40 + i * 17, y - 38, 9, 10);
    if (lit) D.glowAt(x, y - 30, 60, "#ffb64a", 0.25 * lit);
  };
  K.water = (g, D, y, t, { top = "#0f2238", bottom = "#050b14", crest = "rgba(170,200,255,0.25)", amp = 2.5, speed = 1 } = {}) => {
    const v = D.view();
    g.fillStyle = vgrad(g, y - amp, y + 160, [[0, top], [1, bottom]]); g.beginPath(); g.moveTo(v.x0 - 20, y + 600);
    for (let x = v.x0 - 20; x <= v.x1 + 20; x += 3) g.lineTo(x, y + Math.sin(x * 0.06 + t * 1.4 * speed) * amp + Math.sin(x * 0.17 - t * 2.1 * speed) * amp * 0.4);
    g.lineTo(v.x1 + 20, y + 600); g.closePath(); g.fill();
    g.strokeStyle = crest; g.lineWidth = 0.6;
    for (let row = 1; row < 8; row++) { const yy = y + row * row * 3; g.beginPath(); for (let x = v.x0 - 20; x <= v.x1 + 20; x += 4) { const yw = yy + Math.sin(x * (0.08 - row * 0.005) + t * 1.2 + row) * (amp * 0.5); x === v.x0 - 20 ? g.moveTo(x, yw) : g.lineTo(x, yw); } g.globalAlpha = 0.6 / row + 0.1; g.stroke(); }
    g.globalAlpha = 1;
  };
  K.sun = (D, x, y, r, a = 1) => { D.glowAt(x, y, r * 6, "#ffb347", 0.5 * a); D.glowAt(x, y, r * 2.2, "#ffd27a", 0.8 * a); D.g.save(); D.g.globalAlpha = a; D.g.fillStyle = "#fff1c9"; D.g.beginPath(); D.g.arc(x, y, r, 0, TAU); D.g.fill(); D.g.restore(); };
  K.rays = (D, x, y, n, len, color, a = 0.12, t = 0) => {
    const g = D.g; g.save(); g.globalCompositeOperation = "lighter";
    for (let i = 0; i < n; i++) { const ang = PI * 0.15 + (i / n) * PI * 0.7 + Math.sin(t * 0.2 + i) * 0.02, sp = 0.025 + 0.02 * Math.sin(i * 3.1);
      const gr = g.createRadialGradient(x, y, 0, x, y, len); gr.addColorStop(0, color); gr.addColorStop(1, "rgba(0,0,0,0)");
      g.globalAlpha = a * (0.5 + 0.5 * Math.sin(i * 2.3 + t * 0.3)); g.fillStyle = gr; g.beginPath(); g.moveTo(x, y); g.arc(x, y, len, ang - sp, ang + sp); g.closePath(); g.fill(); }
    g.restore();
  };

  // ---------------- crowds and extras as cheap silhouettes (far away)
  K.crowd = (g, x0, x1, y, n, seed, { color = "#0d1018", phones = 0, t = 0, s = 0.5 } = {}) => {
    const r = rngOf(seed);
    for (let i = 0; i < n; i++) {
      const x = lerp(x0, x1, r()), sc = s * (0.85 + r() * 0.3), bob = Math.sin(t * (1 + r()) + i) * 0.6, hy = y - 70 * sc + bob;
      g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 3.2 * sc; g.lineCap = "round";
      g.beginPath(); g.moveTo(x - 6 * sc, y); g.lineTo(x, y - 34 * sc); g.lineTo(x + 6 * sc, y); g.moveTo(x, y - 34 * sc); g.lineTo(x, hy + 8 * sc); g.stroke();
      g.beginPath(); g.arc(x, hy, 8 * sc, 0, TAU); g.fill();
      if (phones && r() < phones) { g.fillStyle = "#cfe3ff"; g.fillRect(x + 4 * sc, hy + 8 * sc, 4 * sc, 6 * sc); }
    }
  };

  // ---------------- props drawn in the hand (origin = grip point)
  K.pizzaBox = (c, p) => { rr(c, -9, -4, 18, 4.5, 0.8); fillStroke(c, "#e8d2a8", 0.9); c.strokeStyle = "#b8343a"; c.lineWidth = 0.6; c.beginPath(); c.moveTo(-4, -2); c.lineTo(4, -2); c.stroke();
    if (p.steam) { c.strokeStyle = `rgba(255,255,255,${0.5 * p.steam})`; c.lineWidth = 0.7; for (let i = -1; i <= 1; i++) { c.beginPath(); const tt = p.w.time * 2 + i; c.moveTo(i * 4, -5); c.bezierCurveTo(i * 4 + Math.sin(tt) * 2, -9, i * 4 - Math.sin(tt) * 2, -12, i * 4 + Math.sin(tt * 1.3), -15); c.stroke(); } } };
  K.book = (c, p) => { rr(c, -6, -8, 12, 15, 0.8); fillStroke(c, "#6b2d22", 0.9); c.fillStyle = "#e8dcbf"; c.fillRect(-5, -7, 1.2, 13); c.strokeStyle = "#e6d7a8"; c.lineWidth = 2; c.beginPath(); c.moveTo(-6, -3); c.lineTo(6, -2); c.stroke(); };
  K.folder = (c) => { rr(c, -7, -9, 14, 18, 0.8); fillStroke(c, "#c9b28a", 0.9); c.fillStyle = "#b8343a"; c.fillRect(-5, -6, 10, 2.4); };
  K.pen = (c) => { c.strokeStyle = INK; c.lineWidth = 1.4; c.lineCap = "round"; c.beginPath(); c.moveTo(-4, 1); c.lineTo(4, -1); c.stroke(); c.strokeStyle = "#c9a45a"; c.lineWidth = 0.6; c.beginPath(); c.moveTo(2, -0.6); c.lineTo(4, -1); c.stroke(); };
  K.rifle = (c) => { c.strokeStyle = "#1a1c18"; c.lineWidth = 1.6; c.lineCap = "round"; c.beginPath(); c.moveTo(-6, 2); c.lineTo(14, -2); c.stroke(); c.lineWidth = 2.6; c.beginPath(); c.moveTo(-8, 2.6); c.lineTo(-2, 1.6); c.stroke(); };
  K.phoneHand = (c, p) => { rr(c, -2.2, -4, 4.4, 7.4, 0.8); fillStroke(c, "#111", 0.5); c.fillStyle = p.glow || "#bcd8ff"; c.fillRect(-1.6, -3.4, 3.2, 6); };
  K.chair = (c, p) => { const s = p.s || 1; c.save(); c.scale(p.face || 1, 1); c.strokeStyle = "#2a1d14"; c.lineCap = "round"; c.lineWidth = 2.6 * s; c.beginPath(); c.moveTo(-9 * s, 0); c.lineTo(-8 * s, -17 * s); c.lineTo(-11 * s, -44 * s); c.moveTo(8 * s, 0); c.lineTo(7 * s, -17 * s); c.stroke(); c.lineWidth = 4 * s; c.strokeStyle = "#6b4a30"; c.beginPath(); c.moveTo(-9 * s, -17 * s); c.lineTo(9 * s, -17 * s); c.moveTo(-10.6 * s, -40 * s); c.lineTo(-9.4 * s, -30 * s); c.stroke(); c.restore(); };
  K.mug = (c) => { rr(c, -2.6, -3.6, 5.2, 6, 1); fillStroke(c, "#e9e1cc", 0.7); c.strokeStyle = INK; c.lineWidth = 0.7; c.beginPath(); c.arc(3.2, -0.6, 1.6, -PI / 2, PI / 2); c.stroke(); };
  K.sandwich = (c) => { c.beginPath(); c.moveTo(-4, 1); c.lineTo(4, 1); c.lineTo(0, -4); c.closePath(); fillStroke(c, "#e8c77a", 0.6); c.fillStyle = "#7cb342"; c.fillRect(-3, -0.4, 6, 0.8); };
  K.mic = (c) => { c.strokeStyle = "#222"; c.lineWidth = 1; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -14); c.stroke(); rr(c, -1.6, -19, 3.2, 6, 1.5); fillStroke(c, "#2a2a2e", 0.6); };

  // ---------------- studio
  K.studioCam = (g, D, x, y, { tally = 1, t = 0, face = -1 } = {}) => {
    g.save(); g.translate(x, y); g.scale(face, 1); g.strokeStyle = "#16181d"; g.lineWidth = 1.4; g.lineCap = "round";
    g.beginPath(); g.moveTo(0, -40); g.lineTo(-12, 0); g.moveTo(0, -40); g.lineTo(12, 0); g.moveTo(0, -40); g.lineTo(0, 0); g.stroke();
    rr(g, -14, -60, 30, 18, 2); fillStroke(g, "#2a2d35", 1.2); rr(g, 16, -57, 9, 12, 1.5); fillStroke(g, "#1a1c22", 1.2);
    g.fillStyle = "#0a0c10"; g.beginPath(); g.arc(25, -51, 4.6, 0, TAU); g.fill(); g.fillStyle = "#3a6ea5"; g.beginPath(); g.arc(25.5, -51.5, 2, 0, TAU); g.fill();
    g.restore();
    if (tally) { g.fillStyle = "#ff2b2b"; g.beginPath(); g.arc(x + face * -8, y - 63, 1.8, 0, TAU); g.fill(); D.glowAt(x + face * -8, y - 63, 12, "#ff2b2b", 0.8 * tally); }
  };
  K.onAir = (g, D, x, y, on = 1) => { rr(g, x - 20, y - 7, 40, 14, 2); fillStroke(g, on ? "#c81e1e" : "#3a1515", 1.2); g.fillStyle = on ? "#fff" : "#6b4a4a"; g.font = '8px "Bagel Fat One"'; g.textAlign = "center"; g.fillText("ON AIR", x, y + 3); g.textAlign = "left"; if (on) D.glowAt(x, y, 40, "#ff2020", 0.45 * on); };
  K.spotlight = (g, D, x, y, tx, ty, a = 1, color = "#fff2d6") => { const ang = Math.atan2(ty - y, tx - x); D.beam(x, y, ang, 0.2, Math.hypot(tx - x, ty - y) * 1.3, color, 0.3 * a); g.fillStyle = "#1b1d22"; rr(g, x - 6, y - 4, 12, 8, 2); g.fill(); D.glowAt(x, y, 8, color, 0.8 * a); };

  // ---------------- kitchen and streets
  K.kitchen = (g, D, x0, x1, y) => {
    g.fillStyle = "#6f7682"; g.fillRect(x0, y - 34, x1 - x0, 34); g.fillStyle = "#a9b0bb"; g.fillRect(x0, y - 36, x1 - x0, 3);
    g.strokeStyle = "#555c68"; g.lineWidth = 0.6; for (let x = x0; x < x1; x += 30) g.strokeRect(x + 2, y - 30, 26, 26);
    g.strokeStyle = "#4b515c"; g.lineWidth = 0.8; g.beginPath(); g.moveTo(x0, y - 95); g.lineTo(x1, y - 95); g.stroke();
    for (let x = x0 + 20; x < x1; x += 34) { g.beginPath(); g.moveTo(x, y - 95); g.lineTo(x, y - 88); g.stroke(); g.beginPath(); g.arc(x, y - 82, 6, 0, TAU); g.fillStyle = "#3d424c"; g.fill(); g.beginPath(); g.moveTo(x + 6, y - 82); g.lineTo(x + 13, y - 82); g.stroke(); }
  };
  K.bins = (g, x, y) => { for (let i = 0; i < 3; i++) { rr(g, x + i * 18, y - 26, 16, 26, 1.5); fillStroke(g, ["#2f6b3a", "#3a3f4a", "#7a5a1e"][i], 1.1); g.fillStyle = "#1a1d22"; g.fillRect(x + i * 18 - 1, y - 28, 18, 3); } };
  K.stall = (g, D, x, y, { col = "#2ec4b6", t = 0 } = {}) => {
    g.fillStyle = "#2a2622"; g.fillRect(x - 30, y - 20, 60, 20); g.strokeStyle = "#141414"; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x - 28, y - 20); g.lineTo(x - 28, y - 62); g.moveTo(x + 28, y - 20); g.lineTo(x + 28, y - 62); g.stroke();
    for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? col : "#f1ead8"; const sway = Math.sin(t * 6 + x) * 1.2; g.beginPath(); g.moveTo(x - 34 + i * 11.3, y - 66); g.lineTo(x - 34 + (i + 1) * 11.3, y - 66); g.lineTo(x - 34 + (i + 1) * 11.3, y - 56 + sway); g.quadraticCurveTo(x - 34 + (i + 0.5) * 11.3, y - 52 + sway, x - 34 + i * 11.3, y - 56 + sway); g.closePath(); g.fill(); }
    g.fillStyle = "#9fb7c9"; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(x - 20 + i * 10, y - 22, 4.5, 1.6, 0, 0, TAU); g.fill(); }
  };
  K.tramline = (g, x0, x1, y, { color = "#12151d" } = {}) => {
    g.fillStyle = color; g.fillRect(x0, y - 132, x1 - x0, 12);
    for (let x = x0; x < x1; x += 90) { g.fillRect(x, y - 122, 9, 122); g.beginPath(); g.moveTo(x - 10, y - 120); g.lineTo(x + 19, y - 120); g.lineTo(x + 9, y - 110); g.lineTo(x, y - 110); g.closePath(); g.fill(); }
  };
  K.wall = (g, x0, x1, y, h, { col = "#232733", brick = true } = {}) => {
    g.fillStyle = col; g.fillRect(x0, y - h, x1 - x0, h);
    if (brick) { g.strokeStyle = "rgba(0,0,0,0.25)"; g.lineWidth = 0.4; for (let yy = y - h; yy < y; yy += 5) { g.beginPath(); g.moveTo(x0, yy); g.lineTo(x1, yy); g.stroke(); for (let x = x0 + ((yy / 5) % 2) * 6; x < x1; x += 12) { g.beginPath(); g.moveTo(x, yy); g.lineTo(x, yy + 5); g.stroke(); } } }
  };

  // ---------------- phone UI overlay (screen space)
  K.phoneUI = (g, cx, cy, h, lines, { glow = 1 } = {}) => {
    const w = h * 0.5; g.save(); g.translate(cx - w / 2, cy - h / 2);
    g.shadowColor = "rgba(0,0,0,0.5)"; g.shadowBlur = h * 0.05; rr(g, 0, 0, w, h, w * 0.12); g.fillStyle = "#111"; g.fill(); g.shadowBlur = 0;
    rr(g, w * 0.05, h * 0.03, w * 0.9, h * 0.94, w * 0.09); g.fillStyle = "#f6f1e7"; g.fill();
    g.fillStyle = "#141414"; rr(g, w * 0.38, h * 0.045, w * 0.24, h * 0.02, h * 0.01); g.fill();
    let y = h * 0.14;
    for (const ln of lines) {
      if (ln.kind === "head") { rr(g, w * 0.1, y - h * 0.045, w * 0.8, h * 0.075, h * 0.02); g.fillStyle = "#ff4d2e"; g.fill(); g.fillStyle = "#fff"; g.font = `${h * 0.04}px "Bagel Fat One"`; { const tw = g.measureText(ln.text).width; if (tw > w * 0.7) g.font = `${(h * 0.04 * w * 0.7) / tw}px "Bagel Fat One"`; } g.fillText(ln.text, w * 0.15, y + h * 0.008); y += h * 0.09; continue; }
      g.fillStyle = ln.color || "#141414"; g.font = `${ln.bold ? "bold " : ""}${h * (ln.size || 0.032)}px ${ln.mono ? '"DejaVu Sans Mono", monospace' : '"Bagel Fat One"'}`;
      g.fillText(ln.text, w * 0.12, y); y += h * (ln.gap || 0.055);
    }
    g.restore();
  };

  window.KIT = K;
})();
