// Study: Flow field. Thousands of dots follow an invisible current and leave trails (kit/canvas.js draws them flat
// over the whole screen). The current comes from smooth noise (NOISE), a whirlpool (SWIRL), waves (WAVES) or three
// drifting magnets (MAGNETS); Drift lets the current itself change over time. The stick pushes everything your way.
// A starts a new current, B wipes the picture.
(() => {
  const FIELDS = ['NOISE', 'SWIRL', 'WAVES', 'MAGNETS'], BY = ['SPEED', 'PLACE', 'WAY', 'ONE'];
  LAB.shelf('flow', 'Flow field', () => [
    { id: 'field', label: 'Current', help: 'NOISE, a SWIRL, WAVES or MAGNETS', min: 0, max: 3, step: 1, value: 0, fmt: (x) => FIELDS[x] },
    { id: 'scale', label: 'Zoom', help: 'Small: big lazy curves. Big: tight little whorls', min: 0.2, max: 8, step: 0.1, value: 1.6 },
    { id: 'count', label: 'Dots', help: 'How many', min: 100, max: 6000, step: 100, value: 2500 },
    { id: 'speed', label: 'Speed', help: 'How fast they go', min: 0.2, max: 4, step: 0.1, value: 1.2 },
    { id: 'drift', label: 'Drift', help: 'How fast the current itself changes', min: 0, max: 1, step: 0.05, value: 0.1 },
    { id: 'fade', label: 'Fade', help: 'How fast trails fade (0: they never do)', min: 0, max: 0.3, step: 0.01, value: 0.04 },
    { id: 'width', label: 'Line', help: 'How thick the trails are', min: 0.5, max: 4, step: 0.25, value: 1 },
    { id: 'pal', label: 'Palette', help: 'The colours', min: 0, max: 6, step: 1, value: 0, fmt: (x) => KIT.PALETTE_NAMES[x] },
    { id: 'by', label: 'Colour by', help: 'SPEED, PLACE (where it started), WAY (which way it goes) or ONE colour', min: 0, max: 3, step: 1, value: 2, fmt: (x) => BY[x] },
    { id: 'back', label: 'Background', help: 'DARK, PAPER or INK', min: 0, max: 2, step: 1, value: 0, fmt: (x) => KIT.BACKS[x][0] }
  ]);

  // smooth 3D noise (Perlin), so the current changes gently over space and time
  const perm = new Uint8Array(512);
  const reseed = (s) => { const p = [...Array(256).keys()]; let r = s; for (let i = 255; i > 0; i--) { r = (r * 16807) % 2147483647; const j = r % (i + 1); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) perm[i] = p[i & 255]; };
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10), lerp = (a, b, t) => a + (b - a) * t;
  const grad = (h, x, y, z) => { const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); };
  function noise(x, y, z) {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255; x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
    const u = fade(x), v = fade(y), w = fade(z), A = perm[X] + Y, AA = perm[A] + Z, AB = perm[A + 1] + Z, B = perm[X + 1] + Y, BA = perm[B] + Z, BB = perm[B + 1] + Z;
    return lerp(lerp(lerp(grad(perm[AA] & 15, x, y, z), grad(perm[BA] & 15, x - 1, y, z), u), lerp(grad(perm[AB] & 15, x, y - 1, z), grad(perm[BB] & 15, x - 1, y - 1, z), u), v),
      lerp(lerp(grad(perm[AA + 1] & 15, x, y, z - 1), grad(perm[BA + 1] & 15, x - 1, y, z - 1), u), lerp(grad(perm[AB + 1] & 15, x, y - 1, z - 1), grad(perm[BB + 1] & 15, x - 1, y - 1, z - 1), u), v), w);
  }
  reseed(7);

  SKETCH.study({
    id: 'flow',
    name: 'Flow field',
    shelves: ['flow'],
    actName: 'New',
    hopName: 'Wipe',
    idea: 'Thousands of dots following an invisible current, leaving trails. Change the current, the dots, the colours.',
    hint: '<b>New current</b> A or Space · <b>Wipe</b> B or K · <b>Push</b> stick, left half or WASD<br><b>Knobs</b> Start or Tab · <b>Look</b> L1/R1 · <b>Snap</b> Select or P',
    looks: [
      { name: 'Silk', how: 'Smooth noise, slowly drifting, trails that fade a little; coloured by which way each dot goes, in Hedron colours.', recipe: {} },
      { name: 'Marble', how: 'Tight noise, never fading, thin lines in mono on paper: it builds up like marbled paper.',
        recipe: { 'flow.scale': 4, 'flow.fade': 0, 'flow.width': 0.5, 'flow.pal': 5, 'flow.back': 1, 'flow.by': 1, 'flow.count': 1500, 'flow.drift': 0 } },
      { name: 'Whirlpool', how: 'Everything round a swirl, sunset colours by speed, with bloom and a dark vignette.',
        recipe: { 'flow.field': 1, 'flow.speed': 2, 'flow.pal': 3, 'flow.by': 0, 'flow.fade': 0.08, 'glow.bloom': 1.2, 'screen.vignette': 0.5 } },
      { name: 'Magnet lines', how: 'Three drifting magnets; thick acid lines on ink, folded in a kaleidoscope.',
        recipe: { 'flow.field': 3, 'flow.pal': 4, 'flow.back': 2, 'flow.width': 1.5, 'flow.count': 1200, 'flow.fade': 0.05, 'look.kaleido': 6 } }
    ],
    build(kit) {
      const v = (id) => LAB.get(id);
      const C = KIT.screenCanvas(kit.scene, { long: 720 });
      let N = 0, X, Y, A, S0, t = 0, seed = 7;
      const clear = () => { C.g.globalAlpha = 1; C.g.fillStyle = KIT.BACKS[v('flow.back')][1]; C.g.fillRect(0, 0, C.w, C.h); };
      const spawn = (i) => { X[i] = Math.random() * C.w; Y[i] = Math.random() * C.h; A[i] = 40 + Math.random() * 160; S0[i] = X[i] / C.w; };
      const make = () => { N = v('flow.count'); X = new Float32Array(N); Y = new Float32Array(N); A = new Float32Array(N); S0 = new Float32Array(N); for (let i = 0; i < N; i++) spawn(i); };
      C.onSize = () => { clear(); make(); };
      make(); clear();
      let back = v('flow.back');
      // the current's direction at a point (in screen heights from the middle)
      function angle(field, x, y, s, z) {
        const n = noise(x * s, y * s, z);
        if (field === 0) return n * Math.PI * 4;
        if (field === 1) return Math.atan2(y, x) + Math.PI / 2 + 0.35 + n * 1.2;
        if (field === 2) return Math.sin(y * s * 2 + z * 3) * 1.2 + n * 0.6;
        let fx = 0, fy = 0;   // MAGNETS: three poles wandering on circles, two pushing and one pulling
        for (let k = 0; k < 3; k++) {
          const a = z * (0.7 + k * 0.4) + k * 2.1, px = Math.cos(a) * 0.45, py = Math.sin(a * 1.3) * 0.45, dx = x - px, dy = y - py, d2 = dx * dx + dy * dy + 0.01, q = k === 2 ? -1 : 1;
          fx += (q * dx) / d2; fy += (q * dy) / d2;
        }
        return Math.atan2(fy, fx) + Math.PI / 2 + n * 0.3;
      }
      return {
        camScale() { return 1; },
        frame(dt, input) {
          C.fit();
          if (v('flow.count') !== N) make();
          if (v('flow.back') !== back) { back = v('flow.back'); clear(); }
          t += dt * v('flow.drift');
          const g = C.g, H = C.h, W = C.w, field = v('flow.field'), s = v('flow.scale'), sp = v('flow.speed') * H * 0.004 * Math.min(3, dt * 60);
          const pal = KIT.palette(v('flow.pal')), by = v('flow.by'), z = t + seed;
          const f = v('flow.fade');
          if (f > 0) { g.globalAlpha = Math.min(1, f * dt * 60); g.fillStyle = KIT.BACKS[back][1]; g.fillRect(0, 0, W, H); }
          g.globalAlpha = 0.85; g.lineWidth = v('flow.width') * (H / 720); g.lineCap = 'round';
          const paths = pal.map(() => new Path2D());
          const px = input.x * 2, py = input.z * 2;   // the stick pushes
          for (let i = 0; i < N; i++) {
            const x = (X[i] - W / 2) / H, y = (Y[i] - H / 2) / H, a = angle(field, x, y, s, z);
            const dx = (Math.cos(a) + px) * sp, dy = (Math.sin(a) + py) * sp, nx = X[i] + dx, ny = Y[i] + dy;
            let c = 0;
            if (by === 0) c = Math.min(pal.length - 1, Math.floor((Math.hypot(dx, dy) / (sp * 1.6)) * pal.length));
            else if (by === 1) c = Math.floor(S0[i] * pal.length) % pal.length;
            else if (by === 2) c = Math.floor(((Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2)) * pal.length) % pal.length;
            paths[c].moveTo(X[i], Y[i]); paths[c].lineTo(nx, ny);
            X[i] = nx; Y[i] = ny;
            if (--A[i] < 0 || nx < 0 || ny < 0 || nx > W || ny > H) spawn(i);
          }
          pal.forEach((col, k) => { g.strokeStyle = col; g.stroke(paths[k]); });
          C.draw();
        },
        act() { seed = Math.random() * 100; reseed(1 + Math.floor(Math.random() * 99999)); kit.say('New current'); },
        hop() { clear(); }
      };
    }
  });
})();
