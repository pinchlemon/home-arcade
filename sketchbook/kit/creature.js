// Ingredient: Creature. A chain creature after argonaut's "A simple procedural animation technique"
// (youtube.com/watch?v=qlfh_rv6khY): the head is steered, and every joint behind it only keeps its distance from the
// one in front (a distance constraint) and may not bend more than Bend from it (an angle constraint). That alone gives
// a snake, an eel or a noodle. The body is a tube drawn around the joints each frame, its width following a Shape.
// Legs (0 to 3 pairs) each plant a foot and only step when it has fallen Step away from where it wants to be, and
// never while the leg beside it or diagonal to it is stepping; a two-bone IK bends the knee. Wiggle swings the head
// side to side as it moves, so the body slithers.
// KIT.creature(scene) -> C: C.update(dt, input, camYaw), C.lunge(), C.rear(), C.grow(), C.head (Vector3), C.joints, C.radius(i).
(() => {
  const game = LAB.game, T = game.THREE;
  const v = (id, d) => LAB.get(id) ?? d;
  const MAXJ = 90, RING = 10, EXTRA = 2;   // joints at most; corners per ring; two rings in front of the head for the snout
  const SHAPES = ['SNAKE', 'SALAMANDER', 'EEL', 'CATERPILLAR'];
  const PATTERNS = ['PLAIN', 'STRIPES', 'BELLY', 'SPOTS', 'BANDS'];
  const SKINS = [['MOSS', 0x5f8a3a, 0xd8e070], ['CORAL', 0xff6a4f, 0xffe0b0], ['NIGHT', 0x2b2550, 0xff4fd8], ['SAND', 0xc9a86a, 0x5a3d2b], ['INK', 0x1b1a22, 0xf4ecd8], ['TOXIC', 0x1d1d26, 0x9bff3a]];
  // the width along the body (t: 0 head to 1 tail), times Width
  function profile(t, shape, i) {
    if (shape === 1) return t < 0.08 ? 1.05 : t < 0.15 ? 0.7 : t < 0.5 ? 0.75 + 0.35 * Math.sin(((t - 0.15) / 0.35) * Math.PI) : 0.75 * Math.pow(1 - (t - 0.5) / 0.5, 1.4) + 0.03;
    if (shape === 3) return (0.9 - 0.25 * t) * (0.8 + 0.2 * Math.abs(Math.cos(i * 1.4)));
    const k = t < 0.1 ? 0.85 + t * 1.5 : 1 - Math.pow((t - 0.1) / 0.9, 1.6) * 0.95;
    return shape === 2 ? k * 0.9 : k;
  }
  const HIPS = [[], [0.2], [0.14, 0.42], [0.12, 0.28, 0.44]];
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

  KIT.creature = (scene, at = {}) => {
    const C = { joints: [], head: new T.Vector3(at.x || 0, 0, at.z || 0), heading: at.yaw || 0, speed: 0, phase: 0, lungeT: 0, rearT: 0, lift: 0, grown: 0, legs: [], target: new T.Object3D() };
    for (let i = 0; i < MAXJ; i++) C.joints.push(new T.Vector3(C.head.x - Math.sin(C.heading) * i * 0.2, 0, C.head.z - Math.cos(C.heading) * i * 0.2));
    // the tube: rings of RING corners, two snout rings and the joints
    const NR = MAXJ + EXTRA, pos = new Float32Array(NR * RING * 3), col = new Float32Array(NR * RING * 3), idx = [];
    for (let r = 0; r < NR - 1; r++) for (let k = 0; k < RING; k++) {
      const a = r * RING + k, b = r * RING + ((k + 1) % RING), c = a + RING, d = b + RING;
      idx.push(a, c, b, b, c, d);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage));
    geo.setAttribute('color', new T.BufferAttribute(col, 3).setUsage(T.DynamicDrawUsage));
    geo.setIndex(idx);
    const body = KIT.mesh(geo, 0xffffff, { vc: true }); body.frustumCulled = false; scene.add(body);
    // eyes
    const eyes = new T.Group(); scene.add(eyes);
    const eye = (s) => { const w = KIT.mesh(new T.SphereGeometry(1, 10, 8), 0xffffff, { glow: 1, outline: false }), p = KIT.mesh(new T.SphereGeometry(0.55, 8, 6), 0x000000, { glow: 1, outline: false });
      p.position.set(0, 0.1, 0.6); w.add(p); w.userData.side = s; eyes.add(w); return w; };
    const E = [eye(-1), eye(1)];
    // legs: two bones and a toe each, made when Legs asks for them
    const bone = () => { const m = KIT.mesh(new T.CylinderGeometry(1, 0.8, 1, 6).translate(0, 0.5, 0), 0xffffff); scene.add(m); return m; };
    function legsFor(n) {
      while (C.legs.length < n * 2) {
        const side = C.legs.length % 2 ? 1 : -1;
        C.legs.push({ side, pair: Math.floor(C.legs.length / 2), foot: null, from: new T.Vector3(), to: new T.Vector3(), t: -1, up: bone(), low: bone(), toe: (() => { const m = KIT.mesh(new T.SphereGeometry(1, 6, 4), 0xffffff); scene.add(m); return m; })() });
        KIT.refreshHulls();
      }
      C.legs.forEach((L, i) => { const on = i < n * 2; L.up.visible = L.low.visible = L.toe.visible = on; L.on = on; });
    }
    const count = () => Math.min(MAXJ, Math.round(v('creature.length', 24)) + C.grown);
    C.radius = (i) => v('creature.width', 0.25) * profile(i / Math.max(1, count() - 1), v('creature.shape', 0), i);
    C.grow = () => { if (count() < MAXJ) C.grown++; };
    C.lunge = () => { if (C.lungeT <= 0) C.lungeT = 0.3; };
    C.rear = () => { C.rearT = 0.6; };
    const FWD = new T.Vector3(), dir = new T.Vector3(), tmp = new T.Vector3(), side = new T.Vector3(), up = new T.Vector3(0, 1, 0), U = new T.Vector3(), Y = new T.Vector3(0, 1, 0);
    const colA = new T.Color(), colB = new T.Color(), c3 = new T.Color();
    function place(m, a, b, r) {   // a bone mesh from point a to point b
      tmp.subVectors(b, a); const L = tmp.length(); if (L < 1e-5) return;
      m.position.copy(a); m.quaternion.setFromUnitVectors(Y, tmp.multiplyScalar(1 / L)); m.scale.set(r, L, r);
    }
    C.update = (dt, input, camYaw) => {
      const n = count(), sp0 = v('creature.speed', 3), turn = v('creature.turn', 4), spacing = v('creature.spacing', 0.2), bend = (v('creature.bend', 30) * Math.PI) / 180;
      // steering: the stick turned to follow the camera, at most Turn radians a second
      const c = Math.cos(camYaw), s = Math.sin(camYaw), ix = input.x * c + input.z * s, iz = -input.x * s + input.z * c, mag = Math.min(1, Math.hypot(ix, iz));
      if (mag > 0.15) { let d = Math.atan2(ix, iz) - C.heading; d = Math.atan2(Math.sin(d), Math.cos(d)); C.heading += Math.max(-turn * dt, Math.min(turn * dt, d)); }
      C.lungeT -= dt; C.rearT -= dt;
      const want = mag * sp0 * (C.lungeT > 0 ? 2.6 : 1);
      C.speed += (want - C.speed) * (1 - Math.exp(-(C.lungeT > 0 ? 14 : 6) * dt));
      // wiggle: the head swings side to side as it goes, faster the faster it goes
      C.phase += dt * v('creature.wiggleHz', 1.2) * Math.PI * 2 * Math.min(1.5, C.speed / Math.max(0.5, sp0));
      const wig = v('creature.wiggle', 0.35) * Math.sin(C.phase) * Math.min(1, C.speed / Math.max(0.5, sp0));
      const hd = C.heading + wig;
      C.head.x += Math.sin(hd) * C.speed * dt; C.head.z += Math.cos(hd) * C.speed * dt;
      if (C.block) C.block(C.head, C.radius(0));
      C.lift += ((C.rearT > 0 ? 0.7 : 0) - C.lift) * (1 - Math.exp(-10 * dt));
      // the chain: each joint keeps its distance from the one in front and bends no more than Bend
      const J = C.joints; J[0].copy(C.head);
      for (let i = 1; i < n; i++) {
        const p = J[i - 1], q = J[i];
        let dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1e-6;
        dx /= d; dz /= d;
        if (i >= 2) {   // the angle constraint, against the direction the segment in front points
          const fx = p.x - J[i - 2].x, fz = p.z - J[i - 2].z, fl = Math.hypot(fx, fz) || 1e-6, bx = fx / fl, bz = fz / fl;   // the way the chain was already going
          const a = Math.atan2(bx * dz - bz * dx, bx * dx + bz * dz);
          if (Math.abs(a) > bend) { const t = Math.sign(a) * bend, cs = Math.cos(t), sn = Math.sin(t); dx = bx * cs - bz * sn; dz = bx * sn + bz * cs; }
        }
        q.x = p.x + dx * spacing; q.z = p.z + dz * spacing;
      }
      for (let i = n; i < MAXJ; i++) J[i].copy(J[n - 1]);
      // the tube
      const sh = v('creature.shape', 0), flat = sh === 2 ? 0.45 : 0.85, pat = v('creature.pattern', 0), sk = SKINS[v('creature.skin', 0)];
      colA.setHex(sk[1]); colB.setHex(sk[2]);
      const r0 = C.radius(0), fwd = FWD.set(Math.sin(C.heading), 0, Math.cos(C.heading));
      const center = (r) => {   // ring r: 0 the snout tip, 1 the snout, then the joints
        if (r >= EXTRA) { const i = r - EXTRA; return [J[i], C.radius(i), i]; }
        const k = r === 0 ? 0.95 : 0.6, p = new T.Vector3(J[0].x + fwd.x * r0 * k, 0, J[0].z + fwd.z * r0 * k);
        return [p, r0 * (r === 0 ? 0.05 : 0.8), 0];
      };
      const rings = n + EXTRA;
      for (let r = 0; r < NR; r++) {
        const rr = Math.min(r, rings - 1), [p, rad, i] = center(rr);
        const ahead = center(Math.max(0, rr - 1))[0], behind = center(Math.min(rings - 1, rr + 1))[0];
        dir.set(ahead.x - behind.x, 0, ahead.z - behind.z); if (dir.lengthSq() < 1e-8) dir.copy(fwd); dir.normalize();
        side.crossVectors(up, dir).normalize();
        const liftHere = C.lift * Math.max(0, 1 - i / 5), cy = rad * flat + liftHere;
        for (let k = 0; k < RING; k++) {
          const a = (k / RING) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), o = (r * RING + k) * 3;
          pos[o] = p.x + side.x * ca * rad; pos[o + 1] = Math.max(0.005, cy + sa * rad * flat); pos[o + 2] = p.z + side.z * ca * rad;
          const B = pat === 1 ? (Math.floor(i / 2) % 2 === 1) : pat === 2 ? sa < -0.2 : pat === 3 ? sa > -0.1 && hash(i, k) > 0.72 : pat === 4 ? Math.sin(i * 0.5) > 0.3 : false;
          c3.copy(B ? colB : colA); col[o] = c3.r; col[o + 1] = c3.g; col[o + 2] = c3.b;
        }
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; geo.computeVertexNormals();
      geo.setDrawRange(0, (rings - 1) * RING * 6);
      // eyes on the head
      const ey = r0 * flat + C.lift, er = r0 * 0.28;
      eyes.position.set(J[0].x, 0, J[0].z); eyes.rotation.y = C.heading;
      for (const e of E) { e.scale.setScalar(er); e.position.set(e.userData.side * r0 * 0.55, ey + r0 * flat * 0.55, r0 * 0.25); e.rotation.y = e.userData.side * 0.5; }
      // legs
      const nl = v('creature.legs', 0); legsFor(nl);
      // a step lasts less the faster it goes, and aims where the body will be when the foot lands (plus half a Step ahead)
      const legLen = v('creature.legLen', 0.45), step = v('creature.step', 0.35), stepT = Math.max(0.07, Math.min(0.2, (0.45 * legLen) / Math.max(0.3, C.speed)));
      for (let li = 0; li < C.legs.length; li++) {
        const L = C.legs[li]; if (!L.on) continue;
        const ji = Math.min(n - 1, Math.round(HIPS[nl][L.pair] * (n - 1)));   // where along the body this pair sits
        const p = J[ji], q = J[Math.max(0, ji - 1)], rad = C.radius(ji);
        dir.set(q.x - p.x, 0, q.z - p.z); if (dir.lengthSq() < 1e-8) dir.copy(fwd); dir.normalize(); side.crossVectors(up, dir).normalize().multiplyScalar(-L.side);
        const hip = new T.Vector3(p.x + side.x * rad * 0.8, rad * flat * 0.9 + C.lift * Math.max(0, 1 - ji / 5), p.z + side.z * rad * 0.8);
        const out = rad * 0.8 + legLen * 0.6, fw = legLen * 0.15;   // a bent leg: the foot well inside its reach
        const rest = new T.Vector3(p.x + side.x * out + dir.x * fw, 0, p.z + side.z * out + dir.z * fw);
        if (!L.foot) L.foot = rest.clone();
        L.rest = rest; L.hip = hip;
        // land 0.6 of a Step ahead of where the foot wants to be (and so of where it would step again): it then stays down
        // while the body moves that and a whole Step further
        const lead = step * 0.6;
        if (L.t >= 0) {   // stepping: an arc from where it was to where it wants to be, which keeps moving with the body
          L.to.copy(rest).addScaledVector(dir, lead);
          L.t += dt / stepT; const k = Math.min(1, L.t), e = k * k * (3 - 2 * k);
          L.foot.lerpVectors(L.from, L.to, e); L.foot.y = Math.sin(k * Math.PI) * legLen * 0.35;
          if (k >= 1) { L.t = -1; L.down = 0; }
        } else {
          const far = L.foot.distanceTo(rest), busy = (j) => C.legs[j] && C.legs[j].on && C.legs[j].t >= 0;
          // the leg across the body and the next one along this side wait for each other; a foot left far behind goes anyway
          const free = !busy(li ^ 1) && !busy(li + 2) && !busy(li - 2);
          const reach = L.foot.distanceTo(hip) > legLen * 1.1;   // the leg can't reach it: step now
          L.down = (L.down || 0) + dt;
          const rested = L.down > stepT * 0.75;   // a foot that just landed stays down a moment
          if ((rested && ((far > step && free) || far > step * 1.8)) || reach) { L.from.copy(L.foot); L.to.copy(rest).addScaledVector(dir, lead); L.t = 0; }
        }
        // two-bone IK: the knee sits up and out from the line between hip and foot
        const a = legLen * 0.6, b = legLen * 0.6;
        tmp.subVectors(L.foot, hip); let d = tmp.length(); const dn = tmp.clone().normalize();
        d = Math.min(d, a + b - 1e-3);
        const x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x));
        U.copy(side).add(up).normalize(); U.addScaledVector(dn, -U.dot(dn)).normalize();
        const knee = hip.clone().addScaledVector(dn, x).addScaledVector(U, h);
        const w = rad * 0.22 + 0.01;
        place(L.up, hip, knee, w); place(L.low, knee, L.foot, w * 0.8); L.toe.position.copy(L.foot); L.toe.position.y += w * 0.8; L.toe.scale.setScalar(w * 1.3);
        for (const m of [L.up, L.low, L.toe]) m.userData.col.copy(colA);
      }
      if (nl && C.legs.some(L => L.on && L.up.material.color.getHex() !== colA.getHex())) KIT.restyle();
      C.target.position.set(J[0].x, C.lift * 0.5, J[0].z);
    };
    (KIT.creatures = KIT.creatures || []).push(C);   // for tests
    return C;
  };
  LAB.shelf('creature', 'Creature', () => [
    { id: 'length', label: 'Length', help: 'How many joints (it grows when it eats)', min: 4, max: 80, step: 1, value: 24 },
    { id: 'spacing', label: 'Spacing', help: 'Distance between joints, in metres', min: 0.06, max: 0.5, step: 0.02, value: 0.2 },
    { id: 'bend', label: 'Bend', help: 'How far one joint may turn from the next: low is stiff', min: 4, max: 90, step: 2, value: 30, fmt: (x) => x + '°' },
    { id: 'width', label: 'Width', help: 'How fat', min: 0.08, max: 0.7, step: 0.02, value: 0.25 },
    { id: 'shape', label: 'Shape', help: 'How the width changes from head to tail', min: 0, max: SHAPES.length - 1, step: 1, value: 0, fmt: (x) => SHAPES[x] },
    { id: 'legs', label: 'Legs', help: 'Pairs of legs that step on their own', min: 0, max: 3, step: 1, value: 0, fmt: (x) => (x ? x + (x === 1 ? ' PAIR' : ' PAIRS') : 'NONE') },
    { id: 'legLen', label: 'Leg length', help: 'Metres, hip to toe', min: 0.15, max: 1.2, step: 0.05, value: 0.45 },
    { id: 'step', label: 'Step', help: 'How far a foot falls behind before it steps', min: 0.1, max: 1, step: 0.05, value: 0.35 },
    { id: 'speed', label: 'Speed', help: 'Metres a second', min: 0.5, max: 8, step: 0.25, value: 3 },
    { id: 'turn', label: 'Turn', help: 'How fast the head can turn', min: 0.5, max: 12, step: 0.5, value: 4 },
    { id: 'wiggle', label: 'Wiggle', help: 'Head swings side to side as it goes: slither', min: 0, max: 1.4, step: 0.05, value: 0.35 },
    { id: 'wiggleHz', label: 'Wiggle speed', help: 'Swings a second at full speed', min: 0, max: 5, step: 0.1, value: 1.2 },
    { id: 'skin', label: 'Skin', help: 'Its two colours', min: 0, max: SKINS.length - 1, step: 1, value: 0, fmt: (x) => SKINS[x][0] },
    { id: 'pattern', label: 'Pattern', help: 'Where the second colour goes', min: 0, max: PATTERNS.length - 1, step: 1, value: 0, fmt: (x) => PATTERNS[x] }
  ]);
})();
