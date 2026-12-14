// s04 Unity One, s05 Article 88, s06 Order Seven, s07 the refusal, s08 locked in: the war room
(() => {
  const { track, clamp, lerp, ease, noise1, rngOf } = CINE;

  // an extra who argues: arm gestures, leaning in, mouth going
  function argue(K, m, t0, t1, seed) {
    const r = rngOf(seed);
    for (let t = t0 + r() * 0.6; t < t1 - 0.6; t += 0.9 + r() * 1.1) {
      const k = r() < 0.5 ? "r" : "l", hx = m.rx.t + m.face * (10 + r() * 10), hy = 40 + r() * 25;
      m.reach(K.tl, t, 0.28, k, [hx, hy], -6, ease.out); m.relax(K.tl, t + 0.55 + r() * 0.3, k);
      m.to(K.tl, t, 0.3, { lean: m.face * (0.05 + r() * 0.12) }); m.to(K.tl, t + 0.6, 0.5, { lean: 0 });
    }
    K.talk(m, t0, t1, (t) => Math.max(0, noise1(t * 9, seed) * 1.3));
  }
  // the room's people, the same in every war-room scene
  function warCast(K, { kaosX = 250, mira = true, gen = false, officers = true } = {}) {
    const c = {};
    if (officers) c.off = [["officer", -180, 1], ["official", -128, 1], ["officer", 205, -1], ["official", 250, -1]].map(([w, x, f]) => CAST.make(K, w, { x, face: f }));
    c.kaos = CAST.make(K, "kaos", { x: kaosX, face: -1 });
    c.box = K.w.prop(KIT.pizzaBox, { x: kaosX, y: 60, z: 2, steam: 1 }); c.box.attach(c.kaos, "r", 0, -1, 0);
    c.kaos.free.r = false; c.kaos.hand.r.x.snap(kaosX - 6); c.kaos.hand.r.y.snap(78);
    K.every(() => { if (!c.kaos.free.r && c.box.held && c.box.held.man === c.kaos && !c.kaos._busy) { c.kaos.hand.r.x.t = c.kaos.rx.v + 7 * c.kaos.face; c.kaos.hand.r.y.t = 76; } });
    if (mira) c.mira = CAST.make(K, "mira", { x: -235, face: 1 });
    if (gen) c.gen = CAST.make(K, "draycott", { x: -40, face: 1 });
    return c;
  }
  const lookAll = (K, men, t, p) => men.forEach((m) => m.to(K.tl, t, 0.35 + Math.random() * 0.2, { look: p }, ease.out));
  const faceTo = (K, m, t, f) => K.tl.at(t, () => { m.face = f; });

  CINE.scene("s04", (K) => {
    const tWide = K.at("Screens cover"), tBig = K.at("On the biggest"), tStop = K.at("stops blinking"), tPlane = K.at("That plane is"),
      tGone = K.at("vanished from radar"), tReach = K.at("Nobody can reach"), tNotice = K.at("And nobody in this room"), D0 = K.dur;
    const c = warCast(K, { kaosX: 300, mira: false });
    c.kaos.walk(K.tl, 0.3, 1.6, 250); c.kaos.face_(K.tl, 0.4, "huh"); c.kaos.to(K.tl, 1.8, 0.5, { look: [0, 40] });
    c.off.forEach((m, i) => argue(K, m, 0, tStop + 0.2, 10 + i));
    lookAll(K, c.off, tBig, [0, 20]);
    K.tl.at(tStop, () => c.off.forEach((m) => (m.expr = "shock")));
    c.off.forEach((m, i) => argue(K, m, tReach, D0, 30 + i));
    const phone = K.w.prop(KIT.phoneHand, { z: 2, x: -9999 }); K.tl.at(tReach, () => phone.attach(c.off[1], "r", 0, 0, 0)); c.off[1].reach(K.tl, tReach, 0.4, "r", [-96, 44], -4);
    K.tl.at(tNotice, () => (c.kaos.expr = "neutral"));
    c.kaos.to(K.tl, tNotice + 1.0, 0.3, { look: [200, 50] }); c.kaos.to(K.tl, tNotice + 1.8, 0.3, { look: [320, 50] }); c.kaos.to(K.tl, tNotice + 2.6, 0.3, { look: [-40, 40] });
    K.sfx("phones", 0, { dur: tStop, gain: 0.3 }); K.sfx("crowd_argue", 0, { dur: tStop + 0.3, gain: 0.45 }); K.sfx("radar_blip", tBig, { dur: tStop - tBig, gain: 0.5 });
    K.sfx("flatline", tStop, { dur: 2.2, gain: 0.4 }); K.sfx("plane_storm", tPlane, { dur: tReach - tPlane, gain: 0.6 }); K.sfx("thunder", tGone + 0.2, { gain: 1 });
    K.sfx("crowd_argue", tReach, { dur: tNotice - tReach + 0.5, gain: 0.4 }); K.sfx("rain_inside", 0, { dur: D0, gain: 0.4 });
    const flashPlane = EP.lightningAt([tPlane + 1.3, tGone]);
    const room = (D, t, o = {}) => { EP.warRoom(D, t, { lost: t > tStop, ...o }); D.world({ rim: "rgba(110,170,255,0.8)", blur: 5 }); D.vignette(0.6); };
    return [
      { start: 0, fadeIn: 0.4, cam: (t) => ({ x: 236, y: 56, z: 1.7 }), draw: (D, t) => { room(D, t); } },
      { start: tWide, cam: (t, st) => ({ x: lerp(-120, 120, ease.sine(clamp(st / (tBig - tWide), 0, 1))), y: 40, z: 0.85 }), vcam: (t, st) => ({ x: lerp(-90, 90, clamp(st / (tBig - tWide), 0, 1)), y: 40, z: 1.0 }),
        draw: (D, t) => { room(D, t); D.stamp(["NATIONAL OPERATIONS ROOM", "23:56"], tWide + 0.6, 3.2); } },
      { start: tBig, cam: (t, st) => ({ x: 0, y: 13, z: lerp(2.5, 2.8, clamp(st / (tPlane - tBig), 0, 1)), hand: 0.1 }), vcam: () => ({ x: 0, y: 13, z: 3.4 }), draw: (D, t) => { room(D, t); } },
      { start: tPlane, cam: (t, st) => ({ x: 15000 + st * 60, y: 40, z: 1.0, hand: 0.5, shake: 0.2 }),
        draw: (D, t, st) => {
          const f = flashPlane(t);
          D.sky([[0, "#05070d"], [1, "#151c30"]]);
          D.layer(0.3, (g) => KIT.clouds(g, D, { y: -40, color: "#1c2438", seed: 4, lit: f, count: 22, scale: 2, speed: 20 }));
          D.layer(0.3, (g) => KIT.bolt(g, 15000 * 0.3 + 160, -120, 160, 7, f));
          const vis = clamp(1 - (t - tGone) / 1.2, 0, 1);
          D.layer(1, (g) => { g.globalAlpha = vis; KIT.plane(g, 15000 + st * 60 + 10, 40 + Math.sin(st * 2) * 3, 0.9, Math.sin(st * 1.6) * 0.05 - 0.03, { lights: 1, t }); g.globalAlpha = 1; });
          D.layer(1.4, (g) => KIT.clouds(g, D, { y: 10, color: "#2a3350", seed: 9, lit: f, count: 18, scale: 2.2, speed: 60, alpha: 0.95 }));
          D.rain(1.2, -0.6, undefined, 1.4); D.flash(f * 0.3); D.vignette(0.7);
          D.stamp(["UNITY ONE", "LAST CONTACT 23:40"], tPlane + 0.5, 3.4);
        } },
      { start: tReach, cam: (t) => ({ x: -110, y: 48, z: 1.6 }), vcam: () => ({ x: -100, y: 50, z: 1.8 }), draw: (D, t) => { room(D, t); } },
      { start: tNotice, fadeOut: 0.3, cam: (t, st) => ({ x: lerp(40, 236, ease.io(clamp(st / 2.2, 0, 1))), y: lerp(40, 54, clamp(st / 2.2, 0, 1)), z: lerp(0.9, 2.2, ease.io(clamp(st / 2.4, 0, 1))) }),
        vcam: (t, st) => ({ x: lerp(60, 240, clamp(st / 2.2, 0, 1)), y: 54, z: lerp(1, 2.2, clamp(st / 2.4, 0, 1)) }), draw: (D, t) => { room(D, t); } },
    ];
  });

  CINE.scene("s05", (K) => {
    const tName = K.at("Mira Sol"), tArt = K.at("Article eighty-eight"), tArtEnd = K.end("after midnight"), tWrit = K.at("It was written"), tClock = K.at("Every head turns to the clock"),
      t1201 = K.at("Twelve oh one"), tLog = K.at("Then every head"), tYou = K.at("And then, to you"), tCong = K.at("Congratulations"), tCold = K.at("Your pizza"), D0 = K.dur;
    const c = warCast(K, { kaosX: 250 });
    const book = K.w.prop(KIT.book, { z: 2 }); book.attach(c.mira, "r", 0, -2, 0);
    c.mira.reach(K.tl, 0.1, 0.4, "r", [-222, 72], -3);
    c.mira.to(K.tl, 0.2, 0.4, { look: [250, 40] });
    c.mira.walk(K.tl, tArt - 1.6, 1.4, -110);
    c.mira.reach(K.tl, tArt, 0.5, "r", [-100, 40], -8, ease.out);
    K.talk(c.mira, tArt, tArtEnd);
    lookAll(K, c.off, tArt + 0.2, [-110, 40]);
    // heads to the clock (top right), then the door, then Kaos
    lookAll(K, [...c.off, c.mira], tClock, [160, -46]);
    lookAll(K, [...c.off, c.mira], tLog, [230, 70]);
    lookAll(K, [...c.off, c.mira], tYou, [250, 40]);
    c.off.forEach((m, i) => K.tl.at(tYou + 0.1 * i, () => { m.face = m.rx.v < 250 ? 1 : -1; }));
    K.tl.at(tYou + 0.2, () => (c.kaos.expr = "shock"));
    c.kaos.to(K.tl, tYou + 0.15, 0.3, { lean: 0.08, crouch: 1.5 });
    K.tl.at(tCold, () => { c.kaos.expr = "ohno"; }); c.kaos.to(K.tl, tCold + 0.2, 0.5, { look: [244, 80], tilt: 0.2 });
    K.tl.at(tCold + 0.5, () => { c.box.steam = 0.5; }); K.tl.at(tCold + 1.4, () => { c.box.steam = 0.15; }); K.tl.at(tCold + 2.2, () => { c.box.steam = 0; });
    K.sfx("rain_inside", 0, { dur: D0, gain: 0.35 }); K.sfx("page_turn", tArt - 0.4, { gain: 0.6 }); K.sfx("tick", tClock + 0.6, { dur: t1201 - tClock + 0.8, gain: 0.7 });
    K.sfx("clock_chime", t1201, { gain: 0.6 }); K.sfx("whoosh", tYou - 0.1, { gain: 0.6 }); K.sfx("sting", tCong, { gain: 0.6 }); K.sfx("sad_trombone_soft", tCold + 0.5, { gain: 0.3 });
    const room = (D, t) => { EP.warRoom(D, t, { lost: true }); D.world({ rim: "rgba(110,170,255,0.8)", blur: 5 }); D.vignette(0.6); };
    const parchment = (D, t, title, body, extra) => D.screen((g, W, H) => {
      g.fillStyle = "#1a140d"; g.fillRect(0, 0, W, H);
      const pw = D.vertical ? W * 0.86 : W * 0.56, ph = D.vertical ? H * 0.5 : H * 0.8, x = (W - pw) / 2, y = (H - ph) / 2;
      const gr = g.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, pw); gr.addColorStop(0, "#efe2bf"); gr.addColorStop(1, "#c9b081");
      g.fillStyle = gr; g.fillRect(x, y, pw, ph); g.strokeStyle = "#7a5a32"; g.lineWidth = 4; g.strokeRect(x + 16, y + 16, pw - 32, ph - 32);
      g.fillStyle = "#3a2612"; g.textAlign = "center"; g.font = `bold ${ph * 0.07}px "DejaVu Serif", serif`; g.fillText(title, W / 2, y + ph * 0.16);
      g.font = `${ph * 0.042}px "DejaVu Serif", serif`;
      body.forEach((ln, i) => { const k = clamp((t - (tArt + i * 1.3)) / 0.6, 0, 1); g.globalAlpha = k; g.fillText(ln, W / 2, y + ph * (0.3 + i * 0.075)); });
      g.globalAlpha = 1; g.textAlign = "left"; if (extra) extra(g, x, y, pw, ph);
    });
    const ART = ["If no officer of state", "can be reached, the powers", "of the office shall pass to", "the first citizen to cross", "the palace threshold", "after midnight."];
    return [
      { start: 0, cam: (t) => ({ x: -200, y: 50, z: 1.8 }), vcam: () => ({ x: -215, y: 50, z: 2 }), draw: (D, t) => { room(D, t); D.stamp(["MIRA SOL", "junior legal aide"], tName, 3.2); } },
      { start: tArt, cam: (t, st) => ({ x: lerp(-40, 0, clamp(st / 6, 0, 1)), y: 44, z: 1.05 }), vcam: () => ({ x: -60, y: 46, z: 1.4 }), draw: (D, t) => room(D, t) },
      { start: tArt + 3.2, cam: () => ({ x: 0, y: 0, z: 1 }), draw: (D, t) => { parchment(D, t, "ARTICLE 88", ART); D.vignette(0.7); } },
      { start: tWrit, cam: () => ({ x: 0, y: 0, z: 1 }),
        draw: (D, t, st) => parchment(D, t, "1891", [], (g, x, y, pw, ph) => {   // a storybook sketch of the palace fire
          g.save(); g.translate(x + pw / 2, y + ph * 0.86); const sc = pw / 700; g.scale(sc, sc);
          g.fillStyle = "#5a3d1e"; g.fillRect(-250, -150, 500, 150); g.beginPath(); g.moveTo(-110, -150); g.lineTo(0, -230); g.lineTo(110, -150); g.fill();
          for (let i = 0; i < 9; i++) { const fx = -220 + i * 55, h = 80 + 40 * Math.sin(st * 6 + i * 1.7); g.fillStyle = i % 2 ? "#c8562a" : "#e08a35"; g.beginPath(); g.moveTo(fx - 22, -150); g.quadraticCurveTo(fx, -150 - h * 1.4, fx + 22, -150); g.fill(); }
          g.fillStyle = "#3a2612"; g.font = "bold 34px 'DejaVu Serif'"; g.textAlign = "center"; g.fillText("written after the palace fire", 0, -300); g.textAlign = "left";
          g.restore();
        }) },
      { start: tClock, cam: (t, st) => ({ x: 20, y: 30, z: 0.9 }), draw: (D, t) => room(D, t) },
      { start: tClock + 1.0, cam: (t, st) => ({ x: 160, y: -46, z: lerp(6.5, 7.2, clamp(st / 3, 0, 1)), hand: 0.05 }),
        draw: (D, t, st) => { EP.warRoom(D, t, { lost: true }); D.layer(1, (g) => KIT.clock(g, 160, -46, 9, 0, st > (t1201 - tClock - 1.0) ? 1 : 0)); D.vignette(0.75); } },
      { start: tLog, cam: () => ({ x: 0, y: 0, z: 1 }),
        draw: (D, t, st) => D.screen((g, W, H) => {
          g.fillStyle = "#14110d"; g.fillRect(0, 0, W, H);
          const pw = D.vertical ? W * 0.9 : W * 0.62, ph = D.vertical ? H * 0.42 : H * 0.74, x = (W - pw) / 2, y = (H - ph) / 2;
          g.fillStyle = "#eee6d3"; g.fillRect(x, y, pw, ph); g.strokeStyle = "#a33"; g.lineWidth = 3; g.beginPath(); g.moveTo(x + pw * 0.22, y); g.lineTo(x + pw * 0.22, y + ph); g.stroke();
          g.strokeStyle = "#9db4d6"; g.lineWidth = 1.5; for (let i = 1; i < 9; i++) { g.beginPath(); g.moveTo(x, y + ph * i / 9); g.lineTo(x + pw, y + ph * i / 9); g.stroke(); }
          g.font = `${ph * 0.06}px "DejaVu Sans Mono", monospace`; g.fillStyle = "#2a2a3a";
          const rows = [["23:41", "Gen. A. Draycott - IN"], ["23:46", "Kitchen staff - OUT"], ["23:52", "Duty guard - to ops room"], ["00:00:04", "Pizza (1x large)"]];
          rows.forEach(([a, b], i) => { const yy = y + ph * (i + 1.7) / 9 + ph * 0.06; g.fillStyle = i === 3 ? "#b8343a" : "#2a2a3a"; g.fillText(a, x + pw * 0.03, yy); g.fillText(b, x + pw * 0.25, yy); });
          const k = clamp((st - 1.0) / 0.4, 0, 1); if (k > 0) { g.strokeStyle = "#ff4d2e"; g.lineWidth = 6; g.beginPath(); g.ellipse(x + pw * 0.5, y + ph * (4.7) / 9 + ph * 0.04, pw * 0.42, ph * 0.07, -0.02, 0, Math.PI * 2 * k); g.stroke(); }
        }) },
      { start: tYou, cam: (t, st) => ({ x: 250, y: 40, z: lerp(3.4, 3.0, clamp(st / 1.5, 0, 1)), shake: st < 0.25 ? 1.2 : 0 }), draw: (D, t) => room(D, t) },
      { start: tCong, cam: (t, st) => ({ x: lerp(240, 140, ease.io(clamp(st / 4, 0, 1))), y: lerp(42, 34, clamp(st / 4, 0, 1)), z: lerp(2.4, 0.95, ease.io(clamp(st / 4, 0, 1))) }),
        vcam: (t, st) => ({ x: lerp(240, 150, clamp(st / 4, 0, 1)), y: 40, z: lerp(2.4, 1.1, clamp(st / 4, 0, 1)) }),
        draw: (D, t, st) => { room(D, t); D.layer(1, () => D.beam(250, -60, Math.PI / 2, 0.22, 180, "#fff2c8", 0.4 * clamp(st / 0.6, 0, 1))); D.stamp(["ACTING PRESIDENT", "REPUBLIC OF MEROVIA"], tCong + 0.8, 3.0); } },
      { start: tCold, fadeOut: 0.4, cam: (t, st) => ({ x: 248, y: 54, z: lerp(2.5, 2.8, clamp(st / 3, 0, 1)) }), draw: (D, t) => room(D, t) },
    ];
  });

  CINE.scene("s06", (K) => {
    const tMan = K.at("Then a man"), tGen = K.at("General Draycott"), tFolder = K.at("He doesn't shake"), tPuts = K.at("puts a folder"), tOrder = K.at("Order Seven"),
      tKesh = K.at("Kesh border"), tResp = K.at("This order"), tPen = K.at("He holds out a pen"), tYou = K.at("Tonight, that's you"), D0 = K.dur;
    const c = warCast(K, { kaosX: 140 });
    c.kaos.face = -1;
    c.mira.rx.snap(-60); c.mira.face = 1;
    c.off.forEach((m) => { m.face = m.rx.v < 140 ? 1 : -1; m.look.x.snap(140); m.look.y.snap(40); });
    c.mira.look.x.snap(140); c.kaos.expr = "ohno"; c.kaos.look.x.snap(0);
    const gen = CAST.make(K, "draycott", { x: -330, face: 1 });
    gen.walk(K.tl, tMan, 3.2, 90);
    // the room parts for him
    K.tl.at(tMan + 0.8, () => {}); c.off[0].walk(K.tl, tMan + 0.6, 0.9, -190); c.off[1].walk(K.tl, tMan + 1.0, 0.9, -40); c.off[1].to(K.tl, tMan + 1.9, 0.3, {});
    lookAll(K, [...c.off, c.mira, c.kaos], tMan + 0.3, [-200, 40]);
    lookAll(K, [...c.off, c.mira], tMan + 2.4, [90, 40]); c.kaos.to(K.tl, tMan + 2.6, 0.5, { look: [90, 36] });
    K.tl.at(tMan + 3.3, () => { gen.face = 1; }); gen.to(K.tl, tMan + 3.3, 0.5, { look: [140, 40] });
    const folder = K.w.prop(KIT.folder, { z: 2, x: 90, y: 70 }); folder.attach(gen, "l", 0, 0, 0);
    gen.reach(K.tl, tPuts - 0.2, 0.6, "l", [120, 66], -4);
    K.tl.at(tPuts + 0.4, () => { folder.attach(c.kaos, "l", 0, 0, 0); gen.relax(K.tl, tPuts + 0.4, "l"); });
    c.kaos.reach(K.tl, tPuts - 0.1, 0.5, "l", [126, 66], -3); c.kaos.face_(K.tl, tPuts + 0.4, "huh");
    K.talk(gen, tOrder, K.end("authorises a response"));
    const pen = K.w.prop(KIT.pen, { z: 2 }); pen.attach(gen, "r", 0, 0, 0);
    gen.reach(K.tl, tPen, 0.7, "r", [126, 54], -6, ease.out);
    K.talk(gen, K.at("It needs"), D0);
    c.kaos.to(K.tl, tYou, 0.4, { look: [126, 54] });
    K.sfx("rain_inside", 0, { dur: D0, gain: 0.35 }); K.sfx("tick", 0, { dur: tMan, gain: 0.6 }); K.sfx("footsteps_boots", tMan, { dur: 3.2, gain: 0.7 });
    K.sfx("paper", tPuts + 0.3, { gain: 0.6 }); K.sfx("low_hit", tGen, { gain: 0.7 }); K.sfx("low_hit", tKesh, { gain: 0.5 }); K.sfx("pen_click", tPen + 0.6, { gain: 0.7 });
    const room = (D, t, red = 0, kesh = 0) => { EP.warRoom(D, t, { lost: true, kesh, red }); D.world({ rim: red ? "rgba(255,90,70,0.75)" : "rgba(110,170,255,0.8)", blur: 5 }); D.vignette(0.65); };
    return [
      { start: 0, cam: (t, st) => ({ x: 0, y: 36, z: lerp(0.86, 0.92, clamp(st / tMan, 0, 1)) }), draw: (D, t) => room(D, t) },
      { start: tMan, cam: (t, st) => ({ x: gen.rx.v + 30, y: 30, z: 1.25 }), vcam: (t) => ({ x: gen.rx.v + 10, y: 34, z: 1.4 }), draw: (D, t) => room(D, t, 0.4) },
      { start: tGen, cam: (t, st) => ({ x: 92, y: lerp(36, 34, clamp(st / 4, 0, 1)), z: lerp(2.4, 2.7, clamp(st / 4, 0, 1)) }), draw: (D, t) => { room(D, t, 0.8); D.stamp(["GEN. A. DRAYCOTT", "chief of defence"], tGen + 0.3, 3.2); } },
      { start: tFolder, cam: () => ({ x: 116, y: 46, z: 1.9 }), vcam: () => ({ x: 116, y: 48, z: 2.0 }), draw: (D, t) => room(D, t, 0.4) },
      { start: tOrder, cam: (t, st) => ({ x: 96, y: 36, z: 2.5 }), draw: (D, t) => room(D, t, 0.8) },
      { start: tKesh - 0.2, cam: (t, st) => ({ x: 8, y: 13, z: lerp(1.85, 2.05, clamp(st / 3, 0, 1)) }), vcam: () => ({ x: 30, y: 13, z: 2.2 }), draw: (D, t) => room(D, t, 0.3, clamp((t - tKesh + 0.2) / 0.6, 0, 1)) },
      { start: tResp, cam: (t, st) => ({ x: 94, y: 34, z: lerp(2.6, 3.1, clamp(st / 4, 0, 1)) }), draw: (D, t) => room(D, t, 1, 1) },
      { start: tPen, cam: (t, st) => ({ x: 116, y: 46, z: 2.0 }), vcam: () => ({ x: 116, y: 46, z: 2.1 }), draw: (D, t) => room(D, t, 0.6, 1) },
      { start: tYou, fadeOut: 0.3, cam: (t, st) => ({ x: lerp(130, 138, clamp(st / 2, 0, 1)), y: 38, z: lerp(2.8, 3.4, ease.io(clamp(st / 2.5, 0, 1))) }), draw: (D, t) => room(D, t, 0.6, 1) },
    ];
  });

  CINE.scene("s07", (K) => {
    const tTip = K.at("Who's going to tip"), tComp = K.at("Who's going to complain"), tCode = K.at("Who's lying"), tInst = K.at("And every instinct"), tScreen = K.at("You look at the screen"),
      tQuiet = K.at("It just went quiet"), tDown = K.at("You put the pen down"), tNo = K.at("No"), tSmile = K.at("The general smiles"), tWait = K.at("Then we'll wait"), D0 = K.dur;
    const c = warCast(K, { kaosX: 140 });
    c.mira.rx.snap(-60); c.kaos.face = -1; c.kaos.expr = "huh";
    const folder = K.w.prop(KIT.folder, { z: 2 }); folder.attach(c.kaos, "l", 0, 0, 0); c.kaos.free.l = false; c.kaos.hand.l.x.snap(128); c.kaos.hand.l.y.snap(70);
    const gen = CAST.make(K, "draycott", { x: 90, face: 1 }); gen.look.x.snap(140);
    const pen = K.w.prop(KIT.pen, { z: 2 }); pen.attach(gen, "r", 0, 0, 0); gen.free.r = false; gen.hand.r.x.snap(122); gen.hand.r.y.snap(56);
    c.off.forEach((m) => { m.face = m.rx.v < 110 ? 1 : -1; m.look.x.snap(110); });
    // memory sets far away: a front door with a customer
    const mem = [6000, 7000, 8000].map((x, i) => {
      const k = CAST.make(K, "kaos", { x: x - 30, face: 1 }); const box = K.w.prop(KIT.pizzaBox, { z: 2 }); box.attach(k, "r", 0, -1, 0); k.free.r = false; k.hand.r.x.snap(x - 22); k.hand.r.y.snap(70);
      const cu = CAST.make(K, "civilian", { x: x + 30, face: -1 }); return { k, cu, x };
    });
    // 1) tip: customer hands over a coin; 2) complaint: arms flailing; 3) door code: shrug
    const coin = K.w.prop((g) => { g.fillStyle = "#d9b24c"; g.beginPath(); g.arc(0, 0, 2.4, 0, Math.PI * 2); g.fill(); g.strokeStyle = "#141414"; g.lineWidth = 0.6; g.stroke(); }, { z: 2, x: -9999 });
    K.tl.at(tTip, () => coin.attach(mem[0].cu, "r", 0, 0, 0)); mem[0].cu.reach(K.tl, tTip + 0.3, 0.6, "r", [6000, 62], -5); mem[0].k.face_(K.tl, tTip + 0.9, "happy"); mem[0].cu.face_(K.tl, tTip, "happy");
    K.tl.at(tTip + 1.0, () => { coin.release(0, -70); }); K.tl.at(tTip + 1.0, () => mem[0].k.w.stars(6000, 50));
    mem[1].cu.face_(K.tl, tComp, "ohno"); argue(K, mem[1].cu, tComp, tCode, 77); mem[1].cu.hop(K.tl, tComp + 0.6, 6, 0.3); mem[1].k.face_(K.tl, tComp, "huh");
    mem[2].cu.face_(K.tl, tCode, "huh"); mem[2].cu.reach(K.tl, tCode + 0.2, 0.4, "l", [8022, 42], -6); mem[2].cu.reach(K.tl, tCode + 0.2, 0.4, "r", [8040, 42], -6); mem[2].cu.say(K.tl, tCode + 0.5, "1234?", 1.6, "#ff4d2e");
    // back in the room
    K.tl.at(tInst, () => { c.kaos.expr = "huh"; });
    c.kaos.to(K.tl, tScreen, 0.5, { look: [0, 13] });
    c.kaos.reach(K.tl, tDown, 0.7, "l", [140, 80], -4);
    K.tl.at(tDown + 0.7, () => { folder.release(0, 0); });
    folder.floorAt = () => 80; c.kaos._busy = true;
    K.talk(c.kaos, tNo, K.end("until we know"));
    c.kaos.to(K.tl, tNo, 0.4, { look: [90, 36], lean: -0.04 });
    K.tl.at(tSmile, () => { gen.expr = "happy"; });
    K.talk(gen, tWait, D0);
    gen.reach(K.tl, tSmile + 0.4, 0.6, "r", [104, 68], -3); gen.walk(K.tl, D0 - 1.4, 1.2, 60);
    K.sfx("rain_inside", 0, { dur: D0, gain: 0.35 }); K.sfx("memory_whoosh", tTip - 0.3, { gain: 0.6 }); K.sfx("coin", tTip + 1.0, { gain: 0.8 }); K.sfx("grumble", tComp, { gain: 0.5 });
    K.sfx("keypad", tCode + 0.2, { gain: 0.6 }); K.sfx("memory_whoosh", tInst - 0.2, { gain: 0.5 }); K.sfx("thunder", tQuiet + 0.4, { gain: 1 }); K.sfx("paper", tDown + 0.7, { gain: 0.6 });
    K.sfx("low_hit", tSmile, { gain: 0.6 });
    const flash = EP.lightningAt([tQuiet + 0.2]);
    const room = (D, t, red = 0) => { EP.warRoom(D, t, { lost: true, kesh: 1, red, flash: flash(t) }); D.world({ rim: red ? "rgba(255,90,70,0.75)" : "rgba(110,170,255,0.8)", blur: 5 }); D.flash(flash(t) * 0.25); D.vignette(0.65); };
    const memoryShot = (i, label) => ({ start: [tTip, tComp, tCode][i], cam: () => ({ x: mem[i].x, y: 60, z: 1.3 }), vcam: () => ({ x: mem[i].x, y: 60, z: 1.5 }), grain: 0.12,
      draw: (D, t) => {
        D.sky([[0, "#141414"], [1, "#141414"]]);
        const W = D.W, H = D.H, cw = W * (D.vertical ? 0.9 : 0.72), ch = H * (D.vertical ? 0.5 : 0.7), cx = (W - cw) / 2, cy = H * 0.56 - ch / 2;
        D.screen((g) => { g.fillStyle = ["#c0ecd8", "#ffd7cc", "#dde6ff"][i]; g.beginPath(); g.roundRect(cx, cy, cw, ch, 40); g.fill(); });
        D.g.save(); D.g.beginPath(); D.g.roundRect(cx, cy, cw, ch, 40); D.g.clip();
        D.layer(1, (g) => { KIT.door(g, mem[i].x + 52, 106, { open: 0.6, col: "#8a5a3a", lit: "#ffe3a8" }); g.strokeStyle = "#141414"; g.globalAlpha = 0.5; g.lineWidth = 2; g.setLineDash([1, 6]); g.lineCap = "round"; g.beginPath(); g.moveTo(mem[i].x - 120, 106.5); g.lineTo(mem[i].x + 120, 106.5); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; });
        D.world({});
        D.g.restore();
        D.screen((g) => { g.fillStyle = "#f6f1e7"; g.textAlign = "center"; g.font = `${D.vertical ? 76 : 70}px "Bagel Fat One"`; g.fillText(label, W / 2, cy - (D.vertical ? 50 : 36)); g.textAlign = "left"; });
      } });
    return [
      { start: 0, cam: (t, st) => ({ x: 138, y: 38, z: lerp(2.8, 3.3, clamp(st / tTip, 0, 1)) }), draw: (D, t) => room(D, t, 0.3) },
      memoryShot(0, "Who tips"), memoryShot(1, "Who complains"), memoryShot(2, "Who's lying"),
      { start: tInst, cam: (t, st) => ({ x: lerp(96, 120, clamp(st / 5, 0, 1)), y: 38, z: lerp(2.2, 2.6, clamp(st / 5, 0, 1)) }), draw: (D, t) => room(D, t, 0.5) },
      { start: tScreen, cam: (t, st) => ({ x: 8, y: 13, z: 1.95 }), vcam: () => ({ x: 20, y: 13, z: 2.3 }), draw: (D, t) => room(D, t, 0.2) },
      { start: tQuiet - 0.3, cam: (t, st) => ({ x: -230, y: 20, z: 2.4 }), vcam: () => ({ x: -230, y: 20, z: 2.6 }), draw: (D, t) => room(D, t, 0) },
      { start: tDown, cam: (t, st) => ({ x: 118, y: 50, z: 1.9 }), vcam: () => ({ x: 120, y: 50, z: 2.0 }), draw: (D, t) => room(D, t, 0.2) },
      { start: tNo, cam: (t, st) => ({ x: 138, y: 38, z: 3.0 }), draw: (D, t) => room(D, t, 0.2) },
      { start: tSmile, fadeOut: 0.4, cam: (t, st) => ({ x: 92, y: 36, z: lerp(2.6, 3.2, clamp(st / 5, 0, 1)) }), draw: (D, t) => { room(D, t, 1); D.layer(1, () => D.glowAt(92, 70, 40, "#ff3020", 0.3)); } },
    ];
  });

  CINE.scene("s08", (K) => {
    const tDoors = K.at("The doors close"), tLock = K.at("hear the lock"), tMira = K.at("Mira tries"), tNet = K.at("The internet"), tWin = K.at("Through the window"), tPale = K.at("Mira goes pale"),
      tClock = K.at("The clock says"), tUntil = K.at("You have until"), D0 = K.dur;
    const c = warCast(K, { kaosX: 120 });
    c.mira.rx.snap(-60); c.kaos.face = -1;
    const gen = CAST.make(K, "draycott", { x: 40, face: -1 });
    gen.walk(K.tl, 0.2, 2.2, -310); c.off.forEach((m, i) => m.walk(K.tl, 0.4 + i * 0.25, 2.4, -320 - i * 6));
    lookAll(K, [c.kaos, c.mira], 0.3, [-300, 40]);
    const doorOpen = (t) => (t < tDoors ? 1 : clamp(1 - (t - tDoors) / 0.6, 0, 1));
    // Mira at the phone
    const ph = K.w.prop(KIT.phoneHand, { z: 2, x: -9999, glow: "#3a3a3a" });
    c.mira.walk(K.tl, tMira - 1.4, 1.2, -150); K.tl.at(tMira, () => { c.mira.face = -1; ph.attach(c.mira, "r", 0, 0, 0); }); c.mira.reach(K.tl, tMira, 0.5, "r", [-141, 38], -4); c.mira.face_(K.tl, tNet, "ohno");
    c.mira.relax(K.tl, tWin - 0.2, "r"); K.tl.at(tWin - 0.2, () => ph.release(0, -20));
    // the trucks leave (exterior set at x = 20000)
    const trucks = [0, 1, 2].map((i) => K.w.prop(KIT.truck, { x: 20000 - 140 - i * 120, y: 106, z: 1, face: 1 }));
    K.every((t) => trucks.forEach((tr, i) => { tr.x = 20000 - 140 - i * 120 + Math.max(0, t - tWin - i * 0.5) * 85; }));
    // Mira speaks to Kaos
    c.mira.walk(K.tl, tPale - 1.0, 0.9, 60); K.tl.at(tPale, () => { c.mira.face = 1; c.kaos.face = -1; c.mira.expr = "ohno"; });
    K.talk(c.mira, K.at("If he goes"), K.end("who you are"));
    K.tl.at(tUntil, () => { c.kaos.expr = "neutral"; }); c.kaos.to(K.tl, tUntil, 0.5, { look: [400, 40], lean: 0.05 });
    K.sfx("footsteps_boots", 0.2, { dur: 2.2, gain: 0.6 }); K.sfx("door_slam", tDoors + 0.55, { gain: 1 }); K.sfx("lock", tLock + 0.3, { gain: 1 }); K.sfx("dead_line", tMira + 0.5, { dur: 1.6, gain: 0.5 });
    K.sfx("error_beep", tNet + 0.2, { gain: 0.5 }); K.sfx("truck", tWin, { dur: tPale - tWin, gain: 0.7 }); K.sfx("rain", tWin, { dur: tPale - tWin, gain: 0.6 }); K.sfx("tick", tClock, { dur: D0 - tClock, gain: 0.7 }); K.sfx("heartbeat", tPale, { dur: D0 - tPale, gain: 0.5 });
    const room = (D, t) => {
      EP.warRoom(D, t, { lost: true, kesh: 1 });
      D.layer(1, (g) => KIT.door(g, -320, 106, { open: doorOpen(t), col: "#4a3527", lit: "#1a1510" }));
      D.world({ rim: "rgba(110,170,255,0.8)", blur: 5 }); D.vignette(0.65);
    };
    return [
      { start: 0, cam: (t, st) => ({ x: lerp(-20, -220, ease.io(clamp(st / tLock, 0, 1))), y: 44, z: lerp(1.0, 1.4, clamp(st / tLock, 0, 1)) }), draw: (D, t) => room(D, t) },
      { start: tLock, cam: (t, st) => ({ x: -318, y: 44, z: 2.6, shake: st < 0.3 ? 1.5 : 0 }), vcam: () => ({ x: -318, y: 44, z: 2.4 }), draw: (D, t) => room(D, t) },
      { start: tMira, cam: () => ({ x: -150, y: 44, z: 2.4 }), draw: (D, t) => room(D, t) },
      { start: tNet, cam: () => ({ x: 0, y: 0, z: 1 }),
        draw: (D, t, st) => { D.screen((g, W, H) => { g.fillStyle = "#0b0d12"; g.fillRect(0, 0, W, H); const w = D.vertical ? W * 0.9 : W * 0.6, h = w * 0.62, x = (W - w) / 2, y = (H - h) / 2;
          g.fillStyle = "#1d2230"; g.beginPath(); g.roundRect(x - 20, y - 20, w + 40, h + 40, 20); g.fill(); g.fillStyle = "#e9ecf2"; g.fillRect(x, y, w, h);
          g.fillStyle = "#b8343a"; g.textAlign = "center"; g.font = `${h * 0.12}px "Bagel Fat One"`; g.fillText("NO CONNECTION", W / 2, y + h * 0.52);
          g.fillStyle = "#555"; g.font = `${h * 0.05}px "DejaVu Sans Mono"`; g.fillText("palace network: disabled by administrator", W / 2, y + h * 0.66); g.textAlign = "left"; }); D.vignette(0.6); } },
      { start: tWin, cam: (t, st) => ({ x: 20000 + lerp(-40, 260, ease.io(clamp(st / (tPale - tWin), 0, 1))), y: 20, z: 0.55 }), vcam: (t, st) => ({ x: 20000 + lerp(-60, 240, clamp(st / (tPale - tWin), 0, 1)), y: 10, z: 0.75 }),
        draw: (D, t) => {
          EP.stormCity(D, t, { seed: 5 });
          D.layer(0.22, (g) => { KIT.hill(g, D, { x0: 20000 * 0.22 - 900, x1: 20000 * 0.22 + 1400, y: 100, peakX: 20000 * 0.22 + 300, peakH: 70, width: 260, color: "#0a0d16" }); KIT.tower(g, D, 20000 * 0.22 + 300, 30, 120, { t }); }, 0.22, 0.6);
          D.layer(1, (g) => { g.fillStyle = "#0d1018"; g.fillRect(19600, 106, 1400, 400); KIT.fence(g, 19500, 21000, 106, 30, { x0: 20080, x1: 20200, open: 1 }); for (const x of [19800, 20000, 20300, 20500]) KIT.lamp(g, D, x, 106, { h: 55 }); });
          D.world({ rim: EP.RIM, blur: 5 });
          D.layer(1, () => trucks.forEach((tr) => KIT.headlights(D, tr.x + 47, 90, 1, 1, 140)));
          D.rain(1, -0.3); D.vignette(0.65);
        } },
      { start: tPale, cam: (t, st) => ({ x: lerp(70, 64, clamp(st / 6, 0, 1)), y: 40, z: lerp(2.2, 2.6, clamp(st / 8, 0, 1)) }), draw: (D, t) => room(D, t) },
      { start: tClock, cam: (t, st) => ({ x: 160, y: -46, z: 6.8 }), draw: (D, t) => { EP.warRoom(D, t, { lost: true, kesh: 1 }); D.layer(1, (g) => KIT.clock(g, 160, -46, 9, 1, 40)); D.vignette(0.75); } },
      { start: tUntil, fadeOut: 0.3, cam: (t, st) => ({ x: 122, y: 40, z: lerp(2.6, 3.2, clamp(st / 3, 0, 1)) }), draw: (D, t) => room(D, t) },
    ];
  });
})();
