// s09 the kitchen door, s10 the chase, s11 the tower, s12 on air, s13 lights on
(() => {
  const { track, clamp, lerp, ease, noise1, rngOf } = CINE;
  const { scooterOn } = EPX;
  const smooth = (t, a, b) => ease.sine(clamp((t - a) / Math.max(1e-6, b - a), 0, 1));

  CINE.scene("s09", (K) => {
    const tDoor = K.at("And there is a kitchen"), tBroken = K.at("hasn't worked"), tOut = K.at("Thirty seconds"), tScoot = K.at("Your scooter"), tRun = K.at("Still running"), D0 = K.dur;
    const kaos = CAST.make(K, "kaos", { x: -120, expr: "happy" }), mira = CAST.make(K, "mira", { x: -170 });
    const book = K.w.prop(KIT.book, { z: 2 }); book.attach(mira, "r", 0, -2, 0);
    kaos.walk(K.tl, 0.6, tDoor - 0.6, 160); mira.walk(K.tl, 0.9, tDoor - 0.6, 120);
    kaos.to(K.tl, tDoor - 0.2, 0.3, { crouch: 2, look: [210, 60] }); kaos.face_(K.tl, tDoor, "neutral");
    kaos.reach(K.tl, tBroken, 0.4, "r", [190, 64], -3); kaos.relax(K.tl, tBroken + 0.9, "r"); kaos.to(K.tl, tBroken + 0.9, 0.3, { crouch: 0 });
    const doorOpen = (t) => smooth(t, tBroken + 0.35, tBroken + 1.0);
    // outside: run to the scooter, then ride away
    const ox = 3000;
    const m2 = CAST.make(K, "mira", { x: ox - 190 }), k2 = CAST.make(K, "kaos", { x: ox - 140 });
    const book2 = K.w.prop(KIT.book, { z: 2 }); book2.attach(m2, "r", 0, -4, 0.1);
    m2.reach(K.tl, 0.1, 0.3, "r", [ox - 188, 18], -4); m2.reach(K.tl, 0.1, 0.3, "l", [ox - 196, 22], -4);
    K.every((t) => { if (t < tScoot + 0.9) { m2.hand.r.x.t = m2.rx.v + 3; m2.hand.r.y.t = m2.floor.v - 86; m2.hand.l.x.t = m2.rx.v - 6; m2.hand.l.y.t = m2.floor.v - 82; m2.free.r = m2.free.l = false; } });
    k2.walk(K.tl, tOut + 0.2, 1.6, ox + 20); m2.walk(K.tl, tOut + 0.5, 1.8, ox - 20);
    const go = tRun + 1.0;
    const sc = scooterOn(K, (t) => ox + 26 + Math.max(0, t - go) * Math.max(0, t - go) * 40);
    K.tl.at(tScoot + 0.9, () => { m2.free.r = m2.free.l = true; });
    CAST.ride(K, k2, () => (K.w.time > tScoot + 0.8 ? sc.state() : null));
    CAST.ride(K, m2, () => (K.w.time > tScoot + 1.1 ? sc.state() : null), { back: true });
    K.every((t) => { if (t > tScoot && t < go && Math.floor(t * 8) !== Math.floor((t - 1 / 120) * 8)) K.w.puff(sc.prop.x - 22, 102, 0.3); });
    K.sfx("fridge_hum", 0, { dur: tDoor, gain: 0.4 }); K.sfx("footsteps_soft", 0.6, { dur: tDoor - 1, gain: 0.4 }); K.sfx("door_creak", tBroken + 0.3, { gain: 0.8 });
    K.sfx("rain", tOut, { dur: D0 - tOut, gain: 0.8 }); K.sfx("footsteps_run", tOut + 0.2, { dur: 1.8, gain: 0.5 }); K.sfx("scooter_idle", tScoot - 0.4, { dur: go - tScoot + 0.4, gain: 0.5 }); K.sfx("scooter_rev", go, { dur: D0 - go, gain: 0.7 });
    const kitchen = (D, t) => {
      D.sky([[0, "#0b0d12"], [1, "#11141b"]]);
      D.layer(1, (g) => {
        KIT.room(g, D, { x0: -400, x1: 400, wall: "#232831", wall2: "#171a21", trim: "#3a414d", floorTop: "#2a2e35", floorBot: "#101216", panel: false });
        KIT.kitchen(g, D, -300, 150, 106);
        KIT.window(g, D, -60, -6, 40, 34, { t, sky: "#18233d" });
        KIT.bins(g, 220, 106);
        KIT.door(g, 205, 106, { open: doorOpen(t) * 0.9, col: "#55606e", lit: "#2a3550" });
        D.glowAt(205, 60, 80 * doorOpen(t), "#8fa8ff", 0.4 * doorOpen(t));
        g.fillStyle = "#1f8a3a"; g.fillRect(196, 16, 18, 6); D.glowAt(205, 19, 30, "#2fd060", 0.5);
        D.beam(-40, -6, Math.PI / 2 + 0.25, 0.25, 140, "#8fa8ff", 0.18);
      });
      D.world({ rim: "rgba(140,170,255,0.7)", blur: 4 }); D.vignette(0.7);
    };
    const outside = (D, t) => {
      EP.stormCity(D, t, { seed: 13 });
      D.layer(1, (g) => { KIT.road(g, D, { markings: false }); KIT.wall(g, ox - 600, ox - 60, 106, 120, { col: "#272c38" }); KIT.door(g, ox - 120, 106, { open: 0.9, col: "#55606e", lit: "#3a3020" }); KIT.bins(g, ox - 90, 106); KIT.lamp(g, D, ox + 120, 106, {}); D.splashes(106, ox - 300, ox + 400, 1); KIT.headlights(D, sc.prop.x + 18, 79.5, 1, 1, 130); });
      D.world({ rim: EP.RIM, blur: 6 }); D.rain(1.1, -0.3); D.vignette(0.6);
    };
    return [
      { start: 0, fadeIn: 0.3, cam: (t, st) => ({ x: lerp(-40, 120, smooth(t, 0, tDoor)), y: 50, z: 1.35 }), vcam: (t) => ({ x: kaos.rx.v - 10, y: 50, z: 1.6 }), draw: kitchen },
      { start: tDoor, cam: (t, st) => ({ x: 190, y: 52, z: lerp(1.6, 2.0, smooth(t, tDoor, tOut)) }), draw: kitchen },
      { start: tOut, cam: (t, st) => ({ x: lerp(ox - 120, ox, smooth(t, tOut, tScoot)), y: 52, z: 1.3 }), vcam: (t) => ({ x: lerp(ox - 120, ox, smooth(t, tOut, tScoot)), y: 52, z: 1.5 }), draw: outside },
      { start: tScoot, fadeOut: 0.3, cam: (t, st) => ({ x: Math.max(ox + 20, sc.prop.x - 10), y: 56, z: 1.55, shake: t > go ? 0.4 : 0 }), draw: outside },
    ];
  });

  CINE.scene("s10", (K) => {
    const tFish = K.at("Left through"), tTram = K.at("Under the old"), tStairs = K.at("Down the stairs"), tCan = K.at("You can ride"), tTruck = K.at("A truck spots"),
      tStraight = K.at("So you don't"), tAlley = K.at("Alley"), tGap = K.at("A gap between"), tFit = K.at("Behind you"), tCrash = K.at("does not fit"), D0 = K.dur;
    const V = 112, xs = (t) => t * V + (t > tCrash ? -(t - tCrash) * 20 : 0);
    const st0 = xs(tStairs + 0.4), st1 = xs(tStairs + 2.4), drop = 60;
    const groundAt = (x) => (x < st0 ? 106 : x > st1 ? 106 + drop : 106 + Math.floor(((x - st0) / (st1 - st0)) * 10) * (drop / 10));
    const sc = scooterOn(K, xs);
    sc.prop.bump = (t) => { const x = xs(t); return groundAt(x) - 106 + (x > st0 && x < st1 ? -Math.abs(Math.sin((x - st0) / (st1 - st0) * Math.PI * 10)) * 3 : 0); };
    const mira = CAST.make(K, "mira", { x: -10 }), kaos = CAST.make(K, "kaos", { x: 0 });
    CAST.ride(K, kaos, sc.state); CAST.ride(K, mira, sc.state, { back: true });
    K.tl.at(tStairs + 0.5, () => { kaos.expr = "shock"; mira.expr = "ohno"; }); K.tl.at(tCan + 0.6, () => { kaos.expr = "happy"; });
    K.tl.at(tTruck, () => { kaos.expr = "shock"; }); K.tl.at(tGap, () => { kaos.expr = "huh"; }); K.tl.at(tCrash + 0.8, () => { kaos.expr = "happy"; mira.expr = "happy"; });
    // the truck: appears at the canal, closes in, then hits the vans
    const vanX = xs(tCrash) + 40;
    const truck = K.w.prop(KIT.truck, { x: -9999, y: 106 + drop, z: 1, face: 1 });
    let crashed = false;
    K.every((t) => {
      if (t < tTruck - 0.5) return;
      const gap = t < tStraight ? lerp(320, 150, (t - tTruck + 0.5) / (tStraight - tTruck + 0.5)) : lerp(150, 70, clamp((t - tStraight) / (tFit - tStraight), 0, 1));
      if (!crashed) truck.x = Math.min(xs(t) - gap, vanX - 70);
      if (!crashed && t >= tCrash) { crashed = true; truck.rot = -0.08; K.w.shake = 6;
        for (let i = 0; i < 16; i++) { const d = K.w.prop((g, p) => { g.fillStyle = p.c; g.fillRect(-1.5, -1, 3, 2); }, { x: vanX - 20 + Math.random() * 30, y: 106 + drop - 30, r: 1, c: ["#d8d3c4", "#3f4a2c", "#9aa3b5", "#ffcf4a"][i % 4], z: 2 });
          d.state = "free"; d.vx = -40 + Math.random() * 160; d.vy = -60 - Math.random() * 120; d.vr = (Math.random() - 0.5) * 20; d.floorAt = () => 106 + drop; }
      }
      if (crashed) { truck.rot = lerp(truck.rot, -0.03, 0.02); if (Math.random() < 0.3) K.w.puff(vanX - 30 + Math.random() * 40, 106 + drop - 30 - Math.random() * 20, 0.5); }
    });
    K.sfx("scooter_rev", 0, { dur: D0, gain: 0.6 }); K.sfx("rain", 0, { dur: D0, gain: 0.5 }); K.sfx("splash", 0.4, { dur: tFish - 0.4, gain: 0.6 });
    K.sfx("whoosh", tFish, { gain: 0.5 }); K.sfx("whoosh", tTram, { gain: 0.5 }); K.sfx("stairs_bumps", tStairs + 0.4, { dur: 2.0, gain: 0.8 }); K.sfx("truck_chase", tTruck - 0.4, { dur: tCrash - tTruck + 0.4, gain: 0.8 });
    K.sfx("horn", tTruck + 0.8, { gain: 0.6 }); K.sfx("whoosh", tAlley, { gain: 0.6 }); K.sfx("whoosh", tAlley + 0.7, { gain: 0.6 }); K.sfx("crash", tCrash, { gain: 1 }); K.sfx("debris", tCrash + 0.2, { dur: 2, gain: 0.6 });
    // set pieces along the route
    const sets = (D, t) => {
      const y0 = groundAt(D.cam.x);
      EP.stormCity(D, t, { seed: 17, base: 106 });
      D.layer(1, (g) => {
        const v = D.view();
        // ground: street, then stairs, then the low road
        g.fillStyle = "#151a26"; g.beginPath(); g.moveTo(v.x0 - 10, 600);
        for (let x = Math.max(v.x0 - 10, -100); x <= v.x1 + 10; x += 2) g.lineTo(x, groundAt(x)); g.lineTo(v.x1 + 10, 600); g.closePath(); g.fill();
        g.fillStyle = "#2a3142"; for (let x = Math.floor(v.x0); x <= v.x1; x += 2) { const y = groundAt(x); g.fillRect(x, y, 2, 1.4); }
        // 1 flooded road
        if (v.x0 < xs(tFish) + 200) { g.fillStyle = "rgba(60,90,140,0.45)"; g.fillRect(v.x0 - 10, 101, Math.min(v.x1, xs(tFish) + 200) - v.x0 + 10, 6); D.layer(0.5, (g2) => { g2.fillStyle = "#0c0f18"; g2.fillRect(D.cam.x * 0.5 - 200, 50, 600, 6); for (let i = 0; i < 6; i++) g2.fillRect(D.cam.x * 0.5 - 180 + i * 110, 56, 6, 60); }, 0.5, 0.7); }
        for (let x = 200; x < xs(tFish); x += 170) KIT.lamp(g, D, x, 106, {});
        // 2 fish market
        for (let x = xs(tFish) + 40; x < xs(tTram); x += 95) KIT.stall(g, D, x, 106, { col: ["#2ec4b6", "#ff4d2e", "#ffc93c"][Math.floor(x / 95) % 3], t });
        // 3 tram line overhead
        if (v.x1 > xs(tTram) - 100 && v.x0 < xs(tStairs)) KIT.tramline(g, xs(tTram) - 60, xs(tStairs) + 40, 106);
        // 4 stair rails
        if (v.x1 > st0 && v.x0 < st1) { g.strokeStyle = "#3a4152"; g.lineWidth = 1.2; g.beginPath(); g.moveTo(st0, 76); g.lineTo(st1, 76 + drop); g.stroke(); for (let x = st0; x < st1; x += 16) { g.beginPath(); g.moveTo(x, groundAt(x) - 30); g.lineTo(x, groundAt(x)); g.stroke(); } }
        // 5 canal: water in front of the low road
        if (v.x1 > xs(tTruck) - 300) { g.strokeStyle = "#2a3142"; g.lineWidth = 1; for (let x = Math.max(v.x0, xs(tTruck) - 300); x < Math.min(v.x1, xs(tAlley)); x += 10) { g.beginPath(); g.moveTo(x, 106 + drop); g.lineTo(x, 106 + drop - 12); g.stroke(); } }
        // 6 alleys: brick walls behind
        if (v.x1 > xs(tAlley) - 50) { KIT.wall(g, xs(tAlley) - 50, xs(tGap), 106 + drop, 150, { col: "#2a2226" }); KIT.wall(g, xs(tAlley + 0.7) - 20, xs(tAlley + 0.7) + 40, 106 + drop, 160, { col: "#1c1619" }); }
        // 7 the back van
        g.save(); g.translate(vanX + 26, 106 + drop); KIT.van(g, { face: 1, col: "#c9c2b0", label: "FLOWERS" }); g.restore();
        if (truck.x > -9000) KIT.headlights(D, truck.x + 47, 106 + drop - 16, 1, crashed ? 0.4 : 1, 180);
        KIT.headlights(D, sc.prop.x + 18, sc.prop.y - 26.5, 1, 1, 120);
        // spray from the wheels in the flood
        if (sc.prop.x < xs(tFish) + 200) { const r = rngOf(Math.floor(t * 30)); g.fillStyle = "rgba(190,210,255,0.6)"; for (let i = 0; i < 22; i++) { const k = r(); g.beginPath(); g.arc(sc.prop.x - 18 - k * 30, 104 - Math.sin(k * Math.PI) * 14 - r() * 4, 0.7 + r(), 0, Math.PI * 2); g.fill(); } }
      });
      D.world({ rim: EP.RIM, blur: 6 });
      D.layer(1, (g) => {
        // 8 the front van: the scooter slips behind it, the truck does not
        g.save(); g.translate(vanX - 6, 106 + drop + 4); KIT.van(g, { face: 1, col: "#e3ddcc", label: "BAKERY" }); g.restore();
        if (sc.prop.x < xs(tFish) + 200) { g.fillStyle = "rgba(70,100,150,0.35)"; g.fillRect(D.view().x0, 102, xs(tFish) + 200 - D.view().x0, 5); }
        // canal water in the foreground
        if (D.view().x1 > xs(tTruck) - 300) KIT.water(g, D, 106 + drop + 14, t, { amp: 1.2 });
        // overhead tram line pillars pass in front, fast
      });
      D.layer(1.35, (g) => { if (t > tTram - 0.3 && t < tStairs + 0.3) for (let x = Math.floor(D.cam.x * 1.35 / 70) * 70 - 140; x < D.cam.x * 1.35 + 300; x += 70) { g.fillStyle = "#07090e"; g.fillRect(x, -80, 14, 260); } });
      D.rain(1.2, -0.5, undefined, 1.3);
      D.vignette(0.65);
    };
    const follow = (zz, dx = 24, extra = {}) => (t) => ({ x: sc.prop.x + dx, y: sc.prop.y - 44, z: zz, hand: 0.6, ...extra });
    return [
      { start: 0, cam: follow(0.95, 40), vcam: follow(1.2, 10), draw: sets },
      { start: tFish, cam: follow(1.4, 10), vcam: follow(1.5, 4), draw: sets },
      { start: tTram, cam: follow(1.1, 30), vcam: follow(1.3, 6), draw: sets },
      { start: tStairs, cam: (t) => ({ ...follow(1.3, 20)(t), shake: t > tStairs + 0.4 && t < tStairs + 2.4 ? 1.2 : 0 }), vcam: follow(1.4, 8), draw: sets },
      { start: tCan, cam: follow(1.9, 4), draw: sets },
      { start: tTruck, cam: (t) => ({ x: lerp(truck.x, sc.prop.x, 0.6) + 20, y: sc.prop.y - 46, z: 0.72, hand: 0.6 }), vcam: (t) => ({ x: lerp(truck.x, sc.prop.x, 0.75), y: sc.prop.y - 50, z: 0.9 }), draw: sets },
      { start: tStraight, cam: follow(1.6, 0, { shake: 0.5 }), draw: sets },
      { start: tAlley, cam: follow(1.25, 30, { shake: 0.6 }), vcam: follow(1.4, 8), draw: sets },
      { start: tGap, cam: (t) => ({ x: vanX - 30, y: 106 + drop - 46, z: 0.95, hand: 0.4, shake: K.w.shake * 0.6 }), vcam: () => ({ x: vanX - 20, y: 106 + drop - 50, z: 1.1 }), draw: sets },
      { start: tCrash + 1.6, fadeOut: 0.5, cam: (t, st) => ({ x: vanX + 40 + st * 30, y: 106 + drop - 50, z: 0.8 }), draw: sets },
    ];
  });

  CINE.scene("s11", (K) => {
    const tDoor = K.at("And at the door"), tBram = K.at("You know Bram"), tToast = K.at("cheese toastie"), tYou = K.at("He looks at you"), tMira = K.at("He looks at Mira"),
      tHead = K.at("He looks at the headlights"), tStudio = K.at("Studio's"), D0 = K.dur;
    // the climb (wide)
    const slope = (x) => 106 - clamp((x - 200) * 0.35, 0, 120);
    const climb = scooterOn(K, (t) => 60 + t * 60);
    climb.prop.bump = (t) => slope(60 + t * 60) - 106;
    K.every(() => { climb.prop.rot = climb.prop.x > 200 ? -0.33 : 0; climb.prop.lean = climb.prop.rot; });
    const mc = CAST.make(K, "mira", { x: 50 }), kc = CAST.make(K, "kaos", { x: 60, s: 1 });
    CAST.ride(K, kc, climb.state); CAST.ride(K, mc, climb.state, { back: true });
    // the door
    const dx = 5000;
    const bram = CAST.make(K, "bram", { x: dx + 60, face: -1, expr: "sleepy" });
    const mug = K.w.prop(KIT.mug, { z: 2 }); mug.attach(bram, "r", 0, 0, 0); bram.reach(K.tl, 0, 0.1, "r", [dx + 52, 66], -2);
    const arrive = scooterOn(K, (t) => dx - 200 + clamp((t - tDoor + 0.4) / 1.6, 0, 1) * 150 * (1 - 0.3 * clamp((t - tDoor + 0.4) / 1.6, 0, 1)));
    const m2 = CAST.make(K, "mira", { x: dx - 210 }), k2 = CAST.make(K, "kaos", { x: dx - 200 });
    const stop = tDoor + 1.4;
    CAST.ride(K, k2, () => (K.w.time < stop + 0.6 ? arrive.state() : null)); CAST.ride(K, m2, () => (K.w.time < stop + 0.8 ? arrive.state() : null), { back: true });
    k2.walk(K.tl, stop + 1.0, 1.0, dx); m2.walk(K.tl, stop + 1.3, 1.0, dx - 30);
    K.tl.at(tDoor + 1.0, () => { bram.expr = "huh"; });
    bram.to(K.tl, tYou, 0.3, { look: [dx, 36] }); bram.to(K.tl, tMira, 0.3, { look: [dx - 30, 40] }); bram.to(K.tl, tHead, 0.4, { look: [dx - 400, 90] });
    K.tl.at(tHead + 0.4, () => { bram.expr = "neutral"; });
    K.talk(bram, tStudio, K.end("four minutes"));
    bram.reach(K.tl, tStudio, 0.4, "l", [dx + 70, 50], -4);
    k2.walk(K.tl, D0 - 1.6, 1.2, dx + 110); m2.walk(K.tl, D0 - 1.3, 1.2, dx + 100);
    // trucks on the hill road below
    const trucks = [0, 1].map((i) => K.w.prop(KIT.truck, { x: 9000 + i * -130, y: 0, z: 1, face: 1, rot: -0.3 }));
    K.every((t) => trucks.forEach((tr, i) => { tr.x = 9000 - i * 140 + Math.max(0, t - tHead + 0.5) * 30; tr.y = 106 - (tr.x - 9000) * 0.3; }));
    K.sfx("wind", 0, { dur: D0, gain: 0.5 }); K.sfx("rain", 0, { dur: D0, gain: 0.5 }); K.sfx("scooter", 0, { dur: tDoor + 1.4, gain: 0.5 }); K.sfx("thunder", 1.4, { gain: 0.7 });
    K.sfx("door_creak", tDoor - 0.2, { gain: 0.5 }); K.sfx("memory_whoosh", tToast - 0.2, { gain: 0.5 }); K.sfx("truck", tHead, { dur: D0 - tHead, gain: 0.5 }); K.sfx("footsteps_run", D0 - 1.6, { dur: 1.6, gain: 0.5 });
    const flash = EP.lightningAt([1.2]);
    const studioDoor = (D, t) => {
      EP.stormCity(D, t, { seed: 19 });
      D.layer(1, (g) => {
        g.fillStyle = "#121722"; g.fillRect(dx - 400, 106, 800, 400);
        g.fillStyle = "#1d2330"; g.fillRect(dx - 40, -60, 300, 166); g.fillStyle = "#151a25"; g.fillRect(dx - 44, -64, 308, 6);
        for (let i = 0; i < 3; i++) { g.fillStyle = "#ffcf7a"; g.fillRect(dx + 100 + i * 40, -40, 22, 18); D.glowAt(dx + 111 + i * 40, -31, 30, "#ffb64a", 0.25); }
        KIT.door(g, dx + 70, 106, { open: 0.8, col: "#4a5563", lit: "#ffdfa0" }); D.glowAt(dx + 70, 70, 70, "#ffc070", 0.45);
        g.fillStyle = "#2a2f3c"; g.beginPath(); g.roundRect(dx + 40, -2, 60, 12, 2); g.fill(); g.fillStyle = "#c6f432"; g.font = '6px "Bagel Fat One"'; g.fillText("MBC  STUDIOS", dx + 46, 6);
        D.beam(dx + 70, -6, Math.PI / 2, 0.5, 120, "#ffd08a", 0.25);
      });
      D.world({ rim: EP.WARM_RIM, blur: 5 }); D.rain(1, -0.3); D.vignette(0.6);
    };
    return [
      { start: 0, cam: (t) => ({ x: Math.min(climb.prop.x + 160, 420), y: -20, z: 0.42 }), vcam: (t) => ({ x: Math.min(climb.prop.x + 80, 420), y: -20, z: 0.5 }),
        draw: (D, t) => {
          const f = flash(t);
          EP.stormCity(D, t, { seed: 19, flash: f, boltX: 200, boltSeed: 3 });
          D.layer(1, (g) => { g.fillStyle = "#0b0e16"; g.beginPath(); g.moveTo(-600, 600); g.lineTo(-600, 106); for (let x = -600; x < 2000; x += 5) g.lineTo(x, slope(x)); g.lineTo(2000, 600); g.closePath(); g.fill(); KIT.tower(g, D, 540, slope(540) - 4, 300, { t, lit: 1 }); KIT.headlights(D, climb.prop.x + 18, climb.prop.y - 26, 1, 1, 80); });
          D.world({ rim: EP.RIM, blur: 4 }); D.rain(1.1, -0.35); D.flash(f * 0.25); D.vignette(0.6);
          D.stamp(["BROADCAST TOWER, ASTER HILL", "02:51"], 0.6, 3.6);
        } },
      { start: tDoor, cam: (t, st) => ({ x: dx + lerp(-20, 30, smooth(t, tDoor, tYou)), y: 52, z: 1.35 }), vcam: (t) => ({ x: dx + 20, y: 52, z: 1.5 }),
        draw: (D, t) => { studioDoor(D, t); D.stamp(["BRAM", "night technician"], tDoor + 1.6, 3.2); } },
      { start: tToast + 0.2, grain: 0.1, cam: () => ({ x: 0, y: 0, z: 1 }),
        draw: (D, t, st) => D.screen((g, W, H) => {
          g.fillStyle = "#141414"; g.fillRect(0, 0, W, H); const cw = W * (D.vertical ? 0.86 : 0.6), ch = H * (D.vertical ? 0.4 : 0.66), x = (W - cw) / 2, y = (H - ch) / 2 + H * 0.04;
          g.fillStyle = "#ffe7b0"; g.beginPath(); g.roundRect(x, y, cw, ch, 40); g.fill();
          g.fillStyle = "#141414"; g.textAlign = "center"; g.font = `${D.vertical ? 70 : 64}px "Bagel Fat One"`; g.fillText("3x a week, 4 a.m.", W / 2, y - 30);
          const cx = W / 2, cy = y + ch * 0.55, s = ch / 60; g.save(); g.translate(cx, cy); g.rotate(Math.sin(st * 3) * 0.06); g.scale(s, s);
          g.fillStyle = "#e2a64a"; g.strokeStyle = "#141414"; g.lineWidth = 1.4; g.beginPath(); g.roundRect(-20, -14, 40, 28, 6); g.fill(); g.stroke();
          g.fillStyle = "#ffd23f"; g.beginPath(); g.moveTo(-20, 2); for (let i = 0; i <= 8; i++) g.lineTo(-20 + i * 5, 2 + (i % 2 ? 5 : 0)); g.lineTo(20, 0); g.fill(); g.strokeStyle = "#b5782e"; g.beginPath(); g.moveTo(-14, -14); g.lineTo(-4, 14); g.moveTo(0, -14); g.lineTo(10, 14); g.stroke();
          for (let i = -1; i <= 1; i++) { g.strokeStyle = "rgba(20,20,20,0.5)"; g.lineWidth = 1; g.beginPath(); g.moveTo(i * 9, -20); g.bezierCurveTo(i * 9 + 4, -26, i * 9 - 4, -30, i * 9, -36 - Math.sin(st * 4 + i) * 2); g.stroke(); }
          g.restore(); g.textAlign = "left";
        }) },
      { start: tYou, cam: (t) => ({ x: dx + 40, y: 44, z: 2.4 }), draw: studioDoor },
      { start: tHead + 0.2, cam: (t) => ({ x: 9040, y: 70, z: 0.9 }),
        draw: (D, t) => {
          EP.stormCity(D, t, { seed: 23 });
          D.layer(1, (g) => { g.fillStyle = "#0b0e16"; g.beginPath(); g.moveTo(8600, 600); for (let x = 8600; x < 9600; x += 5) g.lineTo(x, 106 - (x - 9000) * 0.3 + 4); g.lineTo(9600, 600); g.closePath(); g.fill(); });
          D.layer(1, (g) => trucks.forEach((tr) => { g.save(); g.translate(tr.x, tr.y); g.rotate(-0.29); KIT.truck(g, { face: 1 }); g.restore(); KIT.headlights(D, tr.x + 44, tr.y - 30, 1, 1, 150); }));
          D.rain(1, -0.3); D.vignette(0.65);
        } },
      { start: tStudio, fadeOut: 0.3, cam: (t, st) => ({ x: dx + 50, y: 48, z: lerp(1.8, 1.4, smooth(t, tStudio, D0)) }), draw: studioDoor },
    ];
  });

  CINE.scene("s12", (K) => {
    const tLive = K.at("You are live"), tSpeech = K.at("You don't have a speech"), tHi = K.at("Hi"), tTonight = K.at("Tonight, because"), tHome = K.at("And she is coming home"),
      tOrder = K.at("So here's my only order"), tSold = K.at("Soldiers"), tBreath = K.at("You take a breath"), tLights = K.at("turn your lights on"), D0 = K.dur;
    const kaos = CAST.make(K, "kaos", { x: 0, face: 1 }); kaos.look.x.snap(120); kaos.look.y.snap(40);
    kaos.free.l = kaos.free.r = false; kaos.hand.l.x.snap(-6); kaos.hand.l.y.snap(80); kaos.hand.r.x.snap(10); kaos.hand.r.y.snap(80);
    const mira = CAST.make(K, "mira", { x: -110, face: 1 }); const bram = CAST.make(K, "bram", { x: -150, face: 1 });
    K.talk(kaos, tHi, K.end("going to be signed")); K.talk(kaos, K.at("And if you're watching"), D0);
    K.tl.at(tHi, () => { kaos.expr = "happy"; }); K.tl.at(tTonight, () => { kaos.expr = "neutral"; });
    kaos.reach(K.tl, tOrder, 0.4, "r", [16, 62], -4); kaos.reach(K.tl, tOrder + 2.2, 0.5, "r", [10, 80], -2);
    kaos.to(K.tl, tBreath, 0.8, { lean: 0.06 }); K.tl.at(tLights, () => {});
    const tally = (t) => (t > tLive - 0.6 ? 1 : 0);
    // soldiers at the foot of the tower (exterior set)
    const sx = 9000, sold = [0, 1, 2, 3].map((i) => { const m = CAST.make(K, "soldier", { x: sx + i * 34, face: i % 2 ? -1 : 1, expr: "huh" }); const ph = K.w.prop(KIT.phoneHand, { z: 2, glow: "#cfe3ff" }); ph.attach(m, "r", 0, 0, 0); m.reach(K.tl, 0, 0.1, "r", [sx + i * 34 + (i % 2 ? -8 : 8), 56], -2); m.look.y.snap(60); m.look.x.snap(sx + i * 34 + (i % 2 ? -8 : 8)); return m; });
    K.sfx("studio_hum", 0, { dur: D0, gain: 0.35 }); K.sfx("switch", tLive - 0.6, { gain: 0.8 }); K.sfx("tv_static", tLive, { dur: tSpeech - tLive, gain: 0.3 }); K.sfx("rain", tSold - 0.2, { dur: tBreath - tSold + 0.3, gain: 0.6 });
    K.sfx("heartbeat", tBreath, { dur: D0 - tBreath, gain: 0.35 });
    const studio = (D, t) => {
      D.sky([[0, "#08090c"], [1, "#111318"]]);
      D.layer(1, (g) => {
        KIT.room(g, D, { x0: -400, x1: 400, wall: "#16181f", wall2: "#0d0e12", trim: "#22252e", floorTop: "#1a1b20", floorBot: "#0a0a0c", panel: false });
        g.fillStyle = "#1c2030"; g.fillRect(-90, -40, 180, 110); g.fillStyle = "#0f1a2e"; g.fillRect(-84, -34, 168, 98);
        g.fillStyle = "rgba(77,141,255,0.25)"; g.font = '14px "Bagel Fat One"'; g.textAlign = "center"; g.fillText("MEROVIA", 0, 10); g.font = '7px "Bagel Fat One"'; g.fillText("NATIONAL BROADCAST", 0, 22); g.textAlign = "left";
        KIT.onAir(g, D, -140, -30, tally(t)); KIT.studioCam(g, D, 120, 106, { tally: tally(t), face: -1 });
        KIT.spotlight(g, D, -60, -70, 0, 50, 1); KIT.spotlight(g, D, 70, -70, 0, 50, 0.8, "#cfe0ff");
      });
      D.world({ rim: "rgba(255,240,210,0.9)", blur: 6 });
      D.layer(1, (g) => {   // the news desk: a solid front panel with the brand stripe
        g.fillStyle = "#e9e4d6"; g.beginPath(); g.roundRect(-40, 76, 80, 4, 1.5); g.fill(); g.strokeStyle = "#141414"; g.lineWidth = 1.2; g.stroke();
        g.fillStyle = "#23262e"; g.beginPath(); g.moveTo(-36, 80); g.lineTo(36, 80); g.lineTo(32, 106); g.lineTo(-32, 106); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = "#c6f432"; g.fillRect(-34, 88, 68, 3); g.fillStyle = "#ff4d2e"; g.fillRect(-34, 92, 68, 1.4);
        g.save(); g.translate(-18, 76); KIT.pizzaBox(g, { w: K.w, steam: 0 }); g.restore(); g.save(); g.translate(14, 76); KIT.mic(g); g.restore(); D.glowAt(0, 78, 40, "#fff2d6", 0.25); });
      D.vignette(0.75);
    };
    return [
      { start: 0, fadeIn: 0.4, cam: (t, st) => ({ x: 112, y: 46, z: 3.2 }), draw: studio },
      { start: tLive, cam: (t, st) => ({ x: 4000 + st * 8, y: 20, z: 0.9 }),
        draw: (D, t) => {   // the country watching: a block of flats, every window a television
          EP.stormCity(D, t, { seed: 29 });
          D.layer(1, (g) => { g.fillStyle = "#151926"; g.fillRect(3800, -80, 400, 190); const r = rngOf(4);
            for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) { const wx = 3820 + j * 62, wy = -64 + i * 44; const fl = 0.6 + 0.4 * noise1(t * 6 + i * 3 + j, 2); g.fillStyle = `rgba(120,170,255,${0.35 + 0.35 * fl})`; g.fillRect(wx, wy, 44, 30); D.glowAt(wx + 22, wy + 15, 30, "#7fb0ff", 0.2 * fl); KIT.crowd(g, wx + 6, wx + 38, wy + 30, 1 + Math.floor(r() * 3), i * 10 + j, { color: "#0a0d16", s: 0.3, t }); } });
          D.rain(0.9, -0.3); D.vignette(0.6);
        } },
      { start: tSpeech, cam: (t, st) => ({ x: lerp(-20, 0, smooth(t, tSpeech, tHi)), y: 46, z: 1.05 }), vcam: () => ({ x: -20, y: 46, z: 1.3 }), draw: studio },
      { start: tHi, cam: (t) => ({ x: 4, y: 46, z: lerp(1.7, 2.1, smooth(t, tHi, tTonight)) }), draw: studio },
      { start: tTonight, cam: (t) => ({ x: 4, y: 42, z: lerp(2.1, 2.7, smooth(t, tTonight, tOrder)) }), draw: studio },
      { start: tOrder, cam: (t) => ({ x: 4, y: 40, z: 3.0 }), draw: studio },
      { start: tSold, cam: (t, st) => ({ x: sx + 50, y: 52, z: lerp(1.3, 1.5, smooth(t, tSold, tBreath)) }),
        draw: (D, t) => { EP.stormCity(D, t, { seed: 31 }); D.layer(1, (g) => { KIT.road(g, D, { markings: false }); g.save(); g.translate(sx - 120, 106); KIT.truck(g, { face: 1 }); g.restore(); KIT.headlights(D, sx - 73, 90, 1, 1, 160); sold.forEach((m) => D.glowAt(m.handPos("r").x, m.handPos("r").y - 6, 16, "#bcd8ff", 0.6)); });
          D.world({ rim: EP.RIM, blur: 6 }); D.rain(1, -0.3); D.vignette(0.6); } },
      { start: tBreath, cam: (t) => ({ x: 4, y: 38, z: lerp(3.0, 3.8, smooth(t, tBreath, D0)) }), draw: (D, t) => { studio(D, t); const k = t > tLights ? 0.15 * Math.max(0, Math.sin((t - tLights) * 30)) : 0; D.flash(k, "#fff2d0"); } },
    ];
  });

  CINE.scene("s13", (K) => {
    const tOne = K.at("And then one window"), tStreet = K.at("Then a street"), tHill = K.at("Then a whole hill"), tAll = K.at("until the whole city"), tBase = K.at("At the bottom"),
      tPhones = K.at("watching it on their phones"), tLower = K.at("lowers his rifle"), tNext = K.at("Then the next"), tGen = K.at("General Draycott"), D0 = K.dur;
    const ON = (start, t) => clamp((t - start) / 0.35, 0, 1);
    // the lighting order: hero window, the street at mid distance, the hill, then everything
    let T = 0;
    const lit = (x, y, k, layer) => {
      let at;
      if (layer === "mid") at = Math.abs(y - 46) < 14 ? tStreet + Math.abs(x - 70) / 160 + k * 0.4 : tAll + k * 2.2 + Math.abs(x) / 600;
      else if (layer === "far") at = tAll + 0.6 + k * 2.4 + Math.abs(x) / 500;
      else at = tHill + Math.abs(x - 150) / 140 + k * 0.6;
      return ON(at, T) * 0.95;
    };
    // soldiers and the general (tower base set)
    const bx = 9000;
    const sold = [0, 1, 2, 3, 4].map((i) => { const m = CAST.make(K, "soldier", { x: bx + i * 30, face: -1 }); const rf = K.w.prop(KIT.rifle, { z: 2 }); rf.attach(m, "r", 0, 0, -0.5); m.reach(K.tl, 0, 0.1, "r", [bx + i * 30 - 9, 62], -2); m.reach(K.tl, 0, 0.1, "l", [bx + i * 30 - 14, 56], -2); m.look.x.snap(bx - 100); return { m, rf }; });
    const gen = CAST.make(K, "draycott", { x: bx - 70, face: 1 });
    sold.forEach(({ m, rf }, i) => {
      const tt = i === 0 ? tLower : tNext + (i - 1) * 0.55;
      m.reach(K.tl, tt, 0.9, "r", [m.rx.t - 4, 90], 4, ease.io); m.reach(K.tl, tt, 0.9, "l", [m.rx.t - 2, 86], 4); K.tl.at(tt, () => rf.attach(m, "r", 0, 0, 1.2)); m.to(K.tl, tt, 0.6, { look: [m.rx.t - 30, 100], tilt: 0.1 });
      K.tl.at(tPhones, () => { m.expr = "huh"; });
    });
    K.talk(gen, tGen, D0, (t) => Math.max(0, noise1(t * 8, 4) * 1.4));
    K.tl.at(tGen, () => { gen.expr = "ohno"; }); gen.reach(K.tl, tGen + 0.3, 0.4, "r", [bx - 40, 40], -6); gen.relax(K.tl, tGen + 1.4, "r"); gen.reach(K.tl, tGen + 2.0, 0.4, "r", [bx - 44, 44], -6);
    K.tl.at(tGen + 0.8, () => sold.forEach(({ m }, i) => { m.face = 1; m.walk(K.tl, tGen + 0.8 + i * 0.2, 2.4, bx + 260 + i * 30); }));
    K.sfx("rain", 0, { dur: D0, gain: 0.55 }); K.sfx("switch", tOne + 0.05, { gain: 0.6 }); K.sfx("switches", tStreet, { dur: tBase - tStreet, gain: 0.5 }); K.sfx("rifle_lower", tLower + 0.4, { gain: 0.6 });
    K.sfx("rifle_lower", tNext + 0.4, { gain: 0.5 }); K.sfx("rifle_lower", tNext + 1.0, { gain: 0.5 }); K.sfx("footsteps_boots", tGen + 0.8, { dur: 2.6, gain: 0.5 });
    const city = (D, t) => {
      T = t;
      EP.stormCity(D, t, { seed: 41, lit, skyTop: "#05070e", skyBot: t > tAll ? "#2a2a3a" : "#1b2337" });
      D.layer(0.6, (g) => {   // the hill of houses
        KIT.hill(g, D, { x0: -800, x1: 1200, y: 112, peakX: 160, peakH: 70, width: 260, color: "#0b0e17" });
        const r = rngOf(8);
        for (let i = 0; i < 70; i++) { const x = -120 + r() * 560, d = (x - 160) / 260, top = 112 - 70 * Math.exp(-d * d * 2.2), y = top + 4 + r() * (112 - top); const k = r();
          g.fillStyle = "#121621"; g.fillRect(x - 6, y - 8, 12, 8); g.beginPath(); g.moveTo(x - 7, y - 8); g.lineTo(x, y - 13); g.lineTo(x + 7, y - 8); g.fill();
          const l = lit(x, y, k, "hill"); if (l > 0) { g.fillStyle = `rgba(255,207,122,${l})`; g.fillRect(x - 3, y - 6, 3, 3); D.glowAt(x - 1.5, y - 4.5, 7, "#ffb64a", 0.35 * l); } }
      }, 0.6, 0.85);
      D.layer(1, (g) => {   // the hero block: the first window
        g.fillStyle = "#121620"; g.fillRect(-40, -20, 90, 130);
        for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const wx = -30 + j * 28, wy = -8 + i * 28; const first = i === 1 && j === 1; const l = first ? ON(tOne, t) : ON(tStreet + 0.5 + (i * 3 + j) * 0.18, t);
          g.fillStyle = "#0b0e16"; g.fillRect(wx, wy, 16, 18); if (l > 0) { g.fillStyle = `rgba(255,214,140,${l})`; g.fillRect(wx, wy, 16, 18); D.glowAt(wx + 8, wy + 9, 30, "#ffb64a", 0.4 * l); if (first) KIT.crowd(g, wx + 3, wx + 13, wy + 18, 2, 3, { color: "#3a2a1a", s: 0.18, t }); } }
      });
      if (t > tAll) D.layer(0.3, () => D.glowAt(D.cam.x * 0.3, 120, 600, "#ffb347", 0.35 * clamp((t - tAll) / 3, 0, 1)), 0.3, 0.6);
      D.rain(0.9, -0.25); D.vignette(0.55);
    };
    const base = (D, t) => {
      T = t + 100;
      EP.stormCity(D, t, { seed: 43, lit: () => 0.9 });
      D.layer(1, (g) => { KIT.road(g, D, { markings: false }); g.save(); g.translate(bx - 170, 106); KIT.truck(g, { face: 1 }); g.restore(); KIT.headlights(D, bx - 123, 90, 1, 1, 200); KIT.tower(g, D, bx + 200, 106, 260, { t, lit: 1 }); });
      D.world({ rim: EP.RIM, blur: 6 });
      D.layer(1, () => sold.forEach(({ m }) => { if (t > tPhones && t < tLower) D.glowAt(m.pose.head.x - 4, m.pose.head.y + 14, 12, "#bcd8ff", 0.5); }));
      D.rain(1, -0.3); D.vignette(0.6);
    };
    return [
      { start: 0, fadeIn: 0.5, cam: (t) => ({ x: lerp(0, 4, smooth(t, 0, tOne)), y: 30, z: 4.2 - smooth(t, tOne + 0.6, tStreet) * 1.2 }), vcam: (t) => ({ x: 4, y: 30, z: 4.0 }), draw: city },
      { start: tStreet, cam: (t) => ({ x: lerp(4, 80, smooth(t, tStreet, tAll)), y: lerp(30, 0, smooth(t, tStreet, tAll + 2)), z: lerp(2.6, 0.5, ease.io(clamp((t - tStreet) / (tAll + 2 - tStreet), 0, 1))) }),
        vcam: (t) => ({ x: lerp(4, 80, smooth(t, tStreet, tAll)), y: lerp(30, -10, smooth(t, tStreet, tAll + 2)), z: lerp(2.6, 0.6, ease.io(clamp((t - tStreet) / (tAll + 2 - tStreet), 0, 1))) }), draw: city },
      { start: tBase, cam: (t) => ({ x: bx + 40, y: 54, z: 1.2 }), vcam: () => ({ x: bx + 50, y: 54, z: 1.4 }), draw: base },
      { start: tLower, cam: (t) => ({ x: bx + 8, y: 52, z: 2.2 }), draw: base },
      { start: tNext, cam: (t) => ({ x: bx + 60, y: 52, z: 1.4 }), draw: base },
      { start: tGen, fadeOut: 0.5, cam: (t) => ({ x: lerp(bx - 70, bx + 20, smooth(t, tGen, D0)), y: lerp(44, 30, smooth(t, tGen, D0)), z: lerp(2.4, 0.9, smooth(t, tGen + 1, D0)) }), draw: base },
    ];
  });
})();
