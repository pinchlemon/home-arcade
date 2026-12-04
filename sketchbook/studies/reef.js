// Study: Reef. Made-up sea creatures grown from a few numbers (kit/reef.js): a body covered in thousands of tiny
// parts, swaying. Touch the creature to brush it (parts lean away and shrink back) and send a ripple through it;
// drag off it to spin it. New grows another of the same kind; Mutate rolls a whole new species.
// Controller: stick moves the hand, A pulses, B new, X mutate. Keys: WASD hand, Space pulse, N new, M mutate.
SKETCH.study({
  id: 'reef',
  name: 'Reef',
  pointer: true,
  actName: 'New',
  hopName: 'Mutate',
  idea: 'Sea creatures grown from a few numbers: a body, thousands of tiny parts. Brush them, pulse them, roll new species.',
  hint: '<b>Touch / mouse</b> brush the creature · drag beside it to spin it · <b>New</b> another of its kind · <b>Mutate</b> a new species<br><b>Controller</b> stick moves the hand · A pulse · B new · X mutate · <b>Look</b> L1/R1 · <b>Snap</b> Select · <b>Panel</b> Start',
  looks: [
    { name: 'Velvet worm', how: 'A worm in short velvet fur (stacked see-through shells) and a fine coat of hairs, with a ruffled frill running along both edges. It undulates as a wave travels down it; red shadows instead of grey make it look lit from inside.',
      recipe: { 'stage.shade': 2, 'reef.body': 0, 'reef.palette': 8, 'reef.thick': 1.2, 'reef.curl': 0.6, 'reef.part': 5, 'reef.density': 2500, 'reef.len': 0.16, 'reef.width': 0.3, 'reef.fur': 1,
        'reef.l2part': 8, 'reef.l2where': 5, 'reef.l2density': 1100, 'reef.l2len': 0.2, 'reef.l2width': 0.3, 'reef.l2col': 0, 'reef.bend': 0.7, 'reef.wave': 0.25, 'reef.sss': 0.6, 'reef.wax': 0.35,
        'reef.backdrop': 0, 'reef.seed': 4, 'tone.sat': 0.15, 'screen.vignette': 0.25, 'screen.grain': 0.12, 'view.dist': 9, 'view.pitch': 12, 'view.fov': 30 } },
    { name: 'Coral bloom', how: 'A branching coral with a bumpy beaded skin and pom-poms of spines at every branch end, their tips dark. A few stalked balls in patches. It sways from the root; soft light, a waxy glow, a close-up lens blur.',
      recipe: { 'stage.shade': 2, 'reef.body': 1, 'reef.palette': 0, 'reef.part': 1, 'reef.density': 3000, 'reef.len': 0.06, 'reef.col': 3, 'reef.fur': 0.4,
        'reef.l2part': 1, 'reef.l2where': 6, 'reef.l2density': 1800, 'reef.l2len': 0.32, 'reef.l2width': 0.12, 'reef.l2col': 0, 'reef.tips': 0.55,
        'reef.l3part': 7, 'reef.l3where': 7, 'reef.l3density': 250, 'reef.l3len': 0.16, 'reef.l3col': 1, 'reef.bend': 0.5, 'reef.wave': 0.2,
        'reef.wax': 0.35, 'reef.sss': 0.5, 'reef.backdrop': 0, 'reef.seed': 3, 'glow.tilt': 0.6, 'screen.vignette': 0.2, 'view.dist': 9, 'view.pitch': 12, 'view.fov': 30 } },
    { name: 'Lagoon blobs', how: 'Lumps in deep blue velvet with patches of white beads and white balls on stalks. It breathes: a ripple from its root every few seconds makes the stalks flinch.',
      recipe: { 'stage.shade': 2, 'reef.body': 3, 'reef.palette': 2, 'reef.fur': 1.2, 'reef.part': 1, 'reef.where': 7, 'reef.density': 1800, 'reef.len': 0.1, 'reef.col': 2,
        'reef.l2part': 7, 'reef.l2where': 0, 'reef.l2density': 220, 'reef.l2len': 0.3, 'reef.l2col': 2, 'reef.bend': 0.3, 'reef.wave': 0, 'reef.breathe': 4, 'reef.shy': 0.8,
        'reef.wax': 0.45, 'reef.sss': 0.5, 'reef.backdrop': 0, 'reef.seed': 5, 'screen.vignette': 0.2, 'view.dist': 9, 'view.pitch': 12, 'view.fov': 30 } },
    { name: 'Urchin worm', how: 'A curling worm of long thin spines, white at the tips and black at the root, laid back a little like fur (Comb). Dark sweep; it slowly writhes.',
      recipe: { 'stage.shade': 2, 'reef.body': 0, 'reef.part': 0, 'reef.palette': 1, 'reef.len': 0.6, 'reef.width': 0.1, 'reef.variety': 0.7, 'reef.comb': 0.5, 'reef.colourBy': 1,
        'reef.density': 3500, 'reef.wax': 0.2, 'reef.sway': 0.06, 'reef.current': 0.05, 'reef.bend': 0.5, 'reef.wave': 0.4, 'reef.backdrop': 1, 'reef.seed': 11, 'screen.grain': 0.15, 'view.dist': 9, 'view.pitch': 12, 'view.fov': 30 } },
    { name: 'Anemone', how: 'A star whose middle is packed with tiny lime beads and whose arms end in long violet tubes. Waves of the tubes closing run out along the arms.',
      recipe: { 'stage.shade': 2, 'reef.body': 4, 'reef.palette': 9, 'reef.part': 1, 'reef.where': 1, 'reef.density': 2600, 'reef.len': 0.07, 'reef.col': 2, 'reef.fur': 0.5,
        'reef.l2part': 3, 'reef.l2where': 3, 'reef.l2density': 1800, 'reef.l2len': 0.5, 'reef.l2width': 0.2, 'reef.l2col': 0, 'reef.taper': 0,
        'reef.bend': 0.6, 'reef.wave': 0.5, 'reef.waveCount': 1, 'reef.sss': 0.5, 'reef.wax': 0.35, 'reef.backdrop': 0, 'reef.seed': 9, 'view.dist': 9, 'view.pitch': 12, 'view.fov': 30 } },
    { name: 'Ink anemone', how: 'A star of short arms covered in fat round-tipped tubes, drawn as an illustration: toon light in three bands, four ink colours with edges, on warm paper.',
      recipe: { 'stage.shade': 0, 'stage.bands': 3, 'reef.body': 4, 'reef.part': 2, 'reef.palette': 3, 'reef.len': 0.4, 'reef.width': 0.35, 'reef.density': 900, 'reef.splay': 0.2,
        'reef.backdrop': 2, 'reef.seed': 7, 'ink.n': 4, 'ink.edge': 1, 'ink.paper': 0.4, 'view.dist': 9, 'view.pitch': 12, 'view.fov': 30 } }
  ],
  build(kit) {
    const T = kit.THREE, scene = kit.scene, cam = kit.camera;
    const R = KIT.reef(scene);
    const look = new T.Object3D(); look.position.y = -1.6; scene.add(look); kit.follow(look);   // the frame looks at y*0.5 + 0.8: the middle
    // the hand: a small soft dot
    const dot = new T.Mesh(new T.SphereGeometry(0.06, 12, 8), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthTest: false }));
    dot.renderOrder = 10; dot.visible = false; scene.add(dot);
    const ray = new T.Raycaster(), ndc = new T.Vector2(), plane = new T.Plane(), tmp = new T.Vector3(), camDir = new T.Vector3();
    const hand = { local: null, src: null, idle: 9, mode: null, lx: 0, ly: 0 };
    const cursor = { x: 0.8, y: 0.3 };
    const spin = { vel: 0.25, idle: 0 };
    const v = (id) => LAB.get(id);
    const toLocal = (p) => { R.group.updateMatrixWorld(); return R.group.worldToLocal(p.clone()); };
    const toWorld = (p) => R.group.localToWorld(p.clone());
    const screenRay = (x, y) => { ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, cam); return ray.ray; };
    // the hand on the creature: where the ray meets it, or else on a plane through the middle facing the camera
    const place = (r) => { R.group.updateMatrixWorld(); const h = R.cast(r); if (h) return h; cam.getWorldDirection(camDir); plane.setFromNormalAndCoplanarPoint(camDir, R.group.position);
      return r.intersectPlane(plane, tmp) ? toLocal(tmp) : null; };

    const GENUS = ['Echinata', 'Globulosa', 'Tubulosa', 'Calyx', 'Phyllia', 'Crinita'], KIND = ['vermis', 'ramosa', 'flabella', 'gemmata', 'stellata'];
    const name = () => GENUS[v('reef.part')] + ' ' + KIND[v('reef.body')] + ' no. ' + v('reef.seed');
    const set = (id, val) => (SKETCH.tweak ? SKETCH.tweak(id, val) : LAB.tweak(id, val));
    const fresh = () => { set('reef.seed', 1 + Math.floor(Math.random() * 999)); R.update(0, null); R.regrow(); kit.say(name()); };
    const mutate = () => {
      const r = Math.random, pick = (n) => Math.floor(r() * n), P = KIT.REEF;
      const body = pick(P.BODIES.length), part = pick(P.PARTS.length);
      const lay = (pre, on) => on ? { [pre + 'part']: 1 + pick(P.PARTS.length), [pre + 'where']: pick(P.WHERE.length), [pre + 'density']: 200 + pick(15) * 100, [pre + 'len']: 0.1 + r() * 0.4, [pre + 'width']: 0.1 + r() * 0.5, [pre + 'col']: pick(4) } : { [pre + 'part']: 0 };
      const vals = { 'reef.body': body, 'reef.part': part, 'reef.where': r() < 0.7 ? 0 : pick(P.WHERE.length), 'reef.col': r() < 0.7 ? 0 : pick(4), 'reef.accentPart': pick(P.PARTS.length), 'reef.accent': r() < 0.6 ? 0 : 0.1 + r() * 0.3, 'reef.palette': pick(P.PALS.length),
        'reef.colourBy': pick(3), 'reef.len': part === 1 ? 0.05 + r() * 0.15 : 0.1 + r() * 0.45, 'reef.width': 0.1 + r() * 0.4, 'reef.splay': r() * 0.6, 'reef.comb': r() < 0.5 ? 0 : (r() - 0.3) * 1.4,
        'reef.taper': r(), 'reef.variety': r() * 0.8, 'reef.curl': r() * 1.2, 'reef.branch': r(), 'reef.thick': 0.6 + r() * 1.1, 'reef.tips': r() < 0.5 ? 0 : r(), 'reef.seed': 1 + pick(999),
        'reef.fur': r() < 0.5 ? 0 : 0.3 + r() * 0.9, 'reef.bend': 0.2 + r() * 0.7, 'reef.wave': r() * 0.6, 'reef.sss': 0.3 + r() * 0.4,
        ...lay('reef.l2', r() < 0.75), ...lay('reef.l3', r() < 0.4) };
      for (const id in vals) set(id, vals[id]);
      R.update(0, null); R.regrow(); kit.say(name());
    };
    const pulseAt = () => { const p = hand.local || (R.segs[0] && R.segs[0].a); if (p) R.pulse(p); };
    kit.say(name());
    return {
      pointer(type, x, y) {
        if (kit.panelOpen()) return;
        if (type === 'pointerdown') {
          const r = screenRay(x, y); R.group.updateMatrixWorld(); const h = R.cast(r);
          hand.lx = x; hand.ly = y; hand.src = 'touch'; spin.idle = 0;
          if (h) { hand.mode = 'brush'; hand.local = h; hand.idle = 0; R.pulse(h); } else { hand.mode = 'spin'; spin.vel = 0; }
        } else if (type === 'pointermove') {
          const dx = x - hand.lx, dy = y - hand.ly; hand.lx = x; hand.ly = y;
          if (hand.mode === 'brush') { const p = place(screenRay(x, y)); if (p) { hand.local = p; hand.idle = 0; } }
          else if (hand.mode === 'spin') { R.group.rotation.y += dx * 0.008; spin.vel = dx * 0.5; R.group.rotation.x = Math.max(-0.7, Math.min(0.7, R.group.rotation.x + dy * 0.004)); spin.idle = 0; }
          else if (!('ontouchstart' in window)) { const p = place(screenRay(x, y)); if (p) { hand.local = p; hand.idle = 0; hand.src = 'mouse'; } }   // a mouse hovering brushes too
        } else { hand.mode = null; if (hand.src === 'touch') hand.idle = 9; }
      },
      frame(dt, input, camYaw) {
        // the controller's (or keys') hand, moved across the screen in front of the creature
        if (Math.hypot(input.x, input.z) > 0.05 && !kit.panelOpen()) {
          const lim = 2.4 * v('reef.size'); cursor.x = Math.max(-lim, Math.min(lim, cursor.x + input.x * dt * 1.8)); cursor.y = Math.max(-lim, Math.min(lim, cursor.y - input.z * dt * 1.8));
          hand.src = 'pad'; hand.idle = 0; spin.idle = 0;
        }
        if (hand.src === 'pad' && hand.idle < 3) {
          cam.updateMatrixWorld(); const right = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
          const p = R.group.position.clone().addScaledVector(right, cursor.x).addScaledVector(up, cursor.y);
          const r = new T.Ray(cam.position.clone(), p.sub(cam.position).normalize()); const h = place(r); if (h) hand.local = h;
        }
        hand.idle += dt; spin.idle += dt;
        const active = hand.local && (hand.mode === 'brush' || hand.idle < (hand.src === 'pad' ? 3 : 0.5));
        // spinning: drag, then coasting; left alone a while it turns slowly by itself to show itself off
        if (hand.mode !== 'spin') { spin.vel *= Math.exp(-1.6 * dt); if (spin.idle > 4) spin.vel += (0.25 - spin.vel) * Math.min(1, dt * 0.5); R.group.rotation.y += spin.vel * dt;
          R.group.rotation.x *= Math.exp(-0.4 * dt); }
        if (kit.pressed('x')) mutate();
        // fitted to the screen: as big as the camera shows across the narrower way, whatever its shape
        const fov = (cam.fov * Math.PI) / 180, half = Math.tan(fov / 2) * v('view.dist'), fit = Math.min(half * 0.8, half * cam.aspect * 1.2);
        R.group.scale.setScalar(fit / (R.radius || 1));
        R.update(dt, active ? hand.local : null);
        dot.visible = !!active; if (active) { R.group.updateMatrixWorld(); dot.position.copy(toWorld(hand.local)); }
      },
      act(src) { if (src === 'touch') fresh(); else pulseAt(); },
      hop(src) { if (src === 'touch') mutate(); else fresh(); },
      key(k) { if (k === 'KeyN') { fresh(); return true; } if (k === 'KeyM') { mutate(); return true; } return false; }
    };
  }
});
