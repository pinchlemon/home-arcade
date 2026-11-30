// The Style Journal: snapshots kept on this phone in IndexedDB (database hedron-sketchbook, store journal).
// An entry: { id, t, study, studyName, look, cards: [ids], recipe: { knob: value }, labels: [text], note, shot: Blob (JPEG),
//   pushed: false }. Pushing them to GitHub from Sync (sketchbook/journal/) comes next.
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
export const put = (e) => tx('readwrite', s => s.put(e));
export const del = (id) => tx('readwrite', s => s.delete(id));

// what you keep coming back to: knobs counted across every entry, most used first
export function tally(list, label) {
  const n = {};
  for (const e of list) for (const id in e.recipe || {}) n[id] = (n[id] || 0) + 1;
  return Object.keys(n).sort((a, b) => n[b] - n[a]).slice(0, 4).map(id => label(id) + ' ×' + n[id]);
}
