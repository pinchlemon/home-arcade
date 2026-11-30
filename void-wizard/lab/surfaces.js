// Lab shelf: Surfaces. Real material studies on things in the game: the Solid, the Archon (its eye and rings) and its
// defenders (their rings). Each is a GLSL study from gokayfem/glsl-studies (MIT; the files, their licence, notices and
// credits are in lab/glsl-studies/), worked out for every pixel of the surface it's on, live, so it turns and catches
// the light as the thing moves:
//   OPAL      precious opal: domains of colour that flash on and off as it turns (the view and light angle matter)
//   DAMASCUS  etched Damascus steel: twisted bright and dark layers, polished
//   SOAP      a soap film: rainbow interference colours swirling and draining, on a dark body
//   WOOD      wood end grain: growth rings, pores and rays
// The pattern sits on the thing itself (its own coordinates), so it turns with it. Pattern size and Brightness are
// shared. Only the surfaces set to something cost anything; the shader files are fetched the first time one is used.
// The Archon's surfaces still go red when it warns and white when it's hit.
// Ferrofluid (the study's 08, its Rosensweig peaks: three plane waves 120° apart and its rounded, concave peak
// profile, laid over a sphere on the six faces of a cube and blended where they meet). The Archon's eye and the
// defenders' eyeballs become a black mirror of magnetic fluid whose spikes rise with the "field": the Archon's is
// low and slow when it's calm, rises through a warning, stands tallest while it attacks, and goes flat and smooth in
// the opening (its tell: smooth = hit it now); a defender's stands up when it goes for a pass, rushes or holds the
// Solid. The spikes lean toward the Solid and cover the whole eye up to the iris's edge; under the iris and pupil the fluid sinks so they show. A high-detail sphere, shaped on the graphics
// card every frame, in place of the plain eyeball.
LAB.shelf('surfaces', 'Surfaces', (game) => {
  const T = game.THREE;
  const KINDS = ['NONE', 'OPAL', 'DAMASCUS', 'SOAP', 'WOOD'];
  const FERRO = '08_ferrofluid.glsl';
  const FILES = { 1: '10_opal.glsl', 2: '19_damascus.glsl', 3: '06_thinfilm.glsl', 4: '07_endgrain.glsl' };
  const src = {};               // file name -> its text, once fetched
  const get = (k, d) => { const v = LAB.get('surfaces.' + k); return v == null ? d : v; };
  function load(name) {
    if (src[name] !== undefined) return Promise.resolve(src[name]);
    src[name] = null;   // loading
    return fetch('lab/glsl-studies/' + name).then(r => r.text()).then(t => (src[name] = t)).catch(() => { delete src[name]; return null; });
  }
  const ready = (kind) => !!(src['00_common.glsl'] && src[FILES[kind]]);

  const VERT = `
    out vec3 vObj; out vec3 vN; out vec3 vWorld;
    void main() {
      vObj = position;
      vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz;
      vN = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  // the part after the study: light it, tone it, and add the game's own red warning and white hit flash
  // the part after the studies: bend where it looks (warp, swirl, flow), shade one or two materials (mixed in veins),
  // light and tone it, then the odd stuff (hue turn, rainbow rim, banding, glow), and the game's red warning and hit flash
  const MAIN = `
    uniform float uScale, uBright, uTime, uRed, uFlash;
    uniform float uWarp, uSwirl, uFlow, uHue, uRim, uBands, uGlow, uMix, uMixScale, uRes;
    in vec3 vObj; in vec3 vN; in vec3 vWorld;
    out vec4 fragColor;
    vec3 shadeKind(int k, vec3 p, vec3 n, vec3 v, vec3 L, float ndl, float spec, vec3 env) {
    #ifdef USE1
      if (k == 1) {
        OpalSpec os = opalSpec();   // black opal, its flashes widened (in the study's own ranges) so they show at game size
        os.width = .5; os.spread = .9;
        OpalDomain o = opalDomains(p, n, v, .35, L, os);
        return o.fire * 10. + o.body * .6 + env * .06 + spec * .8;
      }
    #endif
    #ifdef USE2
      if (k == 2) {
        DamascusEtch e = damascusEtch(p * .1, .012, 2.4);   // one twisted bar at the study's own layer spacing, a short stretch of it
        DamascusEtchFinish f = damascusEtchFinish(e, damascusEtchSpec());
        return f.albedo * (1. - f.metal) * (.25 + .75 * ndl) + f.albedo * f.metal * env * .95 + spec * (1. - f.rough) * .8;
      }
    #endif
    #ifdef USE3
      if (k == 3) {
        float mu = abs(dot(n, v));
        float nm = 180. + 720. * fbm(p * 1.6 + vec3(0., -uTime * .12, uTime * .05)) + 260. * (vObj.y / max(length(vObj), 1e-3) + 1.) * .5;
        return soapFilmSpectrum(nm, mu) * 1.25 * (.35 + .65 * (1. - mu * .5)) + vec3(.02, .02, .03) + spec * .9;
      }
    #endif
    #ifdef USE4
      if (k == 4) {
        vec3 q = p * .25 + vec3(.9, 0., .6);   // rings a little wider, the pith off to one side
        Endgrain e = woodEndgrainVolume(q, max(length(fwidth(q)), 1e-4), woodEndgrainSpec());
        WoodEndgrainLook w = woodEndgrainLook(e, n);
        return w.albedo * (.3 + .7 * ndl) + spec * (1. - w.rough) * .35;
      }
    #endif
      return vec3(0.);
    }
    vec3 hueTurn(vec3 c, float a) {   // turn the hue round the grey axis, keeping brightness
      const vec3 k = vec3(.57735);
      float ca = cos(a); return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1. - ca);
    }
    void main() {
      vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
      vec3 v = normalize(cameraPosition - vWorld), L = normalize(vec3(-.55, .8, .4));
      float t = uTime, hot = 1. + uRes;   // resonance makes the strange parts stronger
      vec3 p = vObj * uScale;
      // where it looks: flowing, swirling round the up axis, warped by noise
      p.y += t * uFlow * hot;
      float sa = uSwirl * hot * (length(p.xz) * .6 + sin(t * .5) * .5); p.xz = mat2(cos(sa), sin(sa), -sin(sa), cos(sa)) * p.xz;
      if (uWarp > 0.) p += (vec3(fbm(p * .55 + t * .2), fbm(p * .55 + 7.3 - t * .17), fbm(p * .55 + 13.1 + t * .11)) - .5) * 2.4 * uWarp * hot;
      float ndl = max(dot(n, L), 0.), spec = pow(max(dot(reflect(-L, n), v), 0.), 48.);
      vec3 env = mix(vec3(.10, .09, .12), vec3(.95, .92, .88), smoothstep(-.3, .9, reflect(-v, n).y));
      vec3 col = shadeKind(KIND, p, n, v, L, ndl, spec, env);
    #if KIND2 > 0
      // veins of a second material, along the noise's own contours
      float m = smoothstep(.47, .53, fbm(p * uMixScale * .35 + 3.7 + t * .05));
      col = mix(col, shadeKind(KIND2, p * 1.13 + 5., n, v, L, ndl, spec, env), m * uMix);
    #endif
      col *= uBright;
      if (uHue != 0.) col = max(hueTurn(col, uHue + t * .0 ), 0.);
      float fres = pow(1. - max(dot(n, v), 0.), 3.);
      col += (.5 + .5 * cos(6.2832 * (fres * 1.6 + t * .1 + vec3(0., .33, .67)))) * fres * uRim * hot;   // a rainbow at the edges
      col += col * uGlow * hot;
      col = mix(col, vec3(1., .16, .25) * max(max(col.r, col.g), col.b) * 1.2, uRed * .45);
      col = col / (1. + col);                 // keep highlights from clipping
      col = pow(col, vec3(1. / 2.2));
      if (uBands > 1.) col = floor(col * uBands + .5) / uBands;   // poster bands
      col = mix(col, vec3(1.), uFlash);
      fragColor = vec4(col, 1.);
    }`;
  const mats = {};              // 'target:kind' -> material
  const WEIRD = ['warp', 'swirl', 'flow', 'hue', 'rim', 'bands', 'glow', 'mix', 'mixScale'];
  function mat(target, kind, kind2) {
    const key = target + ':' + kind + ':' + kind2;
    if (mats[key]) return mats[key];
    const uniforms = { uScale: { value: 1 }, uBright: { value: 1 }, uTime: { value: 0 }, uRed: { value: 0 }, uFlash: { value: 0 }, uRes: { value: 0 } };
    for (const w of WEIRD) uniforms['u' + w[0].toUpperCase() + w.slice(1)] = { value: 0 };
    const kinds = [...new Set([kind, kind2].filter(k => k > 0))];
    const m = new T.ShaderMaterial({
      glslVersion: T.GLSL3, uniforms, vertexShader: VERT,
      fragmentShader: '#define KIND ' + kind + '\n#define KIND2 ' + kind2 + '\n' + kinds.map(k => '#define USE' + k + '\n').join('')
        + src['00_common.glsl'] + '\n' + kinds.map(k => src[FILES[k]]).join('\n') + '\n' + MAIN,
      side: T.DoubleSide
    });
    m.extensions = { derivatives: true };
    return (mats[key] = m);
  }
  // the Solid: an extra opaque copy of each solid's shape, just inside its frame
  const solidSkins = [];
  function solidSkin(S) {
    if (!S.labSkin) { S.labSkin = new T.Mesh(S.geo, new T.MeshBasicMaterial()); S.labSkin.scale.setScalar(0.97); S.labSkin.visible = false; S.g.add(S.labSkin); solidSkins.push(S.labSkin); }
    return S.labSkin;
  }
  // swap a mesh's material for a surface, or back to its own
  function dress(mesh, m) { if (!mesh) return; if (!mesh.userData.ownMat) mesh.userData.ownMat = mesh.material; mesh.material = m || mesh.userData.ownMat; }

  // ---------------------------------------------------------------- ferrofluid
  const FERRO_VERT = `
    uniform float uField, uAmp, uPitch, uTime;
    uniform vec3 uLean;    // toward the Solid, in the sphere's own space, its length how far the spikes lean
    uniform vec3 uFront;   // the eye's front: no spikes over the iris
    uniform float uIris;   // how far the iris reaches round the eye (1 - the cosine of its angle)
    out vec3 vN; out vec3 vWorld; out float vTip;
    // the study's peak lattice on one face of a cube, seen from the sphere's centre
    float faceW(vec2 uv, float off) { return ferrofluid_wave(uv / uPitch + vec2(off, off * .7) + vec2(sin(uTime * .3 + off), cos(uTime * .23 + off)) * .08); }
    float spikes(vec3 d, out float tip) {
      vec3 a = abs(d), w = pow(a, vec3(8.)); w /= w.x + w.y + w.z;
      float wv = w.x * faceW(d.yz / a.x, 1.3) + w.y * faceW(d.zx / a.y, 2.9) + w.z * faceW(d.xy / a.z, 5.1);
      float P = ferrofluid_profile(wv, 1.4, .08);
      float clear = smoothstep(uIris, uIris + .07, 1. - dot(d, uFront));   // spikes right up to the iris's edge, none over it
      tip = P * clear;
      return uAmp * uField * (P - .22) * clear;
    }
    vec3 shape(vec3 d, out float tip) {
      float h = spikes(d, tip);
      vec3 lean = uLean - d * dot(uLean, d);                    // the lean, along the surface
      // over the iris and pupil the fluid sinks just under them, so they show through; everywhere else it covers the eye
      float under = 1. - smoothstep(uIris - .015, uIris + .005, 1. - dot(d, uFront));
      return d * (1. + max(h, -.03) - under * .045) + lean * max(h, 0.) * 1.5;
    }
    void main() {
      vec3 d = normalize(position);
      vec3 t1 = normalize(cross(d, abs(d.y) < .9 ? vec3(0, 1, 0) : vec3(1, 0, 0))), t2 = cross(d, t1);
      float tip, t_;
      vec3 p0 = shape(d, tip), p1 = shape(normalize(d + t1 * .012), t_), p2 = shape(normalize(d + t2 * .012), t_);
      vec3 n = normalize(cross(p1 - p0, p2 - p0)); if (dot(n, d) < 0.) n = -n;
      vTip = tip;
      vec4 w = modelMatrix * vec4(p0, 1.0); vWorld = w.xyz;
      vN = normalize(mat3(modelMatrix) * n);
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const FERRO_FRAG = `
    uniform float uRed, uFlash, uField;
    in vec3 vN; in vec3 vWorld; in float vTip;
    out vec4 fragColor;
    void main() {
      vec3 n = normalize(vN), v = normalize(cameraPosition - vWorld), L = normalize(vec3(-.55, .8, .4));
      vec3 r = reflect(-v, n);
      // a black mirror: what it reflects (dark ground, bright dome), sharp highlights, a thin bright rim
      vec3 env = mix(vec3(.02, .025, .03), vec3(.9, .9, .95), smoothstep(-.1, .6, r.y)) + vec3(.6, .5, .35) * pow(max(dot(r, L), 0.), 200.) * 6.;
      float fres = .04 + .96 * pow(1. - max(dot(n, v), 0.), 5.);
      vec3 col = vec3(.006) + env * mix(.25, 1., fres);
      col += vec3(1., .12, .2) * uRed * (.15 + .6 * vTip * uField);     // the warning glows in the spikes
      col = col / (1. + col); col = pow(col, vec3(1. / 2.2));
      col = mix(col, vec3(1.), uFlash);
      fragColor = vec4(col, 1.);
    }`;
  let ferroGeo = null;
  const ferroMats = [];
  function ferroMat() {
    const m = new T.ShaderMaterial({
      glslVersion: T.GLSL3,
      uniforms: { uField: { value: 0 }, uAmp: { value: 0.35 }, uPitch: { value: 0.42 }, uTime: { value: 0 }, uLean: { value: new T.Vector3() }, uFront: { value: new T.Vector3(0, 0, 1) }, uIris: { value: 0.2 },
        uRed: { value: 0 }, uFlash: { value: 0 } },
      vertexShader: src['00_common.glsl'] + '\n' + src[FERRO] + '\n' + FERRO_VERT,
      fragmentShader: FERRO_FRAG
    });
    ferroMats.push(m); return m;
  }
  // a fluid eyeball in place of a plain one: made once per eye, shown or hidden after
  function ferroOn(eye, radius, on) {
    if (!eye) return null;
    // an eye that's a group (a defender's: ball, iris, pupil) keeps its iris and pupil: only the ball is swapped
    const ball = eye.isGroup ? eye.children[0] : eye;
    if (on && !eye.userData.ferro) {
      if (!ferroGeo) ferroGeo = new T.IcosahedronGeometry(1, 30);
      const f = new T.Mesh(ferroGeo, ferroMat()); f.scale.setScalar(radius); f.userData.field = 0;
      if (eye.isGroup) eye.add(f); else { eye.parent.add(f); f.position.copy(eye.position); }
      eye.userData.ferro = f;
    }
    const f = eye.userData.ferro; if (!f) return null;
    f.visible = on; ball.visible = !on;
    return on ? f : null;
  }
  const fv = new T.Vector3(), fq = new T.Vector3();
  function ferroFrame(look, dt, time) {
    const big = get('spikes', 1), want = get('ferroCore', 0) || get('ferroGuards', 0);
    if (want) { load('00_common.glsl'); load(FERRO); }
    const ok = want && src['00_common.glsl'] && src[FERRO] && look;
    const o = game.orb.p;
    const drive = (f, goal, red, flash) => {
      f.userData.field += (goal - f.userData.field) * (1 - Math.exp(-6 * dt));
      const U = f.material.uniforms; U.uField.value = f.userData.field; U.uTime.value = time; U.uRed.value = red; U.uFlash.value = flash ? 0.85 : 0;
      fv.copy(o); f.worldToLocal(fv); fq.copy(fv).normalize().multiplyScalar(0.35); U.uLean.value.copy(fq);
    };
    // the Archon's eye
    const core = ferroOn(look && look.core, 1, !!(ok && get('ferroCore', 0)));
    if (core) {
      const st = look.state, k = look.k;
      let goal = 0.25 + Math.sin(time * 1.7) * 0.06;                        // calm: low, slow swell
      if (st === 'windup') goal = 0.25 + 1.05 * k;                           // rising through the warning
      else if (st === 'strike') goal = 1.35;                                 // standing tall while it attacks
      else if (st === 'recover') goal = 0;                                   // the opening: flat and smooth
      else if (st === 'dying') goal = 1.8 + Math.sin(time * 30) * 0.4;
      core.material.uniforms.uAmp.value = 0.34 * big; core.material.uniforms.uPitch.value = 0.42; core.material.uniforms.uIris.value = 0.2;   // iris 0.6 on a sphere of 1
      drive(core, goal, look.red, look.flash);
    }
    // the defenders' eyeballs
    for (const g of (look ? look.guards : [])) {
      const f = ferroOn(g.eye, 0.42, !!(ok && get('ferroGuards', 0)));
      if (!f) continue;
      const goal = g.stun ? 0 : g.hold ? 1.5 : (g.chase || g.rush) ? 1.15 : 0.2 + Math.sin(time * 2.3 + f.id) * 0.05;
      f.material.uniforms.uAmp.value = 0.4 * big; f.material.uniforms.uPitch.value = 0.5; f.material.uniforms.uIris.value = 0.18;   // iris 0.24 on an eye of 0.42
      drive(f, goal, g.red, g.flash);
    }
  }

  const SCALE = { solid: 5, archon: 1.6, guards: 3 };   // each target's size, so one Pattern size suits them all
  let t0 = performance.now(), lastAt = -1;
  function frame(force) {
    if (force !== true) { if (game.time === lastAt) return; lastAt = game.time; }   // once a frame, whichever knob calls
    const ks = { solid: get('solid', 0), archon: get('archon', 0), guards: get('guards', 0) };
    const need = new Set(Object.values(ks).filter(k => k > 0));
    if (need.size) { load('00_common.glsl'); for (const k of need) load(FILES[k]); }
    const time = (performance.now() - t0) / 1000, scale = get('scale', 1), bright = get('bright', 1);
    const look = LAB.archonLook ? LAB.archonLook() : null;
    const dt = Math.min(0.1, Math.max(0, time - (frame.t || time))); frame.t = time;
    ferroFrame(look, dt, time);
    const k2 = get('mixWith', 0), res = Math.min(1, (game.orb.res || 0) / 5) * get('resReact', 0);
    if (k2) load(FILES[k2]);
    const use = (target, extra, i) => {
      const k = ks[target]; if (!k || !ready(k)) return null;
      const kk = k2 && k2 !== k && ready(k2) ? k2 : 0;
      const m = mat(target + (i == null ? '' : i), k, kk); m.uniforms.uScale.value = SCALE[target] * scale; m.uniforms.uBright.value = bright; m.uniforms.uTime.value = time;
      for (const w of WEIRD) m.uniforms['u' + w[0].toUpperCase() + w.slice(1)].value = w === 'hue' ? get('hue', 0) * Math.PI / 180 : get(w, w === 'mix' ? 1 : w === 'mixScale' ? 1 : 0);
      m.uniforms.uRes.value = res;
      m.uniforms.uRed.value = extra ? extra.red : 0; m.uniforms.uFlash.value = extra && extra.flash ? 0.85 : 0;
      return m;
    };
    // the Solid
    const sm = use('solid');
    for (const S of game.SOLIDS) { const sk = sm ? solidSkin(S) : S.labSkin; if (sk) { sk.visible = !!sm; if (sm) sk.material = sm; } }
    // the Archon and its defenders
    if (look) {
      const am = use('archon', look);
      dress(look.core, am); for (const r of look.rings) dress(r, am);
      look.guards.forEach((Gd, i) => { const gm = use('guards', Gd, i); for (const r of Gd.rings) dress(r, gm); });
    }
  }
  return [
    { id: 'solid', label: 'Solid', help: 'What the Solid is made of: OPAL flashes colour as it turns, DAMASCUS steel, SOAP film, WOOD end grain', min: 0, max: 4, step: 1, value: 0, fmt: (x) => KINDS[x], frame, apply: () => frame(true) },
    { id: 'archon', label: 'Archon', help: 'What the Archon\'s eye and rings are made of', min: 0, max: 4, step: 1, value: 0, fmt: (x) => KINDS[x], frame, apply: () => frame(true) },
    { id: 'guards', label: 'Defenders', help: 'What the defenders\' rings are made of', min: 0, max: 4, step: 1, value: 0, fmt: (x) => KINDS[x], frame, apply: () => frame(true) },
    { id: 'ferroCore', label: 'Ferrofluid eye', help: 'The Archon\'s eye becomes magnetic fluid: spikes rise as it warns, stand tall as it attacks, go smooth in the opening', kind: 'onoff', value: 0, frame, apply: () => frame(true) },
    { id: 'ferroGuards', label: 'Ferrofluid defenders', help: 'The defenders\' eyeballs become magnetic fluid: spikes stand up when they go for a pass, rush or hold the Solid', kind: 'onoff', value: 0, frame, apply: () => frame(true) },
    { id: 'spikes', label: 'Spike size', help: 'How tall the ferrofluid spikes get', min: 0.2, max: 2.5, step: 0.05, value: 1, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'warp', label: 'Warp', help: 'Bends the pattern with drifting noise: melting, smeared, molten', min: 0, max: 2, step: 0.05, value: 0, dice: true, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'swirl', label: 'Swirl', help: 'Twists the pattern round the middle, more further out', min: -3, max: 3, step: 0.1, value: 0, dice: true, fmt: (x) => x.toFixed(1) },
    { id: 'flow', label: 'Flow', help: 'The pattern slides upward through the thing, like it\'s flowing', min: -2, max: 2, step: 0.05, value: 0, dice: true, fmt: (x) => x.toFixed(2) },
    { id: 'hue', label: 'Hue turn', help: 'Turns every colour round the colour wheel (wood goes green, opal goes gold)', min: -180, max: 180, step: 5, value: 0, dice: true, fmt: (x) => x + '°' },
    { id: 'rim', label: 'Rainbow rim', help: 'A shifting rainbow on the edges, like oil on water', min: 0, max: 2, step: 0.05, value: 0, dice: true, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'glow', label: 'Glow', help: 'Makes it shine with its own light', min: 0, max: 3, step: 0.05, value: 0, dice: true, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'bands', label: 'Poster bands', help: 'Flattens the colours into a few bands, like a print (OFF is smooth)', min: 0, max: 8, step: 1, value: 0, dice: true, fmt: (x) => (x > 1 ? x + ' BANDS' : 'OFF') },
    { id: 'mixWith', label: 'Veins of', help: 'Runs veins of a second material through the first (opal veins in steel, soap in wood...)', min: 0, max: 4, step: 1, value: 0, dice: true, fmt: (x) => KINDS[x], frame, apply: () => frame(true) },
    { id: 'mix', label: 'Veins strength', help: 'How much of the second material shows in the veins', min: 0, max: 1, step: 0.05, value: 1, dice: true, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'mixScale', label: 'Vein size', help: 'Bigger numbers make thinner, busier veins', min: 0.2, max: 4, step: 0.1, value: 1, dice: true, fmt: (x) => x.toFixed(1) + '×' },
    { id: 'resReact', label: 'Reacts to resonance', help: 'Resonance on the Solid makes the warp, swirl, flow, rim and glow stronger: it gets stranger as a chain builds', min: 0, max: 2, step: 0.05, value: 0, dice: true, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'scale', label: 'Pattern size', help: 'Bigger numbers pack the pattern tighter (more layers, smaller flashes)', min: 0.25, max: 4, step: 0.05, value: 1, fmt: (x) => x.toFixed(2) + '×' },
    { id: 'bright', label: 'Brightness', help: 'How bright the surfaces are', min: 0.3, max: 2.5, step: 0.05, value: 1, fmt: (x) => Math.round(x * 100) + '%' }
  ];
});
