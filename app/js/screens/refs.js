// Refs: a project's references (pictures, GIFs, videos, PDFs, links) in folders, each with a note; and the shared board
// every project uses. Opens inside the Lab tab (lab.js), like Art. refs.js keeps the list and pushes it with Sync.
// Two levels: the folders, then a folder's refs. Controller: D-pad picks, A opens, X edits a ref, Y deletes (after asking),
// B goes back to the folders, then to the Lab's list.
import { well, icon } from '../pixel.js';
import { A, esc, row, pager, plateBtn, iconBtn, pageOf, emptyRow, rows, stepper } from '../ui.js';
import * as games from '../games.js';
import * as input from '../input.js';
import { makeNav, padFrame } from '../padnav.js';
import * as R from '../refs.js';

R.tidy().catch(() => {});

const GREEN = '#7dff6a';   // the Lab's colour
const KIND = { image: 'Image', video: 'Video', pdf: 'PDF', file: 'File', link: 'Link' };
const KIND_ICON = { image: 'sprites', video: 'play', pdf: 'books', file: 'folder', link: 'link' };
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
const kb = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } };
const kindOf = (it) => (R.sortOf(it) === 'image' && /gif/i.test(it.type + (it.file || '')) ? 'GIF' : KIND[R.sortOf(it)]);
const facts = (it) => it.kind === 'link' ? host(it.url) : kindOf(it) + (it.size ? ' · ' + kb(it.size) : '');

// the board this screen shows: the project's own, or the shared one
function board(app, kind) {
  const g = games.currentGame(app);
  return kind === 'shared' ? { b: R.SHARED, cap: 'Shared refs', name: 'Shared refs' } : { b: g.file, cap: 'Refs', name: g.name };
}
function ui(app, b) { app.ui.refs = app.ui.refs || {}; return app.ui.refs[b] || (app.ui.refs[b] = { folder: null, f: 0, i: 0 }); }
const rer = (app) => () => { if (!app.overlay) app.render(); };

// counts for the Lab's list
export function metaOf(app, kind) {
  const { b } = board(app, kind), d = R.view(b, rer(app));
  if (!d) return '…';
  const n = d.items.length, wait = R.pendingCount(b) ? ' · not pushed' : '';
  return (n ? plural(n, 'ref', 'refs') + ' · ' + plural(d.folders.length, 'folder', 'folders') : kind === 'shared' ? 'All projects · none yet' : 'None yet') + wait;
}

function state(app, kind) {
  const B = board(app, kind), d = R.view(B.b, rer(app)), u = ui(app, B.b);
  if (!d) return { B, u };
  const fi = Math.max(0, Math.min(d.folders.length - 1, u.f | 0)), folder = u.folder && d.folders.find(f => f.id === u.folder);
  const items = folder ? d.items.filter(it => it.folder === folder.id) : [];
  const ii = Math.max(0, Math.min(items.length - 1, u.i | 0));
  return { B, u, d, fi, folder, items, ii, it: items[ii] };
}
const save = (app) => { app.saveUI(); app.render(); };

function thumb(b, it, on, app) {
  const s = R.sortOf(it);
  if (s === 'image') {
    const url = R.urlOf(b, it, rer(app));
    if (url) return `<span class="thumbbg"><span class="refthumb" style="background-image:url('${esc(url)}')"></span></span>`;
  }
  return icon(KIND_ICON[s], on ? 'var(--acc)' : '#e4e2dc');
}

function openItem(app, s, it) {
  const k = R.sortOf(it);
  if (k === 'link') { window.open(it.url, '_blank', 'noopener'); return; }
  if (k === 'image' || k === 'video') { openViewer(app, s.B, it); return; }
  const url = R.urlOf(s.B.b, it); if (url) window.open(url, '_blank', 'noopener');
}

