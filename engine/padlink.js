// Phone pad link: the phone (in the GameSir) sends its controller to a game on the computer over Wi-Fi.
// The two find each other through a public message relay (ntfy.sh, only for the handshake: a few small messages),
// then talk directly over WebRTC on the local network. Used by pad/index.html (phone) and engine/remotepad.js (computer).
// Tests swap the relay by setting window.__padRelay = { sub(topic, onMsg) -> { ready, close }, pub(topic, obj) -> Promise }.
(function () {
  const ALPHA = 'abcdefghjkmnpqrstuvwxyz23456789';
  const code = (n) => { const a = new Uint8Array(n); crypto.getRandomValues(a); let s = ''; for (const x of a) s += ALPHA[x % ALPHA.length]; return s; };
  const topic = (c, sub) => 'hedron-pad-' + c + (sub ? '-' + sub : '');

  const ntfy = {
    sub(t, onMsg) {
      const es = new EventSource('https://ntfy.sh/' + t + '/sse');
      let done; const ready = new Promise((res) => { done = res; es.addEventListener('open', () => done()); setTimeout(done, 4000); });
      es.onmessage = (e) => { try { const j = JSON.parse(e.data); if (j.event === 'message' && j.message) onMsg(JSON.parse(j.message)); } catch (err) {} };
      return { ready, close: () => es.close(), get ok() { return es.readyState !== 2; } };
    },
    pub(t, obj) { return fetch('https://ntfy.sh/' + t, { method: 'POST', body: JSON.stringify(obj) }); },
  };
  const relay = () => window.__padRelay || ntfy;

  // SDP is squeezed (deflate + base64) so it stays well under the relay's message size
  async function pack(s) {
    if (!window.CompressionStream) return s;
    const buf = await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer();
    let b = ''; for (const x of new Uint8Array(buf)) b += String.fromCharCode(x); return 'z:' + btoa(b);
  }
  async function unpack(s) {
    if (!s.startsWith('z:')) return s;
    const bin = Uint8Array.from(atob(s.slice(2)), (c) => c.charCodeAt(0));
    return new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  }
  const ICE = [{ urls: 'stun:stun.l.google.com:19302' }];
  function gathered(pc, ms) {   // wait for the address list (or give up after ms and send what there is)
    return new Promise((res) => { if (pc.iceGatheringState === 'complete') return res(); const t = setTimeout(res, ms || 2500);
      pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } }); });
  }

  // controller state <-> 12 bytes: seq(2) buttons 0..16 as bits(3) LT RT(2) axes x4 as int8(4) spare(1)
  function encode(seq, pad) {
    const b = new Uint8Array(12), v = new Int8Array(b.buffer);
    b[0] = seq & 255; b[1] = (seq >> 8) & 255;
    let bits = 0; for (let i = 0; i < 17; i++) { const x = pad.buttons[i]; if (i !== 6 && i !== 7 && x && (x.pressed || x.value > 0.5)) bits |= 1 << i; }   // the triggers go as how far they're pulled
    b[2] = bits & 255; b[3] = (bits >> 8) & 255; b[4] = (bits >> 16) & 255;
    const tv = (x) => !x ? 0 : Math.max(x.value || 0, x.pressed && !x.value ? 1 : 0);
    b[5] = Math.round(Math.min(1, tv(pad.buttons[6])) * 255); b[6] = Math.round(Math.min(1, tv(pad.buttons[7])) * 255);
    for (let i = 0; i < 4; i++) v[7 + i] = Math.round(Math.max(-1, Math.min(1, pad.axes[i] || 0)) * 127);
    return b;
  }
  function decode(buf) {
    const b = new Uint8Array(buf), v = new Int8Array(b.buffer, b.byteOffset, b.byteLength);
    const bits = b[2] | (b[3] << 8) | (b[4] << 16), btn = [];
    for (let i = 0; i < 17; i++) btn.push(!!(bits & (1 << i)));
    return { seq: b[0] | (b[1] << 8), btn, lt: b[5] / 255, rt: b[6] / 255, axes: [0, 1, 2, 3].map((i) => v[7 + i] / 127) };
  }

  window.PADLINK = { code, topic, relay, pack, unpack, ICE, gathered, encode, decode };
})();
