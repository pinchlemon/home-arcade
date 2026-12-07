// The background behind the tabs (Settings › Background): ASCII rain in the tab's colour, fading out at the top and
// bottom (iOS cuts the app off there), and see-through panels (frosted or misty, blurred or not) so it glows through.
// Off in full-screen tools, under Reduced motion and while the app is hidden. At most 30 frames a second.
const GLYPHS = '01:+*×·=<>/';
const ALPHA = { LOW: 0.28, MEDIUM: 0.5, HIGH: 0.8 };
const GLASS = { FROSTED: 'rgba(24,24,30,.74)', MISTY: 'rgba(30,30,38,.55)' };
export const RAIN = ['OFF', 'LOW', 'MEDIUM', 'HIGH'];
export const PANELS = ['SOLID', 'FROSTED', 'MISTY'];

let cv = null, g = null, opts = null, W = 0, H = 0, dpr = 1, cw = 0, ch = 0, drops = [], running = false, last = 0, acc = 0;

const rand = (a, b) => a + Math.random() * (b - a);
const newDrop = (x, anywhere) => ({ x, y: anywhere ? rand(-H, H) : rand(-H * 0.5, 0), v: rand(0.25, 1), len: Math.floor(rand(5, 22)), seed: Math.random() * 1e4 });

function size() {
  dpr = Math.min(3, window.devicePixelRatio || 1);
  W = cv.width = Math.round(innerWidth * dpr); H = cv.height = Math.round(innerHeight * dpr);
  cw = 12 * dpr; ch = 15 * dpr;
  drops = Array.from({ length: Math.ceil(W / cw) }, (_, i) => newDrop(i * cw, true));
}

// opts: settings() the app's settings, color() the tab's colour, active() false while a full-screen tool is open
export function init(o) {
  opts = o;
  cv = document.createElement('canvas');
  cv.className = 'backdrop'; cv.setAttribute('aria-hidden', 'true');
  document.body.prepend(cv);
  g = cv.getContext('2d');
  size();
  addEventListener('resize', () => { size(); update(); });
  document.addEventListener('visibilitychange', update);
  update();
}

// call after a settings change or a redraw: starts or stops the rain and sets the panels
export function update() {
  if (!opts) return;
  const s = opts.settings(), active = opts.active();
  const glass = active && GLASS[s.panels];
  document.documentElement.classList.toggle('glass', !!glass);
  document.documentElement.classList.toggle('blur', !!glass && s.panelBlur !== false);
  if (glass) document.documentElement.style.setProperty('--glass', glass);
  const on = active && s.rain && s.rain !== 'OFF' && !s.reduceMotion && !document.hidden;
  cv.style.display = on ? '' : 'none';
  if (on && !running) { running = true; last = performance.now(); acc = 0; requestAnimationFrame(tick); }
  if (!on) { running = false; g.clearRect(0, 0, W, H); }
}

function tick(now) {
  if (!running) return;
  const dt = Math.min(0.1, (now - last) / 1000); last = now; acc += dt;
  if (acc >= 1 / 31) { draw(Math.min(0.1, acc)); acc = 0; }   // 30 frames a second is plenty for rain, and saves battery
  requestAnimationFrame(tick);
}

function draw(dt) {
  const s = opts.settings(), a = ALPHA[s.rain] || ALPHA.HIGH;
  const speed = 0.25 + (Math.max(1, Math.min(9, s.rainSpeed || 9)) - 1) * 0.21875;   // 1..9 → 0.25..2
  g.clearRect(0, 0, W, H);
  g.fillStyle = s.rainColor === 'WHITE' ? '#e4e2dc' : opts.color();
  g.font = `${Math.round(ch * 0.9)}px 'Hedron Sans', ui-monospace, monospace`; g.textBaseline = 'top';
  for (let k = 0; k < drops.length; k++) {
    const d = drops[k];
    d.y += d.v * ch * dt * 4 * speed;
    const head = Math.floor(d.y / ch);
    for (let j = 0; j < d.len; j++) {
      const r = head - j;
      if (r < 0 || r * ch > H) continue;
      let gi = Math.floor(Math.abs(Math.sin((r + d.seed) * 12.9898) * 43758.5) % GLYPHS.length);
      if (Math.random() < 0.02) gi = Math.floor(Math.random() * GLYPHS.length);   // a glyph flickers now and then
      g.globalAlpha = a * (j === 0 ? 1 : 0.75 * (1 - j / d.len));
      g.fillText(GLYPHS[gi], d.x, r * ch);
    }
    if ((head - d.len) * ch > H) drops[k] = newDrop(d.x, false);
  }
  g.globalAlpha = 1;
}
