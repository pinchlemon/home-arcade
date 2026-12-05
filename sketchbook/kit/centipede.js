// Ingredient: Centipede. A body plan for KIT.walker (kit/walker.js): a house centipede after Karim Beyrouti's Wire
// Centipede, in proportions of its trunk. Pairs of legs along a rigid trunk, short at the front and long at the back,
// fanned from pointing forward to pointing back; each leg a coxa, femur, tibia and a long tarsus. Long antennae feel
// ahead and the last pair (snare legs) is held up behind like a second pair of antennae; both are KIT.feeler chains.
// Drawn in blocks, so any Stage look applies.
//   const C = KIT.centipede(scene, ground); each frame C.update(dt, { forward, strafe, turn }); C.W is the walker.
(() => {
  const game = LAB.game, T = game.THREE;
  const v = (id, d) => LAB.get(id) ?? d;
  const SKINS = [['HOUSE', 0x6b4a26, 0x4a3218, 0xc9b48a, 0x2a1a0c], ['SCOLOPENDRA', 0xb8321e, 0x8a2414, 0xf0c040, 0x1a0c08], ['MILLIPEDE', 0x2a2a30, 0x18181c, 0xd9c7a0, 0x0c0c10],
    ['GHOST', 0xe8e4da, 0xc8c2b4, 0xbfb8aa, 0x3a3630], ['NEON', 0x1a1a2a, 0x2b2550, 0x7dff6a, 0xff4fd8]];
  const GROUNDS = ['FLAT', 'BUMPS'];
  const Yv = new T.Vector3(0, 1, 0);

  function anatomy() {
    const s = 2 * v('centipede.size', 1), n = Math.round(v('centipede.pairs', 14)), legLen = v('centipede.legLength', 1), spread = v('centipede.legSpread', 0.72), fan = v('centipede.fan', 1);
    const legs = [], hips = [];
    for (let i = 0; i < n; i++) {
      const k = n > 1 ? i / (n - 1) : 0, z = s * (0.39 - 0.8 * k), len = s * (0.42 + 0.43 * k ** 1.25) * legLen;
      const ang = ((90 + (55 + 95 * k - 90) * fan) * Math.PI) / 180, reach = 0.95 + 0.1 * k;
      hips.push(z);
      for (const side of [1, -1]) {
        const hx = side * 0.045 * s, w = len * spread * reach;
        legs.push({ hip: [hx, -0.012 * s, z], rest: [hx + side * Math.sin(ang) * w, z + Math.cos(ang) * w], row: i, side, group: (i + (side > 0 ? 1 : 0)) % 2,
          coxa: len * 0.13, femur: len * 0.27, tibia: len * 0.26, tarsus: len * 0.34, coxaLift: 0.6, tarsusPitch: 0.4 });
      }
    }
    return { s, n, legs, hips };
  }

  KIT.centipede = (scene, ground) => {
    const g = ground || (() => 0), M = KIT.mesh;
    const C = { group: new T.Group(), target: new T.Object3D(), head: { p: new T.Vector3(), q: new T.Quaternion() }, headYaw: new KIT.WalkSpring.Spring1(10), built: '' };
    scene.add(C.group, C.target);
    let parts = [];
    const add = (m) => { C.group.add(m); parts.push(m); return m; };
    const block = (col, taper = 0.85, outline = true) => add(M(KIT.blockGeo(taper), col, { outline }));
    function build() {
      for (const m of parts) { C.group.remove(m); const hl = m.userData.hull; if (hl && hl.parent) hl.parent.remove(hl); } parts = [];
      const A = anatomy(), skin = SKINS[v('centipede.skin', 0)], [cBody, cPlate, cLeg, cDark] = skin.slice(1);
      C.A = A; const at = C.W ? C.W.root.p.clone() : new T.Vector3(), h = C.W ? C.W.root.heading : 0;
      C.W = KIT.walker({ legs: A.legs, spine: { z0: (A.hips[0] + A.hips[A.n - 1]) / 2, length: Math.max(0.1, A.hips[0] - A.hips[A.n - 1]) } }, g); C.W.reset(at, h);
      const s = A.s, sp = A.n > 1 ? A.hips[0] - A.hips[1] : 0.1 * s;
      // the trunk: a block per segment, tapering toward the back, and plates over pairs of segments
      C.segs = A.hips.map((z, i) => { const k = i / Math.max(1, A.n - 1), w = 1 - 0.4 * Math.max(0, k - 0.45);
        return { m: block(cBody, 0.94), z0: z + sp * 0.55, z1: z - sp * 0.55, w: 0.105 * s * 0.92 * w, h: 0.065 * s * 0.72 * w, y: -0.008 * s }; });
      C.plates = []; for (let i = 0; i < A.n; i += 2) { const k = i / Math.max(1, A.n - 1), w = 1 - 0.35 * Math.max(0, k - 0.3);
        C.plates.push({ m: block(cPlate, 0.9), z0: A.hips[i] + sp * 0.5, z1: A.hips[Math.min(A.n - 1, i + 1)] - sp * 0.5, w: 0.105 * s * w, h: 0.04 * s, y: 0.014 * s }); }
      C.headM = block(cBody, 0.78); C.eyes = [block(cDark, 0.8), block(cDark, 0.8)];
      C.legM = A.legs.map(() => ({ coxa: block(cLeg, 0.8), femur: block(cLeg, 0.8), tibia: block(cLeg, 0.75), tarsus: block(cLeg, 0.4), knee: block(cDark, 1) }));
      // feelers
      const out = 0.34, rise = 0.34, antLen = v('centipede.antennae', 1);
      C.feelers = [];
      if (antLen > 0) for (const side of [1, -1]) C.feelers.push({ kind: 'ant', F: KIT.feeler({ root: new T.Vector3(side * 0.022 * s, 0.02 * s, 0.1 * s), way: new T.Vector3(side * Math.sin(out) * Math.cos(rise), Math.sin(rise), Math.cos(out) * Math.cos(rise)),
        side, length: 1.25 * s * antLen, links: 18, curl: 0.3, droop: 0.55 }, side > 0 ? 1 : 2), links: Array.from({ length: 18 }, () => block(cLeg, 0.9, false)), w: [0.009 * s, 0.0025 * s] });
      if (v('centipede.snares', 1)) for (const side of [1, -1]) { const o2 = 0.28, r2 = 0.5; C.feelers.push({ kind: 'snare', F: KIT.feeler({ root: new T.Vector3(side * 0.03 * s, 0.005 * s, -0.07 * s),
        way: new T.Vector3(side * Math.sin(o2) * Math.cos(r2), Math.sin(r2), -Math.cos(o2) * Math.cos(r2)), side, length: 1.4 * s * v('centipede.legLength', 1), links: 16, curl: 0.25, droop: 0.18 }, side > 0 ? 3 : 4),
        links: Array.from({ length: 16 }, () => block(cLeg, 0.9, false)), w: [0.011 * s, 0.003 * s] }); }
      KIT.refreshHulls && KIT.refreshHulls();
      C.built = key();
    }
    const key = () => ['size', 'pairs', 'legLength', 'legSpread', 'fan', 'skin', 'antennae', 'snares'].map((k) => v('centipede.' + k)).join('|');

    const tA = new T.Vector3(), tB = new T.Vector3(), up = new T.Vector3(), qy = new T.Quaternion(), pivot = new T.Vector3(), rear = { p: new T.Vector3(), q: new T.Quaternion() };
    const bodyBlock = (b, P, q) => { tA.set(0, b.y, b.z0).applyQuaternion(q).add(P); tB.set(0, b.y, b.z1).applyQuaternion(q).add(P); up.copy(Yv).applyQuaternion(q); KIT.placeBlock(b.m, tA, tB, up, b.w, b.h); };
    // a trunk block along the bend: both ends put on the curve
    const trunkBlock = (b, W) => { const B = W.body; W.bent(0, b.y, b.z0, tA); tA.applyQuaternion(B.q).add(B.p); W.bent(0, b.y, b.z1, tB); tB.applyQuaternion(B.q).add(B.p); up.copy(Yv).applyQuaternion(B.q); KIT.placeBlock(b.m, tA, tB, up, b.w, b.h); };
    // a frame on the curve at z: its point, turned by the bend there (and by extra yaw)
    const frameAt = (W, z, yaw, F) => { const th = W.bent(0, 0, z, F.p); F.p.applyQuaternion(W.body.q).add(W.body.p); qy.setFromAxisAngle(Yv, th + yaw); F.q.copy(W.body.q).multiply(qy); return F; };
    C.update = (dt, ctl) => {
      if (key() !== C.built) build();
      const W = C.W, A = C.A, s = A.s;
      W.update(dt, ctl);
      const B = W.body;
      for (const b of C.segs) trunkBlock(b, W);
      for (const b of C.plates) trunkBlock(b, W);
      // the head turns a little into a turn
      C.headYaw.to((W.root.turn / Math.max(1e-6, (v('walk.turnRate', 150) * Math.PI) / 180)) * 0.22, dt);
      frameAt(W, 0.4 * s, C.headYaw.x, C.head);   // the head: on the curve at the trunk's front, turned a little more into the turn
      bodyBlock({ m: C.headM, z0: 0, z1: 0.1 * s, w: 0.11 * s, h: 0.07 * s, y: 0.004 * s }, C.head.p, C.head.q);
      C.eyes.forEach((e, i) => { const sd = i ? -1 : 1; tA.set(sd * 0.05 * s, 0.016 * s, 0.07 * s).applyQuaternion(C.head.q).add(C.head.p); tB.set(sd * 0.05 * s, 0.016 * s, 0.04 * s).applyQuaternion(C.head.q).add(C.head.p);
        up.copy(Yv).applyQuaternion(C.head.q); KIT.placeBlock(e, tA, tB, up, 0.022 * s, 0.032 * s); });
      // legs, solved by the walker
      W.legs.forEach((L, i) => { const P = L.pose, m = C.legM[i], k = s / 2;
        KIT.placeBlock(m.coxa, P.hip, P.coxaEnd, P.up, 0.048 * k, 0.044 * k); KIT.placeBlock(m.femur, P.coxaEnd, P.knee, P.up, 0.034 * k, 0.038 * k);
        KIT.placeBlock(m.tibia, P.knee, P.ankle, P.up, 0.024 * k, 0.026 * k); KIT.placeBlock(m.tarsus, P.ankle, P.foot, P.up, 0.016 * k, 0.016 * k);
        tA.crossVectors(P.up, P.out).normalize(); KIT.placeBlock(m.knee, tB.copy(P.knee).addScaledVector(tA, -0.016 * k), up.copy(P.knee).addScaledVector(tA, 0.016 * k), P.up, 0.036 * k, 0.036 * k); });
      // feelers
      const ant = { stiffness: 40, tipShare: 0.45, sweep: (v('centipede.sweep', 13) * Math.PI) / 180, lift: 0.1, period: 2.6, taps: v('centipede.taps', 0.45), tapDip: 0.55, tapTime: 0.35, give: 0.5, bend: 0.3 };
      const sn = { stiffness: 26, tipShare: 0.35, sweep: 0.08, lift: 0.06, period: 3.4, taps: 0, tapDip: 0.3, tapTime: 0.4, give: 0.4, bend: 0.22 };
      frameAt(W, A.hips[A.n - 1], 0, rear);
      for (const f of C.feelers) {
        f.F.update(dt, f.kind === 'ant' ? C.head : rear, g, f.kind === 'ant' ? ant : sn);
        const n = f.links.length; up.copy(Yv);
        for (let j = 0; j < n; j++) { const w = f.w[0] + (f.w[1] - f.w[0]) * (j / Math.max(1, n - 1)); KIT.placeBlock(f.links[j], f.F.pts[j], f.F.pts[j + 1], up, w, w); }
      }
      C.target.position.set(B.p.x, (B.p.y - 0.8) * 2, B.p.z);   // the frame looks at y * 0.5 + 0.8: the body
    };
    build();
    KIT.centipedeNow = C;   // for tests
    return C;
  };
  KIT.CENTIPEDE = { SKINS, GROUNDS };

  LAB.shelf('centipede', 'Centipede', () => [
    { id: 'pairs', label: 'Pairs of legs', help: 'How many', min: 4, max: 40, step: 1, value: 14 },
    { id: 'size', label: 'Size', help: '1: a 2 m trunk', min: 0.4, max: 2, step: 0.05, value: 1 },
    { id: 'legLength', label: 'Leg length', help: 'Times', min: 0.3, max: 1.6, step: 0.01, value: 1 },
    { id: 'legSpread', label: 'Leg spread', help: 'How far out its feet rest, a share of each leg: tucked in or splayed flat', min: 0.35, max: 0.9, step: 0.01, value: 0.72 },
    { id: 'fan', label: 'Fan', help: 'Legs fanned from forward to back (1), or all straight out (0)', min: 0, max: 1.3, step: 0.05, value: 1 },
    { id: 'antennae', label: 'Antennae', help: 'Their length (0: none)', min: 0, max: 1.6, step: 0.05, value: 1 },
    { id: 'sweep', label: 'Antenna sweep', help: 'Degrees side to side', min: 0, max: 45, step: 1, value: 13 },
    { id: 'taps', label: 'Antenna taps', help: 'Taps on the ground a second', min: 0, max: 3, step: 0.05, value: 0.45 },
    { id: 'snares', label: 'Snare legs', help: 'The long last pair held up behind', min: 0, max: 1, step: 1, value: 1, fmt: (x) => (x ? 'ON' : 'OFF') },
    { id: 'skin', label: 'Skin', help: 'HOUSE, SCOLOPENDRA, MILLIPEDE, GHOST, NEON', min: 0, max: SKINS.length - 1, step: 1, value: 0, fmt: (x) => SKINS[x][0] },
    { id: 'ground', label: 'Ground', help: 'FLAT or BUMPS', min: 0, max: GROUNDS.length - 1, step: 1, value: 1, fmt: (x) => GROUNDS[x] }
  ]);
})();
