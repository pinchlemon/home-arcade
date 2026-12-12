// The Sketchbook: a style sandbox inside Hedron, apart from the games. Small playable studies (one character, one space,
// one interaction, one idea), a shared shelf of ingredients (knobs), constraint cards with a dice roll, and a style journal.
// See sketchbook/README.md for how studies, ingredients and cards are made.
//
// Controller: stick moves, A acts, B hops, L1/R1 swap the look, Y rolls the dice, Select keeps a snapshot in the journal,
//   Start opens the panel (there: L1/R1 tabs, D-pad picks and turns, A presses, X puts a knob back, L2/R2 change shelf,
//   B or Start closes). Right stick turns the camera.
// Touch: drag on the left half to walk; KICK and HOP buttons; the top bar does the rest.
// Keys: WASD or arrows, Space acts, K hops, Q/E look, R dice, P snapshot, Tab or Esc the panel, J/L turn the camera.
import { icon, svgText } from '../app/js/pixel.js';
import { click } from '../app/js/sound.js';
import * as journal from './journal.js';
journal.addBytes().catch(() => {});

const T = window.THREE, game = LAB.game;
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ICON = (n, c = '#e4e2dc') => `<span class="well">${icon(n, c)}</span>`;

// ---------------------------------------------------------------- what's kept on this phone
const KEY = 'ha.sketch';
const S = (() => { try { return { study: null, looks: {}, cards: [], tweaks: {}, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { return { study: null, looks: {}, cards: [], tweaks: {} }; } })();
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

// ---------------------------------------------------------------- the renderer
const canvas = $('#c');
const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const scene = new T.Scene(), camera = new T.PerspectiveCamera(45, 1, 0.1, 200);
Object.assign(game, { scene, camera, renderer, you: { root: new T.Object3D() } });
let sceneRT = null;
const blit = (() => { const m = new T.MeshBasicMaterial({ depthTest: false, depthWrite: false }), sc = new T.Scene(), q = new T.Mesh(new T.PlaneGeometry(2, 2), m);
  q.frustumCulled = false; sc.add(q); const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); return (r, tex) => { m.map = tex; r.render(sc, cam); }; })();
const RES = [0, 480, 360, 240, 160, 120];
function resize() {
  const w = innerWidth, h = innerHeight, res = RES[LAB.get('stage.res') || 0];
  renderer.setPixelRatio(res ? res / h : Math.min(devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  canvas.classList.toggle('px', !!res);
  document.body.className = w > h ? 'land' : 'port';
  if (panelOpen) drawPanel();
}
addEventListener('resize', resize);

const studies = [];
// tweak: a knob turned from a study (Mutate and so on), kept like one turned in the Knobs tab
window.SKETCH = { study: (def) => studies.push(def), resize, tweak: (id, v) => { const ok = LAB.tweak(id, v); saveTweaks(); if (panelOpen) drawPanel(); return ok; } };

// ---------------------------------------------------------------- loading: the Lab's shelves, the kit, the studies
const one = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error(src)); document.head.appendChild(s); });
const SHELF_FILES = ['../void-wizard/lab/look.js', '../void-wizard/lab/effects.js', '../void-wizard/lab/ps1.js', 'kit/ink.js', 'kit/stage.js', 'kit/spring.js', 'kit/wizard.js', 'kit/legs.js', 'kit/creature.js', 'kit/spider.js', 'kit/flop.js', 'kit/paper.js', 'kit/reef.js', 'kit/walker.js', 'kit/centipede.js', 'kit/tank.js', 'kit/patch.js', 'kit/canvas.js'];
// the order shelves show in the Knobs tab (Moments is left out: it answers to Void Wizard's fights)
const SHELF_ORDER = ['stage', 'view', 'wizard', 'creature', 'spider', 'flop', 'paper', 'reef', 'tank', 'centipede', 'psrc', 'prep', 'pcol', 'pmov', 'flow', 'attr', 'grow', 'life', 'flock', 'tiles', 'walk', 'spring', 'ink', 'tone', 'colour', 'glow', 'screen', 'look', 'echo', 'print', 'ps1'];
let DECK = [], study = null, run = null, lookAt = 0;

