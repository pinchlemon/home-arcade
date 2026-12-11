// Pressing a button disturbs its pixel icon: the icon's own cells move by whole steps of its grid and settle exactly back.
// Numbers (svgText, data-text) slide in scanlines; arrows get a one-cell pulse that runs from tail to tip; small icons (12 cells or less, like the 7×7 ones) get a ring that travels out
// from the centre, moving only the pixels it passes; bigger ones (the tab solids) flex like a struck drum skin.
// Drawn on one canvas over the app. The pressed screen usually redraws ~90 ms later, so each frame finds the icon again at
// the same spot (same grid size), hides it and draws its moved cells in its current colours. Off under Reduced motion.
let cv = null, g = null, opts = null, hits = [], running = false;
const SPEED = 0.45, RING_SPEED = 1, CHASE_SPEED = 1.175, AMP = 1.5;   // her picks: strong, a bit under half speed; the small icons' ring a bit quicker; arrows' chase 3/4 up the preview's slider

export function init(o) {
  opts = o;
  cv = document.createElement('canvas');
  cv.className = 'iconfx'; cv.setAttribute('aria-hidden', 'true');
  document.body.appendChild(cv);
  g = cv.getContext('2d');
  fit(); addEventListener('resize', fit);
}
// Match the canvas to its real on-screen size. iOS fires resize mid-rotation with stale sizes, so this is checked every frame too
// (a canvas left at the landscape height got stretched in portrait and drew icons too high).
function fit() {
  const d = Math.min(3, devicePixelRatio || 1), w = Math.round((cv.clientWidth || innerWidth) * d), h = Math.round((cv.clientHeight || innerHeight) * d);
  if (cv.width !== w) cv.width = w;
  if (cv.height !== h) cv.height = h;
  return d;
}

const iconOf = (el) => [...el.querySelectorAll('.well svg')].find(s => s.viewBox && s.viewBox.baseVal && s.viewBox.baseVal.width && s.getBoundingClientRect().width > 0);
const ARROWS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1], back: [-1, 0] };   // the way each arrow points
const reach = (N, M) => Math.max(1, Math.round(Math.min(N, M) / 20));   // one cell on small icons, two on the big solids

// a button was pressed: start its icon moving
export function strike(el) {
  if (!opts || !opts.enabled()) return;
  const svg = iconOf(el); if (!svg) return;
  const vb = svg.viewBox.baseVal, r = svg.getBoundingClientRect();
  const h = { N: vb.width, M: vb.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2, text: svg.hasAttribute('data-text'), t0: performance.now(), svg: null };
  const dir = !h.text && ARROWS[svg.dataset.icon];
  if (dir) [h.dx, h.dy] = dir;
  h.kind = dir ? 'chase' : h.text ? 'scan' : Math.max(h.N, h.M) <= 12 ? 'ring' : 'drum';
  if (h.kind === 'drum') drumInit(h);
  hits = hits.filter(q => { const same = Math.abs(q.cx - h.cx) < 3 && Math.abs(q.cy - h.cy) < 3; if (same) show(q); return !same; });
  hits.push(h);
  if (!running) { running = true; requestAnimationFrame(frame); }
}

// Drumhead: the icon's grid is a membrane (a damped wave equation, fixed at its border), struck at the centre.
// A pixel shifts by the slope of the membrane under it, rounded to whole cells, like light bent through water.
function drumInit(h) {
  const W = h.N + 2, H = h.M + 2, s = Math.max(1, Math.max(h.N, h.M) / 12), ox = (h.N - 1) / 2, oy = (h.M - 1) / 2;
  h.u = new Float32Array(W * H); h.v = new Float32Array(W * H); h.W = W; h.simT = 0;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) h.u[y * W + x] = Math.exp(-((x - 1 - ox) ** 2 + (y - 1 - oy) ** 2) / (2 * s * s));
}
function drumStep(h, t) {
  const W = h.W, H = h.M + 2, c = Math.max(h.N, h.M) * 2.6, dt = 0.5 / c, damp = 9, u = h.u, v = h.v;
  while (h.simT < t) {
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const k = y * W + x; v[k] += (c * c * (u[k - 1] + u[k + 1] + u[k - W] + u[k + W] - 4 * u[k]) - damp * v[k]) * dt; }
    for (let k = 0; k < u.length; k++) u[k] += v[k] * dt;
    h.simT += dt;
  }
}
function drum(h, x, y) {
  const W = h.W, k = (y + 1) * W + (x + 1), R = reach(h.N, h.M) * AMP, G = R * Math.max(h.N, h.M) * 0.55;
  const cap = (n) => Math.max(-R - 0.4, Math.min(R + 0.4, n));
  return [Math.round(cap(-(h.u[k + 1] - h.u[k - 1]) / 2 * G)), Math.round(cap(-(h.u[k + W] - h.u[k - W]) / 2 * G))];
}
// Scanlines: rows slide sideways, alternate rows opposite ways, the push rolling out from the middle row and calming.
function scan(h, t, x, y) {
  const lam = Math.max(3, h.M * 0.8), behind = h.M * 3 * t - Math.abs(y - (h.M - 1) / 2);
  if (behind < 0) return [0, 0];
  return [Math.round(reach(h.N, h.M) * 1.3 * AMP * Math.exp(-t / 0.17) * Math.sin(2 * Math.PI * behind / lam) * (y % 2 ? 1 : -1)), 0];
}

