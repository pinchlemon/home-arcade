// Studio (icosahedron): the style sandbox (folder sketchbook/, once called the Sketchbook), apart from the games.
// Lists its studies (sketchbook/studies.json); tap one to select it, tap again (or Open) to play it there.
// Its customization place is 'Sketchbook', so it doesn't share keys with the Lab, which keeps the old Studio editor's name.
// Controller: D-pad picks, A opens the study.
import { icon } from '../pixel.js';
import { A, esc, row, pager, plateBtn, pageOf, emptyRow, rows } from '../ui.js';

let studies = null;   // [{ id, name, looks }] once loaded
function load(app) {
  if (studies) return studies;
  studies = [];
  fetch('../sketchbook/studies.json').then(r => r.json()).then(j => Promise.all((j.studies || []).map(s =>
    fetch('../sketchbook/studies/' + s.file).then(r => r.text()).then(t => {
      const name = (t.match(/name:\s*'([^']+)'/) || [])[1];
      return { id: s.id, name: name || s.id.replace(/-/g, ' ').replace(/^./, c => c.toUpperCase()), looks: Math.max(0, (t.match(/\{\s*name:/g) || []).length) };
    }).catch(() => ({ id: s.id, name: s.id, looks: 0 }))))).then(l => { studies = l; if (!app.overlay) app.render(); }).catch(() => {});
  return studies;
}
// open the Sketchbook (on one study); it comes back here with its own Back button
export function openSketchbook(id) {
  try { sessionStorage.setItem('ha.return', 'app/'); sessionStorage.setItem('ha.pad', [...(navigator.getGamepads ? navigator.getGamepads() : [])].some(x => x && x.connected) ? '1' : '0'); } catch (e) {}
  location.href = '../sketchbook/' + (id ? '?study=' + encodeURIComponent(id) : '');
}
function select(app, i) {
  const all = load(app); app.ui.sketchSel = Math.max(0, Math.min(all.length - 1, i)); app.saveUI(); app.render();
}

export default {
  place() { return 'Sketchbook'; },
  render(app) {
    const all = load(app), si = Math.max(0, Math.min(all.length - 1, app.ui.sketchSel | 0)), it = all[si];
    const right = `
      <span class="cap acc">Studio${all.length ? ' · ' + String(si + 1).padStart(2, '0') + '/' + String(all.length).padStart(2, '0') : ''}</span>
      <span class="title clamp2" data-of="${esc(it ? it.name : 'Studio')}" data-f="title">${esc(it ? it.name : 'Studio')}</span>
      <span class="sub clamp2" style="white-space:normal">${it ? (it.looks ? it.looks + (it.looks === 1 ? ' look' : ' looks') + ' · ' : '') + 'a playable study' : 'Style sandbox'}</span>
      <div class="actions">
        ${plateBtn('play', 'Open', A(() => openSketchbook(it && it.id)))}
      </div>`;
    const pg = pageOf(all, Math.floor(si / rows()));
    const rowHtml = pg.slice.map((x, j) => {
      const i = pg.p * rows() + j, on = i === si;
      return row({ art: icon('books', on ? 'var(--acc)' : '#e4e2dc'), artOff: icon('books', '#e4e2dc'), name: x.name, meta: x.looks ? x.looks + (x.looks === 1 ? ' look' : ' looks') : 'Study',
        tag: on ? 'Open' : '', selected: on, act: A(() => (on ? openSketchbook(x.id) : select(app, i))) });
    }).join('');
    const body = `<div class="group">
      <div class="plate bar">
        ${pager('Studies ' + pg.range, A(() => select(app, Math.max(0, pg.p - 1) * rows())), A(() => select(app, Math.min(pg.pages - 1, pg.p + 1) * rows())))}
      </div>
      ${rowHtml || emptyRow('books', 'Loading the studies…')}
    </div>`;
    return { right, body };
  },
  pad(app, input) {
    const all = load(app), i = app.ui.sketchSel | 0;
    if (input.pressed('down')) select(app, i + 1);
    else if (input.pressed('up')) select(app, i - 1);
    else if (input.pressed('right')) select(app, i + rows());
    else if (input.pressed('left')) select(app, i - rows());
    else if ((input.pressed('a') || input.pressed('start')) && all[i]) openSketchbook(all[i].id);
  }
};
