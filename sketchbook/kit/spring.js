// Ingredient: Springs. Second-order motion, from t3ssel8r's "Giving Personality to Procedural Animations using Math"
// (youtube.com/watch?v=KPoeNZZ6H4s). A spring chases a target with three knobs:
//   Speed (f, in Hz): how quickly it gets there.
//   Settle (z, damping): 0 never stops wobbling, under 1 overshoots and settles, 1 just arrives, over 1 is lazy.
//   Kick (r, response): 0 starts slowly, 1 starts at once, over 1 overshoots at the start, under 0 winds up the
//     wrong way first (anticipation).
// The maths: y'' = (x + k3 x' - y - k1 y') / k2 with k1 = z/(pi f), k2 = 1/(2 pi f)^2, k3 = r z/(2 pi f),
// stepped with semi-implicit Euler and k2 kept big enough to stay stable at any frame rate.
// KIT.Spring(n, start) makes one for n numbers: s.step(dt, target, f, z, r) -> s.y. KIT.spring(group) reads a group's
// knobs ('tassel', 'hood', 'turn', 'camera', 'plant') as [f, z, r]. Picking a knob here draws its step response.
(() => {
  const PI = Math.PI;
  class Spring {
    constructor(n, start) { this.n = n; this.xp = new Float64Array(n); this.y = new Float64Array(n); this.yd = new Float64Array(n); if (start) this.reset(start); }
    reset(x) { for (let i = 0; i < this.n; i++) { this.xp[i] = this.y[i] = x[i]; this.yd[i] = 0; } return this; }
    step(dt, x, f, z, r) {
      if (!(dt > 0)) return this.y;
      f = Math.max(0.05, f);
      const k1 = z / (PI * f), k2 = 1 / ((2 * PI * f) ** 2), k3 = (r * z) / (2 * PI * f);
      const n = Math.max(1, Math.ceil(dt / (1 / 120))), T = dt / n;   // small steps: the same feel at 30 and 120 fps
      const k2s = Math.max(k2, (T * T) / 2 + (T * k1) / 2, T * k1);
      for (let i = 0; i < this.n; i++) {
        const xd = (x[i] - this.xp[i]) / dt;
        this.xp[i] = x[i];
        for (let s = 0; s < n; s++) { this.y[i] += T * this.yd[i]; this.yd[i] += (T * (x[i] + k3 * xd - this.y[i] - k1 * this.yd[i])) / k2s; }
      }
      return this.y;
    }
  }
  const GROUPS = [
    ['tassel', 'Tassels', 'The hem fringe and the charms on the belt', 2.5, 0.35, 1],
    ['hood', 'Hood', 'The floppy hood tip', 1.8, 0.3, 0.5],
    ['turn', 'Turning', 'How the wizard turns to face where it walks', 2.2, 1, 0],
    ['camera', 'Camera', 'How the camera follows', 1, 1, 0],
    ['plant', 'Plants', 'Things in the world you brush past', 2, 0.25, 0]
  ];
  const get = (id) => LAB.get(id);
  KIT.Spring = Spring;
  KIT.spring = (g) => [get('spring.' + g + 'F'), get('spring.' + g + 'Z'), get('spring.' + g + 'R')];
  // the step response: the target jumps from 0 to 1 at the start; the line is what the spring does over 2 seconds
  function graph(g) {
    return (cv) => {
      const c = cv.getContext('2d'), W = cv.width, H = cv.height, [f, z, r] = KIT.spring(g), s = new Spring(1, [0]);
      c.clearRect(0, 0, W, H);
      const lo = -0.6, hi = 1.8, Y = (v) => H - 4 - ((v - lo) / (hi - lo)) * (H - 8);
      c.strokeStyle = 'rgba(255,255,255,.18)'; c.lineWidth = 1; c.setLineDash([3, 3]);
      c.beginPath(); c.moveTo(0, Y(1)); c.lineTo(W, Y(1)); c.moveTo(0, Y(0)); c.lineTo(W, Y(0)); c.stroke(); c.setLineDash([]);
      c.strokeStyle = '#ff4fd8'; c.lineWidth = 2; c.beginPath();
      s.step(1 / 60, [0], f, z, r);
      for (let i = 0; i <= W; i++) { const v = s.step(2 / W, [1], f, z, r)[0]; i ? c.lineTo(i, Y(Math.max(lo, Math.min(hi, v)))) : c.moveTo(0, Y(v)); }
      c.stroke();
      c.fillStyle = '#8f8d88'; c.font = "10px 'Chakra Petch', sans-serif"; c.fillText('target', 4, Y(1) - 3); c.fillText('2 s', W - 18, H - 6);
    };
  }
  const deg = (x) => x.toFixed(1) + ' Hz';
  LAB.shelf('spring', 'Springs', () => GROUPS.flatMap(([g, name, about, f, z, r]) => [
    { id: g + 'F', label: name + ': speed', help: about + '. How quickly it gets there', min: 0.2, max: 8, step: 0.1, value: f, fmt: deg, graph: graph(g) },
    { id: g + 'Z', label: name + ': settle', help: '0 wobbles forever, under 1 overshoots, 1 just arrives, over 1 is lazy', min: 0, max: 2, step: 0.05, value: z, graph: graph(g) },
    { id: g + 'R', label: name + ': kick', help: 'Over 1 overshoots at the start; under 0 winds up the wrong way first', min: -3, max: 4, step: 0.25, value: r, graph: graph(g) }
  ]));
})();
