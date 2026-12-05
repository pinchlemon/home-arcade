// Ingredient: Walker. The basis for anything with legs: the mechanics of Karim Beyrouti's Wire Centipede
// (karimbeyrouti.github.io/26/12/05/wire-centipede, his @rainforest/creatures), written again here in our own code.
// Three layers, each simple on its own:
//   1. A ROOT moved by the controls (speed and turning, each with its own acceleration). It knows nothing of legs.
//   2. LEGS. Each foot has an ideal spot (its rest, carried with the root over the ground). A planted foot stays put;
//      how far it is from its ideal is its stretch. WAVE gait: one clock (phase) runs at cadence = speed x duty /
//      stride; each leg reads it a little later than the one in front (1 / legs-a-wave of a cycle per row, its other
//      side Across later), and lifts when its own reading passes a whole number: a wave of steps runs down the body.
//      GROUPS gait: legs in groups (a spider's two tetrapods) take turns, the most stretched group first. Either way a
//      foot stretched past Max stretch steps whatever, if its neighbours are down; standing still, a foot further than
//      Tidy from its ideal steps back in (and later tidies to less).
//      A step lasts its swing time (the part of a cycle not on the ground) and aims where the ideal WILL be when it
//      lands plus half a stance more, so the stance is centred under the hip; it keeps re-aiming for the first 60%.
//      The foot travels an eased arc, never through the ground.
//   3. The BODY rides the feet: a plane fitted through the planted feet (and the stepping ones, weighed less), its
//      height and tilt (Lean) followed by springs (Stiffness), dipping a little for each lifted leg (Bob) and breathing
//      when still; its heading lags the root's (Turn lag).
//   A trunk can BEND (plan.spine): into a turn it curves along an arc, the angle eased by a spring and never more than
//   Bend, so it twists left and right but can't fold round on itself; hips, ideal spots and legs all follow the curve.
//   Then each leg is solved to reach its foot: coxa turned toward it (and lifted), femur and tibia by two-bone IK in
//   that plane (knee up), a tarsus held at a set pitch.
// Antennae and other feelers: KIT.feeler, a chain of springs following a pose that sweeps, curls and taps the ground.
//   const W = KIT.walker(plan, ground); W.update(dt, { forward, strafe, turn }); W.legs[i].pose = { hip, coxaEnd, knee, ankle, foot }
//   plan.legs: [{ hip: [x, y, z] (body space: +z forward, +x left), rest: [x, z], row, side (-1 right, 1 left), group,
//     coxa, femur, tibia, tarsus, coxaLift, tarsusPitch }], plan.spine: { z0 (its middle), length } to let it bend.
//   W.bent(x, y, z, out) -> the bend angle there, out the bent body-space point. ground(x, z) -> height. Settings come from the Walk shelf.
(() => {
  const T = LAB.game.THREE;
  const v = (id, d) => LAB.get(id) ?? d;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const arc = (t, skew = 0.15) => { t = clamp(t, 0, 1); return Math.sin(Math.PI * (t + skew * t * (1 - t))); };   // peaks a little early
  const wrap = (a) => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a <= -Math.PI ? a + Math.PI * 2 : a; };
  const Y = new T.Vector3(0, 1, 0);
  // a critically damped spring, solved exactly (steady at any step size): x chases target at stiffness k (1/s)
  function chase(x, vel, target, k, dt) { const y = x - target, i = vel + y * k, e = Math.exp(-k * dt); return [target + (y + i * dt) * e, (vel - i * k * dt) * e]; }
  class Spring1 { constructor(k, x = 0) { this.k = k; this.x = x; this.v = 0; } reset(x) { this.x = x; this.v = 0; } to(t, dt) { [this.x, this.v] = chase(this.x, this.v, t, this.k, dt); return this.x; } }
  class Spring3 {
    constructor(k) { this.k = k; this.x = new T.Vector3(); this.v = new T.Vector3(); }
    reset(p) { this.x.copy(p); this.v.set(0, 0, 0); }
    to(p, dt) { for (const c of ['x', 'y', 'z']) [this.x[c], this.v[c]] = chase(this.x[c], this.v[c], p[c], this.k, dt); return this.x; }
  }
  KIT.WalkSpring = { Spring1, Spring3, chase };

  // the Walk shelf, in metres: a creature's recipe sets them for its size
  const GAITS = ['WAVE', 'GROUPS'];
  function settings() {
    return {
      gait: v('walk.gait', 0), direction: v('walk.retro', 0) ? -1 : 1, legsPerWave: v('walk.legsPerWave', 10), across: v('walk.across', 0.5),
      dutyWalk: v('walk.dutyWalk', 0.7), dutyRun: v('walk.dutyRun', 0.4), strideWalk: v('walk.strideWalk', 0.43), strideRun: v('walk.strideRun', 0.64), runPace: v('walk.runPace', 11),
      leastSwing: 0.045, mostSwing: 0.4, stepHeight: v('walk.stepHeight', 0.16), maxStretch: v('walk.maxStretch', 0.8), threshold: v('walk.tidy', 0.26), tidyAfter: 0.4, tidy: 0.45,
      overshoot: 0.5, join: 0.3, stepSpeed: v('walk.stepSpeed', 6),
      ride: v('walk.ride', 0.14), stiffness: v('walk.stiffness', 22), tilt: v('walk.tilt', 0.75), bob: v('walk.bob', 0.006), breathe: v('walk.breathe', 0.003), breathePeriod: 2.2, turnLag: v('walk.turnLag', 30),
      bend: (v('walk.bend', 60) * Math.PI) / 180, bendSpeed: v('walk.bendSpeed', 6),
      speed: v('walk.speed', 2), sprint: v('walk.sprint', 12), turnRate: (v('walk.turnRate', 150) * Math.PI) / 180, accel: v('walk.accel', 23), turnAccel: 16
    };
  }

  KIT.walker = (plan, ground) => {
    const g = ground || (() => 0);
    const W = {
      root: { p: new T.Vector3(), heading: 0, vel: new T.Vector3(), turn: 0 },
      body: { p: new T.Vector3(), q: new T.Quaternion(), up: new T.Vector3(0, 1, 0), heading: 0 },
      legs: [], phase: 0, cadence: 0, duty: 0.7, stride: 0.4, time: 0, stillFor: 0, stillness: 1, sprint: false, lastGroup: -1, pace: 0
    };
    const hS = new Spring1(22), upS = new Spring3(22), headS = new Spring1(30);
    W.legs = plan.legs.map((c) => ({
      c, hip: new T.Vector3(...c.hip), rest: c.rest, foot: new T.Vector3(), planted: new T.Vector3(), ideal: new T.Vector3(), start: new T.Vector3(), target: new T.Vector3(),
      stepping: false, t: 0, dur: 0.2, lead: 0, stretch: 0, steps: 0, now: 0, was: 0,
      pose: { hip: new T.Vector3(), coxaEnd: new T.Vector3(), knee: new T.Vector3(), ankle: new T.Vector3(), foot: new T.Vector3(), out: new T.Vector3(), up: new T.Vector3() }
    }));
    // neighbours: the legs beside it on its side, and its partner across
    W.legs.forEach((L, i) => { L.near = W.legs.flatMap((M, j) => (j !== i && ((M.c.side === L.c.side && Math.abs(M.c.row - L.c.row) === 1) || (M.c.side !== L.c.side && M.c.row === L.c.row)) ? [j] : [])); });
    W.longest = Math.max(...plan.legs.map((c) => c.coxa + c.femur + c.tibia + (c.tarsus || 0)));
    const groups = new Map(); for (const L of W.legs) groups.set(L.c.group, (groups.get(L.c.group) || 0) + 1);
    W.together = Math.max(1, ...groups.values());

    const fwd = (h, o) => o.set(Math.sin(h), 0, Math.cos(h));
    // the bend: an arc through the trunk's middle, curvature = angle / length. bent() maps a body-space point onto it
    const spine = plan.spine || null, bendS = new Spring1(6); W.bend = 0;
    W.bent = (x, y, z, out) => {
      const k = spine ? W.bend / spine.length : 0;
      if (Math.abs(k) < 1e-7) { out.set(x, y, z); return 0; }
      const th = k * (z - spine.z0), X = (1 - Math.cos(th)) / k, Z = Math.sin(th) / k;
      out.set(X + x * Math.cos(th), y, spine.z0 + Z - x * Math.sin(th)); return th;
    };
    const tBent = new T.Vector3();
    function idealAt(L, p, h, out) {   // its rest spot, carried by a root at p facing h, on the ground
      W.bent(L.rest[0], 0, L.rest[1], tBent); const rx = tBent.x, rz = tBent.z, c = Math.cos(h), s = Math.sin(h);
      out.set(p.x + rx * c + rz * s, 0, p.z - rx * s + rz * c); out.y = g(out.x, out.z); return out;
    }
    const aim = (L, ahead, out) => idealAt(L, tmpP.copy(W.root.p).addScaledVector(W.root.vel, ahead), W.root.heading + W.root.turn * ahead, out);
    const tmpP = new T.Vector3(), tA = new T.Vector3(), tB = new T.Vector3(), tC = new T.Vector3(), m4 = new T.Matrix4(), qi = new T.Quaternion();

    W.reset = (p, heading = 0) => {
      W.root.p.copy(p); W.root.p.y = g(p.x, p.z); W.root.heading = heading; W.root.vel.set(0, 0, 0); W.root.turn = 0;
      for (const L of W.legs) { idealAt(L, W.root.p, heading, L.ideal); L.planted.copy(L.ideal); L.foot.copy(L.ideal); L.stepping = false; L.t = 0; L.stretch = 0; }
      const S = settings(); W.fit(S);
      hS.reset(W.want.y); upS.reset(W.wantUp); headS.reset(heading);
      W.body.p.copy(W.want); W.body.up.copy(W.wantUp); W.body.heading = heading; orient(); W.solve();
    };

    // ---- the gaits
    function swingTime(S) { return W.cadence > 0 ? clamp((1 - W.duty) / W.cadence, S.leastSwing, S.mostSwing) : S.mostSwing; }
    function stanceTime(S) { return W.cadence > 0 ? W.duty / W.cadence : (S.mostSwing * W.duty) / (1 - W.duty); }
    const free = (i) => W.legs[i].near.every((j) => !W.legs[j].stepping);
    function chooseWave(dt, S, moving, threshold) {
      const run = ease(W.pace / Math.max(1e-6, S.runPace));
      W.duty = clamp(S.dutyWalk + (S.dutyRun - S.dutyWalk) * run, 0.05, 0.95);
      W.stride = Math.max(1e-4, S.strideWalk + (S.strideRun - S.strideWalk) * run);
      W.cadence = W.pace > 1e-4 ? Math.min((W.pace * W.duty) / W.stride, (1 - W.duty) / S.leastSwing) : 0;
      W.phase += W.cadence * dt;
      const per = 1 / Math.max(1, S.legsPerWave), sp = Math.hypot(W.root.vel.x, W.root.vel.z), out = [];
      W.legs.forEach((L, i) => {
        L.was = L.now; L.now = W.phase + S.direction * L.c.row * per + (L.c.side > 0 ? S.across : 0);
        if (L.stepping) return;
        const due = Math.floor(L.now) > Math.floor(L.was);
        const ahead = sp > 1e-6 ? ((L.planted.x - L.ideal.x) * W.root.vel.x + (L.planted.z - L.ideal.z) * W.root.vel.z) / sp : 0;
        if (moving && due && ahead < W.stride * 0.25 && L.stretch > W.stride * 0.05) out.push(i);
        else if (free(i) && (L.stretch > S.maxStretch || (!moving && L.stretch > threshold))) out.push(i);
      });
      return out;
    }
    function chooseGroups(S, threshold) {
      const out = [], stepping = W.legs.filter((L) => L.stepping);
      if (!stepping.length) {   // none in the air: the group most out of place goes (not the same one twice if it's close)
        const worst = new Map(); for (const L of W.legs) { const r = L.stretch / threshold; if (r > 1 && r > (worst.get(L.c.group) || 0)) worst.set(L.c.group, r); }
        const ranked = [...worst].sort((a, b) => b[1] - a[1]);
        if (ranked.length) {
          const pick = ranked[1] && ranked[0][0] === W.lastGroup && ranked[1][1] >= ranked[0][1] * 0.97 ? ranked[1][0] : ranked[0][0];
          W.legs.forEach((L, i) => { if (L.c.group === pick && L.stretch > threshold * S.join && free(i)) out.push(i); });
          if (out.length) W.lastGroup = pick;
        }
      } else {
        const grp = stepping[0].c.group;
        W.legs.forEach((L, i) => { if (!L.stepping && L.c.group === grp && L.stretch > threshold && free(i)) out.push(i); });
      }
      W.legs.forEach((L, i) => { if (!L.stepping && !out.includes(i) && L.stretch > S.maxStretch && free(i)) out.push(i); });
      return out;
    }
    function lift(L, S) {
      const wave = S.gait === 0;
      L.dur = wave ? swingTime(S) : clamp((0.85 * S.threshold) / Math.max(W.pace, 1e-6), 0.35 / S.stepSpeed, 1 / S.stepSpeed);
      L.lead = wave ? stanceTime(S) / 2 : 0;
      L.stepping = true; L.t = 0; L.start.copy(L.foot);
      aim(L, wave ? L.dur + L.lead : L.dur * (1 + S.overshoot), L.target);
      if (W.onLift) W.onLift(L);
    }
    function swing(L, dt, S) {
      L.t = Math.min(1, L.t + dt / L.dur);
      if (L.t < 0.6) aim(L, S.gait === 0 ? L.dur * (1 - L.t) + L.lead : L.dur * (1 - L.t + S.overshoot), L.target);   // keeps aiming while it can
      if (L.t >= 1) { L.stepping = false; L.t = 0; L.foot.copy(L.target); L.planted.copy(L.target); L.steps++; if (W.onLand) W.onLand(L); return; }
      L.foot.lerpVectors(L.start, L.target, ease(L.t)); L.foot.y += arc(L.t) * S.stepHeight;
      const floor = g(L.foot.x, L.foot.z) + S.stepHeight * 0.45 * arc(L.t); if (L.foot.y < floor) L.foot.y = floor;
    }

    // ---- the body: a plane through the feet (weighted least squares about their centre)
    W.want = new T.Vector3(); W.wantUp = new T.Vector3(0, 1, 0);
    W.fit = (S) => {
      let sw = 0, mx = 0, my = 0, mz = 0; const pts = [];
      for (const L of W.legs) {
        let w = 1, p = L.planted;
        if (L.stepping) { p = tA.lerpVectors(L.start, L.target, ease(L.t)).clone(); w = 1 - 0.6 * arc(L.t); }
        pts.push([p.x - W.root.p.x, p.y - W.root.p.y, p.z - W.root.p.z, w]); sw += w;
      }
      for (const [x, y, z, w] of pts) { mx += w * x; my += w * y; mz += w * z; } mx /= sw; my /= sw; mz /= sw;
      let xx = 0, xz = 0, zz = 0, xy = 0, zy = 0;
      for (const [x, y, z, w] of pts) { const dx = x - mx, dy = y - my, dz = z - mz; xx += w * dx * dx; xz += w * dx * dz; zz += w * dz * dz; xy += w * dx * dy; zy += w * dz * dy; }
      const det = xx * zz - xz * xz; let a = 0, b = 0;
      if (Math.abs(det) > 1e-9 * Math.max(xx, zz, 1e-30) ** 2) { a = (xy * zz - zy * xz) / det; b = (zy * xx - xy * xz) / det; }
      const h = my - a * mx - b * mz;   // the plane's height under the root
      W.wantUp.set(-a, 1, -b).normalize().lerp(Y, 1 - S.tilt).normalize();
      W.want.set(W.root.p.x, W.root.p.y + h, W.root.p.z).addScaledVector(W.wantUp, S.ride);
    };
    const fw = new T.Vector3(), rt = new T.Vector3();
    function orient() {
      fwd(W.body.heading, fw); fw.addScaledVector(W.body.up, -fw.dot(W.body.up)).normalize();
      rt.crossVectors(W.body.up, fw).normalize();   // +x: left
      m4.makeBasis(rt, W.body.up, fw); W.body.q.setFromRotationMatrix(m4);
    }

    // ---- one tick
    function tick(dt, ctl, S) {
      W.time += dt;
      const r = W.root, top = W.sprint ? S.sprint : S.speed;
      // the root: speed and turning, each eased
      fwd(r.heading, fw); rt.set(fw.z, 0, -fw.x);
      const fo = clamp(ctl.forward || 0, -1, 1) * top, st = clamp(ctl.strafe || 0, -1, 1) * top;
      tA.set(fw.x * fo + rt.x * st, 0, fw.z * fo + rt.z * st).sub(r.vel); const most = S.accel * dt; if (tA.length() > most) tA.setLength(most); r.vel.add(tA);
      const wantTurn = clamp(ctl.turn || 0, -1, 1) * S.turnRate; r.turn += clamp(wantTurn - r.turn, -S.turnAccel * dt, S.turnAccel * dt);
      r.heading += r.turn * dt; r.p.addScaledVector(r.vel, dt); r.p.y = g(r.p.x, r.p.z);
      if (spine) { bendS.k = S.bendSpeed; W.bend = bendS.to(S.bend * clamp(r.turn / Math.max(1e-6, S.turnRate), -1, 1), dt); }
      W.pace = Math.hypot(r.vel.x, r.vel.z) + Math.abs(r.turn) * W.longest * 0.6;
      const moving = W.pace > 0.01;
      W.stillFor = moving ? 0 : W.stillFor + dt;
      for (const L of W.legs) { idealAt(L, r.p, r.heading, L.ideal); L.stretch = L.stepping ? 0 : L.planted.distanceTo(L.ideal); }
      const threshold = S.threshold * (W.stillFor > S.tidyAfter ? S.tidy : 1);
      const lifts = S.gait === 0 ? chooseWave(dt, S, moving, threshold) : chooseGroups(S, threshold);
      if (S.gait !== 0) { W.cadence = 0; }
      for (const i of lifts) lift(W.legs[i], S);
      for (const L of W.legs) if (L.stepping) swing(L, dt, S);
      // the body
      W.fit(S);
      W.stillness += ((moving ? 0 : 1) - W.stillness) * (1 - Math.exp(-dt * 2.5));
      let lifted = 0; for (const L of W.legs) if (L.stepping) lifted += arc(L.t);
      const breathe = S.breathe * W.stillness * Math.sin((W.time * Math.PI * 2) / S.breathePeriod);
      W.want.addScaledVector(W.wantUp, breathe - (S.bob * lifted) / W.together);
      hS.k = upS.k = S.stiffness; headS.k = S.turnLag;
      W.body.p.set(W.want.x, hS.to(W.want.y, dt), W.want.z);
      const floor = g(W.body.p.x, W.body.p.z) + S.ride * 0.35; if (W.body.p.y < floor) { W.body.p.y = floor; hS.x = floor; hS.v = Math.max(0, hS.v); }
      W.body.up.copy(upS.to(W.wantUp, dt)).normalize();
      W.body.heading = S.turnLag > 0 ? headS.to(headS.x + wrap(r.heading - headS.x), dt) : r.heading;
      orient();
    }
    W.update = (dt, ctl) => {
      const S = settings(); let left = Math.min(Math.max(0, dt), 0.1);
      while (left > 1e-9) { const h = Math.min(left, 1 / 60); tick(h, ctl, S); left -= h; }
      W.solve();
    };

    // ---- each leg solved to reach its foot (in the body's own space, then back out)
    W.solve = () => {
      qi.copy(W.body.q).invert();
      for (const L of W.legs) {
        const c = L.c, P = L.pose, H = L.hip, Hb = tC, th = W.bent(H.x, H.y, H.z, Hb), co = Math.cos(th), si = Math.sin(th);
        // into the hip's own unbent frame: the foot relative to the bent hip, turned back by the bend there
        const F = tA.copy(L.foot).sub(W.body.p).applyQuaternion(qi).sub(Hb); { const x = F.x, z = F.z; F.x = x * co - z * si; F.z = x * si + z * co; } F.add(H);
        let dx = F.x - H.x, dz = F.z - H.z; if (Math.hypot(dx, dz) < 1e-6) { dx = L.rest[0] - H.x; dz = L.rest[1] - H.z; }
        const yaw = Math.atan2(dx, dz), out = P.out.set(Math.sin(yaw), 0, Math.cos(yaw)), lift = c.coxaLift || 0;
        P.hip.copy(H); P.coxaEnd.copy(H).addScaledVector(out, c.coxa * Math.cos(lift)).addScaledVector(Y, c.coxa * Math.sin(lift));
        const tar = c.tarsus || 0, pitch = c.tarsusPitch ?? 0.35;
        const A = tB.copy(F).addScaledVector(out, -tar * Math.cos(pitch)).addScaledVector(Y, tar * Math.sin(pitch));   // where the ankle must be
        let p = (A.x - P.coxaEnd.x) * out.x + (A.z - P.coxaEnd.z) * out.z, u = A.y - P.coxaEnd.y;
        const a = c.femur, b = c.tibia, want = Math.hypot(p, u), d = clamp(want, Math.abs(a - b) * 1.001 + 1e-4, (a + b) * 0.995);
        const base = Math.atan2(u, p), f = base + Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));   // knee up
        P.knee.copy(P.coxaEnd).addScaledVector(out, a * Math.cos(f)).addScaledVector(Y, a * Math.sin(f));
        p *= d / Math.max(want, 1e-9); u *= d / Math.max(want, 1e-9);
        P.ankle.copy(P.coxaEnd).addScaledVector(out, p).addScaledVector(Y, u);
        P.foot.copy(P.ankle).addScaledVector(out, tar * Math.cos(pitch)).addScaledVector(Y, -tar * Math.sin(pitch));
        for (const k of ['hip', 'coxaEnd', 'knee', 'ankle', 'foot']) { const q = P[k].sub(H), x = q.x, z = q.z; q.x = x * co + z * si; q.z = -x * si + z * co; q.add(Hb).applyQuaternion(W.body.q).add(W.body.p); }
        { const x = out.x, z = out.z; out.x = x * co + z * si; out.z = -x * si + z * co; } P.out.applyQuaternion(W.body.q); P.up.copy(Y).applyQuaternion(W.body.q);
      }
    };
    W.reset(new T.Vector3(), 0);
    return W;
  };

  // ---- steering helpers: toward a point, and wandering by itself
  KIT.steerTo = (W, at, ctl, slow = 1, near = 0.15) => {
    const dx = at.x - W.root.p.x, dz = at.z - W.root.p.z, d = Math.hypot(dx, dz);
    if (d < near) { ctl.forward = ctl.turn = ctl.strafe = 0; return true; }
    const off = wrap(Math.atan2(dx, dz) - W.root.heading);
    ctl.turn = clamp(off * 2.2, -1, 1); ctl.forward = Math.max(0, Math.cos(off)) ** 3 * clamp(d / slow, 0.25, 1); ctl.strafe = 0; return false;
  };
  KIT.wander = (seed = 1, radius = 6) => {
    let s = seed * 9301 + 49297; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const w = { from: 0, to: rnd() * 2 - 1, along: 0, span: 1, resting: 0, walking: 4 + rnd() * 5 };
    w.next = (dt, W, ctl) => {
      w.along += dt / w.span;
      if (w.along >= 1) { w.along -= Math.floor(w.along); w.from = w.to; w.to = (rnd() * 2 - 1) * (rnd() < 0.3 ? 1 : 0.45); w.span = 0.8 + rnd() * 1.4; }
      let turn = w.from + (w.to - w.from) * ease(w.along);
      const out = Math.hypot(W.root.p.x, W.root.p.z) - radius;   // too far out: turn for home
      if (out > 0) { const off = wrap(Math.atan2(-W.root.p.x, -W.root.p.z) - W.root.heading), k = clamp(out / 1.5, 0, 1); turn = turn * (1 - k) + clamp(off * 2, -1, 1) * k; }
      if (w.resting > 0) { w.resting -= dt; ctl.forward = ctl.turn = ctl.strafe = 0; if (w.resting <= 0) w.walking = 4 + rnd() * 6; return ctl; }
      w.walking -= dt; if (w.walking <= 0) w.resting = 0.8 + rnd() * 1.6;
      ctl.forward = 0.75 + 0.25 * Math.cos(w.along * Math.PI * 2); ctl.strafe = 0; ctl.turn = clamp(turn, -1, 1) * 0.7; return ctl;
    };
    return w;
  };

  // ---- feelers: antennae and the like. A chain of springs chasing a pose that sweeps side to side, curls and droops,
  // now and then dipping its tip to touch the ground; links keep their length, bend no more than Bend each, stay above
  // the ground.   const F = KIT.feeler({ root, way, side, length, links, curl, droop }, seed); F.update(dt, frame {p, q}, ground, o)
  //   o = { stiffness, tipShare, sweep, lift, period, taps, tapDip, tapTime, give, bend }
  KIT.feeler = (shape, seed = 1) => {
    let s = seed * 7919 + 17; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const n = shape.links + 1, link = shape.length / shape.links;
    const F = { pts: Array.from({ length: n }, () => new T.Vector3()), held: Array.from({ length: n }, () => new T.Vector3()), springs: Array.from({ length: n }, () => new Spring3(20)),
      phase: rnd() * Math.PI * 2, time: 0, nextTap: 0.5 + rnd() * 2.5, tapAt: -1, dip: 0, started: false };
    const w = new T.Vector3(), side = new T.Vector3(), q = new T.Quaternion(), d = new T.Vector3(), prev = new T.Vector3(), L = new T.Vector3();
    function bendTo(dir, from, most) {   // dir no more than `most` radians from `from`
      const c = dir.dot(from); if (c >= Math.cos(most)) return dir;
      side.copy(dir).addScaledVector(from, -c); if (side.lengthSq() < 1e-12) return dir; side.normalize();
      return dir.copy(from).multiplyScalar(Math.cos(most)).addScaledVector(side, Math.sin(most));
    }
    function hold(frame, o) {
      const om = (2 * Math.PI) / Math.max(0.2, o.period), t = F.time;
      const sweep = o.sweep * (0.75 * Math.sin(om * t + F.phase) + 0.25 * Math.sin(2.7 * om * t + 1.3 * F.phase)), up = o.lift * Math.sin(0.8 * om * t + 2.1 * F.phase);
      w.copy(shape.way).applyAxisAngle(Y, sweep); side.crossVectors(w, Y).normalize(); w.applyAxisAngle(side, up);
      L.copy(shape.root); F.held[0].copy(L).applyQuaternion(frame.q).add(frame.p);
      const curl = (shape.curl * shape.side) / (n - 1), droop = shape.droop / (n - 1), dip = (F.dip * o.tapDip * 2) / (n - 1);
      for (let i = 1; i < n; i++) {
        w.applyAxisAngle(Y, -curl * (w.z < 0 ? -1 : 1)); side.crossVectors(w, Y).normalize();
        const k = i / (n - 1); w.applyAxisAngle(side, -droop - (k > 0.5 ? dip * (k - 0.5) * 4 : 0));
        L.addScaledVector(w, link); F.held[i].copy(L).applyQuaternion(frame.q).add(frame.p);
      }
    }
    F.update = (dt, frame, ground, o) => {
      F.time += dt;
      if (o.taps > 0) {   // a tap: the tip dips to the ground and comes back
        if (F.tapAt < 0 && F.time >= F.nextTap) F.tapAt = F.time;
        if (F.tapAt >= 0) { const k = (F.time - F.tapAt) / Math.max(0.05, o.tapTime); if (k >= 1) { F.tapAt = -1; F.dip = 0; F.nextTap = F.time + (0.4 + rnd() * 1.2) / o.taps; } else F.dip = Math.sin(Math.PI * k); }
      } else F.dip = 0;
      hold(frame, o);
      if (!F.started) { F.held.forEach((h, i) => { F.pts[i].copy(h); F.springs[i].reset(h); }); F.started = true; }
      F.pts[0].copy(F.held[0]);
      for (let i = 1; i < n; i++) { F.springs[i].k = o.stiffness * (1 - (1 - o.tipShare) * (i / (n - 1))); F.pts[i].copy(F.springs[i].to(F.held[i], dt)); }
      for (let i = 1; i < n; i++) {
        d.subVectors(F.held[i], F.held[i - 1]).normalize(); L.subVectors(F.pts[i], F.pts[i - 1]); if (L.lengthSq() < 1e-20) L.copy(d); else L.normalize();
        bendTo(L, d, o.give); if (i > 1) { prev.subVectors(F.pts[i - 1], F.pts[i - 2]).normalize(); bendTo(L, prev, o.bend); }
        F.pts[i].copy(F.pts[i - 1]).addScaledVector(L, link);
        const gy = ground(F.pts[i].x, F.pts[i].z) + 0.004; if (F.pts[i].y < gy) { F.pts[i].y = gy; F.pts[i].sub(F.pts[i - 1]).setLength(link).add(F.pts[i - 1]); }
        F.springs[i].x.copy(F.pts[i]);
      }
    };
    return F;
  };

  // ---- drawing: a tapered block from a to b, its top facing `up` (box meshes, so any Stage look applies)
  const boxes = new Map();
  KIT.blockGeo = (taper = 0.8) => {
    if (boxes.has(taper)) return boxes.get(taper);
    const geo = new T.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), P = geo.attributes.position;
    for (let i = 0; i < P.count; i++) if (P.getZ(i) > 0.5) { P.setX(i, P.getX(i) * taper); P.setY(i, P.getY(i) * taper); }
    geo.computeVertexNormals(); boxes.set(taper, geo); return geo;
  };
  const bz = new T.Vector3(), bx = new T.Vector3(), by = new T.Vector3(), bm = new T.Matrix4();
  KIT.placeBlock = (m, a, b, up, w, h) => {
    bz.subVectors(b, a); const len = bz.length(); if (len < 1e-6) { m.visible = false; return; } m.visible = true; bz.multiplyScalar(1 / len);
    bx.crossVectors(up, bz); if (bx.lengthSq() < 1e-10) bx.set(1, 0, 0).cross(bz); bx.normalize(); by.crossVectors(bz, bx);
    bm.makeBasis(bx, by, bz); m.quaternion.setFromRotationMatrix(bm); m.position.copy(a); m.scale.set(w, h, len);
  };

  LAB.shelf('walk', 'Walk', () => [
    { id: 'gait', label: 'Gait', help: 'WAVE: one wave of steps runs along the body (centipedes, millipedes). GROUPS: groups of legs take turns (a spider\'s two sets of four)', min: 0, max: 1, step: 1, value: 0, fmt: (x) => GAITS[x] },
    { id: 'retro', label: 'Wave runs', help: 'TAIL TO HEAD (a house centipede, a millipede: each leg lifts just after the one behind it) or HEAD TO TAIL (a Scolopendra)', min: 0, max: 1, step: 1, value: 0, fmt: (x) => (x ? 'HEAD TO TAIL' : 'TAIL TO HEAD') },
    { id: 'legsPerWave', label: 'Legs a wave', help: 'How many pairs one wave spans. Fewer: short quick ripples; more: long slow sweeps', min: 2, max: 16, step: 0.5, value: 10 },
    { id: 'across', label: 'Left to right', help: 'How far through its cycle a right leg is from its left: 0.5 alternating, 0 in step (a millipede\'s pairs)', min: 0, max: 1, step: 0.05, value: 0.5 },
    { id: 'dutyWalk', label: 'Feet down, walking', help: 'How much of each cycle a foot is on the ground at a walk; the rest it swings', min: 0.3, max: 0.9, step: 0.01, value: 0.7 },
    { id: 'dutyRun', label: 'Feet down, running', help: 'And running: fewer feet down at once, each in the air longer', min: 0.15, max: 0.8, step: 0.01, value: 0.4 },
    { id: 'strideWalk', label: 'Stride, walking', help: 'How far a foot is carried back while down (m). Shorter: quicker steps', min: 0.05, max: 1.5, step: 0.01, value: 0.43 },
    { id: 'strideRun', label: 'Stride, running', help: 'And running', min: 0.05, max: 2, step: 0.01, value: 0.64 },
    { id: 'runPace', label: 'Run pace', help: 'How fast counts as running (m/s): duty and stride ease from walk to run up to it', min: 0.5, max: 30, step: 0.5, value: 11 },
    { id: 'stepHeight', label: 'Step height', help: 'How high a foot lifts at the top of its arc (m)', min: 0.01, max: 1, step: 0.01, value: 0.16 },
    { id: 'maxStretch', label: 'Max stretch', help: 'How far a planted foot may fall from its ideal before it steps whatever the gait says (m): saves it in a sharp turn', min: 0.1, max: 3, step: 0.05, value: 0.8 },
    { id: 'tidy', label: 'Tidy', help: 'Standing still, how far out of place a foot may be before it steps back in (m)', min: 0.02, max: 1.5, step: 0.01, value: 0.26 },
    { id: 'stepSpeed', label: 'Step speed', help: 'GROUPS gait: steps a second at most', min: 1, max: 12, step: 0.5, value: 6 },
    { id: 'ride', label: 'Ride height', help: 'How high the body rides over the plane of its feet (m)', min: 0, max: 2, step: 0.01, value: 0.14 },
    { id: 'stiffness', label: 'Body springs', help: 'How stiff the springs it rides on: lower is heavier, slower to follow its feet', min: 2, max: 40, step: 0.5, value: 22 },
    { id: 'tilt', label: 'Lean', help: 'How far the body leans with the plane of its feet (0: always level)', min: 0, max: 1, step: 0.05, value: 0.75 },
    { id: 'bob', label: 'Bob', help: 'How much it dips for each leg in the air (m)', min: 0, max: 0.1, step: 0.002, value: 0.006 },
    { id: 'breathe', label: 'Breathe', help: 'Standing still, a slow rise and fall (m)', min: 0, max: 0.05, step: 0.001, value: 0.003 },
    { id: 'turnLag', label: 'Turn lag', help: 'How quickly the body swings round after the way it\'s going (lower: lazier)', min: 0, max: 40, step: 1, value: 30 },
    { id: 'bend', label: 'Bend', help: 'Most the trunk curves into a turn (degrees, 0: rigid)', min: 0, max: 120, step: 5, value: 60 },
    { id: 'bendSpeed', label: 'Bend speed', help: 'How quickly it bends and straightens', min: 1, max: 20, step: 0.5, value: 6 },
    { id: 'speed', label: 'Speed', help: 'Top walking speed (m/s)', min: 0.1, max: 10, step: 0.1, value: 2 },
    { id: 'sprint', label: 'Sprint', help: 'Top speed while sprinting (m/s)', min: 0.5, max: 30, step: 0.5, value: 12 },
    { id: 'accel', label: 'Acceleration', help: 'How quickly it gets up to speed and stops (m/s²)', min: 0.5, max: 60, step: 0.5, value: 23 },
    { id: 'turnRate', label: 'Turn rate', help: 'Fastest turn (degrees a second)', min: 10, max: 400, step: 5, value: 150 },
    { id: 'targets', label: 'Show targets', help: 'Each foot\'s ideal spot (pale ring) against the foot (green down, red in the air), where a lifted foot will land, and a bar from each planted foot to its ideal', min: 0, max: 1, step: 1, value: 0, fmt: (x) => (x ? 'ON' : 'OFF') },
    { id: 'chart', label: 'Stepping chart', help: 'Each leg a row, a bar while its foot is down: the wave shows as slanting stripes', min: 0, max: 1, step: 1, value: 0, fmt: (x) => (x ? 'ON' : 'OFF') }
  ]);
})();
