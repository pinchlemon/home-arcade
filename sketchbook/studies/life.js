// Study: Life. A grid of cells, each alive or dead; every step each cell looks at its eight neighbours and a rule says
// whether it is born, lives on or dies (cellular automata, like Conway's Game of Life). Rule picks the rule; 1D is
// different: one row at a time, each cell from the three above it, by a rule numbered 0 to 255 (30 and 110 are
// famous), scrolling up. Drawn as crisp pixels (kit/canvas.js). A seeds it again, B drops a splash of live cells.
(() => {
  // name, born on these counts, survives on these counts
  const RULES = [['LIFE', [3], [2, 3]], ['HIGHLIFE', [3, 6], [2, 3]], ['SEEDS', [2], []], ['DAY & NIGHT', [3, 6, 7, 8], [3, 4, 6, 7, 8]],
    ['MAZE', [3], [1, 2, 3, 4, 5]], ['CORAL', [3], [4, 5, 6, 7, 8]], ['AMOEBA', [3, 5, 7], [1, 3, 5, 8]], ['1D', [], []]];
  LAB.shelf('life', 'Life', () => [
    { id: 'rule', label: 'Rule', help: 'How cells are born and die', min: 0, max: RULES.length - 1, step: 1, value: 0, fmt: (x) => RULES[x][0] },
    { id: 'wolfram', label: '1D rule', help: 'For the 1D rule: which of the 256 (try 30, 90, 110, 150)', min: 0, max: 255, step: 1, value: 30 },
    { id: 'cells', label: 'Cells', help: 'Across the longer side', min: 32, max: 320, step: 16, value: 160 },
    { id: 'speed', label: 'Speed', help: 'Steps a second', min: 1, max: 60, step: 1, value: 15 },
    { id: 'fill', label: 'Fill', help: 'How many start alive', min: 0.02, max: 0.9, step: 0.02, value: 0.3 },
    { id: 'trail', label: 'Trail', help: 'Dead cells fade slowly instead of vanishing', min: 0, max: 0.98, step: 0.02, value: 0.8 },
    { id: 'pal', label: 'Palette', help: 'The colours: live cells change colour as they get older', min: 0, max: 6, step: 1, value: 0, fmt: (x) => KIT.PALETTE_NAMES[x] },
    { id: 'back', label: 'Background', help: 'DARK, PAPER or INK', min: 0, max: 2, step: 1, value: 0, fmt: (x) => KIT.BACKS[x][0] }
  ]);
  const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  SKETCH.study({
    id: 'life',
    name: 'Life',
    shelves: ['life'],
    actName: 'Seed',
    hopName: 'Splash',
    idea: 'A grid of cells that live or die by a rule about their neighbours. Change the rule and it grows mazes, coral, fractals or noise.',
    hint: '<b>Seed again</b> A or Space · <b>Splash</b> B or K<br><b>Knobs</b> Start or Tab · <b>Look</b> L1/R1 · <b>Snap</b> Select or P',
    looks: [
      { name: 'Game of Life', how: 'Conway\'s rule: born on 3 neighbours, lives on 2 or 3. Hedron colours by age, dead cells fading.', recipe: {} },
      { name: 'Rule 30', how: 'One row at a time from rule 30: chaos from one cell. Mono on paper, chunky, no trail.',
        recipe: { 'life.rule': 7, 'life.wolfram': 30, 'life.cells': 128, 'life.pal': 5, 'life.back': 1, 'life.trail': 0, 'life.speed': 30 } },
      { name: 'Coral reef', how: 'A rule where cells hang on crowded: it grows solid coral. Sunset colours, long trails, a CRT curve.',
        recipe: { 'life.rule': 5, 'life.pal': 3, 'life.fill': 0.4, 'life.trail': 0.95, 'life.speed': 10, 'screen.crt': 1, 'colour.scan': 0.4 } },
      { name: 'Maze', how: 'Lives on 1 to 5: it grows corridors. Big cells in Studio blue on ink.',
        recipe: { 'life.rule': 4, 'life.pal': 1, 'life.back': 2, 'life.cells': 96, 'life.fill': 0.08, 'life.trail': 0.5 } }
    ],
    build(kit) {
      const v = (id) => LAB.get(id);
      const C = KIT.screenCanvas(kit.scene, { long: v('life.cells'), smooth: false });
      let W = 0, H = 0, cur, nxt, age, glow, img, acc = 0, rule = -1;
      const seed = () => {
        const f = v('life.fill');
        cur.fill(0); age.fill(0); glow.fill(0);
        if (v('life.rule') === 7) { const row = (H - 1) * W; if (f < 0.05) cur[row + (W >> 1)] = 1; else for (let x = 0; x < W; x++) cur[row + x] = Math.random() < f ? 1 : 0; }
        else for (let i = 0; i < W * H; i++) cur[i] = Math.random() < f ? 1 : 0;
      };
      C.onSize = (w, h) => { W = w; H = h; cur = new Uint8Array(W * H); nxt = new Uint8Array(W * H); age = new Uint16Array(W * H); glow = new Float32Array(W * H); img = C.g.createImageData(W, H); seed(); };
      C.onSize(C.w, C.h);
      function step() {
        const R = RULES[v('life.rule')];
        if (R[0] === '1D') {   // scroll everything up a row, then the new bottom row from the old one
          const n = v('life.wolfram');
          cur.copyWithin(0, W); age.copyWithin(0, W); glow.copyWithin(0, W);
          const prev = (H - 2) * W, row = (H - 1) * W;
          for (let x = 0; x < W; x++) { const l = cur[prev + (x - 1 + W) % W], c = cur[prev + x], r = cur[prev + (x + 1) % W]; cur[row + x] = (n >> ((l << 2) | (c << 1) | r)) & 1; age[row + x] = cur[row + x] ? Math.min(65535, age[prev + x] + 1) : 0; }
          return;
        }
        const born = R[1], live = R[2];
        for (let y = 0; y < H; y++) {
          const ym = ((y - 1 + H) % H) * W, y0 = y * W, yp = ((y + 1) % H) * W;
          for (let x = 0; x < W; x++) {
            const xm = (x - 1 + W) % W, xp = (x + 1) % W;
            const n = cur[ym + xm] + cur[ym + x] + cur[ym + xp] + cur[y0 + xm] + cur[y0 + xp] + cur[yp + xm] + cur[yp + x] + cur[yp + xp], i = y0 + x;
            nxt[i] = cur[i] ? (live.includes(n) ? 1 : 0) : (born.includes(n) ? 1 : 0);
            age[i] = nxt[i] ? Math.min(65535, age[i] + 1) : 0;
          }
        }
        [cur, nxt] = [nxt, cur];
      }
      function paint() {
        const pal = KIT.palette(v('life.pal')).map(rgb), bg = rgb(KIT.BACKS[v('life.back')][1]), d = img.data, tr = v('life.trail');
        for (let i = 0; i < W * H; i++) {
          let r = bg[0], g = bg[1], b = bg[2];
          if (cur[i]) { const c = pal[Math.min(pal.length - 1, Math.floor(Math.log2(age[i] + 1)))]; r = c[0]; g = c[1]; b = c[2]; glow[i] = 1; age[i] = age[i] || 1; }
          else if (glow[i] > 0.02) { glow[i] *= tr; const c = pal[pal.length - 1], k = glow[i] * 0.5; r += (c[0] - r) * k; g += (c[1] - g) * k; b += (c[2] - b) * k; }
          else glow[i] = 0;
          d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b; d[i * 4 + 3] = 255;
        }
        C.g.putImageData(img, 0, 0); C.draw();
      }
      return {
        frame(dt) {
          if (v('life.cells') !== C.long) C.size(v('life.cells'));
          C.fit();
          if (v('life.rule') !== rule) { const was1D = rule === 7; rule = v('life.rule'); if (was1D || rule === 7) seed(); }
          acc += dt * v('life.speed'); let n = 0;
          while (acc >= 1 && n < 4) { step(); acc -= 1; n++; }
          if (acc > 4) acc = 0;
          paint();
        },
        act() { seed(); },
        hop() {   // a splash of live cells somewhere
          const cx = Math.floor(Math.random() * W), cy = Math.floor(Math.random() * H), r = Math.max(3, Math.floor(Math.min(W, H) / 12));
          for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r && Math.random() < 0.5) cur[((cy + y + H) % H) * W + (cx + x + W) % W] = 1;
        }
      };
    }
  });
})();
