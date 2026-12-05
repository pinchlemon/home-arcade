// Ideas (octahedron): the Lab ideas of every project that has a Lab (game.json lab.ideas), in one list.
// Add one, change it, delete it, or Ask Claude to build it (shares a request to paste into a Claude Code session).
// Ideas are kept on the phone like any setting and pushed from Settings › Sync; built ones (lab.done) drop off.
// Controller: D-pad picks, A asks Claude, X adds an idea.
import { A, esc, row, digits, pager, plateBtn, iconBtn, bareBtn, pageOf, emptyRow, rows } from '../ui.js';
import * as games from '../games.js';
import { toolsOf } from '../projects.js';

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
const ideasOf = (D) => { const l = games.getPath(D, 'lab.ideas'), done = new Set(games.getPath(D, 'lab.done') || []); return Array.isArray(l) ? l.filter(x => !done.has(x.id)) : []; };
// every idea, newest project order first: [{ g, it, i }] (i: its place in that game's list)
function all(app) { return labGames().flatMap(g => { const D = data(app, g); return D ? ideasOf(D).map((it, i) => ({ g, it, i })) : []; }); }
function setIdeas(app, g, fn) { const D = data(app, g); if (!D) return; const l = structuredClone(ideasOf(D)); fn(l); games.setValue(g.file, 'lab.ideas', l); app.render(); }

function add(app) {
  const gs = labGames(); if (!gs.length) return;
  const cur = games.currentGame(app), g = gs.includes(cur) ? cur : gs[0];
  const t = prompt('Your idea for ' + g.name + ':', ''); if (!t || !t.trim()) return;
  setIdeas(app, g, l => l.unshift({ id: 'i' + Date.now().toString(36), text: t.trim().slice(0, 600), made: Date.now() }));
  app.ui.ideaSel = 0; app.saveUI(); app.render();
}
function change(app, x) { const t = prompt('Your idea:', x.it.text); if (t !== null && t.trim()) setIdeas(app, x.g, l => { l[x.i].text = t.trim().slice(0, 600); }); }
function remove(app, x) { if (confirm('Delete this idea?')) setIdeas(app, x.g, l => l.splice(x.i, 1)); }
function ask(app, x) {
  const D = data(app, x.g), folder = x.g.file;
  const req = `Hedron Lab idea for ${x.g.name} (repo pinchlemon/home-arcade, folder ${folder}).\n` +
    `Read CLAUDE.md and engine/features.md (the Lab part), then build this as new Lab toys on the right shelf (or a new shelf), and open a PR:\n\n${x.it.text.trim()}\n\n` +
    'Shelves it has now: ' + ((games.getPath(D, 'lab.shelves') || []).join(', ') || 'none') + '\n' + 'Its id is ' + x.it.id + ': once built, remove it from lab.ideas and add the id to lab.done.\n';
  const copy = () => (navigator.clipboard ? navigator.clipboard.writeText(req) : Promise.reject()).then(() => app.toast('Copied: paste it to Claude')).catch(() => prompt('Copy this and paste it to Claude:', req));
  if (navigator.share) navigator.share({ title: 'Lab idea for ' + x.g.name, text: req }).catch(e => { if (!e || e.name !== 'AbortError') copy(); });
  else copy();
}
function select(app, i) { const n = all(app).length; app.ui.ideaSel = Math.max(0, Math.min(n - 1, i)); app.saveUI(); app.render(); }

export default {
  render(app) {
    const L = all(app), si = Math.max(0, Math.min(L.length - 1, app.ui.ideaSel | 0)), x = L[si];
    const right = x ? `
      <span class="cap acc">Idea · ${String(si + 1).padStart(2, '0')}/${String(L.length).padStart(2, '0')}</span>
      <span class="title clamp2">${esc(x.it.text)}</span>
      <span class="sub ell">${esc(x.g.name)}</span>
      <div class="actions">
        ${plateBtn('wand', 'Ask Claude', A(() => ask(app, x)))}
        ${plateBtn('rename', 'Change', A(() => change(app, x)))}
      </div>` : `<span class="cap acc">Ideas</span><span class="title clamp2">No ideas yet</span><span class="sub" style="white-space:normal">Mechanics and looks to try, from every project's Lab</span>
      <div class="actions">${plateBtn('plus', 'New idea', A(() => add(app)))}</div>`;
    const pg = pageOf(L, Math.floor(si / rows()));
    const rowHtml = pg.slice.map((y, j) => {
      const i = pg.p * rows() + j, on = i === si;
      return row({ art: digits(i + 1, on ? 'var(--acc)' : 'var(--muted)'), artOff: digits(i + 1, 'var(--muted)'), name: y.it.text, meta: y.g.name,
        tag: on ? 'Ask' : '', selected: on, act: A(() => (on ? ask(app, y) : select(app, i))) });
    }).join('');
    const body = `<div class="group">
      <div class="plate bar">
        ${pager('Ideas ' + pg.range, A(() => select(app, Math.max(0, pg.p - 1) * rows())), A(() => select(app, Math.min(pg.pages - 1, pg.p + 1) * rows())))}
        <span style="display:flex;align-items:center;gap:4px">${x ? iconBtn('trash', A(() => remove(app, x)), { label: 'Delete this idea' }) : ''}${bareBtn('plus', 'New', A(() => add(app)))}</span>
      </div>
      ${rowHtml || emptyRow('wand', labGames().length ? 'No ideas waiting. Add one with New, or from a game\'s Lab.' : 'No project has a Lab yet.')}
    </div>`;
    return { right, body };
  },
  pad(app, input) {
    const L = all(app), i = app.ui.ideaSel | 0;
    if (input.pressed('down')) select(app, i + 1);
    else if (input.pressed('up')) select(app, i - 1);
    else if (input.pressed('right')) select(app, i + rows());
    else if (input.pressed('left')) select(app, i - rows());
    else if (input.pressed('a') && L[i]) ask(app, L[i]);
    else if (input.pressed('x')) add(app);
  }
};
