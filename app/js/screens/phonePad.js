// Settings > Controller > Phone pad: this phone (in the GameSir) becomes the controller of Void Wizard on a computer.
// The computer shows a code (its PHONE PAD button); type it here once, then CONNECT. The link itself is engine/padsend.js
// (on top of engine/padlink.js), the same one the pad/ page uses. Leave with the back button: the controller's presses
// all go to the computer while this is open.
import { svgText } from '../pixel.js';
import { A, esc, plateBtn, iconBtn } from '../ui.js';

const YELLOW = '#ffd23f', KEY = 'ha.padlink.phone';
const LIGHTS = [[0, 'A'], [1, 'B'], [2, 'X'], [3, 'Y'], [4, 'LB'], [5, 'RB'], [6, 'LT'], [7, 'RT'], [12, 'UP'], [13, 'DOWN'], [14, 'LEFT'], [15, 'RIGHT'], [8, 'VIEW'], [9, 'MENU']];

function load(src) {
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = new URL(src, location.href).href; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
}
const readCode = (v) => { v = (v || '').trim().toLowerCase(); const m = v.match(/[?&]c=([a-z0-9]+)/); return m ? m[1] : v.replace(/[^a-z0-9]/g, ''); };

export function openPhonePad(app) {
  let root = null, link = null, status = ['Not connected', '', ''], last = '';
  const code = () => localStorage.getItem(KEY) || '';
  const setStatus = (t, kind, sub) => { status = [t, kind || '', sub == null ? status[2] : sub]; paint(); };
  function paint() {
    if (!root) return;
    const t = root.querySelector('[data-pp="st"]'), s = root.querySelector('[data-pp="sub"]');
    if (t) { t.textContent = status[0]; t.style.color = status[1] === 'ok' ? '#7dff6a' : status[1] === 'bad' ? '#ff6a6a' : ''; }
    if (s) s.textContent = status[2] || (code() ? 'Code ' + code() : 'Type the code from the computer');
  }
  async function connect() {
    if (!code()) { askCode(); if (!code()) return; }
    if (link && link.on) { link.stop(); link = null; setStatus('Not connected', '', ''); app.render(); return; }
    try { if (!window.PADLINK) await load('../engine/padlink.js'); if (!window.PADSEND) await load('../engine/padsend.js'); }
    catch (e) { app.toast('Could not load the phone pad'); return; }
    link = window.PADSEND.create({ code: code(), onStatus: setStatus }); link.connect(); app.render();
  }
  function askCode() {
    const v = prompt('The code from the computer (Void Wizard > PHONE PAD)', code());
    if (v == null) return; const c = readCode(v);
    if (c.length < 4) { app.toast('That code looks too short'); return; }
    localStorage.setItem(KEY, c); if (link) { link.stop(); link = null; setStatus('Not connected', '', ''); } app.render();
  }
  const ov = {
    place: 'Phone pad',
    render() {
      const on = !!(link && link.on);
      return `<div class="screen-tool" style="--acc:${YELLOW}">
        <h1 class="sr">Phone pad</h1>
        <div class="plate bar">
          ${iconBtn('back', A(() => app.close()), { color: '#fff', label: 'Back to Settings' })}
          <span style="flex:1;min-width:0;display:flex;flex-direction:column"><span class="title ell" data-pp="st">${esc(status[0])}</span><span class="sub ell" data-pp="sub"></span></span>
        </div>
        <div class="plate bar" style="gap:10px">
          ${plateBtn('controller', on ? 'Disconnect' : 'Connect', A(connect))}
          ${plateBtn('key', code() ? 'Code ' + code() : 'Add code', A(askCode))}
        </div>
        <div class="plate inspector gap20" style="display:grid;grid-template-columns:1fr 1fr;gap:6px 16px;align-content:start">
          ${LIGHTS.map(([i, l]) => `<div class="irow" style="border:0"><span class="cap" style="color:var(--muted)">${esc(l)}</span><span class="vscreen" data-b="${i}">${svgText('OFF', '#6f6d69')}</span></div>`).join('')}
        </div>
        <div class="plate bar text-start"><span class="sub" style="white-space:normal">On the computer, open Void Wizard and click PHONE PAD for the code. While this is open, the controller plays the computer's game; leave with the back button.</span></div>
      </div>`;
    },
    mount(r) { root = r; last = ''; paint(); },
    frame() {   // light up what's pressed, so you can see the controller reaches this phone
      if (!root) return;
      const l = navigator.getGamepads ? navigator.getGamepads() : []; let g = null; for (const x of l) if (x && x.connected) { g = x; break; }
      const now = LIGHTS.map(([i]) => (g && g.buttons[i] && (g.buttons[i].pressed || g.buttons[i].value > 0.5) ? 1 : 0)).join('');
      if (now === last) return; last = now;
      LIGHTS.forEach(([i], k) => { const el = root.querySelector(`[data-b="${i}"]`); if (el) el.innerHTML = now[k] === '1' ? svgText('ON', YELLOW) : svgText('OFF', '#6f6d69'); });
    },
    onClose() { if (link) link.stop(); link = null; root = null; },
  };
  app.open(ov);
}
