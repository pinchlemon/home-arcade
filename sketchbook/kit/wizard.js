// Ingredient: Wizard. The rigged void wizard (void-wizard/models/void_wizard.glb: Idle, Run, Throw) as a character
// you walk around: stick to move (turned to follow the camera), A for its action (plays the Throw), B to hop.
// Its materials are handed to the Stage (KIT.adopt), so Shading, Outline and the rest reach it.
// Knobs (shelf Wizard): Robe colour, Speed, Snappiness (how fast it gets up to speed and turns), Hop, Bounce (squash and
// stretch on landing and starting), Lean (tips into turns and runs).
// Springs (kit/spring.js): turning to face the stick is a spring (Springs › Turning), and every dangle_ bone (the hem
// fringe, the charms) and the hood tip hang from springs (Tassels, Hood): the tip of each piece chases where the
// animation puts it, in the world, so it trails behind when the wizard sets off, stops or turns.
(() => {
  const game = LAB.game, T = game.THREE;
  const v = (id, d) => LAB.get(id) ?? d;
  const ROBES = [['VIOLET', 0x6a4cff], ['RED', 0xd8413a], ['MOSS', 0x5f8a3a], ['BONE', 0xe8dfc8], ['INK', 0x23202b], ['PINK', 0xff4fd8], ['SKY', 0x4d9cff]];
  let loader = null;
  const loaderReady = new Promise((ok, no) => { const s = document.createElement('script'); s.src = '../lib/three-examples/GLTFLoader.js'; s.onload = () => { loader = new T.GLTFLoader(); ok(); }; s.onerror = no; document.head.appendChild(s); });
  const file = fetch('../void-wizard/models/void_wizard.glb').then(r => { if (!r.ok) throw new Error('model ' + r.status); return r.arrayBuffer(); });

  function colourOf(name) {
    const robe = ROBES[v('wizard.robe', 0)][1];
    return name === 'M_Wizard_Robe' ? { col: robe } : name === 'M_Wizard_Hem' ? { col: new T.Color(robe).multiplyScalar(0.55) }
      : name === 'M_Wizard_Horn' ? { col: 0xcdb08a } : name === 'M_Wizard_Rope' ? { col: 0xa8845a, outline: false } : name === 'M_Wizard_Tassel' ? { col: 0xe8782c, outline: false }
      : name === 'M_Wizard_Charm' ? { col: 0xeadfb8, outline: false } : name === 'M_Wizard_Leather' ? { col: 0x6a4428, outline: false } : name === 'M_Wizard_Gem' ? { col: 0xffa640, glow: 1.2, outline: false }
      : name === 'M_Wizard_Glass' ? { col: 0xb4e6ee, opacity: 0.5, outline: false } : name === 'M_Wizard_Eye' ? { col: 0xfff6e0, glow: 1.4, outline: false }
      : name === 'M_Wizard_Void' ? { col: 0x000000, glow: 1, outline: false } : name === 'M_Wizard_Hand' ? { col: 0x2a2433 } : { col: 0x2a2433 };
  }
  const all = [];
  function repaint() { for (const W of all) if (W.model) W.model.traverse(o => { if (o.isMesh && o.userData.kit) { const c = colourOf(o.material.name || o.userData.matName); o.userData.col.set(c.col); } }); KIT.restyle(); }

  // KIT.wizard(scene, { x, z }) -> a wizard: call W.update(dt, input, camYaw) each frame; W.act() and W.hop() for the buttons
  KIT.wizard = (scene, at = {}) => {
    const W = { root: new T.Group(), body: new T.Group(), pos: new T.Vector3(at.x || 0, 0, at.z || 0), vel: new T.Vector3(), y: 0, vy: 0, yaw: at.yaw || 0,
      grounded: true, squash: 0, lean: 0, want: at.yaw || 0, yawS: new KIT.Spring(1, [at.yaw || 0]), hangs: [], model: null, mixer: null, acts: {}, animT: 0, throwT: 0, radius: 0.45, ready: null };
    W.root.add(W.body); scene.add(W.root); all.push(W);
    W.ready = Promise.all([loaderReady, file]).then(([, buf]) => new Promise((ok, no) => loader.parse(buf.slice(0), '', (g) => {
      g.scene.traverse(o => { if (o.isMesh) o.userData.matName = o.material.name; });
      KIT.adopt(g.scene, colourOf);
      W.model = g.scene; W.body.add(g.scene);
      W.mixer = new T.AnimationMixer(g.scene);
      for (const c of g.animations) W.acts[c.name] = W.mixer.clipAction(c);
      W.acts.Idle.play(); W.acts.Run.play(); W.acts.Run.setEffectiveWeight(0);
      const th = W.acts.Throw; th.setLoop(T.LoopOnce, 1); th.clampWhenFinished = false;
      // the pieces that hang: each dangle_ bone (length from its vertices is unknown here, so a set length) and the hood tip
      g.scene.traverse(o => { if (o.isBone && (o.name.startsWith('dangle_') || o.name === 'hood_tip')) W.hangs.push({ bone: o, hood: o.name === 'hood_tip', len: o.name === 'hood_tip' ? 0.3 : 0.12, s: null }); });
      KIT.refreshHulls(); ok(W);
    }, no)));
    W.act = () => { const th = W.acts.Throw; if (!th) return; th.reset(); th.setEffectiveWeight(1); th.time = 0.22; th.play(); W.throwT = 0.55; W.squash = -0.25; };
    W.hop = () => { if (!W.grounded) return; W.vy = v('wizard.hop', 6); W.grounded = false; W.squash = 0.3; };
    // input: { x, z } from the stick (-1..1, z down the screen); camYaw turns it to the world
    W.update = (dt, input, camYaw) => {
      const speed = v('wizard.speed', 4.5), snapK = v('wizard.snap', 10);
      const c = Math.cos(camYaw), s = Math.sin(camYaw);
      const ix = input.x * c + input.z * s, iz = -input.x * s + input.z * c, mag = Math.min(1, Math.hypot(ix, iz));
      const tx = ix * speed, tz = iz * speed, k = 1 - Math.exp(-snapK * dt);
      const was = Math.hypot(W.vel.x, W.vel.z);
      W.vel.x += (tx - W.vel.x) * k; W.vel.z += (tz - W.vel.z) * k;
      W.pos.x += W.vel.x * dt; W.pos.z += W.vel.z * dt;
      const sp = Math.hypot(W.vel.x, W.vel.z);
      // turning: a spring chases the stick's direction (unwrapped, so it never spins the long way round)
      if (mag > 0.1) W.want = Math.atan2(ix, iz);
      const tw = W.yawS.y[0] + Math.atan2(Math.sin(W.want - W.yawS.y[0]), Math.cos(W.want - W.yawS.y[0]));
      const [sF, sZ, sR] = KIT.spring('turn'); W.yaw = W.yawS.step(dt, [tw], sF, sZ, sR)[0];
      W.turn = mag > 0.1 ? Math.atan2(Math.sin(tw - W.yaw), Math.cos(tw - W.yaw)) : 0;
      if (was < 0.5 && sp > 1.2) W.squash = Math.max(W.squash, 0.12 * v('wizard.bounce', 1));   // a little stretch setting off
      // hop
      if (!W.grounded) { W.vy -= 20 * dt; W.y += W.vy * dt; if (W.y <= 0) { W.y = 0; W.grounded = true; W.squash = -0.35 * v('wizard.bounce', 1); W.vy = 0; } }
      // squash and stretch springs back to 0
      W.squash *= Math.exp(-9 * dt);
      const sq = W.squash + (W.grounded ? 0 : Math.max(-0.15, Math.min(0.2, W.vy * 0.03)) * v('wizard.bounce', 1));
      W.body.scale.set(1 - sq * 0.5, 1 + sq, 1 - sq * 0.5);
      // lean into speed and turns
      const lk = v('wizard.lean', 1);
      W.lean += ((sp / Math.max(1, speed)) * 0.18 * lk - W.lean) * (1 - Math.exp(-8 * dt));
      W.body.rotation.set(W.lean, 0, -(W.turn || 0) * 0.25 * lk * Math.min(1, sp / 2));
      W.root.position.set(W.pos.x, W.y, W.pos.z); W.root.rotation.y = W.yaw;
      // animation: Idle and Run mixed by speed; held poses with Animation steps
      if (!W.mixer) return;
      const run = Math.min(1, sp / 2.2);
      W.acts.Run.setEffectiveWeight(run); W.acts.Idle.setEffectiveWeight(1 - run); W.acts.Run.timeScale = 0.6 + sp / speed;
      if (W.throwT > 0) { W.throwT -= dt; if (W.throwT <= 0) W.acts.Throw.setEffectiveWeight(0); }
      const step = KIT.step();
      W.animT += dt;
      if (!step) { W.mixer.update(W.animT); W.animT = 0; }
      else if (W.animT >= step) { const n = Math.floor(W.animT / step) * step; W.mixer.update(n); W.animT -= n; }
      hang(W, dt);
    };
    return W;
  };
  // the hanging pieces: where the animation puts each tip (in the world), chased by a spring; the bone then turns to
  // point at the spring's tip, at most Swing limit away from the animation's direction
  const P = new T.Vector3(), D = new T.Vector3(), N = new T.Vector3(), Q = new T.Quaternion(), QP = new T.Quaternion(), QB = new T.Quaternion(), S = new T.Vector3();
  function hang(W, dt) {
    if (!W.hangs.length) return;
    W.root.updateMatrixWorld(true);
    const tas = KIT.spring('tassel'), hood = KIT.spring('hood'), lim = (v('wizard.swingMax', 70) * Math.PI) / 180;
    for (const h of W.hangs) {
      const b = h.bone; b.updateMatrixWorld(true);
      b.matrixWorld.decompose(P, QB, S);
      D.set(0, 1, 0).applyQuaternion(QB).normalize();   // glTF bones point along their own +Y
      const L = h.len * S.y, tx = P.x + D.x * L, ty = P.y + D.y * L, tz = P.z + D.z * L;
      if (!h.s) h.s = new KIT.Spring(3, [tx, ty, tz]);
      const [f, z, r] = h.hood ? hood : tas, y = h.s.step(dt, [tx, ty, tz], f, z, r);
      N.set(y[0] - P.x, y[1] - P.y, y[2] - P.z); if (N.lengthSq() < 1e-10) continue; N.normalize();
      const ang = D.angleTo(N);
      if (ang > lim) N.lerpVectors(D, N, lim / ang).normalize();   // not too far from the pose
      Q.setFromUnitVectors(D, N);   // the turn, in the world
      b.parent.getWorldQuaternion(QP);
      b.quaternion.copy(QP.clone().invert().multiply(Q).multiply(QB));
      b.updateMatrixWorld(true);
    }
  }
  LAB.shelf('wizard', 'Wizard', () => [
    { id: 'robe', label: 'Robe', help: 'Robe colour', min: 0, max: ROBES.length - 1, step: 1, value: 0, fmt: (x) => ROBES[x][0], apply: repaint },
    { id: 'speed', label: 'Speed', help: 'Top walking speed, metres a second', min: 1, max: 10, step: 0.5, value: 4.5 },
    { id: 'snap', label: 'Snappiness', help: 'Low drifts like ice; high gets up to speed and stops at once', min: 2, max: 30, step: 1, value: 10 },
    { id: 'swingMax', label: 'Swing limit', help: 'How far tassels and hood may swing from the pose', min: 10, max: 150, step: 10, value: 70, fmt: (x) => x + '°' },
    { id: 'hop', label: 'Hop', help: 'How high B hops', min: 2, max: 12, step: 0.5, value: 6 },
    { id: 'bounce', label: 'Bounce', help: 'Squash and stretch on landing and setting off', min: 0, max: 3, step: 0.25, value: 1 },
    { id: 'lean', label: 'Lean', help: 'Tips into runs and turns', min: 0, max: 3, step: 0.25, value: 1 }
  ]);
})();
