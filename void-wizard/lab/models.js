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
//   its belt) is its own pendulum: a weight at the end of a rod as long as its piece (measured from the mesh), hung from
//   where the bone starts. Gravity pulls it, it keeps its own momentum (Verlet, 3 steps a frame), air drag slows it,
//   and it can't go into the robe (a shape measured from the robe's vertices: 16 sides x 40 heights) or the ground.
//   Nothing pulls it back to a pose: it hangs where gravity and the robe leave it. Swing scales how much it lags behind
//   the body (0: they only follow the animation), Drag how fast it settles.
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
  const SECT = 16, ROWS = 40, Y0 = -0.05, Y1 = 0.75;
  // in the bind pose: how long each piece is and how thick, and how wide the robe is all round, at each height
  function measure(M) {
    M.dangles = []; M.root.updateMatrixWorld(true);
    const meshes = []; M.root.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
    if (!meshes.length) return;
    const bones = meshes[0].skeleton.bones, rootInv = new T.Matrix4().copy(M.root.matrixWorld).invert();
    const body = bones.map(b => /^(root|spine)$/.test(b.name));
    const prof = new Float32Array(SECT * ROWS);
    const per = bones.map(b => b.name.startsWith('dangle_') ? { L: 0, at: new T.Vector3().setFromMatrixPosition(b.matrixWorld).applyMatrix4(rootInv) } : null);
    const v = new T.Vector3();
    const comp = (A, i, j) => { const x = A.array[i * A.itemSize + j]; return A.normalized ? x / (A.array instanceof Uint8Array ? 255 : A.array instanceof Uint16Array ? 65535 : 1) : x; };
    for (const mesh of meshes) {
      const ga = mesh.geometry.attributes, si = ga.skinIndex, sw = ga.skinWeight, pos = ga.position;
      const toRoot = new T.Matrix4().copy(rootInv).multiply(mesh.matrixWorld);
      for (let i = 0; i < pos.count; i++) {
        let top = 0, tw = 0, bodyW = 0;
        for (let j = 0; j < 4; j++) { const w = comp(sw, i, j), bi = comp(si, i, j); if (w > tw) { tw = w; top = bi; } if (body[bi]) bodyW += w; }
        v.fromBufferAttribute(pos, i).applyMatrix4(toRoot);
        const P = per[top];
        if (P && tw > 0.5) { const d = v.distanceTo(P.at); if (d > P.L) P.L = d; continue; }
        if (bodyW > 0.9 && /Robe|Hem/.test(mesh.userData.mat || '')) {
          const row = Math.floor((v.y - Y0) / (Y1 - Y0) * ROWS); if (row < 0 || row >= ROWS) continue;
          const sec = Math.floor(((Math.atan2(v.x, v.z) / (2 * Math.PI)) + 1) % 1 * SECT), r = Math.hypot(v.x, v.z), k = row * SECT + sec;
          if (r > prof[k]) prof[k] = r;
        }
      }
    }
    // fill gaps: a height with nothing measured takes the one below it, each side its neighbours' most
    for (let row = 0; row < ROWS; row++) for (let sec = 0; sec < SECT; sec++) { const k = row * SECT + sec; if (!prof[k] && row) prof[k] = prof[k - SECT]; }
    const sm = Float32Array.from(prof);
    for (let row = 0; row < ROWS; row++) for (let sec = 0; sec < SECT; sec++) sm[row * SECT + sec] = Math.max(prof[row * SECT + sec], 0.85 * Math.max(prof[row * SECT + (sec + 1) % SECT], prof[row * SECT + (sec + SECT - 1) % SECT]));
    M.prof = sm;
    // the piece's thickness: its farthest point off the line from where it hangs to its end
    bones.forEach((b, bi) => {
      const P = per[bi]; if (!P || P.L < 0.01) return;
      const fringe = b.name.includes('fringe');
      M.dangles.push({ b, q0: b.quaternion.clone(), L: P.L * 0.75, r: fringe ? 0.006 : 0.015, fringe, tip: b.name === 'dangle_tip',
        x: null, xp: new T.Vector3(), piv: new T.Vector3(), drag: 0.85 + Math.random() * 0.3 });
      // the robe shape is a rough one: wherever the piece already rests inside it, let it in by that much
      const D = M.dangles[M.dangles.length - 1], dir = new T.Vector3(0, 1, 0).applyQuaternion(b.getWorldQuaternion(new T.Quaternion())).transformDirection(rootInv);
      D.give = 0;
      for (const f of [0.5, 1]) {
        const q = P.at.clone().addScaledVector(dir, D.L * f), R = robeR(M, q.y, q.x, q.z);
        if (R) D.give = Math.max(D.give, R + (f < 1 ? D.r * 0.7 : D.r) - Math.hypot(q.x, q.z) + 0.004);
      }
    });
  }
  function robeR(M, y, x, z) {     // how far out the robe reaches, in the model's own space
    const row = Math.floor((y - Y0) / (Y1 - Y0) * ROWS); if (row < 0) return 0;
    const sec = Math.floor(((Math.atan2(x, z) / (2 * Math.PI)) + 1) % 1 * SECT);
    return M.prof[Math.min(ROWS - 1, row) * SECT + sec];
  }
  const tv = new T.Vector3(), d0 = new T.Vector3(), d1 = new T.Vector3(), lv = new T.Vector3(), mv = new T.Vector3(), pv = new T.Vector3(), vel = new T.Vector3();
  const tq = new T.Quaternion(), pq = new T.Quaternion(), dq = new T.Quaternion(), inv = new T.Matrix4(), ws = new T.Vector3();
  // push a point (world) out of the robe; returns true if it moved
  function outOfRobe(M, p, pad) {
    lv.copy(p).applyMatrix4(inv);
    if (lv.y > Y1) return false;
    const R = robeR(M, lv.y, lv.x, lv.z) + pad, h = Math.hypot(lv.x, lv.z);
    if (!R || h >= R) return false;
    if (h < 1e-4) lv.x = R; else { lv.x *= R / h; lv.z *= R / h; }
    p.copy(lv).applyMatrix4(M.root.matrixWorld); return true;
  }
  function swing(W, M, dt) {
    const amt = get('swing', 1), drag = get('drag', 0.06);
    if (!M.dangles || !M.dangles.length || amt <= 0 || dt <= 0) return;
    dt = Math.min(dt, 1 / 20);
    M.root.updateMatrixWorld(true); inv.copy(M.root.matrixWorld).invert(); M.root.getWorldScale(ws);
    const sc = ws.y, N = 3, h = dt / N, gy = -9.8 * h * h;
    for (const D of M.dangles) {
      const b = D.b; b.quaternion.copy(D.q0); b.updateMatrixWorld(true);
      b.getWorldPosition(tv); b.getWorldQuaternion(tq); d0.set(0, 1, 0).applyQuaternion(tq);   // where it hangs from, and which way at rest
      const L = D.L * sc;
      if (!D.x || D.piv.distanceTo(tv) > 1.5 || !isFinite(D.x.x)) {   // first frame, or a jump across the map
        D.x = tv.clone().addScaledVector(d0, L); D.xp.copy(D.x); D.piv.copy(tv);
      }
      const keep = Math.pow(1 - drag * D.drag, 60 * h);
      for (let n = 1; n <= N; n++) {
        pv.lerpVectors(D.piv, tv, n / N);
        // Swing under 1 drags it along with the body a little, over 1 throws it out more
        if (amt !== 1) { mv.lerpVectors(D.piv, tv, (n - 1) / N); mv.subVectors(pv, mv).multiplyScalar(1 - amt); D.x.add(mv); D.xp.add(mv); }
        // drag works on how it moves against the body, so running doesn't blow it back like a gale
        mv.lerpVectors(D.piv, tv, (n - 1) / N); mv.subVectors(pv, mv);
        vel.subVectors(D.x, D.xp).sub(mv).multiplyScalar(keep).add(mv);
        if (vel.length() > 0.5) vel.setLength(0.5);
        D.xp.copy(D.x); D.x.add(vel); D.x.y += gy;
        for (let it = 0; it < 2; it++) {
          d1.subVectors(D.x, pv); const l = d1.length() || 1e-6; D.x.copy(pv).addScaledVector(d1, L / l);   // the rod
          if (!D.tip) {                                                                                   // the robe
            outOfRobe(M, D.x, D.r - D.give);
            mv.lerpVectors(pv, D.x, 0.5); const m0 = mv.clone();
            if (outOfRobe(M, mv, D.r * 0.7 - D.give)) D.x.add(mv.sub(m0).multiplyScalar(2));
          }
          const gy0 = D.fringe ? -0.03 : 0.004; if (D.x.y < gy0) D.x.y = gy0;   // the ground (the hem's tassels may dip into the grass)
        }
      }
      D.piv.copy(tv);
      d1.subVectors(D.x, tv).normalize();
      dq.setFromUnitVectors(d0, d1);
      b.parent.getWorldQuaternion(pq);
      b.quaternion.copy(pq).invert().multiply(dq).multiply(pq).multiply(D.q0);
    }
  }
  return [
    { id: 'wizard', label: 'Wizard model', help: 'Every wizard becomes a rigged model with Idle, Run and Throw animations. SIMPLE: hand-made: horns, sleeves, a rope belt with a medallion and pouches, a tasselled hem and a floppy hood tip with a tassel. HORNED: ram horns, floating gloves, big boots', min: 0, max: 2, step: 1, value: 0, dice: false,
      fmt: (x) => ['OFF', 'SIMPLE', 'HORNED'][x], apply: (v) => { if (v) load(v); else for (const W of game.ALL) undress(W); }, frame },
    { id: 'speed', label: 'Animation speed', help: 'How fast the model\'s animations play', min: 0.4, max: 2, step: 0.05, value: 1, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'swing', label: 'Swing', help: 'The tassels and the belt charms each have their own physics: gravity, momentum, and they rest on the robe. 100% is real; lower drags them along with the body, higher flings them (0: they only follow the animation)', min: 0, max: 2, step: 0.05, value: 1, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'drag', label: 'Air drag', help: 'How fast the tassels and charms stop swinging', min: 0, max: 0.4, step: 0.01, value: 0.06, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'windup', label: 'Wind up while charging', help: 'Holding a charge holds the throw\'s wind-up pose', kind: 'onoff', value: 1 }
  ];
});
