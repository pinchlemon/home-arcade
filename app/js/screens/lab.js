// Lab (cube): the tools of the project selected on the Shelf (projects.js says which it has).
// Crab Platformer's own editor (levels, objects, logic, art and its sprite editor), Void Wizard's Lab,
// features and settings. Every project has its Refs and the Shared refs (refs.js).
// Art, Sound and Refs open inside this tab (their own screens, art.js and soundTab.js); Back or B returns to the list.
// Controller: D-pad picks, A opens, X plays, B goes back from Art or Sound. Nothing here switches tabs: the tab bar does.
import { icon } from '../pixel.js';
import { A, esc, row, plateBtn, pager, pageOf, emptyRow, rows } from '../ui.js';
import * as games from '../games.js';
import { toolsOf, needsGame } from '../projects.js';
import { openGameEditor } from './gameEditor.js';
import art from './art.js';
import sound from './soundTab.js';
import { refsScreen, metaOf as refsMeta } from './refs.js';

const SUB = { art, sound, refs: refsScreen('game'), shared: refsScreen('shared') };
// the old screen names, so icons, text and button orders already customized there still apply
const PLACE = { art: 'Art', sound: 'Sound', refs: 'Refs', shared: 'Refs' };

const loaded = {};
function info(app, g) {
  if (!loaded[g.file]) {
    loaded[g.file] = 'loading';
    games.loadGame(g.file).then(x => { loaded[g.file] = x; if (!app.overlay) app.render(); }).catch(() => { loaded[g.file] = 'failed'; });
  }
  const x = loaded[g.file];
  if (!x || x === 'loading' || x === 'failed') return null;
  const D = games.applyOverrides(x.data, games.getEdits(g.file).overrides), sc = D.scenes || [], lab = D.lab || {};
  const done = new Set(lab.done || []), logic = Array.isArray(D.logic) ? D.logic : [];
  return { scenes: sc.length, levels: sc.filter(s => s.kind === 'level').length, objects: Object.keys(D.objects || {}).length,
    groups: (x.schema.groups || []).map(gr => gr.name.toLowerCase()), features: (x.schema.features || []).length,
    featuresOn: (x.schema.features || []).filter(f => (D.features || {})[f.id] && D.features[f.id].on).length,
    protos: (lab.prototypes || []).length, ideas: (lab.ideas || []).filter(i => !done.has(i.id)).length,
    graphs: logic.length, boxes: logic.reduce((n, l) => n + ((l && l.nodes) || []).length, 0),
    art: ((x.schema.art || {}).folders || []).reduce((n, f) => n + ((f.items || []).length), 0), sounds: ((x.schema.sound || {}).effects || []).length + ((x.schema.sound || {}).music || []).length };
}
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);

function parts(app, g, k) {
  if (!toolsOf(g).length) return [];
  const edit = (tab) => () => { app.ui.geTab = tab; app.saveUI(); openGameEditor(app, g); };
  const sub = (id) => () => { app.ui.labView = id; app.saveUI(); app.render(); };
  const dots = '…';
  const ALL = {
    lab: { icon: 'flask', name: 'Lab', meta: k ? plural(k.protos, 'prototype', 'prototypes') + ' · ' + plural(k.ideas, 'idea', 'ideas') : dots, go: edit('lab') },
    features: { icon: 'wand', name: 'Features', meta: k ? (k.features ? plural(k.features, 'feature', 'features') + ' · ' + k.featuresOn + ' on' : 'None yet') : dots, go: edit('features') },
    scene: { icon: 'scene', name: 'Levels', meta: k ? plural(k.scenes, 'scene', 'scenes') + (k.levels ? ' · ' + plural(k.levels, 'level', 'levels') : '') : dots, go: edit('scene') },
    objects: { icon: 'objects', name: 'Objects', meta: k ? plural(k.objects, 'object', 'objects') : dots, go: edit('objects') },
    logic: { icon: 'events', name: 'Logic', meta: k ? (k.graphs ? plural(k.graphs, 'graph', 'graphs') + ' · ' + plural(k.boxes, 'box', 'boxes') : 'No boxes yet') : dots, go: edit('logic') },
    art: { icon: 'sprites', name: 'Art', meta: k ? (k.art ? plural(k.art, 'picture', 'pictures') : 'No pictures yet') : dots, go: sub('art') },
    sound: { icon: 'sounds', name: 'Sound', meta: k ? (k.sounds ? plural(k.sounds, 'sound', 'sounds') : 'No sounds yet') : dots, go: sub('sound') },
    refs: { icon: 'pin', name: 'Refs', meta: refsMeta(app, 'game'), go: sub('refs') },
    shared: { icon: 'pin', name: 'Shared refs', meta: refsMeta(app, 'shared'), go: sub('shared') },
    settings: { icon: 'controller', name: 'Settings', meta: k ? (k.groups.length ? plural(k.groups.length, 'group', 'groups') + ' · ' + k.groups.slice(0, 3).join(', ') : 'None yet') : dots, go: edit('settings') }
  };
  return toolsOf(g).map(id => ({ id, tag: 'Open', ...ALL[id] }));
}
const back = (app) => { const v = app.ui.labView, p = v && SUB[v]; if (p && p.leave) p.leave(app); app.ui.labView = null; app.saveUI(); app.render(); };
// a Back button after the sub-screen's own buttons
function withBack(app, r) {
  const b = plateBtn('left', 'Lab', A(() => back(app)));
  r.right = /<div class="actions">[\s\S]*<\/div>\s*$/.test(r.right) ? r.right.replace(/<\/div>\s*$/, b + '</div>') : r.right + `<div class="actions">${b}</div>`;
  return r;
}
const subOf = (app) => { const g = games.currentGame(app), v = app.ui.labView; return v && SUB[v] && toolsOf(g).includes(v) ? SUB[v] : null; };

