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
LAB.shelf('surfaces', 'Surfaces', (game) => {
  const T = game.THREE;
  const KINDS = ['NONE', 'OPAL', 'DAMASCUS', 'SOAP', 'WOOD'];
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
  const MAIN = `
    uniform float uScale, uBright, uTime, uRed, uFlash;
    in vec3 vObj; in vec3 vN; in vec3 vWorld;
    out vec4 fragColor;
    void main() {
      vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
      vec3 v = normalize(cameraPosition - vWorld), L = normalize(vec3(-.55, .8, .4));
      vec3 p = vObj * uScale;
      float ndl = max(dot(n, L), 0.), spec = pow(max(dot(reflect(-L, n), v), 0.), 48.);
      vec3 env = mix(vec3(.10, .09, .12), vec3(.95, .92, .88), smoothstep(-.3, .9, reflect(-v, n).y));
      vec3 col;
    #if KIND == 1
      OpalSpec os = opalSpec();   // black opal, its flashes widened (in the study's own ranges) so they show at game size
      os.width = .5; os.spread = .9;
      OpalDomain o = opalDomains(p, n, v, .35, L, os);
      col = o.fire * 10. + o.body * .6 + env * .06 + spec * .8;
    #elif KIND == 2
      DamascusEtch e = damascusEtch(p * .1, .012, 2.4);   // one twisted bar at the study's own layer spacing, a short stretch of it
      DamascusEtchFinish f = damascusEtchFinish(e, damascusEtchSpec());
      col = f.albedo * (1. - f.metal) * (.25 + .75 * ndl) + f.albedo * f.metal * env * .95 + spec * (1. - f.rough) * .8;
    #elif KIND == 3
      float mu = abs(dot(n, v));
      float nm = 180. + 720. * fbm(p * 1.6 + vec3(0., -uTime * .12, uTime * .05)) + 260. * (vObj.y / max(length(vObj), 1e-3) + 1.) * .5;
      col = soapFilmSpectrum(nm, mu) * 1.25 * (.35 + .65 * (1. - mu * .5)) + vec3(.02, .02, .03) + spec * .9;
    #else
      vec3 q = p * .25 + vec3(.9, 0., .6);   // rings a little wider, the pith off to one side
      Endgrain e = woodEndgrainVolume(q, max(length(fwidth(q)), 1e-4), woodEndgrainSpec());
      WoodEndgrainLook w = woodEndgrainLook(e, n);
      col = w.albedo * (.3 + .7 * ndl) + spec * (1. - w.rough) * .35;
    #endif
      col *= uBright;
      col = mix(col, vec3(1., .16, .25) * max(max(col.r, col.g), col.b) * 1.2, uRed * .45);
      col = col / (1. + col);                 // keep highlights from clipping
      col = pow(col, vec3(1. / 2.2));
      col = mix(col, vec3(1.), uFlash);
      fragColor = vec4(col, 1.);
    }`;
  const mats = {};              // 'target:kind' -> material
  function mat(target, kind) {
    const key = target + ':' + kind;
    if (mats[key]) return mats[key];
    const m = new T.ShaderMaterial({
      glslVersion: T.GLSL3,
      uniforms: { uScale: { value: 1 }, uBright: { value: 1 }, uTime: { value: 0 }, uRed: { value: 0 }, uFlash: { value: 0 } },
      vertexShader: VERT,
      fragmentShader: '#define KIND ' + kind + '\n' + src['00_common.glsl'] + '\n' + src[FILES[kind]] + '\n' + MAIN,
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

  const SCALE = { solid: 5, archon: 1.6, guards: 3 };   // each target's size, so one Pattern size suits them all
  let t0 = performance.now(), lastAt = -1;
  function frame(force) {
    if (force !== true) { if (game.time === lastAt) return; lastAt = game.time; }   // once a frame, whichever knob calls
    const ks = { solid: get('solid', 0), archon: get('archon', 0), guards: get('guards', 0) };
    const need = new Set(Object.values(ks).filter(k => k > 0));
    if (need.size) { load('00_common.glsl'); for (const k of need) load(FILES[k]); }
    const time = (performance.now() - t0) / 1000, scale = get('scale', 1), bright = get('bright', 1);
    const look = LAB.archonLook ? LAB.archonLook() : null;
    const use = (target, extra, i) => {
      const k = ks[target]; if (!k || !ready(k)) return null;
      const m = mat(target + (i == null ? '' : i), k); m.uniforms.uScale.value = SCALE[target] * scale; m.uniforms.uBright.value = bright; m.uniforms.uTime.value = time;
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
    { id: 'scale', label: 'Pattern size', help: 'Bigger numbers pack the pattern tighter (more layers, smaller flashes)', min: 0.25, max: 4, step: 0.05, value: 1, fmt: (x) => x.toFixed(2) + '×' },
    { id: 'bright', label: 'Brightness', help: 'How bright the surfaces are', min: 0.3, max: 2.5, step: 0.05, value: 1, fmt: (x) => Math.round(x * 100) + '%' }
  ];
});
