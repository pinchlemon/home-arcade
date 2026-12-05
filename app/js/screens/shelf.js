// Shelf (dodecahedron): every project. The one you select here is the one the Lab tab opens.
// Controller: D-pad picks, A plays, X opens its Lab.
import { A, esc, row, digits, pager, plateBtn, pageOf, rows } from '../ui.js';
import { CODE_GAMES, launch } from '../games.js';
import { toolsOf, hasLab } from '../projects.js';

const LAB_TAB = 1;
const list = () => CODE_GAMES;
function select(app, i) {
  const all = list();
  app.ui.sel = Math.max(0, Math.min(all.length - 1, i));
  app.ui.page = Math.floor(app.ui.sel / rows()); app.ui.labView = null; app.ui.labSel = 0;
  app.saveUI(); app.render();
}
const openLab = (app) => app.setTab(LAB_TAB);
const line = (g) => (hasLab(g) ? toolsOf(g).length + ' tools in its Lab' : 'No Lab yet');

export default {
  render(app) {
    const all = list();
    if (app.ui.sel >= all.length) app.ui.sel = 0;
    const sel = all[app.ui.sel] || all[0], pg = pageOf(all, app.ui.page ?? Math.floor(app.ui.sel / rows()));
    const right = `
      <span class="cap acc">Selected · ${String(app.ui.sel + 1).padStart(2, '0')}/${String(all.length).padStart(2, '0')}</span>
      <span class="title clamp2" data-of="${esc(sel.name)}" data-f="title">${esc(sel.name)}</span>
      <span class="sub clamp2" style="white-space:normal">${esc(sel.kind)}<span class="dsep">${esc(line(sel))}</span></span>
      <div class="actions">
        ${plateBtn('play', 'Play', A(() => launch(sel)))}
        ${plateBtn('flask', 'Lab', A(() => openLab(app)))}
      </div>`;
    const rowHtml = pg.slice.map((g, j) => {
      const i = pg.p * rows() + j, on = i === app.ui.sel;
      return row({ art: digits(i + 1, on ? 'var(--acc)' : 'var(--muted)'), artOff: digits(i + 1, 'var(--muted)'), name: g.name, meta: g.kind + ' · ' + g.size,
        tag: on ? 'Play' : hasLab(g) ? 'Lab' : '', selected: on, tagColor: on || hasLab(g) ? 'var(--acc)' : 'var(--muted)',
        act: A(() => (on ? launch(g) : select(app, i))) });
    }).join('');
    const body = `<div class="group">
      <div class="plate bar">
        ${pager('Projects ' + pg.range, A(() => { app.ui.page = Math.max(0, pg.p - 1); app.saveUI(); app.render(); }), A(() => { app.ui.page = Math.min(pg.pages - 1, pg.p + 1); app.saveUI(); app.render(); }))}
      </div>
      ${rowHtml}
    </div>`;
    return { right, body };
  },
  pad(app, input) {
    const all = list();
    if (input.pressed('down')) select(app, app.ui.sel + 1);
    else if (input.pressed('up')) select(app, app.ui.sel - 1);
    else if (input.pressed('right')) select(app, app.ui.sel + rows());
    else if (input.pressed('left')) select(app, app.ui.sel - rows());
    else if (input.pressed('a') || input.pressed('start')) launch(all[app.ui.sel]);
    else if (input.pressed('x')) openLab(app);
  }
};
