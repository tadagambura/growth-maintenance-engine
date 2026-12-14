// ep001 "The Night Shift President": shared sets and helpers for this episode's staging.
// Scene times come from the narration: K.at("phrase") is the second that phrase is spoken.
var EP = (() => {
  const { clamp, lerp, rngOf } = CINE;
  const RIM = "rgba(150,180,255,0.95)", WARM_RIM = "rgba(255,200,140,0.9)";
  // layer-space view for parallax p
  const lv = (D, p, ls = 1) => ({ x0: D.cam.x * p - D.W / 2 / (D.s * ls), x1: D.cam.x * p + D.W / 2 / (D.s * ls), y0: D.cam.y * p - D.H / 2 / (D.s * ls), y1: D.cam.y * p + D.H / 2 / (D.s * ls) });

  // stormy Port Aster at night: sky, clouds, two skyline layers, optional lightning bolt and lit-window rule
  function stormCity(D, t, { flash = 0, seed = 3, lit = null, boltX = null, boltSeed = 1, rainy = true, far = 0.18, mid = 0.42, base = 106, skyTop = "#05070e", skyBot = "#1b2337" } = {}) {
    D.sky([[0, skyTop], [0.6, "#0e1424"], [1, skyBot]]);
    const FL = 0.55, ML = 0.78;
    D.layer(far * 0.6, (g) => KIT.clouds(g, D, { y: -110, color: "#202a42", alpha: 0.85, seed, lit: flash * 0.6, scale: 1.4 }), far * 0.6, FL);
    if (boltX !== null && flash > 0.3) D.layer(far, (g) => KIT.bolt(g, boltX, -160, base - 30, boltSeed, flash), far, FL);
    D.layer(far, (g) => KIT.skyline(g, { seed: seed + 10, x0: -3000, x1: 6000, base: base - 10, hMin: 70, hMax: 190, color: flash > 0.3 ? "#222944" : "#151b2c", cull: [lv(D, far, FL).x0, lv(D, far, FL).x1],
      win: { size: 2.2, color: "#ffcf7a", color2: "#bcd2ff", lit: lit ? (x, y, k) => lit(x, y, k, "far") : (x, y, k) => (k < 0.16 ? 0.75 : 0) } }), far, FL);
    D.layer(far, (g) => D.fog(base - 20, 50, "rgba(60,75,110,0.9)", 0.35), far, FL);
    D.layer(mid, (g) => KIT.skyline(g, { seed: seed + 20, x0: -3000, x1: 7000, base, hMin: 50, hMax: 140, wMin: 40, wMax: 90, color: flash > 0.3 ? "#181d31" : "#0c101b", cull: [lv(D, mid, ML).x0, lv(D, mid, ML).x1],
      win: { size: 2.6, color: "#ffcf7a", color2: "#ffe7b0", dark: "#141a29", lit: lit ? (x, y, k) => lit(x, y, k, "mid") : (x, y, k) => (k < 0.12 ? 0.9 : 0) } }), mid, ML);
    D.layer(mid, (g) => D.fog(base, 30, "rgba(40,50,80,0.9)", 0.4), mid, ML);
  }
  // a wet street in the foreground with lamps every `gap` units
  function street(D, t, { gap = 140, on = 1, y = 106, lampOffset = 0 } = {}) {
    D.layer(1, (g) => {
      KIT.road(g, D, { y });
      const v = D.view();
      for (let x = Math.floor((v.x0 - 40 - lampOffset) / gap) * gap + lampOffset; x < v.x1 + 40; x += gap) KIT.lamp(g, D, x, y, { on });
    });
  }
  // the war room: panelled walls, a map wall, table; screensPower 0..1
  function warRoom(D, t, { lost = false, kesh = 0, power = 1, flash = 0, red = 0 } = {}) {
    D.sky([[0, "#0a0c12"], [1, "#12151d"]]);
    D.layer(1, (g) => {
      KIT.room(g, D, { x0: -600, x1: 600, wall: "#1f2430", wall2: "#141821", trim: "#2c3342", floorTop: "#2b2622", floorBot: "#121010" });
      KIT.window(g, D, -250, -20, 40, 80, { flash, t, sky: "#0b1222" });
      KIT.window(g, D, 210, -20, 40, 80, { flash, t, sky: "#0b1222" });
      KIT.screens(g, D, -170, -14, 2, 2, 36, 22, (c, w, h, i) => KIT.dataScreen(c, w, h, t, i, i % 3 ? "#4da3ff" : "#c6f432"), { power });
      KIT.screens(g, D, 98, -14, 2, 2, 36, 22, (c, w, h, i) => KIT.dataScreen(c, w, h, t, i + 5, i % 2 ? "#4da3ff" : "#ff4d2e"), { power });
      KIT.screens(g, D, -62, -22, 1, 1, 124, 70, (c, w, h) => KIT.map(c, w, h, t, { lost, kesh }), { glow: lost ? "#ff4d2e" : "#4da3ff", power });
      KIT.clock(g, 160, -46, 9, 0, 1);
      KIT.table(g, 0, 106, 150);
    });
    if (red > 0) D.grade("#ff2a2a", red * 0.25, "multiply");
  }
  const lightningAt = (times) => KIT.strikes(times);
  // memory vignette in the original KC look: a paper card on ink, a little stage inside
  function memoryCard(D, draw, { a = 1, title = "" } = {}) {
    D.screen((g, W, H) => {
      g.globalAlpha = a; const cw = W * 0.62, ch = H * 0.62, x = (W - cw) / 2, y = (H - ch) / 2 - H * 0.02;
      g.fillStyle = "#141414"; g.beginPath(); g.roundRect(x - 14, y - 14, cw + 28, ch + 28, 40); g.fill();
      g.fillStyle = "#f6f1e7"; g.beginPath(); g.roundRect(x, y, cw, ch, 30); g.fill();
      if (title) { g.fillStyle = "#141414"; g.font = `${H * 0.05}px "Bagel Fat One"`; g.textAlign = "center"; g.fillText(title, W / 2, y + ch + H * 0.11); g.textAlign = "left"; }
    });
    draw();
  }
  return { RIM, WARM_RIM, lv, stormCity, street, warRoom, lightningAt, memoryCard };
})();
