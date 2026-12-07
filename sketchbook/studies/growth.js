// Study: Growth. Plants grown from a word and a rewriting rule (an L-system): each round, every letter is replaced by
// its rule, then a turtle walks the word: F steps forward drawing a line, + - turn, & ^ tip forward and back, \ / roll,
// [ ] remember a spot and come back to it (a branch). Kind picks the rule; Rounds, Angle, Jitter and Shrink shape it.
// A grows another of the same kind, B the next kind. The stick turns it.
(() => {
  const KINDS = [
    ['BUSH', 'F', { F: 'FF+[+F-F-F]-[-F+F+F]' }, 22, 4],
    ['FERN', 'X', { X: 'F+[[X]-X]-F[-FX]+X', F: 'FF' }, 25, 5],
    ['TREE', 'FX', { X: '[&+FX][&-FX][^/FX][^\\FX]', F: 'F' }, 28, 5],
    ['WEED', 'F', { F: 'F[+F]F[-F][&F]' }, 22, 4],
    ['CORAL', 'X', { X: 'F[&+X][^-X][/&X]FX', F: 'F' }, 30, 5],
    ['FLAKE', 'F--F--F', { F: 'F+F--F+F' }, 60, 4]
  ];
  const BY = ['DEPTH', 'HEIGHT', 'ONE'];
  LAB.shelf('grow', 'Growth', () => [
    { id: 'kind', label: 'Kind', help: 'Which rule it grows by', min: 0, max: KINDS.length - 1, step: 1, value: 2, fmt: (x) => KINDS[x][0] },
    { id: 'rounds', label: 'Rounds', help: 'How many times the rule is applied (0: the kind\'s own)', min: 0, max: 7, step: 1, value: 0, fmt: (x) => (x ? String(x) : 'AUTO') },
    { id: 'angle', label: 'Angle', help: 'How far each turn goes (0: the kind\'s own)', min: 0, max: 90, step: 1, value: 0, fmt: (x) => (x ? x + '°' : 'AUTO') },
    { id: 'jitter', label: 'Jitter', help: 'Every turn a bit different: wild and natural', min: 0, max: 1, step: 0.05, value: 0.25 },
    { id: 'shrink', label: 'Shrink', help: 'Each branch shorter than the one it grew from', min: 0.4, max: 1, step: 0.02, value: 0.82 },
    { id: 'time', label: 'Grow time', help: 'Seconds to grow in', min: 0.2, max: 10, step: 0.2, value: 3, fmt: (x) => x.toFixed(1) + ' s' },
    { id: 'pal', label: 'Palette', help: 'The colours', min: 0, max: 6, step: 1, value: 4, fmt: (x) => KIT.PALETTE_NAMES[x] },
    { id: 'by', label: 'Colour by', help: 'DEPTH (trunk to tips), HEIGHT, or ONE colour', min: 0, max: 2, step: 1, value: 0, fmt: (x) => BY[x] },
    { id: 'spin', label: 'Spin', help: 'Turns a second', min: -0.5, max: 0.5, step: 0.05, value: 0.05 }
  ]);
  const MAX = 60000;   // segments at most: rounds stop early past this
  function grow(K, rounds) {
    let w = K[1];
    for (let r = 0; r < rounds; r++) {
      let n = ''; for (const ch of w) n += K[2][ch] ?? ch;
      if ((n.match(/F/g) || []).length > MAX) break;
      w = n;
    }
    return w;
  }
  SKETCH.study({
    id: 'growth',
    name: 'Growth',
    shelves: ['grow'],
    actName: 'Regrow',
    hopName: 'Next',
    idea: 'Plants grown from a word and a rule that rewrites it, then drawn by a turtle. Change the rule, the angle, the wildness.',
    hint: '<b>Regrow</b> A or Space · <b>Next kind</b> B or K · <b>Turn it</b> stick, left half or WASD<br><b>Knobs</b> Start or Tab · <b>Look</b> L1/R1 · <b>Snap</b> Select or P',
    looks: [
      { name: 'Acid tree', how: 'A 3D tree, four branches each time, a little jitter, coloured trunk to tips in acid greens.', recipe: { 'stage.sky': 3, 'view.pitch': 10, 'view.dist': 9 } },
      { name: 'Fern', how: 'The classic fern rule, in Hedron colours by height, held still, with soft glow.',
        recipe: { 'stage.sky': 3, 'view.pitch': 5, 'view.dist': 9, 'grow.kind': 1, 'grow.pal': 0, 'grow.by': 1, 'grow.spin': 0, 'grow.jitter': 0.1, 'grow.shrink': 1, 'tone.glow': 0.6 } },
      { name: 'Coral', how: 'A coral that branches every way, wild jitter, sunset colours, on dusk.',
        recipe: { 'stage.sky': 1, 'view.pitch': 15, 'view.dist': 9, 'grow.kind': 4, 'grow.pal': 3, 'grow.jitter': 0.6, 'grow.shrink': 0.9 } },
      { name: 'Snowflake', how: 'A Koch snowflake: one line rewritten into ever more corners, Studio blue on paper with ink.',
        recipe: { 'stage.sky': 2, 'view.pitch': 5, 'view.dist': 9, 'grow.kind': 5, 'grow.pal': 1, 'grow.jitter': 0, 'grow.shrink': 1, 'grow.spin': 0, 'grow.by': 2, 'ink.n': 2 } }
    ],
    build(kit) {
      const T = kit.THREE, v = (id) => LAB.get(id);
      const group = new T.Group(); group.position.y = 0.8; kit.scene.add(group);
      const centre = new T.Object3D(); kit.scene.add(centre); kit.follow(centre);
      let lines = null, built = '', seed = 1, count = 0, t = 0;
      function build() {
        if (lines) { group.remove(lines); lines.geometry.dispose(); }
        const K = KINDS[v('grow.kind')], word = grow(K, v('grow.rounds') || K[4]);
        const ang = (v('grow.angle') || K[3]) * Math.PI / 180, jit = v('grow.jitter'), shrink = v('grow.shrink');
        let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
        const pos = [], lvl = [];
        let p = new T.Vector3(), q = new T.Quaternion(), depth = 0;
        const stack = [], axis = { x: new T.Vector3(1, 0, 0), y: new T.Vector3(0, 1, 0), z: new T.Vector3(0, 0, 1) }, tq = new T.Quaternion(), fwd = new T.Vector3();
        const turn = (ax, a) => { tq.setFromAxisAngle(ax, a * (1 + jit * rnd() * 0.6)); q.multiply(tq); };
        const flat = K[0] === 'FERN' || K[0] === 'FLAKE';
        for (const ch of word) {
          if (ch === 'F') { fwd.set(0, 1, 0).applyQuaternion(q).multiplyScalar(Math.pow(shrink, depth)); const n = p.clone().add(fwd); pos.push(p.x, p.y, p.z, n.x, n.y, n.z); lvl.push(depth); p = n; }
          else if (ch === '+') turn(axis.z, ang); else if (ch === '-') turn(axis.z, -ang);
          else if (ch === '&') turn(axis.x, ang); else if (ch === '^') turn(axis.x, -ang);
          else if (ch === '\\') turn(axis.y, ang); else if (ch === '/') turn(axis.y, -ang);
          else if (ch === '[') { stack.push([p.clone(), q.clone(), depth]); depth++; }
          else if (ch === ']') { const st = stack.pop(); if (st) [p, q, depth] = st; }
          if (!flat && ch === 'F' && jit) turn(axis.y, jit * rnd() * 0.5);
        }
        const n = pos.length / 6; if (!n) return;
        const box = new T.Box3().setFromArray(pos), c = box.getCenter(new T.Vector3()), size = box.getSize(new T.Vector3()), k = 5 / Math.max(size.x, size.y, size.z, 1e-6);
        const col = new Float32Array(n * 6), pal = KIT.PATCH.PALS[v('grow.pal')][1].map(x => new T.Color(x)), by = v('grow.by'), top = lvl.reduce((a, b) => Math.max(a, b), 1), tmp = new T.Color();
        for (let i = 0; i < pos.length; i++) pos[i] = (pos[i] - c.getComponent(i % 3)) * k;
        for (let i = 0; i < n; i++) {
          const f = by === 0 ? lvl[i] / top : by === 1 ? pos[i * 6 + 1] / 5 + 0.5 : 0, x = Math.max(0, Math.min(0.999, f)) * (pal.length - 1), j = Math.floor(x);
          tmp.copy(pal[j]).lerp(pal[Math.min(pal.length - 1, j + 1)], x - j); col.set([tmp.r, tmp.g, tmp.b, tmp.r, tmp.g, tmp.b], i * 6);
        }
        const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3));
        lines = new T.LineSegments(geo, new T.LineBasicMaterial({ vertexColors: true }));
        group.add(lines); count = n; t = 0; geo.setDrawRange(0, 0);
      }
      const turnS = { x: 0, y: 0, vx: 0, vy: 0 };
      return {
        camScale() { return Math.max(1, 0.7 / kit.camera.aspect); },
        frame(dt, input) {
          const key = ['grow.kind', 'grow.rounds', 'grow.angle', 'grow.jitter', 'grow.shrink', 'grow.pal', 'grow.by'].map(v).join(',') + ',' + seed;
          if (key !== built) { built = key; build(); }
          if (lines) { t += dt; lines.geometry.setDrawRange(0, Math.floor(Math.min(1, t / v('grow.time')) * count) * 2); }
          turnS.vy += input.x * dt * 6; turnS.vx += input.z * dt * 6; turnS.vx *= Math.exp(-4 * dt); turnS.vy *= Math.exp(-4 * dt);
          turnS.x += turnS.vx * dt; turnS.y += turnS.vy * dt + v('grow.spin') * dt * Math.PI * 2;
          group.rotation.set(turnS.x, turnS.y, 0);
        },
        act() { seed = 1 + Math.floor(Math.random() * 99999); },
        hop() { SKETCH.tweak('grow.kind', (v('grow.kind') + 1) % KINDS.length); kit.say(KINDS[v('grow.kind')][0]); }
      };
    }
  });
})();
