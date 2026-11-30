// Ingredient: Spider. A body on 4, 6 or 8 legs that step on their own (kit/legs.js) over uneven ground.
//   Each leg wants its foot out from its hip at Spread; it steps when the foot falls Step behind and its Gait lets it:
//   ALTERNATE (two groups in turn, like a real spider: left 1, right 2, left 3, right 4 against the others), WAVE (a
//   ripple: never two neighbours at once) or FREE (whenever it likes). Knees arch up (Knee height); with Tarsus each
//   foot ends in a short piece pointing down.
//   Looseness: each step has its own trigger distance, length and rest, and no two legs lift in the same instant, so a
//   group ripples instead of moving in lockstep. Each foot leads the way its own resting spot moves (around the body
//   when it turns on the spot). Standing still, a foot a little off steps back under the body.
//   The body sits Height above the ground under its feet and tilts to the slope they stand on, both on springs (Bob
//   speed, Bob settle), so it dips and sways as feet land.
// KIT.spider(scene, { x, z, ground(x, z) }) -> S: S.update(dt, input, camYaw), S.pounce(), S.rear(), S.target (for the
// camera), S.block = (point, radius) => {} keeps it in the space.
(() => {
  const game = LAB.game, T = game.THREE;
  const v = (id, d) => LAB.get(id) ?? d;
  const SKINS = [['HOUSE', 0x5a4030, 0xc89a6a], ['WIDOW', 0x18161c, 0xff2a2a], ['PALE', 0xcfc6b8, 0x7a7064], ['STEEL', 0x7f8590, 0xffb84a], ['JUMPER', 0x2a2a33, 0x7dff6a], ['PINK', 0xff4fd8, 0x2b2550]];
  const GAITS = ['ALTERNATE', 'WAVE', 'FREE'];
  // hip angles from straight ahead, front to back, and how long each pair's legs are
  const LAYOUT = { 4: [[45, 1.05], [135, 1]], 6: [[40, 1.1], [90, 1], [140, 1.05]], 8: [[32, 1.15], [70, 1], [108, 0.95], [148, 1.1]] };
  KIT.spider = (scene, at = {}) => {
    const g = at.ground || (() => 0);
    const S = { pos: new T.Vector3(at.x || 0, 0, at.z || 0), vel: new T.Vector3(), yaw: at.yaw || 0, legs: [], body: new T.Group(), target: new T.Object3D(),
      y: null, air: false, lastLift: 0, lastYaw: at.yaw || 0, vy: 0, rearT: 0, hS: null, tS: new KIT.Spring(2, [0, 0]) };
    scene.add(S.body);
    const M = KIT.mesh, colA = new T.Color(), colB = new T.Color(), legCol = new T.Color();
    // the body: thorax, abdomen with a mark, head, eyes and fangs (made at size 1, scaled by Size)
    const thorax = M(new T.SphereGeometry(0.22, 12, 8), 0xffffff); thorax.scale.set(1, 0.65, 1.1); S.body.add(thorax);
    const abdomen = M(new T.SphereGeometry(0.34, 14, 10), 0xffffff); abdomen.position.set(0, 0.12, -0.5); abdomen.scale.set(1, 0.85, 1.25); S.body.add(abdomen);
    const mark = M(new T.SphereGeometry(0.16, 10, 6), 0xffffff, { outline: false }); mark.position.set(0, 0.38, -0.5); mark.scale.set(1, 0.25, 1.4); S.body.add(mark);
    const head = M(new T.SphereGeometry(0.13, 10, 8), 0xffffff); head.position.set(0, 0.03, 0.27); S.body.add(head);
    const eyes = [];
    [[-0.05, 0.1, 0.38, 0.035], [0.05, 0.1, 0.38, 0.035], [-0.1, 0.12, 0.34, 0.022], [0.1, 0.12, 0.34, 0.022], [-0.04, 0.16, 0.34, 0.018], [0.04, 0.16, 0.34, 0.018], [-0.12, 0.08, 0.3, 0.015], [0.12, 0.08, 0.3, 0.015]]
      .forEach(([x, y, z, r]) => { const e = M(new T.SphereGeometry(r, 8, 6), 0x000000, { glow: 1, outline: false }); e.position.set(x, y, z); S.body.add(e); eyes.push(e); });
    [-1, 1].forEach(sd => { const f = M(new T.ConeGeometry(0.03, 0.12, 5), 0x1a1418); f.position.set(sd * 0.04, -0.06, 0.38); f.rotation.x = Math.PI * 0.85; S.body.add(f); });
    let nLegs = 0;
    function legsFor(n) {
      if (n === nLegs) return; nLegs = n;
      while (S.legs.length < 8) { const L = KIT.leg(scene); L.side = S.legs.length % 2 ? 1 : -1; L.pair = Math.floor(S.legs.length / 2); S.legs.push(L); }
      S.legs.forEach((L, i) => { L.show(i < n); L.foot = null; L.t = -1; });
    }
    S.pounce = () => { if (S.air) return; S.air = true; S.vy = 6; const f = Math.max(2, Math.hypot(S.vel.x, S.vel.z)); S.vel.x = Math.sin(S.yaw) * f * 1.6; S.vel.z = Math.cos(S.yaw) * f * 1.6; };
    S.rear = () => { S.rearT = 0.9; };
    const hipL = new T.Vector3(), hip = new T.Vector3(), out = new T.Vector3(), mv = new T.Vector3(), up = new T.Vector3(0, 1, 0);
    S.update = (dt, input, camYaw) => {
      const n = v('spider.legs', 8), size = v('spider.size', 1), legLen = v('spider.legLen', 0.9), spread = v('spider.spread', 0.75), height = v('spider.height', 0.35) * Math.max(0.6, size);
      const speed = v('spider.speed', 2.5), turn = v('spider.turn', 5), step = v('spider.step', 0.4), kneeUp = v('spider.kneeUp', 1.2), tarsusOn = v('spider.tarsus', 1), gait = v('spider.gait', 0);
      legsFor(n);
      // moving: the stick turned to follow the camera; the body turns to face where it walks
      const c = Math.cos(camYaw), s = Math.sin(camYaw), ix = input.x * c + input.z * s, iz = -input.x * s + input.z * c, mag = Math.min(1, Math.hypot(ix, iz));
      if (!S.air) { const k = 1 - Math.exp(-8 * dt); S.vel.x += (ix * speed - S.vel.x) * k; S.vel.z += (iz * speed - S.vel.z) * k; }
      if (mag > 0.15 && !S.air) { let d = Math.atan2(ix, iz) - S.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); S.yaw += Math.max(-turn * dt, Math.min(turn * dt, d)); }
      const turning = dt > 0 ? Math.atan2(Math.sin(S.yaw - S.lastYaw), Math.cos(S.yaw - S.lastYaw)) / dt : 0; S.lastYaw = S.yaw;
      S.pos.x += S.vel.x * dt; S.pos.z += S.vel.z * dt;
      if (S.block) S.block(S.pos, 0.4 * size);
      const sp = Math.hypot(S.vel.x, S.vel.z);
      mv.set(S.vel.x, 0, S.vel.z); if (sp > 0.05) mv.multiplyScalar(1 / sp); else mv.set(Math.sin(S.yaw), 0, Math.cos(S.yaw)).multiplyScalar(0);
      S.rearT -= dt;
      // colours
      const sk = SKINS[v('spider.skin', 0)]; colA.setHex(sk[1]); colB.setHex(sk[2]); legCol.copy(colA).multiplyScalar(0.8);
      let restyle = false;
      for (const [m, col] of [[thorax, colA], [abdomen, colA], [head, colA], [mark, colB]]) if (m.userData.col.getHex() !== col.getHex()) { m.userData.col.copy(col); restyle = true; }
      const glow = v('spider.eyes', 0);
      for (const e of eyes) e.material.color.setRGB(glow, glow * glow * 0.11, glow * glow * 0.09);   // red, white-hot at 3 (so bloom catches only the eyes)
      // where the body sits: Height over the ground under its feet, tilted to their slope, on springs
      const feet = S.legs.filter(L => L.on && L.foot);
      let gy = g(S.pos.x, S.pos.z), front = 0, back = 0, left = 0, right = 0, nf = 0, nb = 0, nl = 0, nr = 0;
      if (feet.length) {
        gy = 0; for (const L of feet) gy += g(L.foot.x, L.foot.z); gy /= feet.length;
        for (const L of feet) { const fy = g(L.foot.x, L.foot.z), lx = L.foot.x - S.pos.x, lz = L.foot.z - S.pos.z, fw = lx * Math.sin(S.yaw) + lz * Math.cos(S.yaw), sd = lx * Math.cos(S.yaw) - lz * Math.sin(S.yaw);
          if (fw > 0) { front += fy; nf++; } else { back += fy; nb++; } if (sd > 0) { left += fy; nl++; } else { right += fy; nr++; } }
      }
      const reach = legLen * (spread + 0.3);
      const pitch = nf && nb ? Math.atan2(back / nb - front / nf, reach * 1.2) : 0, roll = nl && nr ? Math.atan2(left / nl - right / nr, reach * 1.2) : 0;
      const [bf, bz] = [v('spider.bobF', 3), v('spider.bobZ', 0.5)];
      const want = gy + height + (S.rearT > 0 ? 0.15 * size : 0);
      if (!S.hS) S.hS = new KIT.Spring(1, [want]);
      if (S.air) {
        S.vy -= 18 * dt; S.y += S.vy * dt;
        if (S.y <= want && S.vy < 0) { S.air = false; S.y = want; S.hS.reset([want - 0.25 * size]); for (const L of S.legs) { L.foot = null; L.t = -1; } }
      } else S.y = S.hS.step(dt, [want], bf, bz, 0)[0];
      const tl = S.tS.step(dt, [Math.max(-0.6, Math.min(0.6, pitch)) - (S.rearT > 0 ? 0.35 : 0), Math.max(-0.6, Math.min(0.6, roll))], bf, bz, 0);
      S.body.position.set(S.pos.x, S.y, S.pos.z); S.body.rotation.set(0, 0, 0); S.body.rotateY(S.yaw); S.body.rotateX(tl[0]); S.body.rotateZ(tl[1]);
      S.body.scale.setScalar(size); S.body.updateMatrixWorld(true);
      // the legs
      const lay = LAYOUT[n], stepT = Math.max(0.08, Math.min(0.3, (0.5 * step) / Math.max(0.3, sp))) * v('spider.stepTime', 1);
      const loose = v('spider.loose', 0.6), now = performance.now() / 1000;
      const busy = (j) => S.legs[j] && S.legs[j].on && S.legs[j].t >= 0, group = (L) => (L.pair + (L.side > 0 ? 1 : 0)) % 2;
      for (let i = 0; i < n; i++) {
        const L = S.legs[i], [deg, mul] = lay[L.pair], ang = S.yaw + L.side * (deg * Math.PI) / 180, ll = legLen * mul;
        out.set(Math.sin(ang), 0, Math.cos(ang));
        hipL.set(Math.sin(L.side * (deg * Math.PI) / 180) * 0.2, 0, Math.cos(L.side * (deg * Math.PI) / 180) * 0.2);
        hip.copy(hipL); S.body.localToWorld(hip);
        const a = ll * 0.55, b = ll * 0.6, tar = tarsusOn ? ll * 0.22 : 0;
        // where the foot wants to be: out at Spread, but pulled in until it is well inside the leg's reach (a tall body
        // with the foot near the end of its reach made every step an emergency one)
        let dOut = 0.2 * size + ll * spread; const rest = new T.Vector3();
        for (let k = 0; k < 6; k++) {
          rest.set(S.pos.x + out.x * dOut, 0, S.pos.z + out.z * dOut); rest.y = g(rest.x, rest.z) + tar;
          if (rest.distanceTo(hip) <= (a + b) * 0.8) break; dOut *= 0.85;
        }
        rest.y -= tar;
        // which way this foot should lead: the way its own resting spot is moving (around the body when it turns)
        if (!L.restV) { L.restV = new T.Vector3(); L.prevRest = rest.clone(); }
        if (dt > 0) { L.restV.lerp(new T.Vector3((rest.x - L.prevRest.x) / dt, 0, (rest.z - L.prevRest.z) / dt), 1 - Math.exp(-12 * dt)); }
        L.prevRest.copy(rest);
        const rv = L.restV.length(), ldir = rv > 0.05 ? L.restV.clone().multiplyScalar(1 / rv) : new T.Vector3();
        // the gait, and a short gap between any two lifts (Looseness), so a group ripples instead of lifting as one
        const gap = now - S.lastLift > stepT * 0.22 * loose;
        const free = gap && (gait === 2 ? true : gait === 1 ? !busy(i ^ 1) && !busy(i + 2) && !busy(i - 2)
          : !S.legs.some((O, j) => j < n && O.t >= 0 && group(O) !== group(L)));
        const o = { hip: hip.clone(), rest, dir: ldir, step, stepT, lead: step * 0.6 * Math.min(1, rv / 0.5), loose, settle: sp < 0.15 && Math.abs(turning) < 0.2, lift: ll * 0.3, reach: a + b + tar, free, ground: g,
          a, b, tarsus: tar, pole: new T.Vector3().copy(out).multiplyScalar(0.5).addScaledVector(up, kneeUp), width: 0.035 * Math.max(0.5, size) * (n === 4 ? 1.8 : 1), colour: legCol };
        if (S.air) {   // in the air: legs tucked under, feet following the body
          L.foot = L.foot || rest.clone(); L.foot.lerp(new T.Vector3().copy(hip).addScaledVector(out, ll * 0.45).addScaledVector(up, -ll * 0.35), 1 - Math.exp(-20 * dt)); L.t = -1;
        } else if (S.rearT > 0 && L.pair === 0) {   // rearing: the front legs up and out
          L.foot = L.foot || rest.clone(); L.foot.lerp(new T.Vector3().copy(hip).addScaledVector(out, ll * 0.5).addScaledVector(up, ll * 0.6), 1 - Math.exp(-12 * dt)); L.t = -1; L.down = 0; L.rearing = true;
        } else {
          if (L.rearing) { L.rearing = false; L.from.copy(L.foot); L.t = 0; }
          const was = L.t; L.plan(dt, o); if (was < 0 && L.t >= 0) S.lastLift = now;
        }
        L.pose(o); if (L.dirty) { restyle = true; L.dirty = false; }
      }
      if (restyle) KIT.restyle();
      S.target.position.set(S.pos.x, S.y - height * 0.5, S.pos.z);
    };
    (KIT.spiders = KIT.spiders || []).push(S);   // for tests
    return S;
  };
  LAB.shelf('spider', 'Spider', () => [
    { id: 'legs', label: 'Legs', help: 'How many', min: 4, max: 8, step: 2, value: 8 },
    { id: 'legLen', label: 'Leg length', help: 'Metres, hip to toe', min: 0.3, max: 3, step: 0.1, value: 0.9 },
    { id: 'spread', label: 'Spread', help: 'How far out the feet stand (times leg length)', min: 0.3, max: 1.2, step: 0.05, value: 0.75 },
    { id: 'height', label: 'Height', help: 'Body above the ground under its feet', min: 0.1, max: 1.6, step: 0.05, value: 0.35 },
    { id: 'kneeUp', label: 'Knee height', help: 'How high the knees arch', min: 0, max: 3, step: 0.1, value: 1.2 },
    { id: 'tarsus', label: 'Tarsus', help: 'A last piece of leg pointing down to the foot', kind: 'onoff', value: 1 },
    { id: 'step', label: 'Step', help: 'How far a foot falls behind before it steps', min: 0.1, max: 1.5, step: 0.05, value: 0.4 },
    { id: 'stepTime', label: 'Step time', help: 'Slower or quicker steps', min: 0.4, max: 3, step: 0.1, value: 1, fmt: (x) => '×' + x.toFixed(1) },
    { id: 'loose', label: 'Looseness', help: 'Each step a little different and legs lifting a moment apart: 0 is a machine', min: 0, max: 1, step: 0.05, value: 0.6 },
    { id: 'gait', label: 'Gait', help: 'Which legs may step together', min: 0, max: 2, step: 1, value: 0, fmt: (x) => GAITS[x] },
    { id: 'speed', label: 'Speed', help: 'Metres a second', min: 0.5, max: 8, step: 0.25, value: 2.5 },
    { id: 'turn', label: 'Turn', help: 'How fast it turns to face where it walks', min: 1, max: 12, step: 0.5, value: 5 },
    { id: 'size', label: 'Body size', help: 'Body only; legs have their own length', min: 0.3, max: 2.5, step: 0.05, value: 1 },
    { id: 'bobF', label: 'Bob speed', help: 'Spring of the body over its feet: low floats, high is stiff', min: 0.5, max: 8, step: 0.1, value: 3, fmt: (x) => x.toFixed(1) + ' Hz' },
    { id: 'bobZ', label: 'Bob settle', help: 'Low bounces after every step', min: 0.05, max: 2, step: 0.05, value: 0.5 },
    { id: 'skin', label: 'Skin', help: 'Body colour and its mark', min: 0, max: SKINS.length - 1, step: 1, value: 0, fmt: (x) => SKINS[x][0] },
    { id: 'eyes', label: 'Eye glow', help: 'Red light in its eyes', min: 0, max: 3, step: 0.25, value: 0 }
  ]);
})();
