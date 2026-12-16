// Ideas (tetrahedron): ideas for Hedron itself, general ones, and one section for each project on the Shelf.
// Most live as open GitHub issues with a label idea:<section> (idea:general, idea:hedron, idea:<folder>), so the
// Claude widget on the Home Screen, GitHub itself and Claude Code sessions see the same list. Read without a token;
// adding, changing and deleting through the API need the token from Settings (without one, New opens GitHub's form).
// The list is kept on the phone (localStorage ha.ideas) so it shows offline.
// Void Wizard's Lab ideas (game.json lab.ideas) show only in the Void Wizard section, and new ones made there go to its Lab.
// One bar: the folder (arrows), the page (tap it, or swipe the list) and Delete / New. The folder follows the Shelf's game.
// Controller: D-pad up/down picks, left/right changes folder, A asks Claude, X adds an idea.
import { A, esc, row, digits, plateBtn, iconBtn, pageOf, emptyRow, rows } from '../ui.js';
import * as games from '../games.js';
import { toolsOf } from '../projects.js';
import { askLine } from '../refs.js';

const sections = () => [{ key: 'all', name: 'All' }, { key: 'general', name: 'General' }, { key: 'hedron', name: 'Hedron' },
  ...games.CODE_GAMES.map(g => ({ key: g.file, name: g.name, g }))];
const nameOf = (key) => (sections().find(s => s.key === key) || { name: key }).name;

