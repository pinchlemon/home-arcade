// Lab shelf: Floor. Two things for the Archon, in the spirit of a big MMO boss trial:
//   Floor warnings: a third kind of Archon attack. The floor lights up where light will strike: pink tiles with gold
//   edges that fill from their edges in while it charges, then burst into columns of light. Anyone standing on a lit
//   piece when it bursts goes down (a Ward protects; teammates who see it coming walk out). Patterns:
//     CHECKER: half the floor's tiles, then the other half (step onto a tile that just burst);
//     LANES: three or four long strips across the arena;
//     CIRCLES: a circle under every wizard where they stood when it began (move!).
//   With Floor warnings on MIX the Archon sometimes does this instead of its orbs or beam; ONLY makes it every attack.
//   Light bursts: big overexposed flashes of light, white-gold, for the big moments: a column, a sphere, sparks and a
//   flash over the whole screen (a page overlay, so it's bright whatever the screen effects do). They come when the
//   floor bursts, when a throw hits the Archon hard, when a defender breaks, and (biggest) when the Archon dies.
//   Light burst sets how big (0 for none).
// The Archon shelf calls LAB.archonFloor (start, windup, strike, clear) for its 'floor' attack; LAB.lightBurst(at, power)
// is there for any shelf.
LAB.shelf('floor', 'Floor', (game) => {
  const T = game.THREE, D = game.demon, o = game.orb;
  const get = (k, d) => { const v = LAB.get('floor.' + k); return v == null ? d : v; };
  const V3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

  // ---------------------------------------------------------------- the warning shapes: one mesh per phase
  const FILL = new T.Color(0xff4f9a), EDGE = new T.Color(0xffd98a);
  function warnMaterial() {
    return new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
      uniforms: { uProg: { value: 0 }, uFlash: { value: 0 }, uAlpha: { value: 1 }, uTime: { value: 0 }, uFill: { value: FILL }, uEdge: { value: EDGE } },
      vertexShader: `attribute vec3 aShape; varying vec2 vUv; varying vec3 vShape;
        void main(){ vUv = uv; vShape = aShape; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      // aShape: (kind: 0 rect, 1 circle; width; height) in metres
      fragmentShader: `uniform float uProg, uFlash, uAlpha, uTime; uniform vec3 uFill, uEdge; varying vec2 vUv; varying vec3 vShape;
        void main(){
          float e, hs;
          if (vShape.x < .5) { e = min(min(vUv.x, 1. - vUv.x) * vShape.y, min(vUv.y, 1. - vUv.y) * vShape.z); hs = .5 * min(vShape.y, vShape.z); }
          else { e = (.5 - length(vUv - .5)) * vShape.y; hs = .5 * vShape.y; if (e < 0.) discard; }
          float edge = smoothstep(.35, 0., e) + smoothstep(.9, .0, abs(e - .55)) * .25;
          float filled = step(e, uProg * hs + .02);                       // fills from the edges in as it charges
          float pulse = .75 + .25 * sin(uTime * (8. + 14. * uProg));
          vec3 c = uFill * (.16 + .34 * filled * pulse) + uEdge * edge * (.7 + .5 * uProg);
          c = mix(c, vec3(1., .95, .8) * 1.6, uFlash);
          gl_FragColor = vec4(c * uAlpha, 1.);
        }`
    });
  }
  // shapes: { kind: 'rect', x, z, w, h, a } (a: turn, radians) or { kind: 'circle', x, z, r }
  function shapeMesh(shapes) {
    const pos = [], uv = [], sh = [], idx = [];
    for (const s of shapes) {
      const base = pos.length / 3;
      if (s.kind === 'rect') {
        const c = Math.cos(s.a || 0), n = Math.sin(s.a || 0);
        for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const lx = (u - 0.5) * s.w, lz = (v - 0.5) * s.h; pos.push(s.x + lx * c - lz * n, 0, s.z + lx * n + lz * c); uv.push(u, v); sh.push(0, s.w, s.h); }
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      } else {
        const N = 40; pos.push(s.x, 0, s.z); uv.push(0.5, 0.5); sh.push(1, s.r * 2, s.r * 2);
        for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2; pos.push(s.x + Math.cos(a) * s.r, 0, s.z + Math.sin(a) * s.r); uv.push(0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5); sh.push(1, s.r * 2, s.r * 2); if (i) idx.push(base, base + i, base + i + 1); }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('aShape', new T.Float32BufferAttribute(sh, 3)); g.setIndex(idx);
    const m = new T.Mesh(g, warnMaterial()); m.position.y = 0.07; m.frustumCulled = false; m.renderOrder = 2;
    return m;
  }
  const inside = (s, x, z, pad) => {
    if (s.kind === 'circle') return Math.hypot(x - s.x, z - s.z) < s.r + pad;
    const c = Math.cos(-(s.a || 0)), n = Math.sin(-(s.a || 0)), dx = x - s.x, dz = z - s.z, lx = dx * c - dz * n, lz = dx * n + dz * c;
    return Math.abs(lx) < s.w / 2 + pad && Math.abs(lz) < s.h / 2 + pad;
  };

  // ---------------------------------------------------------------- the attack
  const PATTERNS = ['checker', 'lanes', 'circles'];
  let F = null;   // { phases: [{ shapes, mesh, t, len, done }], at }
  function area() { return get('area', 26); }
  function makeShapes(kind, step) {
    const ext = area(), out = [];
    if (kind === 'checker') {
      const t = get('tile', 7), n = Math.ceil(ext / t) + 1;
      for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
        const x = (i + 0.5) * t, z = (j + 0.5) * t;
        if (Math.hypot(x, z) > ext) continue;
        if (((i + j) & 1) === step) out.push({ kind: 'rect', x, z, w: t - 0.25, h: t - 0.25, a: 0 });
      }
    } else if (kind === 'lanes') {
      const k = 3 + Math.floor(Math.random() * 2), w = get('lane', 4.5), a0 = Math.random() * Math.PI;
      for (let i = 0; i < k; i++) {
        const a = a0 + i * Math.PI / k + (Math.random() - 0.5) * 0.3, off = (Math.random() - 0.5) * ext * 0.6;
        out.push({ kind: 'rect', x: Math.cos(a + Math.PI / 2) * off, z: Math.sin(a + Math.PI / 2) * off, w: ext * 2, h: w, a });
      }
    } else {
      const r = get('circle', 3.6);
      for (const W of game.ALL) if (W.root.visible) out.push({ kind: 'circle', x: W.pos.x, z: W.pos.z, r: o.state === 'held' && o.holder === W ? r * 1.35 : r });
    }
    return out;
  }
  function phase(kind, step, len, delay) {
    const shapes = makeShapes(kind, step), mesh = shapeMesh(shapes); mesh.visible = false; game.scene.add(mesh);
    const dodge = new Set(); for (const W of game.ALL) if (Math.random() < (LAB.get('archon.dodge') ?? 0.75)) dodge.add(W);
    return { shapes, mesh, len, t: -delay, done: false, burstT: -1, dodge };
  }
  // the Archon shelf: start (returns the warning time), windup(k), strike(dt) (true when it's over), clear()
  function start() {
    clear();
    const pk = get('pattern', 0), kind = pk ? PATTERNS[pk - 1] : PATTERNS[Math.floor(Math.random() * 3)], len = get('time', 2.2);
    const s0 = Math.random() < 0.5 ? 0 : 1;
    F = { kind, phases: [phase(kind, s0, len, 0)] };
    if (kind === 'checker') F.phases.push(phase(kind, 1 - s0, len * 0.6, len + 0.05));   // then the other half
    return len;
  }
  function wardSafe(W) { const S = LAB.spells && LAB.spells.st; if (!S || !S.wards) return false; for (const w of S.wards) if (Math.hypot(W.pos.x - w.x, W.pos.z - w.z) < w.r) return true; return false; }
  function run(dt) {   // both while it charges (windup) and after: every phase on its own clock
    let left = false;
    for (const P of F.phases) {
      P.t += dt;
      if (P.t < 0) { left = true; continue; }
      P.mesh.visible = true;
      const U = P.mesh.material.uniforms; U.uTime.value = game.time;
      if (!P.done) {
        left = true;
        const k = Math.min(1, P.t / P.len); U.uProg.value = k; U.uAlpha.value = Math.min(1, P.t * 4);
        // teammates who see it coming walk out of it
        for (const W of game.ALL) {
          if (W.human || !P.dodge.has(W) || W.downT > 0) continue;
          for (const s of P.shapes) if (inside(s, W.pos.x, W.pos.z, 0.8)) {
            let dx, dz;
            if (s.kind === 'circle') { dx = W.pos.x - s.x; dz = W.pos.z - s.z; }
            else { const c = Math.cos(s.a || 0), n = Math.sin(s.a || 0), lx = (W.pos.x - s.x) * c + (W.pos.z - s.z) * n, lz = -(W.pos.x - s.x) * n + (W.pos.z - s.z) * c;
              if (s.w / 2 - Math.abs(lx) < s.h / 2 - Math.abs(lz)) { dx = Math.sign(lx) * c; dz = Math.sign(lx) * n; } else { dx = -Math.sign(lz) * n; dz = Math.sign(lz) * c; } }
            const d = Math.hypot(dx, dz) || 1; W.pos.x += dx / d * dt * 7; W.pos.z += dz / d * dt * 7; break;
          }
        }
        if (P.t >= P.len) { P.done = true; P.burstT = 0; burstPhase(P); }
      } else if (P.burstT >= 0) {
        P.burstT += dt; U.uFlash.value = Math.max(0, 1 - P.burstT * 3); U.uAlpha.value = Math.max(0, 1 - P.burstT * 2.2);
        if (P.burstT > 0.5) { P.mesh.visible = false; P.burstT = -1; } else left = true;
      }
    }
    return !left;
  }
  function burstPhase(P) {
    let n = 0, cx = 0, cz = 0;
    for (const s of P.shapes) {
      const big = s.kind === 'rect' ? Math.min(s.w, s.h) : s.r * 2;
      if (s.kind === 'rect' && s.w > s.h * 3) {   // a lane: a row of columns along it
        const c = Math.cos(s.a || 0), sn = Math.sin(s.a || 0), m = Math.max(3, Math.round(s.w / 6));
        for (let i = 0; i < m; i++) { const u = (i + 0.5) / m - 0.5; column(s.x + c * u * s.w, s.z + sn * u * s.w, s.h * 0.55, i * 0.025); }
      } else column(s.x, s.z, big * 0.5, n * 0.012);
      cx += s.x; cz += s.z; n++;
    }
    for (const W of game.ALL) {
      if (W.downT > 0 || !W.root.visible || W.y > 1.2 || wardSafe(W)) continue;
      for (const s of P.shapes) if (inside(s, W.pos.x, W.pos.z, 0)) {
        const dx = W.pos.x - s.x, dz = W.pos.z - s.z, d = Math.hypot(dx, dz) || 1;
        (LAB.archonFly || game.knockDown)(W, dx / d, dz / d, 9); if (LAB.archonStats) LAB.archonStats.floorHits = (LAB.archonStats.floorHits || 0) + 1; break;
      }
    }
    // the Solid, caught in it (in a hand inside it, or low over it) and not under a Ward, takes damage (with Solid life)
    const o = game.orb, sd = get('solidDmg', 2);
    if (sd > 0 && LAB.archonHurtSolid && (o.state === 'held' || o.p.y < 2.2)) {
      const at = o.state === 'held' && o.holder ? o.holder.pos : o.p;
      if (!(o.state === 'held' && o.holder && wardSafe(o.holder)) && P.shapes.some(s => inside(s, at.x, at.z, 0))) LAB.archonHurtSolid(sd, at);
    }
    if (n) lightBurst(V3(cx / n, 1, cz / n), 0.8 * get('burst', 1), true);
    game.shake(0.3);
  }
  function column(x, z, r, delay) {
    const b = get('burst', 1); if (b <= 0) { game.fxPillar(x, z, 0xffe2a0, 10, r, 0.5, delay); return; }
    game.fxPillar(x, z, 0xfff2d0, 18 * Math.min(1.5, b), r * 0.9, 0.55, delay);
    game.fxPillar(x, z, 0xff8ac0, 12, r * 1.25, 0.4, delay);
    game.fxRing(x, z, 0xffd98a, r * 1.6, 0.45, delay);
  }
  function clear() {
    if (!F) return;
    for (const P of F.phases) { game.scene.remove(P.mesh); P.mesh.geometry.dispose(); P.mesh.material.dispose(); }
    F = null;
  }
  LAB.archonFloor = {
    want: () => { const m = get('mode', 0); return m === 2 || (m === 1 && Math.random() < get('share', 0.4)); },
    start, windup: (dt) => { if (F) run(dt); }, strike: (dt) => !F || run(dt), clear
  };

  // ---------------------------------------------------------------- light bursts
  const flashEl = document.createElement('div');
  flashEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:4;mix-blend-mode:screen;opacity:0;display:none;background:radial-gradient(circle at 50% 45%, #fffaf0 0%, #ffe6b0 35%, #ff9a5a 75%, #803020 100%)';
  document.body.appendChild(flashEl);
  let flash = 0;
  function lightBurst(at, power, quiet) {
    const b = power == null ? get('burst', 1) : power; if (b <= 0) return;
    game.fxSphere(at, 0xfffaf0, 3.5 * b, 0.35);
    game.fxSphere(at, 0xffc070, 6 * b, 0.6);
    if (!quiet) { game.fxPillar(at.x, at.z, 0xfff2d0, 26 * b, 1.6 * b, 0.7); game.fxRing(at.x, at.z, 0xffffff, 9 * b, 0.6); game.fxRing(at.x, at.z, 0xffb060, 14 * b, 0.9, 0.08); }
    game.sparkBurst(at, Math.round(40 * Math.min(2, b)), 9 * b, 0.9, 2, 0xffe0a0);
    flash = Math.max(flash, Math.min(1, 0.55 * b)); game.shake(Math.min(0.5, 0.2 * b));
  }
  LAB.lightBurst = lightBurst;
  // the big moments
  let lastHp = null, wasDying = false, upWas = new Map();
  const tv = V3();
  function tick(dt) {
    if (flash > 0) { flash = Math.max(0, flash - dt * 2.6); flashEl.style.display = flash > 0.005 ? '' : 'none'; flashEl.style.opacity = flash; }
    const b = get('burst', 1); if (b <= 0 || !LAB.get('archon.on')) { lastHp = null; return; }
    if (D.alive && !D.dying && lastHp != null && D.hp < lastHp - get('hard', 12)) {   // a hard hit on the Archon
      const A = LAB.archonLook && LAB.archonLook(); if (A && A.core) A.core.getWorldPosition(tv); else tv.set(D.pos.x, 3, D.pos.z);
      lightBurst(tv, b * Math.min(1.6, 0.6 + (lastHp - D.hp) / 40));
    }
    lastHp = D.alive ? D.hp : null;
    if (D.dying && !wasDying) { tv.set(D.pos.x, 3, D.pos.z); lightBurst(tv, b * 2.2); }
    wasDying = !!D.dying;
    for (const Gd of (LAB.archonGuards ? LAB.archonGuards() : [])) { if (upWas.get(Gd) && !Gd.up) lightBurst(tv.set(Gd.pos.x, Gd.y || 1, Gd.pos.z), b * 0.7); upWas.set(Gd, Gd.up); }
  }

  const MODES = ['OFF', 'MIX', 'ONLY'], PATS = ['RANDOM', 'CHECKER', 'LANES', 'CIRCLES'];
  return [
    { id: 'mode', label: 'Floor warnings', help: 'A third Archon attack: the floor lights up pink where light will strike, then bursts into columns. MIX: some of its attacks, ONLY: all of them', min: 0, max: 2, step: 1, value: 0, dice: false, fmt: (x) => MODES[x], apply: (v) => { if (!v) clear(); } },
    { id: 'pattern', label: 'Floor pattern', help: 'CHECKER: half the tiles, then the other half. LANES: long strips across. CIRCLES: one under every wizard. RANDOM: it picks', min: 0, max: 3, step: 1, value: 0, dice: false, fmt: (x) => PATS[x] },
    { id: 'share', label: 'How often', help: 'With MIX: how often it chooses a floor attack', min: 0.1, max: 0.9, step: 0.05, value: 0.4, dice: false, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'time', label: 'Floor warning time', help: 'How long the floor glows before it bursts', min: 0.8, max: 4, step: 0.1, value: 2.2, dice: false, fmt: (x) => x.toFixed(1) + ' S' },
    { id: 'tile', label: 'Tile size', help: 'How big the checker tiles are', min: 4, max: 12, step: 0.5, value: 7, dice: false, fmt: (x) => x + ' M' },
    { id: 'lane', label: 'Lane width', help: 'How wide the lanes are', min: 2, max: 9, step: 0.5, value: 4.5, dice: false, fmt: (x) => x + ' M' },
    { id: 'circle', label: 'Circle size', help: 'How big the circles under the wizards are (the one under whoever has the Solid is bigger)', min: 1.5, max: 7, step: 0.25, value: 3.6, dice: false, fmt: (x) => x + ' M' },
    { id: 'area', label: 'Floor area', help: 'How far from the middle the floor warnings reach', min: 12, max: 60, step: 2, value: 26, dice: false, fmt: (x) => x + ' M' },
    { id: 'solidDmg', label: 'Hurts the Solid', help: 'Damage the Solid takes if it\'s in a burst (held by someone in it, or low over it). Needs the Archon\'s Solid life', min: 0, max: 6, step: 0.5, value: 2, fmt: (x) => (x ? '' + x : 'OFF') },
    { id: 'burst', label: 'Light bursts', help: 'Big flashes of light for the big moments: the floor bursting, a hard hit on the Archon, a defender breaking, the Archon dying (0 for none)', min: 0, max: 2.5, step: 0.05, value: 0, dice: false, fmt: (x) => (x ? Math.round(x * 100) + '%' : 'OFF'), frame: (dt) => tick(dt) },
    { id: 'hard', label: 'Hard hit', help: 'How much damage in one go counts as a hard hit on the Archon (for a light burst)', min: 4, max: 60, step: 1, value: 12, dice: false }
  ];
});