// Chase: a pulse runs along the arrow from tail to tip; the cells it is passing step one cell forward, then back.
// lo/hi: the arrow's extent along its direction, measured on its lit cells.
function chase(h, t, x, y) {
  const p = t / 0.32 * 1.5 - 0.25, along = x * h.dx + y * h.dy, s = h.hi > h.lo ? (along - h.lo) / (h.hi - h.lo) : 1;
  return Math.abs(s - p) < 0.2 ? [h.dx, h.dy] : [0, 0];
}

// Ring: one wavefront (and a fainter echo) leaves the centre; only the pixels it is passing step out one cell, along their
// own line from the centre, then step back. On a small grid this keeps the icon readable while the ripple visibly moves through.
function ring(h, t, x, y) {
  const dx = x - (h.N - 1) / 2, dy = y - (h.M - 1) / 2, d = Math.hypot(dx, dy); if (d < 0.5) return [0, 0];
  const f = Math.max(h.N, h.M) * 1.6 * t, near = (r) => Math.max(0, 1 - Math.abs(d - r) / 0.9);
  const a = AMP * Math.exp(-t / 0.5) * (near(f) + 0.8 * near(f - 2.5));
  const m = Math.min(1, Math.round(a)); if (!m) return [0, 0];
  return [Math.round(dx / d * m), Math.round(dy / d * m)];
}

// the icon's lit cells right now, with their colours (every pixel icon is drawn with pixel.js sq(): "Mx yh0.88v0.88h-0.88z")
function cells(svg) {
  const out = [];
  for (const p of svg.querySelectorAll('path')) {
    const cs = getComputedStyle(p), d = p.getAttribute('d') || '', a = (+cs.fillOpacity || 1) * (+cs.opacity || 1);
    if (cs.fill === 'none' || !d) continue;
    for (const m of d.matchAll(/M(-?[\d.]+) (-?[\d.]+)h/g)) out.push([Math.floor(+m[1]), Math.floor(+m[2]), cs.fill, a]);
  }
  return out;
}
function find(h) {
  for (const s of document.querySelectorAll('#app .well svg')) {
    const vb = s.viewBox && s.viewBox.baseVal; if (!vb || vb.width !== h.N || vb.height !== h.M) continue;
    const r = s.getBoundingClientRect(); if (Math.abs(r.left + r.width / 2 - h.cx) < 3 && Math.abs(r.top + r.height / 2 - h.cy) < 3) return s;
  }
  return null;
}
function show(h) { if (h.svg) h.svg.style.visibility = ''; h.svg = null; }

function frame(now) {
  const d = fit();
  g.clearRect(0, 0, cv.width, cv.height);
  hits = hits.filter(h => {
    const t = (now - h.t0) / 1000 * (h.kind === 'ring' ? RING_SPEED : h.kind === 'chase' ? CHASE_SPEED : SPEED);
    const svg = t < 0.9 ? find(h) : null;
    if (svg !== h.svg) { show(h); h.svg = svg; }
    if (!svg) return false;                                  // gone (another screen) or finished
    if (h.kind === 'drum') drumStep(h, t);
    const r = svg.getBoundingClientRect(), cs = r.width / h.N, list = cells(svg);
    if (h.kind === 'chase') { const a = list.map(([x, y]) => x * h.dx + y * h.dy); h.lo = Math.min(...a); h.hi = Math.max(...a); }
    const offs = list.map(([x, y]) => (h.kind === 'scan' ? scan(h, t, x, y) : h.kind === 'chase' ? chase(h, t, x, y) : h.kind === 'ring' ? ring(h, t, x, y) : drum(h, x, y)));
    if (t > 0.2 && offs.every(o => !o[0] && !o[1])) { show(h); return false; }   // settled: the real icon is right again
    svg.style.visibility = 'hidden';
    const well = svg.closest('.well'), wr = well ? well.getBoundingClientRect() : r;
    g.save(); g.beginPath(); g.arc((wr.left + wr.width / 2) * d, (wr.top + wr.height / 2) * d, wr.width / 2 * d, 0, Math.PI * 2); g.clip();
    list.forEach(([x, y, fill, a], i) => {
      const gx = x + offs[i][0], gy = y + offs[i][1];
      const x0 = Math.round((r.left + (gx + 0.06) * cs) * d), y0 = Math.round((r.top + (gy + 0.06) * cs) * d);
      const x1 = Math.round((r.left + (gx + 0.94) * cs) * d), y1 = Math.round((r.top + (gy + 0.94) * cs) * d);
      g.globalAlpha = a; g.fillStyle = fill; g.fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
    });
    g.restore(); g.globalAlpha = 1;
    return true;
  });
  if (hits.length) requestAnimationFrame(frame); else { running = false; g.clearRect(0, 0, cv.width, cv.height); }
}
