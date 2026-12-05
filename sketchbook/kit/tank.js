// Ingredient: Tank. A glass tank to set reef creatures (kit/reef.js) and other things in: an AQUARIUM (water: sand,
// light caustics rippling on the floor, rising bubbles, a blue haze, things sink slowly and drift in a current) or a
// TERRARIUM (air: soil with moss, warm light, things fall and hang). Its numbers are the Tank shelf.
//   const K = KIT.tank(scene, kind); K.floor(x, z) -> height; K.W, K.D, K.H; K.update(dt); K.setKind(kind)
//   K.env(kind) -> { gravity, drag, current, stiff } for the creatures' skeletons (world units).
(() => {
  const game = LAB.game, T = game.THREE;
  const v = (id, d) => LAB.get(id) ?? d;
  const KINDS = ['AQUARIUM', 'TERRARIUM'];
  const LOOK = [
    { floorLo: 0xc9b48a, floorHi: 0xefe2c0, back: 0x0d2a3a, fog: 0x1b5a74, glass: 0x9fe8ff },
    { floorLo: 0x4a3522, floorHi: 0x6e5236, back: 0x2a2622, fog: 0x000000, glass: 0xffffff, moss: 0x5f7f2e }
  ];

  KIT.tank = (scene, kind = 0) => {
    const K = { W: 12, D: 7, H: 6.5, kind, group: new T.Group(), time: 0 };
    scene.add(K.group);
    // the floor: low dunes, a little higher at the back
    K.floor = (x, z) => 0.3 + 0.18 * Math.sin(x * 0.7 + 1.3) * Math.cos(z * 0.9) + 0.08 * Math.sin(x * 2.1 + z * 1.7) + 0.25 * Math.max(0, -z / K.D);
    let floorM = null, caustic = null, glass = null, bubbles = null, moss = [];
    function build() {
      for (const o of [...K.group.children]) { K.group.remove(o); o.geometry && o.geometry.dispose(); }
      moss = [];
      const L = LOOK[K.kind], W = K.W, D = K.D, H = K.H;
      // floor
      const geo = new T.PlaneGeometry(W, D, 60, 36); geo.rotateX(-Math.PI / 2);
      const P = geo.attributes.position, cols = new Float32Array(P.count * 3), lo = new T.Color(L.floorLo), hi = new T.Color(L.floorHi), mc = new T.Color(L.moss || 0), c = new T.Color();
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i), z = P.getZ(i), h = K.floor(x, z); P.setY(i, h);
        c.copy(lo).lerp(hi, Math.min(1, Math.max(0, 0.5 + h * 2 + 0.15 * Math.sin(x * 9) * Math.sin(z * 7))));
        if (K.kind === 1) { const m = Math.sin(x * 0.9 + 2) * Math.cos(z * 1.3) + 0.4 * Math.sin(x * 3 + z * 2); if (m > 0.55) c.lerp(mc, Math.min(1, (m - 0.55) * 3)); }
        cols.set([c.r, c.g, c.b], i * 3);
      }
      geo.setAttribute('color', new T.BufferAttribute(cols, 3)); geo.computeVertexNormals();
      floorM = KIT.mesh(geo, 0xffffff, { vc: true, outline: false }); K.group.add(floorM);
      // a dark base and rim
      const base = KIT.mesh(new T.BoxGeometry(W + 0.4, 0.5, D + 0.4), 0x1c1c22, { outline: false }); base.position.y = -0.3; K.group.add(base);
      for (const [w, d, x, z] of [[W + 0.3, 0.15, 0, D / 2], [W + 0.3, 0.15, 0, -D / 2], [0.15, D + 0.3, W / 2, 0], [0.15, D + 0.3, -W / 2, 0]]) {   // the rim round the top
        const rim = KIT.mesh(new T.BoxGeometry(w, 0.12, d), 0x1c1c22, { outline: false }); rim.position.set(x, H + 0.06, z); K.group.add(rim); }
      // glass: the far faces only (so it never hides what's inside), and its edges
      glass = new T.Mesh(new T.BoxGeometry(W, H, D), new T.MeshBasicMaterial({ color: L.glass, transparent: true, opacity: K.kind === 0 ? 0.08 : 0.05, side: T.BackSide, depthWrite: false }));
      glass.position.y = H / 2; glass.renderOrder = 5; K.group.add(glass);
      const edges = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(W, H, D)), new T.LineBasicMaterial({ color: L.glass, transparent: true, opacity: 0.35 }));
      edges.position.y = H / 2; K.group.add(edges);
      // aquarium: caustics on the floor (an added glow, moving) and bubbles from a stone at the back corner
      caustic = null; bubbles = null;
      if (K.kind === 0) {
        const cg = geo.clone(); cg.translate(0, 0.02, 0);
        const cm = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uT: { value: 0 }, uK: { value: 0.35 } },
          vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: `uniform float uT, uK; varying vec3 vP;
            float c(vec2 p){ float v = 0.0; for (int i = 0; i < 3; i++) { p = p * 1.6 + vec2(sin(p.y * 1.3 + uT * 0.7), cos(p.x * 1.1 - uT * 0.6)); v += abs(sin(p.x) * sin(p.y)); } return v / 3.0; }
            void main(){ float k = pow(1.0 - c(vP.xz * 0.9), 5.0); gl_FragColor = vec4(vec3(0.75, 0.95, 1.0) * k * uK, 1.0); }` });
        caustic = new T.Mesh(cg, cm); caustic.renderOrder = 2; K.group.add(caustic);
        const n = 70, bg = new T.BufferGeometry(), bp = new Float32Array(n * 3); K.bub = Array.from({ length: n }, (_, i) => ({ y: Math.random() * H, x: 0, z: 0, s: 0.6 + Math.random() * 0.8, ph: Math.random() * 6 }));
        bg.setAttribute('position', new T.BufferAttribute(bp, 3));
        bubbles = new T.Points(bg, new T.PointsMaterial({ color: 0xdff8ff, size: 0.09, transparent: true, opacity: 0.8, depthWrite: false })); K.group.add(bubbles);
      }
      sky();
      KIT.refreshHulls && KIT.refreshHulls();
    }
    function sky() {
      const L = LOOK[K.kind];
      scene.background = new T.Color(L.back);
      scene.fog = K.kind === 0 && v('tank.haze', 0.5) > 0 ? new T.Fog(L.fog, 6, 6 + 40 * (1 - v('tank.haze', 0.5))) : null;
    }
    K.setKind = (k) => { K.kind = k; build(); };
    K.update = (dt, camDist = 15) => {
      K.time += dt;
      if (scene.fog && scene.fog.isFog) { const k = camDist / 15, h = v('tank.haze', 0.5); scene.fog.near = camDist - 6 * k; scene.fog.far = camDist - 6 * k + (6 + 40 * (1 - h)) * k; }   // the haze scales with how far the camera is
      if (caustic) { caustic.material.uniforms.uT.value = K.time; caustic.material.uniforms.uK.value = v('tank.caustics', 0.35); }
      if (bubbles) {
        const p = bubbles.geometry.attributes.position, on = v('tank.bubbles', 1), bx = K.W / 2 - 0.8, bz = -K.D / 2 + 0.7;
        bubbles.visible = !!on;
        K.bub.forEach((b, i) => { b.y += dt * (0.8 + 0.6 * b.s); if (b.y > K.H - 0.1) { b.y = K.floor(bx, bz) + 0.1; b.ph = Math.random() * 6; }
          p.setXYZ(i, bx + Math.sin(b.y * 2.3 + b.ph) * 0.12 * b.s, b.y, bz + Math.cos(b.y * 1.9 + b.ph) * 0.12 * b.s); });
        p.needsUpdate = true;
      }
      if (K.hazeAt !== v('tank.haze', 0.5)) { K.hazeAt = v('tank.haze', 0.5); sky(); }
      if (!scene.background || !scene.background.isColor || scene.background.getHex() !== LOOK[K.kind].back) sky();   // a look's Stage sky doesn't paint over the water
    };
    // how the skeletons move here (world units: m/s^2, per second)
    K.env = () => K.kind === 0
      ? { gravity: -v('tank.sink', 1.2), drag: v('tank.drag', 3), current: v('tank.current', 0.8), stiff: v('tank.spring', 0.18) }
      : { gravity: -v('tank.fall', 6), drag: v('tank.drag', 3) * 0.3, current: 0, stiff: v('tank.spring', 0.18) * 1.5 };
    // keeps a point (world) inside the glass and above the floor
    K.inside = (p, r) => {
      const fx = K.W / 2 - r, fz = K.D / 2 - r;
      if (p.x < -fx) p.x = -fx; else if (p.x > fx) p.x = fx;
      if (p.z < -fz) p.z = -fz; else if (p.z > fz) p.z = fz;
      const f = K.floor(p.x, p.z) + r; if (p.y < f) p.y = f;
      if (p.y > K.H - r) p.y = K.H - r;
    };
    build();
    return K;
  };
  KIT.TANK = { KINDS };

  LAB.shelf('tank', 'Tank', () => [
    { id: 'detail', label: 'Detail', help: 'Times every creature\'s amount of parts here', min: 0.1, max: 2, step: 0.05, value: 0.5, fmt: (x) => '×' + x },
    { id: 'spring', label: 'Springiness', help: 'How hard arms pull back to their shape', min: 0.02, max: 0.6, step: 0.01, value: 0.18 },
    { id: 'drag', label: 'Drag', help: 'How thick the water or air is (per second)', min: 0, max: 10, step: 0.1, value: 3 },
    { id: 'sink', label: 'Sinking', help: 'Aquarium: how fast loose things sink (m/s²)', min: 0, max: 6, step: 0.1, value: 1.2 },
    { id: 'fall', label: 'Falling', help: 'Terrarium: how fast loose things fall (m/s²)', min: 0, max: 20, step: 0.5, value: 6 },
    { id: 'current', label: 'Current', help: 'Aquarium: water pushing arms one way (m/s²)', min: 0, max: 4, step: 0.05, value: 0.8 },
    { id: 'caustics', label: 'Caustics', help: 'Aquarium: light rippling on the floor', min: 0, max: 1, step: 0.05, value: 0.35 },
    { id: 'bubbles', label: 'Bubbles', help: 'Aquarium: a bubbler in the back corner', min: 0, max: 1, step: 1, value: 1, fmt: (x) => (x ? 'ON' : 'OFF') },
    { id: 'haze', label: 'Haze', help: 'Aquarium: blue water haze with distance', min: 0, max: 1, step: 0.05, value: 0.5 }
  ]);
})();
