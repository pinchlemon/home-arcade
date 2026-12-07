// Lab shelf: Screen. What's drawn over the game: the words in the corner, the centipede's health bar, and the solid's badge.
// Aura meter: the Solid's resonance (0 to 5) as the progress meter from Aura Clash UI (lib/aura-clash, MIT): a bar in
// three levels that flares at each, with ground cracks and ribbons at LV.2 and a full overdrive aura and lightning at
// LV.3 (resonance 5: the Pentacle and big abilities). It's loaded the first time it's switched on, and taken out (with
// its WebGL layers) when it's switched off.
// Hidden things come back as soon as the switch goes back on. Use the start mix (Saved shelf) to keep them hidden.
LAB.shelf('hud', 'Screen', (game) => {
  const T = game.THREE;
  const css = document.createElement('style');
  css.textContent = 'body.lab-notext .hud{display:none!important} body.lab-nobadge .solid-name{display:none!important}';
  document.head.appendChild(css);
  const flag = (cls) => (v) => document.body.classList.toggle(cls, !v);
  // ---- the aura meter ----
  const ELS = ['arcane', 'thunder', 'solar', 'solid'];
  // Every aura meter on screen is one of these: 'res' is this shelf's (the Solid's resonance); other shelves add their own
  // through LAB.auraMeter(id, { el, label }) (the Archon's boss bar and Solid bar). `el` gives a meter its own colours
  // (an element's key); without it, it follows Aura element. They share the style, motion, words and sound knobs.
  const meters = new Map();   // id -> { wrap, meter, el, label, hc, hx, lastV, want }
  let runtime = null, solidHex = -1, meter = null;   // meter: the resonance one, once it's there
  const knob = (k, d) => { const v = LAB.get('hud.' + k); return v == null ? d : v; };
  function place() {
    const M = meters.get('res'); if (!M || !M.wrap) return; const wrap = M.wrap;
    const sz = knob('auraSize', 0.5), pos = knob('auraPos', 0);
    wrap.style.transform = 'translateX(-50%) scale(' + sz + ')';
    wrap.style.top = pos === 1 ? '2px' : '';
    wrap.style.bottom = pos === 1 ? '' : (-30 * sz) + 'px';
    wrap.style.transformOrigin = pos === 1 ? '50% 0' : '50% 100%';
  }
  // SOLID: Arcane's whole set of colours turned round the colour wheel to the Solid's colour
  const hsl = (r, g, b) => { const c = new T.Color(r, g, b), o = {}; c.getHSL(o); return o; };
  function turnColour(str, dh) {
    return str.replace(/#([0-9a-f]{6})\b/gi, (m, h) => { const c = new T.Color('#' + h), o = {}; c.getHSL(o); c.setHSL((o.h + dh + 1) % 1, o.s, o.l); return '#' + c.getHexString(); })
      .replace(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(,\s*[\d.]+\s*)?\)/g, (m, r, g, b, a) => {
        const c = new T.Color(r / 255, g / 255, b / 255), o = {}; c.getHSL(o); c.setHSL((o.h + dh + 1) % 1, o.s, o.l);
        return 'rgba(' + Math.round(c.r * 255) + ', ' + Math.round(c.g * 255) + ', ' + Math.round(c.b * 255) + (a || ', 1') + ')';
      });
  }
  function turnAll(x, dh) {
    if (typeof x === 'string') return turnColour(x, dh);
    if (Array.isArray(x)) { if (x.length === 3 && x.every(n => typeof n === 'number')) { const o = hsl(...x), c = new T.Color().setHSL((o.h + dh + 1) % 1, o.s, o.l); return [c.r, c.g, c.b]; } return x.map(v => turnAll(v, dh)); }
    if (x && typeof x === 'object') { const o = {}; for (const k in x) o[k] = turnAll(x[k], dh); return o; }
    return x;
  }
  const ARC_AURA = { outer: '#6e24f4', mid: '#e84aff', core: '#fff2ff', rim: '#16072c' };   // Arcane's aura, from the meter's own list
  const ARC_CSS = '--el-pri:#a84dff;--el-sec:#f056ff;--el-deep:#4c129e;--el-hot:#fae8ff;--el-glow:rgba(176,84,255,0.52);--el-glow-soft:rgba(168,72,255,0.24);' +
    '--el-grad:linear-gradient(100deg,#6e22e8 0%,#a83dff 52%,#e852ff 100%);--el-pill-bg:linear-gradient(180deg,#ecd2ff 0%,#c88eff 100%);--el-pill-fg:#18082e;' +
    '--el-pill-bg-dark:linear-gradient(180deg,rgba(134,62,224,0.85) 0%,rgba(74,24,148,0.90) 100%);--el-tint:#d8a4ff;';
  let solidCss = '';
  function solidElement() {
    const R = window.AuraClash; if (!R) return;
    const c = game.solid.color, o = {}; c.getHSL(o);
    const dh = o.h - 272 / 360, spec = turnAll(R.ELEMENTS.arcane, dh);
    spec.id = 'solid'; spec.label = 'Solid'; spec.aura = turnAll(ARC_AURA, dh);
    R.ELEMENTS.solid = spec;
    solidCss = '.ac-body[data-el="solid"]{' + turnColour(ARC_CSS, dh) + '}';
    for (const M of meters.values()) { const st = M.meter && M.meter.shadowRoot && M.meter.shadowRoot.getElementById('lab-solid-el'); if (st) st.textContent = solidCss; }
    solidHex = c.getHex();
  }
  const elOf = (M) => M.el || ELS[knob('auraEl', 0)];
  function ownElement(M) {   // a meter with its own colours: put them back after the shared element changed
    const R = window.AuraClash; if (!R || !M.meter || !M.el) return; const E = R.ELEMENTS[M.el]; if (!E) return;
    M.meter._body.dataset.el = E.id; for (const a of M.meter._auras || []) if (a._followEl !== false) a.setPalette(E.aura);
  }
  function element() {
    const R = window.AuraClash; if (!R) return;
    const e = ELS[knob('auraEl', 0)];
    if (e === 'solid' || [...meters.values()].some(M => M.el === 'solid')) solidElement();
    R.setElement(e);
    for (const M of meters.values()) ownElement(M);
  }
  // how it's drawn: OVERLAY over the screen, or IN GAME: copied into the game's own picture, so every screen effect
  // (pixels, colours, the curved screen, PS1, PS2, film) works on it too
  function styleIt() {
    const inGame = knob('auraStyle', 0) === 1;
    for (const M of meters.values()) {
      const st = M.meter && M.meter.shadowRoot && M.meter.shadowRoot.getElementById('lab-aura-style'); if (!st) continue;
      st.textContent = '.meter-chips,.line{display:none!important}' + (M.noLv ? '.lv{display:none!important}' : '') +
        (inGame ? 'canvas,.pill,.lv{opacity:0!important}' : '') + (knob('auraWords', 1) ? '' : '.sfx-pop{display:none!important}');
    }
    if (inGame && meters.size && LAB.screen && !stage.added) { LAB.screen.addPre(stage); stage.added = true; }
    if (LAB.screen) LAB.screen.sync();
  }
  function loadRuntime() {
    if (runtime) return runtime;
    document.documentElement.dataset.auraTheme = 'dark';                 // read when its runtime starts
    runtime = import(new URL('../lib/aura-clash/meter.js', location.href).href).then(() => customElements.whenDefined('aura-meter')).then(() => {
      const R = window.AuraClash;
      R.sounds(new URL('../lib/aura-clash/sounds/', location.href).href);
      R.muted = !knob('auraSound', 1);
      R.setMotion(knob('auraMotion', 0) ? 'twos' : 'smooth');
    });
    runtime.catch((e) => { runtime = null; console.error('aura meter', e); });
    return runtime;
  }
  // make (or take away) a meter; opts: { el, label, noLv }. Returns its record (wrap and meter are there once loaded).
  function useMeter(id, on, opts) {
    let M = meters.get(id);
    if (!on) { if (M) { M.want = false; if (M.wrap) M.wrap.remove(); meters.delete(id); if (id === 'res') meter = null; if (LAB.screen) LAB.screen.sync(); } return null; }
    if (M) { M.want = true; return M; }
    M = { id, want: true, wrap: null, meter: null, el: opts && opts.el, label: (opts && opts.label) || id, noLv: !!(opts && opts.noLv), hc: null, hx: null, lastV: -1 };
    meters.set(id, M);
    loadRuntime().then(() => {
      if (!M.want || meters.get(id) !== M) return;                        // switched off while it loaded
      const wrap = document.createElement('div');
      wrap.style.cssText = 'position:fixed;left:50%;width:420px;pointer-events:none;z-index:5';
      const m = document.createElement('aura-meter');
      m.setAttribute('label', M.label);
      wrap.appendChild(m); document.body.appendChild(wrap);
      for (const sid of ['lab-aura-style', 'lab-solid-el']) { const st = document.createElement('style'); st.id = sid; m.shadowRoot.appendChild(st); }
      M.wrap = wrap; M.meter = m; if (id === 'res') meter = m;
      const ap = m._applyElement.bind(m); m._applyElement = (e) => { ap(M.el && window.AuraClash.ELEMENTS[M.el] ? window.AuraClash.ELEMENTS[M.el] : e); };
      element(); styleIt(); if (id === 'res') place();
      if (M.onReady) M.onReady(M);
    }, () => {});
    return M;
  }
  // for other shelves: LAB.auraMeter(id, { el, label, noLv }) gives { set(0..100), show(on), wrap(), el(key), remove() }
  LAB.auraMeter = (id, opts) => {
    const M = useMeter(id, true, opts);
    return {
      set(v) { v = Math.round(Math.max(0, Math.min(100, v))); if (M.meter && v !== M.lastV) { M.lastV = v; M.meter.value = v; } },
      show(on) { if (M.wrap) M.wrap.style.display = on ? '' : 'none'; },
      wrap: () => M.wrap,
      root: () => M.meter && M.meter.shadowRoot,
      el(key) { if (M.el !== key) { M.el = key; if (key === 'solid') solidElement(); if (M.meter) { M.meter._applyElement(window.AuraClash.ELEMENTS[key]); ownElement(M); } } },
      remove() { useMeter(id, false); }
    };
  };
  function showMeter(on) { useMeter('res', !!on, { label: 'Resonance' }); }
  function meterFrame() {
    const M = meters.get('res'); if (!M || !M.meter) return;
    const o = game.orb, v = Math.round(Math.max(0, Math.min(5, (o && o.res) || 0)) / 5 * 100);
    if (v !== M.lastV) { M.lastV = v; M.meter.value = v; }
  }
  // the Solid changed: meters in its colours follow (checked every frame by the Screen shelf, whatever its knobs)
  window.FEATURES.on('frame', () => { if (window.AuraClash && game.solid && game.solid.color.getHex() !== solidHex && [...meters.values()].some(M => elOf(M) === 'solid')) element(); }, 'lab');
  // ---- IN GAME: each of the meter's layers, and a bar drawn like its own, copied into the game's picture each frame ----
  // Its layers are copied as they are (premultiplied: their glow adds light, which a plain copy through a 2D canvas
  // would turn white), each as a texture on a quad over where it sits on the screen.
  const stage = { added: false, active: () => knob('auraStyle', 0) === 1 && [...meters.values()].some(M => M.meter && M.wrap.style.display !== 'none'), render: drawIn };
  let qs = null, qc = null;
  const layers = new Map();   // canvas -> { tex, mesh }
  const FRAG = `uniform sampler2D tMap; uniform vec2 uOrigin, uSize; uniform float uPix, uLev, uBri;
    void main(){
      vec2 fc = gl_FragCoord.xy; if (uPix > 1.0) fc = (floor(fc / uPix) + 0.5) * uPix;   // its own pixels
      vec4 c = texture2D(tMap, clamp((fc - uOrigin) / uSize, 0.0, 1.0));
      if (uLev >= 2.0) { float n = uLev - 1.0; c.rgb = floor(c.rgb * n + 0.5) / n; c.a = floor(c.a * n + 0.5) / n; }   // its own colour steps
      c.rgb *= uBri;                    // dimmer, so the screen's bloom doesn't turn it white
      gl_FragColor = c;
    }`;
  function layer(cv) {
    let L = layers.get(cv); if (L) return L;
    const tex = new T.CanvasTexture(cv); tex.premultiplyAlpha = true; tex.minFilter = T.LinearFilter; tex.generateMipmaps = false;
    const mat = new T.ShaderMaterial({ transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false,
      uniforms: { tMap: { value: tex }, uRect: { value: new T.Vector4() }, uOrigin: { value: new T.Vector2() }, uSize: { value: new T.Vector2() }, uPix: { value: 1 }, uLev: { value: 0 }, uBri: { value: 1 } },
      vertexShader: 'uniform vec4 uRect; void main(){ gl_Position = vec4(mix(uRect.xy, uRect.zw, position.xy * 0.5 + 0.5), 0.0, 1.0); }', fragmentShader: FRAG });
    const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), mat); mesh.frustumCulled = false;
    if (!qs) { qs = new T.Scene(); qc = new T.Camera(); }
    qs.add(mesh); L = { tex, mesh, w: cv.width, h: cv.height }; layers.set(cv, L); return L;
  }
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function drawBar(c, now, M) {
    const sr = M.meter.shadowRoot, pill = sr.querySelector('.pill'), fill = sr.querySelector('.fill'); if (!pill) return;
    const p = pill.getBoundingClientRect(), f = fill.getBoundingClientRect(), E = window.AuraClash.ELEMENTS[elOf(M)] || window.AuraClash.ELEMENTS.arcane, H = E.hex;
    const k = p.height / 36, r = p.height / 2;
    const g0 = c.createLinearGradient(0, p.top, 0, p.bottom); g0.addColorStop(0, '#1a203a'); g0.addColorStop(1, '#0d1122');
    rr(c, p.left, p.top, p.width, p.height, r); c.fillStyle = g0; c.fill();
    c.save(); rr(c, p.left, p.top, p.width, p.height, r); c.clip();
    if (f.width > 0.5) {
      const g1 = c.createLinearGradient(p.left, 0, p.right, 0); g1.addColorStop(0, H.deep); g1.addColorStop(0.5, H.pri); g1.addColorStop(1, H.sec);
      c.fillStyle = g1; c.fillRect(f.left, p.top, f.width, p.height);
      c.fillStyle = 'rgba(255,255,255,0.28)'; c.fillRect(f.left, p.top, f.width, p.height * 0.22);       // the top light
      const sw = 160 * k, off = ((now * 160 * k) % sw);                                                     // the moving sheen
      c.fillStyle = 'rgba(255,255,255,0.45)';
      for (let x = f.left - sw + off; x < f.right; x += sw) { c.beginPath(); c.moveTo(x + sw * 0.4, p.top); c.lineTo(x + sw * 0.52, p.top); c.lineTo(x + sw * 0.44, p.bottom); c.lineTo(x + sw * 0.32, p.bottom); c.fill(); }
      c.fillStyle = '#17121f'; c.fillRect(f.right - 2.5 * k, p.top, 2.5 * k, p.height);
    }
    c.fillStyle = 'rgba(23,18,31,0.6)'; for (const t of [1 / 3, 2 / 3]) c.fillRect(p.left + p.width * t - 1.25 * k, p.top, 2.5 * k, p.height);
    c.restore();
    rr(c, p.left, p.top, p.width, p.height, r); c.lineWidth = 3 * k; c.strokeStyle = 'rgba(154,178,236,0.45)'; c.stroke();
    c.font = 'italic 900 ' + Math.round(13 * k) + 'px ui-sans-serif, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    [1, 2, 3].forEach((n, i) => { c.fillStyle = '#eef0ff'; c.fillText(String(n), p.left + p.width * (i * 2 + 1) / 6, p.top + p.height / 2); });
  }
  function drawLv(c, M) {
    if (M.noLv) return;
    const lv = M.meter.shadowRoot.querySelector('.lv'); if (!lv) return;
    const b = lv.getBoundingClientRect(), cs = getComputedStyle(lv), sc = b.height / (lv.offsetHeight || b.height || 1);
    const size = parseFloat(cs.fontSize) * sc;
    c.font = 'italic 900 ' + Math.round(size) + 'px ui-sans-serif, system-ui, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
    c.lineJoin = 'round'; c.lineWidth = Math.max(2, (parseFloat(cs.webkitTextStrokeWidth) || 4) * sc); c.strokeStyle = '#17121f';
    c.strokeText(lv.textContent, b.left, b.top + b.height / 2); c.fillStyle = cs.color || '#fff'; c.fillText(lv.textContent, b.left, b.top + b.height / 2);
  }
  function drawIn(r, rt) {
    const W = innerWidth, H = innerHeight, sx = rt.width / W, sy = rt.height / H, now = performance.now() / 1000;
    const seen = new Set(), pix = knob('auraPix', 1) * Math.max(1, sx), lev = knob('auraLevels', 0), bri = knob('auraBright', 0.75);
    for (const M of meters.values()) {
      if (!M.meter || M.wrap.style.display === 'none') continue;
      const sr = M.meter.shadowRoot, pill = sr.querySelector('.pill'); if (!pill) continue;
      // the bar and its LV, drawn into a canvas the size of the space around the bar
      const p = pill.getBoundingClientRect(), lv = sr.querySelector('.lv'), lb = lv && !M.noLv ? lv.getBoundingClientRect() : p;
      const bx0 = Math.floor(Math.min(p.left, lb.left) - 8), by0 = Math.floor(Math.min(p.top, lb.top) - 8), bx1 = Math.ceil(Math.max(p.right, lb.right) + 8), by1 = Math.ceil(Math.max(p.bottom, lb.bottom) + 8);
      const cw = Math.max(2, Math.round((bx1 - bx0) * sx)), ch = Math.max(2, Math.round((by1 - by0) * sy));
      if (!M.hc) { M.hc = document.createElement('canvas'); M.hx = M.hc.getContext('2d'); }
      const hc = M.hc, hx = M.hx;
      if (hc.width !== cw || hc.height !== ch) { hc.width = cw; hc.height = ch; const L = layers.get(hc); if (L) { L.tex.dispose(); qs.remove(L.mesh); layers.delete(hc); } }
      hx.setTransform(1, 0, 0, 1, 0, 0); hx.clearRect(0, 0, cw, ch);
      hx.setTransform(sx, 0, 0, sy, -bx0 * sx, -by0 * sy);
      drawBar(hx, now, M); drawLv(hx, M);
      const list = [...sr.querySelectorAll('canvas')].map(cv => ({ cv, b: cv.getBoundingClientRect(), z: +getComputedStyle(cv).zIndex || 0 })).filter(o => o.b.width > 1 && o.b.height > 1);
      list.push({ cv: hc, b: { left: bx0, top: by0, right: bx1, bottom: by1, width: bx1 - bx0, height: by1 - by0 }, z: 3.5 });   // over the ground cracks, under the flames
      for (const o of list) {
        const L = layer(o.cv); seen.add(o.cv);
        if (L.w !== o.cv.width || L.h !== o.cv.height) { L.tex.dispose(); L.tex = new T.CanvasTexture(o.cv); L.tex.premultiplyAlpha = true; L.tex.minFilter = T.LinearFilter; L.tex.generateMipmaps = false; L.mesh.material.uniforms.tMap.value = L.tex; L.w = o.cv.width; L.h = o.cv.height; }
        L.tex.needsUpdate = true; L.mesh.visible = true; L.mesh.renderOrder = o.z;
        const U = L.mesh.material.uniforms, b = o.b;
        U.uRect.value.set(b.left / W * 2 - 1, 1 - b.bottom / H * 2, b.right / W * 2 - 1, 1 - b.top / H * 2);
        U.uOrigin.value.set(b.left * sx, (H - b.bottom) * sy); U.uSize.value.set(b.width * sx, b.height * sy);
        U.uPix.value = pix; U.uLev.value = lev; U.uBri.value = bri;
      }
    }
    for (const [cv, L] of layers) if (!seen.has(cv)) L.mesh.visible = false;
    if (!qs) return;
    const ac = r.autoClear; r.autoClear = false; r.setRenderTarget(rt); r.render(qs, qc); r.autoClear = ac;
  }
  // ---- who you are: Player mark puts something on the wizard you control (the game's white ring, an arrow over the
  // head, a beam of light, a halo, a YOU tag, or ring and arrow), in white, your cloak's colour or your Solid's
  let mark = null, tagEl = null;
  const MARKS = ['RING', 'ARROW', 'BEAM', 'HALO', 'TAG', 'RING + ARROW'];
  function markColour(W) {
    const c = knob('youCol', 0);
    if (c === 1 && W.labCloak) return new T.Color(W.labCloak);
    if (c === 2) return LAB.solidOf && LAB.get('ball.own') ? LAB.solidOf(W).color : game.solid.color;
    return new T.Color(1, 1, 1);
  }
  function makeMark() {
    const add = (geo, op) => { const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: op, depthWrite: false })); m.visible = false; game.scene.add(m); return m; };
    const arrow = add(new T.ConeGeometry(0.26, 0.5, 4), 0.95); arrow.rotation.x = Math.PI;
    const beam = add(new T.CylinderGeometry(0.07, 0.07, 1, 8, 1, true), 0.35); beam.material.blending = T.AdditiveBlending; beam.material.side = T.DoubleSide;
    const halo = add(new T.TorusGeometry(0.38, 0.05, 6, 28), 0.95); halo.rotation.x = Math.PI / 2;
    tagEl = document.createElement('div'); tagEl.textContent = 'YOU';
    tagEl.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;z-index:6;font:9px var(--font-pixel,monospace);letter-spacing:2px;color:#fff;text-shadow:0 0 3px #000,0 0 2px #000;display:none';
    document.body.appendChild(tagEl);
    mark = { arrow, beam, halo };
  }
  function markFrame() {
    const m = knob('youMark', 0), W = game.you;
    if (m !== 0 && m !== 5 && game.youRing) game.youRing.visible = false;
    if (!mark) { if (m === 0) return; makeMark(); }
    const show = (k) => !!W && W.root.visible && !game.DUEL && (m === k || (k === 1 && m === 5));
    const col = W ? markColour(W) : null, t = game.time, sc = W ? (W.root.scale.y || 1) : 1, head = W ? W.y + 2.0 * sc : 0;
    for (const [k, mesh] of [[1, mark.arrow], [2, mark.beam], [3, mark.halo]]) { mesh.visible = show(k); if (mesh.visible) mesh.material.color.copy(col); }
    if (mark.arrow.visible) { mark.arrow.position.set(W.pos.x, head + 0.55 + Math.sin(t * 4) * 0.12, W.pos.z); mark.arrow.rotation.y = t * 2; }
    if (mark.beam.visible) { const h = 7; mark.beam.position.set(W.pos.x, W.y + h / 2, W.pos.z); mark.beam.scale.set(1 + Math.sin(t * 6) * 0.15, h, 1 + Math.sin(t * 6) * 0.15); }
    if (mark.halo.visible) { mark.halo.position.set(W.pos.x, head + 0.25 + Math.sin(t * 3) * 0.04, W.pos.z); }
    tagEl.dataset.on = show(4) ? '1' : '';
    if (!show(4)) tagEl.style.display = 'none'; else tagEl.style.color = '#' + col.getHexString();
  }
  const tv = new T.Vector3();
  let markHooked = false;
  function hookMark() {   // the tag goes over the head after every camera move
    if (markHooked) return; markHooked = true;
    window.FEATURES.on('placed', (cam) => {
      if (!tagEl || !tagEl.dataset.on) return; const W = game.you; if (!W) return;
      cam.updateMatrixWorld(); tv.set(W.pos.x, W.y + 2.3 * (W.root.scale.y || 1), W.pos.z).project(cam);
      let sx = (tv.x + 1) / 2, sy = (tv.y + 1) / 2; if (LAB.onScreen) [sx, sy] = LAB.onScreen(sx, sy);
      if (tv.z > 1) { tagEl.style.display = 'none'; return; }
      tagEl.style.display = 'block'; tagEl.style.transform = `translate(${(sx * innerWidth).toFixed(1)}px,${((1 - sy) * innerHeight).toFixed(1)}px) translate(-50%,-100%)`;
    }, 'lab');
  }
  return [
    { id: 'text', label: 'Words', help: 'Title, score, buddy mode, controls, tips and the mode link', kind: 'onoff', value: 1, dice: false, apply: flag('lab-notext') },
    { id: 'bars', label: 'Classic demon bar', help: "The game's own health bar for the demon (Match has one with the capture point; the wizards' bars come with Health, on the Wizards shelf)", kind: 'onoff', value: 1, dice: false,
      frame: () => { game.hpBar.visible = false; } },
    { id: 'youMark', label: 'Player mark', help: 'What shows which wizard you control: RING under you (the game\'s), an ARROW over your head, a BEAM of light, a HALO, a YOU TAG, or RING + ARROW', min: 0, max: 5, step: 1, value: 0, dice: false, fmt: (x) => MARKS[x],
      frame: () => { hookMark(); markFrame(); }, apply: (v) => { if (!v && mark) { for (const k of ['arrow', 'beam', 'halo']) mark[k].visible = false; tagEl.style.display = 'none'; tagEl.dataset.on = ''; } } },
    { id: 'youCol', label: 'Mark colour', help: 'The player mark in WHITE, your CLOAK\'s colour, or your SOLID\'s (your own solid with Own solids)', min: 0, max: 2, step: 1, value: 0, dice: false, fmt: (x) => ['WHITE', 'CLOAK', 'SOLID'][x] },
    { id: 'youRing', label: 'Your ring', help: 'The white ring under the wizard you play (and the gold one under who you would switch to)', kind: 'onoff', value: 1, dice: false,
      frame: () => { if (game.youRing) game.youRing.visible = false; if (game.nextRing) game.nextRing.visible = false; } },
    { id: 'aura', label: 'Aura meter', help: "The Solid's resonance as a power meter: it flares at each third, cracks the ground and throws ribbons at LV.2, and goes full overdrive with lightning at 5 (from Aura Clash UI)", kind: 'onoff', value: 0, dice: false,
      apply: showMeter, frame: meterFrame },
    { id: 'auraStyle', label: 'Aura style', help: 'OVERLAY: drawn sharp over the screen. IN GAME: painted into the game\'s own picture, so every screen effect (pixels, colours, the curved screen, PS1, PS2, film) works on it too', min: 0, max: 1, step: 1, value: 1, dice: false,
      fmt: (x) => ['OVERLAY', 'IN GAME'][x], apply: styleIt },
    { id: 'auraEl', label: 'Aura element', help: 'The aura meter\'s colours: ARCANE purple, THUNDER blue and gold, SOLAR fire, SOLID in the colour of the Solid you hold', min: 0, max: 3, step: 1, value: 3, dice: false,
      fmt: (x) => ['ARCANE', 'THUNDER', 'SOLAR', 'SOLID'][x], apply: element },
    { id: 'auraMotion', label: 'Aura motion', help: 'ON TWOS moves it in steps, like hand-drawn animation', kind: 'onoff', value: 1, dice: false, fmt: (x) => (x ? 'ON TWOS' : 'SMOOTH'),
      apply: (v) => { if (window.AuraClash) window.AuraClash.setMotion(v ? 'twos' : 'smooth'); } },
    { id: 'auraPix', label: 'Aura pixels', help: 'Its own big pixels (IN GAME style), on top of any the screen has', min: 1, max: 8, step: 1, value: 2, dice: false, fmt: (x) => (x < 2 ? 'OFF' : String(x)) },
    { id: 'auraLevels', label: 'Aura colours', help: 'Its own few colours with hard edges, like an old console (IN GAME style)', min: 0, max: 8, step: 1, value: 5, dice: false, fmt: (x) => (x < 2 ? 'OFF' : String(x)) },
    { id: 'auraBright', label: 'Aura brightness', help: 'How bright it is painted into the picture (IN GAME style): lower keeps the screen\'s bloom from turning it white', min: 0.2, max: 1.5, step: 0.05, value: 0.75, dice: false, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'auraWords', label: 'Aura words', help: 'The big Japanese sound words it shouts (they stay sharp over the screen)', kind: 'onoff', value: 1, dice: false, apply: styleIt },
    { id: 'auraSize', label: 'Aura size', help: 'How big the aura meter is drawn', min: 0.3, max: 1, step: 0.05, value: 0.5, dice: false, fmt: (x) => Math.round(x * 100) + '%', apply: place },
    { id: 'auraPos', label: 'Aura place', help: 'Where the aura meter sits', min: 0, max: 1, step: 1, value: 0, dice: false, fmt: (x) => ['BOTTOM', 'TOP'][x], apply: place },
    { id: 'auraSound', label: 'Aura sound', help: 'The aura meter\'s own sounds when it reaches each level', kind: 'onoff', value: 1, dice: false, apply: (v) => { if (window.AuraClash) window.AuraClash.muted = !v; } },
    { id: 'badge', label: 'Solid badge', help: 'The big spinning solid and its name in the corner', kind: 'onoff', value: 1, dice: false, apply: (v) => { flag('lab-nobadge')(v); game.hudOff = !v; } }   // hidden, it isn't drawn either
  ];
});