export function refsScreen(kind) {
  return {
    render(app) {
      const s = state(app, kind), { B } = s;
      if (!s.d) return { right: `<span class="cap acc">${esc(B.cap)}</span><span class="title clamp2">${esc(B.name)}</span><span class="sub">Loading…</span>`, body: `<div class="group">${emptyRow('pin', 'Loading…')}</div>` };
      const per = rows();
      if (!s.folder) {   // the folders
        const F = s.d.folders, f = F[s.fi], n = s.d.items.filter(it => it.folder === f.id), links = n.filter(it => it.kind === 'link').length;
        const pg = pageOf(F, Math.floor(s.fi / per));
        const pick = (i) => { s.u.f = Math.max(0, Math.min(F.length - 1, i)); save(app); };
        const open = (x) => { s.u.folder = x.id; s.u.i = 0; save(app); };
        const right = `
          <span class="cap acc ell">${esc(B.cap)}${kind === 'shared' ? '' : ' · ' + esc(B.name)}</span>
          <span class="title clamp2">${esc(f.name)}</span>
          <span class="sub clamp2" style="white-space:normal">${esc((n.length ? plural(n.length, 'ref', 'refs') + (links ? ' · ' + plural(links, 'link', 'links') : '') : 'Empty') + (R.pendingCount(B.b) ? ' · not pushed' : ''))}</span>
          <div class="actions">
            ${plateBtn('folder', 'Open', A(() => open(f)))}
            ${plateBtn('rename', 'Rename', A(() => { const v = prompt('Folder name', f.name); if (v && v.trim()) { R.renameFolder(B.b, f.id, v.trim(), boardName(app, kind)); app.render(); } }))}
            ${plateBtn('trash', 'Delete', A(() => delFolder(app, kind, s)))}
          </div>`;
        const rowHtml = pg.slice.map((x, j) => {
          const i = pg.p * per + j, on = i === s.fi, c = s.d.items.filter(it => it.folder === x.id).length;
          return row({ art: icon('folder', on ? 'var(--acc)' : '#e4e2dc'), artOff: icon('folder', '#e4e2dc'), name: x.name, meta: c ? plural(c, 'ref', 'refs') : 'Empty', tag: on ? 'Open' : '', selected: on, act: A(() => (on ? open(x) : pick(i))) });
        }).join('');
        const body = `<div class="group">
          <div class="plate bar">
            ${pager('Folders ' + pg.range, A(() => pick(Math.max(0, pg.p - 1) * per)), A(() => pick(Math.min(pg.pages - 1, pg.p + 1) * per)))}
            <span style="display:flex;gap:2px">${iconBtn('folderPlus', A(() => newFolder(app, kind)), { color: '#fff', label: 'New folder' })}</span>
          </div>
          ${rowHtml}
        </div>`;
        return { right, body };
      }
      // a folder's refs
      const { folder, items, ii, it } = s, pg = pageOf(items, Math.floor(ii / per));
      const pick = (i) => { s.u.i = Math.max(0, Math.min(items.length - 1, i)); save(app); };
      const right = it ? `
        <span class="cap acc ell">${esc(folder.name)}</span>
        <span class="title clamp2">${esc(it.name)}</span>
        <span class="sub clamp2" style="white-space:normal">${esc(facts(it))}${it.note ? `<span class="dsep">${esc(it.note)}</span>` : ''}</span>
        <div class="actions">
          ${plateBtn(it.kind === 'link' ? 'out' : 'select', it.kind === 'link' ? 'Visit' : 'View', A(() => openItem(app, s, it)))}
          ${plateBtn('edit', 'Edit', A(() => openEdit(app, kind, it)))}
          ${plateBtn('trash', 'Delete', A(() => delItem(app, kind, s, it)))}
        </div>` : `<span class="cap acc ell">${esc(B.cap)}</span><span class="title clamp2">${esc(folder.name)}</span><span class="sub">Empty</span>
        <div class="actions">${plateBtn('plus', 'Add', A(() => openEdit(app, kind, null)))}</div>`;
      const rowHtml = pg.slice.map((x, j) => {
        const i = pg.p * per + j, on = i === ii;
        return row({ art: thumb(B.b, x, on, app), artOff: R.sortOf(x) === 'image' ? null : icon(KIND_ICON[R.sortOf(x)], '#e4e2dc'), name: x.name, meta: x.note || facts(x), tag: on ? (x.kind === 'link' ? 'Visit' : 'View') : kindOf(x), selected: on,
          act: A(() => (on ? openItem(app, s, x) : pick(i))) });
      }).join('');
      const body = `<div class="group">
        <div class="plate bar">
          ${iconBtn('back', A(() => { s.u.folder = null; save(app); }), { color: '#fff', label: 'Folders' })}
          ${pager(pg.range, A(() => pick(Math.max(0, pg.p - 1) * per)), A(() => pick(Math.min(pg.pages - 1, pg.p + 1) * per)))}
          ${iconBtn('plus', A(() => openEdit(app, kind, null)), { color: '#fff', label: 'Add to ' + folder.name })}
        </div>
        ${rowHtml || emptyRow('pin', 'No refs')}
      </div>`;
      return { right, body };
    },
    // B inside a folder goes back to the folders (lab.js asks first)
    back(app) { const s = state(app, kind); if (s.d && s.folder) { s.u.folder = null; save(app); return true; } return false; },
    pad(app, inp) {
      const s = state(app, kind); if (!s.d) return;
      if (!s.folder) {
        const go = (i) => { s.u.f = Math.max(0, Math.min(s.d.folders.length - 1, i)); save(app); };
        if (inp.pressed('down')) go(s.fi + 1);
        else if (inp.pressed('up')) go(s.fi - 1);
        else if (inp.pressed('a')) { s.u.folder = s.d.folders[s.fi].id; s.u.i = 0; save(app); }
        else if (inp.pressed('y')) delFolder(app, kind, s);
        return;
      }
      const go = (i) => { s.u.i = Math.max(0, Math.min(s.items.length - 1, i)); save(app); };
      if (inp.pressed('down')) go(s.ii + 1);
      else if (inp.pressed('up')) go(s.ii - 1);
      else if (inp.pressed('a')) { if (s.it) openItem(app, s, s.it); else openEdit(app, kind, null); }
      else if (inp.pressed('x')) openEdit(app, kind, s.it || null);
      else if (inp.pressed('y') && s.it) delItem(app, kind, s, s.it);
    }
  };
}
const boardName = (app, kind) => (kind === 'shared' ? 'Shared refs' : 'Refs · ' + games.currentGame(app).name);
// deleting asks first; a folder goes with every ref in it
async function delItem(app, kind, s, it) {
  if (!confirm('Delete ' + it.name + '?')) return;
  await R.remove(s.B.b, it, boardName(app, kind));
  s.u.i = Math.max(0, (s.u.i | 0) - 1); save(app);
}
async function delFolder(app, kind, s) {
  const f = s.d.folders[s.fi], inside = s.d.items.filter(it => it.folder === f.id);
  if (!confirm(inside.length ? `Delete ${f.name} and its ${plural(inside.length, 'ref', 'refs')}?` : `Delete ${f.name}?`)) return;
  const bn = boardName(app, kind);
  for (const it of inside) await R.remove(s.B.b, it, bn);
  R.deleteFolder(s.B.b, f.id, bn);
  s.u.f = Math.max(0, s.fi - 1); s.u.folder = null; save(app);
}
function newFolder(app, kind) {
  const v = prompt('New folder', ''); if (!v || !v.trim()) return;
  const B = board(app, kind), id = R.addFolder(B.b, v.trim(), boardName(app, kind)), d = R.view(B.b);
  const u = ui(app, B.b); u.f = d ? Math.max(0, d.folders.findIndex(f => f.id === id)) : 0; u.folder = id; u.i = 0; save(app);
}

