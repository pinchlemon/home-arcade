// Ingredient: Flop. A floppy physics character, in the spirit of Gang Beasts and Human Fall Flat ("active ragdoll").
//   The body is 11 points (head, chest, pelvis, elbows, hands, knees, feet) joined by sticks, moved by Verlet
//   integration: gravity, the ground, walls, boxes, balls and other flops push it about.
//   Muscles are "virtual forces": every point is pulled toward where a walking pose wants it (a pose built around an
//   invisible root that the stick moves, with a walk cycle for the feet and swinging hands). Muscle is how hard; at 0
//   it is a limp ragdoll. Balance is how hard the chest and head are held over the hips. Stretch below 1 makes the
//   sticks rubbery.
//   Knocked hard enough (or diving), it goes limp, falls, and gets up after Get up seconds.
//   Its hat is a little Verlet chain with its own stiffness.
// KIT.flop(scene, { x, z, colour }) -> F; each frame KIT.flopStep(dt, flops, world) moves them all (world: { walls(p, r),
// boxes: [{ min, max }], balls: [{ p, prev, r }] }). F.input = { x, z } (world direction), F.jump(), F.dive().
(() => {
  const game = LAB.game, T = game.THREE;
  const v = (id, d) => LAB.get(id) ?? d;
  // the pose, facing +z with +x on its left: [name, x, y, z, radius]
  const PTS = [['head', 0, 1.42, 0, 0.21], ['chest', 0, 1.08, 0, 0.25], ['pelvis', 0, 0.68, 0, 0.24], ['lElbow', 0.3, 0.98, 0, 0.08], ['lHand', 0.36, 0.74, 0.06, 0.1],
    ['rElbow', -0.3, 0.98, 0, 0.08], ['rHand', -0.36, 0.74, 0.06, 0.1], ['lKnee', 0.13, 0.38, 0.05, 0.1], ['lFoot', 0.13, 0.11, 0, 0.12], ['rKnee', -0.13, 0.38, 0.05, 0.1], ['rFoot', -0.13, 0.11, 0, 0.12]];
  const IX = Object.fromEntries(PTS.map((p, i) => [p[0], i]));
  // sticks: bones, and a few hidden braces that keep the body from folding up
  const STICKS = [['head', 'chest'], ['chest', 'pelvis'], ['chest', 'lElbow'], ['lElbow', 'lHand'], ['chest', 'rElbow'], ['rElbow', 'rHand'], ['pelvis', 'lKnee'], ['lKnee', 'lFoot'],
    ['pelvis', 'rKnee'], ['rKnee', 'rFoot'], ['head', 'pelvis', 1], ['lKnee', 'rKnee', 1], ['lElbow', 'rElbow', 1], ['lElbow', 'pelvis', 1], ['rElbow', 'pelvis', 1]];
  const DRAW = [['chest', 'pelvis', 0.25], ['chest', 'lElbow', 0.075], ['lElbow', 'lHand', 0.07], ['chest', 'rElbow', 0.075], ['rElbow', 'rHand', 0.07], ['pelvis', 'lKnee', 0.095], ['lKnee', 'lFoot', 0.09],
    ['pelvis', 'rKnee', 0.095], ['rKnee', 'rFoot', 0.09]];
  const COLOURS = [['VIOLET', 0x6a4cff], ['RED', 0xd8413a], ['MOSS', 0x5f8a3a], ['GOLD', 0xe8b64a], ['PINK', 0xff4fd8], ['SKY', 0x4d9cff], ['BONE', 0xe8dfc8]];
  const Y = new T.Vector3(0, 1, 0), tmp = new T.Vector3(), tmp2 = new T.Vector3();
  const cyl = new T.CylinderGeometry(1, 1, 1, 10, 1, true).translate(0, 0.5, 0);
  function place(m, a, b, r) { tmp.subVectors(b, a); const L = tmp.length(); if (L < 1e-5) return; m.position.copy(a); m.quaternion.setFromUnitVectors(Y, tmp.multiplyScalar(1 / L)); m.scale.set(r, L, r); }

  KIT.flop = (scene, at = {}) => {
    const s = v('flop.size', 1), h0 = at.yaw || 0;
    const F = { root: new T.Vector3(at.x || 0, 0, at.z || 0), rv: new T.Vector3(), heading: h0, phase: 0, downT: 0, rise: 1, input: { x: 0, z: 0 }, hit: 0, colour: at.colour ?? 0,
      p: [], q: [], r: [], len: [], hat: [], hatQ: [], parts: {}, target: new T.Object3D(), isFlop: true };
    const f = new T.Vector3(Math.sin(h0), 0, Math.cos(h0)), sd = new T.Vector3(Math.cos(h0), 0, -Math.sin(h0));
    for (const [, x, y, z, r] of PTS) { const w = F.root.clone().addScaledVector(sd, x * s).addScaledVector(Y, y * s).addScaledVector(f, z * s); F.p.push(w); F.q.push(w.clone()); F.r.push(r * s); }
    for (const [a, b] of STICKS) F.len.push(F.p[IX[a]].distanceTo(F.p[IX[b]]));
    for (let i = 0; i < 4; i++) { const w = F.p[0].clone(); w.y += 0.18 * s + i * 0.16 * s; F.hat.push(w); F.hatQ.push(w.clone()); }
    // drawing: spheres at the points, tubes between them, a face, eyes and a hat
    const M = KIT.mesh, robe = () => COLOURS[F.colour % COLOURS.length][1];
    F.balls = PTS.map(([n], i) => { const m = M(new T.SphereGeometry(1, 14, 10), robe()); m.scale.setScalar(F.r[i]); scene.add(m); return m; });
    F.tubes = DRAW.map(() => { const m = M(cyl, robe()); scene.add(m); return m; });
    F.face = M(new T.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), 0x000000, { glow: 1, outline: false }); scene.add(F.face);
    F.eyes = [0, 1].map(() => { const e = M(new T.SphereGeometry(1, 8, 6), 0xfff2c0, { glow: 1.3, outline: false }); scene.add(e); return e; });
    F.hatM = [0, 1, 2].map((i) => { const m = M(new T.CylinderGeometry(0.12 - i * 0.04, 0.16 - i * 0.04, 1, 10).translate(0, 0.5, 0), robe()); scene.add(m); return m; });
    F.brim = M(new T.CylinderGeometry(0.28, 0.28, 0.03, 16), robe()); scene.add(F.brim);
    KIT.refreshHulls();
    F.jump = () => { const fy = Math.min(F.p[IX.lFoot].y, F.p[IX.rFoot].y); if (F.downT > 0 || fy > 0.25 * s) return; const vj = v('flop.jump', 5.5) / 120;
      for (let i = 0; i < F.p.length; i++) F.q[i].y = F.p[i].y - vj; };
    F.dive = () => { if (F.downT > 0) return; const fw = new T.Vector3(Math.sin(F.heading), 0, Math.cos(F.heading)), k = 7 / 120;
      for (const n of ['head', 'chest', 'lHand', 'rHand']) { const i = IX[n]; F.q[i].addScaledVector(fw, -k); F.q[i].y -= 2 / 120; }
      F.downT = v('flop.getUp', 1.4) * 0.8; F.diving = 0.5; };
    (KIT.flops = KIT.flops || []).push(F);
    return F;
  };

  // the pose's target for each point, around the root (with the walk cycle)
  const targets = (F, out) => {
    const s = v('flop.size', 1), sp = Math.hypot(F.rv.x, F.rv.z), top = v('flop.speed', 2.5), k = Math.min(1, sp / Math.max(0.5, top));
    const stride = v('flop.stride', 0.45) * k, ph = F.phase, f = tmp.set(Math.sin(F.heading), 0, Math.cos(F.heading)), sd = tmp2.set(Math.cos(F.heading), 0, -Math.sin(F.heading));
    const at = (i, x, y, z) => out[i].copy(F.root).addScaledVector(sd, x * s).addScaledVector(Y, y * s).addScaledVector(f, z * s);
    const sn = Math.sin(ph), lift = 0.22 * k;
    for (let i = 0; i < PTS.length; i++) at(i, PTS[i][1], PTS[i][2], PTS[i][3]);
    at(IX.pelvis, 0, 0.68 + 0.03 * Math.abs(Math.sin(ph * 2)) * k, 0);
    at(IX.chest, 0, 1.08, 0.12 * k); at(IX.head, 0, 1.42, 0.16 * k);
    at(IX.lFoot, 0.13, 0.11 + Math.max(0, Math.cos(ph)) * lift, stride * sn); at(IX.rFoot, -0.13, 0.11 + Math.max(0, -Math.cos(ph)) * lift, -stride * sn);
    at(IX.lKnee, 0.13, 0.4, 0.12 + stride * sn * 0.5); at(IX.rKnee, -0.13, 0.4, 0.12 - stride * sn * 0.5);
    at(IX.lHand, 0.36, 0.76, 0.06 - stride * sn * 0.7); at(IX.rHand, -0.36, 0.76, 0.06 + stride * sn * 0.7);
  };
  const TGT = PTS.map(() => new T.Vector3());
  // how hard each point is pulled to its target (times Muscle; chest and head also times Balance)
  const PULL = { head: [14, 1], chest: [14, 1], pelvis: [12, 0], lElbow: [3, 0], rElbow: [3, 0], lHand: [6, 0], rHand: [6, 0], lKnee: [4, 0], rKnee: [4, 0], lFoot: [16, 0], rFoot: [16, 0] };
  const STEP = 1 / 120;
  let acc = 0;
  KIT.flopStep = (dt, flops, world = {}) => {
    acc = Math.min(acc + dt, 0.1);
    const g = -18 * v('flop.weight', 1), muscle = v('flop.muscle', 0.6), bal = v('flop.balance', 0.7), stretch = v('flop.stretch', 1), clumsy = v('flop.clumsy', 0.2), top = v('flop.speed', 2.5);
    // the roots move with the input (once a frame)
    for (const F of flops) {
      F.downT -= dt; if (F.diving) F.diving -= dt;
      const down = F.downT > 0, pel = F.p[IX.pelvis];
      if (down) { F.rise = 0; F.root.x += (pel.x - F.root.x) * 0.3; F.root.z += (pel.z - F.root.z) * 0.3; F.rv.multiplyScalar(0.8); }
      else {
        F.rise = Math.min(1, F.rise + dt / 0.6);   // muscles come back over 0.6 s
        const k = 1 - Math.exp(-6 * dt); F.rv.x += (F.input.x * top - F.rv.x) * k; F.rv.z += (F.input.z * top - F.rv.z) * k;
        F.root.addScaledVector(F.rv, dt);
        // a leash: the root can't run off without the body (into a wall, say)
        const dx = F.root.x - pel.x, dz = F.root.z - pel.z, d = Math.hypot(dx, dz); if (d > 0.6) { F.root.x = pel.x + dx / d * 0.6; F.root.z = pel.z + dz / d * 0.6; }
        if (Math.hypot(F.input.x, F.input.z) > 0.15) { let a = Math.atan2(F.input.x, F.input.z) - F.heading; a = Math.atan2(Math.sin(a), Math.cos(a)); F.heading += a * (1 - Math.exp(-8 * dt)); }
        const spd = Math.hypot(F.rv.x, F.rv.z); F.phase += dt * v('flop.stepRate', 2.2) * Math.PI * 2 * Math.min(1.3, spd / Math.max(0.5, top));
        // knocked over: leaning over more than about 60 degrees, or hit hard; not while still getting up
        const hd = F.p[IX.head], lean = (hd.y - pel.y) / (hd.distanceTo(pel) || 1);
        if (F.rise >= 1 && (lean < 0.5 || F.hit > 0.22)) F.downT = v('flop.getUp', 1.4);
        // clumsiness: a little shove now and then
        if (Math.random() < clumsy * dt * 1.5) { const a = Math.random() * 6.28, c = F.q[IX.chest]; c.x -= Math.sin(a) * 0.012 * clumsy; c.z -= Math.cos(a) * 0.012 * clumsy; }
      }
      F.hit = 0;
    }
    while (acc >= STEP) {
      acc -= STEP;
      for (const F of flops) {
        // lying there: almost no muscle; getting up: the muscles come back, helped at first (or weak ones never would)
        const m = F.downT > 0 ? muscle * 0.03 : muscle * F.rise + (1 - F.rise) * 0.8;
        targets(F, TGT);
        for (let i = 0; i < F.p.length; i++) {
          const p = F.p[i], q = F.q[i], vx = (p.x - q.x) * 0.995, vy = (p.y - q.y) * 0.995, vz = (p.z - q.z) * 0.995;
          q.copy(p); p.x += vx; p.y += vy + g * STEP * STEP; p.z += vz;
          const [k, b] = PULL[PTS[i][0]], kk = 1 - Math.exp(-k * m * (b ? bal : 1) * STEP);
          p.lerp(TGT[i], kk);
        }
        // the hat: a chain standing up from the head, on its own stiffness
        const hs = v('flop.hat', 0.3), s = v('flop.size', 1), up = tmp.subVectors(F.p[IX.head], F.p[IX.chest]).normalize();
        F.hat[0].copy(F.p[IX.head]).addScaledVector(up, 0.17 * s); F.hatQ[0].copy(F.hat[0]);
        for (let i = 1; i < F.hat.length; i++) { const p = F.hat[i], q = F.hatQ[i], vx = (p.x - q.x) * 0.98, vy = (p.y - q.y) * 0.98, vz = (p.z - q.z) * 0.98; q.copy(p); p.x += vx; p.y += vy + g * 0.3 * STEP * STEP; p.z += vz;
          p.lerp(tmp2.copy(F.hat[i - 1]).addScaledVector(up, 0.16 * s), 1 - Math.exp(-40 * hs * STEP)); }
      }
      // constraints, a few rounds
      for (let it = 0; it < 4; it++) {
        for (const F of flops) {
          STICKS.forEach(([a, b, brace], j) => {
            const A = F.p[IX[a]], B = F.p[IX[b]], d = tmp.subVectors(B, A), L = d.length() || 1e-6, want = F.len[j], k = (brace ? 0.35 : stretch) * 0.5 * (L - want) / L;
            A.addScaledVector(d, k); B.addScaledVector(d, -k);
          });
          for (let i = 1; i < F.hat.length; i++) { const A = F.hat[i - 1], B = F.hat[i], d = tmp.subVectors(B, A), L = d.length() || 1e-6; B.addScaledVector(d, -(L - 0.16 * v('flop.size', 1)) / L); }
          for (let i = 0; i < F.p.length; i++) collide(F.p[i], F.q[i], F.r[i], world, PTS[i][0].endsWith('Foot') ? 0.6 : 0.25);
          for (let i = 1; i < F.hat.length; i++) collide(F.hat[i], F.hatQ[i], 0.05, world, 0.2);
        }
        // flops push each other (and count how hard they were pushed: hard enough knocks them over)
        for (let a = 0; a < flops.length; a++) for (let b = a + 1; b < flops.length; b++) bump(flops[a], flops[b]);
        for (const B of world.balls || []) for (const F of flops) for (let i = 0; i < F.p.length; i++) {
          const d = tmp.subVectors(B.p, F.p[i]), L = d.length(), m = B.r + F.r[i]; if (L < m && L > 1e-6) { const k = (m - L) / L; B.p.addScaledVector(d, k * 0.7); F.p[i].addScaledVector(d, -k * 0.3); }
        }
      }
      for (const B of world.balls || []) { const vx = (B.p.x - B.q.x) * 0.998, vy = B.p.y - B.q.y, vz = (B.p.z - B.q.z) * 0.998; B.q.copy(B.p); B.p.x += vx; B.p.y += vy + g * 0.6 * STEP * STEP; B.p.z += vz; collide(B.p, B.q, B.r, world, 0.02, 0.7); }
    }
  };
  function bump(A, B) {
    if (Math.abs(A.p[IX.pelvis].x - B.p[IX.pelvis].x) > 2 || Math.abs(A.p[IX.pelvis].z - B.p[IX.pelvis].z) > 2) return;
    for (let i = 0; i < A.p.length; i++) for (let j = 0; j < B.p.length; j++) {
      const d = tmp.subVectors(B.p[j], A.p[i]), L = d.length(), m = A.r[i] + B.r[j];
      if (L < m && L > 1e-6) {
        const k = 0.5 * (m - L) / L; A.p[i].addScaledVector(d, -k); B.p[j].addScaledVector(d, k);
        const push = (m - L) * (A.diving > 0 || B.diving > 0 ? 3 : 1); if (A.diving > 0) B.hit += push; else if (B.diving > 0) A.hit += push; else { A.hit += push * 0.3; B.hit += push * 0.3; }
      }
    }
  }
  // a point against the ground, the walls and boxes; fr: friction on the ground, bounce for balls
  function collide(p, q, r, world, fr, bounce = 0) {
    if (p.y < r) { const vy = p.y - q.y; p.y = r; if (bounce && vy < -0.002) q.y = p.y + vy * bounce; else q.y = p.y; q.x += (p.x - q.x) * fr; q.z += (p.z - q.z) * fr; }
    if (world.walls) world.walls(p, r);
    for (const b of world.boxes || []) {
      const cx = Math.max(b.min.x, Math.min(p.x, b.max.x)), cy = Math.max(b.min.y, Math.min(p.y, b.max.y)), cz = Math.max(b.min.z, Math.min(p.z, b.max.z));
      const dx = p.x - cx, dy = p.y - cy, dz = p.z - cz, d = Math.hypot(dx, dy, dz);
      if (d < r && d > 1e-6) { const k = (r - d) / d; p.x += dx * k; p.y += dy * k; p.z += dz * k; if (dy > 0) { q.x += (p.x - q.x) * fr; q.z += (p.z - q.z) * fr; } }
    }
  }
  // drawing, once a frame
  KIT.flopDraw = (flops) => {
    for (const F of flops) {
      const col = COLOURS[F.colour % COLOURS.length][1];
      F.balls.forEach((m, i) => { m.position.copy(F.p[i]); m.scale.setScalar(F.r[i]); });
      DRAW.forEach(([a, b, r], i) => place(F.tubes[i], F.p[IX[a]], F.p[IX[b]], r * v('flop.size', 1)));
      for (let i = 0; i < 3; i++) place(F.hatM[i], F.hat[i], F.hat[i + 1], 1);
      F.hatM.forEach((m, i) => { m.scale.x = m.scale.z = v('flop.size', 1); });
      const head = F.p[IX.head], up = tmp.subVectors(head, F.p[IX.chest]).normalize();
      F.brim.position.copy(F.hat[0]); F.brim.quaternion.setFromUnitVectors(Y, up); F.brim.scale.setScalar(v('flop.size', 1));
      // the face looks the way the body faces: forward from the hips' sideways line, kept level-ish
      const side = tmp2.subVectors(F.p[IX.lKnee], F.p[IX.rKnee]); side.addScaledVector(up, -side.dot(up)).normalize();
      const fwd = new T.Vector3().crossVectors(side, up).normalize(), r = F.r[IX.head];
      F.face.position.copy(head); F.face.quaternion.setFromUnitVectors(Y, fwd); F.face.scale.setScalar(r * 1.02);
      F.eyes.forEach((e, k) => { e.position.copy(head).addScaledVector(fwd, r * 0.95).addScaledVector(side, (k ? 1 : -1) * r * 0.35).addScaledVector(up, r * 0.1); e.scale.setScalar(r * 0.14); });
      for (const m of [...F.balls, ...F.tubes, ...F.hatM, F.brim]) if (m.userData.col.getHex() !== col) { m.userData.col.setHex(col); F.dirty = true; }
      F.target.position.copy(F.p[IX.pelvis]);
    }
    if (flops.some(F => F.dirty)) { flops.forEach(F => { F.dirty = false; }); KIT.restyle(); }
  };
  KIT.FLOP_COLOURS = COLOURS;
  LAB.shelf('flop', 'Flop', () => [
    { id: 'muscle', label: 'Muscle', help: 'How hard the body holds its pose: 0 is a limp ragdoll', min: 0, max: 1, step: 0.05, value: 0.6 },
    { id: 'balance', label: 'Balance', help: 'How hard the chest and head stay over the hips', min: 0, max: 1, step: 0.05, value: 0.7 },
    { id: 'stretch', label: 'Stretch', help: 'Below 1 the limbs are rubbery and stretch', min: 0.1, max: 1, step: 0.05, value: 1 },
    { id: 'weight', label: 'Weight', help: 'Gravity: low floats like the moon', min: 0.2, max: 2, step: 0.05, value: 1 },
    { id: 'speed', label: 'Speed', help: 'Metres a second', min: 0.5, max: 6, step: 0.25, value: 2.5 },
    { id: 'stride', label: 'Stride', help: 'How far the feet swing', min: 0.1, max: 1, step: 0.05, value: 0.45 },
    { id: 'stepRate', label: 'Step rate', help: 'Steps a second at full speed', min: 0.5, max: 5, step: 0.1, value: 2.2 },
    { id: 'jump', label: 'Jump', help: 'How hard B jumps', min: 1, max: 12, step: 0.5, value: 5.5 },
    { id: 'clumsy', label: 'Clumsy', help: 'Little random shoves', min: 0, max: 1, step: 0.05, value: 0.2 },
    { id: 'getUp', label: 'Get up', help: 'Seconds lying there after falling', min: 0.3, max: 5, step: 0.1, value: 1.4 },
    { id: 'hat', label: 'Hat stiffness', help: 'Low flops about', min: 0.05, max: 1, step: 0.05, value: 0.3 },
    { id: 'size', label: 'Size', help: 'Bigger or smaller beans (new ones)', min: 0.6, max: 1.6, step: 0.1, value: 1 },
    { id: 'crowd', label: 'Others', help: 'Other flops wandering about', min: 0, max: 5, step: 1, value: 2 },
    { id: 'colour', label: 'Your colour', help: 'Your robe', min: 0, max: COLOURS.length - 1, step: 1, value: 0, fmt: (x) => COLOURS[x][0] }
  ]);
})();
