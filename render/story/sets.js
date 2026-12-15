// SETS: reusable locations for directed episodes. Each set is {back(D, t, o), front(D, t, o), rim, warm}.
// back draws everything behind the cast, front draws weather/foreground on top; ground is always y = 106.
// Options (o) every set understands: flash (0..1 lightning), rain (0..1.5), seed.
var SETS = (() => {
  const { clamp, rngOf } = CINE;
  const RIM = "rgba(150,180,255,0.95)", WARM = "rgba(255,200,140,0.9)", DAY = "rgba(255,255,255,0.6)";
  const lv = (D, p, ls = 1) => ({ x0: D.cam.x * p - D.W / 2 / (D.s * ls), x1: D.cam.x * p + D.W / 2 / (D.s * ls) });

  function nightCity(D, t, { flash = 0, seed = 3, base = 106, skyTop = "#05070e", skyBot = "#1b2337", boltX = null } = {}) {
    D.sky([[0, skyTop], [0.6, "#0e1424"], [1, skyBot]]);
    const FL = 0.55, ML = 0.78, far = 0.18, mid = 0.42;
    D.layer(far * 0.6, (g) => KIT.clouds(g, D, { y: -110, color: "#202a42", alpha: 0.85, seed, lit: flash * 0.6, scale: 1.4 }), far * 0.6, FL);
    if (boltX !== null && flash > 0.3) D.layer(far, (g) => KIT.bolt(g, boltX, -160, base - 30, seed, flash), far, FL);
    D.layer(far, (g) => KIT.skyline(g, { seed: seed + 10, x0: -3000, x1: 9000, base: base - 10, hMin: 70, hMax: 190, color: flash > 0.3 ? "#222944" : "#151b2c", cull: [lv(D, far, FL).x0, lv(D, far, FL).x1],
      win: { size: 2.2, color: "#ffcf7a", color2: "#bcd2ff", lit: (x, y, k) => (k < 0.16 ? 0.75 : 0) } }), far, FL);
    D.layer(far, () => D.fog(base - 20, 50, "rgba(60,75,110,0.9)", 0.35), far, FL);
    D.layer(mid, (g) => KIT.skyline(g, { seed: seed + 20, x0: -3000, x1: 9000, base, hMin: 50, hMax: 140, wMin: 40, wMax: 90, color: flash > 0.3 ? "#181d31" : "#0c101b", cull: [lv(D, mid, ML).x0, lv(D, mid, ML).x1],
      win: { size: 2.6, color: "#ffcf7a", color2: "#ffe7b0", dark: "#141a29", lit: (x, y, k) => (k < 0.12 ? 0.9 : 0) } }), mid, ML);
    D.layer(mid, () => D.fog(base, 30, "rgba(40,50,80,0.9)", 0.4), mid, ML);
  }
  function dayCity(D, t, { seed = 61 } = {}) {
    D.sky([[0, "#6fb8f0"], [0.7, "#bfe3ff"], [1, "#eaf6ff"]]);
    D.layer(0.2, (g) => KIT.skyline(g, { seed: seed + 1, x0: -3000, x1: 9000, base: 116, hMin: 60, hMax: 170, color: "#9fb4cc" }), 0.2, 0.6);
    D.layer(0.45, (g) => KIT.skyline(g, { seed: seed + 2, x0: -3000, x1: 9000, base: 112, hMin: 40, hMax: 120, wMin: 40, wMax: 90, color: "#7d93ad" }), 0.45, 0.8);
  }
  function lamps(D, gap = 140, on = 1) {
    D.layer(1, (g) => { const v = D.view(); for (let x = Math.floor((v.x0 - 40) / gap) * gap; x < v.x1 + 40; x += gap) KIT.lamp(g, D, x, 106, { on }); });
  }
  const interior = (pal) => (D, t, o) => {
    D.sky([[0, pal.sky0], [1, pal.sky1]]);
    D.layer(1, (g) => KIT.room(g, D, { x0: -1200, x1: 1200, wall: pal.wall, wall2: pal.wall2, trim: pal.trim, floorTop: pal.floorTop, floorBot: pal.floorBot, panel: pal.panel !== false }));
  };
  const rainFront = (D, t, o, dark = 0.6) => { if ((o.rain ?? 1) > 0) D.rain(o.rain ?? 1, -0.3); if (o.flash) D.flash(o.flash * 0.22); D.vignette(dark); };

  const S = {
    city_night: { rim: RIM, back(D, t, o) { nightCity(D, t, o); D.layer(1, (g) => KIT.road(g, D, {})); lamps(D); if ((o.rain ?? 1) > 0) D.layer(1, () => D.splashes(106, D.view().x0, D.view().x1, o.rain ?? 1)); }, front: rainFront },
    city_day: { rim: DAY, back(D, t, o) { dayCity(D, t, o); D.layer(1, (g) => KIT.road(g, D, { top: "#5d6470", bottom: "#3a3f48", curb: "#8a909c", wet: 0 })); }, front(D) { D.vignette(0.25); } },
    palace: { rim: RIM, back(D, t, o) {
        nightCity(D, t, o);
        D.layer(1, (g) => { KIT.palace(g, D, 0, 106, 0.62, { lit: 0.8, flash: o.flash || 0, t }); KIT.road(g, D, { y: 106 }); KIT.fence(g, -420, 420, 106, 34, { x0: -30, x1: 30, open: o.gateOpen ?? 0 }); });
        lamps(D, 180); }, front: rainFront },
    war_room: { rim: "rgba(140,180,255,0.8)", back(D, t, o) {
        D.sky([[0, "#0a0c12"], [1, "#12151d"]]);
        D.layer(1, (g) => {
          KIT.room(g, D, { x0: -900, x1: 900, wall: "#1f2430", wall2: "#141821", trim: "#2c3342", floorTop: "#2b2622", floorBot: "#121010" });
          KIT.window(g, D, -250, -20, 40, 80, { flash: o.flash || 0, t, sky: "#0b1222" });
          KIT.window(g, D, 210, -20, 40, 80, { flash: o.flash || 0, t, sky: "#0b1222" });
          KIT.screens(g, D, -170, -14, 2, 2, 36, 22, (c, w, h, i) => KIT.dataScreen(c, w, h, t, i, i % 3 ? "#4da3ff" : "#c6f432"), {});
          KIT.screens(g, D, 98, -14, 2, 2, 36, 22, (c, w, h, i) => KIT.dataScreen(c, w, h, t, i + 5, i % 2 ? "#4da3ff" : "#ff4d2e"), {});
          KIT.screens(g, D, -62, -22, 1, 1, 124, 70, (c, w, h) => KIT.dataScreen(c, w, h, t, 9, o.alarm ? "#ff4d2e" : "#4da3ff"), { glow: o.alarm ? "#ff4d2e" : "#4da3ff" });
          KIT.clock(g, 160, -46, 9, 0, 1);
          KIT.table(g, 0, 106, 150);
        });
        if (o.alarm) D.grade("#ff2a2a", 0.12 + 0.08 * Math.sin(t * 6), "multiply"); },
      front(D, t, o) { D.vignette(0.65); } },
    office: { rim: WARM, back(D, t, o) {
        interior({ sky0: "#3a2a2a", sky1: "#4a3428", wall: "#5a3e2e", wall2: "#3e2a20", trim: "#7a5a40", floorTop: "#6b4a30", floorBot: "#2a1a10" })(D, t, o);
        D.layer(1, (g) => {
          const wx = 110; g.fillStyle = "#2a1a10"; g.fillRect(wx - 6, -46, 92, 130);
          const night = !!o.night, gr = g.createLinearGradient(0, -40, 0, 80);
          gr.addColorStop(0, night ? "#0b1222" : "#ffb36b"); gr.addColorStop(1, night ? "#1b2337" : "#ffe2a8"); g.fillStyle = gr; g.fillRect(wx, -40, 80, 118);
          g.fillStyle = "#2a1a10"; g.fillRect(wx + 38, -40, 4, 118); g.fillRect(wx, 18, 80, 4);
          if (!night) D.beam(wx + 20, -30, Math.PI * 0.8, 0.22, 260, "#ffcf8a", 0.35);
          KIT.door(g, -260, 106, { open: o.doorOpen ?? 0, col: "#6b4c34", lit: "#c9a070" });
          g.fillStyle = "#b8343a"; g.fillRect(-160, -40, 6, 60); g.fillStyle = "#e9e1cc"; g.fillRect(-154, -40, 30, 20);
          KIT.table(g, 40, 106, 70, { top: "#4a2e1c", h: 30 });
        });
        D.grade("#ffb070", 0.1, "soft-light"); },
      front(D) { D.vignette(0.5); } },
    kitchen: { rim: "rgba(140,170,255,0.7)", back(D, t, o) {
        D.sky([[0, "#0b0d12"], [1, "#11141b"]]);
        D.layer(1, (g) => {
          KIT.room(g, D, { x0: -600, x1: 600, wall: "#232831", wall2: "#171a21", trim: "#3a414d", floorTop: "#2a2e35", floorBot: "#101216", panel: false });
          KIT.kitchen(g, D, -300, 150, 106); KIT.window(g, D, -60, -6, 40, 34, { t, sky: "#18233d" }); KIT.bins(g, 220, 106);
          KIT.door(g, 205, 106, { open: o.doorOpen ?? 0, col: "#55606e", lit: "#2a3550" });
          g.fillStyle = "#1f8a3a"; g.fillRect(196, 16, 18, 6); D.glowAt(205, 19, 30, "#2fd060", 0.5);
        }); },
      front(D) { D.vignette(0.7); } },
    studio: { rim: "rgba(255,240,210,0.9)", back(D, t, o) {
        D.sky([[0, "#08090c"], [1, "#111318"]]);
        D.layer(1, (g) => {
          KIT.room(g, D, { x0: -600, x1: 600, wall: "#16181f", wall2: "#0d0e12", trim: "#22252e", floorTop: "#1a1b20", floorBot: "#0a0a0c", panel: false });
          g.fillStyle = "#1c2030"; g.fillRect(-90, -40, 180, 110); g.fillStyle = "#0f1a2e"; g.fillRect(-84, -34, 168, 98);
          g.fillStyle = "rgba(77,141,255,0.25)"; g.font = '14px "Bagel Fat One"'; g.textAlign = "center"; g.fillText(o.sign || "ON AIR", 0, 14); g.textAlign = "left";
          KIT.onAir(g, D, -140, -30, o.live ? 1 : 0); KIT.studioCam(g, D, 120, 106, { tally: o.live ? 1 : 0, face: -1 });
          KIT.spotlight(g, D, -60, -70, 0, 50, 1); KIT.spotlight(g, D, 70, -70, 0, 50, 0.8, "#cfe0ff");
        }); },
      front(D) { D.vignette(0.75); } },
    sea: { floor: 92, rim: "rgba(200,215,255,0.8)", back(D, t, o) {
        D.sky(o.dawn ? [[0, "#2a2f5a"], [0.5, "#c46a5a"], [1, "#ffd9a0"]] : [[0, "#0b1430"], [0.6, "#24355c"], [1, "#4a5a80"]], o.dawn ? 0 : 0.5);
        D.layer(0.1, () => { D.glowAt(D.cam.x * 0.1 + 120, -40, 80, o.dawn ? "#ffc27a" : "#dfe7ff", 0.5); }, 0.1);
        D.layer(0.3, (g) => KIT.clouds(g, D, { y: -80, color: o.dawn ? "#d98a74" : "#2e3d63", alpha: 0.5, seed: 3, count: 7, scale: 1.6 }));
        D.layer(1, (g) => { KIT.water(g, D, 96, t, { top: "#1a2d4f", bottom: "#070d1b", amp: 2 }); if (o.boat !== false) KIT.boat(g, D, o.boatX ?? 0, 98, t); }); },
      front(D, t) { D.layer(1, (g) => KIT.water(g, D, 102, t + 1.3, { top: "rgba(20,40,70,0.7)", bottom: "#050a14", amp: 1.4 })); D.vignette(0.55); } },
    hillside: { rim: RIM, back(D, t, o) {
        nightCity(D, t, o);
        D.layer(1, (g) => { g.fillStyle = "#0b0e16"; g.beginPath(); g.moveTo(-1500, 600); g.lineTo(-1500, 106); g.lineTo(200, 106); g.lineTo(700, -60); g.lineTo(2500, -60); g.lineTo(2500, 600); g.closePath(); g.fill(); KIT.tower(g, D, 620, -64, 260, { t, lit: 1 }); }); },
      front: rainFront },
    alley: { rim: RIM, back(D, t, o) {
        nightCity(D, t, o);
        D.layer(1, (g) => { KIT.road(g, D, { markings: false }); KIT.wall(g, -900, 900, 106, 150, { col: "#2a2226" }); KIT.bins(g, -60, 106); KIT.bins(g, 140, 106); KIT.lamp(g, D, 60, 106, {}); }); },
      front: rainFront },
    room: { rim: WARM, back(D, t, o) { interior({ sky0: "#1a1620", sky1: "#221c26", wall: o.wall || "#3a3344", wall2: "#2a2432", trim: "#4a4256", floorTop: "#3a3030", floorBot: "#161212" })(D, t, o); D.layer(1, (g) => { KIT.window(g, D, -120, -20, 40, 60, { t, sky: o.night === false ? "#9fd0ff" : "#0b1222" }); KIT.door(g, 220, 106, { open: o.doorOpen ?? 0, col: "#55606e", lit: "#c9a070" }); }); },
      front(D) { D.vignette(0.55); } },
    cafe: { rim: WARM, back(D, t, o) {
        interior({ sky0: "#3a2a22", sky1: "#4a3628", wall: "#b98a5a", wall2: "#8a5f3e", trim: "#7a5236", floorTop: "#6b4a34", floorBot: "#2e1f16" })(D, t, o);
        D.layer(1, (g) => {
          KIT.window(g, D, -150, -34, 84, 84, { t, sky: o.night ? "#131b30" : "#bfe3f5", rain: o.rain ?? 0, frame: "#5a3a26" });
          KIT.door(g, -230, 106, { open: o.doorOpen ?? 0, col: "#a5482f", lit: "#ffe2a8" });
          for (const [i, y] of [[0, -18], [1, 10]]) { g.fillStyle = "#5a3a26"; g.fillRect(-10, y, 190, 3.5); for (let k = 0; k < 13; k++) { const h = 10 + ((k * 7 + i * 5) % 5) * 1.6; g.fillStyle = ["#d9a441", "#b8343a", "#5b8a4a", "#e9e1cc", "#3f7f93"][(k * 3 + i) % 5]; g.fillRect(-4 + k * 14, y - h, 8, h); g.fillStyle = "#3a2619"; g.fillRect(-4 + k * 14, y - h - 2, 8, 2); } }
          g.fillStyle = "#6b4028"; g.fillRect(20, 70, 190, 36); g.fillStyle = "#e9d8b8"; g.fillRect(16, 66, 198, 5);
          g.strokeStyle = "#4e2d1b"; g.lineWidth = 1; for (let x = 26; x < 208; x += 30) g.strokeRect(x, 76, 24, 24);
          for (const x of [-60, 40, 140]) { g.strokeStyle = "#2a1d14"; g.lineWidth = 1; g.beginPath(); g.moveTo(x, -200); g.lineTo(x, -52); g.stroke(); g.fillStyle = "#2a1d14"; g.beginPath(); g.moveTo(x - 9, -44); g.lineTo(x + 9, -44); g.lineTo(x + 3, -53); g.lineTo(x - 3, -53); g.fill(); D.glowAt(x, -40, 46, "#ffd9a0", 0.35); }
        }); },
      front(D) { D.vignette(0.4); } },
    hall: { rim: WARM, back(D, t, o) {
        interior({ sky0: "#241d2c", sky1: "#33293c", wall: "#57485f", wall2: "#362c40", trim: "#75627c", floorTop: "#7d6a58", floorBot: "#2e2620", panel: false })(D, t, o);
        D.layer(1, (g) => {
          for (let x = -420; x <= 420; x += 120) { g.fillStyle = "#8a7a8f"; g.fillRect(x - 8, -160, 16, 262); g.fillStyle = "#a292a6"; g.fillRect(x - 8, -160, 5, 262); g.fillStyle = "#6b5c70"; g.fillRect(x - 13, 98, 26, 8); }
          for (let x = -360; x <= 360; x += 120) KIT.window(g, D, x - 17, -50, 34, 92, { t, sky: o.night === false ? "#bfe3f5" : "#141c34", rain: o.rain ?? 0, frame: "#2a2232" });
          g.fillStyle = "#8f2f3a"; g.fillRect(-600, 106, 1200, 7);
          for (const x of [-120, 120]) D.glowAt(x, -50, 90, "#ffd9a0", 0.3);
        }); },
      front(D) { D.vignette(0.5); } },
    dawn: { rim: WARM, back(D, t, o) {
        D.sky([[0, "#2a2f5a"], [0.45, "#c46a5a"], [0.8, "#ffb46b"], [1, "#ffe0a0"]]);
        D.layer(0.08, () => { KIT.sun(D, 60, 120, 14, 1); KIT.rays(D, 60, 120, 12, 500, "#ffd9a0", 0.12, t); }, 0.08);
        D.layer(0.2, (g) => KIT.skyline(g, { seed: 50, x0: -3000, x1: 9000, base: 120, hMin: 60, hMax: 160, color: "#5a3a4a" }), 0.2, 0.6);
        D.layer(0.5, (g) => KIT.skyline(g, { seed: 51, x0: -3000, x1: 9000, base: 120, hMin: 40, hMax: 120, wMin: 40, wMax: 90, color: "#3a2433" }), 0.5, 0.8);
        D.layer(1, (g) => KIT.road(g, D, { top: "#4a3a40", bottom: "#2a1e24", curb: "#6a5a60", wet: 0.2 })); },
      front(D) { D.vignette(0.45); } },
  };
  S.names = () => Object.keys(S).filter((k) => typeof S[k] === "object");
  return S;
})();