// ---------------------------------------------------------------- a picture, GIF or video, big
function openViewer(app, B, it) {
  const nav = makeNav(), k = R.sortOf(it);
  const ov = {
    place: 'Ref viewer',
    render() {
      const url = R.urlOf(B.b, it, () => { if (app.overlay === ov) app.render(); });
      const media = !url ? '' : k === 'video' ? `<video class="refbig" src="${esc(url)}" controls loop playsinline autoplay muted></video>` : `<img class="refbig" src="${esc(url)}" alt="${esc(it.name)}">`;
      return `<div class="screen-tool" style="--acc:${GREEN}">
        <h1 class="sr">Ref · ${esc(it.name)}</h1>
        <div class="plate bar">
          ${iconBtn('back', A(() => app.close()), { color: '#fff', label: 'Back to Refs' })}
          <span style="flex:1;min-width:0;display:flex;flex-direction:column"><span class="title ell">${esc(it.name)}</span><span class="sub ell">${esc(facts(it))}</span></span>
          ${url ? iconBtn('out', A(() => window.open(url, '_blank', 'noopener')), { color: '#fff', label: 'Open in the browser' }) : ''}
        </div>
        <div class="screen fit gap20 refscreen">${media}</div>
        <div class="plate inspector gap20"><div class="grow"><span class="t"><span class="cap">Note</span><span class="sub" style="white-space:normal">${esc(it.note || 'No note')}</span></span></div></div>
      </div>`;
    },
    frame() { if (input.pressed('b')) app.close(); else padFrame(document.getElementById('app'), nav, input); }
  };
  app.open(ov);
}

