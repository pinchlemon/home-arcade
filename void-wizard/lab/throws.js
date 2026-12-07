// Lab shelf: Throws. How the solid flies once it leaves your hands.
LAB.shelf('throws', 'Throws', (game) => {
  const T = game.THREE, to = new T.Vector3();
  // homing: a thrown solid curves toward the demon's head, as long as the demon is roughly ahead of it
  // (so passes to your buddy still go to your buddy: a pass never homes)
  function home(dt, v) {
    const o = game.orb;
    if (o.state !== 'air' || o.touched || !o.last || !game.demon.alive || (game.DUEL && !game.PARTY)) return;
    if (o.labTo && !(o.labShotAt || o.labShot || o.labSuper)) return;   // a pass goes to its teammate, never to the demon
    if (o.labAimed || o.labCurve) return;   // a shot aimed with Passing's target ring goes where it was aimed; a curve bends on its own
    const parts = game.demonParts(); if (!parts.length) return;
    to.set(parts[0].x - o.p.x, parts[0].y - o.p.y, parts[0].z - o.p.z);
    const sp = Math.hypot(o.v.x, o.v.z), d = Math.hypot(to.x, to.z);
    if (sp < 1 || d < 0.3) return;
    const cone = Math.cos((LAB.get('throws.cone') ?? 60) * Math.PI / 180);
    if ((o.v.x * to.x + o.v.z * to.z) / (sp * d) < cone) return;
    // turn the flat part of the velocity toward the head, keeping its speed
    const a = Math.atan2(o.v.x, o.v.z), b = Math.atan2(to.x, to.z);
    let dd = Math.atan2(Math.sin(b - a), Math.cos(b - a));
    const turn = Math.max(-v * 3 * dt, Math.min(v * 3 * dt, dd)), na = a + turn;
    o.v.x = Math.sin(na) * sp; o.v.z = Math.cos(na) * sp;
    // and ease the height toward the head, so it doesn't sail over
    const t = d / sp, want = (to.y + 0.5 * 24 * game.solid.grav * t * t) / Math.max(t, 0.05);
    o.v.y += (want - o.v.y) * Math.min(1, v * 0.8 * dt);
  }
  // spiral: a thrown solid flies point first, spinning around its line of flight like a football, instead of
  // tumbling end over end (a tumbling tetrahedron's corners swing about so much it looks like it's veering)
  const q = new T.Quaternion(), qs = new T.Quaternion(), fwd = new T.Vector3(), tip = new T.Vector3();
  let roll = 0;
  function spiral(dt, x) {
    const o = game.orb, S = game.solid;
    if (o.state !== 'air' || o.touched || (x === 1 && S !== game.SOLIDS[0])) return;
    const sp = Math.hypot(o.v.x, o.v.y, o.v.z); if (sp < 1) return;
    fwd.copy(o.v).divideScalar(sp);
    tip.copy(S.verts[0]).normalize();
    roll += dt * 16;
    q.setFromUnitVectors(tip, fwd); qs.setFromAxisAngle(fwd, roll);
    S.g.parent.quaternion.copy(q).premultiply(qs);   // the solid's spinning holder (the game turns it by orb.w)
    o.w.copy(fwd).multiplyScalar(16);   // spinning about the flight line, so a landing carries on from it
  }
  // ---- Curve: roll the left stick round quickly as you throw (like a trick in Skate, or bowling in Wii Sports) and the
  // Solid bends that way in flight: it leaves a little off to the other side and hooks back in, so it still gets about
  // where it was going. Clockwise on the stick bends it right, as you see it from behind.
  const hist = [];   // the left stick, a short way back: [time, angle, how far pushed]
  let pend = null, cur = null;
  const get = (k, d) => LAB.get('throws.' + k) ?? d;
  window.FEATURES.on('frame', (dt) => {
    const now = performance.now() / 1000, gp = game.pad, o = game.orb;
    if (gp && get('curve', 1)) {
      const x = gp.axes[0] || 0, y = gp.axes[1] || 0;
      hist.push([now, Math.atan2(y, x), Math.hypot(x, y)]);
      while (hist.length && now - hist[0][0] > 1) hist.shift();
    }
    if (pend) {   // a frame or two after the throw, once every shelf has set the flight (Passing's aimed shot, for one)
      if (o.state !== 'air' || o.last !== pend.W) pend = null;
      else if (++pend.n >= 2) { start(pend.k); pend = null; }
    }
    if (cur) {
      if (o.state !== 'air' || o.touched || cur.t <= 0) cur = null;
      else { const h = Math.min(dt, cur.t); o.v.x += cur.ax * h; o.v.z += cur.az * h; cur.t -= dt; }
    }
  }, 'lab');
  function sweep() {   // how far round the stick went (radians, + clockwise), over the last Curve window, pushed well out
    const now = performance.now() / 1000, win = get('curveTime', 0.5);
    let tot = 0, prev = null;
    for (const h of hist) {
      if (now - h[0] > win || h[2] < 0.55) { prev = null; continue; }
      if (prev != null) { let d = h[1] - prev; d = Math.atan2(Math.sin(d), Math.cos(d)); tot += d; }
      prev = h[1];
    }
    return tot;
  }
  window.FEATURES.on('throw', (W) => {
    if (!get('curve', 1) || !W || !W.human || W !== game.you || game.DUEL) return;
    const sw = sweep(), need = get('curveNeed', 150) * Math.PI / 180; LAB.lastCurveRoll = sw;   // (tests read it)
    if (Math.abs(sw) < need) return;
    const k = Math.sign(sw) * Math.min(1, 0.4 + 0.6 * (Math.abs(sw) - need) / Math.PI);   // a full extra half turn: all the way
    pend = { W, k, n: 0 }; hist.length = 0;
  }, 'lab');
  LAB.curveNext = (k) => { pend = { W: game.you, k, n: 0 }; };   // (tests: curve the throw that's just left)
  function start(k) {
    const o = game.orb, sp = Math.hypot(o.v.x, o.v.z); if (sp < 2) return;
    const dx = o.v.x / sp, dz = o.v.z / sp, rx = -dz, rz = dx;   // the way it's going, and its right
    // how long until it gets there: to its catcher (a pass), to the demon (a shot), else up and back down to knee height
    const g = game.G * game.solid.grav, h = Math.max(0, o.p.y - 0.5);
    let Tf = Math.max(0.25, (o.v.y + Math.sqrt(Math.max(0, o.v.y * o.v.y + 2 * g * h))) / Math.max(1, g));
    const tgt = o.labTo && o.labTo.pos ? o.labTo.pos : o.labShotAt && game.demon.alive ? game.demonAim(game.you).pos : null;
    if (tgt) { const along = (tgt.x - o.p.x) * dx + (tgt.z - o.p.z) * dz; if (along > 1) Tf = Math.max(0.2, along / sp); }
    const th = Math.abs(k) * get('curveAngle', 30) * Math.PI / 180, side = Math.sign(k), c = Math.cos(th), sn = Math.sin(th);
    // leave off to the other side, a little faster (so it still arrives on time), then bend back across
    const v2 = sp / c; o.v.x = (dx * c - rx * sn * side) * v2; o.v.z = (dz * c - rz * sn * side) * v2;
    const a = 2 * sp * Math.tan(th) / Tf; cur = { ax: rx * side * a, az: rz * side * a, t: Tf };
    o.labCurve = true; o.w.set(0, -side * 18, 0);
    game.popup(side > 0 ? 'CURVE ›' : '‹ CURVE', o.p, '#ffffff', false);
  }
  window.FEATURES.on('throw', () => { game.orb.labCurve = false; cur = null; }, 'lab');   // (registered after: each throw starts plain, then the one above may curve it)
  return [
    { id: 'spiral', label: 'Spiral throws', help: 'Thrown solids fly point first, spinning like a football, so they read as flying straight', min: 0, max: 2, step: 1, value: 0,
      fmt: (x) => ['OFF', 'TETRAHEDRON', 'ALL SOLIDS'][x], frame: spiral },
    { id: 'homing', label: 'Homing', help: 'Shots curve toward the demon (passes never do; the pass magnet is for teammates)', min: 0, max: 3, step: 0.1, value: 0, frame: home },
    { id: 'cone', label: 'Homing reach', help: 'How far off target it still homes (degrees)', min: 10, max: 180, step: 10, value: 60, fmt: (v) => v + '°' },
    { id: 'curve', label: 'Curve', help: 'Roll the left stick round quickly as you throw and the Solid bends that way in flight (clockwise bends it right)', kind: 'onoff', value: 1, dice: false },
    { id: 'curveNeed', label: 'Curve roll', help: 'How far round the stick has to go for a curve (degrees)', min: 60, max: 360, step: 15, value: 150, dice: false, fmt: (v) => v + '°' },
    { id: 'curveTime', label: 'Curve window', help: 'How quickly before letting go the roll has to happen', min: 0.2, max: 1, step: 0.05, value: 0.5, dice: false, fmt: (v) => v.toFixed(2) + ' S' },
    { id: 'curveAngle', label: 'Curve bend', help: 'How far off to the side it leaves before hooking back (degrees, at the strongest roll)', min: 5, max: 60, step: 5, value: 30, dice: false, fmt: (v) => v + '°' },
  ];
});