// ---------------------------------------------------------------- GitHub issues
const KEY = 'ha.ideas';
const readCache = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { at: 0, list: [] }; } catch (e) { return { at: 0, list: [] }; } };
const writeCache = (c) => { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {} };
let busy = false, failed = 0;
async function api(app, path, body, method) {
  const st = app.settings, headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  if (st.token) headers.Authorization = 'Bearer ' + st.token;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(`https://api.github.com/repos/${st.repo}/${path}`, { method: method || (body ? 'POST' : 'GET'), headers, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
  if (!res.ok) { let m = String(res.status); try { m = (await res.json()).message || m; } catch (e) {} throw new Error(res.status === 401 ? 'GitHub did not accept the token' : m); }
  return res.status === 204 ? null : res.json();
}
const fromIssue = (x) => {
  const l = (x.labels || []).map(l => (typeof l === 'string' ? l : l.name)).find(n => /^idea:/.test(n || ''));
  return l && !x.pull_request ? { n: x.number, text: String(x.title || '').trim(), key: l.slice(5), made: Date.parse(x.created_at) || 0, url: x.html_url } : null;
};
function refresh(app, force) {
  const c = readCache();
  if (busy || (!force && Date.now() - c.at < 60000) || (!force && failed && Date.now() - failed < 60000) || !navigator.onLine) return;
  busy = true;
  api(app, 'issues?state=open&per_page=100&sort=created&direction=desc')
    .then(list => { writeCache({ at: Date.now(), list: list.map(fromIssue).filter(Boolean) }); failed = 0; })
    .catch(() => { failed = Date.now(); })
    .finally(() => { busy = false; if (!app.overlay) app.render(); });
}

// ---------------------------------------------------------------- Void Wizard's Lab ideas
const loaded = {};
const labGames = () => games.CODE_GAMES.filter(g => toolsOf(g).includes('lab'));
function data(app, g) {
  if (!loaded[g.file]) {
    loaded[g.file] = 'loading';
    games.loadGame(g.file).then(x => { loaded[g.file] = x; if (!app.overlay) app.render(); }).catch(() => { loaded[g.file] = 'failed'; });
  }
  const x = loaded[g.file];
  return x && x !== 'loading' && x !== 'failed' ? games.applyOverrides(x.data, games.getEdits(g.file).overrides) : null;
}
const labIdeas = (D) => { const l = games.getPath(D, 'lab.ideas'), done = new Set(games.getPath(D, 'lab.done') || []); return Array.isArray(l) ? l.filter(x => !done.has(x.id)) : []; };
function setLab(app, g, fn) { const D = data(app, g); if (!D) return; const l = structuredClone(labIdeas(D)); fn(l); games.setValue(g.file, 'lab.ideas', l); app.render(); }

// ---------------------------------------------------------------- the list of the chosen section
const current = (app) => { const S = sections(); return S[Math.max(0, Math.min(S.length - 1, app.ui.ideaSec | 0))]; };
// the folder follows the game picked on the Shelf: when that changes, Ideas opens on its folder
function follow(app) {
  const g = games.currentGame(app); if (!g || app.ui.ideaFor === g.file) return;
  const i = sections().findIndex(x => x.key === g.file);
  app.ui.ideaFor = g.file; if (i >= 0) { app.ui.ideaSec = i; app.ui.ideaSel = 0; } app.saveUI();
}
function all(app) {
  const sec = current(app), out = [];
  for (const g of labGames()) if (sec.key === 'all' || sec.key === g.file) { const D = data(app, g); if (D) labIdeas(D).forEach((it, i) => out.push({ lab: true, g, it, i, text: it.text, key: g.file, made: it.made || 0 })); }
  for (const x of readCache().list) if (sec.key === 'all' || sec.key === x.key) out.push({ ...x });
  return out.sort((a, b) => b.made - a.made);
}
const token = (app) => !!app.settings.token;
const formUrl = (app, key, text) => `https://github.com/${app.settings.repo}/issues/new?labels=${encodeURIComponent('idea:' + key)}&title=${encodeURIComponent(text || '')}`;

function add(app) {
  const sec = current(app), key = sec.key === 'all' ? 'general' : sec.key, lab = labGames().find(g => g.file === key);
  const t = prompt('Idea for ' + nameOf(key), ''); if (!t || !t.trim()) return;
  const text = t.trim().slice(0, 600);
  if (lab) { setLab(app, lab, l => l.unshift({ id: 'i' + Date.now().toString(36), text, made: Date.now() })); }
  else if (!token(app)) { window.open(formUrl(app, key, text), '_blank'); return; }
  else {
    const c = readCache(), temp = { n: 0, text, key, made: Date.now(), url: '' };
    c.list.unshift(temp); writeCache(c);
    api(app, 'issues', { title: text, labels: ['idea:' + key] })
      .then(x => { const c2 = readCache(), i = c2.list.findIndex(y => y.n === 0 && y.text === text); if (i >= 0) c2.list[i] = fromIssue(x) || c2.list[i]; writeCache(c2); app.toast('Saved'); })
      .catch(e => { const c2 = readCache(); c2.list = c2.list.filter(y => y !== temp && !(y.n === 0 && y.text === text)); writeCache(c2); app.toast(navigator.onLine ? e.message : 'Offline'); })
      .finally(() => { if (!app.overlay) app.render(); });
  }
  app.ui.ideaSel = 0; app.saveUI(); app.render();
}
function edit(app, x, fn, patch, done) {
  if (x.lab) { setLab(app, x.g, fn); return; }
  if (!x.n) return;
  if (!token(app)) { app.toast('Add a GitHub token in Settings'); return; }
  api(app, 'issues/' + x.n, patch, 'PATCH').then(() => { const c = readCache(); const i = c.list.findIndex(y => y.n === x.n); if (i >= 0) done(c.list, i); writeCache(c); if (!app.overlay) app.render(); })
    .catch(e => app.toast(navigator.onLine ? e.message : 'Offline'));
}
function change(app, x) { const t = prompt('Idea', x.text); if (t === null || !t.trim()) return; const v = t.trim().slice(0, 600); edit(app, x, l => { l[x.i].text = v; }, { title: v }, (l, i) => { l[i].text = v; }); }
function remove(app, x) { if (confirm('Delete this idea?')) edit(app, x, l => l.splice(x.i, 1), { state: 'closed', state_reason: 'not_planned' }, (l, i) => l.splice(i, 1)); }
function ask(app, x) {
  const name = nameOf(x.key);
  let req;
  if (x.lab) {
    const D = data(app, x.g);
    req = `Hedron Lab idea for ${name} (repo pinchlemon/home-arcade, folder ${x.g.file}).\n` +
      `Read CLAUDE.md and engine/features.md (the Lab part), then build this as new Lab toys on the right shelf (or a new shelf), and open a PR:\n\n${x.text}\n\n` +
      'Shelves it has now: ' + ((games.getPath(D, 'lab.shelves') || []).join(', ') || 'none') + '\n' + 'Its id is ' + x.it.id + ': once built, remove it from lab.ideas and add the id to lab.done.\n' + askLine(x.g.file);
  } else {
    const where = x.key === 'hedron' ? 'the Hedron app (app/)' : x.key === 'general' ? 'Hedron (repo pinchlemon/home-arcade)' : `${name} (folder ${x.key})`;
    req = `Hedron idea for ${where}, repo pinchlemon/home-arcade.\nRead CLAUDE.md, then build this and open a PR:\n\n${x.text}\n\n` +
      (x.n ? `It is GitHub issue #${x.n}: close it from the PR ("Closes #${x.n}").\n` : '') + (games.CODE_GAMES.some(g => g.file === x.key) ? askLine(x.key) : '');
  }
  const copy = () => (navigator.clipboard ? navigator.clipboard.writeText(req) : Promise.reject()).then(() => app.toast('Copied')).catch(() => prompt('Copy this and paste it to Claude:', req));
  if (navigator.share) navigator.share({ title: 'Idea for ' + name, text: req }).catch(e => { if (!e || e.name !== 'AbortError') copy(); });
  else copy();
}
function select(app, i) { const n = all(app).length; app.ui.ideaSel = Math.max(0, Math.min(n - 1, i)); app.saveUI(); app.render(); }
function section(app, d) { const n = sections().length; app.ui.ideaSec = ((app.ui.ideaSec | 0) + d + n) % n; app.ui.ideaSel = 0; app.saveUI(); app.render(); }

export default {
  render(app) {
    refresh(app); follow(app);
    const sec = current(app), L = all(app), si = Math.max(0, Math.min(L.length - 1, app.ui.ideaSel | 0)), x = L[si];
    const right = x ? `
      <span class="cap acc">Idea · ${String(si + 1).padStart(2, '0')}/${String(L.length).padStart(2, '0')}</span>
      <span class="title clamp2">${esc(x.text)}</span>
      <span class="sub ell">${esc(nameOf(x.key))}${x.n ? ' · #' + x.n : ''}</span>
      <div class="actions">
        ${plateBtn('wand', 'Ask Claude', A(() => ask(app, x)))}
        ${plateBtn('rename', 'Change', A(() => change(app, x)))}
      </div>` : `<span class="cap acc">${esc(sec.name)}</span><span class="title clamp2">No ideas</span>
      <div class="actions">${plateBtn('plus', 'New idea', A(() => add(app)))}</div>`;
    const pg = pageOf(L, Math.floor(si / rows()));
    const rowHtml = pg.slice.map((y, j) => {
      const i = pg.p * rows() + j, on = i === si;
      return row({ art: digits(i + 1, on ? 'var(--acc)' : 'var(--muted)'), artOff: digits(i + 1, 'var(--muted)'), name: y.text, meta: nameOf(y.key) + (y.n === 0 ? ' · saving' : ''),
        tag: on ? 'Ask' : '', selected: on, act: A(() => (on ? ask(app, y) : select(app, i))) });
    }).join('');
    const body = `<div class="group">
      <div class="plate bar">
        <div style="display:flex;align-items:center;gap:2px;min-width:0;flex:1">${iconBtn('left', A(() => section(app, -1)), { color: '#fff', label: 'Previous folder' })}<span class="cap acc ell" style="flex:1;min-width:0;text-align:center">${esc(sec.name)}</span>${iconBtn('right', A(() => section(app, 1)), { color: '#fff', label: 'Next folder' })}</div>
        <span style="display:flex;align-items:center;gap:4px;flex:none">${pg.pages > 1 ? `<button class="cap" style="padding:0 6px;min-height:44px;color:var(--muted)" ${A(() => select(app, ((pg.p + 1) % pg.pages) * rows()))} aria-label="Next page">${esc(pg.range.replace(/ /g, ''))}</button>` : ''}${x ? iconBtn('trash', A(() => remove(app, x)), { label: 'Delete this idea' }) : ''}${iconBtn('plus', A(() => add(app)), { label: 'New idea' })}</span>
      </div>
      <div class="idea-list" style="display:contents">${rowHtml || emptyRow('wand', 'No ideas')}</div>
    </div>`;
    return { right, body };
  },
  mount(root, app) {
    const grp = root.querySelector('.group'); if (!grp) return;
    let y0 = null;
    grp.addEventListener('touchstart', e => { y0 = e.touches.length === 1 ? e.touches[0].clientY : null; }, { passive: true });
    grp.addEventListener('touchend', e => {
      if (y0 === null) return; const dy = e.changedTouches[0].clientY - y0; y0 = null;
      if (Math.abs(dy) < 50) return;
      const n = all(app).length, per = rows(), p = Math.floor((app.ui.ideaSel | 0) / per), pages = Math.max(1, Math.ceil(n / per));
      const q = Math.max(0, Math.min(pages - 1, p + (dy < 0 ? 1 : -1))); if (q !== p) select(app, q * per);
    }, { passive: true });
  },
  pad(app, input) {
    const L = all(app), i = app.ui.ideaSel | 0;
    if (input.pressed('down')) select(app, i + 1);
    else if (input.pressed('up')) select(app, i - 1);
    else if (input.pressed('right')) section(app, 1);
    else if (input.pressed('left')) section(app, -1);
    else if (input.pressed('a') && L[i]) ask(app, L[i]);
    else if (input.pressed('x')) add(app);
  }
};