// ---------------------------------------------------------------- add (it null) or edit a ref
function openEdit(app, kind, it) {
  const B = board(app, kind), d = R.view(B.b), u = ui(app, B.b), nav = makeNav();
  if (!d) return;
  const folders = d.folders;
  const v = { name: it ? it.name : '', note: it ? it.note || '' : '', url: it ? it.url || '' : '', fi: Math.max(0, folders.findIndex(f => f.id === (it ? it.folder : u.folder))) };
  const bn = boardName(app, kind), done = (folderId) => { u.folder = folderId; app.close(); };
  const rer2 = () => { if (app.overlay === ov) app.render(); };
  async function addFiles(list) {
    const files = [...(list || [])]; if (!files.length) return;
    const folder = folders[v.fi].id; let n = 0;
    for (const f of files) {
      try { await R.addFile(B.b, f, { name: files.length === 1 ? v.name.trim() : '', note: v.note.trim(), folder }, bn); n++; }
      catch (e) { app.toast('Could not add ' + f.name + ': ' + (e.message || e)); }
    }
    if (n) { const after = R.view(B.b); u.i = after ? after.items.filter(x => x.folder === folder).length - 1 : 0; app.toast(plural(n, 'file', 'files') + ' added'); done(folder); }
  }
  function addLink() {
    const url = v.url.trim(); if (!url) { app.toast('No link'); return; }
    const folder = folders[v.fi].id;
    R.addLink(B.b, { url, name: v.name.trim(), note: v.note.trim(), folder }, bn);
    const after = R.view(B.b); u.i = after ? after.items.filter(x => x.folder === folder).length - 1 : 0;
    done(folder);
  }
  function saveEdit() {
    const fields = { name: v.name.trim() || it.name, note: v.note.trim(), folder: folders[v.fi].id };
    if (it.kind === 'link' && v.url.trim()) fields.url = /^[a-z]+:\/\//i.test(v.url.trim()) ? v.url.trim() : 'https://' + v.url.trim();
    R.update(B.b, it.id, fields, bn);
    const after = R.view(B.b); u.i = after ? Math.max(0, after.items.filter(x => x.folder === fields.folder).findIndex(x => x.id === it.id)) : 0;
    done(fields.folder);
  }
  async function del() {
    if (!confirm('Delete ' + it.name + '?')) return;
    await R.remove(B.b, it, bn); u.i = Math.max(0, (u.i | 0) - 1); done(it.folder);
  }
  const ov = {
    place: it ? 'Edit ref' : 'New ref',
    render() {
      const f = folders[v.fi];
      const linkField = !it || it.kind === 'link' ? `<label class="se-field"><span class="cap">Link</span><input id="rf-url" type="url" inputmode="url" value="${esc(v.url)}" placeholder="https://" autocomplete="off" autocapitalize="off" spellcheck="false"></label>` : '';
      return `<div class="screen-tool" style="--acc:${GREEN}">
        <h1 class="sr">${it ? 'Edit ref' : 'New ref'}</h1>
        <div class="plate bar">
          ${iconBtn('back', A(() => app.close()), { color: '#fff', label: 'Back to Refs' })}
          <span style="flex:1;min-width:0;display:flex;flex-direction:column"><span class="title ell">${esc(it ? it.name : 'New ref')}</span><span class="sub ell">${esc(it ? facts(it) : (kind === 'shared' ? 'Shared refs' : B.name))}</span></span>
          ${it ? iconBtn('trash', A(del), { color: '#fff', label: 'Delete ' + it.name }) : ''}
        </div>
        <div class="plate inspector">
          ${linkField}
          <label class="se-field"><span class="cap">Name</span><input id="rf-name" value="${esc(v.name)}" maxlength="80" autocomplete="off"></label>
          <label class="se-field"><span class="cap">Note</span><textarea id="rf-note" rows="3" maxlength="600">${esc(v.note)}</textarea></label>
          <div class="grow"><span class="t"><span class="cap">Folder</span><span class="sub ell">${esc(f.name)}</span></span>${stepper(String(v.fi + 1) + '/' + folders.length, A(() => { v.fi = (v.fi + folders.length - 1) % folders.length; rer2(); }), A(() => { v.fi = (v.fi + 1) % folders.length; rer2(); }), 'folder')}</div>
        </div>
        <div class="plate bar" style="gap:8px">${it ? plateBtn('check', 'Save', A(saveEdit))
          : plateBtn('link', 'Add link', A(addLink)) + `<label class="plate btn se-file" style="flex:1">${well(28, icon('plus', '#fff'))}<span>Add files</span><input type="file" id="rf-file" multiple></label>`}</div>
      </div>`;
    },
    mount(root) {
      for (const [id, k] of [['rf-url', 'url'], ['rf-name', 'name'], ['rf-note', 'note']]) { const el = root.querySelector('#' + id); if (el) el.addEventListener('input', () => { v[k] = el.value; }); }
      const fi = root.querySelector('#rf-file'); if (fi) fi.addEventListener('change', () => { const l = fi.files; addFiles(l).finally(() => { fi.value = ''; }); });
    },
    frame() {
      const typing = document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
      if (!typing && input.pressed('b')) app.close(); else if (!typing) padFrame(document.getElementById('app'), nav, input);
    }
  };
  app.open(ov);
}
