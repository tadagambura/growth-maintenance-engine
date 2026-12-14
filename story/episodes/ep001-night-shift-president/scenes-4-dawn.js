// s14 the fisherman, s15 dawn, s16 the tip, s17 end card
(() => {
  const { clamp, lerp, ease, noise1, rngOf } = CINE;
  const { scooterOn } = EPX;
  const smooth = (t, a, b) => ease.sine(clamp((t - a) / Math.max(1e-6, b - a), 0, 1));

  CINE.scene("s14", (K) => {
    const tFish = K.at("It's a fisherman"), tPlane = K.at("And he's looking at a plane"), tUnity = K.at("Unity One hit"), tAlive = K.at("Everyone on board"), tSand = K.at("eating a sandwich"), D0 = K.dur;
    // studio: Mira answers the phone
    const mira = CAST.make(K, "mira", { x: -20, face: 1 }); const kaos = CAST.make(K, "kaos", { x: 40, face: -1, expr: "sleepy" });
    const ph = K.w.prop(KIT.phoneHand, { z: 2, x: -9999 }); K.tl.at(1.2, () => ph.attach(mira, "r", 0, 0, 0)); mira.reach(K.tl, 1.0, 0.5, "r", [-12, 38], -6);
    K.tl.at(tFish, () => { kaos.expr = "huh"; }); kaos.to(K.tl, tFish, 0.4, { look: [-20, 36] }); K.talk(mira, tFish + 0.4, tPlane - 0.5, (t) => Math.max(0, noise1(t * 7, 2)));
    // the sea: Tomas on his trawler
    const bx = 3000, tomas = CAST.make(K, "fisher", { x: bx - 6, face: 1 });
    const tph = K.w.prop(KIT.phoneHand, { z: 2 }); tph.attach(tomas, "r", 0, 0, 0); tomas.reach(K.tl, 0, 0.1, "r", [bx + 2, 40], -4);
    K.every((t) => { const bob = Math.sin(t * 1.7) * 1.5; tomas.floor.snap(90 + bob); });
    tomas.to(K.tl, tPlane, 0.6, { look: [bx + 400, 50] });
    // the island
    const ix = 4200, marlow = CAST.make(K, "marlow", { x: ix + 40, face: -1 });
    const sand = K.w.prop(KIT.sandwich, { z: 2 }); sand.attach(marlow, "r", 0, 0, 0);
    K.tl.at(0, () => { marlow.pin = [ix + 30, ix + 36, 0]; }); marlow.crouch.snap(12); marlow.floor.snap(106);
    K.every(() => { marlow.crouch.t = 13; marlow.free.r = false; });
    marlow.reach(K.tl, 0, 0.1, "r", [ix + 34, 66], -2);
    for (let t = tAlive + 0.3; t < D0; t += 1.6) { marlow.reach(K.tl, t, 0.35, "r", [ix + 33, 50], -4); marlow.reach(K.tl, t + 0.7, 0.4, "r", [ix + 34, 66], -2); }
    K.talk(marlow, tAlive, D0, (t) => 0.4 + 0.4 * Math.sin(t * 14));
    marlow.to(K.tl, tSand, 0.4, { look: [ix + 140, 40] }); K.tl.at(tSand + 0.6, () => { marlow.expr = "huh"; });
    K.sfx("studio_hum", 0, { dur: tFish, gain: 0.3 }); K.sfx("phone_ring", 0, { dur: 1.2, gain: 0.6 }); K.sfx("sea", tFish, { dur: D0 - tFish, gain: 0.6 }); K.sfx("gulls", tUnity, { gain: 0.4 });
    K.sfx("sheep", K.at("forty sheep") + 0.4, { gain: 0.7 }); K.sfx("munch", tSand, { gain: 0.6 }); K.sfx("radio_static", tFish, { gain: 0.3 });
    const sea = (D, t) => {
      D.sky([[0, "#0b1430"], [0.6, "#24355c"], [1, "#4a5a80"]], 0.5);
      D.layer(0.1, () => { D.glowAt(D.cam.x * 0.1 + 120, -40, 80, "#dfe7ff", 0.5); D.g.fillStyle = "#f2f4ff"; D.g.beginPath(); D.g.arc(D.cam.x * 0.1 + 120, -40, 9, 0, Math.PI * 2); D.g.fill(); }, 0.1);
      D.layer(0.3, (g) => KIT.clouds(g, D, { y: -80, color: "#2e3d63", alpha: 0.6, seed: 3, count: 8, scale: 1.6 }));
      D.layer(0.5, (g) => { KIT.hill(g, D, { x0: ix * 0.5 - 300, x1: ix * 0.5 + 600, y: 104, peakX: ix * 0.5 + 120, peakH: 30, width: 200, color: "#141d2c" }); }, 0.5, 0.8);
      D.layer(1, (g) => {
        KIT.hill(g, D, { x0: ix - 500, x1: ix + 800, y: 106, peakX: ix + 120, peakH: 22, width: 380, color: "#1f3326" });
        g.fillStyle = "#2c4a33"; g.fillRect(ix - 200, 104, 520, 3);
        KIT.plane(g, ix + 140, 84, 0.8, 0, { lights: 1, t }); g.fillStyle = "#d8dce4"; for (let i = 0; i < 5; i++) g.fillRect(ix + 50 + i * 4, 90 + i * 3, 10, 1.4);
        const r = rngOf(5); for (let i = 0; i < 9; i++) KIT.sheep(g, ix - 120 + r() * 380, 106, t, i);
        KIT.water(g, D, 96, t, { top: "#1a2d4f", bottom: "#070d1b", amp: 2 });
        KIT.boat(g, D, bx, 98, t);
      });
      D.world({ rim: "rgba(200,215,255,0.8)", blur: 5 });
      D.layer(1, (g) => { KIT.water(g, D, 104, t + 1.3, { top: "rgba(20,40,70,0.7)", bottom: "#050a14", amp: 1.4 }); });
      D.vignette(0.55);
    };
    return [
      { start: 0, cam: () => ({ x: 10, y: 44, z: 1.9 }),
        draw: (D, t) => {
          D.sky([[0, "#08090c"], [1, "#111318"]]);
          D.layer(1, (g) => { KIT.room(g, D, { x0: -300, x1: 300, wall: "#16181f", wall2: "#0d0e12", trim: "#22252e", floorTop: "#1a1b20", floorBot: "#0a0a0c", panel: false }); KIT.onAir(g, D, -60, -10, 0); KIT.table(g, 10, 106, 70, { top: "#2a2d36", h: 30 }); if (t < 1.2) KIT.deskPhone(g, 30, 76, t, true); });
          D.world({ rim: "rgba(255,240,210,0.8)", blur: 5 }); D.vignette(0.7); D.stamp(["04:17"], 0.4, 2.6);
        } },
      { start: tFish, cam: (t) => ({ x: bx + 10, y: 40, z: 1.5, hand: 0.6 }), vcam: () => ({ x: bx + 6, y: 40, z: 1.6 }), draw: sea },
      { start: tPlane, cam: (t) => ({ x: lerp(bx + 60, ix + 100, smooth(t, tPlane, tUnity + 2)), y: lerp(40, 60, smooth(t, tPlane, tUnity + 2)), z: lerp(1.2, 0.6, smooth(t, tPlane, tUnity + 2)) }), draw: sea },
      { start: tAlive, cam: (t) => ({ x: ix + 50, y: 64, z: lerp(2.0, 2.4, smooth(t, tAlive, D0)) }), fadeOut: 0.4, draw: sea },
    ];
  });

  CINE.scene("s15", (K) => {
    const tMarlow = K.at("President Ines Marlow"), tChair = K.at("asleep in her chair"), tEnds = K.at("Article eighty-eight ends"), tAsks = K.at("She asks"), tThink = K.at("You think about it"),
      tHand = K.at("Then you hand her"), tSay = K.at("Large pepperoni"), tBill = K.at("That's eighteen fifty"), D0 = K.dur;
    const ox = 3000;
    const kaos = CAST.make(K, "kaos", { x: ox + 60, face: -1, expr: "sleepy" });
    kaos.pin = [ox + 52, ox + 58, 0]; kaos.crouch.snap(6); kaos.lean.snap(0.18); kaos.tilt.snap(0.35);
    const box = K.w.prop(KIT.pizzaBox, { z: 2, steam: 0 }); box.attach(kaos, "l", 0, -1, 0); kaos.free.l = false; kaos.hand.l.x.snap(ox + 54); kaos.hand.l.y.snap(82);
    K.every((t) => { if (t < tEnds + 0.6 && Math.floor(t * 0.7) !== Math.floor((t - 1 / 120) * 0.7)) K.w.text("z", ox + 70, 20, 1.3, "#141414", 9); });
    const marlow = CAST.make(K, "marlow", { x: ox - 260, face: 1, expr: "ohno" }), mira = CAST.make(K, "mira", { x: ox - 300, face: 1 });
    marlow.walk(K.tl, tMarlow + 0.4, 2.6, ox - 40); mira.walk(K.tl, tMarlow + 0.8, 2.6, ox - 90);
    marlow.reach(K.tl, tChair + 0.4, 0.4, "l", [ox - 47, 72], 2); marlow.reach(K.tl, tChair + 0.4, 0.4, "r", [ox - 33, 72], 2);
    // wake up and stand
    K.tl.at(tEnds + 0.7, () => { kaos.expr = "shock"; kaos.pin = null; kaos.tilt.t = 0; }); kaos.to(K.tl, tEnds + 0.7, 0.5, { crouch: 0, lean: 0, tilt: 0 });
    K.tl.at(tEnds + 1.2, () => kaos.walk(K.tl, tEnds + 1.2, 0.8, ox + 30));
    marlow.relax(K.tl, tAsks, "l"); marlow.relax(K.tl, tAsks, "r"); K.tl.at(tAsks, () => { marlow.expr = "neutral"; }); K.talk(marlow, tAsks, tThink - 0.2, (t) => Math.max(0, noise1(t * 8, 1)));
    K.tl.at(tThink, () => { kaos.expr = "huh"; }); kaos.to(K.tl, tThink, 0.5, { look: [ox + 20, -20] });
    K.tl.at(tHand - 0.1, () => { kaos.free.l = true; kaos.expr = "happy"; }); CAST.pass(K, kaos, marlow, box, tHand + 0.2, "l", "r");
    K.talk(kaos, tSay, D0);
    K.tl.at(tBill + 0.4, () => { marlow.expr = "shock"; }); K.tl.at(tBill + 1.4, () => { marlow.expr = "happy"; });
    mira.reach(K.tl, tBill + 0.5, 0.4, "r", [ox - 86, 34], -4);
    K.sfx("birds", 0, { dur: tMarlow + 1, gain: 0.5 }); K.sfx("plane_land", 0.2, { dur: tMarlow, gain: 0.6 }); K.sfx("door_open", tMarlow + 0.2, { gain: 0.6 }); K.sfx("footsteps_wet", tMarlow + 0.4, { dur: 2.6, gain: 0.5 });
    K.sfx("snore", tMarlow + 1.0, { dur: tEnds - tMarlow, gain: 0.4 }); K.sfx("gasp", tEnds + 0.7, { gain: 0.5 }); K.sfx("sting_soft", tEnds, { gain: 0.5 }); K.sfx("laugh_soft", tBill + 1.4, { gain: 0.4 });
    const office = (D, t) => {
      D.sky([[0, "#3a2a2a"], [1, "#4a3428"]]);
      D.layer(1, (g) => {
        KIT.room(g, D, { x0: ox - 500, x1: ox + 500, wall: "#5a3e2e", wall2: "#3e2a20", trim: "#7a5a40", floorTop: "#6b4a30", floorBot: "#2a1a10" });
        const wx = ox + 110; g.fillStyle = "#2a1a10"; g.fillRect(wx - 6, -46, 92, 130);
        const gr = g.createLinearGradient(0, -40, 0, 80); gr.addColorStop(0, "#ffb36b"); gr.addColorStop(1, "#ffe2a8"); g.fillStyle = gr; g.fillRect(wx, -40, 80, 118);
        g.fillStyle = "#c27a4a"; for (let i = 0; i < 9; i++) g.fillRect(wx + i * 9, 40 + (i % 3) * 8, 8, 40);
        g.fillStyle = "#2a1a10"; g.fillRect(wx + 38, -40, 4, 118); g.fillRect(wx, 18, 80, 4);
        D.beam(wx + 20, -30, Math.PI * 0.8, 0.22, 260, "#ffcf8a", 0.35);
        KIT.door(g, ox - 260, 106, { open: t > tMarlow ? 1 : 0, col: "#6b4c34", lit: "#c9a070" });
        g.fillStyle = "#7a1f2e"; g.beginPath(); g.roundRect(ox + 40, 34, 34, 72, 6); g.fill(); g.strokeStyle = "#141414"; g.lineWidth = 1.2; g.stroke();   // the big chair
        g.fillStyle = "#d9b24c"; g.beginPath(); g.arc(ox + 57, 30, 4, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = "#b8343a"; g.fillRect(ox - 160, -40, 6, 60); g.fillStyle = "#e9e1cc"; g.fillRect(ox - 154, -40, 30, 20);
      });
      D.world({ rim: "rgba(255,200,140,0.8)", blur: 6 });
      D.layer(1, (g) => { g.fillStyle = "#4a2e1c"; g.beginPath(); g.roundRect(ox + 36, 76, 42, 30, 3); g.fill(); g.strokeStyle = "#141414"; g.lineWidth = 1.2; g.stroke(); });
      D.grade("#ffb070", 0.12, "soft-light"); D.vignette(0.5);
    };
    return [
      { start: 0, fadeIn: 0.8, cam: (t) => ({ x: 0, y: 20, z: 0.6 }), vcam: () => ({ x: 0, y: 0, z: 0.75 }),
        draw: (D, t) => {
          const k = clamp(t / 4, 0, 1);
          D.sky([[0, "#2a2f5a"], [0.45, "#c46a5a"], [0.8, "#ffb46b"], [1, "#ffe0a0"]]);
          D.layer(0.08, () => { KIT.sun(D, 60, 140 - k * 50, 14, 1); KIT.rays(D, 60, 140 - k * 50, 12, 500, "#ffd9a0", 0.12, t); }, 0.08);
          D.layer(0.15, (g) => KIT.clouds(g, D, { y: -60, color: "#d98a74", alpha: 0.25, seed: 12, count: 5 }));
          D.layer(0.2, (g) => KIT.skyline(g, { seed: 50, x0: -800, x1: 800, base: 120, hMin: 60, hMax: 160, color: "#5a3a4a" }), 0.2, 0.6);
          D.layer(0.5, (g) => KIT.skyline(g, { seed: 51, x0: -800, x1: 800, base: 120, hMin: 40, hMax: 120, wMin: 40, wMax: 90, color: "#3a2433" }), 0.5, 0.8);
          D.layer(0.5, (g) => KIT.palace(g, D, 40, 118, 0.3, { lit: 0.2, t }), 0.5, 0.8);
          D.layer(0.4, (g) => { const p = clamp(t / (tMarlow + 1), 0, 1); KIT.plane(g, lerp(380, -120, p), lerp(-80, 90, p), 0.35, 0.18, { t }); const r = rngOf(2); g.strokeStyle = "#3a2433"; g.lineWidth = 1; for (let i = 0; i < 7; i++) { const bx = -200 + r() * 300 + t * 20, by = -40 + r() * 40 + Math.sin(t * 6 + i) * 2; g.beginPath(); g.moveTo(bx - 3, by - 1.5); g.lineTo(bx, by); g.lineTo(bx + 3, by - 1.5); g.stroke(); } }, 0.4, 0.7);
          D.vignette(0.45); D.stamp(["PORT ASTER", "06:01"], 0.8, 3.0);
        } },
      { start: tMarlow, cam: (t) => ({ x: lerp(ox - 140, ox - 20, smooth(t, tMarlow, tEnds)), y: 44, z: 1.05 }), vcam: (t) => ({ x: lerp(ox - 150, ox - 30, smooth(t, tMarlow, tEnds)), y: 44, z: 1.3 }), draw: office },
      { start: tChair, cam: (t) => ({ x: ox + 58, y: 44, z: 2.4 }), draw: office },
      { start: tEnds, cam: (t) => ({ x: ox - 10, y: 46, z: 1.45 }), vcam: () => ({ x: ox, y: 46, z: 1.6 }), draw: (D, t) => { office(D, t); D.stamp(["ARTICLE 88 ENDED", "TERM: 5 HRS 59 MIN"], tEnds + 0.6, 3.6); } },
      { start: tAsks, cam: (t) => ({ x: ox - 4, y: 42, z: 1.9 }), draw: office },
      { start: tSay, cam: (t) => ({ x: ox + 20, y: 38, z: 2.6 }), draw: office },
      { start: tBill + 0.3, fadeOut: 0.4, cam: (t) => ({ x: ox - 30, y: 42, z: lerp(1.9, 1.5, smooth(t, tBill, D0)) }), draw: office },
    ];
  });

  CINE.scene("s16", (K) => {
    const tOrder = K.at("Presidential Palace"), tTip = K.at("And under tip"), tTyped = K.at("someone has typed"), tYou = K.at("You were President"), tJob = K.at("And that, it turns out"), D0 = K.dur;
    const stopAt = K.at("buzzes") + 0.2;
    const sc = scooterOn(K, (t) => (t < stopAt ? t * 55 : stopAt * 55 + Math.max(0, t - tYou - 0.6) ** 2 * 18));
    const kaos = CAST.make(K, "kaos", { x: 0 }); CAST.ride(K, kaos, sc.state);
    K.tl.at(tTyped + 1.0, () => { kaos.expr = "huh"; }); K.tl.at(tYou, () => { kaos.expr = "happy"; });
    K.sfx("city_day", 0, { dur: D0, gain: 0.5 }); K.sfx("birds", 0, { dur: D0, gain: 0.35 }); K.sfx("scooter", 0, { dur: stopAt, gain: 0.4 }); K.sfx("phone_buzz", stopAt - 0.1, { gain: 0.8 });
    K.sfx("typing", tTyped + 0.4, { dur: 2.0, gain: 0.5 }); K.sfx("scooter_rev", tYou + 0.6, { dur: D0 - tYou - 0.6, gain: 0.45 });
    const day = (D, t) => {
      D.sky([[0, "#6fb8f0"], [0.7, "#bfe3ff"], [1, "#eaf6ff"]]);
      D.layer(0.12, (g) => KIT.clouds(g, D, { y: -90, color: "#ffffff", alpha: 0.35, seed: 21, count: 6, scale: 1.2, speed: 3 }), 0.12, 0.6);
      D.layer(0.2, (g) => KIT.skyline(g, { seed: 61, x0: -2000, x1: 3000, base: 116, hMin: 60, hMax: 170, color: "#9fb4cc" }), 0.2, 0.6);
      D.layer(0.45, (g) => { KIT.skyline(g, { seed: 62, x0: -2000, x1: 3000, base: 112, hMin: 40, hMax: 120, wMin: 40, wMax: 90, color: "#7d93ad" }); KIT.palace(g, D, 600, 112, 0.35, { lit: 0, t }); }, 0.45, 0.8);
      D.layer(1, (g) => { KIT.road(g, D, { top: "#5d6470", bottom: "#3a3f48", curb: "#8a909c", wet: 0 }); const v = D.view(); for (let x = Math.floor(v.x0 / 160) * 160; x < v.x1 + 40; x += 160) { g.strokeStyle = "#3a3f48"; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, 106); g.lineTo(x, 36); g.quadraticCurveTo(x, 30, x + 8, 30); g.stroke(); } });
      D.world({});
      D.vignette(0.25);
    };
    return [
      { start: 0, fadeIn: 0.6, cam: (t) => ({ x: sc.prop.x + 20, y: 58, z: 1.3 }), vcam: (t) => ({ x: sc.prop.x + 6, y: 58, z: 1.4 }), draw: (D, t) => { day(D, t); D.stamp(["ONE WEEK LATER"], 0.8, 3.0); } },
      { start: tOrder - 0.4, cam: (t) => ({ x: sc.prop.x + 10, y: 56, z: 1.5 }),
        draw: (D, t, st) => {
          day(D, t);
          D.screen((g, W, H) => {
            const k = ease.outBack(clamp(st / 0.45, 0, 1)), h = (D.vertical ? H * 0.52 : H * 0.84) * k; if (h < 10) return;
            const lines = [{ kind: "head", text: "NEW ORDER" }, { text: "Presidential Palace", size: 0.04 }, { text: "Staff entrance", color: "#ff4d2e", size: 0.034 }, { text: "1x Large pepperoni", size: 0.036 }, { text: "+ extra pickles", color: "#2f9e44", size: 0.034, gap: 0.09 }];
            if (t > tTip) lines.push({ text: "TIP", mono: true, bold: true, size: 0.03, color: "#777" });
            if (t > tTyped + 0.4) { const msg = "Article 89. Ask Mira."; lines.push({ text: msg.slice(0, Math.floor(clamp((t - tTyped - 0.4) * 12, 0, msg.length))), size: 0.036, color: "#141414" }); }
            KIT.phoneUI(g, W / 2, D.vertical ? H * 0.44 : H / 2, h, lines);
          });
        } },
      { start: tYou, fadeOut: 1.0, cam: (t) => ({ x: lerp(sc.prop.x + 10, sc.prop.x + 80, smooth(t, tYou, D0)), y: lerp(56, 10, smooth(t, tYou + 1, D0)), z: lerp(1.5, 0.55, ease.io(clamp((t - tYou) / (D0 - tYou), 0, 1))) }), draw: day },
    ];
  });

  CINE.scene("s17", (K) => {
    const kaos = CAST.make(K, "kaos", { x: 0, face: 1, expr: "happy" });
    for (let t = 0.6; t < K.dur - 0.6; t += 1.0) { kaos.reach(K.tl, t, 0.25, "r", [16, 20], -4); kaos.reach(K.tl, t + 0.5, 0.25, "r", [10, 22], -4); }
    K.sfx("logo_sting", 0.3, { gain: 0.7 });
    return [{ start: 0, fadeIn: 0.4, fadeOut: 0.8, cam: () => ({ x: 0, y: 70, z: 1 }), grain: 0.1,
      draw: (D, t) => {
        D.sky([[0, "#141414"], [1, "#141414"]]);
        const W = D.W, H = D.H, cw = D.vertical ? W * 0.8 : W * 0.34, ch = cw * 0.62, cx = (W - cw) / 2, cy = D.vertical ? H * 0.22 : H * 0.12;
        D.screen((g) => { g.fillStyle = "#c0ecd8"; g.beginPath(); g.roundRect(cx, cy, cw, ch, 30); g.fill(); });
        D.g.save(); D.g.beginPath(); D.g.roundRect(cx, cy, cw, ch, 30); D.g.clip();
        const s = ch / 104; D.g.setTransform(s, 0, 0, s, cx + cw / 2, cy - 6 * s); K.w.draw(D.g);
        D.g.strokeStyle = "#141414"; D.g.globalAlpha = 0.5; D.g.lineWidth = 2; D.g.setLineDash([1, 6]); D.g.lineCap = "round"; D.g.beginPath(); D.g.moveTo(-80, 106.5); D.g.lineTo(80, 106.5); D.g.stroke(); D.g.setLineDash([]);
        D.g.restore();
        D.screen((g) => {
          g.textAlign = "center"; const a = clamp((t - 0.3) / 0.5, 0, 1); g.globalAlpha = a;
          g.fillStyle = "#f6f1e7"; g.font = `${D.vertical ? 74 : 70}px "Bagel Fat One"`; g.fillText("A Kaotic Chainz Production", W / 2, cy + ch + (D.vertical ? 140 : 120));
          g.fillStyle = "#c6f432"; g.font = `${D.vertical ? 48 : 44}px "Bagel Fat One"`; g.fillText("New stories every week", W / 2, cy + ch + (D.vertical ? 230 : 200));
          g.fillStyle = "#ff4d2e"; g.font = `${D.vertical ? 40 : 34}px "Bagel Fat One"`; g.fillText("Subscribe so you don't miss the next one", W / 2, cy + ch + (D.vertical ? 300 : 260));
          g.fillStyle = "#8a8a8a"; g.font = `${D.vertical ? 30 : 24}px "DejaVu Sans Mono", monospace`; g.fillText("kaoticchainz.com", W / 2, cy + ch + (D.vertical ? 370 : 320));
          g.textAlign = "left";
        });
      } }];
  });
})();
