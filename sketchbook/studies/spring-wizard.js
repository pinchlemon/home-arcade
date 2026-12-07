// Study: Spring wizard. How things move and feel, made with springs (kit/spring.js): the wizard's turning, its hood
// and tassels, the camera, and a meadow of plants that lean away as you brush past and spring back.
// Each look is a different feel: the same three numbers (speed, settle, kick) set four ways. A dashes, B hops.
SKETCH.study({
  id: 'spring-wizard',
  shelves: ['wizard', 'spring'],
  name: 'Spring wizard',
  actName: 'Dash',
  idea: 'Everything that moves is a spring. Same wizard, four feels: swap them and dash about.',
  looks: [
    { name: 'Settled', how: 'Springs that overshoot a little and settle: tassels and hood swing once or twice, plants sway back, the camera just follows.',
      recipe: { 'stage.outline': 0.02, 'stage.sky': 5, 'spring.tasselF': 2.5, 'spring.tasselZ': 0.35, 'spring.hoodF': 1.8, 'spring.hoodZ': 0.3, 'spring.turnF': 3, 'spring.turnZ': 0.7 } },
    { name: 'Floaty', how: 'Slow springs (under 1 Hz) with little damping: everything drifts behind you like it is underwater, the camera too.',
      recipe: { 'stage.outline': 0.02, 'stage.sky': 4, 'spring.tasselF': 0.8, 'spring.tasselZ': 0.2, 'spring.hoodF': 0.6, 'spring.hoodZ': 0.2, 'spring.turnF': 1.1, 'spring.turnZ': 0.5,
        'spring.cameraF': 0.45, 'spring.cameraZ': 0.7, 'spring.plantF': 0.7, 'spring.plantZ': 0.15, 'wizard.snap': 4, 'wizard.swingMax': 110 } },
    { name: 'Snappy', how: 'Fast springs with kick over 1: they jump past the target at the start, then snap back. Cartoony and punchy.',
      recipe: { 'stage.outline': 0.03, 'stage.sky': 1, 'stage.bands': 2, 'spring.tasselF': 5, 'spring.tasselZ': 0.3, 'spring.tasselR': 2, 'spring.hoodF': 4, 'spring.hoodZ': 0.3, 'spring.hoodR': 2,
        'spring.turnF': 6, 'spring.turnZ': 0.45, 'spring.turnR': 2.5, 'spring.cameraF': 2.5, 'spring.cameraZ': 0.6, 'spring.cameraR': 1.5, 'spring.plantF': 5, 'spring.plantZ': 0.3, 'spring.plantR': 2, 'wizard.snap': 20, 'wizard.bounce': 2 } },
    { name: 'Wind-up', how: 'Kick below 0: every spring first moves the wrong way, then goes. That is anticipation, the animator\'s trick, done with maths.',
      recipe: { 'stage.outline': 0.02, 'stage.sky': 2, 'spring.tasselR': -1, 'spring.hoodR': -1, 'spring.turnF': 2, 'spring.turnZ': 0.8, 'spring.turnR': -1.5, 'spring.cameraR': -0.5, 'spring.plantR': -1.25, 'spring.plantZ': 0.4 } }
  ],
  build(kit) {
    const T = kit.THREE, scene = kit.scene, M = KIT.mesh, R = 8;
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const ground = M(new T.CircleGeometry(R + 0.5, 48), 0x5e8a4e, { outline: false }); ground.rotation.x = -Math.PI / 2; scene.add(ground);
    const edge = M(new T.RingGeometry(R + 0.5, R + 2.5, 48), 0x3f6136, { outline: false }); edge.rotation.x = -Math.PI / 2; edge.position.y = -0.01; scene.add(edge);
    const solids = [];
    // rocks
    [[-4, -3, 0.9], [4.5, -2, 0.7], [1.5, 5, 0.6], [-5.5, 3.5, 0.5]].forEach(([x, z, r]) => {
      const rock = M(new T.DodecahedronGeometry(r, 0), 0x9a958c, { flat: true }); rock.position.set(x, r * 0.55, z); rock.rotation.set(rnd(), rnd() * 6, rnd()); scene.add(rock);
      solids.push({ x, z, r: r * 0.9 });
    });
    // plants: tufts and flowers, each on its own spring
    const plants = [], COLS = [0x7fc35b, 0x9bd16a, 0x5fa64a], PETALS = [0xff4fd8, 0xffd23f, 0xffffff, 0xff7a3a];
    for (let i = 0; i < 70; i++) {
      const a = rnd() * Math.PI * 2, d = 1.2 + Math.sqrt(rnd()) * (R - 1.6), x = Math.sin(a) * d, z = Math.cos(a) * d;
      if (solids.some(s => Math.hypot(x - s.x, z - s.z) < s.r + 0.4)) continue;
      const g = new T.Group(); g.position.set(x, 0, z); scene.add(g);
      const h = 0.35 + rnd() * 0.5;
      if (rnd() < 0.35) {   // a flower: stem and head
        const stem = M(new T.CylinderGeometry(0.02, 0.03, h * 1.4, 4), 0x4f8a3a, { outline: false }); stem.position.y = h * 0.7; g.add(stem);
        const head = M(new T.IcosahedronGeometry(0.1 + rnd() * 0.05, 0), PETALS[i % PETALS.length], { flat: true }); head.position.y = h * 1.4; g.add(head);
      } else {
        const tuft = M(new T.ConeGeometry(0.12 + rnd() * 0.1, h, 5), COLS[i % 3], { flat: true }); tuft.position.y = h / 2; g.add(tuft);
      }
      plants.push({ g, x, z, s: new KIT.Spring(2, [0, 0]) });
    }
    // the wizard
    const W = KIT.wizard(scene, { x: 0, z: 0, yaw: Math.PI });
    kit.follow(W.root);
    const block = (p, r) => {
      const d = Math.hypot(p.x, p.z), lim = R - r; if (d > lim) { p.x *= lim / d; p.z *= lim / d; }
      for (const s of solids) { const dx = p.x - s.x, dz = p.z - s.z, dd = Math.hypot(dx, dz), m = s.r + r; if (dd < m && dd > 1e-4) { p.x = s.x + dx / dd * m; p.z = s.z + dz / dd * m; } }
    };
    let dashT = 0;
    return {
      frame(dt, input, camYaw) {
        W.update(dt, input, camYaw);
        if (dashT > 0) dashT -= dt;
        block(W.pos, W.radius); W.root.position.x = W.pos.x; W.root.position.z = W.pos.z;
        // plants lean away from the wizard (harder the faster it goes), on their springs
        const [f, z, r] = KIT.spring('plant'), sp = Math.hypot(W.vel.x, W.vel.z), reach = 0.9 + Math.min(0.6, sp * 0.08);
        for (const p of plants) {
          const dx = p.x - W.pos.x, dz = p.z - W.pos.z, d = Math.hypot(dx, dz);
          let tx = 0, tz = 0;
          if (d < reach && d > 1e-3) { const k = (1 - d / reach) * (0.6 + Math.min(1, sp / 5)) * 0.9; tx = (dx / d) * k; tz = (dz / d) * k; }
          const y = p.s.step(dt, [tx, tz], f, z, r);
          p.g.rotation.set(y[1], 0, -y[0]);
        }
      },
      act() {   // A: a dash forward, so the springs have something to chase
        if (dashT > 0) return;
        dashT = 0.35; W.vel.x += Math.sin(W.yaw) * 11; W.vel.z += Math.cos(W.yaw) * 11; W.squash = -0.3; kit.shake(0.08);
      },
      hop() { W.hop(); }
    };
  }
});
