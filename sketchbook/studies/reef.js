// Study: Reef. Made-up sea creatures grown from a few numbers (kit/reef.js): a body covered in thousands of tiny
// parts, swaying. Touch the creature to brush it (parts lean away and shrink back) and send a ripple through it;
// drag off it to spin it. New grows another of the same kind; Mutate rolls a whole new species.
// Controller: stick moves the hand, A pulses, B new, X mutate, L3 keep. Keys: WASD hand, Space pulse, N new, M mutate, V keep, F family.
// Family: kept creatures and the kids of crosses (a kid takes one parent's body and the other's traits).
SKETCH.study({
  id: 'reef',
  shelves: ['reef'],
  name: 'Reef',
  pointer: true,
  actName: 'New',
  hopName: 'Mutate',
  idea: 'Sea creatures grown from a few numbers: a body, thousands of tiny parts. Brush them, pulse them, roll new species.',
  hint: '<b>Touch / mouse</b> brush the creature · drag beside it to spin it · <b>New</b> another of its kind · <b>Mutate</b> a new species<br><b>Family</b> pick two, Cross for three kids · <b>Controller</b> stick moves the hand · A pulse · B new · X mutate · L3 keep · <b>Look</b> L1/R1 · <b>Snap</b> Select · <b>Panel</b> Start',
  looks: [
    { name: 'Velvet worm', how: 'A fat worm in fine velvet with a fluffy head, a dark ruffle along its back and two cream frills down each upper edge. One key light with shadows, soft studio light round it, film-like colour.',
      recipe: { 'stage.shade': 2, 'stage.lights': 1, 'reef.studio': 1, 'reef.body': 0, 'reef.palette': 10, 'reef.thick': 1.35, 'reef.curl': 0.2, 'reef.seed': 4, 'reef.head': 0.85,
        'reef.part': 5, 'reef.density': 0, 'reef.fur': 0.45, 'reef.furLayers': 28, 'reef.furFine': 3.5, 'reef.furHead': 2.5,
        'reef.ruf': 1, 'reef.rufWidth': 0.6, 'reef.rufWaves': 6, 'reef.rufDepth': 0.9, 'reef.rufIn': 4, 'reef.rufOut': 2,
        'reef.ruf2': 2, 'reef.ruf2Width': 0.7, 'reef.ruf2Waves': 4.5, 'reef.ruf2Depth': 0.6, 'reef.ruf2Lift': 1.6, 'reef.ruf2In': 2, 'reef.ruf2Out': 3,
        'reef.ruf3': 2, 'reef.ruf3Width': 0.5, 'reef.ruf3Waves': 3.5, 'reef.ruf3Depth': 0.35, 'reef.ruf3Lift': 0.9, 'reef.ruf3In': 1, 'reef.ruf3Out': 2,
        'reef.bend': 0.4, 'reef.wave': 0, 'reef.sway': 0.1, 'reef.sss': 0.25, 'reef.wax': 0.12, 'reef.backdrop': 4,
        'screen.vignette': 0.25, 'screen.grain': 0.05, 'view.dist': 9, 'view.pitch': 24, 'view.fov': 30 } },
    { name: 'Coral bloom', how: 'A branching coral with a bumpy beaded skin and pom-poms of spines at every branch end, their tips dark. A few stalked balls in patches. It sways from the root; soft light, a waxy glow, a close-up lens blur.',
      recipe: { 'stage.shade': 2, 'reef.body': 1, 'reef.palette': 0, 'reef.part': 1, 'reef.density': 3000, 'reef.len': 0.06, 'reef.col': 3, 'reef.fur': 0.4,
        'reef.l2part': 1, 'reef.l2where': 6, 'reef.l2density': 1800, 'reef.l2len': 0.32, 'reef.l2width': 0.12, 'reef.l2col': 0, 'reef.tips': 0.55,
        'reef.l3part': 7, 'reef.l3where': 7, 'reef.l3density': 250, 'reef.l3len': 0.16, 'reef.l3col': 1, 'reef.bend': 0.5, 'reef.wave': 0.2,
        'reef.wax': 0.15, 'reef.sss': 0.25, 'reef.backdrop': 4, 'reef.seed': 3, 'stage.lights': 1, 'reef.studio': 1, 'glow.tilt': 0.6, 'screen.vignette': 0.2, 'view.dist': 7, 'view.pitch': 12, 'view.fov': 30 } },
    { name: 'Lagoon blobs', how: 'Lumps in deep blue velvet with patches of white beads and white balls on stalks. It breathes: a ripple from its root every few seconds makes the stalks flinch.',
      recipe: { 'stage.shade': 2, 'reef.body': 3, 'reef.palette': 2, 'reef.fur': 1.2, 'reef.part': 1, 'reef.where': 7, 'reef.density': 1800, 'reef.len': 0.1, 'reef.col': 2,
        'reef.l2part': 7, 'reef.l2where': 0, 'reef.l2density': 220, 'reef.l2len': 0.3, 'reef.l2col': 2, 'reef.bend': 0.3, 'reef.wave': 0, 'reef.breathe': 4, 'reef.shy': 0.8,
        'reef.wax': 0.15, 'reef.sss': 0.25, 'reef.backdrop': 4, 'reef.seed': 5, 'stage.lights': 1, 'reef.studio': 1, 'screen.vignette': 0.2, 'view.dist': 9, 'view.pitch': 12, 'view.fov': 30 } },
    { name: 'Urchin worm', how: 'A curling worm of long thin spines, white at the tips and black at the root, laid back a little like fur (Comb). Dark sweep; it slowly writhes.',
      recipe: { 'stage.shade': 2, 'reef.body': 0, 'reef.part': 0, 'reef.palette': 1, 'reef.len': 0.6, 'reef.width': 0.1, 'reef.variety': 0.7, 'reef.comb': 0.5, 'reef.colourBy': 1,
        'reef.density': 3500, 'reef.wax': 0.1, 'stage.lights': 1, 'reef.studio': 1, 'reef.sway': 0.06, 'reef.current': 0.05, 'reef.bend': 0.5, 'reef.wave': 0.4, 'reef.backdrop': 1, 'reef.seed': 11, 'screen.grain': 0.15, 'view.dist': 9, 'view.pitch': 12, 'view.fov': 30 } },
    { name: 'Anemone', how: 'A star whose middle is packed with tiny lime beads and whose arms end in long violet tubes. Waves of the tubes closing run out along the arms.',
      recipe: { 'stage.shade': 2, 'reef.body': 4, 'reef.palette': 9, 'reef.part': 1, 'reef.where': 1, 'reef.density': 2600, 'reef.len': 0.07, 'reef.col': 2, 'reef.fur': 0.5,
        'reef.l2part': 3, 'reef.l2where': 3, 'reef.l2density': 1800, 'reef.l2len': 0.5, 'reef.l2width': 0.2, 'reef.l2col': 0, 'reef.taper': 0,
        'reef.bend': 0.6, 'reef.wave': 0.5, 'reef.waveCount': 1, 'reef.sss': 0.25, 'reef.wax': 0.12, 'reef.backdrop': 4, 'reef.seed': 9, 'stage.lights': 1, 'reef.studio': 1, 'view.dist': 9, 'view.pitch': 12, 'view.fov': 30 } },
    { name: 'Finger anemone', how: 'Six buds crowded with fat waxy fingers.',
      recipe: { 'stage.shade': 2, 'stage.lights': 1, 'reef.studio': 1, 'reef.backdrop': 4, 'reef.l2part': 0, 'reef.l3part': 0, 'view.dist': 7, 'view.pitch': 15, 'view.fov': 30, 'reef.body': 3, 'reef.count': 6, 'reef.part': 9, 'reef.len': 0.3, 'reef.width': 0.5, 'reef.density': 1100, 'reef.palette': 9, 'reef.fin': 2, 'reef.seed': 21 } },
    { name: 'Straws', how: 'A smooth pebble bristling with pale tubes.',
      recipe: { 'stage.shade': 2, 'stage.lights': 1, 'reef.studio': 1, 'reef.backdrop': 4, 'reef.l2part': 0, 'reef.l3part': 0, 'view.dist': 7, 'view.pitch': 15, 'view.fov': 30, 'reef.body': 13, 'reef.part': 2, 'reef.len': 0.45, 'reef.width': 0.22, 'reef.density': 1500, 'reef.col': 6, 'reef.palette': 2, 'reef.seed': 22 } },
    { name: 'Helix', how: 'A shell-like coil covered in glossy beads.',
      recipe: { 'stage.shade': 2, 'stage.lights': 1, 'reef.studio': 1, 'reef.backdrop': 4, 'reef.l2part': 0, 'reef.l3part': 0, 'view.dist': 7, 'view.pitch': 15, 'view.fov': 30, 'reef.body': 5, 'reef.count': 3, 'reef.part': 1, 'reef.len': 0.08, 'reef.density': 3500, 'reef.palette': 4, 'reef.fin': 5, 'reef.seed': 23 } },
    { name: 'Pompom', how: 'Lobes in deep velvet fur, rowing with it.',
      recipe: { 'stage.shade': 2, 'stage.lights': 1, 'reef.studio': 1, 'reef.backdrop': 4, 'reef.l2part': 0, 'reef.l3part': 0, 'view.dist': 7, 'view.pitch': 15, 'view.fov': 30, 'reef.body': 9, 'reef.count': 5, 'reef.part': 5, 'reef.len': 0.35, 'reef.density': 4000, 'reef.fur': 1, 'reef.palette': 6, 'reef.fin': 3, 'reef.bodyFin': 3, 'reef.seed': 24 } },
    { name: 'Dendrite', how: 'A forked coral of balls on stalks over a beaded skin.',
      recipe: { 'stage.shade': 2, 'stage.lights': 1, 'reef.studio': 1, 'reef.backdrop': 4, 'reef.l2part': 0, 'reef.l3part': 0, 'view.dist': 7, 'view.pitch': 15, 'view.fov': 30, 'reef.body': 1, 'reef.count': 3, 'reef.part': 6, 'reef.len': 0.25, 'reef.density': 1200, 'reef.l2part': 2, 'reef.l2where': 0, 'reef.l2len': 0.06, 'reef.l2density': 2500, 'reef.l2col': 3, 'reef.palette': 0, 'reef.seed': 25 } },
    { name: 'Medusa', how: 'A head with drooping arms of soap-film cups; it jets.',
      recipe: { 'stage.shade': 2, 'stage.lights': 1, 'reef.studio': 1, 'reef.backdrop': 4, 'reef.l2part': 0, 'reef.l3part': 0, 'view.dist': 7, 'view.pitch': 15, 'view.fov': 30, 'reef.body': 4, 'reef.count': 7, 'reef.part': 3, 'reef.len': 0.2, 'reef.width': 0.5, 'reef.density': 900, 'reef.palette': 5, 'reef.fin': 6, 'reef.seed': 26 } },
    { name: 'Urchin', how: 'Three globes of long dark spines.',
      recipe: { 'stage.shade': 2, 'stage.lights': 1, 'reef.studio': 1, 'reef.backdrop': 4, 'reef.l2part': 0, 'reef.l3part': 0, 'view.dist': 7, 'view.pitch': 15, 'view.fov': 30, 'reef.body': 3, 'reef.count': 3, 'reef.part': 0, 'reef.len': 0.55, 'reef.width': 0.08, 'reef.density': 3000, 'reef.colourBy': 1, 'reef.palette': 1, 'reef.seed': 27 } },
    { name: 'Caterpillar', how: 'A chain of balls in rods, squeezing itself along.',
      recipe: { 'stage.shade': 2, 'stage.lights': 1, 'reef.studio': 1, 'reef.backdrop': 4, 'reef.l2part': 0, 'reef.l3part': 0, 'view.dist': 7, 'view.pitch': 15, 'view.fov': 30, 'reef.body': 6, 'reef.count': 7, 'reef.part': 11, 'reef.len': 0.3, 'reef.density': 3000, 'reef.palette': 3, 'reef.seed': 28 } },
    { name: 'Arch', how: 'A bowed tube of stacked discs that claps its legs.',
      recipe: { 'stage.shade': 2, 'stage.lights': 1, 'reef.studio': 1, 'reef.backdrop': 4, 'reef.l2part': 0, 'reef.l3part': 0, 'view.dist': 7, 'view.pitch': 15, 'view.fov': 30, 'reef.body': 7, 'reef.part': 8, 'reef.len': 0.25, 'reef.width': 0.35, 'reef.density': 900, 'reef.palette': 7, 'reef.seed': 29 } },
    { name: 'Flounces', how: 'A wavy sheet with frills along its edges, rippling.',
      recipe: { 'stage.shade': 2, 'stage.lights': 1, 'reef.studio': 1, 'reef.backdrop': 4, 'reef.l2part': 0, 'reef.l3part': 0, 'view.dist': 7, 'view.pitch': 15, 'view.fov': 30, 'reef.body': 10, 'reef.part': 7, 'reef.where': 5, 'reef.len': 0.25, 'reef.density': 350, 'reef.ruf': 4, 'reef.rufWidth': 0.2, 'reef.palette': 4, 'reef.fin': 2, 'reef.seed': 30 } },
    { name: 'Scales', how: 'A head on a stalk in glossy overlapping scales; it swims like a tadpole.',
      recipe: { 'stage.shade': 2, 'stage.lights': 1, 'reef.studio': 1, 'reef.backdrop': 4, 'reef.l2part': 0, 'reef.l3part': 0, 'view.dist': 7, 'view.pitch': 15, 'view.fov': 30, 'reef.body': 8, 'reef.part': 10, 'reef.len': 0.18, 'reef.width': 0.5, 'reef.density': 2500, 'reef.palette': 8, 'reef.fin': 5, 'reef.seed': 31 } },
    { name: 'Trumpet', how: 'A body with a neck, a ribbed bell fringed with rods, and heaps of cups.',
      recipe: { 'stage.shade': 2, 'stage.lights': 1, 'reef.studio': 1, 'reef.backdrop': 4, 'reef.l2part': 0, 'reef.l3part': 0, 'view.dist': 7, 'view.pitch': 15, 'view.fov': 30, 'reef.body': 12, 'reef.part': 12, 'reef.len': 0.2, 'reef.width': 0.4, 'reef.density': 600, 'reef.palette': 0, 'reef.fin': 2, 'reef.seed': 32 } },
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

    const GENUS = ['Echinata', 'Globulosa', 'Tubulosa', 'Calyx', 'Phyllia', 'Crinita', 'Stipitata', 'Undulata', 'Discifera', 'Digitata', 'Squamosa', 'Virgata'];
    const KIND = ['vermis', 'ramosa', 'flabella', 'gemmata', 'stellata', 'spiralis', 'catenata', 'arcuata', 'clavata', 'lobata', 'lamina', 'rosea'];
    const nameOf = (sp) => (GENUS[sp['reef.part']] || 'Nova') + ' ' + (KIND[sp['reef.body']] || 'incerta') + ' no. ' + sp['reef.seed'];
    const name = () => nameOf(KIT.REEF.snapshot());
    const set = (id, val) => (SKETCH.tweak ? SKETCH.tweak(id, val) : LAB.tweak(id, val));
    const fresh = () => { set('reef.seed', 1 + Math.floor(Math.random() * 999)); R.update(0, null); R.regrow(); kit.say(name()); };
    // Lock (a Reef knob): Mutate leaves the body (its shape knobs) or the parts (everything else) as they are
    const mutate = () => {
      const vals = KIT.REEF.random(), isBody = (id) => KIT.REEF.BODYK.includes(id.slice(5)), lock = v('reef.lock') || 0;
      for (const id in vals) { if (lock === 1 && isBody(id)) continue; if (lock === 2 && !isBody(id)) continue; set(id, vals[id]); }
      R.update(0, null); R.regrow(); kit.say(name());
    };
    // Keep: this creature (every Reef knob) into the collection the Tank places from, with a small picture, its
    // parents and generation (kept ones are generation 0; kids of a cross one more than their older parent)
    const load = () => { let k = []; try { k = JSON.parse(localStorage.getItem('ha.reef.kept') || '[]'); } catch (e) {}
      k.forEach((c, i) => { if (!c.id) c.id = 'k' + (c.at || 0) + '-' + i; if (c.gen == null) c.gen = 0; if (!c.parents) c.parents = []; }); return k; };
    const save = (k) => { try { localStorage.setItem('ha.reef.kept', JSON.stringify(k)); return true; } catch (e) { kit.say('Not saved: phone storage full'); return false; } };
    const game = LAB.game;
    // a picture of whatever the camera sees right now: drawn straight to the screen and read back in the same moment
    const shot = (hideMain) => { try {
      const r = game.renderer, was = R.group.visible; if (hideMain) R.group.visible = false; r.setRenderTarget(null); r.render(scene, cam); R.group.visible = was;
      const src = r.domElement, c = document.createElement('canvas'), w = 200, h = 150; c.width = w; c.height = h;
      const sw = Math.min(src.width, src.height * w / h), sh = sw * h / w; c.getContext('2d').drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, w, h);
      return c.toDataURL('image/jpeg', 0.72); } catch (e) { return null; } };
    const keepIt = () => {
      const kept = load(); kept.push({ id: 'k' + Date.now(), name: name(), spec: KIT.REEF.snapshot(), at: Date.now(), pic: shot(false), gen: 0, parents: [] });
      if (save(kept)) kit.say('Kept · ' + kept.length);
    };
    // a kid grown out of sight for its picture: in the creature's place, the creature hidden, then gone again
    const picOf = (spec) => {
      const K = KIT.reef(scene, { spec, backdrop: false }); K.group.position.copy(R.group.position); K.group.rotation.copy(R.group.rotation);
      const fov = (cam.fov * Math.PI) / 180, half = Math.tan(fov / 2) * v('view.dist'); K.group.scale.setScalar(Math.min(half * 0.8, half * cam.aspect) / (K.radius || 1));
      for (let i = 0; i < 4; i++) K.update(3, null);
      const pic = shot(true); scene.remove(K.group); K.group.traverse(o => { o.geometry && o.geometry.dispose(); o.material && o.material.dispose && o.material.dispose(); }); R.update(0, null); return pic;
    };
    const show = (c) => { for (const id in c.spec) set(id, c.spec[id]); R.update(0, null); R.regrow(); kit.say(c.name);
      if (!c.pic) setTimeout(() => { const k = load(), e = k.find(x => x.id === c.id); if (e && !e.pic) { e.pic = shot(false); save(k); } }, 3200); };   // kept before pictures: one taken once it has grown

    // ---- Family: every kept creature and the kids of crosses, a row per generation, lines from parents to kids.
    // Tap (or A) picks up to two; Cross makes three kids of the two picked; Show grows the picked one here; Drop
    // removes it. Drag the board to move round it. Controller: D-pad moves, A pick, X cross, Y show, B close.
    let fam = null;
    const css = (el, o) => Object.assign(el.style, o);
    function famOpen() {
      if (fam) return famClose();
      const root = document.createElement('div'); root.className = 'plate reef-fam';
      css(root, { position: 'fixed', inset: '0', zIndex: 40, background: 'rgba(10,10,14,0.96)', touchAction: 'none', overflow: 'hidden' });
      const board = document.createElement('div'); css(board, { position: 'absolute', left: '0', top: '0', transformOrigin: '0 0' }); root.append(board);
      const lines = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); css(lines, { position: 'absolute', left: '0', top: '0', overflow: 'visible', pointerEvents: 'none' }); board.append(lines);
      const bar = document.createElement('div'); css(bar, { position: 'absolute', left: '0', right: '0', bottom: '0', display: 'flex', gap: '6px', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', padding: '10px 10px calc(10px + env(safe-area-inset-bottom))', background: 'rgba(10,10,14,0.9)' }); root.append(bar);
      document.body.append(root); root.addEventListener('scroll', () => { root.scrollLeft = 0; root.scrollTop = 0; });   // moved only by dragging
      fam = { root, board, lines, bar, picked: [], focus: 0, pan: { x: 16, y: 24 }, drag: null, cards: [] };
      { const k = load(), rows = {}; for (const c of k) rows[c.gen] = (rows[c.gen] || 0) + 1; const wide = Math.max(1, ...Object.values(rows)) * (CW + GX) - GX; fam.pan.x = Math.max(16, (innerWidth - wide) / 2); }   // the widest row centred, or from the left when it is wider than the screen
      root.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; fam.drag = { x: e.clientX, y: e.clientY, moved: 0, card: e.target.closest('[data-id]') }; });
      root.addEventListener('pointermove', (e) => { const d = fam && fam.drag; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.moved += Math.abs(dx) + Math.abs(dy); fam.pan.x += dx; fam.pan.y += dy; panTo(); });
      const up = () => { const d = fam && fam.drag; if (!d) return; fam.drag = null; if (d.moved < 8 && d.card) pick(d.card.dataset.id); };
      root.addEventListener('pointerup', up); root.addEventListener('pointercancel', () => { if (fam) fam.drag = null; });
      draw();
    }
    function famClose() { if (!fam) return; fam.root.remove(); fam = null; }
    const panTo = () => { fam.board.style.transform = `translate(${fam.pan.x}px, ${fam.pan.y}px)`; };
    const CW = 132, CH = 128, GX = 14, GY = 44;
    function draw() {
      const k = load(), byGen = new Map();
      for (const c of k) { if (!byGen.has(c.gen)) byGen.set(c.gen, []); byGen.get(c.gen).push(c); }
      const gens = [...byGen.keys()].sort((a, b) => a - b), pos = new Map();
      fam.board.querySelectorAll('[data-id]').forEach(e => e.remove()); fam.cards = [];
      gens.forEach((g, row) => byGen.get(g).forEach((c, i) => {
        const x = i * (CW + GX), y = row * (CH + GY); pos.set(c.id, { x, y });
        const card = document.createElement('div'); card.dataset.id = c.id; const on = fam.picked.includes(c.id);
        css(card, { position: 'absolute', left: x + 'px', top: y + 'px', width: CW + 'px', height: CH + 'px', borderRadius: '8px', background: '#16161c', overflow: 'hidden', boxShadow: on ? 'inset 0 0 0 2px var(--acc)' : 'inset 0 0 0 1px rgba(255,255,255,0.08)' });
        card.innerHTML = (c.pic ? `<img src="${c.pic}" style="width:100%;height:99px;object-fit:cover;display:block;pointer-events:none">` : '<div style="height:99px"></div>') +
          `<div style="font-size:10px;padding:5px 7px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.85">${c.gen ? 'G' + c.gen + ' · ' : ''}${c.name}</div>`;
        fam.board.append(card); fam.cards.push({ id: c.id, el: card, row, i });
      }));
      // lines: from each parent's bottom middle to the kid's top middle
      let d = ''; for (const c of k) { const p = pos.get(c.id); for (const pid of c.parents || []) { const q = pos.get(pid); if (!q || !p) continue;
        const x1 = q.x + CW / 2, y1 = q.y + CH, x2 = p.x + CW / 2, y2 = p.y, my = (y1 + y2) / 2; d += `M${x1} ${y1} C${x1} ${my} ${x2} ${my} ${x2} ${y2} `; } }
      fam.lines.innerHTML = `<path d="${d}" fill="none" stroke="rgba(160,170,255,0.55)" stroke-width="1.5"/>`;
      fam.focus = Math.min(fam.focus, Math.max(0, fam.cards.length - 1)); ring();
      fam.bar.innerHTML = '';
      const info = document.createElement('div'); css(info, { fontSize: '10px', opacity: '.7', padding: '0 6px' }); info.textContent = `${k.length} kept · ${fam.picked.length} picked`; fam.bar.append(info);
      if (!k.length) { const n = document.createElement('div'); css(n, { position: 'absolute', left: '0', top: '0', fontSize: '11px', opacity: '.6' }); n.textContent = 'No kept creatures'; n.dataset.id = ''; fam.board.append(n); }
      const b = (label, fn, ok) => { const e = document.createElement('button'); e.className = 'k'; e.textContent = label; e.disabled = !ok; e.addEventListener('click', (ev) => { ev.stopPropagation(); fn(); }); fam.bar.append(e); };
      b('Show', famShow, fam.picked.length >= 1); b('Cross', famCross, fam.picked.length === 2); b('Drop', famDrop, fam.picked.length >= 1); b('Close', famClose, true);
      panTo();
    }
    function ring() { fam.cards.forEach((c, i) => { c.el.style.outline = i === fam.focus && fam.pad ? '2px solid rgba(255,255,255,0.7)' : 'none'; c.el.style.outlineOffset = '2px'; }); }
    function pick(id) { if (!id) return; const p = fam.picked, i = p.indexOf(id); if (i >= 0) p.splice(i, 1); else { p.push(id); if (p.length > 2) p.shift(); } draw(); }
    function famShow() { const k = load(), c = k.find(x => x.id === fam.picked[fam.picked.length - 1]); if (!c) return; famClose(); show(c); }
    function famDrop() { const gone = new Set(fam.picked), k = load().filter(c => !gone.has(c.id)); for (const c of k) c.parents = (c.parents || []).filter(p => !gone.has(p)); save(k); fam.picked = []; draw(); }
    function famCross() {
      const k = load(), A = k.find(c => c.id === fam.picked[0]), B = k.find(c => c.id === fam.picked[1]); if (!A || !B) return;
      kit.say('Crossing…');
      setTimeout(() => {   // after the message shows: growing three kids for their pictures takes a moment
        const gen = Math.max(A.gen, B.gen) + 1, t = Date.now();
        const kids = [[A, B, 0], [B, A, 0], [A, B, 1]].map(([x, y, wild], i) => { const spec = KIT.REEF.breed(x.spec, y.spec, wild); return { id: 'k' + t + '-' + i, name: nameOf(spec), spec, at: t + i, gen, parents: [A.id, B.id], pic: picOf(spec) }; });
        const all = load(); all.push(...kids); if (save(all)) kit.say('3 kids'); if (fam) { fam.picked = []; draw(); }
      }, 30);
    }
    kit.button('Family', 'link', famOpen);
    KIT.reefNow = { picOf, load, famOpen, famClose, R };   // for tests
    // Picture: the creature at twice the screen's resolution, shared (the phone's share sheet) or downloaded
    const picture = () => { if (!kit.shotBig) return; kit.say('Picture…'); kit.shotBig(2, (blob) => { if (!blob) return kit.say('No picture');
      const file = new File([blob], name().replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file] }).catch(() => {});
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); kit.say('Picture saved'); } }); };
    kit.button('Picture', 'eye', picture);
    kit.button('Keep', 'pin', keepIt);   // round, next to Mutate and New
    const pulseAt = () => { const p = hand.local || (R.segs[0] && R.segs[0].a); if (p) { R.pulse(p); R.focusOn(p); } };
    kit.say(name());
    return {
      pointer(type, x, y) {
        if (kit.panelOpen()) return;
        if (type === 'pointerdown') {
          const r = screenRay(x, y); R.group.updateMatrixWorld(); const h = R.cast(r);
          hand.lx = x; hand.ly = y; hand.src = 'touch'; spin.idle = 0;
          if (h) { hand.mode = 'brush'; hand.local = h; hand.idle = 0; R.pulse(h); R.focusOn && R.focusOn(h); } else { hand.mode = 'spin'; spin.vel = 0; }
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
        if (fam) {   // the family board has the buttons
          const n = fam.cards.length, cur = fam.cards[fam.focus]; let moved = false;
          const go = (row, i) => { const c = fam.cards.findIndex(q => q.row === row && q.i === i) >= 0 ? fam.cards.findIndex(q => q.row === row && q.i === i) : fam.cards.findIndex(q => q.row === row); if (c >= 0) { fam.focus = c; moved = true; } };
          if (n && cur) { if (kit.pressed('right') && fam.focus < n - 1) { fam.focus++; moved = true; } if (kit.pressed('left') && fam.focus > 0) { fam.focus--; moved = true; }
            if (kit.pressed('down')) go(cur.row + 1, cur.i); if (kit.pressed('up')) go(cur.row - 1, cur.i); }
          if (moved) { fam.pad = true; const c = fam.cards[fam.focus]; fam.pan.x = innerWidth / 2 - (c.i * (CW + GX) + CW / 2); fam.pan.y = innerHeight / 2.6 - (c.row * (CH + GY) + CH / 2); panTo(); ring(); }
          if (kit.pressed('a') && cur) { fam.pad = true; pick(cur.id); }
          if (kit.pressed('x') && fam.picked.length === 2) famCross();
          if (kit.pressed('y') && fam.picked.length) famShow();
          if (kit.pressed('b')) famClose();
          return;
        }
        if (kit.pressed('x')) mutate();
        if (kit.pressed('l3')) keepIt();
        // fitted to the screen: as big as the camera shows across the narrower way, whatever its shape
        const fov = (cam.fov * Math.PI) / 180, half = Math.tan(fov / 2) * v('view.dist'), fit = Math.min(half * 0.8, half * cam.aspect * 1.0);
        R.group.scale.setScalar(fit / (R.radius || 1));
        R.update(dt, active ? hand.local : null);
        dot.visible = !!active; if (active) { R.group.updateMatrixWorld(); dot.position.copy(toWorld(hand.local)); }
      },
      modal: () => !!fam,
      act(src) { if (src === 'touch') fresh(); else pulseAt(); },
      hop(src) { if (src === 'touch') mutate(); else fresh(); },
      key(k) { if (k === 'KeyF') { famOpen(); return true; } if (fam) { if (k === 'Escape') { famClose(); return true; } return false; } if (k === 'KeyN') { fresh(); return true; } if (k === 'KeyM') { mutate(); return true; } if (k === 'KeyV') { keepIt(); return true; } return false; }
    };
  }
});
