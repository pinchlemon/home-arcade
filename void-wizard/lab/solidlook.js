// Lab shelf: Solid look. How the Solid itself is drawn (its colours, overall size, fire aura and spiral are on other
// shelf files but shown with these on the Solid look shelf). Every solid is drawn the same way: a frame of bright
// edges, a small solid core in the middle (its size and brightness), a faint see-through shell, a glow on the ground under it, and a light it
// casts on the wizards.
//   Frame: Thickness swaps the hairline edges for real bars with a round joint on every corner (a merged mesh per
//   solid, turning with it); Frame glow lights the lines up in their own colour and adds to the light the Solid casts.
//   Orbiting sparks (they show with the Fire aura, on Ball play's code): how many a resonance level (1 = exactly the
//   resonance, evenly round one ring), size, speed and distance.
//   Spin: how fast it turns in your hands. Trail: a fading ribbon behind a thrown Solid. Each solid's own size.
// The game works out the shell, the light, the ground glow and the edge colour again every frame (they brighten with
// resonance), so these scale or follow what it worked out rather than replace it.
LAB.shelf('solidlook', 'Solid look', (game) => {
  const T = game.THREE, o = game.orb;
  const get = (k, d) => { const v = LAB.get('solid.' + k); return v == null ? d : v; };
  const S = game.SOLIDS, core = (s) => s.g.children[1], lines = (s) => s.g.children[0];
  const WHITE = new T.Color(0xffffff);

  // ---------------------------------------------------------------- the frame as bars, and its glow
  // one merged mesh of bars per solid (and a wider one for the glow), built when the thickness changes
  function barsFor(s, r) {
    // a bar along each edge, ending exactly at its corners, and the same round joint on every corner, so all corners
    // look alike (bars running past their ends used to pile up there)
    const eg = new T.EdgesGeometry(s.geo), p = eg.attributes.position, out = [], m = new T.Matrix4(), q = new T.Quaternion(), a = new T.Vector3(), b = new T.Vector3(), mid = new T.Vector3(), Z = new T.Vector3(0, 1, 0), one = new T.Vector3(1, 1, 1);
    for (let i = 0; i < p.count; i += 2) {
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1);
      const g = new T.CylinderGeometry(r, r, a.distanceTo(b), 8, 1, true);
      q.setFromUnitVectors(Z, mid.subVectors(b, a).normalize()); m.compose(mid.addVectors(a, b).multiplyScalar(0.5), q, one);
      g.applyMatrix4(m); out.push(g.toNonIndexed());
    }
    for (const v of s.verts) { const g = new T.SphereGeometry(r, 8, 6); g.translate(v.x, v.y, v.z); out.push(g.toNonIndexed()); }
    eg.dispose();
    const merged = new T.BufferGeometry(); let total = 0; for (const g of out) total += g.attributes.position.array.length;
    const buf = new Float32Array(total); let k = 0; for (const g of out) { buf.set(g.attributes.position.array, k); k += g.attributes.position.array.length; g.dispose(); }
    merged.setAttribute('position', new T.BufferAttribute(buf, 3));
    return merged;
  }
  let builtThick = -1;
  const lit = new T.Color(), HSL = {};
  // the frame's lines lit up: their own colour, lighter and brighter the more glow (still their colour, not a sleeve)
  function glowColour(src, glow) {
    if (!glow) return src;
    lit.copy(src); lit.getHSL(HSL); lit.setHSL(HSL.h, Math.min(1, HSL.s + glow * 0.15), Math.min(0.72, HSL.l + glow * 0.14));   // brighter, never paler
    return lit;
  }
  function frame() {
    const th = get('thick', 0), glow = get('frameGlow', 0);
    if (th !== builtThick) {
      builtThick = th;
      for (const s of S) {
        for (const k of ['labBars', 'labHalo']) if (s[k]) { s.g.remove(s[k]); s[k].geometry.dispose(); s[k].material.dispose(); s[k] = null; }
        if (th > 0) {
          s.labBars = new T.Mesh(barsFor(s, th), new T.MeshBasicMaterial({ color: s.col }));
          s.labBars.layers.mask = lines(s).layers.mask; s.g.add(s.labBars);
        }
      }
    }
    for (const s of S) {
      const e = get('edges', 1), bars = s.labBars;
      lines(s).visible = e > 0 && !bars;
      if (bars) {
        bars.visible = e > 0; bars.material.transparent = e < 1; bars.material.opacity = e;
        bars.material.color.copy(glowColour(s.lineMat.color, glow));
      } else if (glow > 0) s.lineMat.color.copy(glowColour(s.lineMat.color, glow));
    }
    // lit-up lines light up what's around them too
    if (glow > 0) game.orbLight.intensity *= 1 + glow;
  }
  // the core's brightness: below 100% it dims toward black, above it lights up in its own colour (the game sets the
  // shown solid's core colour again every frame, so this only touches the one on show and never builds up)
  function coreBright() {
    const b = get('coreBright', 1); if (b === 1) return;
    for (const s of S) if (s.g.visible) {
      const m = s.coreMat.color;
      if (b < 1) m.multiplyScalar(b);
      else { m.getHSL(HSL); m.setHSL(HSL.h, Math.min(1, HSL.s + (b - 1) * 0.1), Math.min(0.9, HSL.l + (b - 1) * 0.2)); }
    }
  }
  function shape() {
    const c = get('core', 0.42), e = get('edges', 1);
    for (const s of S) {
      core(s).scale.setScalar(Math.max(0.001, c)); core(s).visible = c > 0;
      s.lineMat.transparent = e < 1; s.lineMat.opacity = e; s.lineMat.needsUpdate = true;
    }
  }
  const sizeEach = () => S.forEach((s, i) => s.g.scale.setScalar(get('size' + i, 1)));

  // ---------------------------------------------------------------- the trail: a ribbon behind a thrown Solid
  const N = 40, pts = [], trailPos = new Float32Array(N * 2 * 3), trailCol = new Float32Array(N * 2 * 3);
  const tg = new T.BufferGeometry(); tg.setAttribute('position', new T.BufferAttribute(trailPos, 3)); tg.setAttribute('color', new T.BufferAttribute(trailCol, 3));
  { const idx = []; for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } tg.setIndex(idx); }
  const trail = new T.Mesh(tg, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
  trail.frustumCulled = false; trail.visible = false; trail.layers.set(2); game.scene.add(trail);
  const side = new T.Vector3(), dir = new T.Vector3(), toCam = new T.Vector3(), c = new T.Color();
  let trailT = 0;
  function tickTrail(dt) {
    const on = get('trail', 0) > 0;
    if (!on) { trail.visible = false; pts.length = 0; return; }
    const flying = o.state === 'air';
    trailT += dt;
    if (flying && trailT > 0.016) { trailT = 0; pts.unshift(o.p.clone()); }
    else if (!flying && pts.length) { pts.pop(); if (pts.length) pts.pop(); }   // it shrinks away after a catch or a landing
    const len = Math.max(4, Math.round(N * get('trailLen', 0.6)));
    while (pts.length > len) pts.pop();
    if (pts.length < 2) { trail.visible = false; return; }
    trail.visible = true; c.set(game.solid.col);
    const w0 = 0.22 * get('trail', 1) * (game.orbMesh.scale.x || 1);
    for (let i = 0; i < N; i++) {
      const j = Math.min(i, pts.length - 1), p = pts[j], q = pts[Math.min(j + 1, pts.length - 1)], u = j / (pts.length - 1);
      dir.subVectors(p, q); if (dir.lengthSq() < 1e-6) dir.set(1, 0, 0); toCam.subVectors(game.camera.position, p);
      side.crossVectors(dir, toCam).normalize().multiplyScalar(w0 * (1 - u));
      trailPos.set([p.x + side.x, p.y + side.y, p.z + side.z, p.x - side.x, p.y - side.y, p.z - side.z], i * 6);
      const f = i < pts.length ? (1 - u) * (1 - u) : 0;   // additive: darker is more see-through
      trailCol.set([c.r * f, c.g * f, c.b * f, c.r * f, c.g * f, c.b * f], i * 6);
    }
    tg.attributes.position.needsUpdate = true; tg.attributes.color.needsUpdate = true;
  }

  // ---------------------------------------------------------------- every frame, after the game's own update
  let last = 0;
  window.FEATURES.on('frame', (dtGame) => {
    const now = performance.now() / 1000, dt = last ? Math.min(0.1, now - last) : 0; last = now;
    const sh = get('shell', 1), li = get('light', 1), spin = get('spin', 1);
    if (sh !== 1) for (const s of S) s.fillMat.opacity = Math.min(1, s.fillMat.opacity * sh);
    if (li !== 1) game.orbLight.intensity *= li;
    if (spin !== 1 && o.state === 'held') game.orbSpin.rotation.y += dtGame * 1.4 * (spin - 1);   // the game turns it at 1.4 a second in your hands
    coreBright(); frame(); tickTrail(dt);
  }, 'lab');
  // the ground glow is set after the frame event, so it's scaled when the camera moves (later in the same frame)
  window.FEATURES.on('camera', () => { const g = get('glow', 1); if (g !== 1) game.orbMark.material.opacity = Math.min(1, game.orbMark.material.opacity * g); }, 'lab');
  const pct = (x) => (x ? Math.round(x * 100) + '%' : 'OFF');
  const NAMES = ['Tetrahedron', 'Cube', 'Octahedron', 'Dodecahedron', 'Icosahedron'];
  // ---------------------------------------------------------------- Shape change: an animation when the Solid becomes another
  // FORGE: the old shape bursts into its edges, which fly off spinning and fade, while the new shape's edges fly in from
  // all round and lock together (the real Solid shows once they're home, with a flash in its colour). SHATTER: only the
  // bursting; the new shape is there at once (with the game's own pop). GAME: just the game's own pop.
  let lastSolid = game.solid, anim = null;
  const qa = new T.Quaternion(), va = new T.Vector3(), vb = new T.Vector3(), vm = new T.Vector3(), wp = new T.Vector3();
  function edgesOf(s, out, spread) {   // each edge: its two ends (in the solid's own space) and how it flies
    const eg = new T.EdgesGeometry(s.geo), p = eg.attributes.position, list = [];
    for (let i = 0; i < p.count; i += 2) {
      const a = new T.Vector3().fromBufferAttribute(p, i), b = new T.Vector3().fromBufferAttribute(p, i + 1), m = a.clone().add(b).multiplyScalar(0.5);
      const dir = m.clone().normalize().add(new T.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.8)).normalize();
      list.push({ a: a.sub(m), b: b.sub(m), m, dir, axis: new T.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), spin: (Math.random() < 0.5 ? -1 : 1) * (4 + Math.random() * 6), far: spread * (0.8 + Math.random() * 0.6) });
    }
    eg.dispose();
    const geo = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(new Float32Array(list.length * 6), 3));
    const line = new T.LineSegments(geo, new T.LineBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }));
    line.frustumCulled = false; out.add(line);
    return { list, line };
  }
  function place(E, k, out) {   // k: 0 in place, 1 flown off (out: away and spinning; in reverse for coming in)
    const pa = E.line.geometry.attributes.position;
    E.list.forEach((e, i) => {
      qa.setFromAxisAngle(e.axis, e.spin * k);
      const sc = 1 - 0.5 * k;
      va.copy(e.a).multiplyScalar(sc).applyQuaternion(qa); vb.copy(e.b).multiplyScalar(sc).applyQuaternion(qa);
      vm.copy(e.m).addScaledVector(e.dir, e.far * k);
      pa.setXYZ(i * 2, vm.x + va.x, vm.y + va.y, vm.z + va.z); pa.setXYZ(i * 2 + 1, vm.x + vb.x, vm.y + vb.y, vm.z + vb.z);
    });
    pa.needsUpdate = true;
  }
  function endAnim() {
    if (!anim) return;
    game.scene.remove(anim.g); for (const E of [anim.old, anim.nu]) if (E) { E.line.geometry.dispose(); E.line.material.dispose(); }
    if (anim.hid && game.solid === anim.to) anim.to.g.visible = true;
    anim = null;
  }
  function startAnim(from, to) {
    endAnim();
    const mode = get('change', 1); if (!mode) return;
    const g = new T.Group(); g.matrixAutoUpdate = false; game.scene.add(g);
    anim = { g, from, to, t: 0, len: get('changeTime', 0.6), mode, old: edgesOf(from, g, 2.2), nu: mode === 1 ? edgesOf(to, g, 3) : null, hid: mode === 1, done: false };
    anim.old.line.material.color.copy(from.color).lerp(WHITE, 0.3);
    if (anim.nu) { anim.nu.line.material.color.copy(to.color).lerp(WHITE, 0.5); to.g.visible = false; }
    game.orbMesh.getWorldPosition(wp); game.fxSphere(wp.clone(), from.color.getHex(), 1.2, 0.2);
    game.sparkBurst(wp.clone(), 14, 3.5, 0.5, 2.5, from.color.getHex());
  }
  function animFrame(dt) {
    if (game.solid !== lastSolid) { const was = lastSolid; lastSolid = game.solid; startAnim(was, game.solid); }
    if (!anim) return;
    if (game.solid !== anim.to) { endAnim(); return; }
    anim.t += dt; const u = Math.min(1, anim.t / anim.len);
    anim.to.g.updateWorldMatrix(true, false); anim.g.matrix.copy(anim.to.g.matrixWorld); anim.g.matrixWorldNeedsUpdate = true;
    // the old edges: off in the first half, fading
    const uo = Math.min(1, u / 0.6), eo = 1 - Math.pow(1 - uo, 3);
    place(anim.old, eo); anim.old.line.material.opacity = 1 - uo; anim.old.line.visible = uo < 1;
    if (anim.nu) {   // the new edges: flying in, slowing as they lock together
      const ui = Math.max(0, (u - 0.15) / 0.85), ei = Math.pow(1 - ui, 3);
      place(anim.nu, ei); anim.nu.line.material.opacity = Math.min(1, ui * 3);
      if (u >= 1 && !anim.done) {
        anim.done = true; anim.to.g.visible = true; anim.hid = false;
        game.orbMesh.getWorldPosition(wp); const c = anim.to.color.getHex();
        game.fxSphere(wp.clone(), c, 1.8, 0.3); game.sparkBurst(wp.clone(), 26, 4.5, 0.6, 3, c); game.fxRing(wp.x, wp.z, c, 2.4, 0.4, 0, Math.max(0.05, wp.y - 0.5));
        game.orb.flash = Math.max(game.orb.flash || 0, 3);
      }
    }
    if (u >= 1) endAnim();
  }
  // held while it changes: out in front of whoever caught it, until the new shape is whole; then the game takes it to the shoulder
  let front = null;   // { W, t: time left out front after the change, l: where it is, in the holder's space }
  const fs = new T.Vector3();
  function frontFrame(dt) {
    const o = game.orb, far = get('changeOut', 1.1);
    if (anim && o.state === 'held' && far > 0) { if (!front || front.W !== o.holder) front = { W: o.holder, t: 0.15, l: o.p.clone().sub(o.holder.root.position).applyAxisAngle(UPV, -o.holder.yaw) }; }
    else if (front && !anim) { front.t -= dt; if (front.t <= 0) front = null; }
    if (!front) return;
    const W = front.W;
    if (!(o.state === 'held' && o.holder === W) || W.charging || far <= 0) { front = null; return; }
    front.l.lerp(fs.set(0, 1.05, far), 1 - Math.exp(-14 * dt));   // in the holder's own space, so it keeps up when they run
    o.p.copy(front.l).applyAxisAngle(UPV, W.yaw).add(W.root.position);   // its own spot, so the game's pull to the shoulder waits
    game.orbMesh.position.copy(o.p); game.orbLight.position.copy(o.p);
  }
  const UPV = new T.Vector3(0, 1, 0);
  // ---------------------------------------------------------------- Ground ring: a ring on the ground under the Solid, the same
  // strength however high it is, so you can always find it; and a drop line from the Solid down to it while it's up high
  let gRing = null, gLine = null;
  function groundFrame() {
    const k = get('ring', 1), held = o.state === 'held', show = k > 0 && (!held || get('ringHeld', 0));
    if (!show) { if (gRing) gRing.visible = gLine.visible = false; return; }
    if (!gRing) {
      gRing = new T.Mesh(new T.RingGeometry(0.74, 1, 48), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide }));
      gRing.rotation.x = -Math.PI / 2; gRing.renderOrder = 3; game.scene.add(gRing);
      const back = new T.Mesh(new T.RingGeometry(0.66, 1.08, 48), new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false, side: T.DoubleSide }));   // a dark edge, so it reads on a bright floor
      back.position.z = -0.005; back.renderOrder = 2; gRing.add(back); gRing.userData.back = back;
      gLine = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, 1, 6, 1, true), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      game.scene.add(gLine);
    }
    const col = game.solid.color, t = game.time || 0, sz = get('ringSize', 1) * (1 + Math.sin(t * 4) * 0.05);
    gRing.visible = true; gRing.position.set(o.p.x, 0.03, o.p.z); gRing.scale.setScalar(sz);
    gRing.material.color.copy(col).lerp(WHITE, 0.4); gRing.material.opacity = Math.min(1, 0.9 * k); gRing.userData.back.material.opacity = Math.min(0.7, 0.5 * k);
    const h = o.p.y - 0.3, line = get('ringLine', 1);
    gLine.visible = line > 0 && h > 1.2;
    if (gLine.visible) { gLine.position.set(o.p.x, 0.03 + h / 2, o.p.z); gLine.scale.set(1, h, 1); gLine.material.color.copy(col); gLine.material.opacity = 0.35 * line * Math.min(1, (h - 1.2) / 1.5); }
  }
  window.FEATURES.on('frame', () => groundFrame(), 'lab');
  const CHANGE = ['GAME', 'FORGE', 'SHATTER'];
  window.FEATURES.on('frame', (dt) => { frontFrame(dt); animFrame(dt); }, 'lab');   // (always: the default, FORGE, is on)

  return [
    { id: 'solid.change', label: 'Shape change', help: 'When the Solid becomes another shape. FORGE: the old one bursts into its edges and the new one\'s edges fly in and lock together. SHATTER: only the burst. GAME: the game\'s own pop', min: 0, max: 2, step: 1, value: 1, fmt: (x) => CHANGE[x], apply: (v) => { if (!v) endAnim(); } },
    { id: 'solid.changeOut', label: 'Change spot', help: 'How far in front of the catcher the Solid changes shape, before it goes to the shoulder (0: at the shoulder)', min: 0, max: 2.5, step: 0.1, value: 1.1, fmt: (x) => (x ? x.toFixed(1) : 'SHOULDER') },
    { id: 'solid.changeTime', label: 'Change time', help: 'How long the shape change takes', min: 0.2, max: 1.5, step: 0.05, value: 0.6, fmt: (x) => x.toFixed(2) + ' S' },
    { id: 'solid.core', label: 'Core size', help: 'The small solid shape in the middle (0 is none: just the frame and shell)', min: 0, max: 1, step: 0.02, value: 0.42, dice: true, fmt: pct, apply: shape },
    { id: 'solid.coreBright', label: 'Core brightness', help: 'How bright the small shape in the middle is: below 100% it dims, above it lights up in its own colour', min: 0, max: 3, step: 0.1, value: 1, dice: true, fmt: pct },
    { id: 'solid.shell', label: 'Shell', help: 'The faint see-through skin; it brightens as resonance builds', min: 0, max: 4, step: 0.25, value: 1, dice: true, fmt: pct },
    { id: 'solid.edges', label: 'Frame', help: 'How strong the frame of edges is (0 hides it)', min: 0, max: 1, step: 0.1, value: 1, dice: true, fmt: pct, apply: shape },
    { id: 'solid.thick', label: 'Frame thickness', help: 'HAIRLINE is the thin line; anything more draws the frame as solid bars this thick', min: 0, max: 0.08, step: 0.005, value: 0, dice: true, fmt: (x) => (x ? (x * 100).toFixed(1) : 'HAIRLINE') },
    { id: 'solid.frameGlow', label: 'Frame glow', help: 'How much light the frame\'s lines give off: they light up in their own colour and light up what\'s around them (with Bloom on, they glow)', min: 0, max: 3, step: 0.1, value: 0, dice: true, fmt: pct },
    { id: 'solid.ring', label: 'Ground ring', help: 'A ring on the ground under the Solid, as clear high up as low down', min: 0, max: 2, step: 0.1, value: 1, fmt: pct },
    { id: 'solid.ringSize', label: 'Ring size', help: 'How wide the ring is', min: 0.4, max: 2.5, step: 0.1, value: 1, fmt: pct },
    { id: 'solid.ringHeld', label: 'Ring when held', help: 'Whether the ring shows while someone holds the Solid', min: 0, max: 1, step: 1, value: 0, fmt: (x) => (x ? 'ON' : 'OFF') },
    { id: 'solid.ringLine', label: 'Drop line', help: 'A faint line from the Solid down to its ring while it\'s up high', min: 0, max: 2, step: 0.1, value: 1, fmt: pct },
    { id: 'solid.glow', label: 'Ground glow', help: 'The glow on the ground under it, which also shows where a throw will land', min: 0, max: 3, step: 0.25, value: 1, dice: true, fmt: pct },
    { id: 'solid.light', label: 'Light', help: 'The coloured light it casts on the wizards and the demon close by', min: 0, max: 3, step: 0.25, value: 1, dice: true, fmt: pct },
    { id: 'solid.sparks', label: 'Orbiting sparks', help: 'Sparks circling it as resonance builds (with Fire aura on): how many for each level of resonance. 1 shows your resonance exactly, one spark a level', min: 0, max: 3, step: 1, value: 2, dice: true, fmt: (x) => (x ? x + ' A LEVEL' : 'OFF') },
    { id: 'solid.sparkSize', label: 'Spark size', help: 'How big the orbiting sparks are', min: 0.3, max: 3, step: 0.1, value: 1, dice: true, fmt: pct },
    { id: 'solid.sparkSpeed', label: 'Spark speed', help: 'How fast they circle', min: 0, max: 3, step: 0.1, value: 1, dice: true, fmt: pct },
    { id: 'solid.sparkDist', label: 'Spark distance', help: 'How far out they circle', min: 0.5, max: 3, step: 0.1, value: 1, dice: true, fmt: pct },
    { id: 'solid.spin', label: 'Spin', help: 'How fast it turns in your hands (0 holds it still)', min: 0, max: 4, step: 0.25, value: 1, dice: true, fmt: pct },
    { id: 'solid.trail', label: 'Trail', help: 'A fading ribbon in its colour behind a thrown Solid: how wide', min: 0, max: 3, step: 0.1, value: 0, dice: true, fmt: pct },
    { id: 'solid.trailLen', label: 'Trail length', help: 'How long the ribbon is', min: 0.1, max: 1, step: 0.05, value: 0.6, dice: false, fmt: pct },
    ...NAMES.map((n, i) => ({ id: 'solid.size' + i, label: n + ' size', help: 'This solid only, on top of Solid size (looks only: it bounces the same)', min: 0.4, max: 2.5, step: 0.05, value: 1, dice: true, fmt: pct, apply: sizeEach }))
  ];
});
