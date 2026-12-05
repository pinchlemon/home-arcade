// PS5 PAD: a PS5 DualSense controller driven straight over WebHID (Chrome and Edge on a computer), for rumble the
// browser's own Gamepad API doesn't give it, plus its light bar and adaptive triggers.
// - Loaded by Hedron and every game (computers with WebHID only). A PS5 PAD chip opens a small panel (in Hedron,
//   Settings › Controller › Rumble opens it instead: window.PS5_NO_CHIP): CONNECT picks the controller once (Chrome
//   remembers it, so later visits connect by themselves), TEST buzzes it, and settings for rumble strength, the
//   light bar and the triggers (kept in localStorage 'ha.ps5').
// - Rumble: navigator.getGamepads is wrapped so a Sony pad's vibrationActuator sends the game's ordinary
//   playEffect('dual-rumble') to the controller's motors itself. Games need no change.
// - Light bar: the game's Solid colour when there is one (FEATURES.game.solid), else the section colour.
// - Triggers LIVE: R2 stiffens while you hold the Solid (harder as a throw charges); both buzz while the boss
//   winds up an attack.
// - Any other game can steer them too: window.PS5_GAME = { light() -> [r,g,b] or null, triggers() -> { r, l } or null },
//   each trigger { type: 'rigid', start, force } or { type: 'buzz', freq, amp } (0-255), or null for free.
// Output report layout as in Linux's hid-playstation driver (USB report 0x02; Bluetooth 0x31 with a CRC32).
(function () {
  if (!('hid' in navigator)) return;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (!fine && !window.__ps5Test) return;
  const SONY = 0x054c, PIDS = [0x0ce6, 0x0df2];   // DualSense, DualSense Edge
  const KEY = 'ha.ps5';
  const set = Object.assign({ strength: 1, light: 1, triggers: 0 }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })());
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(set)); } catch (e) {} };
  let dev = null, bt = false, v2 = null, seq = 0, first = true, status = 'off', chip = null, panel = null;
  const out = { mr: 0, ml: 0, rgb: [0, 0, 0], leds: 0x04, tr: off(), tl: off() };
  let trigSent = '', trigAgain = 0, sentKey = '', busy = false, again = false, stopT = null, lastSend = 0, sendErr = '', sentOk = 0, usbLen = 47;

  // ---- triggers: 11-byte effects
  function off() { return [0x05, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; }
  function rigid(start, force) { return [0x01, start & 255, force & 255, 0, 0, 0, 0, 0, 0, 0, 0]; }
  function buzz(freq, amp) { return [0x06, freq & 255, amp & 255, 0, 0, 0, 0, 0, 0, 0, 0]; }

  // ---- CRC32 for Bluetooth reports
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(bytes) { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

  function common() {   // the 47 bytes both kinds of report share
    const c = new Uint8Array(47);
    c[0] = 0x02;                                       // haptics select
    const tk = out.tr.join(',') + '|' + out.tl.join(',');
    if (tk !== trigSent || trigAgain > 0) { c[0] |= 0x04 | 0x08; if (tk !== trigSent) { trigSent = tk; trigAgain = 2; } else trigAgain--; }   // the triggers only when they change (sent a couple of times), so OFF leaves them alone
    c[0] |= 0x01;                                      // compatible vibration (older firmware; newer ones use the flag below)
    c[1] = 0x04 | 0x10;                                // light bar, player LEDs
    c[2] = out.mr; c[3] = out.ml;
    c.set(out.tr, 10); c.set(out.tl, 21);
    c[38] |= 0x04;                                     // compatible vibration 2 (newer firmware)
    if (first) { c[38] |= 0x02; c[41] = 0x02; }        // take the light bar over from the blue start-up glow
    c[43] = out.leds; c[44] = out.rgb[0]; c[45] = out.rgb[1]; c[46] = out.rgb[2];
    return c;
  }
  async function send() {
    if (!dev) return;
    if (busy) { again = true; return; }
    busy = true;
    try {
      const c = common();
      if (bt) {
        const d = new Uint8Array(77); d[0] = (seq & 15) << 4; seq++; d[1] = 0x10; d.set(c, 2);   // (77 + the ID: 78, as its descriptor says)
        const crc = crc32([0xa2, 0x31, ...d.subarray(0, 73)]);
        d[73] = crc & 255; d[74] = (crc >>> 8) & 255; d[75] = (crc >>> 16) & 255; d[76] = (crc >>> 24) & 255;
        await dev.sendReport(0x31, d);
      } else {
        const d = new Uint8Array(usbLen); d.set(c.subarray(0, Math.min(47, usbLen)), 0); await dev.sendReport(0x02, d);   // exactly the size its descriptor gives (Windows refuses any other)
      }
      first = false; lastSend = performance.now(); sendErr = ''; sentOk++;
    } catch (e) { console.warn('PS5 pad', e); sendErr = String(e && e.message || e); draw(); }
    busy = false;
    if (again) { again = false; send(); }
  }
  function sync(force) {
    const k = [out.mr, out.ml, out.rgb.join(','), out.leds, out.tr.join(','), out.tl.join(',')].join('|');
    if (k !== sentKey || force) { sentKey = k; send(); }
  }

  // ---- rumble, from the game's playEffect
  function rumble(strong, weak, ms) {
    const k = set.strength;
    out.ml = Math.min(255, Math.round(Math.max(0, strong) * 255 * k));
    out.mr = Math.min(255, Math.round(Math.max(0, weak) * 255 * k));
    sync();
    clearTimeout(stopT); stopT = setTimeout(() => { out.ml = out.mr = 0; sync(); }, Math.max(30, ms || 200));
  }
  const actuator = {
    type: 'dual-rumble', effects: ['dual-rumble'],
    playEffect(type, p) { if (!dev) return Promise.resolve('preempted'); p = p || {}; const go = () => rumble(p.strongMagnitude || 0, p.weakMagnitude || 0, p.duration || 200); if (p.startDelay > 0) setTimeout(go, p.startDelay); else go(); return Promise.resolve('complete'); },
    reset() { out.ml = out.mr = 0; sync(); return Promise.resolve('complete'); },
  };
  let wrapped = false;
  function wrapPads() {
    if (wrapped) return; wrapped = true;
    const orig = navigator.getGamepads.bind(navigator), cache = new WeakMap();
    navigator.getGamepads = () => [...orig()].map((g) => {
      if (!g || !dev || !/054c|dualsense|wireless controller/i.test(g.id)) return g;
      let p = cache.get(g);
      if (!p) { p = new Proxy(g, { get: (t, k) => (k === 'vibrationActuator' ? actuator : k === 'hapticActuators' ? [] : typeof t[k] === 'function' ? t[k].bind(t) : t[k]) }); cache.set(g, p); }
      return p;
    });
  }

  // ---- connecting
  async function open(d) {
    try {
      if (!d.opened) await d.open();
      dev = d; first = true; seq = 0;
      bt = d.collections.some((c) => (c.outputReports || []).some((r) => r.reportId === 0x31));
      for (const c of d.collections) for (const r of c.outputReports || []) if (r.reportId === 0x02) {   // the USB report's size, from the descriptor
        const bits = (r.items || []).reduce((n, it) => n + (it.reportSize || 0) * (it.reportCount || 0), 0); if (bits >= 8 * 40) usbLen = bits >> 3;
      }
      if (bt) { try { await d.receiveFeatureReport(0x05); } catch (e) {} }   // switches it into full reports
      try { const f = new Uint8Array((await d.receiveFeatureReport(0x20)).buffer); const ver = f[44] | (f[45] << 8); if (ver) v2 = ver >= 0x0215; } catch (e) {}
      wrapPads(); setStatus('on'); sync(true);
    } catch (e) { console.warn('PS5 pad', e); setStatus('fail'); }
  }
  async function pick() {
    try { const [d] = await navigator.hid.requestDevice({ filters: PIDS.map((p) => ({ vendorId: SONY, productId: p })) }); if (d) open(d); }
    catch (e) { setStatus('fail'); }
  }
  async function auto() { try { const l = await navigator.hid.getDevices(); const d = l.find((x) => x.vendorId === SONY && PIDS.includes(x.productId)); if (d) open(d); } catch (e) {} }
  navigator.hid.addEventListener('connect', (e) => { if (!dev && e.device.vendorId === SONY && PIDS.includes(e.device.productId)) open(e.device); });
  navigator.hid.addEventListener('disconnect', (e) => { if (e.device === dev) { dev = null; setStatus('lost'); } });

  // ---- the game: light bar and triggers, a few times a second
  const SECTION = [255, 90, 31];
  setInterval(() => {
    if (!dev) return;
    const G = window.FEATURES && window.FEATURES.game;
    if (set.light && G && G.solid && G.solid.color) { const c = G.solid.color; out.rgb = [c.r, c.g, c.b].map((v) => Math.round(Math.min(1, v) * 255)); }
    else out.rgb = set.light ? SECTION : [0, 0, 0];
    out.tr = off(); out.tl = off();
    if (set.triggers && G) {
      const Y = G.you, o = G.orb, D = G.demon;
      // gently: a light press stays free, and it only firms up as a throw charges
      if (Y && o && o.state === 'held' && o.holder === Y) out.tr = rigid(110, 20 + Math.round(Math.min(1, Y.charge || Y.labShoot || 0) * 70));
      if (D && D.alive && D.state === 'windup') { out.tr = buzz(20, 50); out.tl = buzz(20, 50); }
    }
    const H = window.PS5_GAME;
    if (H) {
      if (set.light && H.light) { const c = H.light(); if (c) out.rgb = c; }
      if (set.triggers && H.triggers) { const t = H.triggers(); const ef = (e) => (!e ? off() : e.type === 'rigid' ? rigid(e.start, e.force) : e.type === 'buzz' ? buzz(e.freq, e.amp) : off()); if (t) { out.tr = ef(t.r); out.tl = ef(t.l); } }
    }
    sync(performance.now() - lastSend > 2000);   // now and then even unchanged, in case it missed one
  }, 120);

  // ---- the chip and the panel
  const WORDS = { off: 'PS5 PAD', on: 'PS5 PAD ●', lost: 'PS5 PAD: LOST', fail: 'PS5 PAD: FAILED' };
  function setStatus(s) { status = s; draw(); }
  function draw() {
    if (chip) { chip.textContent = WORDS[status]; chip.style.color = status === 'on' ? '#7dff6a' : status === 'lost' || status === 'fail' ? '#ff6a6a' : ''; }
    if (!panel) return;
    panel.querySelector('.ps-st').textContent = { off: 'Plug the controller in with a USB cable (or pair it), then CONNECT.', on: 'Connected' + (bt ? ' (Bluetooth)' : ' (USB)') + '. The game’s rumble now goes straight to it.', lost: 'Lost the controller. Plug it back in; it reconnects by itself.', fail: 'Could not connect. Close other apps that use it (Steam, DS4Windows, DSX) and try again.' }[status];
    panel.querySelector('.ps-s').textContent = 'RUMBLE ' + Math.round(set.strength * 100) + '%';
    panel.querySelector('.ps-l').textContent = 'LIGHT BAR ' + (set.light ? 'ON' : 'OFF');
    panel.querySelector('.ps-tg').textContent = 'TRIGGERS ' + (set.triggers ? 'LIVE' : 'OFF');
    panel.querySelector('.ps-c').textContent = dev ? 'TEST' : 'CONNECT';
    panel.querySelector('.ps-d').textContent = dev ? (bt ? 'BT' : 'USB ' + usbLen + ' B') + ' \u00b7 SENT ' + sentOk + (sendErr ? ' \u00b7 ERROR: ' + sendErr.slice(0, 80) : '') : '';
  }
  function show(on) {
    if (!on) { if (panel) panel.remove(); panel = null; return; }
    panel = document.createElement('div'); panel.className = 'ps-panel';
    panel.innerHTML = '<div class="ps-t">PS5 CONTROLLER: RUMBLE, LIGHT, TRIGGERS</div><div class="ps-st"></div>' +
      '<div class="ps-row"><button class="ps-c"></button></div>' +
      '<div class="ps-row"><button class="ps-s"></button><button class="ps-l"></button><button class="ps-tg"></button></div>' +
      '<div class="ps-d"></div><div class="ps-row"><button class="ps-x">CLOSE</button></div>';
    panel.querySelector('.ps-c').onclick = () => { if (dev) { rumble(1, 1, 450); setTimeout(draw, 300); } else pick(); };
    panel.querySelector('.ps-s').onclick = () => { const L = [0.5, 1, 1.5, 2]; set.strength = L[(L.indexOf(set.strength) + 1) % L.length] || 1; save(); draw(); rumble(0.6, 0.6, 200); };
    panel.querySelector('.ps-l').onclick = () => { set.light = set.light ? 0 : 1; save(); draw(); };
    panel.querySelector('.ps-tg').onclick = () => { set.triggers = set.triggers ? 0 : 1; save(); draw(); };
    panel.querySelector('.ps-x').onclick = () => show(false);
    document.body.appendChild(panel); draw();
  }
  function boot() {
    const css = document.createElement('style');
    css.textContent = '.ps-chip{position:fixed;right:12px;bottom:38px;z-index:60;font:600 10px ui-monospace,Menlo,monospace;letter-spacing:1px;color:#c9ceff;background:rgba(18,20,40,.72);border:1px solid rgba(120,128,220,.35);border-radius:6px;padding:5px 8px;cursor:pointer;opacity:.55}.ps-chip:hover{opacity:1}' +
      '.ps-panel{position:fixed;inset:0;margin:auto;width:min(360px,90vw);height:max-content;z-index:61;background:rgba(10,12,26,.96);border:1px solid rgba(120,128,220,.5);border-radius:10px;padding:16px;color:#c9ceff;font:11px/1.5 var(--font-pixel,monospace);text-align:center}' +
      '.ps-t{color:#e8b64a;margin-bottom:10px}.ps-st{min-height:3em;color:#7dff6a;margin-bottom:6px}.ps-row{display:flex;gap:8px;justify-content:center;margin-top:8px;flex-wrap:wrap}' +
      '.ps-row button{font:inherit;color:#c9ceff;background:#14162c;border:1px solid rgba(120,128,220,.5);border-radius:6px;padding:5px 10px;cursor:pointer}.ps-row .ps-c{color:#7dff6a;padding:7px 18px}.ps-d{margin-top:8px;font-size:9px;color:#8a90c0;word-break:break-word}';
    document.head.appendChild(css);
    if (!window.PS5_NO_CHIP) { chip = document.createElement('div'); chip.className = 'ps-chip'; chip.onclick = () => show(!panel); document.body.appendChild(chip); }
    draw();
    auto();
  }
  window.__ps5 = { out, set, get dev() { return dev; }, get bt() { return bt; }, get usbLen() { return usbLen; }, get err() { return sendErr; }, rumble, common, show };   // show: Hedron's Settings › Controller › Rumble; the rest for tests
  if (document.body) boot(); else addEventListener('DOMContentLoaded', boot);
})();
