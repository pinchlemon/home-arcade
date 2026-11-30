// Phone pad, phone side: sends this phone's controller to a game on a computer (the computer shows the code).
// Used by pad/index.html and by the app's Settings > Controller > Phone pad. Needs engine/padlink.js first.
// PADSEND.create({ code, onStatus(text, kind, sub) }) -> { connect(), stop(), get live() }; kind is '', 'ok' or 'bad'.
(function () {
  function create(o) {
    const code = o.code, say = o.onStatus || (() => {}), nonce = PADLINK.code(6);
    let inbox = null, pc = null, dc = null, attempt = 0, live = false, seq = 0, sentAt = 0, last = '', wake = null, on = false, raf = 0, retry = 0;
    const pad = () => { const l = navigator.getGamepads ? navigator.getGamepads() : []; for (const g of l) if (g && g.connected && !/phone pad/i.test(g.id)) return g; return null; };
    async function keepAwake() { try { if (navigator.wakeLock && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) {} }
    const vis = () => { if (!document.hidden && on) keepAwake(); };

    async function connect() {
      if (on) return; on = true; keepAwake(); document.addEventListener('visibilitychange', vis);
      say('Finding the computer…', '', 'code ' + code);
      inbox = PADLINK.relay().sub(PADLINK.topic(code, nonce), onAnswer); await inbox.ready;
      if (!on) return;
      tryOnce(); raf = requestAnimationFrame(tick);
    }
    async function tryOnce() {
      if (live || !on) return;
      const n = ++attempt; if (pc) try { pc.close(); } catch (e) {}
      const me = pc = new RTCPeerConnection({ iceServers: PADLINK.ICE });
      const ch = me.createDataChannel('pad', { ordered: false, maxRetransmits: 0 }); ch.binaryType = 'arraybuffer';
      ch.onopen = () => { if (me !== pc) return; dc = ch; live = true; say('Connected', 'ok', 'Play on the computer. Keep this screen open.'); };
      ch.onclose = () => { if (me !== pc || !on) return; live = false; dc = null; say('Lost the computer', 'bad', 'Trying again…'); retry = setTimeout(tryOnce, 1000); };
      ch.onmessage = (e) => { if (typeof e.data === 'string' && e.data[0] === 'p') try { ch.send(e.data); } catch (err) {} };   // echo pings, so the computer can show the delay
      try {
        await me.setLocalDescription(await me.createOffer());
        await PADLINK.gathered(me);
        if (me !== pc || !on) return;
        await PADLINK.relay().pub(PADLINK.topic(code), { t: 'offer', from: nonce, n, sdp: await PADLINK.pack(me.localDescription.sdp) });
      } catch (e) { say('No internet for the handshake', 'bad', 'Both devices need to be online to find each other.'); }
      retry = setTimeout(() => { if (!live && me === pc && on) { if (n > 1) say('Still looking…', '', 'Is Void Wizard open on the computer with the code ' + code + '?'); tryOnce(); } }, 8000);
    }
    async function onAnswer(m) {
      if (m.t !== 'answer' || m.n !== attempt || !pc || pc.signalingState !== 'have-local-offer') return;
      try { say('Connecting…', '', 'code ' + code); await pc.setRemoteDescription({ type: 'answer', sdp: await PADLINK.unpack(m.sdp) }); } catch (e) {}
    }
    function tick() {
      if (!on) return;
      const g = pad();
      if (g && live && dc && dc.readyState === 'open') {
        const b = PADLINK.encode(seq, g), key = Array.prototype.slice.call(b, 2).join(','), now = performance.now();
        if (key !== last || now - sentAt > 100) { try { dc.send(b); seq = (seq + 1) & 0xffff; sentAt = now; last = key; } catch (e) {} }
      }
      raf = requestAnimationFrame(tick);
    }
    function stop() {
      on = false; live = false; cancelAnimationFrame(raf); clearTimeout(retry); document.removeEventListener('visibilitychange', vis);
      if (inbox) inbox.close(); inbox = null; if (pc) try { pc.close(); } catch (e) {} pc = dc = null;
      if (wake) try { wake.release(); } catch (e) {} wake = null;
    }
    return { connect, stop, pad, get live() { return live; }, get on() { return on; } };
  }
  window.PADSEND = { create };
})();
