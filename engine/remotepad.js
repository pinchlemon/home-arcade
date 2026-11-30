// Phone pad, computer side: a PHONE PAD chip (computers only) opens a QR code; the phone scans it, opens pad/,
// and from then on its controller shows up here as an ordinary gamepad (navigator.getGamepads is wrapped only
// once a phone has connected, so without one nothing changes). The code is remembered, so a reload reconnects
// on its own while the phone page stays open. See engine/padlink.js for the link itself.
(function () {
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const here = document.currentScript ? document.currentScript.src : new URL('../engine/remotepad.js', location.href).href;
  const KEY = 'ha.padlink.code';
  let code = null, inbox = null, pc = null, dc = null, chip = null, panel = null, status = 'off', rtt = 0, lastData = 0, pingT = null;

  // ---- the gamepad the game sees
  const state = { btn: new Array(17).fill(false), lt: 0, rt: 0, axes: [0, 0, 0, 0], seq: -1 };
  const buttons = Array.from({ length: 17 }, (_, i) => ({
    get pressed() { return i === 6 ? state.lt > 0.1 || state.btn[6] : i === 7 ? state.rt > 0.1 || state.btn[7] : state.btn[i]; },
    get touched() { return this.pressed; },
    get value() { return i === 6 ? Math.max(state.lt, state.btn[6] ? 1 : 0) : i === 7 ? Math.max(state.rt, state.btn[7] ? 1 : 0) : state.btn[i] ? 1 : 0; },
  }));
  let vp = null, wrapped = false;
  function install() {
    if (wrapped) return; wrapped = true;
    const orig = navigator.getGamepads ? navigator.getGamepads.bind(navigator) : () => [];
    const real = [...orig()]; let idx = real.findIndex((g) => !g); if (idx < 0) idx = real.length;
    vp = { id: 'Hedron phone pad (Standard Gamepad)', index: idx, mapping: 'standard', connected: true, buttons, vibrationActuator: null,
      get axes() { return state.axes.slice(); }, get timestamp() { return lastData; } };
    navigator.getGamepads = () => { const a = [...orig()]; while (a.length <= idx) a.push(null); a[idx] = vp; return a; };
    const e = new Event('gamepadconnected'); e.gamepad = vp; dispatchEvent(e);
  }
  function neutral() { state.btn.fill(false); state.lt = state.rt = 0; state.axes = [0, 0, 0, 0]; }
  function onData(buf) {
    const d = PADLINK.decode(buf), diff = (d.seq - state.seq) & 0xffff;
    if (state.seq >= 0 && (diff === 0 || diff > 32768)) return;   // late or repeated: a newer one already arrived
    state.seq = d.seq; state.btn = d.btn; state.lt = d.lt; state.rt = d.rt; state.axes = d.axes; lastData = performance.now();
  }
  setInterval(() => { if (lastData && performance.now() - lastData > 800) { neutral(); if (status === 'on') setStatus('lost'); } }, 250);

  // ---- the link
  function load(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = new URL(src, here).href; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
  async function start() {
    if (!window.PADLINK) await load('padlink.js');
    if (inbox) return;
    code = localStorage.getItem(KEY); if (!code) { code = PADLINK.code(8); localStorage.setItem(KEY, code); }
    inbox = PADLINK.relay().sub(PADLINK.topic(code), onSignal);
    if (status === 'off') setStatus('wait');
  }
  async function onSignal(m) {
    if (m.t !== 'offer' || !m.from) return;
    if (pc) try { pc.close(); } catch (e) {}
    const me = pc = new RTCPeerConnection({ iceServers: PADLINK.ICE });
    me.ondatachannel = (e) => { if (me !== pc) return; dc = e.channel; dc.binaryType = 'arraybuffer';
      dc.onopen = () => { install(); setStatus('on'); clearInterval(pingT); pingT = setInterval(() => { try { dc.send('p' + performance.now()); } catch (err) {} }, 1000); };
      dc.onmessage = (ev) => { if (typeof ev.data === 'string') { if (ev.data[0] === 'p') rtt = performance.now() - +ev.data.slice(1); draw(); } else onData(ev.data); };
      dc.onclose = () => { if (me === pc) { neutral(); setStatus('lost'); } };
    };
    try {
      await me.setRemoteDescription({ type: 'offer', sdp: await PADLINK.unpack(m.sdp) });
      await me.setLocalDescription(await me.createAnswer());
      await PADLINK.gathered(me);
      await PADLINK.relay().pub(PADLINK.topic(code, m.from), { t: 'answer', n: m.n, sdp: await PADLINK.pack(me.localDescription.sdp) });
      if (status !== 'on') setStatus('joining');
    } catch (e) { setStatus('fail'); }
  }

  // ---- the chip and the panel
  const WORDS = { off: 'PHONE PAD', wait: 'PHONE PAD: WAITING', joining: 'PHONE PAD: JOINING', on: 'PHONE PAD \u25CF', lost: 'PHONE PAD: LOST', fail: 'PHONE PAD: FAILED' };
  function setStatus(s) { status = s; draw(); if (s === 'on' && panel) setTimeout(() => { if (status === 'on') show(false); }, 1500); }
  function draw() {
    if (chip) { chip.textContent = WORDS[status] + (status === 'on' && rtt ? ' ' + Math.round(rtt / 2) + ' MS' : ''); chip.style.color = status === 'on' ? '#7dff6a' : status === 'lost' || status === 'fail' ? '#ff6a6a' : ''; }
    if (panel) panel.querySelector('.pp-st').textContent = { off: '', wait: 'Waiting for the phone\u2026', joining: 'Phone found, connecting\u2026', on: 'Connected!', lost: 'Lost the phone: is its page still open? It reconnects by itself.', fail: 'Could not connect. Both on the same Wi-Fi?' }[status];
  }
  function url() { return new URL('../pad/?c=' + code, here).href; }
  async function show(on) {
    if (!on) { if (panel) panel.remove(); panel = null; return; }
    await start();
    if (!window.qrcode) await load('lib/qrcode.js');
    const q = qrcode(0, 'M'); q.addData(url()); q.make();
    panel = document.createElement('div'); panel.className = 'pp-panel';
    panel.innerHTML = '<div class="pp-t">USE YOUR PHONE AS THE CONTROLLER</div><div class="pp-qr">' + q.createSvgTag({ cellSize: 5, margin: 3, scalable: true }) + '</div>' +
      '<div class="pp-h">Put the phone in the GameSir, scan this with the camera, tap CONNECT. Or open <b>' + new URL('../pad/', here).href + '</b> and type <b>' + code + '</b></div>' +
      '<div class="pp-st"></div><div class="pp-row"><button class="pp-new">NEW CODE</button><button class="pp-x">CLOSE</button></div>';
    panel.querySelector('.pp-x').onclick = () => show(false);
    panel.querySelector('.pp-new').onclick = () => { localStorage.removeItem(KEY); if (inbox) inbox.close(); inbox = null; show(false); status = 'off'; show(true); };
    document.body.appendChild(panel); draw();
  }
  function boot() {
    const css = document.createElement('style');
    css.textContent = '.pp-chip{position:fixed;right:12px;bottom:10px;z-index:60;font:600 10px ui-monospace,Menlo,monospace;letter-spacing:1px;color:#c9ceff;background:rgba(18,20,40,.72);border:1px solid rgba(120,128,220,.35);border-radius:6px;padding:5px 8px;cursor:pointer;opacity:.55}.pp-chip:hover{opacity:1}' +
      '.pp-panel{position:fixed;inset:0;margin:auto;width:min(340px,90vw);height:max-content;z-index:61;background:rgba(10,12,26,.96);border:1px solid rgba(120,128,220,.5);border-radius:10px;padding:16px;color:#c9ceff;font:11px/1.5 var(--font-pixel,monospace);text-align:center}' +
      '.pp-t{color:#e8b64a;margin-bottom:10px}.pp-qr svg{width:220px;height:220px;display:block;margin:0 auto;border-radius:6px}.pp-h{margin:10px 0;word-break:break-all}.pp-h b{color:#fff}.pp-st{min-height:1.5em;color:#7dff6a}.pp-row{display:flex;gap:8px;justify-content:center;margin-top:8px}' +
      '.pp-row button{font:inherit;color:#c9ceff;background:#14162c;border:1px solid rgba(120,128,220,.5);border-radius:6px;padding:5px 10px;cursor:pointer}';
    document.head.appendChild(css);
    chip = document.createElement('div'); chip.className = 'pp-chip'; chip.onclick = () => show(!panel); document.body.appendChild(chip); draw();
    if (localStorage.getItem(KEY)) start();   // used before: listen quietly, so an open phone page reconnects after a reload
  }
  if (fine || window.__padRelay) { if (document.body) boot(); else addEventListener('DOMContentLoaded', boot); }
})();
