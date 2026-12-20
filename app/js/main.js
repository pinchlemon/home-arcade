// Hedron: app shell. Five tabs, one per Platonic solid, coloured to match the solids in Void Wizard's Void Archon preset:
// Shelf (dodecahedron), Lab (cube), Ideas (tetrahedron), Studio (icosahedron), Settings (octahedron).
// (The Studio tab is the style sandbox, folder sketchbook/. It isn't the old Studio editor, whose code is studio.js.)
// The Lab works on the project selected on the Shelf (see games.js, projects.js). Full-screen tools open over the tabs.
import { well, solidSvg, rasterSolid, paintSolid, icon, iconPlace } from './pixel.js';
import * as S from './store.js';
import * as input from './input.js';
import * as snd from './sound.js';
import * as games from './games.js';
import { clearAllNav } from './padnav.js';
import { BUILD } from './build.js';
import { hardUpdate } from './update.js';
import { A, resetActions, getAction, esc, setRows, rows } from './ui.js';
import shelf from './screens/shelf.js';
import lab from './screens/lab.js';
import sketchbook from './screens/sketchbookTab.js';
import ideas from './screens/ideas.js';
import settings from './screens/settings.js';
import { unseenCount } from './screens/sync.js';
import * as launch from './launch.js';
import * as cutscene from './cutscene.js';
import * as backdrop from './backdrop.js';
import * as iconFx from './iconFx.js';
import * as artStore from './artStore.js';
import { openIconEditor, slotOf, applySlots, HOST, hasText } from './iconEditor.js';
import { applyOrder } from './arrange.js';

export const SECTIONS = [
  { name: 'Shelf', solid: 'dodeca', color: '#ff4fd8', page: shelf },
  { name: 'Lab', solid: 'cube', color: '#7dff6a', page: lab },
  { name: 'Ideas', solid: 'tetra', color: '#ff5a1f', page: ideas },
  { name: 'Studio', solid: 'icosa', color: '#4d7cff', page: sketchbook },
  { name: 'Settings', solid: 'octa', color: '#ffd23f', page: settings }
];

