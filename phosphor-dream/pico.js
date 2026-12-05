// A small PICO-8-style runtime, enough to run Phosphor: Dream (phosphor_dream.p8, ported to game.js).
// 128x128 screen in the PICO-8 palette, its 3x5 font, the drawing calls the cart uses, buttons from the keyboard,
// a controller or the touch pad, cartdata saved in localStorage, the pause menu with the cart's menu items, and
// its sound chip rebuilt from the cart's own __sfx__ and __music__ data.
// PICO-8 maths: angles are turns (0 to 1), sin is upside down, % is floored, rnd(n) is 0 <= x < n.
(function () {
  'use strict';
  const W = 128;
  const PAL = [0x000000, 0x1d2b53, 0x7e2553, 0x008751, 0xab5236, 0x5f574f, 0xc2c3c7, 0xfff1e8,
    0xff004d, 0xffa300, 0xffec27, 0x00e436, 0x29adff, 0x83769c, 0xff77a8, 0xffccaa];
  window.PICO_PAL = PAL.map(c => [c >> 16, (c >> 8) & 255, c & 255]);
  const ABGR = PAL.map(c => 0xff000000 | ((c & 255) << 16) | (c & 0xff00) | (c >> 16));
  const scr = new Uint8Array(W * W), sheet = new Uint8Array(W * W);
  const dpal = [...Array(16).keys()];
  let pen = 6, camX = 0, camY = 0;

  // ---- maths, as PICO-8 has them
  // PICO-8 numbers are exact to 1/65536; the browser's aren't, so 72 can come out as 71.9999999 and a floor puts it a
  // pixel off (the kayak flickered). Every floor first rounds to PICO-8's precision.
  const fl = v => Math.floor(Math.round(v * 65536) / 65536);
  const G = window;
  G.M = (a, b) => a - b * Math.floor(a / b);
  G.flr = fl; G.ceil = Math.ceil; G.abs = Math.abs; G.sqrt = Math.sqrt;
  G.cos = t => Math.cos(t * 2 * Math.PI);
  G.sin = t => -Math.sin(t * 2 * Math.PI);
  G.atan2 = (dx, dy) => G.M(Math.atan2(-dy, dx) / (2 * Math.PI), 1);
  G.rnd = x => Array.isArray(x) ? x[Math.floor(Math.random() * x.length)] : Math.random() * (x === undefined ? 1 : x);
  G.mid = (a, b, c) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));
  G.max = (a, b = 0) => Math.max(a, b);
  G.min = (a, b = 0) => Math.min(a, b);
  G.add = (t, v) => { t.push(v); return v; };
  G.del = (t, v) => { const i = t.indexOf(v); if (i >= 0) t.splice(i, 1); return v; };
  G.digits = s => String(s).split('').filter(c => c !== '').map(Number);   // split(s,1) on a string of digits

  // ---- drawing
  const put = (x, y, c) => {
    x = fl(x) - camX; y = fl(y) - camY;
    if (x < 0 || y < 0 || x >= W || y >= W) return;
    scr[y * W + x] = dpal[c & 15];
  };
  G.cls = (c = 0) => { scr.fill(c & 15); };
  G.color = c => { pen = c & 15; };
  G.camera = (x = 0, y = 0) => { camX = fl(x); camY = fl(y); };
  G.pal = (a, b) => { if (a === undefined) { for (let i = 0; i < 16; i++) dpal[i] = i; } else dpal[a & 15] = b & 15; };
  G.pset = (x, y, c) => { if (c !== undefined) pen = c & 15; put(x, y, pen); };
  G.line = (x0, y0, x1, y1, c) => {
    if (c !== undefined) pen = c & 15;
    x0 = fl(x0); y0 = fl(y0); x1 = fl(x1); y1 = fl(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let e = dx + dy, n = 0;
    for (;;) {
      put(x0, y0, pen);
      if ((x0 === x1 && y0 === y1) || ++n > 400) break;
      const e2 = 2 * e;
      if (e2 >= dy) { e += dy; x0 += sx; }
      if (e2 <= dx) { e += dx; y0 += sy; }
    }
  };
  G.rectfill = (x0, y0, x1, y1, c) => {
    if (c !== undefined) pen = c & 15;
    x0 = fl(x0); y0 = fl(y0); x1 = fl(x1); y1 = fl(y1);
    if (x0 > x1) [x0, x1] = [x1, x0]; if (y0 > y1) [y0, y1] = [y1, y0];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, pen);
  };
  G.rect = (x0, y0, x1, y1, c) => {
    if (c !== undefined) pen = c & 15;
    x0 = fl(x0); y0 = fl(y0); x1 = fl(x1); y1 = fl(y1);
    if (x0 > x1) [x0, x1] = [x1, x0]; if (y0 > y1) [y0, y1] = [y1, y0];
    for (let x = x0; x <= x1; x++) { put(x, y0, pen); put(x, y1, pen); }
    for (let y = y0; y <= y1; y++) { put(x0, y, pen); put(x1, y, pen); }
  };
  function circle(cx, cy, r, c, fill) {
    if (c !== undefined) pen = c & 15;
    cx = fl(cx); cy = fl(cy); r = fl(r);
    if (r < 0) return;
    let x = r, y = 0, d = 1 - r;
    while (x >= y) {
      if (fill) {
        for (let i = cx - x; i <= cx + x; i++) { put(i, cy + y, pen); put(i, cy - y, pen); }
        for (let i = cx - y; i <= cx + y; i++) { put(i, cy + x, pen); put(i, cy - x, pen); }
      } else {
        put(cx + x, cy + y, pen); put(cx - x, cy + y, pen); put(cx + x, cy - y, pen); put(cx - x, cy - y, pen);
        put(cx + y, cy + x, pen); put(cx - y, cy + x, pen); put(cx + y, cy - x, pen); put(cx - y, cy - x, pen);
      }
      y++;
      if (d < 0) d += 2 * y + 1; else { x--; d += 2 * (y - x) + 1; }
    }
  }
  G.circ = (x, y, r, c) => circle(x, y, r, c, false);
  G.circfill = (x, y, r, c) => circle(x, y, r, c, true);
  G.sset = (x, y, c) => { x = fl(x); y = fl(y); if (x >= 0 && y >= 0 && x < W && y < W) sheet[y * W + x] = c & 15; };
  // sprite sheet to screen, unscaled; colour 0 is see-through
  G.sspr = (sx, sy, sw, sh, dx, dy) => {
    dx = fl(dx); dy = fl(dy);
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      const c = sheet[(sy + y) * W + sx + x];
      if (c) put(dx + x, dy + y, c);
    }
  };

  // ---- the PICO-8 font (3x5 glyphs, 4 pixels apart, lines 6 apart); "\x06w\x06t" in front doubles the size
  const F = {
    a: '111101111101101', b: '111101110101111', c: '111100100100111', d: '110101101101111', e: '111100110100111',
    f: '111100110100100', g: '111100100101111', h: '101101111101101', i: '111010010010111', j: '111010010010110',
    k: '101101110101101', l: '100100100100111', m: '111111101101101', n: '110101101101101', o: '011101101101110',
    p: '111101111100100', q: '010101101110011', r: '111101110101101', s: '011100111001110', t: '111010010010010',
    u: '101101101101011', v: '101101101111010', w: '101101101111111', x: '101101010101101', y: '101101111001111',
    z: '111001010100111', 0: '111101101101111', 1: '110010010010111', 2: '111001111100111', 3: '111001011001111',
    4: '101101111001001', 5: '111100111001111', 6: '100100111101111', 7: '111001001001001', 8: '111101111101111',
    9: '111101111001001', '!': '010010010000010', '.': '000000000000010', ',': '000000000010100', "'": '010010000000000',
    '+': '000010111010000', '-': '000000111000000', '/': '001010010010100', ':': '000010000010000', '?': '111001011000010',
    '>': '100010001010100', '<': '001010100010001', '(': '010100100100010', ')': '010001001001010', '=': '000111000111000',
    '*': '101010111010101', '#': '101111101111101', '"': '101101000000000', '_': '000000000000111'
  };
  G.print = (s, x = 0, y = 0, c) => {
    if (c !== undefined) pen = c & 15;
    s = String(s);
    let k = 1;
    if (s.startsWith('\x06w\x06t')) { k = 2; s = s.slice(4); }
    let cx = fl(x), cy = fl(y);
    for (const ch of s.toLowerCase()) {
      if (ch === '\n') { cx = fl(x); cy += 6 * k; continue; }
      const g = F[ch];
      if (g) for (let i = 0; i < 15; i++) if (g[i] === '1') {
        const gx = cx + (i % 3) * k, gy = cy + fl(i / 3) * k;
        for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) put(gx + a, gy + b, pen);
      }
      cx += 4 * k;
    }
    return cx;
  };

  // ---- buttons: 0 left, 1 right, 2 up, 3 down, 4 O (z), 5 X (x)
  const keys = new Set(), touch = [0, 0, 0, 0, 0, 0];
  let padBits = 0, padStart = false, swapAB = false;
  try { swapAB = !!(JSON.parse(localStorage.getItem('ha.settings') || '{}').swapAB); } catch (e) {}
  const KEYMAP = { ArrowLeft: 0, ArrowRight: 1, ArrowUp: 2, ArrowDown: 3, KeyA: 0, KeyD: 1, KeyW: 2, KeyS: 3,
    KeyZ: 4, KeyC: 4, KeyN: 4, KeyX: 5, KeyV: 5, KeyM: 5 };
  addEventListener('keydown', e => {
    unlock();
    if (e.code === 'Enter' || e.code === 'KeyP' || e.code === 'Escape') { if (!e.repeat) togglePause(); e.preventDefault(); return; }
    if (KEYMAP[e.code] !== undefined) { keys.add(KEYMAP[e.code]); e.preventDefault(); }
  });
  addEventListener('keyup', e => { if (KEYMAP[e.code] !== undefined) keys.delete(KEYMAP[e.code]); });
  addEventListener('blur', () => keys.clear());
  G.picoTouch = (i, on) => { touch[i] = on ? 1 : 0; if (on) unlock(); };
  G.picoMenu = () => { unlock(); togglePause(); };
  // the controller in use: the one whose buttons were pressed last (Windows can list a virtual one first)
  let padSeen = false, lastStart = false, padIdx = -1;
  function pollPad() {
    padBits = 0; padStart = false;
    const pads = [...(navigator.getGamepads ? navigator.getGamepads() : [])];
    const pressed = p => p && p.connected && (p.buttons.some(x => x && x.pressed) || p.axes.some(a => Math.abs(a) > 0.4));
    const hit = pads.findIndex(pressed); if (hit >= 0) padIdx = hit;
    const order = padIdx >= 0 && pads[padIdx] ? [pads[padIdx]] : pads;
    for (const p of order) {
      if (!p || !p.connected) continue;
      const b = i => p.buttons[i] && p.buttons[i].pressed;
      const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
      if (b(14) || ax < -0.4) padBits |= 1;
      if (b(15) || ax > 0.4) padBits |= 2;
      if (b(12) || ay < -0.4) padBits |= 4;
      if (b(13) || ay > 0.4) padBits |= 8;
      const o = b(0) || b(3), x = b(1) || b(2) || b(7);   // R2 reels too (on a PS5 controller its trigger pushes back)
      if (swapAB ? x : o) padBits |= 16;
      if (swapAB ? o : x) padBits |= 32;
      if (b(9)) padStart = true;
      if (padBits || padStart) { if (!padSeen) { padSeen = true; document.body.classList.add('pad-on'); } unlock(); }
      break;
    }
    if (padStart && !lastStart) togglePause();
    lastStart = padStart;
  }
  const allBits = () => { let v = padBits; keys.forEach(i => { v |= 1 << i; }); touch.forEach((t, i) => { if (t) v |= 1 << i; }); return v; };
  // the live controller object in use, for rumble
  G.picoPad = () => { const pads = navigator.getGamepads ? navigator.getGamepads() : []; return (padIdx >= 0 && pads[padIdx]) || [...pads].find(p => p && p.connected) || null; };
  G.btn = i => { const v = allBits(); return i === undefined ? v : !!(v >> i & 1); };

  // ---- cartdata: 64 numbers kept on this device
  let cartKey = null, cart = [];
  G.cartdata = id => { cartKey = 'pico8.' + id; try { cart = JSON.parse(localStorage.getItem(cartKey) || '[]'); } catch (e) { cart = []; } };
  G.dget = i => +cart[i] || 0;
  G.dset = (i, v) => { cart[i] = v; try { localStorage.setItem(cartKey, JSON.stringify(cart)); } catch (e) {} };

  // ---- the pause menu: continue, the cart's own items, back to Hedron
  const items = [];
  G.menuitem = (i, label, fn) => { items[i] = label ? { label, fn } : null; };
  let paused = false, msel = 0, mlast = 0;
  function menuList() { return [{ label: 'continue', fn: () => false }, ...items.filter(Boolean), { label: 'back to hedron', fn: () => { location.href = '../'; return true; } }]; }
  function togglePause() { paused = !paused; msel = 0; mlast = allBits(); }
  function menuUpdate() {
    const v = allBits(), p = i => (v >> i & 1) && !(mlast >> i & 1);
    const L = menuList();
    if (p(2)) msel = (msel + L.length - 1) % L.length;
    if (p(3)) msel = (msel + 1) % L.length;
    if (p(4) || p(5)) { const keep = L[msel].fn(v); if (!keep) paused = false; }
    mlast = v;
  }
  function menuDraw() {
    const L = menuList(), h = L.length * 8 + 8, y0 = 64 - Math.floor(h / 2);
    camera(); pal();
    rectfill(20, y0, 107, y0 + h, 0); rect(20, y0, 107, y0 + h, 7);
    L.forEach((it, i) => { print(it.label, 32, y0 + 6 + i * 8, 7); if (i === msel) print('>', 26, y0 + 6 + i * 8, 7); });
  }

  // ---- sound: the cart's sfx and music, played through Web Audio
  const SR = 22050, TICK = 183;
  let SFX = [], MUS = [], ctx = null, master = null;
  G.picoLoadAudio = text => {
    const sec = name => { const m = text.split('\n__' + name + '__\n')[1]; return m ? m.split('\n__')[0].split('\n').filter(l => l.trim()) : []; };
    SFX = sec('sfx').map(l => {
      const notes = [];
      for (let i = 0; i < 32; i++) {
        const s = l.substr(8 + i * 5, 5);
        notes.push({ p: parseInt(s.substr(0, 2), 16), w: parseInt(s[2], 16), v: parseInt(s[3], 16), e: parseInt(s[4], 16) });
      }
      return { speed: Math.max(1, parseInt(l.substr(2, 2), 16)), notes };
    });
    MUS = sec('music').map(l => { const [f, c] = l.split(' '); return { flags: parseInt(f, 16), ch: [0, 1, 2, 3].map(i => parseInt(c.substr(i * 2, 2), 16)) }; });
  };
  function unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
  }
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else ctx.resume(); });
  const tri = x => Math.abs(x * 4 - 2) - 1;
  function osc(w, st, f) {
    st.ph += f / SR; const x = st.ph - Math.floor(st.ph);
    switch (w & 7) {
      case 0: return tri(x);
      case 1: return x < 0.875 ? x / 0.875 * 2 - 1 : 1 - (x - 0.875) / 0.125 * 2;
      case 2: return (x * 2 - 1) * 0.7;
      case 3: return x < 0.5 ? 0.55 : -0.55;
      case 4: return x < 0.3125 ? 0.55 : -0.55;
      case 5: { const y = (x * 2) % 1; return (tri(x) + tri(y) * 0.5) * 0.66; }
      case 6: { st.np += Math.min(1, f * 6 / SR); if (st.np >= 1) { st.np -= 1; st.nv = Math.random() * 2 - 1; } st.lp += (st.nv - st.lp) * 0.6; return st.lp; }
      case 7: { st.ph2 += f * 1.0099 / SR; const y = st.ph2 - Math.floor(st.ph2); return (tri(x) + tri(y)) * 0.5; }
    }
    return 0;
  }
  const cache = new Map();
  function render(n, off, len, trim) {
    const key = n + ':' + off + ':' + len + ':' + trim;
    if (cache.has(key)) return cache.get(key);
    const S = SFX[n]; if (!S) return null;
    let last = off + len - 1;
    if (trim) while (last >= off && S.notes[last].v === 0) last--;
    if (last < off) { cache.set(key, null); return null; }
    const nl = S.speed * TICK, out = new Float32Array((last - off + 1) * nl + 64);
    const st = { ph: 0, ph2: 0, np: 0, nv: 0, lp: 0 };
    let vs = 0, o = 0;
    for (let i = off; i <= last; i++) {
      const nt = S.notes[i], pv = S.notes[i - 1] || nt;
      for (let s = 0; s < nl; s++, o++) {
        const t = s / nl;
        let p = nt.p, v = nt.v / 7, mul = 1;
        switch (nt.e) {
          case 1: p = pv.p + (nt.p - pv.p) * t; v = pv.v / 7 + (v - pv.v / 7) * t; break;
          case 2: p += 0.5 * Math.sin(o / SR * 2 * Math.PI * 7.5); break;
          case 3: mul = 1 - t; break;
          case 4: v *= t; break;
          case 5: v *= 1 - t; break;
          case 6: case 7: { const g = i & ~3, step = Math.floor((o + 0) / (TICK * (nt.e === 6 ? 2 : 4))) % 4; p = S.notes[g + step].p; break; }
        }
        const f = 65.41 * Math.pow(2, p / 12) * mul;
        vs += (v - vs) * 0.012;
        out[o] = osc(nt.w, st, f) * vs * 0.32;
      }
    }
    const buf = ctx.createBuffer(1, out.length, SR); buf.getChannelData(0).set(out);
    cache.set(key, buf); return buf;
  }
  function play(buf, when, dest) { const src = ctx.createBufferSource(); src.buffer = buf; src.connect(dest || master); src.start(when || 0); return src; }
  const chan = [];
  G.sfx = (n, ch, off = 0, len) => {
    if (!ctx || ctx.state !== 'running' || !SFX.length) return;
    if (ch !== undefined && ch >= 0 && chan[ch]) { try { chan[ch].stop(); } catch (e) {} chan[ch] = null; }
    if (n < 0) return;
    const buf = render(n, off, len === undefined ? 32 - off : Math.min(len, 32 - off), len === undefined); if (!buf) return;
    const src = play(buf);
    if (ch !== undefined && ch >= 0) chan[ch] = src;
  };
  let mus = null;
  G.music = (n, fade = 0) => {
    if (!ctx || !MUS.length) { mus = null; pendingMusic = [n, fade]; return; }
    if (mus) { mus.srcs.forEach(s => { try { s.stop(); } catch (e) {} }); mus.gain.disconnect(); }
    mus = null; pendingMusic = null;
    if (n < 0) return;
    const gain = ctx.createGain(); gain.connect(master);
    const now = ctx.currentTime + 0.05;
    if (fade > 0) { gain.gain.setValueAtTime(0, now); gain.gain.linearRampToValueAtTime(1, now + fade / 1000); }
    mus = { pat: n, t: now, loop: n, gain, srcs: [] };
  };
  let pendingMusic = null;
  function musicTick() {
    if (!ctx || ctx.state !== 'running') return;
    if (pendingMusic) { const [n, f] = pendingMusic; G.music(n, f); }
    while (mus && mus.t < ctx.currentTime + 0.3) {
      const P = MUS[mus.pat], on = P ? P.ch.filter(c => !(c & 64)) : [];
      if (!on.length) { mus = null; break; }
      if (P.flags & 1) mus.loop = mus.pat;
      const dur = 32 * SFX[on[0]].speed * TICK / SR;
      for (const c of on) { const b = render(c, 0, 32, false); if (b) mus.srcs.push(play(b, mus.t, mus.gain)); }
      if (mus.srcs.length > 24) mus.srcs.splice(0, mus.srcs.length - 24);
      mus.t += dur;
      if (P.flags & 2) mus.pat = mus.loop;
      else if (P.flags & 4) { mus = null; break; }
      else mus.pat++;
    }
  }

  // ---- the loop: _update 30 times a second, then _draw
  let cv, cx2, img, u32;
  G.picoStart = canvas => {
    cv = canvas; cx2 = cv.getContext('2d'); cv.width = W; cv.height = W;
    img = cx2.createImageData(W, W); u32 = new Uint32Array(img.data.buffer);
    if (G._init) G._init();
    let acc = 0, last = performance.now();
    const frame = now => {
      acc = Math.min(acc + (now - last) / 1000, 0.2); last = now;
      let stepped = false;
      while (acc >= 1 / 30) {
        acc -= 1 / 30; pollPad(); musicTick();
        if (paused) menuUpdate(); else if (G._update) G._update();
        stepped = true;
      }
      if (stepped) {
        if (G._draw) G._draw();
        if (paused) menuDraw();
        for (let i = 0; i < W * W; i++) u32[i] = ABGR[scr[i]];
        cx2.putImageData(img, 0, 0);
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  };
})();