async function boot() {
  for (const f of SHELF_FILES) await one(f);
  const [list, cards] = await Promise.all([fetch('studies.json').then(r => r.json()), fetch('cards.json').then(r => r.json())]);
  DECK = cards.cards;
  for (const s of list.studies) await one('studies/' + s.file);
  study = studies.find(s => s.id === (new URLSearchParams(location.search).get('study') || S.study)) || studies[0];
  S.study = study.id;
  KIT.setup(scene);
  lookAt = Math.min(S.looks[study.id] || 0, study.looks.length - 1);
  run = study.build({ THREE: T, scene, camera, canvas, follow: (o) => { follow = o; game.you.root = o; }, shake: (a) => { shakeAmt = Math.max(shakeAmt, a); },
    held: (n) => !!padNow[PAD[n]] || (KEYHOLD[n] || []).some(k => keys.has(k)), pressed: (n) => pressed(n), padValue: (n) => padVal[PAD[n]] || 0, panelOpen: () => panelOpen, turnCamera: (dx, dy) => { camYaw -= dx * 0.008; camTilt += dy * 0.005; },
    say: (t) => say(t), shotBig: (k, cb) => shotBig(k, cb), label: (which, t) => { const el = $('.acts [data-a=' + which + '] .nm'); if (el) el.textContent = t; },
    // a study's own round button, left of Hop and Act
    button: (name, ic, fn) => { const b = document.createElement('button'); b.className = 'k'; b.innerHTML = ICON(ic) + '<span class="nm">' + name + '</span>';
      b.addEventListener('click', (e) => { e.stopPropagation(); click(); fn(); }); $('.acts').prepend(b); return b; } });
  if (study.hint) $('.hint').innerHTML = study.hint;
  // a recipe opened from the journal in another study comes through here
  try { const p = JSON.parse(sessionStorage.getItem('ha.sketch.load') || 'null'); if (p && p.study === study.id) { sessionStorage.removeItem('ha.sketch.load'); S.cards = p.cards || []; lookAt = p.look || 0; S.tweaks[tkey()] = p.tweaks || {}; } } catch (e) {}
  applyAll(); resize(); drawHud(); keep();
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- looks, tweaks and cards
const tkey = () => study.id + '|' + lookAt;
function cardVals() { const o = {}; for (const id of S.cards) { const c = DECK.find(x => x.id === id); if (c && c.set) Object.assign(o, c.set); } return o; }
function applyAll() {
  LAB.layers.look = {}; LAB.layers.tweak = {};
  LAB.setLayer('look', study.looks[lookAt].recipe);
  LAB.setLayer('card', cardVals());
  LAB.setLayer('tweak', S.tweaks[tkey()] || {});
}
function setLook(i) {
  lookAt = (i + study.looks.length) % study.looks.length; S.looks[study.id] = lookAt; keep();
  applyAll(); drawHud(); say(study.looks[lookAt].name);
}
const saveTweaks = () => { S.tweaks[tkey()] = { ...LAB.layers.tweak }; if (!Object.keys(S.tweaks[tkey()]).length) delete S.tweaks[tkey()]; keep(); };
function setCards(ids) { S.cards = ids; keep(); LAB.setLayer('card', cardVals()); drawHud(); }
function toggleCard(id) {
  if (S.cards.includes(id)) return setCards(S.cards.filter(x => x !== id));
  const c = DECK.find(x => x.id === id), keys = Object.keys(c.set || {});
  // a new card takes over the knobs it shares with one already in play
  setCards([...S.cards.filter(x => { const o = DECK.find(d => d.id === x); return !keys.some(k => o.set && k in o.set); }), id]);
}
function dice() {
  const pool = DECK.filter(c => !S.cards.includes(c.id)), out = [];
  while (out.length < 2 && pool.length) {
    const c = pool.splice(Math.floor(Math.random() * pool.length), 1)[0], keys = Object.keys(c.set || {});
    if (out.some(o => keys.some(k => o.set && k in o.set))) continue;
    out.push(c);
  }
  setCards(out.map(c => c.id)); say('Dice: ' + out.map(c => c.name).join(' + '));
}

// ---------------------------------------------------------------- the journal: snapshot, recipe, note
let wantShot = false, bigShot = null;
// a picture at k times the screen's resolution, every effect included: the next frame is drawn bigger, read back, then the size goes back
function shotBig(k, cb) { renderer.setPixelRatio(renderer.getPixelRatio() * k); renderer.setSize(innerWidth, innerHeight, false); bigShot = { cb, ready: false }; }
function snapshot() { wantShot = true; }
function grab() {   // straight after drawing, while the picture is still there
  const src = renderer.domElement, k = Math.min(1, 480 / src.width), c = document.createElement('canvas');
  c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
  const g = c.getContext('2d'); g.imageSmoothingEnabled = !LAB.get('stage.res'); g.drawImage(src, 0, 0, c.width, c.height);
  c.toBlob(blob => {
    const recipe = LAB.recipe();
    const e = { id: 'j' + Date.now().toString(36), t: Date.now(), study: study.id, studyName: study.name, look: lookAt, lookName: study.looks[lookAt].name,
      cards: [...S.cards], tweaks: { ...LAB.layers.tweak }, recipe, labels: Object.keys(recipe).map(id => LAB.label(id, recipe[id])), note: '', shot: blob, pushed: false };
    journal.put(e).then(() => { jsel = 0; jlist = null; say('Kept in the journal. Add a note there.'); if (panelOpen && tab === 4) drawPanel(); })
      .catch(() => say('Could not save on this phone'));
  }, 'image/jpeg', 0.82);
}

// ---------------------------------------------------------------- input: controller, touch, keys
// keys that count as holding a controller button, for studies that read held buttons (kit.held)
const KEYHOLD = { a: ['Space'], b: ['KeyK'], x: ['KeyX'], lt: ['KeyF'], rt: ['KeyG'], l3: ['KeyN'] };
const PAD = { l3: 10, r3: 11, a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, select: 8, start: 9, up: 12, down: 13, left: 14, right: 15 };
let padVal = [], padPrev = [], padNow = [], padAxes = [0, 0, 0, 0], usedPad = (() => { try { return sessionStorage.getItem('ha.pad') === '1'; } catch (e) { return false; } })();   // the app says when a controller is in use (iOS hides it until a press)
const keys = new Set();
const stick = { x: 0, z: 0, id: null, ox: 0, oy: 0 };
function pollPad() {
  padPrev = padNow; padNow = []; padAxes = [0, 0, 0, 0];
  const gp = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(g => g && g.connected);
  if (!gp) return;
  gp.buttons.forEach((b, i) => { padNow[i] = !!(b && (b.pressed || b.value > 0.5)); padVal[i] = b ? b.value || (b.pressed ? 1 : 0) : 0; });
  const dz = (a) => (Math.abs(a) < 0.15 ? 0 : a);
  padAxes = [dz(gp.axes[0] || 0), dz(gp.axes[1] || 0), dz(gp.axes[2] || 0), dz(gp.axes[3] || 0)];
  if (padNow.some(Boolean) || padAxes.some(Boolean)) { if (!usedPad) { usedPad = true; drawHud(); } }
}
const pressed = (n) => padNow[PAD[n]] && !padPrev[PAD[n]];
addEventListener('keydown', (e) => {
  if (e.target && e.target.tagName === 'INPUT') return;
  keys.add(e.code);
  const k = e.code;
  if (run && run.modal && run.modal() && !panelOpen) { if (k === 'Tab' || k === 'Escape') e.preventDefault(); if (!e.repeat) run.key && run.key(k); return; }   // the study's own sheet takes the keys
  if (k === 'Tab' || k === 'Escape') { e.preventDefault(); togglePanel(); return; }
  if (panelOpen) { panelKey(k); return; }
  if (e.repeat) return;
  if (k === 'Space') run && run.act && run.act('key');
  else if (k === 'KeyK') run && run.hop && run.hop('key');
  else if (run && run.key && run.key(k)) return;
  else if (k === 'KeyQ') setLook(lookAt - 1);
  else if (k === 'KeyE') setLook(lookAt + 1);
  else if (k === 'KeyR') dice();
  else if (k === 'KeyP') snapshot();
});
addEventListener('keyup', (e) => keys.delete(e.code));
function moveInput() {
  let x = padAxes[0], z = padAxes[1];
  if (padNow[PAD.left]) x -= 1; if (padNow[PAD.right]) x += 1; if (padNow[PAD.up]) z -= 1; if (padNow[PAD.down]) z += 1;
  if (!panelOpen) {
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1; if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) z -= 1; if (keys.has('KeyS') || keys.has('ArrowDown')) z += 1;
  } else if (!stick.id) { x = padAxes[0]; z = padAxes[1]; }   // in the panel the D-pad is the panel's
  x += stick.x; z += stick.z;
  const m = Math.hypot(x, z); if (m > 1) { x /= m; z /= m; }
  return { x, z };
}
// touch stick: press anywhere on the left half of the game
const direct = () => study && study.pointer && run && run.pointer;
for (const ev of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) canvas.addEventListener(ev, (e) => {
  if (!direct()) return;
  if (ev === 'pointerdown') { canvas.setPointerCapture(e.pointerId); hideHint(); }
  run.pointer(ev, e.clientX, e.clientY, e);
});
canvas.addEventListener('pointerdown', (e) => {
  if (direct() || e.clientX > innerWidth * 0.55 || stick.id !== null) return;
  stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; canvas.setPointerCapture(e.pointerId);
  const el = $('.stick'); el.style.left = e.clientX + 'px'; el.style.top = e.clientY + 'px'; el.classList.add('on'); hideHint();
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== stick.id) return;
  let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy; const d = Math.hypot(dx, dy), R = 46;
  if (d > R) { dx *= R / d; dy *= R / d; }
  stick.x = dx / R; stick.z = dy / R; $('.stick b').style.transform = `translate(${dx}px,${dy}px)`;
});
const stickUp = (e) => { if (e.pointerId !== stick.id) return; stick.id = null; stick.x = stick.z = 0; $('.stick').classList.remove('on'); $('.stick b').style.transform = ''; };
canvas.addEventListener('pointerup', stickUp); canvas.addEventListener('pointercancel', stickUp);
// camera by touch: drag on the right half to turn and tilt it; two fingers anywhere pinch to zoom
const touchesNow = new Map(); let camDrag = null, pinch = 0;
canvas.addEventListener('pointerdown', (e) => {
  touchesNow.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touchesNow.size === 2) { const [a, b] = [...touchesNow.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); camDrag = null; return; }
  if (!direct() && e.clientX > innerWidth * 0.55 && camDrag === null) { camDrag = e.pointerId; canvas.setPointerCapture(e.pointerId); hideHint(); }
});
canvas.addEventListener('pointermove', (e) => {
  const was = touchesNow.get(e.pointerId); if (!was) return;
  const dx = e.clientX - was.x, dy = e.clientY - was.y; was.x = e.clientX; was.y = e.clientY;
  if (touchesNow.size === 2 && pinch > 0) { const [a, b] = [...touchesNow.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (d > 10) { camZoom = Math.min(4, Math.max(0.4, camZoom * pinch / d)); pinch = d; } return; }
  if (e.pointerId === camDrag) { camYaw -= dx * 0.008; camTilt += dy * 0.005; }
});
const touchUp = (e) => { touchesNow.delete(e.pointerId); if (e.pointerId === camDrag) camDrag = null; if (touchesNow.size < 2) pinch = 0; };
canvas.addEventListener('pointerup', touchUp); canvas.addEventListener('pointercancel', touchUp);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); camZoom = Math.min(4, Math.max(0.4, camZoom * Math.exp(e.deltaY * 0.0015))); }, { passive: false });