const root = document.getElementById('app');
export const app = {
  ui: S.getUI(),
  settings: S.getSettings(),
  overlay: null,
  modal: null,   // a small editor over the current screen (the icon editor)
  busy: false,

  saveUI() { S.setUI(this.ui); },
  setSettings(patch) {
    const was = this.settings.launchAnim, wasStyle = this.settings.launchStyle; this.settings = { ...this.settings, ...patch }; S.setSettings(this.settings);
    input.refreshSettings(); snd.refreshSettings(); applySettings(); this.render();
    // turning it on, or picking the other one, shows it once
    if (!this.overlay && this.settings.launchAnim !== false && !this.settings.reduceMotion && (was === false || this.settings.launchStyle !== wasStyle)) setTimeout(() => playLaunch(true), 150);
  },
  setTab(i, quiet) {
    i = (i + SECTIONS.length) % SECTIONS.length;
    if (i === this.ui.tab && !this.overlay) { const pg = (SECTIONS[i] || {}).page; if (pg && pg.retap && pg.retap(this)) { if (!quiet) snd.click(); } return; }   // tapping the open tab: back to its top (the Lab's list)
    leave(); this.ui.tab = i; this.ui.setRow = -1; this.saveUI();
    if (this.overlay) { const o = this.overlay; this.overlay = null; if (o.onClose) o.onClose(); } // a jump from a full-screen tool to a tab
    if (!quiet) snd.click(); this.render();
  },
  open(overlay) { this.overlay = overlay; this.render(); },
  close() { const o = this.overlay; this.overlay = null; if (o && o.onClose) o.onClose(); this.render(); if (this.updateReady) { this.updateReady = false; warned = false; checkVersion(); } },
  toast(msg) {
    let t = document.querySelector('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast plate'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.style.opacity = '1';
    clearTimeout(this._tt); this._tt = setTimeout(() => { t.style.opacity = '0'; }, 2600);
  },
  render
};
// the screen icons are seen on (the icon editor's "Seen on")
// (a tab can name its own place: the Lab keeps the old Studio, Art and Sound names so their customizations still apply)
iconPlace(() => { if (app.overlay) return app.overlay.place || ''; const s = SECTIONS[app.ui.tab] || {}; return (s.page && s.page.place ? s.page.place(app) : s.name) || ''; });
window.__app = app; // handy for debugging in the browser console
const leave = () => { const pg = SECTIONS[app.ui.tab] && SECTIONS[app.ui.tab].page; if (pg && pg.leave) pg.leave(app); };
if (!SECTIONS[app.ui.tab]) app.ui.tab = 0;

function applySettings() {
  document.documentElement.classList.toggle('large', app.settings.textSize === 'LARGE');
  document.documentElement.classList.toggle('dots', !!app.settings.dots);
  document.documentElement.classList.toggle('still', !!app.settings.reduceMotion);   // no wobbling (app.css .breathe)
  // the color behind sprites in the Art tab (Settings › Display)
  const bg = { CHECKER: '#000 repeating-conic-gradient(#141414 0 25%,#000 0 50%) 0 0/16px 16px', BLACK: '#000', GRAY: '#5a5a5a', LIGHT: '#e8e6df', SKY: '#9dd4cf', GRASS: '#5d8a4e' }[app.settings.spriteBg] || '#000';
  document.documentElement.style.setProperty('--spritebg', bg);
  backdrop.update();   // rain and see-through panels (Settings › Background)
}

// every wobble keeps time with the clock, so a redraw doesn't restart it from white
export const breathPhase = () => `--breath-at:-${((performance.now() / 1000) % 5).toFixed(2)}s`;
function tabBar() {
  const toPush = unseenCount(); // a dot on Settings while there are changes to push (Settings › Sync)
  return `<nav class="plate tabbar" aria-label="Sections">${SECTIONS.map((s, i) => {
    // something waiting (changes to push, on Settings): the unselected tab's shape wobbles every 5 s (app.css .breathe)
    const on = i === app.ui.tab, color = on ? s.color : '#ffffff', dot = s.name === 'Settings' && toPush;
    return `<button class="tab${dot && !on ? ' breathe' : ''}" ${A(() => app.setTab(i, true))} ${on ? 'aria-current="page"' : ''} style="color:${color};--acc:${s.color};${breathPhase()}"${dot ? ` aria-label="Settings, ${toPush} to push"` : ''}>
      ${well(40, (on ? '<span class="ring" style="border-color:currentColor"></span>' : '') + solidSvg(20, 30, color, `data-solid="tab${i}" style="opacity:${on ? 1 : 0.85}"`))}
      <span class="cap" style="color:${on ? 'var(--text)' : 'var(--muted)'}">${s.name}</span></button>`;
  }).join('')}</nav>`;
}

// iOS can give a home-screen app less height than the screen (a black band). Sideways, we stretch the app
// over the whole screen height so nothing is left sitting in the top part with black under it.
function sizeApp() {
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (LANDSCAPE.matches && standalone) {
    const full = Math.max(innerHeight, Math.min(screen.width, screen.height));
    root.style.bottom = 'auto'; root.style.height = full + 'px';
  } else { root.style.bottom = ''; root.style.height = ''; }
}
function viewH() { return parseFloat(root.style.height) || innerHeight; }
let lastOverlay = null;
function render() {
  sizeApp();
  backdrop.update();   // off in full-screen tools
  resetActions();
  if (app.overlay) {
    // a redraw after a change keeps a long list where it was (only when it is still the same list)
    const sig = (e) => (e.querySelector('.cap') || {}).textContent || '';   // same first row: same list
    const kept = app.overlay === lastOverlay ? [...root.querySelectorAll('.inspector')].map(e => [e.scrollTop, sig(e)]) : [];
    lastOverlay = app.overlay;
    root.innerHTML = app.overlay.render(app);
    const restore = () => root.querySelectorAll('.inspector').forEach((e, i) => { if (kept[i] && kept[i][0] && kept[i][1] === sig(e)) e.scrollTop = kept[i][0]; });
    restore(); if (kept.length) requestAnimationFrame(restore);   // again once the layout has settled
    if (app.overlay && app.overlay.mount) app.overlay.mount(root, app);
    return;
  }
  const sec = SECTIONS[app.ui.tab], page = sec.page.render(app);
  root.innerHTML = `<div class="screen-tabs" style="--acc:${sec.color}">
    <h1 class="sr">${sec.name}</h1>
    <div class="plate emblem">${well(164, solidSvg(40, 110, sec.color, 'data-solid="hero"'))}<div class="emblem-info">${page.right}</div></div>
    ${page.body}
    ${tabBar()}
  </div>`;
  if (sec.page.mount) sec.page.mount(root, app);
  paintSolids(lastT, true);
  fitRows();
}

// The page never scrolls, and sits in the middle of the phone's screen: the gap above the top plate
// matches the gap below the tab bar. iOS can give home-screen apps less height than the screen
// (a black band at the bottom), so we centre on the whole screen when that still fits, and
// show as many list rows (1 to 4) as there is room for. The list area is the same height on every tab.
const probe = document.createElement('div'); probe.className = 'safe-probe'; document.body.appendChild(probe);
const listH = (n) => 52 + 8 + n * 64 + (n - 1) * 8;
let fitting = 0;
const LANDSCAPE = matchMedia('(orientation: landscape) and (max-height: 520px)');
function fitRows() {
  const sc = root.querySelector('.screen-tabs'), em = sc && sc.querySelector('.emblem'), tb = sc && sc.querySelector('.tabbar');
  if (!em || !tb) return;
  if (LANDSCAPE.matches) {
    // the top panel and tab bar sit beside the list, so the list can use the whole height
    const avail = viewH() - Math.max(parseFloat(getComputedStyle(probe).paddingTop) || 0, 16) - 16;
    let k = 4; while (k > 1 && listH(k) > avail) k--;
    if (k !== rows() && fitting < 3) { setRows(k); fitting++; render(); fitting--; return; }
    sc.style.paddingTop = ''; sc.style.paddingBottom = ''; sc.style.setProperty('--list-h', listH(rows()) + 'px');
    // the shape grows to fill the space above the text, up to a size that still looks right
    const info = em.querySelector('.emblem-info');
    if (info) {
      // size the shape (circle included) and space it so the gap above it equals the gap below it, down to the text
      const free = em.clientHeight - info.offsetHeight - 16, z = Math.max(0.5, Math.min(0.9, (free - 40) / 164)), g = (free - 164 * z) / 2;
      sc.style.setProperty('--hz', z.toFixed(3)); sc.style.setProperty('--hm', (g / z - 36).toFixed(1) + 'px');
    }
    return;
  }
  const gap = parseFloat(getComputedStyle(sc).rowGap) || 20, safeTop = parseFloat(getComputedStyle(probe).paddingTop) || 0;
  const minTop = safeTop + 16, minBottom = 12, fixed = em.offsetHeight + tb.offsetHeight + gap * 2;
  let n = 4; while (n > 1 && fixed + listH(n) > innerHeight - minTop - minBottom) n--;
  if (n !== rows() && fitting < 3) { setRows(n); fitting++; render(); fitting--; return; }
  const H = fixed + listH(rows());
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  const screenH = innerHeight > innerWidth ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
  const full = standalone ? Math.max(innerHeight, screenH) : innerHeight;
  let top = Math.round((full - H) / 2);
  top = Math.max(minTop, Math.min(top, innerHeight - minBottom - H));
  sc.style.setProperty('--list-h', listH(rows()) + 'px');
  sc.style.paddingTop = top + 'px'; sc.style.paddingBottom = '0px';
}
// turning the phone back upright: the controller's ring goes away (things that stay highlighted on their own do)
LANDSCAPE.addEventListener('change', (e) => {
  if (e.matches) return;
  clearAllNav(); app.ui.setRow = -1; app.saveUI();
});
// turning the phone: the new size arrives a moment after the event, so draw again once it has settled
let turnT = [];
function redraw() { setRows(4); if (!app.overlay) render(); else sizeApp(); }
addEventListener('resize', () => { redraw(); turnT.forEach(clearTimeout); turnT = [setTimeout(redraw, 250), setTimeout(redraw, 800)]; });
addEventListener('orientationchange', () => { turnT.forEach(clearTimeout); turnT = [setTimeout(redraw, 100), setTimeout(redraw, 400), setTimeout(redraw, 900)]; });

// Taps: one soft thud on touch-down. While held, the button sinks and lights up like a selected one,
// and whatever was selected next to it (same list, tab bar or tool row) steps back so only one thing is lit.
// Let go on the button and it stays lit for a beat, then acts; slide off and everything goes back.
let held = null, dimmed = [], busyTap = false;
const SELECTED = '[aria-pressed="true"],[aria-current="page"],[aria-selected="true"]';
const selectable = (el) => el.hasAttribute('aria-pressed') || el.hasAttribute('aria-selected') || el.classList.contains('tab');
function letGo() {
  if (held && !held._firing) held.classList.remove('pressed');
  held = null; dimmed.forEach(x => x.classList.remove('unsel')); dimmed = [];
}
root.addEventListener('pointerdown', (e) => {
  const el = e.target.closest('[data-a],.pbtn');
  if (!el || el.disabled || busyTap) return;
  letGo(); held = el; el.classList.add('pressed');
  iconFx.strike(el);   // its pixel icon ripples (iconFx.js)
  if (selectable(el)) {
    const BOX = '[role="tablist"],[role="toolbar"],nav,.tray,.group';
    const box = el.closest(BOX) || el.parentElement;
    dimmed = [...box.querySelectorAll(SELECTED)].filter(x => x !== el && (x.closest(BOX) || x.parentElement) === box);
    dimmed.forEach(x => x.classList.add('unsel'));
  }
  if (!el.classList.contains('pbtn')) snd.click();
});
addEventListener('pointerup', (e) => {
  if (!held || held.classList.contains('pbtn')) { letGo(); return; }
  const over = document.elementFromPoint(e.clientX, e.clientY);
  if (!over || !held.contains(over)) letGo(); // slid off: no click is coming
});
addEventListener('pointercancel', letGo);
// buttons with a picture of their own (iconEditor.js): lay it on whenever something is drawn
new MutationObserver((list) => {
  for (const m of list) for (const n of m.addedNodes) if (n.nodeType === 1 && n.isConnected) { applySlots(n); applyOrder(n); }
}).observe(root, { childList: true, subtree: true });
applySlots(root); applyOrder(root);

// Hold a button for half a second to redraw its icon and change its text. The touch that opened the editor must not also press the button.
let holdT = 0, holdAt = null, swallow = false;
const stopHold = () => { clearTimeout(holdT); holdT = 0; };
root.addEventListener('pointerdown', (e) => {
  swallow = false; stopHold();
  if (app.modal || e.target.closest('input,textarea,canvas')) return;
  // greyed-out buttons let touches through (see app.css), so also look for one under the finger
  const under = () => [...root.querySelectorAll('button:disabled svg[data-icon]')].find(s => { const r = (s.closest('button') || s).getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });
  let host = e.target.closest(HOST);
  // a button's icon (a settings row's own icons belong to its controls, so its text part opens just the text)
  const el = e.target.closest('svg[data-icon]') || (host && !host.matches('.setrow') && host.querySelector('svg[data-icon]')) || (!host && under()) || null;
  if (el) host = el.closest(HOST);
  if (!el && !(host && hasText(host))) return;
  holdAt = [e.clientX, e.clientY];
  holdT = setTimeout(() => {
    holdT = 0; swallow = true; letGo();
    snd.click();
    openIconEditor(app, el ? el.dataset.icon : null, getComputedStyle(el || host).getPropertyValue('--acc').trim() || undefined, el ? slotOf(el) : null, host);
  }, 500);
});
root.addEventListener('pointermove', (e) => { if (holdT && Math.hypot(e.clientX - holdAt[0], e.clientY - holdAt[1]) > 10) stopHold(); });
addEventListener('pointerup', () => { stopHold(); if (swallow) setTimeout(() => { swallow = false; }, 400); });
addEventListener('pointercancel', stopHold);
root.addEventListener('contextmenu', (e) => e.preventDefault());
root.addEventListener('click', (e) => { if (swallow) { e.stopPropagation(); e.preventDefault(); } }, true);
root.addEventListener('click', (e) => {
  const el = e.target.closest('[data-a]');
  if (!el || el.disabled || busyTap) return;
  const fn = getAction(+el.dataset.a); if (!fn) return;
  el.classList.add('pressed'); el._firing = true; busyTap = true;
  if (!e.detail) iconFx.strike(el);   // a controller or keyboard press (a touch already did it on pointerdown)
  setTimeout(() => {
    busyTap = false; el._firing = false;
    fn(e);
    // if the action did not redraw the screen, put the button back
    el.classList.remove('pressed'); if (held === el) letGo();
  }, 90);
});

// ---- spinning solids and controller, once a frame
let lastT = 0, lastPaint = 0;
function paintSolids(t, force) {
  if (app.overlay) return;
  if (!force && app.settings.reduceMotion) return;
  const tt = app.settings.reduceMotion ? 0.6 : t;
  const hero = root.querySelector('[data-solid="hero"]');
  if (hero) paintSolid(hero, rasterSolid(SECTIONS[app.ui.tab].solid, tt * 0.45, 0.42 + Math.sin(tt * 0.3) * 0.22, 40));
  SECTIONS.forEach((s, i) => {
    const el = root.querySelector(`[data-solid="tab${i}"]`);
    if (el) paintSolid(el, rasterSolid(s.solid, tt * (0.55 + i * 0.08) + i * 1.3, 0.45 + Math.sin(tt * 0.3 + i) * 0.15, 20));
  });
}
function frame(ms) {
  const t = ms / 1000;
  input.poll();
  if (launch.launching() || cutscene.cutscenePlaying()) { lastT = t; requestAnimationFrame(frame); return; } // the launch animation has the controller
  if (app.modal) app.modal.frame();
  else if (app.overlay) { if (app.overlay.frame) app.overlay.frame(t, app); }
  else {
    if (input.pressed('lb')) app.setTab(app.ui.tab - 1);
    else if (input.pressed('rb')) app.setTab(app.ui.tab + 1);
    else { const pg = SECTIONS[app.ui.tab].page; if (pg.pad) pg.pad(app, input); }
    if (ms - lastPaint > 50) { lastPaint = ms; paintSolids(t); }
  }
  lastT = t;
  requestAnimationFrame(frame);
}
input.onConnection(() => { if (!app.overlay) render(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); else if (!app.overlay) render(); });

// A newer version on GitHub: the app compares its own build with the version.json there, and updates itself the next time you
// come back to it. If a full-screen tool (the editor, say) is open it waits until you leave it, and says so.
let warned = false;
function checkVersion() {
  fetch('../version.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.json()).then(j => {
    if (!j.v || j.v === BUILD) { try { sessionStorage.removeItem('ha.upd'); } catch (e) {} return; }
    if (app.overlay) { app.updateReady = true; if (!warned) { warned = true; app.toast('A new version is ready. It installs when you leave this screen.'); } return; }
    let n = 0; try { n = +sessionStorage.getItem('ha.upd') || 0; sessionStorage.setItem('ha.upd', n + 1); } catch (e) {}
    if (n < 2) hardUpdate();   // (twice at most, so a slow deploy can't make it loop)
  }).catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion(); });

