// A stopped clock for frame-for-frame checks. Loaded as a Playwright init script.
// Nothing moves until the test calls __step(n): each step adds 1/60 s, fires the timers that are due,
// then runs the waiting requestAnimationFrame callbacks once. Math.random is seeded (window.__SEED),
// so two runs of the same code draw the same frames.
(() => {
  let seed = (window.__SEED >>> 0) || 1;
  Math.random = () => {   // mulberry32
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const START = Date.UTC(2026, 0, 1);
  let now = 0, nextId = 1, raf = [];
  const timers = new Map();
  performance.now = () => now;
  Date.now = () => START + now;
  window.requestAnimationFrame = cb => { const id = nextId++; raf.push([id, cb]); return id; };
  window.cancelAnimationFrame = id => { raf = raf.filter(r => r[0] !== id); };
  const add = (cb, ms, args, every) => {
    const id = nextId++;
    if (typeof cb === 'function') timers.set(id, { at: now + Math.max(0, +ms || 0), cb, args, every });
    return id;
  };
  window.setTimeout = (cb, ms, ...args) => add(cb, ms, args, 0);
  window.setInterval = (cb, ms, ...args) => add(cb, ms, args, Math.max(1, +ms || 0));
  window.clearTimeout = window.clearInterval = id => { timers.delete(id); };
  const run = (f, ...a) => { try { f(...a); } catch (e) { console.error(e); } };
  window.__frames = 0;
  window.__step = (n = 1) => {
    for (let k = 0; k < n; k++) {
      now += 1000 / 60; window.__frames++;
      for (;;) {   // due timers, earliest first
        let best = null;
        for (const [id, t] of timers) if (t.at <= now && (!best || t.at < best[1].at)) best = [id, t];
        if (!best) break;
        const [id, t] = best;
        if (t.every) t.at += t.every; else timers.delete(id);
        run(t.cb, ...t.args);
      }
      const q = raf; raf = [];
      for (const [, cb] of q) run(cb, now);
    }
    return window.__frames;
  };
  Object.defineProperty(window, '__rafWaiting', { get: () => raf.length });
})();
