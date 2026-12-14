// s01 hook, s02 title, s03 the delivery
(() => {
  const { track, tw, clamp, lerp, ease } = CINE;

  // a scooter prop driven by a path function x(t); returns the state function riders use
  function scooterOn(K, path, { y = 106, face = 1, lamp = true, box = true } = {}) {
    const sc = K.w.prop(KIT.scooter, { x: path(0), y, z: 0.5, face, lamp, box });
    let t = 0;
    K.every((tt, dt) => { t = tt; const x = path(tt); sc.spin = (sc.spin || 0) + (x - sc.x) / 5; sc.x = x; sc.y = y + (sc.bump ? sc.bump(tt) : 0); });
    return { prop: sc, state: () => ({ x: sc.x, y: sc.y, face: sc.face, lean: sc.lean || 0 }) };
  }
  window.EPX = { scooterOn };

  CINE.scene("s01", (K) => {
    const tB = K.at("At one minute"), tC = K.at("And by three"), D0 = K.dur;
    // shot A: riding through the storm
    const ride = scooterOn(K, (t) => 40 + t * 62);
    const kaos = CAST.make(K, "kaos", { x: 40 });
    CAST.ride(K, kaos, ride.state);
    kaos.expr = "neutral";
    const flashA = EP.lightningAt([1.6]);
    K.sfx("rain", 0, { dur: D0, gain: 0.7 }); K.sfx("scooter", 0, { dur: tB, gain: 0.5 }); K.sfx("thunder", 2.0, { gain: 0.8 });
    // shot B: the palace in lightning
    const flashB = EP.lightningAt([tB + 0.9, tB + 3.2]);
    K.sfx("thunder", tB + 1.1, { gain: 1 }); K.sfx("thunder", tB + 3.5, { gain: 0.6 });
    const gateRider = scooterOn(K, (t) => 4880 + clamp(t - tB, 0, 3) * 18, { face: 1 });
    const kaos2 = CAST.make(K, "kaos", { x: 4880 });
    CAST.ride(K, kaos2, gateRider.state);
    // shot C: a figure at a window, watching
    const gen = CAST.make(K, "draycott", { x: 9000, face: -1 });
    gen.look.x.snap(8900); gen.look.y.snap(40);
    const flashC = EP.lightningAt([tC + 1.4, tC + 3.9]);
    K.sfx("thunder", tC + 1.6, { gain: 1 }); K.sfx("whoosh", tB - 0.2, { gain: 0.5 }); K.sfx("boom", tC, { gain: 0.6 });
    return [
      { start: 0, fadeIn: 1.2,
        cam: (t) => ({ x: ride.prop.x + 22, y: 64, z: 1.15, hand: 0.4 }),
        vcam: (t) => ({ x: ride.prop.x + 4, y: 58, z: 1.35 }),
        draw: (D, t) => {
          const f = flashA(t);
          EP.stormCity(D, t, { flash: f, boltX: 420, boltSeed: 4 });
          EP.street(D, t, { gap: 150 });
          D.layer(1, (g) => { D.splashes(106, D.view().x0, D.view().x1, 1); KIT.headlights(D, ride.prop.x + 18, 106 - 26.5, 1, 1, 120); KIT.reflect(g, ride.prop.x + 18, 108, "#fff3c4", 0.6, 30, 5, t); });
          D.world({ rim: EP.RIM, blur: 8 });
          D.rain(1.1, -0.3); D.flash(f * 0.5); D.vignette(0.6);
          D.stamp(["PORT ASTER", "23:58"], 1.0, 3.6);
        } },
      { start: tB,
        cam: (t, st) => ({ ...track([[0, 4980, 0, 0.42], [tC - tB, 4990, 10, 0.5, "sine"]])(st), hand: 0.2 }),
        vcam: (t, st) => ({ x: 4975, y: -20 + st * 3, z: 0.62 + st * 0.02 }),
        draw: (D, t) => {
          const f = flashB(t);
          EP.stormCity(D, t, { flash: f, boltX: 4980 * 0.18 + 60, boltSeed: 9, far: 0.18, mid: 0.42 });
          D.layer(1, (g) => {
            g.fillStyle = "#0c0f17"; g.fillRect(4400, 106, 1200, 400);
            KIT.palace(g, D, 5000, 96, 0.62, { lit: 0.9, flash: f * 0.4, t });
            g.fillStyle = "#121621"; g.fillRect(4400, 96, 1200, 12);
            KIT.fence(g, 4600, 5400, 106, 34, { x0: 4940, x1: 5060, open: 0.9 });
            for (const x of [4700, 4820, 5180, 5300]) KIT.lamp(g, D, x, 106, { on: 1, h: 60 });
            KIT.headlights(D, gateRider.prop.x + 18, 79.5, 1, 1, 80);
          });
          D.world({ rim: EP.RIM, blur: 6 });
          D.rain(1.2, -0.3); D.flash(f * 0.22); D.vignette(0.65);
        } },
      { start: tC, fadeOut: 0.5,
        cam: (t, st) => ({ x: 8985, y: 48, z: lerp(1.7, 2.1, ease.sine(clamp(st / (D0 - tC), 0, 1))), hand: 0.15 }),
        vcam: (t, st) => ({ x: 8995, y: 50, z: 1.9 + st * 0.03 }),
        draw: (D, t) => {
          const f = flashC(t);
          D.sky([[0, "#05060a"], [1, "#0b0d14"]]);
          D.layer(1, (g) => {
            // tall window behind him: the only light is the storm
            g.fillStyle = "#0e1220"; g.fillRect(8900, -30, 120, 160);
            KIT.window(g, D, 8915, -20, 90, 140, { flash: f, t, sky: "#0d1428", frame: "#07080c", rain: 1.4 });
            g.fillStyle = "#06070a"; g.fillRect(8880, 106, 200, 100);
          });
          D.layer(1, (g) => D.glowAt(8960, 40, 90, "#8aa0ff", 0.25 + f * 0.6));
          D.world({ rim: f > 0.2 ? "rgba(220,230,255,1)" : "rgba(255,60,60,0.7)", blur: 10 });
          D.grade("#ff2a2a", 0.18, "multiply");
          D.flash(f * 0.25); D.vignette(0.8);
        } },
    ];
  });

  CINE.scene("s02", (K) => {
    const flash = EP.lightningAt([0.5, 3.4]);
    K.sfx("thunder", 0.6, { gain: 1 }); K.sfx("thunder", 3.6, { gain: 0.5 }); K.sfx("rain", 0, { dur: K.dur, gain: 0.5 });
    const ride = scooterOn(K, (t) => -60 + t * 46);
    const kaos = CAST.make(K, "kaos", { x: -60 });
    CAST.ride(K, kaos, ride.state);
    return [{ start: 0, fadeOut: 0.6,
      cam: () => ({ x: 70, y: 16, z: 0.62, hand: 0 }),
      vcam: () => ({ x: 70, y: -10, z: 0.8 }),
      draw: (D, t) => {
        const f = flash(t);
        EP.stormCity(D, t, { flash: f, boltX: 120, boltSeed: 21 });
        EP.street(D, t, { gap: 130, on: 0.8 });
        D.layer(1, () => KIT.headlights(D, ride.prop.x + 18, 79.5, 1, 1, 90));
        D.world({ rim: EP.RIM, blur: 6 });
        D.rain(0.9, -0.3); D.flash(f * 0.4); D.vignette(0.7);
        D.screen((g, W, H) => {
          const a = clamp((t - 0.45) / 0.5, 0, 1) * clamp((K.dur - t) / 0.6, 0, 1), cy = D.vertical ? H * 0.26 : H * 0.25;
          const size = D.vertical ? 118 : 150;
          g.globalAlpha = a; g.textAlign = "center"; g.font = `${size}px "Bagel Fat One"`;
          const lines = D.vertical ? ["THE NIGHT", "SHIFT", "PRESIDENT"] : ["THE NIGHT SHIFT", "PRESIDENT"];
          lines.forEach((l, i) => { const y = cy + i * size * 1.02; g.lineWidth = size * 0.12; g.strokeStyle = "#141414"; g.lineJoin = "round"; g.strokeText(l, W / 2, y); g.fillStyle = i === lines.length - 1 ? "#c6f432" : "#f6f1e7"; g.fillText(l, W / 2, y); });
          g.font = `${size * 0.28}px "Bagel Fat One"`; g.fillStyle = "#ff4d2e"; g.fillText("A KAOTIC CHAINZ STORY", W / 2, cy + lines.length * size * 1.02 - size * 0.25);
          g.globalAlpha = a * 0.75; g.font = `${D.vertical ? 30 : 26}px "DejaVu Sans Mono", monospace`; g.fillStyle = "#c9d2e6";
          g.fillText("All countries, people and events in this story are fictional.", W / 2, H - (D.vertical ? 200 : 60));
          g.textAlign = "left";
        });
      } }];
  });

  CINE.scene("s03", (K) => {
    const tRide = K.at("You ride"), tOrder = K.at("One large"), tGate = K.at("You've done"), tBooth = K.at("no guard"), tIn = K.at("And inside"), D0 = K.dur;
    K.sfx("rewind", 0, { gain: 0.6 }); K.sfx("rain", 0, { dur: tIn, gain: 0.6 });
    // A: the empty city, wide then close
    const ride = scooterOn(K, (t) => 100 + t * 55);
    const kaos = CAST.make(K, "kaos", { x: 100 }); CAST.ride(K, kaos, ride.state);
    K.sfx("scooter", 0.4, { dur: tOrder - 0.4, gain: 0.45 });
    // B: phone order over a waiting scooter (same rider, parked at lights)
    // C: the palace staff gate: ride in, park, walk to the open gate
    const gx = 3000, parkT = tGate + 1.6;
    const ride2 = scooterOn(K, (t) => gx - 120 + clamp((t - tGate) / 1.6, 0, 1) * 100 * (1 - 0.35 * clamp((t - tGate) / 1.6, 0, 1)));
    const kaos3 = CAST.make(K, "kaos", { x: gx - 120 });
    CAST.ride(K, kaos3, () => (K.w.time < parkT + 0.2 ? ride2.state() : null));
    const box = K.w.prop(KIT.pizzaBox, { x: gx - 40, y: 70, z: 2, steam: 1 });
    K.tl.at(parkT + 0.6, () => { box.attach(kaos3, "r", 0, -1, 0); });
    kaos3.walk(K.tl, parkT + 1.0, 2.6, gx + 40);
    kaos3.face_(K.tl, tBooth, "huh"); kaos3.to(K.tl, tBooth, 0.5, { look: [gx + 80, 50] });
    K.sfx("engine_off", parkT, { gain: 0.5 }); K.sfx("phone_ring", tBooth - 0.4, { dur: 2.4, gain: 0.25 });
    // D: inside, every phone ringing
    const hx = 7000;
    const kaos4 = CAST.make(K, "kaos", { x: hx - 160 });
    const box2 = K.w.prop(KIT.pizzaBox, { x: hx, y: 60, z: 2, steam: 1 }); box2.attach(kaos4, "r", 0, -1, 0);
    kaos4.walk(K.tl, tIn + 0.2, 3.2, hx - 40); kaos4.face_(K.tl, tIn + 1.2, "shock");
    kaos4.to(K.tl, tIn + 1.4, 0.4, { look: [hx + 40, 60] }); kaos4.to(K.tl, tIn + 2.4, 0.4, { look: [hx - 120, 60] });
    const runner = CAST.make(K, "official", { x: hx + 200, face: -1 }); runner.walk(K.tl, tIn + 0.8, 1.4, hx - 260);
    const runner2 = CAST.make(K, "officer", { x: hx - 300 }); runner2.walk(K.tl, tIn + 1.6, 1.3, hx + 250);
    K.sfx("phones", tIn, { dur: D0 - tIn, gain: 0.55 }); K.sfx("footsteps_run", tIn + 0.8, { dur: 2.4, gain: 0.4 });
    return [
      { start: 0, fadeIn: 0.5,
        cam: (t) => ({ x: ride.prop.x + 60, y: 20, z: 0.55, hand: 0.1 }),
        vcam: (t) => ({ x: ride.prop.x + 20, y: 10, z: 0.7 }),
        draw: (D, t) => {
          EP.stormCity(D, t, { seed: 7 });
          EP.street(D, t, { gap: 160 });
          D.layer(1, (g) => { // shuttered shops along the street
            for (let x = -200; x < 2400; x += 210) { g.fillStyle = "#151a26"; g.fillRect(x, 26, 170, 80); g.fillStyle = "#1e2433"; for (let i = 0; i < 9; i++) g.fillRect(x + 10, 46 + i * 6, 150, 3); g.fillStyle = "#0c0f16"; g.fillRect(x - 5, 20, 180, 8); }
            KIT.headlights(D, ride.prop.x + 18, 79.5, 1, 1, 110);
          });
          D.world({ rim: EP.RIM, blur: 6 });
          D.rain(1, -0.3); D.vignette(0.6);
          D.stamp(["EARLIER", "23:41"], 0.4, 3.0);
          if (t < 0.6) D.screen((g, W, H) => { g.globalAlpha = (0.6 - t) / 0.6 * 0.6; g.fillStyle = "#c6f432"; for (let i = 0; i < 18; i++) g.fillRect(0, ((i * 97 + t * 3000) % H), W, 3); });
        } },
      { start: tRide,
        cam: (t) => ({ x: ride.prop.x + 8, y: 56, z: 2.1, hand: 0.5 }),
        vcam: (t) => ({ x: ride.prop.x + 2, y: 58, z: 2.2 }),
        draw: (D, t) => {
          EP.stormCity(D, t, { seed: 7 });
          EP.street(D, t, { gap: 160 });
          D.layer(1, () => KIT.headlights(D, ride.prop.x + 18, 79.5, 1, 1, 110));
          D.world({ rim: EP.RIM, blur: 7 });
          D.rain(1.1, -0.35); D.vignette(0.6);
        } },
      { start: tOrder,
        cam: (t) => ({ x: ride.prop.x, y: 56, z: 1.6, hand: 0.3 }),
        draw: (D, t, st) => {
          EP.stormCity(D, t, { seed: 7 });
          EP.street(D, t, { gap: 160 });
          D.world({ rim: EP.RIM, blur: 6, filter: "blur(6px)" });
          D.rain(0.8, -0.3); D.vignette(0.7);
          D.screen((g, W, H) => {
            const k = ease.outBack(clamp(st / 0.45, 0, 1)), h = (D.vertical ? H * 0.5 : H * 0.78) * k, cx = D.vertical ? W / 2 : W * 0.5, cy = D.vertical ? H * 0.42 : H / 2;
            if (h < 10) return;
            const show = (i, tt) => st > tt;
            const lines = [{ kind: "head", text: "NEW ORDER" }];
            if (show(0, 0.4)) lines.push({ text: "1x Large pepperoni", size: 0.042 });
            if (show(0, 1.2)) lines.push({ text: "+ extra pickles", color: "#2f9e44", size: 0.038, gap: 0.08 });
            if (show(0, 2.2)) lines.push({ text: "DELIVER TO", mono: true, bold: true, size: 0.026, color: "#777" }, { text: "Presidential Palace", size: 0.04 });
            if (show(0, 3.4)) lines.push({ text: "Staff entrance", color: "#ff4d2e", size: 0.036 });
            KIT.phoneUI(g, cx, cy, h, lines);
          });
        } },
      { start: tGate,
        cam: (t, st) => ({ ...track([[0, gx - 40, 54, 1.25], [tBooth - tGate, gx + 10, 54, 1.35, "sine"], [tBooth - tGate + 1.2, gx + 70, 50, 2.0]])(st), hand: 0.3 }),
        vcam: (t, st) => ({ x: lerp(gx - 40, gx + 60, clamp(st / (tIn - tGate), 0, 1)), y: 52, z: 1.5 }),
        draw: (D, t) => {
          EP.stormCity(D, t, { seed: 11 });
          D.layer(0.7, (g) => { KIT.palace(g, D, gx * 0.7 + 260, 106, 0.55, { lit: 0.9, t }); });
          D.layer(1, (g) => {
            KIT.road(g, D, { markings: false });
            KIT.fence(g, gx - 400, gx + 300, 106, 36, { x0: gx + 20, x1: gx + 70, open: 1 });
            KIT.booth(g, D, gx + 80, 106, { light: 1, phone: 1, t });
            KIT.lamp(g, D, gx - 200, 106, {}); KIT.lamp(g, D, gx + 180, 106, {});
          });
          D.world({ rim: EP.RIM, blur: 6 });
          D.rain(1, -0.3); D.vignette(0.6);
          D.stamp(["PRESIDENTIAL PALACE", "STAFF ENTRANCE - 23:57"], 0.8 + tGate, 3.4);
        } },
      { start: tIn, fadeOut: 0.4,
        cam: (t, st) => ({ x: lerp(hx - 110, hx - 40, ease.sine(clamp(st / (D0 - tIn), 0, 1))), y: 56, z: 1.3, hand: 0.4 }),
        vcam: (t, st) => ({ x: kaos4.rx.v + 10, y: 56, z: 1.5 }),
        draw: (D, t) => {
          D.sky([[0, "#120f0c"], [1, "#1d1813"]]);
          D.layer(1, (g) => {
            KIT.room(g, D, { x0: hx - 600, x1: hx + 600, wall: "#3a2e25", wall2: "#241c17", trim: "#5a4636", floorTop: "#5a3f2a", floorBot: "#1f150e" });
            for (const [x, y] of [[hx - 230, 58], [hx - 80, 58], [hx + 70, 58], [hx + 220, 58]]) { g.fillStyle = "#2a1d14"; g.fillRect(x - 22, y - 40, 44, 32); g.fillStyle = "#6b4c34"; g.fillRect(x - 19, y - 37, 38, 26); }
            for (const x of [hx - 260, hx - 120, hx + 30, hx + 170]) { KIT.table(g, x, 106, 30, { h: 30 }); KIT.deskPhone(g, x, 76, t + x, true); }
            for (const x of [hx - 300, hx - 10, hx + 280]) { D.glowAt(x, -10, 70, "#ffbd6b", 0.5); g.fillStyle = "#d9b24c"; g.beginPath(); g.arc(x, -14, 4, 0, Math.PI * 2); g.fill(); }
          });
          D.world({ rim: EP.WARM_RIM, blur: 4 });
          D.vignette(0.65);
        } },
    ];
  });
})();
