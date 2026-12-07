// Study: Look swap. One wizard, one little courtyard, one ball to kick. The same scene in four looks, so you can see
// what each recipe changes. L1/R1 (or the arrows at the top) swap the look; A kicks; B hops.
// A study is: one character, one small space, one interaction, one idea. See sketchbook/README.md.
SKETCH.study({
  id: 'look-swap',
  shelves: ['wizard', 'spring'],
  name: 'Look swap',
  actName: 'Kick',
  idea: 'Same wizard, same courtyard, four looks. Swap and watch what each recipe changes.',
  looks: [
    { name: 'Toon + bloom', how: 'Three toon bands, a thin ink hull, lanterns brighter than white and a bloom pass that only catches them.',
      recipe: { 'stage.shade': 0, 'stage.bands': 3, 'stage.outline': 0.015, 'stage.sky': 1, 'glow.bloom': 1.2, 'glow.threshold': 0.9, 'glow.radius': 0.5, 'tone.sat': 0.25 } },
    { name: 'PS1 wobble', how: '240 lines, corners snapped to a coarse grid and shimmering, soft Gouraud-style light, 15-bit colour with dither, black fog.',
      recipe: { 'stage.res': 3, 'stage.shade': 2, 'stage.sky': 3, 'ps1.snap': 1, 'ps1.wobble': 0.4, 'ps1.depth': 1, 'ps1.fog': 0.55, 'view.fov': 60 } },
    { name: 'Grainy lens', how: '360 lines, a long lens, blur at the top and bottom (tilt-shift), colour fringes, heavy grain and dark corners.',
      recipe: { 'stage.res': 2, 'stage.shade': 2, 'stage.sky': 4, 'view.fov': 24, 'view.dist': 16, 'glow.tilt': 1.4, 'glow.focus': 0.45, 'look.split': 0.8, 'screen.grain': 0.55, 'screen.vignette': 0.7, 'tone.con': 0.2, 'tone.sat': -0.25 } },
    { name: '2-colour ink', how: 'Two toon bands, a thick black hull, then the picture cut to two colours (paper and ink) with ink edges that boil and a paper fibre.',
      recipe: { 'stage.shade': 0, 'stage.bands': 2, 'stage.outline': 0.04, 'stage.sky': 2, 'stage.lights': 1, 'stage.twos': 12, 'ink.n': 2, 'ink.pal': 0, 'wizard.robe': 3, 'tone.bri': 0.2, 'tone.con': 0.3, 'ink.edge': 1.25, 'ink.boil': 0.6, 'ink.paper': 0.6 } }
  ],
  build(kit) {
    const T = kit.THREE, scene = kit.scene, M = KIT.mesh;
    const R = 7;   // the courtyard's radius
    // ---- the space: a round yard, a low broken wall, pillars, crates, a tree, two lanterns
    const ground = M(new T.CircleGeometry(R + 0.6, 40), 0x6f6253, { outline: false }); ground.rotation.x = -Math.PI / 2; scene.add(ground);
    const path = M(new T.RingGeometry(2.2, 3.1, 40), 0x948268, { outline: false }); path.rotation.x = -Math.PI / 2; path.position.y = 0.005; scene.add(path);
    const solids = [];   // circles that block: { x, z, r }
    for (let i = 0; i < 22; i++) {
      if (i % 7 === 3) continue;   // gaps in the wall
      const a = (i / 22) * Math.PI * 2, h = 0.5 + ((i * 37) % 5) * 0.12;
      const b = M(new T.BoxGeometry(1.7, h, 0.5), 0x9c8f86); b.position.set(Math.sin(a) * (R + 0.3), h / 2, Math.cos(a) * (R + 0.3)); b.rotation.y = a; scene.add(b);
    }
    [[-3.6, -2.4], [3.8, -1.6], [-2.6, 3.9]].forEach(([x, z], i) => {
      const h = 2.6 - i * 0.5, p = M(new T.CylinderGeometry(0.35, 0.42, h, 8), 0xbcae96, { flat: true }); p.position.set(x, h / 2, z); scene.add(p);
      const cap = M(new T.BoxGeometry(1, 0.25, 1), 0x958a76); cap.position.set(x, h + 0.12, z); scene.add(cap);
      solids.push({ x, z, r: 0.5 });
    });
    [[4.2, 3.2, 0.3], [4.9, 2.3, -0.2], [4.5, 2.75, 0.8]].forEach(([x, z, a], i) => {
      const s = i === 2 ? 0.6 : 0.8, c = M(new T.BoxGeometry(s, s, s), 0xb7743a); c.position.set(x, i === 2 ? 0.8 + s / 2 : s / 2, z); if (i === 2) c.position.set(4.55, 0.8 + s / 2, 2.75); c.rotation.y = a; scene.add(c);
      if (i < 2) solids.push({ x, z, r: 0.55 });
    });
    const trunk = M(new T.CylinderGeometry(0.18, 0.28, 1.6, 6), 0x5a3d2b, { flat: true }); trunk.position.set(-4.4, 0.8, 1.2); scene.add(trunk);
    [[0, 2.1, 0, 1.2], [0.4, 2.8, 0.2, 0.85], [-0.3, 3.3, -0.1, 0.6]].forEach(([x, y, z, r]) => { const l = M(new T.IcosahedronGeometry(r, 0), 0x4f8a4a, { flat: true }); l.position.set(-4.4 + x, y, 1.2 + z); scene.add(l); });
    solids.push({ x: -4.4, z: 1.2, r: 0.45 });
    const lanterns = [];
    [[1.6, -4.6], [-1.2, 5.1]].forEach(([x, z]) => {
      const post = M(new T.CylinderGeometry(0.06, 0.06, 1.5, 5), 0x2a2433); post.position.set(x, 0.75, z); scene.add(post);
      const glow = M(new T.OctahedronGeometry(0.22, 0), 0xffc35a, { glow: 2.2, outline: false }); glow.position.set(x, 1.65, z); scene.add(glow);
      const light = new T.PointLight(0xffb84a, 0.7, 6); light.position.set(x, 1.6, z); scene.add(light);
      lanterns.push({ glow, light, base: 2.2 }); solids.push({ x, z, r: 0.2 });
    });
    // ---- the ball
    const ballR = 0.32, ball = M(new T.IcosahedronGeometry(ballR, 1), 0xff4fd8, { flat: true });
    ball.position.set(1.5, ballR, 1.2); scene.add(ball);
    const bv = new T.Vector3(), spinAxis = new T.Vector3();
    // ---- the wizard
    const W = KIT.wizard(scene, { x: 0, z: 2.5, yaw: Math.PI });
    kit.follow(W.root);
    const block = (p, r) => {   // keep a thing inside the yard and out of the solids
      const d = Math.hypot(p.x, p.z), lim = R - r; if (d > lim) { p.x *= lim / d; p.z *= lim / d; }
      for (const s of solids) { const dx = p.x - s.x, dz = p.z - s.z, dd = Math.hypot(dx, dz), m = s.r + r; if (dd < m && dd > 1e-4) { p.x = s.x + dx / dd * m; p.z = s.z + dz / dd * m; } }
    };
    let flash = 0;
    return {
      frame(dt, input, camYaw) {
        W.update(dt, input, camYaw);
        block(W.pos, W.radius); W.root.position.x = W.pos.x; W.root.position.z = W.pos.z;
        // ball: gravity, bounce, rolling friction, walls and solids
        bv.y -= 18 * dt; ball.position.addScaledVector(bv, dt);
        if (ball.position.y < ballR) { ball.position.y = ballR; if (bv.y < -1.5) { bv.y *= -0.55; } else bv.y = 0; bv.x *= 0.92; bv.z *= 0.92; }
        bv.x *= Math.exp(-0.8 * dt); bv.z *= Math.exp(-0.8 * dt);
        const bp = ball.position, before = { x: bp.x, z: bp.z }; block(bp, ballR);
        if (Math.abs(bp.x - before.x) + Math.abs(bp.z - before.z) > 1e-4) {   // hit a wall: bounce off it
          const nx = bp.x - before.x, nz = bp.z - before.z, nl = Math.hypot(nx, nz), d = (bv.x * nx + bv.z * nz) / nl;
          if (d < 0) { bv.x -= 1.7 * d * nx / nl; bv.z -= 1.7 * d * nz / nl; }
        }
        // the wizard nudges it walking into it
        const dx = bp.x - W.pos.x, dz = bp.z - W.pos.z, dd = Math.hypot(dx, dz);
        if (dd < W.radius + ballR && bp.y < 0.9) { bv.x += dx / dd * 3 * dt * 20; bv.z += dz / dd * 3 * dt * 20; bp.x = W.pos.x + dx / dd * (W.radius + ballR); bp.z = W.pos.z + dz / dd * (W.radius + ballR); }
        const sp = Math.hypot(bv.x, bv.z); if (sp > 0.01) { spinAxis.set(bv.z, 0, -bv.x).normalize(); ball.rotateOnWorldAxis(spinAxis, sp * dt / ballR); }
        // lanterns flicker; a kicked ball that hits one makes it flare
        flash = Math.max(0, flash - dt * 2);
        const t = performance.now() / 1000;
        lanterns.forEach((L, i) => {
          const f = 1 + Math.sin(t * 9 + i * 2) * 0.06 + Math.sin(t * 23 + i) * 0.04;
          if (Math.hypot(bp.x - L.light.position.x, bp.z - L.light.position.z) < 0.6 && sp > 3) flash = 1;
          L.glow.material.color.copy(L.glow.userData.col).multiplyScalar(L.base * f * (1 + flash)); L.light.intensity = 0.7 * f * (1 + flash * 2);
        });
      },
      act() {   // A: kick the ball if it's at your feet
        W.act();
        const fx = Math.sin(W.yaw), fz = Math.cos(W.yaw), bp = ball.position;
        const dx = bp.x - W.pos.x, dz = bp.z - W.pos.z, dd = Math.hypot(dx, dz);
        if (dd < 1.4 && (dx * fx + dz * fz) / (dd || 1) > 0.2 && bp.y < 1.2) { bv.set(fx * 9, 5, fz * 9); kit.shake(0.15); }
      },
      hop() { W.hop(); }
    };
  }
});
