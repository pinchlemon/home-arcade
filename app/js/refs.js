// References: pictures, GIFs, videos, PDFs and links kept for a project, in folders, each with a note on why it's there.
// Claude reads them when working on the project. One board per project (<folder>/refs/) and one shared by all (refs/ at the root).
// On GitHub a board is refs.json (the list), README.md (the same list to read) and files/ (the uploads).
//
// Changes made on the phone are kept as a list of steps (localStorage ha.refs.<board>) and replayed on top of the refs.json
// that is on GitHub when pushed (sync.js), so a list Claude changed meanwhile is kept. Uploaded files wait in IndexedDB
// (artStore's files) until pushed. After a push the phone keeps showing what it pushed for a while (the site takes a minute).
import * as store from './artStore.js';

export const SHARED = '_shared';
export const MAX_BYTES = 25 * 1024 * 1024;   // per file: GitHub takes it through its API as one piece
const KEEP_AFTER_PUSH = 20 * 60 * 1000;
export const dirOf = (b) => (b === SHARED ? 'refs' : b + '/refs');
const empty = () => ({ about: 'References saved in Hedron (Lab › Refs). Each has a note on why it is here. README.md lists the same.', folders: [{ id: 'general', name: 'General' }], items: [] });

// ---------------------------------------------------------------- the phone's steps
const key = (b) => 'ha.refs.' + b;
function local(b) {
  try { const s = JSON.parse(localStorage.getItem(key(b)) || 'null'); if (s) return { ops: [], files: [], ...s }; } catch (e) {}
  return { ops: [], files: [], pushed: null, name: '' };
}
function saveLocal(b, s) {
  try {
    if (!s.ops.length && !s.files.length && !s.pushed) localStorage.removeItem(key(b));
    else localStorage.setItem(key(b), JSON.stringify(s));
  } catch (e) { /* storage full: the step is lost */ }
}
export function boards() {
  const out = [];
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('ha.refs.')) out.push(k.slice(8)); } } catch (e) {}
  return out;
}
export const pendingCount = (b) => local(b).ops.length;
export const pendingName = (b) => local(b).name || (b === SHARED ? 'Shared refs' : b);
export const pendingEdited = (b) => local(b).edited || 0;

// replay the steps on a list
export function apply(doc, ops) {
  const d = structuredClone(doc || empty());
  d.folders = d.folders || []; d.items = d.items || [];
  for (const o of ops) {
    if (o.op === 'addFolder' && !d.folders.some(f => f.id === o.folder.id)) d.folders.push({ ...o.folder });
    else if (o.op === 'renameFolder') { const f = d.folders.find(f => f.id === o.id); if (f) f.name = o.name; }
    else if (o.op === 'delFolder') d.folders = d.folders.filter(f => f.id !== o.id);
    else if (o.op === 'add' && !d.items.some(it => it.id === o.item.id)) d.items.push({ ...o.item });
    else if (o.op === 'set') { const it = d.items.find(it => it.id === o.id); if (it) Object.assign(it, o.fields); }
    else if (o.op === 'del') d.items = d.items.filter(it => it.id !== o.id);
  }
  if (!d.folders.length) d.folders.push({ id: 'general', name: 'General' });
  const first = d.folders[0].id;
  for (const it of d.items) if (!d.folders.some(f => f.id === it.folder)) it.folder = first;   // its folder went (edited elsewhere)
  return d;
}

// ---------------------------------------------------------------- the list on the site
const remote = {}, failedAt = {};   // board -> doc | 'loading' | 'failed'
// A failed load is tried again after a while or once the phone is back online, never straight away:
// the redraw that follows a failure would ask again at once and loop (offline, the Lab redrew without end and taps were lost).
const RETRY_MS = 30000;
addEventListener('online', () => { for (const b in remote) if (remote[b] === 'failed') failedAt[b] = 0; });
function fetchRemote(b, onLoad) {
  if (remote[b] && remote[b] !== 'failed') return;
  if (remote[b] === 'failed' && Date.now() - (failedAt[b] || 0) < RETRY_MS) return;
  remote[b] = 'loading';
  fetch('../' + dirOf(b) + '/refs.json', { cache: 'no-cache' })
    .then(r => (r.ok && (r.headers.get('content-type') || '').indexOf('html') < 0 ? r.json() : r.status === 404 ? empty() : Promise.reject(new Error(r.status))))
    .then(d => { remote[b] = d && d.items ? d : empty(); })
    .catch(() => { remote[b] = navigator.onLine ? empty() : 'failed'; if (remote[b] === 'failed') failedAt[b] = Date.now(); })
    .then(() => { if (onLoad) onLoad(); });
}
export const forget = (b) => { delete remote[b]; delete failedAt[b]; };

