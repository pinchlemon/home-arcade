// Ingredient: Legs. A leg that plants its foot and steps on its own (used by the Creature and the Spider).
//   A foot stays where it was put. When it falls Step away from where it wants to be (rest), and the creature says it
//   may (free: its gait), it steps: an arc lasting stepT, landing lead ahead of rest (keep lead under Step, or it
//   steps again at once) and following rest as the body moves. It then stays down at least 3/4 of stepT. A foot more
//   than 1.8 Steps away, or out of the leg's reach, steps anyway.
//   Two-bone IK bends the knee towards pole. With tarsus, the last piece (the foot) points straight down from an ankle,
//   like a spider's.
// const L = KIT.leg(scene); each frame: L.plan(dt, o) then L.pose(o), with
//   o = { hip, rest, dir (forward), step, stepT, lead, lift (arc height), reach, free, ground(x, z), a, b (bone lengths),
//         tarsus (0 for none), pole (knee direction), width, colour }
(() => {
  const T = LAB.game.THREE, Y = new T.Vector3(0, 1, 0), tmp = new T.Vector3(), dn = new T.Vector3(), U = new T.Vector3();
  const bone = (scene) => { const m = KIT.mesh(new T.CylinderGeometry(1, 0.75, 1, 6).translate(0, 0.5, 0), 0xffffff); scene.add(m); return m; };
  function place(m, a, b, r) {   // a bone mesh from point a to point b
    tmp.subVectors(b, a); const L = tmp.length(); if (L < 1e-5) { m.visible = false; return; }
    m.position.copy(a); m.quaternion.setFromUnitVectors(Y, tmp.multiplyScalar(1 / L)); m.scale.set(r, L, r);
  }
  KIT.leg = (scene) => {
    const toe = KIT.mesh(new T.SphereGeometry(1, 6, 4), 0xffffff); scene.add(toe);
    const L = { foot: null, rest: null, hip: null, from: new T.Vector3(), to: new T.Vector3(), t: -1, down: 9, on: true, steps: 0, vary: [0, 0, 0],
      up: bone(scene), low: bone(scene), tar: bone(scene), toe, knee: new T.Vector3(), ankle: new T.Vector3() };
    KIT.refreshHulls();
    L.show = (on) => { L.on = on; L.up.visible = L.low.visible = L.toe.visible = on; L.tar.visible = on && L.hasTar; };
    L.plan = (dt, o) => {
      const g = o.ground || (() => 0);
      if (!L.foot) { L.foot = o.rest.clone(); L.foot.y = g(L.foot.x, L.foot.z); }
      L.rest = o.rest; L.hip = o.hip;
      if (L.t >= 0) {   // stepping: an arc from where it was to where it wants to be, which keeps moving with the body
        L.to.copy(o.rest).addScaledVector(o.dir, o.lead); L.to.y = g(L.to.x, L.to.z);
        L.t += dt / (o.stepT * (1 + L.vary[1])); const k = Math.min(1, L.t), e = k * k * (3 - 2 * k);
        L.foot.lerpVectors(L.from, L.to, e); L.foot.y += Math.sin(k * Math.PI) * o.lift;
        if (k >= 1) {
          L.t = -1; L.down = 0; L.foot.y = L.to.y; if (L.onLand) L.onLand(L);
          const r = () => Math.random() - 0.5, lo = o.loose || 0;   // the next step's own trigger distance, length and rest
          L.vary = [r() * 0.5 * lo, r() * 0.4 * lo, Math.random() * 0.6 * lo];
        }
        return;
      }
      L.down += dt;
      tmp.set(L.foot.x - o.rest.x, 0, L.foot.z - o.rest.z);
      const far = tmp.length(), outOfReach = L.foot.distanceTo(o.hip) > o.reach;
      const rested = L.down > o.stepT * (0.75 + L.vary[2]);   // a foot that just landed stays down a moment
      const due = far > o.step * (1 + L.vary[0]) || (o.settle && far > o.step * 0.3 && L.down > 0.35 + L.vary[2]);
      if ((rested && ((due && o.free) || far > o.step * 1.8)) || outOfReach) {
        L.from.copy(L.foot); L.to.copy(o.rest).addScaledVector(o.dir, o.lead); L.t = 0; L.steps++;
      }
    };
    L.pose = (o) => {
      const end = L.ankle.copy(L.foot); L.hasTar = !!o.tarsus;
      if (o.tarsus) end.y += o.tarsus;
      const a = o.a, b = o.b;
      tmp.subVectors(end, o.hip); let d = tmp.length(); dn.copy(tmp).normalize();
      d = Math.min(d, a + b - 1e-3);
      const x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x));
      U.copy(o.pole); U.addScaledVector(dn, -U.dot(dn)).normalize();
      L.knee.copy(o.hip).addScaledVector(dn, x).addScaledVector(U, h);
      const w = o.width;
      L.up.visible = L.low.visible = L.toe.visible = L.on;
      place(L.up, o.hip, L.knee, w); place(L.low, L.knee, end, w * 0.8);
      L.tar.visible = L.on && !!o.tarsus;
      if (o.tarsus) place(L.tar, end, L.foot, w * 0.55);
      L.toe.position.copy(L.foot); L.toe.position.y += w * 0.5; L.toe.scale.setScalar(w * (o.tarsus ? 0.7 : 1.3));
      if (o.colour) for (const m of [L.up, L.low, L.tar, L.toe]) if (m.userData.col.getHex() !== o.colour.getHex()) { m.userData.col.copy(o.colour); L.dirty = true; }
    };
    return L;
  };
})();
