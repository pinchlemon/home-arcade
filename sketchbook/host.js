// Sketchbook host: a small stand-in for the Void Wizard Lab (void-wizard/features/lab.js), so the Lab's own shelf
// files (lab/look.js, lab/effects.js, lab/ps1.js) load here unchanged, and new ingredients are written the same way:
//   LAB.shelf('id', 'Name', (game) => [ toy, toy, ... ])
// A toy is the Lab's: { id, label, help, min, max, step, value (normal), kind: 'onoff', fmt(v), apply(v), frame(dt, v, now), dice }.
// What a knob is set to comes from three layers, strongest first:
//   card  (a constraint card in play; the knob is locked while it is),
//   tweak (turned by hand in the Knobs tab, kept per study and look),
//   look  (the study's look recipe),
// and the toy's own normal value under them all.
(() => {
  const T = window.THREE;
  const listeners = {};
  window.FEATURES = {
    on(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
    emit(ev, ...a) { for (const f of listeners[ev] || []) { try { f(...a); } catch (e) { console.error('Sketchbook ' + ev, e); } } }
  };
  // what the Lab's shelf files read from the game; the sketchbook fills in scene, camera, renderer and you
  const game = { THREE: T, scene: null, camera: null, renderer: null, you: null, ALL: [], solid: { color: new T.Color(0xff4fd8) }, orb: {}, post: null, MOD: { time: 1 } };
  const toys = [], byId = {}, shelves = [];
  const layers = { card: {}, tweak: {}, look: {} };
  const ORDER = ['card', 'tweak', 'look'];
  const decimals = (s) => { const t = String(s); return t.includes('.') ? t.split('.')[1].length : 0; };
  const snap = (t, v) => { v = Math.min(t.max, Math.max(t.min, +v)); const n = Math.round((v - t.min) / t.step) * t.step + t.min; return +n.toFixed(decimals(t.step)); };
  function get(id) {
    const t = byId[id]; if (!t) return undefined;
    for (const L of ORDER) if (id in layers[L]) return layers[L][id];
    return t.value;
  }
  // the value under the tweak: what Reset puts a knob back to
  const under = (id) => (id in layers.look ? layers.look[id] : byId[id].value);
  const last = {};
  function refresh() {
    for (const t of toys) {
      const v = get(t.id);
      if (last[t.id] === v) continue;
      last[t.id] = v;
      if (t.apply) { try { t.apply(v); } catch (e) { console.error('Sketchbook toy ' + t.id, e); } }
    }
    if (LAB.screen) LAB.screen.sync();
  }
  const clean = (vals) => { const o = {}; for (const id in vals || {}) if (byId[id]) o[id] = snap(byId[id], vals[id]); return o; };
  window.LAB = {
    game, get, byId, toys, shelves, layers, under, refresh, snap,
    hitstop: 1, tops: {}, base: get,
    skip() {}, btn: () => false, btnName: () => null,
    shelf(id, name, make) {
      let list = [];
      try { list = make(game) || []; } catch (e) { console.error('Sketchbook shelf ' + id, e); }
      const sh = { id, name, toys: [] };
      for (const raw of list) {
        const t = { kind: 'num', step: 1, min: 0, max: 1, value: 0, ...raw, id: raw.id.includes('.') ? raw.id : id + '.' + raw.id, shelf: name };
        if (t.kind === 'onoff') { t.min = 0; t.max = 1; t.step = 1; }
        sh.toys.push(t); toys.push(t); byId[t.id] = t; last[t.id] = t.value;
      }
      shelves.push(sh);
    },
    set(id, v) { LAB.tweak(id, v); },
    // one layer swapped whole (a look's recipe, the cards in play, the saved tweaks)
    setLayer(L, vals) { layers[L] = clean(vals); refresh(); },
    tweak(id, v) {
      const t = byId[id]; if (!t || id in layers.card) return false;
      const n = snap(t, v);
      if (n === under(id)) delete layers.tweak[id]; else layers.tweak[id] = n;
      refresh(); return true;
    },
    fmt(t, v) { return t.fmt ? t.fmt(v) : t.kind === 'onoff' ? (v ? 'ON' : 'OFF') : (+v).toFixed(decimals(t.step)); },
    // every knob that isn't normal: a recipe
    recipe() { const o = {}; for (const t of toys) { const v = get(t.id); if (v !== t.value) o[t.id] = v; } return o; },
    label(id, v) { const t = byId[id]; return t ? t.shelf + ' · ' + t.label + ' ' + LAB.fmt(t, v) : id; },
    frame(dt) {
      const now = performance.now() / 1000;
      for (const t of toys) if (t.frame && get(t.id) !== t.value) { try { t.frame(dt, get(t.id), now); } catch (e) { console.error('Sketchbook toy ' + t.id, e); } }
      FEATURES.emit('frame', dt);
    }
  };
})();