export default {
  place(app) { return PLACE[app.ui.labView] && subOf(app) ? PLACE[app.ui.labView] : 'Studio'; },
  render(app) {
    const g = games.currentGame(app);
    const sp = subOf(app); if (sp) return withBack(app, sp.render(app));
    if (!g) return { right: '<span class="cap acc">Lab</span><span class="title">No project</span>', body: '' };
    const all = parts(app, g, needsGame(g) ? info(app, g) : null);
    const right = `
      <span class="cap acc">Lab</span>
      <span class="title clamp2" data-of="${esc(g.name)}" data-f="title">${esc(g.name)}</span>
      <span class="sub clamp2" style="white-space:normal">${esc(all.length ? games.editLine(g) : 'No tools yet')}</span>
      <div class="actions">
        ${plateBtn('play', 'Play', A(() => games.launch(g)))}
      </div>`;
    if (!all.length) return { right, body: `<div class="group">${emptyRow('flask', 'No tools yet')}</div>` };
    const sel = Math.max(0, Math.min(all.length - 1, app.ui.labSel | 0)), pg = pageOf(all, Math.floor(sel / rows()));
    const pick = (i) => { app.ui.labSel = i; app.saveUI(); app.render(); };
    const rowHtml = pg.slice.map((x, j) => {
      const i = pg.p * rows() + j, on = i === sel;
      return row({ art: icon(x.icon, on ? 'var(--acc)' : '#e4e2dc'), artOff: icon(x.icon, '#e4e2dc'), name: x.name, meta: x.meta, tag: on ? x.tag : '', selected: on,
        act: A(() => (on ? x.go() : pick(i))) });
    }).join('');
    const body = `<div class="group">
      <div class="plate bar">
        ${pager('Tools ' + pg.range, A(() => pick(Math.max(0, pg.p - 1) * rows())), A(() => pick(Math.min(pg.pages - 1, pg.p + 1) * rows())))}
      </div>
      ${rowHtml}
    </div>`;
    return { right, body };
  },
  mount(root, app) { const sp = subOf(app); if (sp && sp.mount) sp.mount(root, app); },
  leave(app) { const sp = subOf(app); if (sp && sp.leave) sp.leave(app); },
  pad(app, input) {
    const g = games.currentGame(app); if (!g) return;
    const sp = subOf(app);
    if (sp) { if (input.pressed('b')) { if (!(sp.back && sp.back(app))) back(app); } else if (sp.pad) sp.pad(app, input); return; }
    const all = parts(app, g, needsGame(g) ? info(app, g) : null), i = app.ui.labSel | 0;
    const pick = (n) => { app.ui.labSel = Math.max(0, Math.min(all.length - 1, n)); app.saveUI(); app.render(); };
    if (input.pressed('down')) pick(i + 1);
    else if (input.pressed('up')) pick(i - 1);
    else if (input.pressed('a') && all.length) all[Math.min(i, all.length - 1)].go();
    else if (input.pressed('x') || input.pressed('start')) games.launch(g);
  }
};
