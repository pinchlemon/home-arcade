// Study: Attractor. A point follows three simple rules for how it moves, over and over; it never repeats, yet always
// stays on the same strange shape (a strange attractor). Each Kind is a different set of rules (Lorenz, Aizawa,
// Thomas, Halvorsen, Dadras); Bend A and Bend B change its numbers a little, which can change the shape a lot.
// Sparks race round it live. A bends it at random, B goes to the next kind, X puts the numbers back. The stick turns it.
(() => {
  const KINDS = [
    // name, the rule (d = out, p = position, A, B), time step, start
    ['LORENZ', (p, A, B, d) => { const s = 10 * B, r = 28 * A, b = 8 / 3; d[0] = s * (p[1] - p[0]); d[1] = p[0] * (r - p[2]) - p[1]; d[2] = p[0] * p[1] - b * p[2]; }, 0.005],
    ['AIZAWA', (p, A, B, d) => { const a = 0.95 * A, b = 0.7, c = 0.6, dd = 3.5 * B, e = 0.25, f = 0.1, [x, y, z] = p;
      d[0] = (z - b) * x - dd * y; d[1] = dd * x + (z - b) * y; d[2] = c + a * z - (z * z * z) / 3 - (x * x + y * y) * (1 + e * z) + f * z * x * x * x; }, 0.01],
    ['THOMAS', (p, A, B, d) => { const b = 0.19 * A; d[0] = Math.sin(p[1] * B) - b * p[0]; d[1] = Math.sin(p[2] * B) - b * p[1]; d[2] = Math.sin(p[0] * B) - b * p[2]; }, 0.05],
    ['HALVORSEN', (p, A, B, d) => { const a = 1.89 * A, k = 4 * B, [x, y, z] = p; d[0] = -a * x - k * y - k * z - y * y; d[1] = -a * y - k * z - k * x - z * z; d[2] = -a * z - k * x - k * y - x * x; }, 0.01],
    ['DADRAS', (p, A, B, d) => { const a = 3 * A, b = 2.7, c = 1.7, dd = 2, e = 9 * B, [x, y, z] = p; d[0] = y - a * x + b * y * z; d[1] = c * y - x * z + z; d[2] = dd * x * y - e * z; }, 0.004]
  ];
  const BY = ['SPEED', 'DEPTH', 'PATH'];
  LAB.shelf('attr', 'Attractor', () => [
    { id: 'kind', label: 'Kind', help: 'Which set of rules', min: 0, max: KINDS.length - 1, step: 1, value: 0, fmt: (x) => KINDS[x][0] },
    { id: 'a', label: 'Bend A', help: 'One of its numbers, times this', min: 0.7, max: 1.3, step: 0.01, value: 1 },
    { id: 'b', label: 'Bend B', help: 'Another of its numbers, times this', min: 0.7, max: 1.3, step: 0.01, value: 1 },
    { id: 'points', label: 'Points', help: 'How many steps of the path are drawn', min: 5000, max: 120000, step: 5000, value: 40000 },
    { id: 'size', label: 'Dot size', help: 'In pixels', min: 1, max: 4, step: 0.5, value: 1.5 },
    { id: 'pal', label: 'Palette', help: 'The colours', min: 0, max: 6, step: 1, value: 1, fmt: (x) => KIT.PALETTE_NAMES[x] },
    { id: 'by', label: 'Colour by', help: 'SPEED, DEPTH (front to back) or PATH (along the way)', min: 0, max: 2, step: 1, value: 0, fmt: (x) => BY[x] },
    { id: 'sparks', label: 'Sparks', help: 'Bright points racing round it', min: 0, max: 16, step: 1, value: 6 },
    { id: 'spin', label: 'Spin', help: 'Turns a second', min: -0.5, max: 0.5, step: 0.05, value: 0.05 }
  ]);
  const step = (K, p, A, B, h, d) => { K[1](p, A, B, d); p[0] += d[0] * h; p[1] += d[1] * h; p[2] += d[2] * h; };

  SKETCH.study({
    id: 'attractor',
    name: 'Attractor',
    shelves: ['attr'],
    actName: 'Bend',
    hopName: 'Next',
    idea: 'One point following three simple rules, forever, tracing a strange shape. Bend the rules a little, the shape changes a lot.',
    hint: '<b>Bend</b> A or Space · <b>Next kind</b> B or K · <b>Unbend</b> X · <b>Turn it</b> stick, left half or WASD<br><b>Knobs</b> Start or Tab · <b>Look</b> L1/R1 · <b>Snap</b> Select or P',
    looks: [
      { name: 'Butterfly', how: 'The Lorenz attractor, 40,000 small dots in Studio blues by speed, six sparks.', recipe: { 'stage.sky': 3, 'view.pitch': 5, 'view.dist': 9 } },
      { name: 'Aizawa shell', how: 'A shell round an axis, in sunset colours front to back, with soft glow.',
        recipe: { 'stage.sky': 3, 'view.pitch': 20, 'view.dist': 9, 'attr.kind': 1, 'attr.pal': 3, 'attr.by': 1, 'attr.points': 80000, 'attr.size': 1, 'tone.glow': 0.8 } },
      { name: 'Thomas knot', how: 'Thomas\' looping cube, big Hedron-coloured dots along the path, grain.',
        recipe: { 'stage.sky': 3, 'view.pitch': 25, 'view.dist': 9, 'attr.kind': 2, 'attr.pal': 0, 'attr.by': 2, 'attr.size': 2, 'attr.points': 30000, 'screen.grain': 0.25 } },
      { name: 'Ink storm', how: 'Halvorsen in mono, cut to two inks on paper with edges.',
        recipe: { 'stage.sky': 2, 'view.pitch': 10, 'view.dist': 9, 'attr.kind': 3, 'attr.pal': 5, 'attr.size': 1, 'attr.points': 60000, 'ink.n': 2, 'ink.paper': 0.5 } }
    ],
    build(kit) {
      const T = kit.THREE, v = (id) => LAB.get(id);
      const group = new T.Group(); group.position.y = 0.8; kit.scene.add(group);
      const centre = new T.Object3D(); kit.scene.add(centre); kit.follow(centre);
      let cloud = null, built = '', fit = { c: [0, 0, 0], k: 1 }, shown = 0;
      const sparkGeo = new T.BufferGeometry(), sparkPos = new Float32Array(16 * 3);
      sparkGeo.setAttribute('position', new T.BufferAttribute(sparkPos, 3));
      const sparks = new T.Points(sparkGeo, new T.PointsMaterial({ color: 0xffffff, size: 6, sizeAttenuation: false })); group.add(sparks);
      let live = [];
      const d = [0, 0, 0];
      function build() {
        if (cloud) { group.remove(cloud); cloud.geometry.dispose(); }
        const K = KINDS[v('attr.kind')], A = v('attr.a'), B = v('attr.b'), n = v('attr.points'), h = K[2];
        const pos = new Float32Array(n * 3), spd = new Float32Array(n), p = [0.1, 0.23, -0.17];
        for (let i = 0; i < 2000; i++) step(K, p, A, B, h, d);   // settle onto the shape first
        let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], top = 1e-6;
        for (let i = 0; i < n; i++) {
          step(K, p, A, B, h, d);
          if (!isFinite(p[0] + p[1] + p[2]) || Math.abs(p[0]) + Math.abs(p[1]) + Math.abs(p[2]) > 1e4) { p[0] = 0.1 + Math.random() * 0.01; p[1] = 0.23; p[2] = -0.17; }
          for (let k = 0; k < 3; k++) { pos[i * 3 + k] = p[k]; lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
          spd[i] = Math.hypot(d[0], d[1], d[2]); top = Math.max(top, spd[i]);
        }
        const c = [0, 1, 2].map(k => (lo[k] + hi[k]) / 2), kk = 5 / Math.max(1e-6, hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
        fit = { c, k: kk };
        const pal = KIT.PATCH.PALS[v('attr.pal')][1].map(x => new T.Color(x)), by = v('attr.by'), col = new Float32Array(n * 3), tmp = new T.Color();
        for (let i = 0; i < n; i++) {
          for (let k = 0; k < 3; k++) pos[i * 3 + k] = (pos[i * 3 + k] - c[k]) * kk;
          const f = by === 0 ? Math.sqrt(spd[i] / top) : by === 1 ? pos[i * 3 + 2] / 5 + 0.5 : i / n;
          const x = Math.max(0, Math.min(0.999, f)) * (pal.length - 1), j = Math.floor(x);
          tmp.copy(pal[j]).lerp(pal[Math.min(pal.length - 1, j + 1)], x - j); col.set([tmp.r, tmp.g, tmp.b], i * 3);
        }
        const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3));
        cloud = new T.Points(geo, new T.PointsMaterial({ size: v('attr.size'), sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false }));
        group.add(cloud); shown = 0; geo.setDrawRange(0, 0);
        // sparks start at random places on the path
        live = Array.from({ length: 16 }, () => { const i = Math.floor(Math.random() * n); return [pos[i * 3] / kk + c[0], pos[i * 3 + 1] / kk + c[1], pos[i * 3 + 2] / kk + c[2]]; });
      }
      const turn = { x: 0, y: 0, vx: 0, vy: 0 };
      const set = (id, x) => SKETCH.tweak(id, x);
      return {
        camScale() { return Math.max(1, 0.85 / kit.camera.aspect); },
        frame(dt, input) {
          const key = ['attr.kind', 'attr.a', 'attr.b', 'attr.points', 'attr.pal', 'attr.by'].map(v).join(',');
          if (key !== built) { built = key; build(); }
          if (kit.pressed('x')) { set('attr.a', 1); set('attr.b', 1); }
          cloud.material.size = v('attr.size');
          // the path draws itself in over two seconds
          const n = v('attr.points'); if (shown < n) { shown = Math.min(n, shown + n * dt * 0.5); cloud.geometry.setDrawRange(0, Math.floor(shown)); }
          const K = KINDS[v('attr.kind')], A = v('attr.a'), B = v('attr.b'), m = v('attr.sparks');
          for (let s = 0; s < 16; s++) {
            const p = live[s];
            if (s < m) for (let k = 0; k < 4; k++) step(K, p, A, B, K[2] * Math.min(2, dt * 60) * 0.6, d);
            if (!isFinite(p[0] + p[1] + p[2])) { p[0] = fit.c[0] + 0.1; p[1] = fit.c[1]; p[2] = fit.c[2]; }
            for (let k = 0; k < 3; k++) sparkPos[s * 3 + k] = s < m ? (p[k] - fit.c[k]) * fit.k : 1e5;
          }
          sparkGeo.attributes.position.needsUpdate = true;
          turn.vy += input.x * dt * 6; turn.vx += input.z * dt * 6; turn.vx *= Math.exp(-4 * dt); turn.vy *= Math.exp(-4 * dt);
          turn.x += turn.vx * dt; turn.y += turn.vy * dt + v('attr.spin') * dt * Math.PI * 2;
          group.rotation.set(turn.x, turn.y, 0);
        },
        act() { set('attr.a', 0.85 + Math.random() * 0.3); set('attr.b', 0.85 + Math.random() * 0.3); kit.say('Bend ' + v('attr.a').toFixed(2) + ' · ' + v('attr.b').toFixed(2)); },
        hop() { set('attr.kind', (v('attr.kind') + 1) % KINDS.length); kit.say(KINDS[v('attr.kind')][0]); },
        key(k) { if (k === 'KeyX') { set('attr.a', 1); set('attr.b', 1); return true; } return false; }
      };
    }
  });
})();
