// Ingredient: Reef. Made-up sea creatures in the style of procedural coral renders: a simple body (a worm, a
// branching coral, a sea fan, a cluster of blobs, a star) covered in thousands of small parts (spines, beads, tubes,
// cups, petals, hairs). Each part points out of the surface, is sized along the body and coloured from a palette.
// The look comes from three things: lots of parts (one InstancedMesh, so thousands cost one draw), each part dark
// at its base and light at its tip (cheap shadowing between them), and a waxy glow at grazing angles (light seeming
// to pass through). Everything moves in the vertex shader, nothing per part on the CPU: a slow sway and current,
// parts leaning away from a hand and shrinking back where touched (Shy), ripples running out from a pulse, and
// growing in from the root.
//   const R = KIT.reef(scene); R.build(); each frame R.update(dt, handLocal or null); R.pulse(localPoint); R.regrow();
//   R.cast(ray) gives where a ray meets the creature (or null); R.group is the creature (turn it as you like).
(() => {
  const game = LAB.game, T = game.THREE;
  const v = (id, d) => LAB.get(id) ?? d;
  const BODIES = ['WORM', 'CORAL', 'FAN', 'BLOBS', 'STAR'];
  const PARTS = ['SPINE', 'BEAD', 'TUBE', 'CUP', 'PETAL', 'HAIR'];
  // [name, body, ramp start, ramp middle, ramp end, tip]
  const PALS = [
    ['CORAL', 0xc8443a, 0xff5a4a, 0xff8f73, 0xffd9c4, 0x2a0d12],
    ['URCHIN', 0x16161c, 0x2a2a33, 0xd8d6d0, 0xffffff, 0x0b0b0e],
    ['LAGOON', 0x1b2fd0, 0x2340ff, 0x6f9bff, 0xeef3ff, 0xffffff],
    ['MOSS', 0x55702c, 0x7d9a3e, 0xb8d07a, 0xf1f6c8, 0xd9e85a],
    ['SUNSET', 0xc0392b, 0xffb020, 0xff6a3d, 0xd93a8a, 0x30102a],
    ['PEARL', 0x8a7766, 0xf2ece0, 0xd9cbb8, 0xb89a86, 0x3a2a22],
    ['LILAC', 0x5a2f99, 0xb58ae8, 0xe0a0d8, 0xffe6f6, 0x2a1050],
    ['EMBER', 0x2a0d08, 0xffd23f, 0xff5a1f, 0x8a1a10, 0x140806]
  ];
  const COLOUR_BY = ['ALONG', 'LENGTH', 'SPECKLE'];
  const BACKS = [['LIGHT', 0xe4e6e9, 0x9ea2a8], ['DARK', 0x3b3e46, 0x0e0f12], ['WARM', 0xf0e2cf, 0xa58f78], ['NONE', 0, 0]];
  const STRUCT = ['seed', 'body', 'size', 'thick', 'curl', 'branch', 'part', 'density', 'len', 'width', 'splay', 'comb', 'variety', 'taper', 'accent', 'accentPart', 'palette', 'colourBy', 'jitter'];

  const rngOf = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const V = (x, y, z) => new T.Vector3(x, y, z);

  // ---------------------------------------------------------------- bodies: a list of tapered segments
  // seg: { a, b, ra, rb, ta, tb } (t: 0 at the root, 1 at the far tips: growth order and colour)
  function body(rnd) {
    const kind = v('reef.body', 0), S = v('reef.size', 1), TH = v('reef.thick', 1), curl = v('reef.curl', 0.5), br = v('reef.branch', 0.5);
    const segs = [];
    const turn = (d, amt) => { const r = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(); return d.clone().applyAxisAngle(r, amt).normalize(); };
    const path = (p0, d0, n, len, r0, r1, t0, t1, bend, flat) => {
      let p = p0.clone(), d = d0.clone(), spin = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
      const pts = [p.clone()];
      for (let i = 0; i < n; i++) {
        spin = turn(spin, 0.6); d.applyAxisAngle(spin, bend * (0.5 + rnd() * 0.5)); if (flat) { d.z *= 0.2; } d.normalize();
        p = p.clone().addScaledVector(d, len / n); pts.push(p);
      }
      for (let i = 0; i < n; i++) {
        const u0 = i / n, u1 = (i + 1) / n;
        segs.push({ a: pts[i], b: pts[i + 1], ra: r0 + (r1 - r0) * u0, rb: r0 + (r1 - r0) * u1, ta: t0 + (t1 - t0) * u0, tb: t0 + (t1 - t0) * u1 });
      }
      return { end: pts[n], dir: d };
    };
    if (kind === 0) {   // WORM: one long curling tube, thickest in the middle
      const n = 30, L = 3.4 * S, R = 0.34 * S * TH;
      let p = V(0, 0, 0), d = V(1, (rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.6).normalize(), yaw = 0, pitch = 0;
      const pts = [p.clone()];
      for (let i = 0; i < n; i++) {
        yaw = yaw * 0.8 + (rnd() - 0.5) * curl * 0.9; pitch = pitch * 0.8 + (rnd() - 0.5) * curl * 0.7;
        d.applyAxisAngle(V(0, 1, 0), yaw * 0.5).applyAxisAngle(V(0, 0, 1), pitch * 0.5).normalize();
        p = p.clone().addScaledVector(d, L / n); pts.push(p);
      }
      const rad = (u) => R * Math.pow(Math.max(0.05, Math.sin(Math.PI * (0.06 + 0.88 * u))), 0.6);
      for (let i = 0; i < n; i++) segs.push({ a: pts[i], b: pts[i + 1], ra: rad(i / n), rb: rad((i + 1) / n), ta: i / n, tb: (i + 1) / n });
    } else if (kind === 1 || kind === 2) {   // CORAL / FAN: branching, a fan stays in one plane
      const flat = kind === 2, depthMax = 2 + Math.round(br * 3), all = [];
      const grow = (p, d, r, depth, t) => {
        const len = S * (flat ? 0.75 : 0.9) * (1 - depth * 0.12) * (0.75 + rnd() * 0.5);
        const tEnd = t + 1;
        const e = path(p, d, 3, len, r, r * 0.78, t, tEnd, 0.18 + curl * 0.35, flat);
        all.push(tEnd);
        if (depth >= depthMax) return;
        const kids = rnd() < 0.35 + br * 0.6 ? 2 + (rnd() < br * 0.4 ? 1 : 0) : 1;
        for (let k = 0; k < kids; k++) {
          let nd;
          if (flat) { const a = Math.atan2(e.dir.y, e.dir.x) + (kids === 1 ? (rnd() - 0.5) * 0.4 : (k / (kids - 1) - 0.5) * (0.9 + br * 0.6)); nd = V(Math.cos(a), Math.sin(a), (rnd() - 0.5) * 0.08).normalize(); }
          else nd = turn(e.dir, kids === 1 ? 0.25 : 0.45 + rnd() * 0.45);
          grow(e.end, nd, r * 0.74, depth + 1, tEnd);
        }
      };
      const r0 = (flat ? 0.16 : 0.22) * S * TH;
      grow(V(0, 0, 0), V((rnd() - 0.5) * 0.2, 1, (rnd() - 0.5) * 0.2).normalize(), r0, 0, 0);
      if (!flat && br > 0.6) grow(V(0, 0, 0), V((rnd() - 0.5) * 1.2, 1, (rnd() - 0.5) * 1.2).normalize(), r0 * 0.8, 1, 0);
      const mx = Math.max(...all); for (const s of segs) { s.ta /= mx; s.tb /= mx; }
    } else if (kind === 3) {   // BLOBS: a cluster of round lumps
      const n = 3 + Math.floor(rnd() * 3 + br * 3), first = V(0, 0, 0);
      for (let i = 0; i < n; i++) {
        const r = S * TH * (0.32 + rnd() * 0.32) * (i ? 1 : 1.25);
        const c = i ? V(rnd() - 0.5, (rnd() - 0.5) * 0.8, rnd() - 0.5).normalize().multiplyScalar(S * (0.35 + rnd() * 0.45 + curl * 0.3)) : first;
        const t = Math.min(1, c.length() / (S * 1.1));
        segs.push({ a: c, b: c, ra: r, rb: r, ta: t, tb: t });
      }
    } else {   // STAR: arms out from a middle, curling up at the ends
      const arms = 4 + Math.floor(rnd() * 3 + br * 2), R = 0.3 * S * TH, tilt = rnd() * 0.5;
      segs.push({ a: V(0, 0, 0), b: V(0, 0, 0), ra: R * 1.5, rb: R * 1.5, ta: 0, tb: 0 });
      for (let k = 0; k < arms; k++) {
        const a = (k / arms) * Math.PI * 2 + rnd() * 0.3, d = V(Math.cos(a), tilt * (rnd() - 0.3), Math.sin(a)).normalize();
        path(V(0, 0, 0), d, 8, S * (1.3 + rnd() * 0.4), R, R * 0.25, 0, 1, 0.1 + curl * 0.3, false);
      }
    }
    // centred on the origin
    const box = new T.Box3(); for (const s of segs) { box.expandByPoint(s.a); box.expandByPoint(s.b); }
    const c = box.getCenter(V()); for (const s of segs) { if (s.a === s.b) { s.a = s.b = s.a.clone().sub(c); } else { s.a = s.a.clone().sub(c); s.b = s.b.clone().sub(c); } }
    return segs;
  }

  // ---------------------------------------------------------------- part shapes: base at y = 0, tip at y = 1, about 1 wide
  function partGeo(kind) {
    let g;
    if (kind === 0) g = new T.ConeGeometry(0.5, 1, 6, 4, true).translate(0, 0.5, 0);
    else if (kind === 1) g = new T.SphereGeometry(0.5, 8, 6).translate(0, 0.5, 0);
    else if (kind === 2) g = merge([new T.CylinderGeometry(0.42, 0.5, 0.82, 8, 3, true).translate(0, 0.41, 0), new T.SphereGeometry(0.42, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.82, 0)]);
    else if (kind === 3) g = merge([new T.CylinderGeometry(0.62, 0.2, 0.8, 10, 3, true).translate(0, 0.4, 0), new T.CylinderGeometry(0.62, 0.62, 0.2, 10, 1, true).translate(0, 0.9, 0)]);
    else if (kind === 4) g = new T.SphereGeometry(0.5, 10, 8).scale(1, 1, 0.16).translate(0, 0.5, 0);
    else g = new T.CylinderGeometry(0.12, 0.5, 1, 5, 6, true).translate(0, 0.5, 0);
    // dark at the base, light at the tip: the parts seem to shade each other
    const p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const y = Math.max(0, Math.min(1, p.getY(i))), k = 0.45 + 0.55 * y * y * (3 - 2 * y); col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k; }
    g.setAttribute('color', new T.BufferAttribute(col, 3));
    return g;
  }
  function merge(list) {   // indexed geometries with position and normal into one
    let nv = 0, ni = 0; for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), idx = new Uint32Array(ni); let ov = 0, oi = 0;
    for (const g of list) {
      pos.set(g.attributes.position.array, ov * 3); nor.set(g.attributes.normal.array, ov * 3);
      const n = g.attributes.position.count;
      if (g.index) for (let i = 0; i < g.index.count; i++) idx[oi++] = g.index.array[i] + ov; else for (let i = 0; i < n; i++) idx[oi++] = i + ov;
      ov += n;
    }
    const out = new T.BufferGeometry(); out.setAttribute('position', new T.BufferAttribute(pos, 3)); out.setAttribute('normal', new T.BufferAttribute(nor, 3)); out.setIndex(new T.BufferAttribute(idx, 1));
    return out;
  }

  // ---------------------------------------------------------------- the shader: shared uniforms
  const U = {
    uTime: { value: 0 }, uSway: { value: 0.1 }, uSpeed: { value: 1 }, uCurrent: { value: V(0.1, 0, 0) },
    uHand: { value: V(99, 99, 99) }, uHandR: { value: 0.8 }, uPush: { value: 0.6 }, uShy: { value: 0.5 },
    uGrow: { value: 1 }, uRip: { value: [0, 1, 2, 3].map(() => new T.Vector4(0, 0, 0, -99)) }, uRipAmp: { value: 0.7 },
    uTip: { value: new T.Color(0) }, uTipAmt: { value: 0 }, uWax: { value: 0.3 }
  };
  const VHEAD = `uniform float uTime, uSway, uSpeed, uHandR, uPush, uShy, uGrow, uRipAmp; uniform vec3 uCurrent, uHand; uniform vec4 uRip[4];
attribute float aOrder; varying float vH;
#ifdef REEF_BODY
attribute vec3 aAnchor;
#endif
`;
  const VPART = `vec4 mvPosition = vec4( transformed, 1.0 );
float hh = clamp(position.y, 0.0, 1.0); vH = hh;
#ifdef USE_INSTANCING
  mvPosition.xyz *= smoothstep(aOrder, aOrder + 0.08, uGrow * 1.1);   // grows out from its base
  mvPosition = instanceMatrix * mvPosition;
  vec3 base = instanceMatrix[3].xyz; float len = length(instanceMatrix[1].xyz), w = hh * hh * len;
  // pulled back toward the base: ripples going by, and a hand close by (Shy)
  float back = 0.0;
  for (int i = 0; i < 4; i++) { float age = uTime - uRip[i].w; if (age > 0.0 && age < 3.0) { float d = length(base - uRip[i].xyz) - age * 2.2;
    back += exp(-d * d * 6.0) * (1.0 - age / 3.0) * uRipAmp; } }
  vec3 dh = base - uHand; float dl = length(dh), near = max(0.0, 1.0 - dl / uHandR);
  back += near * near * uShy;
  mvPosition.xyz = base + (mvPosition.xyz - base) * (1.0 - clamp(back, 0.0, 0.85));
  // leaning away from the hand, a sway of its own and the current
  float ph = dot(base, vec3(1.7, 2.3, 1.3));
  vec3 sw = vec3(sin(uTime * uSpeed + ph), 0.35 * sin(uTime * uSpeed * 1.3 + ph * 1.7), cos(uTime * uSpeed * 0.9 + ph * 0.8));
  mvPosition.xyz += (sw * uSway + uCurrent * (0.6 + 0.4 * sin(uTime * uSpeed * 0.5 + base.y * 1.3)) + (dh / max(dl, 1e-3)) * near * uPush * 1.5) * w;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`;
  const VBODY = `#include <begin_vertex>
vH = 0.0; transformed = mix(aAnchor, transformed, smoothstep(aOrder, aOrder + 0.08, uGrow * 1.1));`;
  function hook(m, isBody) {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U);
      s.vertexShader = (isBody ? '#define REEF_BODY\n' : '') + VHEAD + (isBody ? s.vertexShader.replace('#include <begin_vertex>', VBODY) : s.vertexShader.replace('#include <project_vertex>', VPART));
      s.fragmentShader = 'uniform vec3 uTip; uniform float uTipAmt, uWax; varying float vH;\n' + s.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uTip, smoothstep(0.55, 1.0, vH) * uTipAmt);')
        .replace('#include <dithering_fragment>', m.isMeshBasicMaterial ? '#include <dithering_fragment>'
          : '{ float fr = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition))); gl_FragColor.rgb += diffuseColor.rgb * uWax * (0.3 + fr * fr * 1.4); }\n#include <dithering_fragment>');
    };
    m.customProgramCacheKey = () => 'reef' + (isBody ? 'B' : 'P') + m.type;
    return m;
  }
  let grad = null, gradN = 0;
  function material(col, vc, isBody) {
    const sh = v('stage.shade', 0), base = { color: new T.Color(col), vertexColors: vc, side: T.DoubleSide };
    let m;
    if (sh === 1) m = new T.MeshBasicMaterial(base);
    else if (sh === 2) m = new T.MeshStandardMaterial({ ...base, roughness: 0.6, metalness: 0 });
    else { const n = v('stage.bands', 3); if (!grad || gradN !== n) { gradN = n; const d = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const g = Math.round(55 + (175 * i) / (n - 1)); d.set([g, g, g, 255], i * 4); }
      grad = new T.DataTexture(d, n, 1, T.RGBAFormat); grad.minFilter = grad.magFilter = T.NearestFilter; grad.generateMipmaps = false; grad.needsUpdate = true; }
      m = new T.MeshToonMaterial({ ...base, gradientMap: grad }); }
    return hook(m, isBody);
  }

  // ---------------------------------------------------------------- the creature
  KIT.reef = (scene) => {
    const R = { group: new T.Group(), segs: [], parts: [], grow: 1, growT: 0 };
    scene.add(R.group);
    // the studio backdrop: a big sphere, light above and darker below
    const backGeo = new T.SphereGeometry(60, 24, 16), backCol = new Float32Array(backGeo.attributes.position.count * 3);
    backGeo.setAttribute('color', new T.BufferAttribute(backCol, 3));
    const back = new T.Mesh(backGeo, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, depthWrite: false, fog: false }));
    back.renderOrder = -10; scene.add(back);
    let backAt = -1;
    function backdrop() {
      const b = v('reef.backdrop', 0); if (b === backAt) return; backAt = b; back.visible = b !== 3; if (b === 3) return;
      const top = new T.Color(BACKS[b][1]), bot = new T.Color(BACKS[b][2]), p = backGeo.attributes.position, c = new T.Color();
      for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 60, k = Math.max(0, Math.min(1, 0.45 + y * 0.7)); c.copy(bot).lerp(top, k * k * (3 - 2 * k)); backCol.set([c.r, c.g, c.b], i * 3); }
      backGeo.attributes.color.needsUpdate = true;
    }
    let bodyMesh = null, partMeshes = [], shadeAt = '';
    const clear = () => { for (const m of [bodyMesh, ...partMeshes]) if (m) { R.group.remove(m); m.geometry.dispose(); m.material.dispose(); } bodyMesh = null; partMeshes = []; };

    R.build = () => {
      clear(); backdrop();
      const rnd = rngOf(v('reef.seed', 1) * 7919 + 13), segs = body(rnd); R.segs = segs;
      const pal = PALS[v('reef.palette', 0)];
      // ---- the body: a tube per segment and a ball at each end, with what it grows from (anchor) and when (order)
      const pieces = [];
      const add = (g, anchor, orderOf) => {
        const p = g.attributes.position, an = new Float32Array(p.count * 3), or = new Float32Array(p.count), col = new Float32Array(p.count * 3).fill(1);
        for (let i = 0; i < p.count; i++) { an.set([anchor.x, anchor.y, anchor.z], i * 3); or[i] = orderOf(i); }
        g.setAttribute('aAnchor', new T.BufferAttribute(an, 3)); g.setAttribute('aOrder', new T.BufferAttribute(or, 1)); g.setAttribute('color', new T.BufferAttribute(col, 3));
        pieces.push(g);
      };
      const up = V(0, 1, 0), q = new T.Quaternion();
      for (const s of segs) {
        const L = s.a.distanceTo(s.b);
        if (L > 1e-5) {
          const g = new T.CylinderGeometry(s.rb, s.ra, L, 10, 1, true);   // CylinderGeometry: top is +y
          q.setFromUnitVectors(up, s.b.clone().sub(s.a).normalize());
          const top = []; for (let i = 0; i < g.attributes.position.count; i++) top.push(g.attributes.position.getY(i) > 0);
          g.translate(0, L / 2, 0).applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(q)).translate(s.a.x, s.a.y, s.a.z);
          add(g, s.a, (i) => (top[i] ? s.tb : s.ta));
        }
        for (const [c, r, t, end] of [[s.a, s.ra, s.ta, 0], [s.b, s.rb, s.tb, 1]]) { if (L <= 1e-5 && end) continue; add(new T.SphereGeometry(r, 10, 8).translate(c.x, c.y, c.z), s.a, () => t); }
      }
      const bg = merge(pieces); for (const k of ['aAnchor', 'aOrder', 'color']) { let n = 0; const size = k === 'aOrder' ? 1 : 3, arr = new Float32Array(bg.attributes.position.count * size); for (const g of pieces) { arr.set(g.attributes[k].array, n); n += g.attributes[k].array.length; } bg.setAttribute(k, new T.BufferAttribute(arr, size)); }
      pieces.forEach(g => g.dispose());
      bodyMesh = new T.Mesh(bg, material(pal[1], false, true)); bodyMesh.frustumCulled = false; R.group.add(bodyMesh);

      // ---- the parts: scattered over the surface by area; a spot inside another segment is skipped
      const N = Math.round(v('reef.density', 2500)), area = segs.map(s => { const L = s.a.distanceTo(s.b), r = (s.ra + s.rb) / 2; return 2 * Math.PI * r * L + 2 * Math.PI * (s.ra * s.ra + s.rb * s.rb) * (L < 1e-5 ? 1 : 0.5); });
      const tot = area.reduce((a, b) => a + b, 0), cum = []; let acc = 0; for (const a of area) cum.push((acc += a) / tot);
      const inside = (p, skip) => { for (let j = 0; j < segs.length; j++) { if (j === skip) continue; const s = segs[j], ab = s.b.clone().sub(s.a), L2 = ab.lengthSq();
        const u = L2 > 1e-10 ? Math.max(0, Math.min(1, p.clone().sub(s.a).dot(ab) / L2)) : 0; const r = s.ra + (s.rb - s.ra) * u; if (p.distanceToSquared(s.a.clone().addScaledVector(ab, u)) < r * r * 0.92) return true; } return false; };
      const len0 = v('reef.len', 0.35) * v('reef.size', 1), wid = v('reef.width', 0.25), splay = v('reef.splay', 0.3), comb = v('reef.comb', 0), variety = v('reef.variety', 0.4), taper = v('reef.taper', 0.5);
      const accent = v('reef.accent', 0), kinds = [v('reef.part', 0), v('reef.accentPart', 1)], cBy = v('reef.colourBy', 0), jit = v('reef.jitter', 0.15);
      const ramp = [new T.Color(pal[2]), new T.Color(pal[3]), new T.Color(pal[4])], tipC = new T.Color(pal[5]);
      const rampAt = (k, out) => { k = Math.max(0, Math.min(1, k)); return k < 0.5 ? out.copy(ramp[0]).lerp(ramp[1], k * 2) : out.copy(ramp[1]).lerp(ramp[2], k * 2 - 1); };
      const lists = [[], []];
      for (let tries = 0; tries < N * 4 && lists[0].length + lists[1].length < N; tries++) {
        const r0 = rnd(); let si = cum.findIndex(c => c >= r0); if (si < 0) si = segs.length - 1; const s = segs[si];
        const ab = s.b.clone().sub(s.a), L = ab.length(), along = L > 1e-5 ? ab.clone().divideScalar(L) : V(0, 1, 0);
        let p, n, u;
        if (L > 1e-5 && rnd() < (2 * Math.PI * ((s.ra + s.rb) / 2) * L) / area[si]) {   // the tube's side
          u = rnd(); const side = Math.abs(along.y) < 0.9 ? V(0, 1, 0).cross(along).normalize() : V(1, 0, 0).cross(along).normalize(), side2 = along.clone().cross(side), a = rnd() * Math.PI * 2;
          n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(side2, Math.sin(a)); p = s.a.clone().addScaledVector(ab, u).addScaledVector(n, s.ra + (s.rb - s.ra) * u);
        } else {   // a ball at one end
          const end = L < 1e-5 || rnd() < 0.5 ? 0 : 1; u = end; const c = end ? s.b : s.a, r = end ? s.rb : s.ra;
          n = V(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1); if (n.lengthSq() < 1e-4) continue; n.normalize(); p = c.clone().addScaledVector(n, r);
        }
        if (inside(p, si)) continue;
        const t = s.ta + (s.tb - s.ta) * u, k = rnd() < accent ? 1 : 0;
        const dir = n.clone().addScaledVector(along, comb).add(V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(splay * 2)).normalize();
        const prof = 1 - taper * Math.pow(Math.abs(t * 2 - 1), 1.5) * (v('reef.body', 0) === 0 ? 1 : 0) - taper * t * 0.6 * (v('reef.body', 0) === 0 ? 0 : 1);
        const L1 = len0 * Math.max(0.15, prof) * (1 - variety * 0.5 + variety * rnd()) * (k ? 0.45 : 1);
        lists[k].push({ p, dir, L: L1, t, r: rnd(), spin: rnd() * Math.PI * 2 });
      }
      let maxL = 1e-6; for (const l of lists) for (const e of l) maxL = Math.max(maxL, e.L);
      const m4 = new T.Matrix4(), qq = new T.Quaternion(), qs = new T.Quaternion(), sc = V(), col = new T.Color();
      lists.forEach((list, k) => {
        if (!list.length) return;
        const g = partGeo(kinds[k]), ord = new Float32Array(list.length);
        const im = new T.InstancedMesh(g, material(new T.Color(1.2, 1.2, 1.2), true, false), list.length); im.frustumCulled = false;
        list.forEach((e, i) => {
          qq.setFromUnitVectors(up, e.dir); qs.setFromAxisAngle(up, e.spin); qq.multiply(qs);
          const kind = kinds[k], w = kind === 1 ? e.L : kind === 5 ? e.L * wid * 0.5 : e.L * wid * (kind === 3 ? 1.6 : kind === 4 ? 2.4 : 1);
          m4.compose(e.p, qq, sc.set(w, e.L, w)); im.setMatrixAt(i, m4);
          if (k) col.copy(tipC).lerp(ramp[2], 0.15); else rampAt(cBy === 0 ? e.t : cBy === 1 ? e.L / maxL : e.r < 0.5 ? e.r * 0.4 : 0.6 + e.r * 0.4, col);
          const j = 1 + (rnd() - 0.5) * jit * 2; col.r *= j; col.g *= j; col.b *= j; im.setColorAt(i, col);
          ord[i] = e.t;
        });
        g.setAttribute('aOrder', new T.InstancedBufferAttribute(ord, 1));
        im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
        R.group.add(im); partMeshes.push(im);
      });
      R.count = lists[0].length + lists[1].length; R.reach = len0;
      // fitted to the same size on screen whatever its shape: the furthest point of body or part from the middle
      let rad = 0.1; for (const s of segs) rad = Math.max(rad, s.a.length() + s.ra, s.b.length() + s.rb);
      R.radius = rad + len0 * 0.8;   // a study scales the group to fit its screen
      shadeAt = v('stage.shade', 0) + '|' + v('stage.bands', 3);
      U.uTip.value.set(pal[5]);
    };
    R.regrow = () => { R.growT = 0; U.uGrow.value = 0; };
    R.pulse = (p) => { const r = U.uRip.value.reduce((a, b) => (b.w < a.w ? b : a)); r.set(p.x, p.y, p.z, U.uTime.value); };
    // where a ray meets the creature: the closest segment it passes within its radius plus the parts' length
    R.cast = (ray) => {
      const inv = new T.Matrix4().copy(R.group.matrixWorld).invert(), r = ray.clone().applyMatrix4(inv);
      let best = null, bt = 1e9; const P = V(), Q = V();
      for (const s of R.segs) {
        const d2 = s.a.distanceToSquared(s.b) < 1e-10 ? (r.closestPointToPoint(s.a, P), P.distanceToSquared(s.a)) : r.distanceSqToSegment(s.a, s.b, P, Q), rad = Math.max(s.ra, s.rb) + R.reach * 0.8;
        if (d2 < rad * rad) { const t = P.distanceTo(r.origin) - Math.sqrt(Math.max(0, rad * rad - d2)); if (t < bt) { bt = t; best = r.at(Math.max(0, t), V()); } }
      }
      return best;   // in the creature's own space
    };
    R.update = (dt, hand) => {
      const now = (U.uTime.value += dt);
      if (U.uGrow.value < 1) { R.growT += dt; U.uGrow.value = Math.min(1, R.growT / v('reef.growT', 2.5)); }
      U.uSway.value = v('reef.sway', 0.12); U.uSpeed.value = v('reef.speed', 1); U.uCurrent.value.set(v('reef.current', 0.1), 0, v('reef.current', 0.1) * 0.4);
      U.uPush.value = v('reef.push', 0.6); U.uShy.value = v('reef.shy', 0.5); U.uRipAmp.value = v('reef.ripple', 0.7);
      U.uTipAmt.value = v('reef.tips', 0); U.uWax.value = v('reef.wax', 0.3); U.uHandR.value = 0.5 + R.reach * 1.5;
      if (hand) U.uHand.value.lerp(hand, Math.min(1, dt * 14)); else U.uHand.value.set(99, 99, 99);
      const every = v('reef.breathe', 0); if (every && now - (R.lastBreath || 0) > every) { R.lastBreath = now; const s = R.segs[0]; if (s) R.pulse(s.a); }
      // the whole thing drifts a little, like it's floating
      R.group.position.y = Math.sin(now * 0.6) * 0.06 * v('reef.size', 1);
      const key = STRUCT.map(k => v('reef.' + k)).join('|');
      if (key !== R.key) { R.key = key; R.build(); }
      else if (v('stage.shade', 0) + '|' + v('stage.bands', 3) !== shadeAt) R.build();
      backdrop();
    };
    R.key = STRUCT.map(k => v('reef.' + k)).join('|'); R.build();
    return R;
  };
  KIT.REEF = { BODIES, PARTS, PALS, STRUCT };

  LAB.shelf('reef', 'Reef', () => [
    { id: 'seed', label: 'Species', help: 'Which one: every number is a different creature with the same knobs', min: 1, max: 999, step: 1, value: 1 },
    { id: 'body', label: 'Body', help: 'WORM, CORAL (branching), FAN (branching flat), BLOBS, STAR', min: 0, max: BODIES.length - 1, step: 1, value: 0, fmt: (x) => BODIES[x] },
    { id: 'part', label: 'Parts', help: 'What covers it: SPINE, BEAD, TUBE (polyps), CUP, PETAL, HAIR', min: 0, max: PARTS.length - 1, step: 1, value: 0, fmt: (x) => PARTS[x] },
    { id: 'accentPart', label: 'Accent parts', help: 'A second kind mixed in, small, in the tip colour', min: 0, max: PARTS.length - 1, step: 1, value: 1, fmt: (x) => PARTS[x] },
    { id: 'accent', label: 'Accent amount', help: 'How many of the parts are the accent kind', min: 0, max: 0.6, step: 0.05, value: 0 },
    { id: 'palette', label: 'Palette', help: 'Body colour, a ramp of three for the parts, and a tip colour', min: 0, max: PALS.length - 1, step: 1, value: 0, fmt: (x) => PALS[x][0] },
    { id: 'colourBy', label: 'Colour by', help: 'ALONG the body from root to tips, by LENGTH of each part, or SPECKLE at random', min: 0, max: 2, step: 1, value: 0, fmt: (x) => COLOUR_BY[x] },
    { id: 'tips', label: 'Tips', help: 'How much each part\'s tip takes the tip colour', min: 0, max: 1, step: 0.05, value: 0 },
    { id: 'density', label: 'Density', help: 'How many parts (thousands are fine on a laptop; the phone likes under 4000)', min: 200, max: 12000, step: 100, value: 2500 },
    { id: 'len', label: 'Part length', help: 'How long the parts are', min: 0.05, max: 1.2, step: 0.05, value: 0.35 },
    { id: 'width', label: 'Part width', help: 'How thick, for their length', min: 0.05, max: 1, step: 0.05, value: 0.25 },
    { id: 'variety', label: 'Variety', help: 'Some long, some short', min: 0, max: 1, step: 0.05, value: 0.4 },
    { id: 'taper', label: 'Taper', help: 'Shorter toward the ends and tips', min: 0, max: 1, step: 0.05, value: 0.5 },
    { id: 'splay', label: 'Splay', help: 'How messily they point: 0 straight out of the surface', min: 0, max: 1, step: 0.05, value: 0.3 },
    { id: 'comb', label: 'Comb', help: 'Laid along the body like fur (below 0: the other way)', min: -1.5, max: 1.5, step: 0.1, value: 0 },
    { id: 'jitter', label: 'Colour jitter', help: 'Each part a little lighter or darker', min: 0, max: 0.5, step: 0.05, value: 0.15 },
    { id: 'size', label: 'Size', help: 'How big the body is', min: 0.4, max: 2, step: 0.05, value: 1 },
    { id: 'thick', label: 'Thickness', help: 'How fat the body is', min: 0.3, max: 2.5, step: 0.05, value: 1 },
    { id: 'curl', label: 'Curl', help: 'How much it bends and winds', min: 0, max: 1.5, step: 0.05, value: 0.5 },
    { id: 'branch', label: 'Branching', help: 'More branches, lumps or arms', min: 0, max: 1, step: 0.05, value: 0.5 },
    { id: 'sway', label: 'Sway', help: 'Each part waving on its own', min: 0, max: 0.6, step: 0.02, value: 0.12 },
    { id: 'current', label: 'Current', help: 'All bending one way, like water flowing past', min: 0, max: 0.8, step: 0.05, value: 0.1 },
    { id: 'speed', label: 'Sway speed', help: 'How fast it all moves', min: 0, max: 4, step: 0.1, value: 1 },
    { id: 'push', label: 'Lean away', help: 'Parts bending away from your hand', min: 0, max: 1.5, step: 0.05, value: 0.6 },
    { id: 'shy', label: 'Shy', help: 'Parts pulling in where your hand is, like polyps hiding', min: 0, max: 1, step: 0.05, value: 0.5 },
    { id: 'ripple', label: 'Ripple', help: 'How hard a pulse makes the parts flinch as it spreads', min: 0, max: 1, step: 0.05, value: 0.7 },
    { id: 'breathe', label: 'Breathe', help: 'A pulse by itself every few seconds from the root', min: 0, max: 10, step: 0.5, value: 0, fmt: (x) => (x ? x + ' s' : 'OFF') },
    { id: 'growT', label: 'Grow time', help: 'Seconds to grow in from the root', min: 0.5, max: 8, step: 0.5, value: 2.5 },
    { id: 'wax', label: 'Wax', help: 'Light seeming to glow through the edges (soft, waxy, like the renders)', min: 0, max: 1.2, step: 0.05, value: 0.3 },
    { id: 'backdrop', label: 'Backdrop', help: 'Studio sweep: LIGHT, DARK, WARM, or NONE (the Stage sky)', min: 0, max: BACKS.length - 1, step: 1, value: 0, fmt: (x) => BACKS[x][0] }
  ]);
})();