// A JavaScript error shows as a toast, so a bug that only happens on the phone can be seen (and screenshotted)
let lastErr = '';
function showError(msg, file, line) {
  const where = file ? ' (' + String(file).split('/').pop().split('?')[0] + (line ? ':' + line : '') + ')' : '';
  const text = 'Error: ' + (msg || 'unknown') + where;
  if (text === lastErr) return; lastErr = text; setTimeout(() => { if (lastErr === text) lastErr = ''; }, 5000);
  try { app.toast(text); } catch (e) {}
}
addEventListener('error', (e) => { if (e.error || e.message) showError(e.message || String(e.error), e.filename, e.lineno); });
addEventListener('unhandledrejection', (e) => { const r = e.reason; showError(r && r.message ? r.message : String(r)); });

iconFx.init({ enabled: () => !app.settings.reduceMotion });
backdrop.init({ settings: () => app.settings, color: () => (SECTIONS[app.ui.tab] || {}).color || '#ffffff', active: () => !app.overlay });
applySettings();
render();
games.preload(() => { if (!app.overlay) render(); });
games.listed.then(n => { if (n) { games.preload(() => { if (!app.overlay) render(); }); if (!app.overlay) render(); } });
artStore.load().then(() => { if (!app.overlay) render(); });   // sprites drawn on this phone (their dots and thumbnails)
checkVersion();
requestAnimationFrame(frame);
// the launch: the Blender cutscene (cutscene.js) or the older pixel launch (launch.js), as picked in Settings › Display › Motion
function playLaunch(preview) {
  if (app.settings.launchStyle === 'PIXELS') launch.play({ root, input, preview, tabSolids: () => SECTIONS.map((s, i) => root.querySelector(`[data-solid="tab${i}"]`)).filter(Boolean) });
  else cutscene.play({ input, preview });
}
if (launch.shouldPlay(app)) playLaunch(false);
