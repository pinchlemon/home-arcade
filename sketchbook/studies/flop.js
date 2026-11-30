// Study: Flop. Floppy physics wizards (kit/flop.js): you and a few others in a padded yard with crates and beach balls.
// Bump into them, dive at them (A) to knock them over, jump (B). Everything is points, sticks and muscles pulling
// toward a walking pose, so the look is all in how hard the muscles pull.
SKETCH.study({
  id: 'flop',
  name: 'Flop',
  actName: 'Dive',
  hopName: 'Jump',
  idea: 'Bean wizards held up only by muscles pulling toward a pose. Turn the muscles down and everyone goes floppy.',
  looks: [
    { name: 'Jelly beans', how: 'Muscles at 0.6 and balance 0.7: they walk, but wobble, stumble when bumped and fall flat when dived at. Bright beans, soft toon, a thin outline.',
      recipe: { 'stage.outline': 0.015, 'stage.sky': 4, 'stage.bands': 3, 'tone.sat': 0.2, 'view.dist': 6.5 } },
    { name: 'Wet noodle', how: 'Weak muscles (0.3), little balance and rubbery limbs (Stretch 0.5): every step is a near fall.',
      recipe: { 'stage.outline': 0.015, 'stage.sky': 5, 'flop.muscle': 0.3, 'flop.balance': 0.3, 'flop.stretch': 0.5, 'flop.stepRate': 2.8, 'flop.clumsy': 0.5, 'flop.hat': 0.1, 'view.dist': 6.5 } },
    { name: 'Moon', how: 'A third of the weight: slow arcs, long jumps, falls that take forever. Black sky, one hard light.',
      recipe: { 'stage.sky': 3, 'stage.lights': 1, 'flop.weight': 0.35, 'flop.jump': 4, 'flop.stepRate': 1.4, 'flop.speed': 1.8, 'flop.getUp': 2.5, 'view.dist': 7 } },
    { name: 'Wind-up toys', how: 'Full muscle and balance, short quick steps, no clumsiness, held on twos and cut to three riso colours: tin toys.',
      recipe: { 'stage.outline': 0.025, 'stage.sky': 2, 'stage.twos': 12, 'flop.muscle': 1, 'flop.balance': 1, 'flop.stride': 0.22, 'flop.stepRate': 4.5, 'flop.clumsy': 0, 'flop.hat': 0.8,
        'ink.n': 3, 'ink.pal': 1, 'ink.paper': 0.4, 'view.dist': 6.5 } }
  ],
  build(kit) {
    const T = kit.THREE, scene = kit.scene, M = KIT.mesh, R = 9;
    const ground = M(new T.CircleGeometry(R + 0.6, 48), 0x86b86a, { outline: false }); ground.rotation.x = -Math.PI / 2; scene.add(ground);
    const ring = M(new T.TorusGeometry(R + 0.35, 0.35, 8, 48), 0xff8a5a); ring.rotation.x = Math.PI / 2; ring.position.y = 0.3; scene.add(ring);   // a padded wall
    const out = M(new T.RingGeometry(R + 0.6, R + 4, 48), 0x5f8a4e, { outline: false }); out.rotation.x = -Math.PI / 2; out.position.y = -0.01; scene.add(out);
    const boxes = [];
    [[-3.5, -2, 1.2, 0.9, 1.2], [3, 3.5, 1, 0.6, 2.2], [4.5, -3, 0.8, 1.4, 0.8]].forEach(([x, z, w, h, d]) => {
      const b = M(new T.BoxGeometry(w, h, d), 0xc8874a); b.position.set(x, h / 2, z); scene.add(b);
      boxes.push({ min: new T.Vector3(x - w / 2, 0, z - d / 2), max: new T.Vector3(x + w / 2, h, z + d / 2) });
    });
    const balls = [[1.5, 2], [-2, 3], [0, -4]].map(([x, z], i) => {
      const r = 0.45, m = M(new T.SphereGeometry(r, 16, 12), [0xffd23f, 0x4d9cff, 0xff4fd8][i]); scene.add(m);
      const p = new T.Vector3(x, r, z); return { p, q: p.clone(), r, m };
    });
    const walls = (p, r) => { const d = Math.hypot(p.x, p.z), lim = R - r; if (d > lim) { p.x *= lim / d; p.z *= lim / d; } };
    const world = { walls, boxes, balls };
    const you = KIT.flop(scene, { x: 0, z: 0, colour: LAB.get('flop.colour') });
    kit.follow(you.target);
    let others = [];
    const all = () => [you, ...others];
    function crowd(n) {   // others come and go with the Others knob
      while (others.length < n) { const a = others.length * 2.1 + 1, o = KIT.flop(scene, { x: Math.sin(a) * 5, z: Math.cos(a) * 5, yaw: a + Math.PI, colour: 1 + (others.length % 6) });
        o.brain = { t: 0, x: 0, z: 0 }; others.push(o); }
      others.forEach((o, i) => { const on = i < n; o.off = !on; for (const m of [...o.balls, ...o.tubes, ...o.hatM, o.brim, o.face, ...o.eyes]) { m.visible = on; if (m.userData.hull) m.userData.hull.visible = on && LAB.get('stage.outline') > 0; } });
    }
    crowd(LAB.get('flop.crowd'));
    return {
      frame(dt, input, camYaw) {
        crowd(LAB.get('flop.crowd'));
        you.colour = LAB.get('flop.colour');
        const c = Math.cos(camYaw), s = Math.sin(camYaw);
        you.input.x = input.x * c + input.z * s; you.input.z = -input.x * s + input.z * c;
        // the others wander, and now and then dive at you when you're close
        const live = all().filter(F => !F.off);
        for (const o of others) {
          if (o.off) continue;
          const b = o.brain; b.t -= dt;
          if (b.t <= 0) { b.t = 1 + Math.random() * 2.5; const a = Math.random() * 6.28, d = Math.random() * (R - 2); b.x = Math.sin(a) * d; b.z = Math.cos(a) * d; b.idle = Math.random() < 0.25; }
          const dx = b.x - o.root.x, dz = b.z - o.root.z, dd = Math.hypot(dx, dz);
          o.input.x = b.idle || dd < 0.5 ? 0 : (dx / dd) * 0.6; o.input.z = b.idle || dd < 0.5 ? 0 : (dz / dd) * 0.6;
          const yx = you.root.x - o.root.x, yz = you.root.z - o.root.z, yd = Math.hypot(yx, yz);
          if (yd < 1.4 && yd > 0.4 && Math.random() < dt * 0.35) { o.heading = Math.atan2(yx, yz); o.dive(); }
        }
        KIT.flopStep(dt, live, world);
        KIT.flopDraw(live);
        for (const B of balls) B.m.position.copy(B.p);
      },
      act() { you.dive(); kit.shake(0.06); },
      hop() { you.jump(); }
    };
  }
});
