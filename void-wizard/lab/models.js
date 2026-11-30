// Lab shelf: Models. Real rigged, animated models in place of the game's own drawn ones.
//   Wizard model: every wizard becomes models/void_wizard.glb (made in Blender, see models/README.md): the same hooded
//   robe and void face, now with sleeves and hands, a hood tip on its own bone, and animations. It stands in for the
//   robe and hood inside the wizard's body, so the game's own lean, bob, squash, tip-over and turning still move it;
//   each wizard keeps its robe colour (the hood's) and hem colour (the robe's hem). Idle while standing, Run while
//   moving (faster the faster it goes), the Throw's wind-up held while charging, and the Throw on every throw and pass.
//   Two models: SIMPLE (void_wizard.glb, made by hand in Blender) and HORNED (void_wizard_tripo.glb: an AI-made Tripo
//   model cut down from about 2 million triangles to 12,800, its textures baked into vertex colours, rigged with floating
//   gloves and stepping boots). On both the robe and hood take the wizard's colour; the rest keeps its own.
//   Physics: every bone named dangle_... (the simple wizard's 16 hem tassels, the hood tip's tassel and the charms on
//   its belt) is its own pendulum, worked out in the model's own space and carried by the bone it hangs from: gravity,
//   part of the body's speeding up and slowing, and the air it runs through push it; it rests on the robe and can't go
//   through it or the ground. Nothing pulls it back to a pose. Swing scales the body's push (0: they only follow the
//   animation), Air drag how fast they settle.
// The loader (lib/three-examples/GLTFLoader.js) and each model are fetched the first time they're picked; each wizard
// gets its own copy (parsed from the same file) with its own animation mixer.
LAB.shelf('models', 'Models', (game) => {
  const T = game.THREE;
  const get = (k, d) => { const v = LAB.get('models.' + k); return v == null ? d : v; };
  const FILES = { 1: 'models/void_wizard.glb', 2: 'models/void_wizard_tripo.glb' };
  const bufs = {};   // model number -> its file's bytes, once fetched
  let loader = null, asked = false;
  function load(k) {
    if (!asked) { asked = true; const s = document.createElement('script'); s.src = '../lib/three-examples/GLTFLoader.js'; s.onload = () => { loader = new T.GLTFLoader(); }; document.body.appendChild(s); }
    if (k && !(k in bufs)) { bufs[k] = null; fetch(FILES[k]).then(r => r.arrayBuffer()).then(b => { bufs[k] = b; }).catch(() => { delete bufs[k]; }); }
    return loader && bufs[k];
  }
  // the wizard's own drawn parts (the robe, its black cap, the neck with the hood): hidden while the model stands in
  function ownParts(W) {
    if (W.labOwn) return W.labOwn;
    W.labOwn = W.body.children.filter(c => c === W.neck || (c.isMesh && (c.geometry === W.robeGeo || c.geometry.type === 'CircleGeometry')));
    return W.labOwn;
  }
  function colours(W) {   // the hood's colour, and the hem's (from the robe's vertex colours)
    let robe = null; W.neck.traverse(o => { if (!robe && o.isMesh && o.geometry === W.hoodGeo && o.material.color && o.material.side !== T.BackSide) robe = o.material; });
    const c = W.robeGeo.attributes.color, b = W.robeBase; let hem = null;
    if (c && b) for (let i = 0; i < b.length / 3; i++) { const y = b[i * 3 + 1]; if (y > 0.006 && y < 0.05) { hem = new T.Color(c.getX(i), c.getY(i), c.getZ(i)); break; } }
    return { robe: robe ? robe.color.clone() : new T.Color(0xdddddd), hem: hem || new T.Color(0x555566), grad: robe && robe.gradientMap };
  }
  function dress(W, k) {   // parse a copy of model k for this wizard
    if (W.labModel && W.labModel.k !== k) undress(W);
    if (W.labModel || W.labModelBusy) return;
    const buf = bufs[k]; W.labModelBusy = true;
    loader.parse(buf.slice(0), '', (g) => {
      if (get('wizard', 0) !== k) { W.labModelBusy = false; return; }   // changed while it was loading
      const M = { root: g.scene, mixer: new T.AnimationMixer(g.scene), acts: {}, k };
      const col = colours(W);
      g.scene.traverse(o => {
        if (!o.isMesh) return;
        const n = o.userData.mat = o.material.name, toon = (hex, extra) => new T.MeshToonMaterial(Object.assign({ color: hex, gradientMap: col.grad, skinning: true }, extra || {}));
        o.material = n === 'M_Tripo_Robe' ? toon(col.robe.clone().multiplyScalar(1.45), { vertexColors: true })   // its baked shading is darker than the drawn robe's
          : n === 'M_Tripo_Color' ? toon(new T.Color(1.2, 1.2, 1.2), { vertexColors: true })
          : n === 'M_Wizard_Robe' ? toon(col.robe) : n === 'M_Wizard_Hem' ? toon(col.hem)
          : n === 'M_Wizard_Horn' ? toon(0xcdb08a) : n === 'M_Wizard_Rope' ? toon(0xa8845a) : n === 'M_Wizard_Tassel' ? toon(0xe8782c) : n === 'M_Wizard_Charm' ? toon(0xeadfb8)
          : n === 'M_Wizard_Leather' ? toon(0x6a4428) : n === 'M_Wizard_Gem' ? new T.MeshBasicMaterial({ color: 0xffa640, skinning: true })
          : n === 'M_Wizard_Glass' ? toon(0xb4e6ee, { transparent: true, opacity: 0.5 })
          : n === 'M_Wizard_Eye' ? new T.MeshBasicMaterial({ color: 0xfff6e0, skinning: true })
          : n === 'M_Wizard_Void' ? new T.MeshBasicMaterial({ color: 0x000000, skinning: true }) : toon(0x1a1822);
        o.frustumCulled = false; o.castShadow = false;
      });
      for (const c of g.animations) M.acts[c.name] = M.mixer.clipAction(c);
      measure(M);
      M.acts.Idle.play(); M.acts.Run.play(); M.acts.Run.setEffectiveWeight(0);
      const th = M.acts.Throw; th.setLoop(T.LoopOnce, 1); th.clampWhenFinished = false;
      M.throwT = 0; M.wind = 0;
      W.body.add(g.scene); W.labModel = M; W.labModelBusy = false;
    }, () => { W.labModelBusy = false; });
  }
  function undress(W) { if (W.labModel) { W.body.remove(W.labModel.root); W.labModel = null; } for (const p of ownParts(W)) p.visible = true; }
  const throwing = (W) => { const M = W.labModel; if (!M) return; const th = M.acts.Throw; th.reset(); th.setEffectiveWeight(1); th.time = 0.22; th.play(); M.throwT = 0.55; };
  window.FEATURES.on('throw', (W) => { if (get('wizard', 0)) throwing(W); }, 'lab');
  window.FEATURES.on('pass', (W) => { if (get('wizard', 0)) throwing(W); }, 'lab');

  function frame(dt) {
    const k = get('wizard', 0); if (!k) return;
    if (!load(k)) return;
    const sp = get('speed', 1);
    for (const W of game.ALL) {
      dress(W, k);
      const M = W.labModel; if (!M) continue;
      for (const p of ownParts(W)) p.visible = false;
      M.root.visible = W.root.visible;
      // idle and run, mixed by how fast it's moving
      const v = Math.hypot(W.vel.x, W.vel.z), run = W.downT > 0 ? 0 : Math.min(1, v / 3.5);
      M.acts.Run.setEffectiveWeight(run); M.acts.Idle.setEffectiveWeight(1 - run); M.acts.Run.timeScale = Math.max(0.6, v / 6);
      // charging: the throw's wind-up, held; throwing: the throw plays out, then fades back
      const th = M.acts.Throw;
      if (M.throwT > 0) { M.throwT -= dt; th.setEffectiveWeight(Math.min(1, M.throwT / 0.15)); th.paused = false; }
      else if (W.charging && get('windup', 1)) { M.wind = Math.min(1, M.wind + dt * 5); th.enabled = true; if (!th.isRunning()) th.play(); th.paused = true; th.time = 0.25 * M.wind; th.setEffectiveWeight(M.wind); }
      else { M.wind = 0; th.setEffectiveWeight(0); }
      M.mixer.update(dt * sp);
      swing(W, M, dt);
    }
  }
  // ---- the dangling bits: each one a pendulum of its own ----
  const SECT = 16, ROWS = 40, Y0 = -0.05, Y1 = 0.75, profs = {}, hems = {};
  // in the bind pose: how long each piece is and how thick, and how wide the robe is all round, at each height
  function measure(M) {
    M.dangles = []; M.root.updateMatrixWorld(true);
    const meshes = []; M.root.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
    if (!meshes.length) return;
    const bones = meshes[0].skeleton.bones, rootInv = new T.Matrix4().copy(M.root.matrixWorld).invert();
    const per = bones.map(b => b.name.startsWith('dangle_') ? { L: 0, at: new T.Vector3().setFromMatrixPosition(b.matrixWorld).applyMatrix4(rootInv) } : null);
    const v = new T.Vector3();
    const comp = (A, i, j) => { const x = A.array[i * A.itemSize + j]; return A.normalized ? x / (A.array instanceof Uint8Array ? 255 : A.array instanceof Uint16Array ? 65535 : 1) : x; };
    for (const mesh of meshes) {
      const ga = mesh.geometry.attributes, si = ga.skinIndex, sw = ga.skinWeight, pos = ga.position;
      const toRoot = new T.Matrix4().copy(rootInv).multiply(mesh.matrixWorld);
      for (let i = 0; i < pos.count; i++) {
        let top = 0, tw = 0;
        for (let j = 0; j < 4; j++) { const w = comp(sw, i, j), bi = comp(si, i, j); if (w > tw) { tw = w; top = bi; } }
        v.fromBufferAttribute(pos, i).applyMatrix4(toRoot);
        const P = per[top];
        if (P && tw > 0.5) { const d = v.distanceTo(P.at); if (d > P.L) P.L = d; }
      }
    }
    // the robe's shape: from its axis, look out along 16 sides at 40 heights and keep the farthest robe surface
    // (worked out once for each model)
    M.prof = profs[M.k] || (profs[M.k] = (() => {
      const prof = new Float32Array(SECT * ROWS), rc = new T.Raycaster(), o = new T.Vector3(), d = new T.Vector3();
      const robes = meshes.filter(m => /Robe|Hem/.test(m.userData.mat || '')).map(m => {
        const t = new T.Mesh(m.geometry, new T.MeshBasicMaterial({ side: T.DoubleSide }));
        t.matrixAutoUpdate = false; t.matrix.copy(rootInv).multiply(m.matrixWorld); t.matrixWorld.copy(t.matrix); return t;
      });
      for (let row = 0; row < ROWS; row++) for (let sec = 0; sec < SECT; sec++) {
        const a = (sec + 0.5) / SECT * 2 * Math.PI;
        o.set(0, Y0 + (row + 0.5) / ROWS * (Y1 - Y0), 0); d.set(Math.sin(a), 0, Math.cos(a));
        rc.set(o, d); rc.far = 2;
        let far = 0; for (const h of rc.intersectObjects(robes, false)) if (h.distance > far) far = h.distance;
        prof[row * SECT + sec] = far;
      }
      return prof;
    })());
    M.hemY = hems[M.k] != null ? hems[M.k] : (hems[M.k] = Math.min(...meshes.filter(m => /Robe|Hem/.test(m.userData.mat || '')).map(m => { m.geometry.computeBoundingBox(); return m.geometry.boundingBox.clone().applyMatrix4(new T.Matrix4().copy(rootInv).multiply(m.matrixWorld)).min.y; })));
    // the piece's thickness: its farthest point off the line from where it hangs to its end
    bones.forEach((b, bi) => {
      const P = per[bi]; if (!P || P.L < 0.01) return;
      const fringe = b.name.includes('fringe');
      M.dangles.push({ b, q0: b.quaternion.clone(), L: P.L * 0.8, r: fringe ? 0.006 : 0.015, fringe, tip: b.name === 'dangle_tip',
        x: null, xp: new T.Vector3(), piv: new T.Vector3(), drag: 0.85 + Math.random() * 0.3,
        kick: fringe ? 0.8 + Math.random() * 0.5 : 0.6 + Math.random() * 0.2, air: fringe ? 0.2 + Math.random() * 0.25 : 0.15 });   // kick: how much of the body's speeding up and slowing it feels
      M.dangles[M.dangles.length - 1].S = fringe ? 0.14 + Math.random() * 0.12 : Math.max(0.24, P.L * 1.6);
      // the robe shape is a rough one: wherever the piece already rests inside it, let it in by that much
      const D = M.dangles[M.dangles.length - 1], dir = new T.Vector3(0, 1, 0).applyQuaternion(b.getWorldQuaternion(new T.Quaternion())).transformDirection(rootInv);
      D.give = 0;
      for (const f of [0.5, 1]) {
        const q = P.at.clone().addScaledVector(dir, D.L * f), R = robeR(M, q.y, q.x, q.z);
        if (R) D.give = Math.max(D.give, R + (f < 1 ? D.r * 0.7 : D.r) - Math.hypot(q.x, q.z) + 0.004);
      }
    });
  }
  function robeR(M, y, x, z) {     // how far out the robe reaches, in the model's own space (blended between samples)
    const fy = (y - Y0) / (Y1 - Y0) * ROWS - 0.5; if (fy < -0.5 || fy > ROWS - 0.5) return 0;
    const fs = ((Math.atan2(x, z) / (2 * Math.PI)) + 1) % 1 * SECT - 0.5;
    const r0 = Math.max(0, Math.min(ROWS - 1, Math.floor(fy))), r1 = Math.min(ROWS - 1, r0 + 1), ty = Math.max(0, Math.min(1, fy - r0));
    const s0 = (Math.floor(fs) + SECT) % SECT, s1 = (s0 + 1) % SECT, ts = fs - Math.floor(fs), P = M.prof;
    const at = (r) => P[r * SECT + s0] * (1 - ts) + P[r * SECT + s1] * ts;
    const a = at(r0), b = at(r1);
    return (!a || !b) ? Math.max(a, b) : a * (1 - ty) + b * ty;
  }
  const tv = new T.Vector3(), d0 = new T.Vector3(), d1 = new T.Vector3(), lv = new T.Vector3(), mv = new T.Vector3(), pv = new T.Vector3(), vel = new T.Vector3();
  const tq = new T.Quaternion(), pq = new T.Quaternion(), dq = new T.Quaternion(), inv = new T.Matrix4(), ws = new T.Vector3();
  // push a point (the model's own space) out of the robe; returns true if it moved
  function outOfRobe(M, p, pad) {
    if (p.y > Y1 || p.y < M.hemY + 0.01) return false;   // under the hem the robe is open
    const R = robeR(M, p.y, p.x, p.z) + pad, h = Math.hypot(p.x, p.z);
    if (!R || h >= R) return false;
    if (h < 1e-4) p.x = R; else { p.x *= R / h; p.z *= R / h; }
    return true;
  }
  const pm = new T.Matrix4(), pmi = new T.Matrix4(), cm = new T.Matrix4(), og = new T.Vector3(), acc = new T.Vector3(), air = new T.Vector3(), grav = new T.Vector3(), rq = new T.Quaternion(), rqi = new T.Quaternion(), m0 = new T.Vector3();
  // Worked out in the model's own space: the pieces turn with the wizard (a quick turn doesn't whip them round),
  // and feel its moves as forces: gravity, the body speeding up, slowing and bobbing (inertia), and the air it runs through.
  function swing(W, M, dt) {
    const amt = get('swing', 1), drag = get('drag', 0.06);
    if (!M.dangles || !M.dangles.length || amt <= 0 || dt <= 0) return;
    // step only once enough time has gone by: some frames are a fraction of a millisecond, and motion measured over
    // those is mostly noise
    M.t = (M.t || 0) + dt; const step = M.t >= 1 / 100;
    if (step) { dt = Math.min(M.t, 1 / 20); M.t = 0; }
    M.root.updateWorldMatrix(true, true); inv.copy(M.root.matrixWorld).invert();   // its parents too: the game has moved and turned the wizard since they were last worked out
    M.root.getWorldScale(ws); M.root.getWorldQuaternion(rq); rqi.copy(rq).invert();
    const sc = Math.max(1e-3, ws.y);
    // the body's own motion, in world space, then turned into the model's space
    M.root.getWorldPosition(og);
    if (!M.o || M.o.distanceTo(og) > 1.5) { M.o = og.clone(); M.ov = new T.Vector3(); M.oa = new T.Vector3(); }
    if (step) {
      vel.subVectors(og, M.o).divideScalar(dt); M.o.copy(og);
      if (vel.length() > 15) vel.setLength(15);
      acc.subVectors(vel, M.ov).divideScalar(dt); M.ov.copy(vel);
      if (acc.length() > 25) acc.setLength(25);
      M.oa.lerp(acc, Math.min(1, dt * 6));                        // a little smoothing
    } else vel.copy(M.ov);
    acc.copy(M.oa).applyQuaternion(rqi).divideScalar(sc);           // body acceleration, model space
    air.copy(vel).applyQuaternion(rqi).divideScalar(-sc);           // the air rushing past, model space
    grav.set(0, -9.8, 0).applyQuaternion(rqi).divideScalar(sc);
    const N = 3, h = dt / N;
    for (const D of M.dangles) {
      const b = D.b; b.quaternion.copy(D.q0); b.updateMatrixWorld(true);
      b.getWorldPosition(tv); tv.applyMatrix4(inv);                                 // where it hangs from (model space)
      b.getWorldQuaternion(tq); d0.set(0, 1, 0).applyQuaternion(tq).applyQuaternion(rqi).normalize();   // which way, at rest
      const L = D.L, S = D.S;   // its real length, and the length it swings as (longer: slower, calmer swings)
      if (!D.x || !isFinite(D.x.x) || D.x.distanceTo(tv) > S * 3) { D.x = tv.clone().addScaledVector(d0, S); D.xp.copy(D.x); D.piv.copy(tv); D.h = h; }
      // carried by the bone it hangs from: when that bone turns or moves in the animation, the piece goes with it
      pm.copy(inv).multiply(b.parent.matrixWorld);
      if (D.pm) { pmi.copy(D.pm).invert(); cm.multiplyMatrices(pm, pmi); D.x.applyMatrix4(cm); D.xp.applyMatrix4(cm); D.piv.applyMatrix4(cm); }
      D.pm = (D.pm || new T.Matrix4()).copy(pm);
      const keep = Math.pow(1 - drag * D.drag, 60 * h), ratio = Math.min(1.5, Math.max(0.67, h / (D.h || h))); if (step) D.h = h;
      for (let n = 1; step && n <= N; n++) {
        pv.lerpVectors(D.piv, tv, n / N);
        vel.subVectors(D.x, D.xp).multiplyScalar(keep * (n === 1 ? ratio : 1));   // a frame longer or shorter than the last: scale what it carries
        const cap = S * 0.18; if (vel.length() > cap) vel.setLength(cap);
        D.xp.copy(D.x); D.x.add(vel);
        // forces: gravity, inertia from the body's moves (Swing scales it), and air against its own motion
        mv.copy(grav).addScaledVector(acc, -amt * D.kick).addScaledVector(air, D.air).addScaledVector(vel, -D.air / h);
        D.x.addScaledVector(mv, h * h);
        // the robe and the ground push the piece itself out (worked on its real length, a little at a time), then the rod
        for (let it = 0; it < 2; it++) {
          lv.subVectors(D.x, pv).multiplyScalar(L / S).add(pv); m0.copy(lv);         // its real end
          if (D.fringe) { if (lv.y > pv.y + L * 0.3) lv.y = pv.y + L * 0.3; }   // the hem's tassels swing free (under the robe is open), but don't flip up over it
          else if (!D.tip) {
            outOfRobe(M, lv, D.r - D.give);
            mv.lerpVectors(pv, lv, 0.5); d1.copy(mv);
            if (outOfRobe(M, mv, D.r * 0.7 - D.give)) lv.add(mv.sub(d1));
          }
          mv.copy(lv).applyMatrix4(M.root.matrixWorld);
          const gy0 = D.fringe ? -0.06 : 0.004;
          if (mv.y < gy0) { mv.y = gy0; lv.copy(mv).applyMatrix4(inv); }
          d1.subVectors(lv, m0); if (d1.length() > L * 0.4) lv.copy(m0).addScaledVector(d1, L * 0.4 / d1.length());
          d1.subVectors(lv, pv); const l = d1.length() || 1e-6; D.x.copy(pv).addScaledVector(d1, S / l);    // the rod
        }
      }
      if (step) D.piv.copy(tv);
      d1.subVectors(D.x, tv).normalize();
      // into a turn of the bone: model space to world, then into its parent's space
      d0.applyQuaternion(rq); d1.applyQuaternion(rq);
      dq.setFromUnitVectors(d0, d1);
      b.parent.getWorldQuaternion(pq);
      b.quaternion.copy(pq).invert().multiply(dq).multiply(pq).multiply(D.q0);
    }
  }
  return [
    { id: 'wizard', label: 'Wizard model', help: 'Every wizard becomes a rigged model with Idle, Run and Throw animations. SIMPLE: hand-made: horns, sleeves, a rope belt with a medallion and pouches, a tasselled hem and a floppy hood tip with a tassel. HORNED: ram horns, floating gloves, big boots', min: 0, max: 2, step: 1, value: 0, dice: false,
      fmt: (x) => ['OFF', 'SIMPLE', 'HORNED'][x], apply: (v) => { if (v) load(v); else for (const W of game.ALL) undress(W); }, frame },
    { id: 'speed', label: 'Animation speed', help: 'How fast the model\'s animations play', min: 0.4, max: 2, step: 0.05, value: 1, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'swing', label: 'Swing', help: 'The tassels and the belt charms each have their own physics: gravity, momentum, and they rest on the robe. Swing is how hard the wizard's running, stopping and turning pushes them (0: they only follow the animation)', min: 0, max: 2, step: 0.05, value: 1, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'drag', label: 'Air drag', help: 'How fast the tassels and charms stop swinging', min: 0, max: 0.4, step: 0.01, value: 0.06, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'windup', label: 'Wind up while charging', help: 'Holding a charge holds the throw\'s wind-up pose', kind: 'onoff', value: 1 }
  ];
});