// what the board looks like on this phone now (null while loading)
export function view(b, onLoad) {
  const s = local(b);
  if (s.pushed && Date.now() - s.pushed.at < KEEP_AFTER_PUSH) return apply(s.pushed.doc, s.ops);
  fetchRemote(b, onLoad);
  const r = remote[b];
  if (r === 'loading') return null;
  return apply(r === 'failed' ? empty() : r, s.ops);
}

function step(b, name, ...ops) {
  const s = local(b); s.ops.push(...ops); s.edited = Date.now(); if (name) s.name = name; saveLocal(b, s);
}
const newId = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const slug = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24);

export function addFolder(b, name, boardName) {
  const id = (slug(name) || 'folder') + '-' + Date.now().toString(36).slice(-4);
  step(b, boardName, { op: 'addFolder', folder: { id, name } });
  return id;
}
export const renameFolder = (b, id, name, boardName) => step(b, boardName, { op: 'renameFolder', id, name });
export const deleteFolder = (b, id, boardName) => step(b, boardName, { op: 'delFolder', id });

export function addLink(b, { url, name, note, folder }, boardName) {
  const u = /^[a-z]+:\/\//i.test(url) ? url : 'https://' + url;
  const item = { id: newId('l'), folder, kind: 'link', name: name || linkName(u), note: note || '', url: u, added: new Date().toISOString().slice(0, 10) };
  step(b, boardName, { op: 'add', item });
  return item;
}
export function linkName(u) {
  try { const x = new URL(u), host = x.hostname.replace(/^www\./, ''), last = x.pathname.split('/').filter(Boolean).pop(); return last && last.length < 40 ? host + ' · ' + decodeURIComponent(last).replace(/[-_]+/g, ' ') : host; } catch (e) { return u; }
}
export async function addFile(b, file, { name, note, folder }, boardName) {
  if (file.size > MAX_BYTES) throw new Error(file.name + ' is over 25 MB');
  const id = newId('f'), ext = ((file.name.match(/\.[a-z0-9]{1,6}$/i) || [''])[0] || extFor(file.type)).toLowerCase();
  const path = dirOf(b) + '/files/' + id + ext;
  await store.putFile(path, await file.arrayBuffer(), file.type || 'application/octet-stream');
  const item = { id, folder, kind: 'file', name: name || file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '), note: note || '', file: 'files/' + id + ext,
    type: file.type || '', size: file.size, from: file.name, added: new Date().toISOString().slice(0, 10) };
  const s = local(b); s.files.push(path); s.ops.push({ op: 'add', item }); s.edited = Date.now(); if (boardName) s.name = boardName; saveLocal(b, s);
  return item;
}
const extFor = (t) => ({ 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/webp': '.webp', 'video/mp4': '.mp4', 'video/quicktime': '.mov', 'application/pdf': '.pdf' }[t] || '');
export const update = (b, id, fields, boardName) => step(b, boardName, { op: 'set', id, fields });
export async function remove(b, item, boardName) {
  const s = local(b), added = s.ops.some(o => o.op === 'add' && o.item.id === item.id);
  if (added) {   // never pushed: forget it entirely
    s.ops = s.ops.filter(o => !((o.op === 'add' && o.item.id === item.id) || ((o.op === 'set' || o.op === 'del') && o.id === item.id)));
    if (item.file) { const p = dirOf(b) + '/' + item.file; s.files = s.files.filter(x => x !== p); await store.removeFile(p).catch(() => {}); drop(p); }
    saveLocal(b, s);
  } else step(b, boardName, { op: 'del', id: item.id });
}
// throw away everything not pushed
export async function discard(b) {
  const s = local(b), keep = s.pushed && Date.now() - s.pushed.at < KEEP_AFTER_PUSH;
  const fresh = new Set(s.ops.filter(o => o.op === 'add' && o.item.file).map(o => dirOf(b) + '/' + o.item.file));
  for (const p of fresh) { await store.removeFile(p).catch(() => {}); drop(p); }
  s.ops = []; s.files = s.files.filter(p => !fresh.has(p)); if (!keep) s.pushed = null; saveLocal(b, s);
}

// ---------------------------------------------------------------- files
const urls = {};   // path -> object URL of the phone's copy
const drop = (p) => { if (urls[p]) { URL.revokeObjectURL(urls[p]); delete urls[p]; } };
// the file's address: the phone's copy while it has one, else the site's
export function urlOf(b, item, onReady) {
  const p = dirOf(b) + '/' + item.file;
  if (!local(b).files.includes(p)) return '../' + p;
  if (urls[p]) return urls[p];
  if (urls[p] !== null) {
    urls[p] = null;
    store.file(p).then(f => { if (f) urls[p] = URL.createObjectURL(new Blob([f.bytes], { type: f.type })); else delete urls[p]; if (onReady) onReady(); });
  }
  return '';
}
export const sortOf = (item) => item.kind === 'link' ? 'link'
  : /^image\//.test(item.type) || /\.(png|jpe?g|gif|webp|avif)$/i.test(item.file || '') ? 'image'
  : /^video\//.test(item.type) || /\.(mp4|mov|webm|m4v)$/i.test(item.file || '') ? 'video'
  : /pdf/.test(item.type) || /\.pdf$/i.test(item.file || '') ? 'pdf' : 'file';

// ---------------------------------------------------------------- pushing (sync.js)
// the files to upload and remove, and the new refs.json and README.md, given the list on GitHub now
export async function pushPlan(b, current, title) {
  const s = local(b), doc = apply(current, s.ops), dir = dirOf(b);
  const uploads = [];
  for (const it of doc.items) {
    if (!it.file) continue;
    const p = dir + '/' + it.file;
    if (s.ops.some(o => o.op === 'add' && o.item.id === it.id)) { const f = await store.file(p); if (f) uploads.push({ path: p, bytes: f.bytes }); }
  }
  const kept = new Set(doc.items.map(it => it.file).filter(Boolean));
  const removals = ((current && current.items) || []).filter(it => it.file && !kept.has(it.file)).map(it => dir + '/' + it.file);
  return { doc, uploads, removals, json: JSON.stringify(doc, null, 2) + '\n', readme: readme(doc, title) };
}
export function markPushed(b, doc) {
  const s = local(b); s.ops = []; s.pushed = { doc, at: Date.now() }; saveLocal(b, s); delete remote[b];
}
// a while after a push the site has the files: drop the phone's copies
export async function tidy() {
  for (const b of boards()) {
    const s = local(b);
    if (!s.pushed || Date.now() - s.pushed.at < KEEP_AFTER_PUSH) continue;
    const waiting = new Set(s.ops.filter(o => o.op === 'add' && o.item.file).map(o => dirOf(b) + '/' + o.item.file));
    for (const p of s.files) if (!waiting.has(p)) { await store.removeFile(p).catch(() => {}); drop(p); }
    s.files = s.files.filter(p => waiting.has(p)); s.pushed = null; saveLocal(b, s);
  }
}

function readme(doc, title) {
  const kb = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
  const line = (it) => {
    const what = it.kind === 'link' ? `<${it.url}>` : `[${it.file}](${encodeURI(it.file)})${it.size ? ' · ' + kb(it.size) : ''}`;
    return `- **${it.name.replace(/\*/g, '')}** · ${what}${it.note ? '\n  ' + it.note.replace(/\n+/g, ' ') : ''}`;
  };
  let out = `# References: ${title}\n\nSaved in Hedron (Lab › Refs). Each has a note on why it is here. \`refs.json\` holds the same list.\n`;
  for (const f of doc.folders) {
    const items = doc.items.filter(it => it.folder === f.id);
    out += `\n## ${f.name}\n\n` + (items.length ? items.map(line).join('\n') : '_Empty_') + '\n';
  }
  return out;
}

// one line for requests to Claude (Ask Claude)
export const askLine = (folder) => `Her references: ${folder}/refs/ and the shared refs/ (README.md in each lists them with her notes; read them before design, art or feel work).\n`;