// ---------------------------------------------------------------- the frame
let camS = null, last = performance.now(), follow = null, camYaw = 0, shakeAmt = 0, camTilt = 0, camZoom = 1;
const ZOOMS = [1, 1.8, 3, 0.6];
const target = new T.Vector3(), lookV = new T.Vector3();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  pollPad();
  if (panelOpen) panelPad(); else if (run && run.modal && run.modal()) { /* the study has its own sheet open: it reads the buttons itself */ } else if (run) {
    if (pressed('a')) run.act && run.act('pad');
    if (pressed('b')) run.hop && run.hop('pad');
    if (pressed('lb')) setLook(lookAt - 1);
    if (pressed('rb')) setLook(lookAt + 1);
    if (pressed('y')) dice();
    if (pressed('start')) togglePanel();
  }
  if (pressed('select')) snapshot();
  // camera: turned by the right stick (or J/L), follows the character
  // camera: right stick turns it all the way round and tilts it; R3 steps the zoom (wheel, -/= keys, pinch too)
  camYaw -= (padAxes[2] + (keys.has('KeyJ') ? -1 : 0) + (keys.has('KeyL') ? 1 : 0)) * dt * 2.2;
  camTilt += padAxes[3] * dt * 1.4;
  if (pressed('r3')) { const i = ZOOMS.findIndex(z => Math.abs(z - camZoom) < 0.05); camZoom = ZOOMS[(i + 1) % ZOOMS.length]; }
  if (keys.has('Minus')) camZoom *= Math.exp(dt * 1.2); if (keys.has('Equal')) camZoom *= Math.exp(-dt * 1.2);
  camZoom = Math.min(4, Math.max(0.4, camZoom));
  run && run.frame(dt, moveInput(), camYaw);
  LAB.frame(dt);
  const p0 = LAB.get('view.pitch') * Math.PI / 180, fov = LAB.get('view.fov');
  camTilt = Math.min(1.5 - p0, Math.max(0.05 - p0, camTilt));   // stays between just above the ground and straight down
  const d = LAB.get('view.dist') * camZoom * (run && run.camScale ? run.camScale() : 1), p = p0 + camTilt;
  if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
  if (follow) {   // the camera's look point follows on a spring (Springs › Camera)
    lookV.set(follow.position.x, follow.position.y * 0.5 + 0.8, follow.position.z);
    if (!camS) camS = new KIT.Spring(3, [lookV.x, lookV.y, lookV.z]);
    const [f, z, r] = KIT.spring('camera'), y = camS.step(dt, [lookV.x, lookV.y, lookV.z], f, z, r); target.set(y[0], y[1], y[2]);
  }
  camera.position.set(target.x + Math.sin(camYaw) * Math.cos(p) * d, target.y + Math.sin(p) * d, target.z + Math.cos(camYaw) * Math.cos(p) * d);
  camera.lookAt(target);
  if (shakeAmt > 0.001) { camera.position.x += (Math.random() - 0.5) * shakeAmt; camera.position.y += (Math.random() - 0.5) * shakeAmt; shakeAmt *= Math.exp(-10 * dt); }
  // draw: straight to the screen, or into a picture the screen effects work on
  // a study may ask for smooth edges (game.msaa: samples, WebGL2 only); the picture then also keeps its depth
  // (game.sceneDepth) for effects that need it, such as the Reef's shade in creases
  const ms = game.msaa && renderer.capabilities.isWebGL2 ? game.msaa : 0;
  if (game.post || ms) {
    const b = new T.Vector2(); renderer.getDrawingBufferSize(b);
    if (sceneRT && (sceneRT.samples || 0) !== ms) { sceneRT.dispose(); sceneRT = null; }
    if (!sceneRT) {
      const o = { minFilter: T.NearestFilter, magFilter: T.NearestFilter };
      sceneRT = ms ? new T.WebGLMultisampleRenderTarget(b.x, b.y, o) : new T.WebGLRenderTarget(b.x, b.y, o);
      if (ms) { sceneRT.samples = ms; sceneRT.depthTexture = new T.DepthTexture(b.x, b.y); sceneRT.depthTexture.type = T.UnsignedIntType; }
    }
    if (sceneRT.width !== b.x || sceneRT.height !== b.y) sceneRT.setSize(b.x, b.y);
    game.sceneDepth = sceneRT.depthTexture || null;
    renderer.setRenderTarget(sceneRT); renderer.render(scene, camera);
    if (game.post) { renderer.setRenderTarget(game.post.target(renderer)); blit(renderer, sceneRT.texture); game.post.draw(renderer); }
    else { renderer.setRenderTarget(null); blit(renderer, sceneRT.texture); }
    renderer.setRenderTarget(null);
  } else { game.sceneDepth = null; renderer.setRenderTarget(null); renderer.render(scene, camera); }
  if (wantShot) { wantShot = false; grab(); }
  if (bigShot && bigShot.ready) { const cb = bigShot.cb; bigShot = null; renderer.domElement.toBlob((b) => { resize(); cb(b); }, 'image/png'); }   // drawn at the bigger size: read, then back to normal
  else if (bigShot) bigShot.ready = true;
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- the HUD over the game
const ui = $('#ui');
ui.innerHTML = `
  <div class="top plate">
    <button class="k ic" data-a="back" aria-label="Back to Hedron">${ICON('back')}</button>
    <button class="k ic" data-a="prev" aria-label="Previous look">${ICON('left')}</button>
    <div class="nm read"><b></b><small></small></div>
    <button class="k ic" data-a="next" aria-label="Next look">${ICON('right')}</button>
    <button class="k" data-a="dice" aria-label="Roll the dice">${svgText('DICE', '#4d7cff')}</button>
    <button class="k ic" data-a="snap" aria-label="Snapshot to the journal">${ICON('display')}</button>
    <button class="k ic" data-a="panel" aria-label="Open the panel">${ICON('dots')}</button>
  </div>
  <div class="chips"></div>
  <div class="hint plate"></div>
  <div class="acts"><button class="k" data-a="hop">${ICON('up')}<span class="nm">Hop</span></button><button class="k big acc" data-a="act">${ICON('play', '#ff4fd8')}<span class="nm">Act</span></button></div>
  <div class="stick"><b></b></div>
  <div class="say plate"></div>
  <div class="panel plate" hidden></div>`;
