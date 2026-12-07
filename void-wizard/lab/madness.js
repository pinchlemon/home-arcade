// Lab shelf: Madness. Hold the Solid too long and it gets to you: a meter over the holder's head fills while they
// hold it (in Hold limit seconds) and drains once they let go (in Calm down). Past halfway, the one you control goes
// mad: your controls swirl (the game's input turn, MOD.turn, swung back and forth; fully mad it points somewhere else
// altogether now and then), your throws go off target, and your view goes wavy and
// psychedelic (a screen stage: rippling, colours turning, red and blue pulling apart). Other wizards only fill the meter.
LAB.shelf('madness', 'Madness', (game) => {
  const T = game.THREE, get = (k, d) => { const v = LAB.get('madness.' + k); return v == null ? d : v; };
  const M = new Map();   // wizard -> madness, 0 to 1
  let mine = 0, lastOff = 0, wrote = null, hooked = false, view = 0, stageOn = false, wild = 0, wildGoal = 0, wildT = 0;
  const css = document.createElement('style');
  css.textContent = `.md-mad{position:fixed;left:0;top:0;z-index:6;pointer-events:none;width:46px;height:5px;background:rgba(0,0,0,.6);box-shadow:0 0 0 1px rgba(0,0,0,.7);display:none}
  .md-mad b{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,#7a5cff,#ff4fd8,#ffd23f);transform-origin:left}
  .md-mad.full{animation:mdMad .25s steps(2) infinite}
  @keyframes mdMad{50%{opacity:.35}}`;
  document.head.appendChild(css);
  const bar = document.createElement('div'); bar.className = 'md-mad'; bar.innerHTML = '<b></b>'; document.body.appendChild(bar);
  const fill = bar.firstChild, tv = new T.Vector3();
  const ease = (x) => x * x * (3 - 2 * x);
  // how mad the one you control is acting: nothing below halfway, all of it at full
  const madK = () => ease(Math.max(0, Math.min(1, (mine - 0.5) / 0.5)));

  // ---- the vision: a stage after the game's picture
  const mat = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tDiffuse: { value: null }, k: { value: 0 }, t: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float k, t; varying vec2 vUv;
      vec3 hue(vec3 c, float a){ const vec3 w = vec3(0.57735); float co = cos(a); return c * co + cross(w, c) * sin(a) + w * dot(w, c) * (1.0 - co); }
      void main(){
        vec2 uv = vUv, c = uv - 0.5;
        uv += vec2(sin(uv.y * 11.0 + t * 2.7), cos(uv.x * 9.0 - t * 2.1)) * 0.012 * k;          // rippling
        uv = 0.5 + c * (1.0 - 0.03 * k * sin(t * 1.7)) + (uv - vUv);                              // breathing in and out
        float s = 0.006 * k * (1.0 + sin(t * 3.3));
        vec3 col = vec3(texture2D(tDiffuse, uv + vec2(s, 0.0)).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - vec2(s, 0.0)).b);
        col = mix(col, hue(col, t * 1.3 + length(c) * 6.0), 0.55 * k);                            // colours turning, in rings
        float g = dot(col, vec3(0.3, 0.59, 0.11)); col = mix(vec3(g), col, 1.0 + 0.6 * k);         // too much colour
        gl_FragColor = vec4(col, 1.0);
      }` });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat), qs = new T.Scene(), qc = new T.Camera(); qs.add(quad); quad.frustumCulled = false;
  const stage = { active: () => view > 0.01, render(r, from, to, now) { mat.uniforms.tDiffuse.value = from.texture; mat.uniforms.k.value = view; mat.uniforms.t.value = now; r.setRenderTarget(to); r.render(qs, qc); return true; } };

  function frame(dt) {
    meterW = null;
    const on = !!get('on', 0), o = game.orb, Y = game.you;
    if (!hooked && LAB.screen) { hooked = true; LAB.screen.add(stage); }
    for (const W of game.ALL) {
      const holds = on && o.state === 'held' && o.holder === W;
      let m = M.get(W) || 0;
      m = holds ? Math.min(1, m + dt / Math.max(0.5, get('limit', 6))) : Math.max(0, m - dt / Math.max(0.2, get('recover', 3)));
      M.set(W, m);
    }
    mine = Y ? M.get(Y) || 0 : 0;
    const k = on ? madK() : 0;
    // controls: the input's turn swung back and forth (on top of whatever turn the camera gave it)
    // fully mad: every so often your stick points somewhere else altogether (Wrong way), until you calm down a little
    if (on && mine >= 0.97 && get('wrong', 1)) { if ((wildT -= dt) <= 0) { wildT = 0.5 + Math.random() * 0.7; wildGoal = (Math.random() * 2 - 1) * Math.PI * get('wrong', 1); } }
    else { wildGoal = 0; wildT = 0; }
    wild += (wildGoal - wild) * (1 - Math.exp(-6 * dt));
    const MOD = game.MOD, off = k * get('controls', 1) * (Math.sin(game.time * 1.3) * 1.1 + Math.sin(game.time * 3.7) * 0.45) + wild;
    const base = wrote !== null && MOD.turn === wrote ? MOD.turn - lastOff : MOD.turn || 0;
    if (off || lastOff) { MOD.turn = base + off; wrote = MOD.turn; lastOff = off; } else { wrote = null; lastOff = 0; }
    // vision
    const want = k * get('vision', 1);
    view += (want - view) * (1 - Math.exp(-4 * dt));
    if (view < 0.005) view = 0;
    const sOn = view > 0.01; if (sOn !== stageOn && LAB.screen) { stageOn = sOn; LAB.screen.sync(); }
    // the meter over whoever holds it (or over you while yours drains)
    const W = on ? (o.state === 'held' && o.holder ? o.holder : Y) : null, m = W ? M.get(W) || 0 : 0;
    if (!W || m < 0.02 || !get('meter', 1)) { bar.style.display = 'none'; meterW = null; return; }
    meterW = W; meterM = m;
  }
  let meterW = null, meterM = 0;
  function placeMeter(cam) {   // after every camera move of the frame, so it stays on the head
    const W = meterW, m = meterM; if (!W) return;
    tv.set(W.pos.x, W.y + 2.45 * (W.root.scale.y || 1), W.pos.z).project(cam);
    if (tv.z > 1) { bar.style.display = 'none'; return; }
    let sx = (tv.x + 1) / 2, sy = (tv.y + 1) / 2; if (LAB.onScreen) [sx, sy] = LAB.onScreen(sx, sy);
    bar.style.display = 'block'; bar.style.transform = `translate(${(sx * innerWidth - 23).toFixed(1)}px,${((1 - sy) * innerHeight).toFixed(1)}px)`;
    fill.style.width = '100%'; fill.style.transform = 'scaleX(' + m.toFixed(3) + ')';
    bar.classList.toggle('full', m > 0.5);
  }
  window.FEATURES.on('frame', frame, 'lab');
  window.FEATURES.on('placed', placeMeter, 'lab');
  // throws while mad go off target: turned aside (up to about 70° when fully mad), too hard or too soft, too high or low
  window.FEATURES.on('throw', (W) => {
    game.orb.labMadThrow = false;
    if (!get('on', 0) || W !== game.you) return;
    const a = (W === game.you ? madK() : 0) * get('throwOff', 1); if (a <= 0.01) return;
    const v = game.orb.v, ang = (Math.random() * 2 - 1) * 1.2 * a, c = Math.cos(ang), sn = Math.sin(ang), sp = 1 + (Math.random() - 0.5) * 0.7 * a;
    const x = v.x * c - v.z * sn, z = v.x * sn + v.z * c; v.x = x * sp; v.z = z * sp; v.y *= 1 + (Math.random() - 0.5) * 0.6 * a;
    game.orb.labMadThrow = true;
  }, 'lab');
  LAB.madness = (W) => M.get(W || game.you) || 0;
  return [
    { id: 'on', label: 'Madness', help: 'Hold the Solid too long and you go mad: past halfway your controls swirl and your view goes wavy. Letting go calms you down', kind: 'onoff', value: 0 },
    { id: 'limit', label: 'Hold limit', help: 'Seconds of holding to go fully mad', min: 1, max: 20, step: 0.5, value: 6, fmt: (x) => x + ' S' },
    { id: 'recover', label: 'Calm down', help: 'Seconds to calm down fully after letting go', min: 0.5, max: 10, step: 0.5, value: 3, fmt: (x) => x + ' S' },
    { id: 'controls', label: 'Swirling controls', help: 'How far your controls swing round when mad', min: 0, max: 2, step: 0.1, value: 1, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'wrong', label: 'Wrong way', help: 'Fully mad, your stick keeps pointing somewhere else (up to right round)', min: 0, max: 1, step: 0.05, value: 1, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'throwOff', label: 'Wild throws', help: 'How far off target your passes and shots go when mad', min: 0, max: 2, step: 0.1, value: 1, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'vision', label: 'Wavy view', help: 'How wavy and psychedelic your view gets when mad', min: 0, max: 2, step: 0.1, value: 1, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'meter', label: 'Madness meter', help: 'A bar over the holder\'s head', kind: 'onoff', value: 1 }
  ];
});
