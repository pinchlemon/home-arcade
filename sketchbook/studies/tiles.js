// Study: Tiles. One simple tile laid in a grid, each turned a random quarter turn (Truchet tiles): two arcs make
// endless winding paths, one diagonal makes a maze (10 PRINT), half-squares make zigzags and diamonds. Tiles keep
// flipping over (Flips) so the pattern slowly rewires itself. Tiles are a whole number of pixels and overlap their
// neighbours by half a pixel, so shapes meet edge to edge with no hairline seams. A shuffles them all, B goes to the next tile.
(() => {
  const KINDS = ['ARCS', 'DIAGONAL', 'HALVES', 'QUARTERS', 'WALLS', 'DOTS'], BY = ['ONE', 'RANDOM', 'DIAGONAL', 'RINGS'];
  LAB.shelf('tiles', 'Tiles', () => [
    { id: 'kind', label: 'Tile', help: 'ARCS, DIAGONAL lines, HALVES, QUARTERS, WALLS or DOTS', min: 0, max: KINDS.length - 1, step: 1, value: 0, fmt: (x) => KINDS[x] },
    { id: 'cells', label: 'Cells', help: 'Across the shorter side', min: 3, max: 40, step: 1, value: 10 },
    { id: 'line', label: 'Line', help: 'How thick, against a tile', min: 0.02, max: 0.5, step: 0.01, value: 0.12 },
    { id: 'flips', label: 'Flips', help: 'Tiles turned a second, as a share of all', min: 0, max: 0.5, step: 0.01, value: 0.03 },
    { id: 'turn', label: 'Turn time', help: 'How long one flip takes', min: 0.05, max: 2, step: 0.05, value: 0.4, fmt: (x) => x.toFixed(2) + ' s' },
    { id: 'pal', label: 'Palette', help: 'The colours', min: 0, max: 6, step: 1, value: 2, fmt: (x) => KIT.PALETTE_NAMES[x] },
    { id: 'by', label: 'Colour by', help: 'ONE colour, RANDOM per tile, DIAGONAL bands or RINGS from the middle', min: 0, max: 3, step: 1, value: 0, fmt: (x) => BY[x] },
    { id: 'back', label: 'Background', help: 'DARK, PAPER or INK', min: 0, max: 2, step: 1, value: 1, fmt: (x) => KIT.BACKS[x][0] }
  ]);
  SKETCH.study({
    id: 'tiles',
    name: 'Tiles',
    shelves: ['tiles'],
    actName: 'Shuffle',
    hopName: 'Next',
    idea: 'One simple tile, turned at random, over and over: paths, mazes and weaves appear. They keep flipping.',
    hint: '<b>Shuffle</b> A or Space · <b>Next tile</b> B or K<br><b>Knobs</b> Start or Tab · <b>Look</b> L1/R1 · <b>Snap</b> Select or P',
    looks: [
      { name: 'Riso arcs', how: 'Two quarter arcs per tile: endless winding paths. Pink riso ink on paper, slowly rewiring.', recipe: {} },
      { name: '10 PRINT', how: 'One diagonal per tile, the famous one-line maze. Studio blue on ink, small tiles, pixels.',
        recipe: { 'tiles.kind': 1, 'tiles.cells': 24, 'tiles.line': 0.18, 'tiles.pal': 1, 'tiles.back': 2, 'stage.res': 3 } },
      { name: 'Quilt', how: 'Half-squares coloured per tile from Hedron colours: a patchwork that keeps changing.',
        recipe: { 'tiles.kind': 2, 'tiles.cells': 8, 'tiles.pal': 0, 'tiles.by': 1, 'tiles.back': 0, 'tiles.flips': 0.06 } },
      { name: 'Rings', how: 'Quarter circles coloured in rings from the middle, in sunset; folded in a kaleidoscope.',
        recipe: { 'tiles.kind': 3, 'tiles.cells': 12, 'tiles.pal': 3, 'tiles.by': 3, 'tiles.back': 0, 'look.kaleido': 4 } }
    ],
    build(kit) {
      const v = (id) => LAB.get(id);
      const C = KIT.screenCanvas(kit.scene, { long: 900 });
      let cols = 0, rows = 0, rot, from, tAt, rnd, key = '';
      const lay = () => {
        const c = v('tiles.cells'), size = Math.max(4, Math.round(Math.min(C.w, C.h) / c));
        cols = Math.ceil(C.w / size) + 2; rows = Math.ceil(C.h / size) + 2;
        rot = new Uint8Array(cols * rows).map(() => Math.floor(Math.random() * 4)); from = Float32Array.from(rot); tAt = new Float32Array(cols * rows).fill(99); rnd = new Float32Array(cols * rows).map(Math.random);
      };
      C.onSize = lay; lay();
      const shuffle = () => { for (let i = 0; i < rot.length; i++) { from[i] = cur(i); rot[i] = Math.floor(Math.random() * 4); tAt[i] = Math.random() * 0.3; } };
      const cur = (i) => { const k = Math.min(1, tAt[i] / v('tiles.turn')), e = k * k * (3 - 2 * k); let a = from[i], b = rot[i]; if (b < a) b += 4; return a + (b - a) * e; };
      function tile(g, kind, s, w) {   // one tile, centred on 0,0, s across
        const h = s / 2;
        g.lineWidth = w; g.beginPath();
        if (kind === 0) { g.arc(-h, -h, h, 0, Math.PI / 2); g.moveTo(0, h); g.arc(h, h, h, Math.PI, Math.PI * 1.5); g.stroke(); }
        else if (kind === 1) { g.moveTo(-h, -h); g.lineTo(h, h); g.stroke(); }
        else if (kind === 2) { g.moveTo(-h, -h); g.lineTo(h, -h); g.lineTo(-h, h); g.closePath(); g.fill(); }
        else if (kind === 3) { g.moveTo(-h, -h); g.arc(-h, -h, s, 0, Math.PI / 2); g.closePath(); g.fill(); }
        else if (kind === 4) { g.moveTo(-h, -h); g.lineTo(h, -h); g.lineTo(h, 0); g.stroke(); }
        else { g.arc(-h * 0.45, -h * 0.45, s * 0.22, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(h * 0.5, h * 0.5, s * 0.1, 0, Math.PI * 2); g.fill(); }
      }
      return {
        frame(dt) {
          C.fit();
          const k2 = v('tiles.cells') + ',' + C.w + ',' + C.h; if (k2 !== key) { key = k2; lay(); }
          const g = C.g, size = Math.max(4, Math.round(Math.min(C.w, C.h) / v('tiles.cells'))), kind = v('tiles.kind'), pal = KIT.palette(v('tiles.pal')), by = v('tiles.by');
          // some tiles start a flip
          const want = v('tiles.flips') * rot.length * dt;
          for (let f = 0; f < Math.floor(want) + (Math.random() < want % 1 ? 1 : 0); f++) { const i = Math.floor(Math.random() * rot.length); if (tAt[i] >= v('tiles.turn')) { from[i] = rot[i]; rot[i] = (rot[i] + (Math.random() < 0.5 ? 1 : 3)) % 4; tAt[i] = 0; } }
          g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = KIT.BACKS[v('tiles.back')][1]; g.fillRect(0, 0, C.w, C.h);
          g.lineCap = 'butt';
          const ox = Math.round((C.w - (cols - 1) * size) / 2), oy = Math.round((C.h - (rows - 1) * size) / 2), mx = cols / 2, my = rows / 2;
          for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
            const i = y * cols + x; tAt[i] += dt;
            const c = by === 0 ? 0 : by === 1 ? Math.floor(rnd[i] * pal.length) : by === 2 ? (x + y) % pal.length : Math.floor(Math.hypot(x - mx, y - my) / 1.5) % pal.length;
            g.fillStyle = g.strokeStyle = pal[c];
            g.setTransform(1, 0, 0, 1, ox + x * size, oy + y * size); g.rotate(cur(i) * Math.PI / 2);
            g.save(); g.beginPath(); g.rect(-size / 2 - 0.5, -size / 2 - 0.5, size + 1, size + 1); g.clip(); tile(g, kind, size, v('tiles.line') * size); g.restore();
          }
          g.setTransform(1, 0, 0, 1, 0, 0);
          C.draw();
        },
        act() { shuffle(); },
        hop() { SKETCH.tweak('tiles.kind', (v('tiles.kind') + 1) % KINDS.length); kit.say(KINDS[v('tiles.kind')]); }
      };
    }
  });
})();