const ACTS = {
  back: () => { location.href = '../'; }, prev: () => setLook(lookAt - 1), next: () => setLook(lookAt + 1), dice, snap: snapshot,
  panel: () => togglePanel(), act: () => run && run.act && run.act('touch'), hop: () => run && run.hop && run.hop('touch')
};
ui.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]'); if (!b || !ui.contains(b)) return;
  click(); flash(b);
  const f = ACTS[b.dataset.a] || PANEL_ACTS[b.dataset.a]; if (f) f(b.dataset.v, b);
});
function flash(b) { b.classList.add('lit'); setTimeout(() => b.classList.remove('lit'), 160); }
let sayT = 0;
function say(t) { const el = $('.say'); el.textContent = t; el.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => el.classList.remove('on'), 1800); }
function drawHud() {
  if (!study) return;
  $('.top .nm b').textContent = study.looks[lookAt].name;
  $('.top .nm small').textContent = study.name + ' · look ' + (lookAt + 1) + ' of ' + study.looks.length;
  $('.chips').innerHTML = S.cards.map(id => DECK.find(c => c.id === id)).filter(Boolean)
    .map(c => `<button class="chip plate ${c.set ? '' : 'prompt'}" data-a="tab" data-v="3"><i>${c.set ? 'CARD' : 'PROMPT'}</i>${esc(c.name)}</button>`).join('');
  $('.acts').style.display = usedPad ? 'none' : '';
  $('.acts [data-a=act] .nm').textContent = (run && run.actLabel && run.actLabel()) || study.actName || 'Act';
  for (const [sel, t] of [['.hint .act', study.actName || 'Act'], ['.acts [data-a=hop] .nm', study.hopName || 'Hop'], ['.hint .hop', study.hopName || 'Hop']]) { const el = $(sel); if (el) el.textContent = t; }
}
let hintGone = false;
function hideHint() { if (hintGone) return; hintGone = true; $('.hint').style.opacity = 0; }
$('.hint').innerHTML = `<b>Walk</b> stick, left half or WASD · <b class="act">Act</b> A or Space · <b class="hop">Hop</b> B or K<br><b>Camera</b> right stick, right half, J/L · <b>Zoom</b> R3, pinch, wheel, -/= · <b>Look</b> L1/R1 or Q/E · <b>Dice</b> Y or R · <b>Snap</b> Select or P · <b>Panel</b> Start or Tab`;
setTimeout(hideHint, 9000);

