// CAST: the KC story characters on the FluidStick rig (identities from story/characters.json).
// Body colour + head accessory identify each character; Kaos stays the bare-headed ink original.
(() => {
  "use strict";
  const PI = Math.PI, TAU = PI * 2, INK = "#141414";
  const line = (c, s, w = 1.4, col = INK) => { c.lineWidth = w * s; c.strokeStyle = col; c.lineJoin = "round"; c.lineCap = "round"; };
  const fs = (c, fill, s, w = 1.4) => { c.fillStyle = fill; c.fill(); line(c, s, w); c.stroke(); };

  const ACC = {
    glasses(c, hd, s, f) { line(c, s, 0.9); const cx = hd.x + f * 1.4 * s, y = hd.y - 0.6 * s; for (const d of [-2.8, 2.8]) { c.beginPath(); c.arc(cx + d * s, y, 2.2 * s, 0, TAU); c.stroke(); } c.beginPath(); c.moveTo(cx - 0.6 * s, y); c.lineTo(cx + 0.6 * s, y); c.stroke(); },
    bun(c, hd, s, f, col = "#2a1d18") {
      c.beginPath(); c.arc(hd.x - f * 2.5 * s, hd.y - 10 * s, 3.6 * s, 0, TAU); fs(c, col, s, 1.1);
      c.beginPath(); c.arc(hd.x, hd.y - 0.5 * s, 8.4 * s, PI * 1.02, PI * 1.98); c.quadraticCurveTo(hd.x + f * 2 * s, hd.y - 6 * s, hd.x - f * 8.4 * s, hd.y + 1 * s); c.closePath(); fs(c, col, s, 1.1);
    },
    bob(c, hd, s, f, col = "#c9ccd3") {
      c.beginPath(); c.moveTo(hd.x - f * 9 * s, hd.y + 6 * s); c.quadraticCurveTo(hd.x - f * 11 * s, hd.y - 10 * s, hd.x, hd.y - 9.6 * s);
      c.quadraticCurveTo(hd.x + f * 9.5 * s, hd.y - 9 * s, hd.x + f * 9 * s, hd.y - 1 * s); c.quadraticCurveTo(hd.x + f * 3 * s, hd.y - 5 * s, hd.x - f * 2 * s, hd.y - 4 * s);
      c.quadraticCurveTo(hd.x - f * 6 * s, hd.y, hd.x - f * 5 * s, hd.y + 6 * s); c.closePath(); fs(c, col, s, 1.1);
    },
    peaked(c, hd, s, f, body = "#4a5230", band = "#20241a", badge = "#d9b24c") {
      c.beginPath(); c.ellipse(hd.x - f * 0.5 * s, hd.y - 8.5 * s, 10 * s, 3.6 * s, -f * 0.08, 0, TAU); fs(c, body, s, 1.2);
      c.beginPath(); c.rect(hd.x - 7.5 * s, hd.y - 8 * s, 15 * s, 3.2 * s); fs(c, band, s, 1.1);
      c.beginPath(); c.moveTo(hd.x + f * 2 * s, hd.y - 4.8 * s); c.quadraticCurveTo(hd.x + f * 9 * s, hd.y - 5 * s, hd.x + f * 11 * s, hd.y - 2.5 * s); c.lineTo(hd.x + f * 2 * s, hd.y - 3.6 * s); c.closePath(); fs(c, "#141414", s, 1);
      c.fillStyle = badge; c.beginPath(); c.arc(hd.x + f * 1.5 * s, hd.y - 10.2 * s, 1.4 * s, 0, TAU); c.fill();
    },
    moustache(c, hd, s, f, col = "#9a9a9a") { c.beginPath(); const x = hd.x + f * 2.4 * s, y = hd.y + 1.6 * s; c.moveTo(x - 2.8 * s, y + 0.9 * s); c.quadraticCurveTo(x, y - 1.2 * s, x + 2.8 * s, y + 0.9 * s); c.quadraticCurveTo(x, y + 0.1 * s, x - 2.8 * s, y + 0.9 * s); fs(c, col, s, 0.7); },
    beard(c, hd, s, f, col = "#c9c6bd") {   // a full chin beard (covers the mouth), not a crescent
      const r = 8.4 * s; c.beginPath(); c.arc(hd.x, hd.y, r, 0.08 * Math.PI, 0.92 * Math.PI); c.quadraticCurveTo(hd.x - 4 * s, hd.y + 15 * s, hd.x + f * 1 * s, hd.y + 15.5 * s); c.quadraticCurveTo(hd.x + 6 * s, hd.y + 14 * s, hd.x + r * Math.cos(0.08 * Math.PI), hd.y + r * Math.sin(0.08 * Math.PI)); c.closePath(); fs(c, col, s, 1);
      c.beginPath(); c.moveTo(hd.x + f * 0.5 * s, hd.y + 4.6 * s); c.quadraticCurveTo(hd.x + f * 2.5 * s, hd.y + 5.6 * s, hd.x + f * 4.5 * s, hd.y + 4.4 * s); line(c, s, 0.9); c.stroke(); },
    nightcap(c, hd, s, f) { c.beginPath(); c.moveTo(hd.x - 8.6 * s, hd.y - 3 * s); c.quadraticCurveTo(hd.x - f * 3 * s, hd.y - 18 * s, hd.x - f * 14 * s, hd.y - 6 * s); c.lineTo(hd.x + 8.6 * s, hd.y - 3 * s); c.closePath(); fs(c, "#3d6fb3", s, 1.1); c.beginPath(); c.arc(hd.x - f * 14 * s, hd.y - 5 * s, 2.2 * s, 0, TAU); fs(c, "#f3efe4", s, 0.9); },
    helmet(c, hd, s, f, col = "#4a5230") { c.beginPath(); c.arc(hd.x, hd.y - 1 * s, 9.8 * s, PI * 1.0, PI * 2.0); c.lineTo(hd.x + 10.6 * s, hd.y + 0.4 * s); c.lineTo(hd.x - 10.6 * s, hd.y + 0.4 * s); c.closePath(); fs(c, col, s, 1.2); },
    medals(c, man, s) { const P = man.pose, ch = P.chest, f = man.face; if (!ch) return; const cols = ["#d9b24c", "#b8343a", "#2ec4b6"]; for (let i = 0; i < 3; i++) { c.fillStyle = cols[i]; c.fillRect(ch.x + f * (2 + i * 2.2) * s, ch.y + 6 * s, 1.8 * s, 2.6 * s); } },
    tie(c, man, s, col = "#b8343a") { const P = man.pose; if (!P.neck) return; const n = P.neck, f = man.face; c.beginPath(); c.moveTo(n.x + f * 1.2 * s, n.y + 1 * s); c.lineTo(n.x + f * 2.6 * s, n.y + 9 * s); c.lineTo(n.x + f * 0.6 * s, n.y + 11 * s); c.lineTo(n.x - f * 0.2 * s, n.y + 2 * s); c.closePath(); fs(c, col, s, 0.7); },
  };

  // per character: body colour, scale, and what gets drawn on the head (this = the man)
  const LOOK = {
    kaos: { col: "#141414", s: 1, hat: null },
    mira: { col: "#2b4a6f", s: 0.96, hat(c, hd, ha, s) { ACC.bun(c, hd, s, this.face); ACC.glasses(c, hd, s, this.face); } },
    draycott: { col: "#4a5230", s: 1.12, hat(c, hd, ha, s) { ACC.moustache(c, hd, s, this.face); ACC.peaked(c, hd, s, this.face); ACC.medals(c, this, s); } },
    bram: { col: "#6b4f3a", s: 0.98, hat(c, hd, ha, s) { ACC.beard(c, hd, s, this.face); ACC.nightcap(c, hd, s, this.face); } },
    marlow: { col: "#6a2e44", s: 1, hat(c, hd, ha, s) { ACC.bob(c, hd, s, this.face); ACC.tie(c, this, s, "#d9b24c"); } },
    soldier: { col: "#4a5230", s: 1, hat(c, hd, ha, s) { ACC.helmet(c, hd, s, this.face); } },
    officer: { col: "#3d4530", s: 1.02, hat(c, hd, ha, s) { ACC.peaked(c, hd, s, this.face, "#3d4530", "#1d2016", "#a8a8a8"); } },
    official: { col: "#3b3b46", s: 1, hat(c, hd, ha, s) { ACC.tie(c, this, s, "#2b4a6f"); } },
    civilian: { col: "#55606e", s: 0.98, hat: null },
    fisher: { col: "#2f5b5b", s: 1, hat(c, hd, ha, s) { c.beginPath(); c.moveTo(hd.x - 11 * s, hd.y - 2 * s); c.quadraticCurveTo(hd.x, hd.y - 16 * s, hd.x + 11 * s, hd.y - 2 * s); c.closePath(); fs(c, "#e3b23c", s, 1.1); } },
  };

  function make(K, who, { x = 0, face = 1, y = null, s = null, expr = "neutral" } = {}) {
    const L = LOOK[who]; if (!L) throw new Error(`unknown character ${who}`);
    const hat = L.hat ? function (c, ...a) { c.save(); L.hat.call(this, c, ...a); c.restore(); } : null;   // accessories never leak stroke state into the limbs
    const m = K.w.man({ x, face, s: s ?? L.s, col: L.col, hat });
    m.who = who;
    if (y !== null) m.floor.snap(y);
    m.expr = expr;
    // a man defaults to looking ahead at head height
    m.look.x.snap(x + face * 40); m.look.y.snap(m.pose.head.y);
    return m;
  }

  // hold a pose every physics step: seated on a scooter at state() = {x, y, face}
  function ride(K, m, st, { back = false, lean = 0.12 } = {}) {
    let off = false;
    K.every(() => {
      const p = st();
      if (!p) {            // dismount: hand the body back to normal standing physics
        if (!off) { off = true; m.pin = null; m.free.l = m.free.r = true; m.grip.l = m.grip.r = "open"; m.crouch.t = 0; m.lean.t = 0; m.lift = 0; m.feet.l.lift = m.feet.r.lift = 0; }
        return;
      }
      off = false;
      const f = p.face, s = m.s;
      const seatX = p.x + f * (back ? -12 : -3), seatY = p.y - 24;
      m.face = f; m.walking = false; m.free.l = m.free.r = false;
      m.rx.snap(seatX); m.floor.snap(p.y);
      m.crouch.snap(seatY - (p.y - 33.4 * s));          // pelvis sits on the seat
      m.lean.snap((p.lean || 0) + lean * f);
      const footX = p.x + f * (back ? -6 : 3), lift = 8;
      m.pin = [footX - 2, footX + 2, lift];
      m.feet.l.x = footX - 2; m.feet.r.x = footX + 2; m.feet.l.lift = m.feet.r.lift = lift;
      const hx = back ? m.rx.v + f * 10 : p.x + f * 11, hy = back ? p.y - 40 : p.y - 36;
      for (const k of ["l", "r"]) { m.hand[k].x.snap(hx + (k === "l" ? -1 : 1)); m.hand[k].y.snap(hy); m.grip[k] = back ? "open" : "fist"; }
      m.look.x.snap(m.rx.v + f * 60); m.look.y.snap(m.pose.head ? m.pose.head.y : p.y - 70);
    });
  }

  // sit on a chair (drawn there from the start of the scene) at x, from time t until m._seat.on is false
  function sit(K, m, t, x) {
    const seat = { on: false }, s = m.s;
    K.w.prop(KIT.chair, { x, y: m.floor.v, z: -1, face: m.face, s });
    K.tl.at(t, () => { seat.on = true; m.rx.t = x; });
    m.to(K.tl, t, 0.5, { crouch: 14 * s });
    K.every(() => { if (seat.on) { m.pin = [x + m.face * 11 * s - 2, x + m.face * 11 * s + 2, 0]; m.walking = false; } });
    return seat;
  }

  // put a prop in a man's hand from time t (the prop follows the hand)
  const hold = (K, m, prop, k, t, ox = 0, oy = 0, rot = null) => { K.tl.at(t, () => prop.attach(m, k, ox, oy, rot)); };
  // pass a held prop from one man's hand to another's
  const pass = (K, a, b, prop, t, kA = "r", kB = "r") => {
    const meet = () => [(a.pose.head.x + b.pose.head.x) / 2, a.floor.v - 52];
    K.tl.at(t, () => { const p = meet(); a.reach(K.tl, t, 0.5, kA, p, -4); });
    K.tl.at(t + 0.1, () => { const p = meet(); b.reach(K.tl, t + 0.1, 0.45, kB, [p[0] + 1, p[1]], -4); });
    K.tl.at(t + 0.6, () => { prop.attach(b, kB, 0, 0); a.relax(K.tl, t + 0.6, kA); });
  };

  // a new character from data: {col, s, acc: ["glasses", "bun", ...], acc_col}; known characters keep their identity
  const define = (name, { col = "#55606e", s = 1, acc = [], acc_col } = {}) => {
    if (LOOK[name]) return;
    LOOK[name] = { col, s: Math.min(1.2, Math.max(0.7, s)), hat(c, hd, ha, sc) { for (const a of acc) { if (a === "medals") ACC.medals(c, this, sc); else if (a === "tie") ACC.tie(c, this, sc, acc_col); else if (ACC[a]) ACC[a](c, hd, sc, this.face, acc_col); } } };
  };
  window.CAST = { define, make, ride, sit, hold, pass, LOOK, ACC };
})();
