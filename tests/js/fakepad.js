// A fake controller for tests (standard mapping, like the GameSir and a PS5 pad in Chrome).
// Loaded as a Playwright init script, so it is in place before any game code runs.
// In the page:  __pad.hold('a') / __pad.release('a') / __pad.tap('a', ms) / __pad.stick(x, y) / __pad.rstick(x, y)
//               __pads[1] is a second controller (connect it with __pads[1].connect()).
//               __rumbles lists every rumble a game asked for.
// window.__PAD_MODE (set before this script): 'on' (default) connected from the start,
// 'hidden' connected on the first button press (like iOS Safari), 'off' no controller at all.
(() => {
  const NAMES = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, view: 8, menu: 9,
    l3: 10, r3: 11, up: 12, down: 13, left: 14, right: 15, home: 16 };
  const mode = window.__PAD_MODE || 'on';
  window.__rumbles = [];
  const t0 = performance.now();
  function makePad(index) {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
    const axes = [0, 0, 0, 0];
    const pad = {
      id: 'Fake controller (STANDARD GAMEPAD Vendor: 0000 Product: 0000)', index, mapping: 'standard',
      connected: false, buttons, axes, timestamp: 0,
      vibrationActuator: {
        type: 'dual-rumble',
        playEffect(type, p) { window.__rumbles.push({ pad: index, type, ...p }); return Promise.resolve('complete'); },
        reset() { return Promise.resolve('complete'); },
      },
    };
    const touch = () => { pad.timestamp = performance.now() - t0; };
    const api = {
      pad,
      connect() {
        if (pad.connected) return;
        pad.connected = true; touch();
        try { const e = new Event('gamepadconnected'); e.gamepad = pad; dispatchEvent(e); } catch (err) {}
      },
      disconnect() {
        if (!pad.connected) return;
        pad.connected = false;
        try { const e = new Event('gamepaddisconnected'); e.gamepad = pad; dispatchEvent(e); } catch (err) {}
      },
      set(name, on, value) {
        const i = typeof name === 'number' ? name : NAMES[name];
        if (i === undefined) throw new Error('no button ' + name);
        if (on && mode !== 'off') api.connect();
        const v = on ? (value === undefined ? 1 : value) : 0;
        buttons[i] = { pressed: !!on, touched: !!on, value: v }; touch();
      },
      hold(name, value) { api.set(name, true, value); },
      release(name) { api.set(name, false); },
      tap(name, ms = 120) { api.hold(name); setTimeout(() => api.release(name), ms); },
      stick(x, y) { axes[0] = x; axes[1] = y; touch(); },
      rstick(x, y) { axes[2] = x; axes[3] = y; touch(); },
      clear() { for (let i = 0; i < 17; i++) buttons[i] = { pressed: false, touched: false, value: 0 }; axes.fill(0); touch(); },
    };
    return api;
  }
  window.__pads = [0, 1, 2, 3].map(makePad);
  window.__pad = window.__pads[0];
  if (mode === 'on') window.__pad.connect();
  navigator.getGamepads = () => window.__pads.map(p => (p.pad.connected ? p.pad : null));
})();
