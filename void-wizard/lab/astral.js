// Lab shelf: Astral. The Map shelf's third map, ASTRAL ARENA: a round platform floating in a warm nebula, in the
// spirit of a big MMO boss trial. Its look is warm against cool: a gold and orange sky over a deep blue floor.
//   The floor: deep blue stone with gold rings of runes and spokes painted on it (a canvas texture, drawn once), the
//   gold lines glowing (Rune glow). Its edge: a glowing rim, a low rail on a ring of posts with lit caps, and under it
//   the platform's dark stone side and a rocky underside tapering away, so it floats.
//   The sky: a nebula of orange and gold clouds with dark dust lanes, a bright glare behind them and stars, baked once
//   into a texture with the game's own renderer (through LAB.screen.addPre), so it costs nothing per frame; a banded
//   planet; a slowly drifting field of dark rocks (one instanced mesh); and far off, a huge broken orrery: cracked
//   rings and a half-shattered lattice sphere, glowing orange (it echoes the Archon's rings).
//   The light: warm key light from the nebula, a cool blue fill, a warm haze for fog; the Void's motes are hidden.
//   Everything stays on the platform: wizards stop at the rail, the Solid bounces off it (up to a few metres), the
//   demon turns back at the edge. Blob shadows under wizards, the Solid and the demon.
// Built once (again when its size changes); everything is on layer 2 like the Practice Dome, drawn with the world but
// left out of the Solid's depth pass. LAB.astral = { set(on), tick(dt) } is called by the Map shelf.
LAB.shelf('astral', 'Astral', (game) => {
  const T = game.THREE, o = game.orb, D = game.demon;
  const get = (k, d) => { const v = LAB.get('astral.' + k); return v == null ? d : v; };
  const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const on = () => (LAB.get('map.pick') || 0) === 2;

  // ---------------------------------------------------------------- the floor: painted once
  function floorTextures() {
    const S = 1536, c = S / 2, Rp = S / 2 - 2;
    const base = document.createElement('canvas'), glow = document.createElement('canvas');
    base.width = base.height = glow.width = glow.height = S;
    const b = base.getContext('2d'), g = glow.getContext('2d');
    // stone: deep blue, a little lighter toward the middle, speckled
    const rg = b.createRadialGradient(c, c, 0, c, c, Rp);
    rg.addColorStop(0, '#24418f'); rg.addColorStop(0.45, '#1a3275'); rg.addColorStop(0.8, '#12245a'); rg.addColorStop(1, '#0b1740');
    b.fillStyle = rg; b.fillRect(0, 0, S, S);
    for (let i = 0; i < 9000; i++) { const a = rnd(i) * Math.PI * 2, r = Math.sqrt(rnd(i + 7)) * Rp; b.fillStyle = rnd(i + 3) < 0.5 ? 'rgba(0,0,20,0.18)' : 'rgba(140,170,255,0.08)'; b.fillRect(c + Math.cos(a) * r, c + Math.sin(a) * r, 2 + rnd(i + 9) * 3, 2); }
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
    const both = (fn) => { fn(b, '#c79a45', 0.85); fn(g, '#ffcf6a', 1); };
    const ring = (f, w) => both((x, col, a) => { x.globalAlpha = a; x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.arc(c, c, Rp * f, 0, Math.PI * 2); x.stroke(); x.globalAlpha = 1; });
    // stone seams: rings and joints, darker, on the stone only
    b.strokeStyle = 'rgba(5,10,35,0.55)'; b.lineWidth = 2;
    for (let f = 0.12; f < 1; f += 0.075) { b.beginPath(); b.arc(c, c, Rp * f, 0, Math.PI * 2); b.stroke(); }
    for (let k = 0; k < 48; k++) { const a = k / 48 * Math.PI * 2 + (k % 2) * 0.02; b.beginPath(); b.moveTo(c + Math.cos(a) * Rp * 0.36, c + Math.sin(a) * Rp * 0.36); b.lineTo(c + Math.cos(a) * Rp * 0.98, c + Math.sin(a) * Rp * 0.98); b.stroke(); }
    // gold rings
    for (const [f, w] of [[0.995, 7], [0.975, 3], [0.955, 3], [0.86, 4], [0.84, 2], [0.70, 4], [0.68, 2], [0.62, 3], [0.36, 5], [0.34, 2], [0.2, 3], [0.18, 2], [0.06, 3]]) ring(f, w);
    // spokes between the rune bands
    both((x, col, a) => {
      x.globalAlpha = a * 0.8; x.strokeStyle = col; x.lineWidth = 2;
      for (let k = 0; k < 16; k++) { const ang = k / 16 * Math.PI * 2; x.beginPath(); x.moveTo(c + Math.cos(ang) * Rp * 0.36, c + Math.sin(ang) * Rp * 0.36); x.lineTo(c + Math.cos(ang) * Rp * 0.62, c + Math.sin(ang) * Rp * 0.62); x.stroke(); }
      x.globalAlpha = 1;
    });
    // runes: little glyphs of two to four strokes on a 3 x 3 grid, around three bands, turned to face the middle
    const glyph = (x, gx, gy, ang, size, seed) => {
      x.save(); x.translate(gx, gy); x.rotate(ang + Math.PI / 2);
      const P = (n) => [((n % 3) - 1) * size * 0.45, (Math.floor(n / 3) - 1) * size * 0.6];
      const n = 2 + Math.floor(rnd(seed) * 3);
      x.beginPath();
      for (let s = 0; s < n; s++) { const a = Math.floor(rnd(seed + s * 3 + 1) * 9), bb = Math.floor(rnd(seed + s * 3 + 2) * 9); if (a === bb) continue; const pa = P(a), pb = P(bb); x.moveTo(pa[0], pa[1]); x.lineTo(pb[0], pb[1]); }
      if (rnd(seed + 40) < 0.3) { x.moveTo(size * 0.2, 0); x.arc(0, 0, size * 0.2, 0, Math.PI * 2); }
      x.stroke(); x.restore();
    };
    for (const [f, n, size, w] of [[0.908, 120, 26, 3], [0.765, 96, 24, 3], [0.27, 40, 20, 2.5]]) {
      both((x, col, a) => {
        x.globalAlpha = a; x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'round';
        for (let k = 0; k < n; k++) { const ang = k / n * Math.PI * 2; glyph(x, c + Math.cos(ang) * Rp * f, c + Math.sin(ang) * Rp * f, ang, size, k * 13 + f * 1000); }
        x.globalAlpha = 1;
      });
    }
    // the middle: an eight-point star
    both((x, col, a) => {
      x.globalAlpha = a; x.strokeStyle = col; x.lineWidth = 3; x.beginPath();
      for (let k = 0; k < 16; k++) { const ang = k / 16 * Math.PI * 2, r = (k % 2 ? 0.09 : 0.17) * Rp; const px = c + Math.cos(ang) * r, py = c + Math.sin(ang) * r; if (k) x.lineTo(px, py); else x.moveTo(px, py); }
      x.closePath(); x.stroke(); x.globalAlpha = 1;
    });
    const tb = new T.CanvasTexture(base), tg = new T.CanvasTexture(glow);
    for (const t of [tb, tg]) { t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; }
    return { tb, tg };
  }

  // ---------------------------------------------------------------- the sky: a nebula baked once into a texture
  const NEB = `
    vec3 hash3(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
    float noise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      float n000 = hash3(i).x, n100 = hash3(i + vec3(1,0,0)).x, n010 = hash3(i + vec3(0,1,0)).x, n110 = hash3(i + vec3(1,1,0)).x;
      float n001 = hash3(i + vec3(0,0,1)).x, n101 = hash3(i + vec3(1,0,1)).x, n011 = hash3(i + vec3(0,1,1)).x, n111 = hash3(i + vec3(1,1,1)).x;
      return mix(mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y), mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y), f.z); }
    float fbm(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < 6; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
    vec3 nebula(vec3 d){
      vec3 q = d * 2.2;
      vec3 w = vec3(fbm(q + 3.1), fbm(q + 7.7), fbm(q + 11.3));
      float cloud = fbm(q * 1.3 + w * 2.2);
      float fine = fbm(q * 4.5 + w * 3.);
      float dust = smoothstep(.46, .72, fbm(q * 2.6 - w * 2.4 + 40.));
      vec3 glareDir = normalize(vec3(-.55, .38, -.75));
      float gl = max(dot(d, glareDir), 0.);
      float dens = smoothstep(.26, .8, cloud + .3 * gl) * (.8 + .5 * fine);
      vec3 col = vec3(.012, .008, .02);
      col = mix(col, vec3(.16, .05, .03), smoothstep(.0, .35, dens));
      col = mix(col, vec3(.62, .25, .07), smoothstep(.3, .7, dens));
      col = mix(col, vec3(1.0, .7, .32), smoothstep(.65, 1.05, dens));
      col *= 1. - dust * .85;                                            // dark dust lanes
      col += vec3(1., .78, .45) * pow(gl, 14.) * 1.4 + vec3(1., .55, .2) * pow(gl, 4.) * .35;   // a glare behind the clouds
      float cool = smoothstep(.55, .9, fbm(q * .8 - 20.)) * (1. - gl);      // a little blue far from the glare
      col = mix(col, col + vec3(.02, .06, .16), cool * .6);
      vec3 sp = d * 380.; vec3 cell = floor(sp); vec3 h = hash3(cell);       // stars
      float st = smoothstep(.0, 1., 1. - length(fract(sp) - .5 - (h - .5) * .5) * 4.) * step(.965, h.x);
      col += st * mix(vec3(1., .85, .7), vec3(.7, .8, 1.), h.y) * (.6 + h.z) * (1. - dust * .8);
      return col;
    }`;
  let skyRT = null, baked = false;
  function bakeSky(r) {
    const W = 2048, H = 1024;
    skyRT = new T.WebGLRenderTarget(W, H, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false });
    const m = new T.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: NEB + `varying vec2 vUv; void main(){
        float th = (1. - vUv.y) * 3.14159265, ph = vUv.x * 6.2831853;
        vec3 d = vec3(-cos(ph) * sin(th), cos(th), sin(ph) * sin(th));   // the same layout as three's sphere
        gl_FragColor = vec4(nebula(d), 1.); }`, depthTest: false, depthWrite: false });
    const sc = new T.Scene(), q = new T.Mesh(new T.PlaneGeometry(2, 2), m); q.frustumCulled = false; sc.add(q);
    const prev = r.getRenderTarget(); r.setRenderTarget(skyRT); r.render(sc, new T.Camera()); r.setRenderTarget(prev);
    m.dispose(); q.geometry.dispose(); baked = true;
    if (skyMat) { skyMat.uniforms.tSky.value = skyRT.texture; skyMat.uniforms.uBaked.value = 1; }
  }
  // the background's look, from the Sky knobs: hue turned round, colour (saturation), contrast, a tint, brightness.
  // The same sums in GLSL (sky and planet) and in JS (the orrery's colours and the haze), so they all move together.
  const GRADE = `uniform float uHue, uSat, uCon, uTint; uniform vec3 uTintCol;
    vec3 grade(vec3 c){ const vec3 k = vec3(.57735); float a = uHue, ca = cos(a);
      c = c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1. - ca);
      float l = dot(c, vec3(.299, .587, .114)); c = mix(vec3(l), c, uSat);
      c = max((c - .2) * uCon + .2, 0.);
      l = dot(c, vec3(.299, .587, .114)); return mix(c, l * uTintCol * 2.2, uTint); }
  `;
  const gradeU = () => ({ uHue: { value: 0 }, uSat: { value: 1 }, uCon: { value: 1 }, uTint: { value: 0 }, uTintCol: { value: new T.Color(0x6fa8ff) } });
  const gk = new T.Vector3(0.57735, 0.57735, 0.57735), gc = new T.Vector3(), gx = new T.Vector3();
  function gradeJS(col, out, g) {   // col, out: THREE.Color
    gc.set(col.r, col.g, col.b); const ca = Math.cos(g.hue), dk = gk.dot(gc);
    gx.crossVectors(gk, gc).multiplyScalar(Math.sin(g.hue)); gc.multiplyScalar(ca).add(gx).addScaledVector(gk, dk * (1 - ca));
    let l = gc.x * 0.299 + gc.y * 0.587 + gc.z * 0.114; gc.set(l + (gc.x - l) * g.sat, l + (gc.y - l) * g.sat, l + (gc.z - l) * g.sat);
    gc.set(Math.max(0, (gc.x - 0.2) * g.con + 0.2), Math.max(0, (gc.y - 0.2) * g.con + 0.2), Math.max(0, (gc.z - 0.2) * g.con + 0.2));
    l = gc.x * 0.299 + gc.y * 0.587 + gc.z * 0.114;
    return out.setRGB(gc.x + (l * g.tc.r * 2.2 - gc.x) * g.tint, gc.y + (l * g.tc.g * 2.2 - gc.y) * g.tint, gc.z + (l * g.tc.b * 2.2 - gc.z) * g.tint);
  }
  let skyMat = null, planetMat = null;
  function skyMaterial() {
    skyMat = new T.ShaderMaterial({
      uniforms: { tSky: { value: null }, uBaked: { value: 0 }, uBright: { value: 1 }, ...gradeU() }, side: T.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec2 vUv; varying vec3 vD; void main(){ vUv = uv; vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      // until it's baked (the first frame or two), the same nebula worked out live
      fragmentShader: NEB + GRADE + 'uniform sampler2D tSky; uniform float uBaked, uBright; varying vec2 vUv; varying vec3 vD; void main(){ vec3 c = uBaked > .5 ? texture2D(tSky, vUv).rgb : nebula(normalize(vD)); gl_FragColor = vec4(grade(c) * uBright, 1.); }'
    });
    return skyMat;
  }

  // ---------------------------------------------------------------- building it
  let farMats = [], graded = '';
  let root = null, built = null, rocks = null, orrery = null, skyG = null, blobs = [], mats = {};
  function build() {
    clear();
    const R = get('size', 42);
    root = new T.Group(); root.name = 'astralArena';
    const { tb, tg } = floorTextures();
    mats.floor = new T.MeshLambertMaterial({ map: tb, emissiveMap: tg, emissive: 0xffffff, emissiveIntensity: get('glow', 0.9) });
    const floor = new T.Mesh(new T.CircleGeometry(R, 128), mats.floor);
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.03; root.add(floor);
    // the side of the platform and its rocky underside
    const side = new T.Mesh(new T.CylinderGeometry(R, R * 0.985, 2.2, 128, 1, true), new T.MeshLambertMaterial({ color: 0x1b2448, emissive: 0x05081a }));
    side.position.y = -1.13; root.add(side);
    const under = new T.Mesh(new T.ConeGeometry(R * 0.985, R * 0.55, 28, 3, true), new T.MeshLambertMaterial({ color: 0x241a1a, flatShading: true, emissive: 0x120604 }));
    { const p = under.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < R * 0.27) { const k = 1 + (rnd(i * 3.7) - 0.5) * 0.18; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } } under.geometry.computeVertexNormals(); }
    under.rotation.x = Math.PI; under.position.y = -2.2 - R * 0.275; root.add(under);
    // the edge: a glowing rim, posts with lit caps, a low rail
    const rim = new T.Mesh(new T.TorusGeometry(R - 0.05, 0.11, 6, 160), new T.MeshBasicMaterial({ color: 0x9fd8ff }));
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.04; root.add(rim);
    const lip = new T.Mesh(new T.TorusGeometry(R + 0.02, 0.05, 4, 160), new T.MeshBasicMaterial({ color: 0x4a7cff }));
    lip.rotation.x = Math.PI / 2; lip.position.y = -0.12; root.add(lip);
    const NP = Math.round(R * 1.6), post = new T.InstancedMesh(new T.BoxGeometry(0.22, 1.1, 0.22), new T.MeshLambertMaterial({ color: 0xc8d2e6, emissive: 0x1a2236 }), NP);
    const cap = new T.InstancedMesh(new T.BoxGeometry(0.3, 0.16, 0.3), new T.MeshBasicMaterial({ color: 0xbfe6ff }), NP);
    const m = new T.Matrix4(), qq = new T.Quaternion(), sc = new T.Vector3(1, 1, 1), p = new T.Vector3(), up = new T.Vector3(0, 1, 0);
    for (let i = 0; i < NP; i++) {
      const a = i / NP * Math.PI * 2, rr = R - 0.3; qq.setFromAxisAngle(up, -a);
      p.set(Math.cos(a) * rr, 0.55, Math.sin(a) * rr); m.compose(p, qq, sc); post.setMatrixAt(i, m);
      p.y = 1.15; m.compose(p, qq, sc); cap.setMatrixAt(i, m);
    }
    root.add(post, cap);
    const rail = new T.Mesh(new T.TorusGeometry(R - 0.3, 0.04, 4, 160), new T.MeshLambertMaterial({ color: 0xdfe8f6, emissive: 0x2a3550 }));
    rail.rotation.x = Math.PI / 2; rail.position.y = 0.95; root.add(rail);
    // the sky
    // the sky, the planet and the orrery ride along with the camera (so they're never past its far plane)
    skyG = new T.Group(); root.add(skyG);
    const sky = new T.Mesh(new T.SphereGeometry(200, 64, 32), skyMaterial());
    if (baked && skyRT) { skyMat.uniforms.tSky.value = skyRT.texture; skyMat.uniforms.uBaked.value = 1; }
    sky.renderOrder = -10; skyG.add(sky);
    // a banded planet, lit from the glare
    const planet = new T.Mesh(new T.SphereGeometry(16, 48, 24), planetMat = new T.ShaderMaterial({ fog: false,
      uniforms: { uSun: { value: new T.Vector3(-0.55, 0.38, -0.75).normalize() }, uFar: { value: 1 }, ...gradeU() },
      vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(mat3(modelMatrix) * normal); vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: NEB + GRADE + `uniform vec3 uSun; uniform float uFar; varying vec3 vN; varying vec3 vP; void main(){
        vec3 n = normalize(vP); float band = fbm(vec3(n.y * 9., n.x * .6, n.z * .6) + fbm(n * 3.) * 1.5);
        vec3 col = mix(vec3(.45, .22, .08), vec3(1., .78, .45), band);
        float lit = max(dot(normalize(vN), uSun), 0.) * .9 + .08;
        float rim = pow(1. - abs(normalize(vN).z), 3.) * .0;
        gl_FragColor = vec4(grade(col * lit + rim) * uFar, 1.); }` }));
    planet.position.set(-80, 58, -120); planet.scale.setScalar(0.75); skyG.add(planet); skyG.userData.planet = planet;
    // the drifting rocks
    const NR = Math.round(get('rocks', 1) * 260);
    if (NR > 0) {
      const g = new T.IcosahedronGeometry(1, 0);
      { const pp = g.attributes.position; for (let i = 0; i < pp.count; i++) pp.setXYZ(i, pp.getX(i) * (0.7 + rnd(i) * 0.6), pp.getY(i) * (0.6 + rnd(i + 3) * 0.5), pp.getZ(i) * (0.7 + rnd(i + 5) * 0.6)); g.computeVertexNormals(); }
      rocks = new T.InstancedMesh(g, new T.MeshLambertMaterial({ color: 0x3a2a22, flatShading: true, emissive: 0x1a0904 }), NR);
      for (let i = 0; i < NR; i++) {
        const a = rnd(i * 5 + 1) * Math.PI * 2, rr = R + 14 + Math.pow(rnd(i * 5 + 2), 0.7) * 95, y = -35 + rnd(i * 5 + 3) * 95;
        p.set(Math.cos(a) * rr, y, Math.sin(a) * rr); qq.setFromEuler(new T.Euler(rnd(i) * 6, rnd(i + 1) * 6, rnd(i + 2) * 6));
        const s = 0.5 + Math.pow(rnd(i * 5 + 4), 3) * 7; sc.set(s, s, s); m.compose(p, qq, sc); rocks.setMatrixAt(i, m);
      }
      rocks.frustumCulled = false; root.add(rocks); sc.set(1, 1, 1);
    }
    // far off: a broken orrery
    orrery = new T.Group(); orrery.position.set(105, 30, -115); orrery.scale.setScalar(0.85); orrery.rotation.set(0.3, -0.6, 0.2);
    const orange = new T.MeshBasicMaterial({ color: 0xff7a2a, fog: false }), dim = new T.MeshBasicMaterial({ color: 0x6e2a10, fog: false });
    for (const [rad, tube, arc, rx, ry, rz] of [[34, 0.7, 4.4, 1.2, 0.2, 0], [29, 0.5, 3.6, 0.2, 1.1, 0.4], [24, 0.45, 5.2, 0.6, 0.7, 1.4], [38, 0.35, 2.4, 1.6, 0.4, 0.9]]) {
      const t = new T.Mesh(new T.TorusGeometry(rad, tube, 6, 96, arc), rnd(rad) < 0.5 ? orange : dim); t.rotation.set(rx, ry, rz); orrery.add(t);
    }
    const ico = new T.IcosahedronGeometry(20, 2), edges = new T.EdgesGeometry(ico), ep = edges.attributes.position.array, keep = [];
    for (let i = 0; i < ep.length; i += 6) { const yv = ep[i + 1], xv = ep[i]; if (rnd(i * 0.37) < 0.55 && !(xv > 6 && yv > -4)) for (let k = 0; k < 6; k++) keep.push(ep[i + k]); }   // a side shattered away
    const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(keep, 3));
    orrery.add(new T.LineSegments(lg, new T.LineBasicMaterial({ color: 0xffa050, fog: false })));
    const core = new T.Mesh(new T.SphereGeometry(5, 24, 12), new T.MeshBasicMaterial({ color: 0xffd28a, fog: false })); orrery.add(core);
    skyG.add(orrery);
    farMats = []; orrery.traverse((c) => { if (c.material && !farMats.includes(c.material)) { c.material.userData.base = c.material.color.clone(); farMats.push(c.material); } });
    graded = '';
    // blob shadows
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), rgd = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    rgd.addColorStop(0, 'rgba(0,0,10,0.6)'); rgd.addColorStop(0.7, 'rgba(0,0,10,0.3)'); rgd.addColorStop(1, 'rgba(0,0,10,0)'); x.fillStyle = rgd; x.fillRect(0, 0, 64, 64);
    const shMat = new T.MeshBasicMaterial({ map: new T.CanvasTexture(cv), transparent: true, depthWrite: false }), shGeo = new T.PlaneGeometry(1, 1);
    for (let i = 0; i < 24; i++) { const s = new T.Mesh(shGeo, shMat); s.rotation.x = -Math.PI / 2; s.renderOrder = 1; s.visible = false; root.add(s); blobs.push(s); }
    root.traverse(c => c.layers.set(2));
    game.scene.add(root);
    root.userData.R = R; built = R;
  }
  function clear() {
    if (!root) return;
    game.scene.remove(root);
    root.traverse(c => { if (c.geometry) c.geometry.dispose(); if (c.material) { for (const k of ['map', 'emissiveMap']) if (c.material[k]) c.material[k].dispose(); c.material.dispose(); } });
    root = null; rocks = null; orrery = null; skyG = null; blobs = []; skyMat = null; planetMat = null; farMats = [];
  }
  // the renderer, once, to bake the sky (look.js runs pre-stages with it)
  let baking = false;
  function bakeSoon() {
    if (baked || baking || !LAB.screen || !LAB.screen.addPre) return;
    baking = true;
    LAB.screen.addPre({ active: () => !baked && on(), render: (r) => { try { bakeSky(r); } catch (e) { console.error('astral sky', e); baked = true; } LAB.screen.sync(); } });
    LAB.screen.sync();
  }

  // ---------------------------------------------------------------- light and haze
  let saved = null, extra = [], fogWas = null;
  function relight(yes) {
    if (yes && !saved) {
      saved = game.scene.children.filter(c => c.isLight).map(L => ({ L, c: L.color.clone(), i: L.intensity }));
      for (const s of saved) {
        if (s.L.isAmbientLight) { s.L.color.set(0xffd2a8); s.L.intensity = 0.38; }
        else if (s.L.isDirectionalLight && s.L.color.getHex() === 0xffffff) { s.L.color.set(0xffc982); s.L.intensity = 0.85; }
        else if (s.L.isDirectionalLight) { s.L.color.set(0x6f9dff); s.L.intensity = 0.55; }
      }
      const hemi = new T.HemisphereLight(0xffb070, 0x2848a8, 0.4); hemi.name = 'astralHemi'; game.scene.add(hemi); extra.push(hemi);
    }
    if (!yes && saved) { for (const s of saved) { s.L.color.copy(s.c); s.L.intensity = s.i; } saved = null; for (const L of extra) game.scene.remove(L); extra = []; }
  }
  function set(yes) {
    if (yes) {
      if (!root || built !== get('size', 42)) build();
      root.visible = true; relight(true); bakeSoon();
      if (game.motes) game.motes.visible = false;
    } else {
      if (root) root.visible = false;
      relight(false);
      if (fogWas) { fogWas.color.copy(fogWas.userData.astralWas); fogWas = null; }
      if (game.motes && (LAB.get('map.pick') || 0) === 0) game.motes.visible = true;
    }
  }

  // ---------------------------------------------------------------- staying on the platform
  function contain() {
    const R = root.userData.R;
    for (const W of game.ALL) {
      const r = Math.hypot(W.pos.x, W.pos.z), lim = R - 0.9;
      if (r > lim) { W.pos.x *= lim / r; W.pos.z *= lim / r; const vn = (W.vel.x * W.pos.x + W.vel.z * W.pos.z) / lim; if (vn > 0) { W.vel.x -= vn * W.pos.x / lim; W.vel.z -= vn * W.pos.z / lim; } }
    }
    if ((o.state === 'air' || o.state === 'ground') && o.p.y < 6) {
      const r = Math.hypot(o.p.x, o.p.z), lim = R - 0.6;
      if (r > lim) {
        const nx = o.p.x / r, nz = o.p.z / r, vn = o.v.x * nx + o.v.z * nz;
        o.p.x = nx * lim; o.p.z = nz * lim;
        if (vn > 0) { const k = 1 + (game.solid.rest || 0.5); o.v.x -= vn * nx * k; o.v.z -= vn * nz * k; if (vn > 4) game.fxBurst(o.p.clone(), 0x9fd8ff, 8, 2); }
      }
    }
    if (D.alive) {
      const r = Math.hypot(D.pos.x, D.pos.z), lim = R - 1.2 * (D.scale || 1);
      if (r > lim) { D.pos.x *= lim / r; D.pos.z *= lim / r; const vn = (D.vel.x * D.pos.x + D.vel.z * D.pos.z) / lim; if (vn > 0) { D.vel.x -= vn * D.pos.x / lim; D.vel.z -= vn * D.pos.z / lim; } }
    }
    for (const V of game.venoms) if (V.alive && Math.hypot(V.g.position.x, V.g.position.z) > R) { V.alive = false; V.g.visible = false; }
    let k = 0;
    const blob = (x, z, y, size) => { const b = blobs[k++]; if (!b) return; const f = 1 / (1 + Math.max(0, y) * 0.35); b.visible = true; b.position.set(x, 0.01, z); b.scale.setScalar(size * f); };
    for (const W of game.ALL) if (W.root.visible) blob(W.pos.x, W.pos.z, W.y, 1.5 * (W.root.scale.y || 1));
    if (o.state !== 'held') blob(o.p.x, o.p.z, o.p.y - 0.4, 1.1);
    if (D.alive && !D.dying && D.scale > 0.3) { const ps = game.demonParts(); for (let i = 0; i < ps.length && k < blobs.length; i += 2) blob(ps[i].x, ps[i].z, 0, ps[i].r * 2.4); }
    for (; k < blobs.length; k++) blobs[k].visible = false;
  }
  function tick(dt) {
    if (!on()) return;
    if (!root || built !== get('size', 42)) set(true);
    bakeSoon(); hook();
    const g = skyLook(), F = game.scene.fog, haze = gradeJS(HAZE, hz, g).getHex();
    if (F && F.color.getHex() !== haze) { F.userData = F.userData || {}; if (!fogWas) { F.userData.astralWas = F.color.clone(); fogWas = F; } F.color.set(haze); }
    if (mats.floor) mats.floor.emissiveIntensity = get('glow', 0.9);
    if (skyMat) skyMat.uniforms.uBright.value = get('sky', 0.45);
    for (const m of [skyMat, planetMat]) if (m) { const u = m.uniforms; u.uHue.value = g.hue; u.uSat.value = g.sat; u.uCon.value = g.con; u.uTint.value = g.tint; u.uTintCol.value.copy(g.tc); }
    if (planetMat) planetMat.uniforms.uFar.value = g.far;
    if (skyG && skyG.userData.planet) skyG.userData.planet.visible = g.far > 0;
    if (orrery) orrery.visible = g.far > 0;
    const key = [g.hue, g.sat, g.con, g.tint, g.tc.getHex(), g.far].join();
    if (key !== graded) { graded = key; for (const m of farMats) gradeJS(m.userData.base, m.color, g).multiplyScalar(g.far); }
    const drift = get('drift', 1);
    if (rocks) rocks.rotation.y += dt * 0.012 * drift;
    if (orrery) orrery.rotation.y += dt * 0.02 * drift;
    contain();
  }
  const HAZE = new T.Color(0x2a140c), hz = new T.Color(), tcol = new T.Color();
  function skyLook() {
    return { hue: get('skyHue', 0) * Math.PI / 180, sat: get('skySat', 1), con: get('skyCon', 1), tint: get('skyTint', 0),
      tc: tcol.setHSL(get('skyTintHue', 215) / 360, 1, 0.5), far: get('far', 1) };
  }
  let hooked = false;
  function hook() { if (hooked) return; hooked = true; window.FEATURES.on('camera', (cam) => { if (skyG && on()) skyG.position.copy(cam.position); }, 'lab'); }
  LAB.astral = { set, tick, R: () => (root && on() ? root.userData.R : 0) };   // R: the platform's radius (0 when it's not the map)

  return [
    { id: 'size', label: 'Arena size', help: 'How far it is from the middle of the platform to its rail', min: 24, max: 70, step: 2, value: 42, dice: false, apply: () => { if (on()) set(true); } },
    { id: 'glow', label: 'Rune glow', help: 'How much the gold rings and runes on the floor glow', min: 0, max: 2, step: 0.05, value: 0.9, dice: false, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'sky', label: 'Nebula brightness', help: 'How bright the nebula sky is', min: 0.1, max: 2, step: 0.05, value: 0.45, dice: false, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'skyHue', label: 'Sky hue', help: 'Turns every colour of the sky round the colour wheel (0 is the gold and orange nebula)', min: -180, max: 180, step: 10, value: 0, dice: false, fmt: (x) => (x > 0 ? '+' : '') + x + '°' },
    { id: 'skySat', label: 'Sky colour', help: 'How colourful the sky is (0 is grey)', min: 0, max: 2, step: 0.05, value: 1, dice: false, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'skyCon', label: 'Sky contrast', help: 'How far apart the bright clouds and the dark dust lanes are', min: 0.3, max: 2.5, step: 0.05, value: 1, dice: false, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'skyTint', label: 'Sky tint', help: 'How much of the tint colour is washed over the sky', min: 0, max: 1, step: 0.05, value: 0, dice: false, fmt: (x) => (x ? Math.round(x * 100) + '%' : 'OFF') },
    { id: 'skyTintHue', label: 'Tint colour', help: 'The colour of the tint, round the colour wheel', min: 0, max: 350, step: 10, value: 215, dice: false, fmt: (x) => x + '°' },
    { id: 'far', label: 'Planet and orrery', help: 'How bright the planet and the broken orrery are (0 hides them)', min: 0, max: 2, step: 0.05, value: 1, dice: false, fmt: (x) => (x ? Math.round(x * 100) + '%' : 'OFF') },
    { id: 'rocks', label: 'Floating rocks', help: 'How many rocks drift around the arena (0 for none)', min: 0, max: 3, step: 0.25, value: 1, dice: false, fmt: (x) => (x ? Math.round(x * 100) + '%' : 'OFF'), apply: () => { if (on()) build(); } },
    { id: 'drift', label: 'Drift', help: 'How fast the rocks and the broken orrery turn (0 holds them still)', min: 0, max: 4, step: 0.25, value: 1, dice: false, fmt: (x) => (x ? Math.round(x * 100) + '%' : 'OFF') }
  ];
});
