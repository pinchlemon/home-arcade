// The Style Journal: snapshots kept on this phone in IndexedDB (database hedron-sketchbook, store journal).
// An entry: { id, t, study, studyName, look, cards: [ids], recipe: { knob: value }, labels: [text], note, shot: Blob (JPEG),
//   pushed: false }. Sync (app/js/screens/sync.js) pushes them to sketchbook/journal/: each picture as <id>.jpg, and
//   journal.json and README.md listing them all. Any change (a new snapshot, a note) makes an entry unpushed again;
//   deleting one takes it off GitHub on the next push. What waits is counted in localStorage ha.journal, so the app
//   can show it without opening the database.
const DB = 'hedron-sketchbook';
let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('journal', { keyPath: 'id' });
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  return dbp;
}
const tx = (mode, fn) => db().then(d => new Promise((ok, no) => {
  const t = d.transaction('journal', mode), s = t.objectStore('journal'), out = fn(s);
  t.oncomplete = () => ok(out && out.result !== undefined ? out.result : undefined); t.onerror = () => no(t.error);
}));
export const all = () => tx('readonly', s => s.getAll()).then(list => (list || []).sort((a, b) => b.t - a.t));
export async function put(e) {
  const x = { ...e, pushed: false };
  if (!x.shotBytes) x.shotBytes = await bytesOf(x);
  await tx('readwrite', s => s.put(x));
  return recount(true);
}
// the picture's bytes. Kept beside the Blob since Safari can refuse to read a stored Blob from another page
// (NotFoundError), which is how Sync, in the app, reads them. null if it can't be read.
export async function bytesOf(e) {
  if (e.shotBytes) return new Uint8Array(e.shotBytes);
  if (!e.shot) return null;
  try { return new Uint8Array(await e.shot.arrayBuffer()); } catch (err) { return null; }
}
// once, in the Studio: give older snapshots their bytes (unchanged otherwise)
export async function addBytes() {
  for (const e of await all()) {
    if (e.shotBytes || !e.shot) continue;
    const b = await bytesOf(e); if (b) await tx('readwrite', s => s.put({ ...e, shotBytes: b }));
  }
}
export const del = (id) => tx('readwrite', s => s.delete(id)).then(() => { const w = waiting(); if (!w.deleted.includes(id)) w.deleted.push(id); save(w); return recount(true); });

// what waits for the next push
const KEY = 'ha.journal';
export function waiting() { try { const w = JSON.parse(localStorage.getItem(KEY) || '{}'); return { pending: w.pending || 0, deleted: w.deleted || [], edited: w.edited || 0 }; } catch (e) { return { pending: 0, deleted: [], edited: 0 }; } }
const save = (w) => { try { localStorage.setItem(KEY, JSON.stringify(w)); } catch (e) {} };
export const count = () => { const w = waiting(); return w.pending + w.deleted.length; };
export function recount(changed) {
  return all().then(list => { const w = waiting(); w.pending = list.filter(e => !e.pushed).length; if (changed) w.edited = Date.now(); save(w); return w; });
}
// after a push: these entries are on GitHub as they are now, and the deletions are done
export async function markPushed(ids, deleted) {
  await tx('readwrite', s => { for (const id of ids) { const r = s.get(id); r.onsuccess = () => { if (r.result) s.put({ ...r.result, pushed: true }); }; } });
  const w = waiting(); w.deleted = w.deleted.filter(id => !deleted.includes(id)); save(w);
  return recount(false);
}

// what you keep coming back to: knobs counted across every entry, most used first
export function tally(list, label) {
  const n = {};
  for (const e of list) for (const id in e.recipe || {}) n[id] = (n[id] || 0) + 1;
  return Object.keys(n).sort((a, b) => n[b] - n[a]).slice(0, 4).map(id => label(id) + ' ×' + n[id]);
}