// ---------------------------------------------------------------- the panel: Study, Looks, Knobs, Cards, Journal
const TABS = ['Study', 'Looks', 'Knobs', 'Cards', 'Journal'];
let panelOpen = false, tab = 1, sel = 0, shelfAt = 0, per = 6, jlist = null, jsel = 0, urls = {};
function togglePanel(open = !panelOpen) {
  panelOpen = open; $('.panel').hidden = !open; hideHint();
  if (open) { if (tab === 1) sel = lookAt; drawPanel(); }
}
// shelves every study shows: how the picture is drawn and the screen effects; the rest belong to the studies that
// name them in their own `shelves` list
const SHARED_SHELVES = ['stage', 'view', 'ink', 'tone', 'colour', 'glow', 'screen', 'look', 'echo', 'print', 'ps1'];
const mine = (shelfId) => SHARED_SHELVES.includes(shelfId) || (study.shelves || []).includes(shelfId);
function shelfList() {   // first "In this look" (every knob that isn't normal), then the shelves
  const sh = SHELF_ORDER.filter(mine).map(id => LAB.shelves.find(s => s.id === id)).filter(Boolean);
  const now = Object.keys(LAB.recipe()).filter(id => mine(id.split('.')[0])).map(id => LAB.byId[id]);
  return [{ id: 'now', name: 'In this look', toys: now }, ...sh];
}
function rowsOf() {
  if (tab === 0) return studies;
  if (tab === 1) return study.looks;
  if (tab === 2) return shelfList()[shelfAt].toys;
  if (tab === 3) return DECK;
  return jlist || [];
}
const PANEL_ACTS = {
  tab: (v) => { if (!panelOpen) togglePanel(true); tab = +v; sel = tab === 1 ? lookAt : 0; drawPanel(); },
  close: () => togglePanel(false),
  row: (v) => { const i = +v; if (sel !== i) { sel = i; drawPanel(); } else press(); },
  turn: (v, b) => { sel = +b.dataset.i; turn(+v); },
  page: (v) => { const n = rowsOf().length; sel = Math.max(0, Math.min(n - 1, (Math.floor(sel / per) + +v) * per)); drawPanel(); },
  shelf: (v) => { const n = shelfList().length; shelfAt = (shelfAt + +v + n) % n; sel = 0; drawPanel(); },
  reset: () => { if (tab === 2) { const t = rowsOf()[sel]; if (t) { LAB.tweak(t.id, LAB.under(t.id)); saveTweaks(); drawPanel(); } } else { S.tweaks[tkey()] = {}; keep(); applyAll(); drawPanel(); say('Tweaks cleared'); } },
  dice: () => { dice(); drawPanel(); }, clearCards: () => { setCards([]); drawPanel(); },
  note: () => editNote(), load: () => loadEntry(), del: () => delEntry(),
  jpick: (v) => { const i = +v; if (jsel !== i) { jsel = i; drawPanel(); } else loadEntry(); }
};
function press() {
  const list = rowsOf(), it = list[sel]; if (!it) return;
  if (tab === 0) { if (it !== study) { S.study = it.id; keep(); location.search = '?study=' + it.id; } }
  else if (tab === 1) { setLook(sel); drawPanel(); }
  else if (tab === 2) { if (it.kind === 'onoff') turn(1); }
  else if (tab === 3) { toggleCard(it.id); drawPanel(); }
}
function turn(d) {
  if (tab !== 2) return;
  const t = rowsOf()[sel]; if (!t) return;
  if (t.id in LAB.layers.card) { say('A card holds this knob'); return; }
  let v = LAB.get(t.id) + d * t.step;
  if (t.kind === 'onoff' || (t.max - t.min) / t.step < 12) { if (v > t.max) v = t.min; if (v < t.min) v = t.max; }   // short lists wrap around
  LAB.tweak(t.id, v); saveTweaks(); drawPanel();
}
function panelPad() {
  if (pressed('b') || pressed('start')) { togglePanel(false); return; }
  if (pressed('lb')) { tab = (tab + 4) % 5; sel = tab === 1 ? lookAt : 0; drawPanel(); return; }
  if (pressed('rb')) { tab = (tab + 1) % 5; sel = tab === 1 ? lookAt : 0; drawPanel(); return; }
  if (pressed('y')) { dice(); drawPanel(); return; }
  if (tab === 4) {
    const n = (jlist || []).length, cols = 3;
    if (pressed('right')) jsel = Math.min(n - 1, jsel + 1); else if (pressed('left')) jsel = Math.max(0, jsel - 1);
    else if (pressed('down')) jsel = Math.min(n - 1, jsel + cols); else if (pressed('up')) jsel = Math.max(0, jsel - cols);
    else if (pressed('a')) loadEntry(); else if (pressed('x')) editNote(); else return;
    drawPanel(); return;
  }
  const n = rowsOf().length;
  if (pressed('down')) { sel = Math.min(n - 1, sel + 1); drawPanel(); }
  else if (pressed('up')) { sel = Math.max(0, sel - 1); drawPanel(); }
  else if (tab === 2 && pressed('right')) turn(1);
  else if (tab === 2 && pressed('left')) turn(-1);
  else if (tab !== 2 && pressed('right')) PANEL_ACTS.page(1);
  else if (tab !== 2 && pressed('left')) PANEL_ACTS.page(-1);
  else if (tab === 2 && pressed('rt')) PANEL_ACTS.shelf(1);
  else if (tab === 2 && pressed('lt')) PANEL_ACTS.shelf(-1);
  else if (tab === 2 && pressed('x')) PANEL_ACTS.reset();
  else if (pressed('a')) press();
  else return;
  click();
}
function panelKey(k) {
  const fake = { ArrowDown: 'down', ArrowUp: 'up', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'a', Space: 'a', KeyQ: 'lb', KeyE: 'rb', KeyX: 'x', KeyR: 'y', BracketLeft: 'lt', BracketRight: 'rt', Backspace: 'b' }[k];
  if (!fake) return;
  padPrev = []; padNow = []; padNow[PAD[fake]] = true; panelPad(); padNow = [];
}

