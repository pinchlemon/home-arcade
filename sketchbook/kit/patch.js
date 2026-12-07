// Ingredient: Patch. Creative coding without code: a picture made by a stack of blocks, each block a shelf of knobs.
//   Source:  the thing that gets drawn (one of the five solids, a ring or a star), how it's drawn (wire, solid,
//            both, dots), its size, spin and tilt.
//   Repeat:  copies of it laid out by a rule (one, ring, grid, sunflower spiral, line, ball), how many, how far
//            apart, and how each copy differs from the one before (twist, grow, wobble). Middle puts one in the centre.
//   Colours: a palette from Hedron's own colours and a few more; Step is how far along it each copy moves.
//   Movers:  things that turn knobs for you while it plays. A slow wave (LFO) moves the knob picked in Moves, by
//            Depth; Orbit turns the whole ring; Breathe swells and shrinks the lot.
// KIT.patch(scene) -> { group, update(dt) }. Anything that changes the layout (shape, how many) rebuilds the copies;
// everything else just moves them each frame. KIT.PATCH.ids() lists every knob (for Mutate and Shuffle).
(() => {
  const game = LAB.game, T = game.THREE;
  const v = (id) => LAB.get(id);
  const SHAPES = ['TETRA', 'CUBE', 'OCTA', 'DODECA', 'ICOSA', 'RING', 'STAR'];
  const DRAWS = ['WIRE', 'SOLID', 'BOTH', 'DOTS'];
  const MODES = ['ONE', 'RING', 'GRID', 'SPIRAL', 'LINE', 'BALL'];
  const TARGETS = ['TWIST', 'RADIUS', 'SIZE', 'SPIN', 'WOBBLE'];
  const PALS = [
    ['HEDRON', [0xe4e2dc, 0x4d7cff, 0xff4fd8, 0xffd23f, 0x7dff6a, 0xff5a1f]],
    ['STUDIO', [0x4d7cff, 0x8fb0ff, 0xe4e2dc, 0x2a4fd0]],
    ['RISO', [0xff48b0, 0x3255a4, 0xffe8a3, 0xf6a4c8]],
    ['SUNSET', [0xffc860, 0xf07b3f, 0xb3364a, 0x5a1f4f]],
    ['ACID', [0x7dff6a, 0xe4ff3f, 0x3fffd2, 0xffffff]],
    ['MONO', [0xffffff, 0xb8b6b0, 0x8f8d88, 0x5a5955]],
    ['EMBER', [0xff5a1f, 0xffd23f, 0xff2d2d, 0xffe9c4]]
  ];
  const GOLD = Math.PI * (3 - Math.sqrt(5));

  // ---- the shapes (unit size), made once each
  const geos = {};
  function star() {
    const s = new T.Shape(), n = 5;
    for (let i = 0; i <= n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.45 : 1; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    const g = new T.ExtrudeGeometry(s, { depth: 0.25, bevelEnabled: false }); g.translate(0, 0, -0.125); return g;
  }
  function geo(i) {
    if (geos[i]) return geos[i];
    const g = [() => new T.TetrahedronGeometry(1), () => new T.BoxGeometry(1.3, 1.3, 1.3), () => new T.OctahedronGeometry(1), () => new T.DodecahedronGeometry(1),
      () => new T.IcosahedronGeometry(1), () => new T.TorusGeometry(0.8, 0.18, 8, 32), star][i]();
    return (geos[i] = { solid: g, edges: new T.EdgesGeometry(g, 20), dots: new T.BufferGeometry().setAttribute('position', g.getAttribute('position')) });
  }

  // ---- where copy i of n goes, before twist and grow (x, y, z)
  function place(mode, i, n, R, out) {
    if (mode === 0) return out.set(0, 0, 0);
    if (mode === 1) { const a = (i / n) * Math.PI * 2 + Math.PI / 2; return out.set(Math.cos(a) * R, Math.sin(a) * R, 0); }
    if (mode === 2) { const c = Math.ceil(Math.sqrt(n)), r = Math.ceil(n / c), gap = c > 1 ? (R * 2) / (c - 1) : 0; return out.set(((i % c) - (c - 1) / 2) * gap, ((r - 1) / 2 - Math.floor(i / c)) * gap, 0); }
    if (mode === 3) { const a = i * GOLD, r = R * Math.sqrt((i + 0.5) / n); return out.set(Math.cos(a) * r, Math.sin(a) * r, 0); }
    if (mode === 4) return out.set(n > 1 ? -R + (2 * R * i) / (n - 1) : 0, 0, 0);
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * GOLD;   // BALL: even spots on a sphere
    return out.set(Math.cos(a) * r * R, y * R, Math.sin(a) * r * R);
  }

  function make(scene) {
    const group = new T.Group(); group.position.y = 0.8; scene.add(group);
    let copies = [], built = '', t = 0;
    const P = new T.Vector3();
    function build() {
      for (const c of copies) group.remove(c.root);
      copies = [];
      const shape = v('psrc.shape'), draw = v('psrc.draw'), mode = v('prep.mode'), n = mode === 0 ? 1 : v('prep.copies'), mid = mode !== 0 && v('prep.middle');
      const G = geo(shape), pal = PALS[v('pcol.pal')][1], step = v('pcol.step');
      const total = n + (mid ? 1 : 0);
      for (let i = 0; i < total; i++) {
        const isMid = mid && i === n, col = pal[isMid ? 0 : Math.floor(((mid ? 1 : 0) + i * step)) % pal.length];
        const root = new T.Object3D();
        if (draw === 1 || draw === 2) { const m = KIT.mesh(G.solid, col, { flat: true, outline: draw === 1 ? undefined : false }); if (draw === 2) m.scale.setScalar(0.985); root.add(m); }
        if (draw === 0 || draw === 2) root.add(new T.LineSegments(G.edges, new T.LineBasicMaterial({ color: draw === 2 ? 0x060607 : col })));
        if (draw === 3) root.add(new T.Points(G.dots, new T.PointsMaterial({ color: col, size: 4, sizeAttenuation: false })));
        group.add(root); copies.push({ root, i: isMid ? -1 : i, n });
      }
      KIT.refreshHulls && KIT.refreshHulls();
    }
    const key = () => ['psrc.shape', 'psrc.draw', 'prep.mode', 'prep.copies', 'prep.middle', 'pcol.pal', 'pcol.step'].map(v).join(',');
    function update(dt) {
      const k = key(); if (k !== built) { built = k; build(); }
      t += dt;
      const lfo = Math.sin(t * Math.PI * 2 * v('pmov.speed')) * v('pmov.depth'), tgt = v('pmov.target');
      const twist = (v('prep.twist') + (tgt === 0 ? lfo * 45 : 0)) * Math.PI / 180;
      const R = v('prep.radius') * (1 + (tgt === 1 ? lfo * 0.5 : 0));
      const size = v('psrc.size') * (1 + (tgt === 2 ? lfo * 0.5 : 0));
      const spin = v('psrc.spin') + (tgt === 3 ? lfo : 0);
      const wob = Math.max(0, v('prep.wobble') + (tgt === 4 ? lfo : 0));
      const grow = v('prep.grow'), tilt = v('psrc.tilt') * Math.PI / 180, mode = v('prep.mode');
      group.rotation.z += v('pmov.orbit') * dt * Math.PI * 2 * 0.1;
      group.scale.setScalar(1 + v('pmov.breathe') * 0.15 * Math.sin(t * 1.3));
      for (const c of copies) {
        if (c.i < 0) { c.root.position.set(0, 0, 0); c.root.rotation.set(tilt, spin * t * Math.PI * 2, 0); c.root.scale.setScalar(size * 1.6); continue; }
        const f = c.n > 1 ? c.i / (c.n - 1) : 0;
        place(mode, c.i, c.n, R, P); c.root.position.copy(P);
        c.root.rotation.set(tilt + c.i * twist * 0.5, spin * t * Math.PI * 2 + c.i * twist, c.i * twist * 0.25);
        c.root.scale.setScalar(Math.max(0.02, size * (1 + grow * (f - 0.5) * 2) * (1 + wob * Math.sin(c.i * 1.7 + t * 2))));
      }
    }
    return { group, update };
  }

  const ids = () => LAB.toys.filter(t => /^p(src|rep|col|mov)\./.test(t.id)).map(t => t.id);
  KIT.patch = make;
  KIT.PATCH = { SHAPES, DRAWS, MODES, PALS, ids };
  const list = (A) => (x) => A[x];
  LAB.shelf('psrc', 'Patch: source', () => [
    { id: 'shape', label: 'Shape', help: 'What gets drawn', min: 0, max: SHAPES.length - 1, step: 1, value: 3, fmt: list(SHAPES) },
    { id: 'draw', label: 'Draw', help: 'WIRE edges, SOLID faces, BOTH, or DOTS at the corners', min: 0, max: 3, step: 1, value: 0, fmt: list(DRAWS) },
    { id: 'size', label: 'Size', help: 'How big each copy is', min: 0.05, max: 2, step: 0.05, value: 0.35 },
    { id: 'spin', label: 'Spin', help: 'Turns a second', min: -1, max: 1, step: 0.05, value: 0.1 },
    { id: 'tilt', label: 'Tilt', help: 'Leans each copy toward you', min: 0, max: 90, step: 5, value: 30, fmt: (x) => x + '°' }
  ]);
  LAB.shelf('prep', 'Patch: repeat', () => [
    { id: 'mode', label: 'Layout', help: 'ONE, a RING, a GRID, a sunflower SPIRAL, a LINE, or a BALL', min: 0, max: MODES.length - 1, step: 1, value: 1, fmt: list(MODES) },
    { id: 'copies', label: 'Copies', help: 'How many', min: 1, max: 64, step: 1, value: 8 },
    { id: 'radius', label: 'Radius', help: 'How far out they go', min: 0, max: 4, step: 0.1, value: 2.2 },
    { id: 'twist', label: 'Twist', help: 'Each copy turned this much more than the one before', min: 0, max: 90, step: 1, value: 18, fmt: (x) => x + '°' },
    { id: 'grow', label: 'Grow', help: 'Copies get bigger along the way (below 0: smaller)', min: -1, max: 1, step: 0.05, value: 0 },
    { id: 'wobble', label: 'Wobble', help: 'Sizes swell and shrink, each copy in its own time', min: 0, max: 1, step: 0.05, value: 0.2 },
    { id: 'middle', label: 'Middle', help: 'A bigger one in the centre', kind: 'onoff', value: 1 }
  ]);
  LAB.shelf('pcol', 'Patch: colours', () => [
    { id: 'pal', label: 'Palette', help: 'The colours the copies take', min: 0, max: PALS.length - 1, step: 1, value: 0, fmt: (x) => PALS[x][0] },
    { id: 'step', label: 'Step', help: 'How far along the palette each copy moves (0: all one colour)', min: 0, max: 3, step: 1, value: 1 }
  ]);
  LAB.shelf('pmov', 'Patch: movers', () => [
    { id: 'target', label: 'Wave moves', help: 'The knob the slow wave turns', min: 0, max: TARGETS.length - 1, step: 1, value: 0, fmt: list(TARGETS) },
    { id: 'depth', label: 'Wave depth', help: 'How much (0: off)', min: 0, max: 1, step: 0.05, value: 0 },
    { id: 'speed', label: 'Wave speed', help: 'Waves a second', min: 0.05, max: 2, step: 0.05, value: 0.2, fmt: (x) => x.toFixed(2) + ' Hz' },
    { id: 'orbit', label: 'Orbit', help: 'The whole thing turns round its middle', min: -1, max: 1, step: 0.05, value: 0 },
    { id: 'breathe', label: 'Breathe', help: 'The whole thing swells and shrinks', min: 0, max: 1, step: 0.05, value: 0 }
  ]);
})();
