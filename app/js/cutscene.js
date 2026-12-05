// Launch cutscene: a pre-rendered clip (Blender, Cycles) of the five glass solids tumbling in a blue void, like the PS2's start-up.
// It rises out of black (glints first, then the solids, then the mist) while everything eases up to speed.
// The other four fly off, the mist and sparks fade, and the spinning dodecahedron shrinks into the O of HEDRON (Syne 600), lands
// face-on and turns into the app icon's dodecahedron; then the clip fades to black and the app fades in.
// It is an animated WebP (app/media/splash.webp, 640x480, 30 fps, 7.7 s), not a video: iOS won't autoplay video in Low Power Mode.
// The Blender file, its frames and the scripts that add the lettering live on the owner's computer (Documents/Blender/Hedron Splash).
// Plays once per app session like launch.js (the older pixel launch); Settings › Display › Motion picks which (CUTSCENE or PIXELS).
// Tap, any key or a controller button skips it.
const SRC = 'media/splash.webp';
const LEN = 7.7, HOLD = 0, FADE = 0.45, WAIT = 2.5; // seconds: clip (it ends on black), hold, fade to the app, longest wait for the file
const SEEN = 'ha.launched';

let playing = false;
export const cutscenePlaying = () => playing;

export function play({ input, preview }) {
  if (playing) return Promise.resolve();
  playing = true;
  if (!preview) { try { sessionStorage.setItem(SEEN, '1'); } catch (e) {} }

  const wrap = document.createElement('div');
  wrap.id = 'cutscene'; wrap.setAttribute('aria-hidden', 'true');
  wrap.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#000;touch-action:none;overflow:hidden';
  document.body.appendChild(wrap);
  const img = new Image();
  // its edges fade into the black, since the mist and sparks reach the frame's edge; portrait shows it a bit larger, cropping the sides
  const edge = 'radial-gradient(closest-side,#000 72%,transparent 100%)';
  img.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(135vw,133.333vh);height:auto;aspect-ratio:4/3;'
    + `-webkit-mask-image:${edge};mask-image:${edge};pointer-events:none`;
  img.alt = '';
  // a fresh address each time, so the clip starts from its first frame even when it was shown before (Safari shares a running
  // animation between images with the same address); the service worker ignores the ?p= and serves its saved copy
  img.src = SRC + '?p=' + Date.now();

  let done = false, raf = 0, t0 = 0;
  const started = performance.now();
  function finish() {
    if (done) return; done = true;
    cancelAnimationFrame(raf);
    removeEventListener('pointerdown', skip, true); removeEventListener('keydown', skip, true);
    wrap.remove(); playing = false;
    // the tap that skipped it must not also press whatever is under the finger
    const swallow = (e) => { e.stopPropagation(); e.preventDefault(); };
    addEventListener('click', swallow, true); setTimeout(() => removeEventListener('click', swallow, true), 500);
  }
  function skip(e) { if (e && e.type === 'pointerdown') e.preventDefault(); finish(); }
  addEventListener('pointerdown', skip, true); addEventListener('keydown', skip, true);

  // start the clock only once the first frame can be shown, so the clip isn't cut short on a slow open
  (img.decode ? img.decode() : new Promise((res, rej) => { img.onload = res; img.onerror = rej; }))
    .then(() => { if (done) return; wrap.appendChild(img); t0 = performance.now() / 1000; })
    .catch(() => finish());

  function tick() {
    if (done) return;
    if (input && (input.pressed('a') || input.pressed('b') || input.pressed('start') || input.pressed('x') || input.pressed('y'))) { finish(); return; }
    if (!t0) { if (performance.now() - started > WAIT * 1000) { finish(); return; } }
    else {
      const t = performance.now() / 1000 - t0;
      if (t >= LEN + HOLD + FADE) { finish(); return; }
      if (t > LEN + HOLD) wrap.style.opacity = String(1 - (t - LEN - HOLD) / FADE);
    }
    raf = requestAnimationFrame(tick);
  }
  raf = requestAnimationFrame(tick);
  return new Promise(res => { const iv = setInterval(() => { if (done) { clearInterval(iv); res(); } }, 100); });
}
