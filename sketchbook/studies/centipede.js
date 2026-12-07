// Study: Centipede. The Walker (kit/walker.js) on a centipede (kit/centipede.js), after Karim Beyrouti's Wire
// Centipede: a wave of steps runs along 28 legs, each solved to reach its foot, the trunk riding on them, antennae
// feeling ahead. Left alone it wanders. Targets shows each foot's ideal spot and where a lifted foot will land; the
// stepping chart shows the wave as slanting stripes.
// Controller: stick walks, RT sprints, A wander on/off, B targets, X chart. Keys: WASD, G sprint, Space, K, X.
SKETCH.study({
  id: 'centipede',
  shelves: ['centipede', 'walk'],
  name: 'Centipede',
  actName: 'Wander',
  hopName: 'Targets',
  idea: 'One wave of steps along many legs. The walking engine every creature here can share.',
  hint: '<b>Move</b> stick / WASD · <b>Sprint</b> RT / G · <b>Wander</b> A / Space · <b>Targets</b> B / K · <b>Chart</b> X · <b>Camera</b> right stick · <b>Zoom</b> R3 / pinch · <b>Look</b> L1/R1 · <b>Panel</b> Start',
  looks: [
    { name: 'House centipede', how: '14 pairs of long legs, the wave running tail to head, left and right alternating. Antennae sweep and tap ahead; the snare legs are held up behind.',
      recipe: { 'stage.sky': 0, 'stage.outline': 0.01, 'centipede.skin': 0, 'view.dist': 4.5, 'view.pitch': 32, 'view.fov': 45 } },
    { name: 'Scolopendra', how: '21 pairs of short thick legs, the wave running head to tail, short antennae, no snare legs. Red trunk, yellow legs.',
      recipe: { 'stage.sky': 3, 'stage.outline': 0.015, 'centipede.skin': 1, 'centipede.pairs': 21, 'centipede.legLength': 0.55, 'centipede.legSpread': 0.6, 'centipede.fan': 0.5, 'centipede.antennae': 0.35,
        'centipede.snares': 0, 'walk.retro': 1, 'walk.legsPerWave': 7, 'walk.strideWalk': 0.3, 'walk.strideRun': 0.45, 'walk.stepHeight': 0.1, 'walk.speed': 1.5, 'view.dist': 4.5, 'view.pitch': 35, 'view.fov': 45 } },
    { name: 'Millipede', how: '34 pairs of tiny legs, each pair in step (Left to right 0), long slow waves, most feet down at once. Slow.',
      recipe: { 'stage.sky': 2, 'stage.outline': 0.01, 'centipede.skin': 2, 'centipede.pairs': 34, 'centipede.legLength': 0.32, 'centipede.legSpread': 0.5, 'centipede.fan': 0.15, 'centipede.antennae': 0.2,
        'centipede.snares': 0, 'centipede.taps': 1.5, 'walk.across': 0, 'walk.legsPerWave': 14, 'walk.dutyWalk': 0.8, 'walk.dutyRun': 0.65, 'walk.strideWalk': 0.16, 'walk.strideRun': 0.2,
        'walk.stepHeight': 0.05, 'walk.speed': 0.6, 'walk.sprint': 1.5, 'walk.ride': 0.1, 'view.dist': 5, 'view.pitch': 35, 'view.fov': 45 } },
    { name: 'Wire', how: 'The mechanics on show: flat colour, thick outlines, each foot\'s targets and the stepping chart.',
      recipe: { 'stage.sky': 1, 'stage.shade': 1, 'stage.outline': 0.025, 'centipede.skin': 3, 'walk.targets': 1, 'walk.chart': 1, 'view.dist': 4.5, 'view.pitch': 40, 'view.fov': 45 } }
  ],
  build(kit) {
    const T = kit.THREE, scene = kit.scene, M = KIT.mesh, R = 13, v = (id) => LAB.get(id);
    // the ground: flat, or rolling bumps with a few mounds
    const MOUNDS = [[5, -3, 0.9, 2.2], [-5, 3, 0.6, 1.8], [1, 6.5, 0.7, 1.5]];
    let bumps = v('centipede.ground');
    const ground = (x, z) => {
      if (!bumps) return 0;
      let h = 0.18 * Math.sin(x * 0.45 + 1) * Math.cos(z * 0.38) + 0.08 * Math.sin(x * 1.3 + z * 0.9);
      for (const [mx, mz, mh, mw] of MOUNDS) h += mh * Math.exp(-((x - mx) ** 2 + (z - mz) ** 2) / (mw * mw));
      return h;
    };
    let floor = null;
    function drawGround() {
      if (floor) { scene.remove(floor); floor.geometry.dispose(); }
      const geo = new T.PlaneGeometry(2 * R + 6, 2 * R + 6, 100, 100); geo.rotateX(-Math.PI / 2);
      const P = geo.attributes.position, cols = new Float32Array(P.count * 3), lo = new T.Color(0x6a6458), hi = new T.Color(0xb8ae98), c = new T.Color();
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i), z = P.getZ(i), h = ground(x, z), inside = Math.hypot(x, z) < R + 0.5, grid = (Math.abs(x % 1) < 0.03 || Math.abs(z % 1) < 0.03) ? 0.92 : 1;
        P.setY(i, inside ? h : h - 0.3); c.copy(lo).lerp(hi, Math.min(1, Math.max(0, 0.45 + h / 1.2))).multiplyScalar(grid * (inside ? 1 : 0.6)); cols.set([c.r, c.g, c.b], i * 3);
      }
      geo.setAttribute('color', new T.BufferAttribute(cols, 3)); geo.computeVertexNormals();
      floor = M(geo, 0xffffff, { vc: true, outline: false }); scene.add(floor);
    }
    drawGround();
    const C = KIT.centipede(scene, ground);
    kit.follow(C.target);

    // ---- targets: each foot's ideal (pale ring), the foot (green down, red in the air), where it'll land, a bar to its ideal
    const tg = new T.Group(); scene.add(tg);
    const ringGeo = new T.RingGeometry(0.035, 0.05, 20).rotateX(-Math.PI / 2), dotGeo = new T.SphereGeometry(0.03, 8, 6), landGeo = new T.OctahedronGeometry(0.035);
    const mat = (c) => new T.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, opacity: 0.9 });
    const mIdeal = mat(0xe9e4d8), mDown = mat(0x5fe08a), mAir = mat(0xff5a4f), mLand = mat(0xffd23f), mBar = mat(0xe9e4d8);
    let marks = [];
    function makeMarks() {
      for (const m of marks) for (const o of Object.values(m)) tg.remove(o);
      marks = C.W.legs.map(() => { const o = { ring: new T.Mesh(ringGeo, mIdeal), dot: new T.Mesh(dotGeo, mDown), land: new T.Mesh(landGeo, mLand), bar: new T.Mesh(KIT.blockGeo(1), mBar) };
        for (const x of Object.values(o)) { x.renderOrder = 20; tg.add(x); } return o; });
    }
    const up = new T.Vector3(0, 1, 0);
    function showMarks() {
      tg.visible = !!v('walk.targets'); if (!tg.visible) return;
      if (marks.length !== C.W.legs.length) makeMarks();
      C.W.legs.forEach((L, i) => { const m = marks[i];
        m.ring.position.copy(L.ideal); m.ring.position.y += 0.01;
        m.dot.position.copy(L.foot); m.dot.material = L.stepping ? mAir : mDown;
        m.land.visible = L.stepping; if (L.stepping) m.land.position.copy(L.target);
        m.bar.visible = !L.stepping && L.stretch > 0.02; if (m.bar.visible) KIT.placeBlock(m.bar, L.planted, L.ideal, up, 0.012, 0.012); });
    }

    // ---- the stepping chart: each leg a row (left front to back, then right), a bar while its foot is down
    const chart = document.createElement('canvas'); chart.className = 'walk-chart';
    Object.assign(chart.style, { position: 'fixed', left: '12px', bottom: '96px', width: 'min(46vw, 260px)', height: 'min(22vh, 150px)', background: 'rgba(10,10,14,0.72)', borderRadius: '8px', pointerEvents: 'none', zIndex: 5 });
    document.body.appendChild(chart);
    const FR = 240; let hist = null, at = 0, filled = 0, order = [];
    function record() {
      const legs = C.W.legs, n = legs.length;
      if (!hist || hist.length !== FR * n) { hist = new Uint8Array(FR * n); at = 0; filled = 0;
        order = [...legs.map((L, i) => [L, i]).filter(([L]) => L.c.side > 0), ...legs.map((L, i) => [L, i]).filter(([L]) => L.c.side < 0)].map(([, i]) => i); }
      for (let r = 0; r < n; r++) hist[at * n + r] = legs[order[r]].stepping ? 0 : 1;
      at = (at + 1) % FR; filled = Math.min(FR, filled + 1);
    }
    function drawChart() {
      chart.style.display = v('walk.chart') ? 'block' : 'none'; if (!v('walk.chart')) return;
      const dpr = Math.min(2, devicePixelRatio), W = Math.round(chart.clientWidth * dpr), H = Math.round(chart.clientHeight * dpr);
      if (chart.width !== W || chart.height !== H) { chart.width = W; chart.height = H; }
      const c = chart.getContext('2d'), n = order.length; c.clearRect(0, 0, W, H); if (!n) return;
      const half = n / 2, gap = Math.max(2, H * 0.04), rh = (H - gap - 8) / n, cw = W / FR;
      for (let r = 0; r < n; r++) {
        const y = 4 + r * rh + (r >= half ? gap : 0); c.fillStyle = r < half ? '#c9b48a' : '#9fb6c9'; let s0 = -1;
        for (let k = 0; k <= FR; k++) {   // oldest on the left, now on the right
          const idx = (at - FR + k + FR * 2) % FR, down = k < FR && k >= FR - filled && hist[idx * n + r];
          if (down && s0 < 0) s0 = k; else if (!down && s0 >= 0) { c.fillRect(s0 * cw, y + rh * 0.12, (k - s0) * cw, Math.max(1, rh * 0.76)); s0 = -1; }
        }
      }
    }

    // ---- steering: the stick (turned with the camera), or wandering when left alone
    const ctl = { forward: 0, strafe: 0, turn: 0 }, wander = KIT.wander(4, 7);
    let idle = 3, autopilot = true;
    const set = (id, val) => (SKETCH.tweak ? SKETCH.tweak(id, val) : LAB.tweak(id, val));
    return {
      frame(dt, input, camYaw) {
        if (v('centipede.ground') !== bumps) { bumps = v('centipede.ground'); drawGround(); C.W.reset(C.W.root.p, C.W.root.heading); }
        const c = Math.cos(camYaw), s = Math.sin(camYaw), ix = input.x * c + input.z * s, iz = -input.x * s + input.z * c, mag = Math.min(1, Math.hypot(ix, iz));
        C.W.sprint = kit.held('rt');
        if (mag > 0.08) {
          idle = 0; const off = Math.atan2(ix, iz) - C.W.root.heading, a = Math.atan2(Math.sin(off), Math.cos(off));
          ctl.turn = Math.max(-1, Math.min(1, a * 2.2)); ctl.forward = Math.max(0, Math.cos(a)) ** 2 * mag; ctl.strafe = 0;
        } else {
          idle += dt;
          if (autopilot && idle > 2.5) wander.next(dt, C.W, ctl); else { ctl.forward = ctl.turn = ctl.strafe = 0; }
        }
        // stay on the ground
        const p = C.W.root.p, d = Math.hypot(p.x, p.z); if (d > R - 1.5) { p.x *= (R - 1.5) / d; p.z *= (R - 1.5) / d; }
        if (kit.pressed('x')) set('walk.chart', v('walk.chart') ? 0 : 1);
        C.update(dt, ctl);
        showMarks(); record(); drawChart();
      },
      act() { autopilot = !autopilot; kit.say(autopilot ? 'Wander on' : 'Wander off'); },
      hop() { set('walk.targets', v('walk.targets') ? 0 : 1); }
    };
  }
});