function drawPanel() {
  const el = $('.panel'); if (!panelOpen) return;
  const tabs = `<div class="tabs">${TABS.map((t, i) => `<button class="k ${i === tab ? 'acc lit' : ''}" data-a="tab" data-v="${i}">${t}</button>`).join('')}<button class="k ic" data-a="close" aria-label="Close">${ICON('check')}</button></div>`;
  let info = '', bar = '', body = '', foot = '';
  const list = rowsOf(); sel = Math.max(0, Math.min(list.length - 1, sel));
  const page = (n) => { const p = Math.floor(sel / per), pages = Math.max(1, Math.ceil(n / per)); return { p, pages, from: p * per, to: Math.min(n, p * per + per) }; };
  const pager = (pg) => `<button class="k ic" data-a="page" data-v="-1" ${pg.p ? '' : 'disabled'} aria-label="Page back">${ICON('left')}</button><span class="read">${pg.p + 1} / ${pg.pages}</span><button class="k ic" data-a="page" data-v="1" ${pg.p < pg.pages - 1 ? '' : 'disabled'} aria-label="Page on">${ICON('right')}</button>`;
  const row = (i, inner, cls = '') => `<button class="row ${i === sel ? 'on' : ''} ${cls}" data-a="row" data-v="${i}">${inner}</button>`;
  if (tab === 0) {
    info = `<b>${esc(study.name)}</b><span>${esc(study.idea)}</span>`;
    const pg = page(list.length);
    body = list.slice(pg.from, pg.to).map((s, j) => row(pg.from + j, `<span class="lb"><b>${esc(s.name)}</b><i>${esc(s.idea)}</i></span><span class="tag ${s === study ? 'acc' : ''}">${s === study ? 'Playing' : 'Open'}</span>`)).join('');
    foot = `<button class="k" data-a="back">${ICON('back')}Hedron</button>${pager(pg)}`;
  } else if (tab === 1) {
    const L = study.looks[sel];
    info = `<b>${esc(L.name)}</b><span>${esc(L.how)}</span>`;
    const pg = page(list.length);
    body = list.slice(pg.from, pg.to).map((l, j) => { const i = pg.from + j, tw = Object.keys(S.tweaks[study.id + '|' + i] || {}).length;
      return row(i, `<span class="lb"><b>${esc(l.name)}</b><i>${Object.keys(l.recipe).length} knobs${tw ? ' · ' + tw + ' tweaked' : ''}</i></span><span class="tag ${i === lookAt ? 'acc' : ''}">${i === lookAt ? 'On' : 'Pick'}</span>`, i === lookAt ? 'cur' : ''); }).join('');
    foot = `<button class="k" data-a="reset">${ICON('reset')}Clear tweaks</button>${pager(pg)}`;
  } else if (tab === 2) {
    const sh = shelfList()[shelfAt], t = list[sel];
    info = t ? `${t.graph ? '<canvas class="graph" width="300" height="64"></canvas>' : ''}<b>${esc(t.label)}</b><span>${esc(typeof t.help === 'function' ? t.help(LAB.get(t.id)) : t.help || '')}${t.id in LAB.layers.card ? ' · held by a card' : t.id in LAB.layers.tweak ? ' · tweaked (X puts it back)' : t.id in LAB.layers.look ? ' · set by this look' : ''}</span>` : `<b>${esc(sh.name)}</b><span>Nothing here is turned yet.</span>`;
    bar = `<div class="bar"><button class="k ic" data-a="shelf" data-v="-1" aria-label="Shelf back">${ICON('left')}</button><span class="read">${esc(sh.name)} · ${shelfAt + 1}/${shelfList().length}</span><button class="k ic" data-a="shelf" data-v="1" aria-label="Shelf on">${ICON('right')}</button></div>`;
    const pg = page(list.length);
    body = list.slice(pg.from, pg.to).map((t2, j) => { const i = pg.from + j, v = LAB.get(t2.id), card = t2.id in LAB.layers.card, moved = v !== t2.value;
      return `<div class="row ${i === sel ? 'on' : ''} ${moved ? 'moved' : ''}" data-a="row" data-v="${i}"><span class="lb"><b>${esc(t2.label)}</b><i>${esc(sh.id === 'now' ? t2.shelf : typeof t2.help === 'function' ? '' : t2.help || '')}</i></span>
        <button class="k ic" data-a="turn" data-v="-1" data-i="${i}" ${card ? 'disabled' : ''} aria-label="Less">${ICON(card ? 'lock' : 'minus')}</button><span class="vl read">${esc(LAB.fmt(t2, v))}</span><button class="k ic" data-a="turn" data-v="1" data-i="${i}" ${card ? 'disabled' : ''} aria-label="More">${ICON(card ? 'lock' : 'plus')}</button></div>`; }).join('')
      || `<div class="empty">This look uses no knobs yet. Pick a shelf with the arrows above.</div>`;
    foot = `<button class="k" data-a="reset">${ICON('reset')}Put back</button>${pager(pg)}`;
  } else if (tab === 3) {
    const inPlay = S.cards.map(id => DECK.find(c => c.id === id)).filter(Boolean);
    info = inPlay.length ? `<b>${inPlay.map(c => esc(c.name)).join(' + ')}</b><span>${inPlay.map(c => esc(c.hint)).join(' · ')}</span>` : `<b>No cards in play</b><span>Roll the dice for two, or pick your own. Cards marked CARD lock knobs; PROMPT cards are challenges for you.</span>`;
    const pg = page(list.length);
    body = list.slice(pg.from, pg.to).map((c, j) => { const i = pg.from + j, on = S.cards.includes(c.id);
      return row(i, `<span class="lb"><b>${esc(c.name)}</b><i>${esc(c.hint)}</i></span><span class="tag ${on ? 'acc' : c.set ? '' : 'y'}">${on ? 'In play' : c.set ? 'Card' : 'Prompt'}</span>`, on ? 'cur' : ''); }).join('');
    foot = `<button class="k acc" data-a="dice">${svgText('DICE', '#4d7cff')}</button><button class="k" data-a="clearCards">${ICON('trash')}Clear</button>${pager(pg)}`;
  } else {
    if (!jlist) { jlist = []; journal.all().then(l => { jlist = l; drawPanel(); }).catch(() => {}); }
    const L = jlist, e = L[jsel], per2 = jPer();
    const p = Math.floor(jsel / per2), pages = Math.max(1, Math.ceil(L.length / per2));
    const tal = journal.tally(L, (id) => (LAB.byId[id] ? LAB.byId[id].label : id));
    info = e ? `<b>${esc(e.lookName)} · ${new Date(e.t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</b><span>${e.note ? '“' + esc(e.note) + '” · ' : ''}${esc(e.labels.slice(0, 5).join(' · ') || 'No knobs turned')}</span>`
      : `<b>Style journal</b><span>Select (or the screen button) keeps a snapshot with its recipe. Add notes, then see what you keep coming back to.</span>`;
    if (L.length > 1 && tal.length) bar = `<div class="bar"><span class="read" style="font-size:9px;letter-spacing:.06em;justify-content:flex-start;padding:0 10px;text-overflow:ellipsis">You keep using: ${esc(tal.join(' · '))}</span></div>`;
    for (const x of L) if (!urls[x.id] && x.shot) urls[x.id] = URL.createObjectURL(x.shot);
    body = `<div class="grid" style="grid-template-columns:repeat(3,1fr)">${L.slice(p * per2, p * per2 + per2).map((x, j) => { const i = p * per2 + j;
      return `<button class="shot ${i === jsel ? 'on' : ''}" data-a="jpick" data-v="${i}" style="background-image:url('${urls[x.id] || ''}')"><em>${esc(x.lookName)}</em></button>`; }).join('')}</div>`;
    if (!L.length) body = `<div class="empty">Nothing kept yet. Press Select, P, or the screen button in the top bar.</div>`;
    foot = `<button class="k" data-a="note" ${e ? '' : 'disabled'}>${ICON('edit')}Note</button><button class="k" data-a="load" ${e ? '' : 'disabled'}>${ICON('play')}Load</button><button class="k" data-a="del" ${e ? '' : 'disabled'}>${ICON('trash')}</button>
      <button class="k ic" data-a="jpage" data-v="-1" ${p ? '' : 'disabled'}>${ICON('left')}</button><span class="read">${p + 1}/${pages}</span><button class="k ic" data-a="jpage" data-v="1" ${p < pages - 1 ? '' : 'disabled'}>${ICON('right')}</button>`;
  }
  el.innerHTML = `${tabs}<div class="info read">${info}</div>${bar}${tab === 4 ? body : `<div class="rows">${body}</div>`}<div class="foot">${foot}</div>`;
  const gc = el.querySelector('canvas.graph'), gt = tab === 2 && rowsOf()[sel];
  if (gc && gt && gt.graph) { gc.width = Math.max(120, gc.clientWidth); gt.graph(gc); }
  // fit the rows to the panel: the page never scrolls
  const box = el.querySelector('.rows');
  if (box) { const fit = Math.max(1, Math.floor((box.clientHeight - 8) / 46)); if (fit !== per) { per = fit; drawPanel(); } }
}
PANEL_ACTS.jpage = (v) => { const n = (jlist || []).length, pp = jPer(); jsel = Math.max(0, Math.min(n - 1, (Math.floor(jsel / pp) + +v) * pp)); drawPanel(); };
function jPer() { const el = $('.panel'), w = el.clientWidth - 26, h = el.clientHeight - 230, cell = (w / 3) * 10 / 16 + 6; return Math.max(3, Math.floor(h / cell) * 3); }
function editNote() {
  const e = (jlist || [])[jsel]; if (!e) return;
  const t = prompt('Your note: what do you like about it?', e.note || ''); if (t === null) return;
  e.note = t.trim().slice(0, 400); journal.put(e).then(() => drawPanel());
}
function loadEntry() {
  const e = (jlist || [])[jsel]; if (!e) return;
  if (e.study !== study.id) { sessionStorage.setItem('ha.sketch.load', JSON.stringify({ study: e.study, look: e.look, cards: e.cards, tweaks: e.tweaks })); location.search = '?study=' + e.study; return; }
  lookAt = Math.min(e.look, study.looks.length - 1); S.looks[study.id] = lookAt; S.cards = e.cards || []; S.tweaks[tkey()] = { ...(e.tweaks || {}) }; keep();
  applyAll(); drawHud(); drawPanel(); say('Loaded: ' + e.lookName);
}
function delEntry() {
  const e = (jlist || [])[jsel]; if (!e || !confirm('Delete this snapshot from the journal?')) return;
  journal.del(e.id).then(() => { jlist = null; jsel = Math.max(0, jsel - 1); drawPanel(); });
}

boot().catch(err => { console.error(err); say('Could not start: ' + err.message); });
