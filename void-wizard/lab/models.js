// Lab shelf: Models. Real rigged, animated models in place of the game's own drawn ones.
//   Wizard model: every wizard becomes models/void_wizard.glb (made in Blender, see models/README.md): the same hooded
//   robe and void face, now with sleeves and hands, a hood tip on its own bone, and animations. It stands in for the
//   robe and hood inside the wizard's body, so the game's own lean, bob, squash, tip-over and turning still move it;
//   each wizard keeps its robe colour (the hood's) and hem colour (the robe's hem). Idle while standing, Run while
//   moving (faster the faster it goes), the Throw's wind-up held while charging, and the Throw on every throw and pass.
//   Two models: SIMPLE (void_wizard.glb, made by hand in Blender) and HORNED (void_wizard_tripo.glb: an AI-made Tripo
//   model cut down from about 2 million triangles to 12,800, its textures baked into vertex colours, rigged with floating
//   gloves and stepping boots). On both the robe and hood take the wizard's colour; the rest keeps its own.
//   Swinging: every bone named dangle_... (the simple wizard's hem tassels, the hood tip's tassel and the charms on its
//   belt) hangs on a spring: it swings with the wizard's acceleration, trails behind it as it runs, and falls back
//   toward the ground when the wizard tips over. Swing sets how much (0: they only follow the animation).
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
        const n = o.material.name, toon = (hex, extra) => new T.MeshToonMaterial(Object.assign({ color: hex, gradientMap: col.grad, skinning: true }, extra || {}));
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
      M.dangles = []; g.scene.traverse(o => { if (o.isBone && o.name.startsWith('dangle_')) M.dangles.push({ b: o, q0: o.quaternion.clone(), s: new T.Vector3(), sv: new T.Vector3(), p: null, v: new T.Vector3(), fringe: o.name.includes('fringe') }); });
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
  // the dangling bits: a spring on each, pushed by how the wizard's body moves
  const tv = new T.Vector3(), acc = new T.Vector3(), d0 = new T.Vector3(), d1 = new T.Vector3(), eq = new T.Vector3(), DOWN = new T.Vector3(0, -1, 0);
  const tq = new T.Quaternion(), pq = new T.Quaternion(), dq = new T.Quaternion();
  function swing(W, M, dt) {
    const amt = get('swing', 1); if (!M.dangles.length || amt <= 0) return;
    if (dt <= 0) return; dt = Math.min(dt, 1 / 20);
    M.root.updateMatrixWorld(true);
    for (const D of M.dangles) {
      const b = D.b; b.quaternion.copy(D.q0); b.updateMatrixWorld(true);
      b.getWorldPosition(tv);
      if (!D.p) { D.p = tv.clone(); continue; }
      acc.subVectors(tv, D.p).divideScalar(dt);             // its velocity now
      const vel = acc.clone(); acc.sub(D.v).divideScalar(dt); D.v.copy(vel); D.p.copy(tv);
      if (acc.length() > 80) acc.setLength(80);
      b.getWorldQuaternion(tq); d0.set(0, 1, 0).applyQuaternion(tq);   // which way it hangs, at rest
      const K = D.fringe ? 90 : 45, C = 2 * Math.sqrt(K) * 0.3;
      // where it would settle: trailing behind as it moves, and toward the ground
      eq.copy(vel).multiplyScalar(-0.045 * amt).addScaledVector(DOWN, D.fringe ? 0.15 : 0.5).addScaledVector(d0, -d0.dot(DOWN) * (D.fringe ? 0.15 : 0.5));
      D.sv.addScaledVector(tv.subVectors(eq, D.s).multiplyScalar(K).addScaledVector(D.sv, -C).addScaledVector(acc, -0.03 * K * amt / 45), dt);
      D.s.addScaledVector(D.sv, dt);
      D.s.addScaledVector(d0, -D.s.dot(d0));                // only sideways
      if (D.s.length() > 1.3) D.s.setLength(1.3);
      d1.copy(d0).add(D.s).normalize();
      dq.setFromUnitVectors(d0, d1);
      b.parent.getWorldQuaternion(pq);
      b.quaternion.copy(pq).invert().multiply(dq).multiply(pq).multiply(D.q0);
    }
  }
  return [
    { id: 'wizard', label: 'Wizard model', help: 'Every wizard becomes a rigged model with Idle, Run and Throw animations. SIMPLE: hand-made: horns, sleeves, a rope belt with a medallion and pouches, a tasselled hem and a floppy hood tip with a tassel. HORNED: ram horns, floating gloves, big boots', min: 0, max: 2, step: 1, value: 0, dice: false,
      fmt: (x) => ['OFF', 'SIMPLE', 'HORNED'][x], apply: (v) => { if (v) load(v); else for (const W of game.ALL) undress(W); }, frame },
    { id: 'speed', label: 'Animation speed', help: 'How fast the model\'s animations play', min: 0.4, max: 2, step: 0.05, value: 1, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'swing', label: 'Swing', help: 'How much the tassels and the charms on the belt swing as the wizard moves (0: they only follow the animation)', min: 0, max: 2.5, step: 0.05, value: 1, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'windup', label: 'Wind up while charging', help: 'Holding a charge holds the throw\'s wind-up pose', kind: 'onoff', value: 1 }
  ];
});
