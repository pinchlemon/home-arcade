// Study: Chain creature. A creature whose whole body is a chain that follows its head (kit/creature.js): a snake,
// a salamander that walks on legs that step by themselves, a long noodle, a centipede in ink. Steer the head, eat the
// glowing bugs to grow longer. A lunges, B rears up.
SKETCH.study({
  id: 'chain-creature',
  shelves: ['creature'],
  name: 'Chain creature',
  actName: 'Lunge',
  hopName: 'Rear',
  idea: 'A body that is only a chain following its head. Steer it, eat bugs, grow. Swap creatures.',
  looks: [
    { name: 'Snake', how: '30 joints, no legs; the head wiggles side to side as it goes and the chain turns that into a slither. Bands every few joints.',
      recipe: { 'stage.outline': 0.02, 'stage.sky': 5, 'creature.length': 30, 'creature.wiggle': 0.5, 'creature.wiggleHz': 1.4, 'creature.skin': 0, 'creature.pattern': 4, 'view.dist': 7 } },
    { name: 'Salamander', how: 'A big head, thin neck, fat belly and long tail (the Shape), two pairs of legs that each step when their foot falls behind, a small wiggle.',
      recipe: { 'stage.outline': 0.02, 'stage.sky': 1, 'creature.shape': 1, 'creature.legs': 2, 'creature.legLen': 0.55, 'creature.length': 26, 'creature.width': 0.32, 'creature.bend': 24, 'creature.wiggle': 0.25, 'creature.wiggleHz': 1.8,
        'creature.speed': 2.5, 'creature.skin': 1, 'creature.pattern': 3, 'view.dist': 6 } },
    { name: 'Noodle', how: '60 joints close together that may bend a lot: it piles up and coils. Toxic stripes on a black sky, fading into fog.',
      recipe: { 'stage.sky': 3, 'ps1.fog': 0.5, 'tone.sat': 0.4, 'view.dist': 9, 'creature.length': 60, 'creature.spacing': 0.12, 'creature.bend': 60, 'creature.width': 0.14, 'creature.speed': 4, 'creature.wiggle': 0.8, 'creature.wiggleHz': 2,
        'creature.skin': 5, 'creature.pattern': 1 } },
    { name: 'Ink centipede', how: 'Three pairs of short legs on a segmented body, then the picture cut to paper and ink, held on twos, lines boiling.',
      recipe: { 'stage.outline': 0.03, 'stage.sky': 2, 'stage.twos': 12, 'stage.bands': 2, 'creature.shape': 3, 'creature.legs': 3, 'creature.legLen': 0.35, 'creature.step': 0.22, 'creature.length': 22,
        'creature.width': 0.22, 'creature.wiggle': 0.15, 'creature.skin': 3, 'creature.pattern': 4, 'view.dist': 5.5, 'ink.n': 2, 'ink.edge': 1, 'ink.boil': 0.5, 'ink.paper': 0.5, 'tone.bri': 0.15 } }
  ],
  build(kit) {
    const T = kit.THREE, scene = kit.scene, M = KIT.mesh, R = 9;
    let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const ground = M(new T.CircleGeometry(R + 0.5, 48), 0xc9b48a, { outline: false }); ground.rotation.x = -Math.PI / 2; scene.add(ground);
    const pond = M(new T.CircleGeometry(2.2, 32), 0x3f7ea0, { outline: false }); pond.rotation.x = -Math.PI / 2; pond.position.set(3.5, 0.004, -3); scene.add(pond);
    const rim = M(new T.RingGeometry(R + 0.5, R + 3, 48), 0x8f7a58, { outline: false }); rim.rotation.x = -Math.PI / 2; rim.position.y = -0.01; scene.add(rim);
    const solids = [];
    [[-4, 2, 0.8], [-1.5, -5, 0.6], [5, 4, 0.9], [-6, -3, 0.5], [1, 3.5, 0.4]].forEach(([x, z, r]) => {
      const rock = M(new T.DodecahedronGeometry(r, 0), 0x8a8379, { flat: true }); rock.position.set(x, r * 0.5, z); rock.rotation.set(rnd(), rnd() * 6, rnd()); scene.add(rock);
      solids.push({ x, z, r: r * 0.9 });
    });
    const C = KIT.creature(scene, { x: 0, z: -2, yaw: 0 });
    kit.follow(C.target);
    C.block = (p, r) => {
      const d = Math.hypot(p.x, p.z), lim = R - r; if (d > lim) { p.x *= lim / d; p.z *= lim / d; }
      for (const s of solids) { const dx = p.x - s.x, dz = p.z - s.z, dd = Math.hypot(dx, dz), m = s.r + r; if (dd < m && dd > 1e-4) { p.x = s.x + dx / dd * m; p.z = s.z + dz / dd * m; } }
    };
    // bugs: glowing, hopping, wandering; eat one and grow a joint
    const bugs = [];
    const spot = (b) => { do { const a = rnd() * Math.PI * 2, d = 1 + rnd() * (R - 2); b.x = Math.sin(a) * d; b.z = Math.cos(a) * d; } while (solids.some(s => Math.hypot(b.x - s.x, b.z - s.z) < s.r + 0.4)); b.pop = 0; };
    for (let i = 0; i < 9; i++) {
      const m = M(new T.OctahedronGeometry(0.17, 0), [0xffd23f, 0xff4fd8, 0x7dff6a][i % 3], { glow: 1.6, outline: false }); scene.add(m);
      const b = { m, a: rnd() * 6, t: rnd() * 3 }; spot(b); bugs.push(b);
    }
    return {
      frame(dt, input, camYaw) {
        C.update(dt, input, camYaw);
        const now = performance.now() / 1000, h = C.head, reach = C.radius(0) + 0.3;
        for (const b of bugs) {
          b.a += (rnd() - 0.5) * dt * 3; b.x += Math.sin(b.a) * dt * 0.4; b.z += Math.cos(b.a) * dt * 0.4;
          if (Math.hypot(b.x, b.z) > R - 1) b.a += Math.PI;
          b.pop = Math.min(1, b.pop + dt * 3);
          b.m.position.set(b.x, 0.15 + Math.abs(Math.sin(now * 5 + b.t)) * 0.25, b.z); b.m.rotation.y = now * 2 + b.t; b.m.scale.setScalar(b.pop);
          if (Math.hypot(b.x - h.x, b.z - h.z) < reach && C.lift < 0.3) { C.grow(); spot(b); kit.shake(0.05); }
        }
      },
      act() { C.lunge(); },
      hop() { C.rear(); }
    };
  }
});
