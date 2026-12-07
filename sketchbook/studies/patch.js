// Study: Patch. Creative coding without code (kit/patch.js): a picture made by a stack of blocks (Source, Repeat,
// Colours, Movers), every block a shelf of knobs in the Knobs tab. Mutate nudges a few knobs at random, Shuffle rolls
// them all, X takes the last roll back. The stick turns the whole thing in your hands. Keep any you like with Select:
// the journal saves its recipe like any look.
SKETCH.study({
  id: 'patch',
  shelves: ['psrc', 'prep', 'pcol', 'pmov'],
  name: 'Patch',
  actName: 'Mutate',
  hopName: 'Shuffle',
  idea: 'Pictures from a stack of blocks: a shape, copies of it, colours, and things that move the knobs. No code.',
  hint: '<b>Mutate</b> A or Space · <b>Shuffle</b> B or K · <b>Undo</b> X · <b>Turn it</b> stick, left half or WASD<br><b>Knobs</b> Start or Tab: the Patch shelves · <b>Look</b> L1/R1 · <b>Snap</b> Select or P',
  looks: [
    { name: 'Hedron bloom', how: 'Eight wire dodecahedra in a ring round a bigger one, each turned 18° more than the last, in Hedron colours.',
      recipe: { 'stage.sky': 3, 'view.pitch': 5, 'view.dist': 9 } },
    { name: 'Sunflower', how: '64 small solid icosahedra on a sunflower spiral, growing toward the edge, sunset colours; the whole thing slowly orbits.',
      recipe: { 'stage.sky': 3, 'stage.shade': 2, 'view.pitch': 5, 'view.dist': 9, 'psrc.shape': 4, 'psrc.draw': 1, 'psrc.size': 0.15, 'prep.mode': 3, 'prep.copies': 64, 'prep.radius': 3,
        'prep.grow': 0.6, 'prep.wobble': 0.1, 'prep.middle': 0, 'pcol.pal': 3, 'pmov.orbit': 0.2 } },
    { name: 'Cage', how: 'A ball of 32 wire cubes, each twisted a little more, in mono; a slow wave pulls the ball in and out.',
      recipe: { 'stage.sky': 3, 'view.pitch': 5, 'view.dist': 9, 'psrc.shape': 1, 'psrc.size': 0.25, 'prep.mode': 5, 'prep.copies': 32, 'prep.radius': 2.4, 'prep.twist': 7,
        'prep.middle': 0, 'pcol.pal': 5, 'pmov.target': 1, 'pmov.depth': 0.5, 'pmov.speed': 0.15 } },
    { name: 'Riso grid', how: 'A grid of 25 octahedra drawn solid with black edges, in riso inks, two steps apart; a wave makes them swell and shrink.',
      recipe: { 'stage.sky': 2, 'stage.shade': 1, 'view.pitch': 5, 'view.dist': 9, 'psrc.shape': 2, 'psrc.draw': 2, 'psrc.size': 0.3, 'psrc.spin': 0.15, 'prep.mode': 2, 'prep.copies': 25,
        'prep.radius': 2.4, 'prep.twist': 12, 'prep.wobble': 0, 'prep.middle': 0, 'pcol.pal': 2, 'pcol.step': 2, 'pmov.target': 2, 'pmov.depth': 0.6, 'pmov.speed': 0.3 } }
  ],
  build(kit) {
    const T = kit.THREE, P = KIT.patch(kit.scene);
    const centre = new T.Object3D(); kit.scene.add(centre); kit.follow(centre);   // the camera looks at y*0.5 + 0.8: the middle
    const turn = { x: 0, y: 0, vx: 0, vy: 0 };
    const undo = [];
    const set = (id, val) => SKETCH.tweak(id, val);
    const rollOne = (t, wild) => {
      const span = t.max - t.min;
      if (t.kind === 'onoff' || span / t.step < 12) return t.min + Math.floor(Math.random() * (span / t.step + 1)) * t.step;
      return wild ? t.min + Math.random() * span : LAB.get(t.id) + (Math.random() * 2 - 1) * span * 0.2;
    };
    const roll = (ids, wild) => {
      const before = {}; for (const id of ids) before[id] = LAB.get(id);
      undo.push(before); if (undo.length > 30) undo.shift();
      for (const id of ids) set(id, rollOne(LAB.byId[id], wild));
    };
    const mutate = () => {
      const all = KIT.PATCH.ids(), pick = [];
      while (pick.length < 3) { const id = all[Math.floor(Math.random() * all.length)]; if (!pick.includes(id)) pick.push(id); }
      roll(pick, false); kit.say('Mutate: ' + pick.map(id => LAB.byId[id].label).join(', '));
    };
    const shuffle = () => { roll(KIT.PATCH.ids(), true); kit.say('Shuffle'); };
    const back = () => { const b = undo.pop(); if (!b) { kit.say('Nothing to undo'); return; } for (const id in b) set(id, b[id]); kit.say('Undo'); };
    return {
      // stands further back on a tall screen, so a ring fits across it
      camScale() { return Math.max(1, 0.85 / kit.camera.aspect); },
      frame(dt, input) {
        if (kit.pressed('x')) back();
        // the stick turns it like a thing in your hands; let go and it eases back
        turn.vy += input.x * dt * 6; turn.vx += input.z * dt * 6;
        turn.vx *= Math.exp(-4 * dt); turn.vy *= Math.exp(-4 * dt);
        turn.x += turn.vx * dt; turn.y += turn.vy * dt;
        if (!input.x && !input.z) { turn.x *= Math.exp(-1.5 * dt); turn.y *= Math.exp(-1.5 * dt); }
        P.group.rotation.x = turn.x; P.group.rotation.y = turn.y;
        P.update(dt);
      },
      act() { mutate(); },
      hop() { shuffle(); },
      key(k) { if (k === 'KeyX') { back(); return true; } return false; }
    };
  }
});
