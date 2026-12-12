// Ingredient: Reef. Made-up sea creatures in the style of procedural coral renders: a simple body (a worm, a
// branching coral, a sea fan, a cluster of blobs, a star) dressed in up to three layers of small parts (spines,
// beads, tubes, cups, petals, hairs, stalks, frills), each layer in its own zone (all over, root, middle, tips, a
// ridge, the edges, pom-poms at the ends, patches), plus velvet fur on the body itself. Each part points out of the
// surface, is sized along the body and coloured from a palette.
// What makes it look rich: zones (different things in different places), lots of parts (one InstancedMesh per
// layer, so thousands cost one draw), each part dark at its base and light at its tip (cheap shading between
// them), fur as stacked see-through shells of the body, a waxy glow at grazing angles, and shadows tinted with the
// colour instead of grey (as if light passes through).
// Everything moves in the vertex shader, nothing per part on the CPU: the body bends and undulates (Bend), waves
// of parts closing travel along it (Wave), each part sways and breathes, leans away from a hand and shrinks back
// near it (Shy), ripples run out from a pulse, and it grows in from the root.
//   const R = KIT.reef(scene); each frame R.update(dt, handLocal or null); R.pulse(localPoint); R.regrow();
//   R.cast(ray) gives where a ray meets the creature (or null); R.group is the creature (turn and scale it).
// Many at once (a tank): KIT.reef(scene, { spec, backdrop: false, physics: true }). spec is a snapshot of the Reef
//   knobs ({ 'reef.body': 1, ... }, see KIT.REEF.snapshot()) read instead of the shelf. With physics the body is a
//   skeleton of joints (one per segment end) that R.physStep moves: segment lengths kept, the whole shape pulled back
//   to its rest pose by shape matching (so arms spring back, and a free one can tumble), roots pinned when anchored,
//   a joint held by the hand. Each segment's move (where its start went, how it turned) goes to the shader in a small
//   float texture, and every vertex and part follows the segment it grew on.
(() => {
  const game = LAB.game, T = game.THREE;
  let SPEC = null;   // the creature being built or moved: its own knobs (a tank's), else the shelf
  const v = (id, d) => (SPEC && SPEC[id] !== undefined ? SPEC[id] : LAB.get(id)) ?? d;
  const BODIES = ['WORM', 'CORAL', 'FAN', 'BLOBS', 'STAR', 'SPIRAL', 'CHAIN', 'ARCH', 'CLUB', 'LOBES', 'SHEET', 'ROSETTE', 'TRUNK', 'PEBBLE'];
  const PARTS = ['SPINE', 'BEAD', 'TUBE', 'CUP', 'PETAL', 'HAIR', 'STALK', 'FRILL', 'DISCS', 'FINGER', 'SCALE', 'ROD', 'HEAP'];
  const WHERE = ['ALL', 'ROOT', 'MIDDLE', 'TIPS', 'RIDGE', 'EDGES', 'ENDS', 'PATCHES', 'HEAD', 'BANDS'];
  const RUF = ['OFF', 'RIDGE', 'EDGES', 'BELLY', 'ALL ROUND'];
  const RCOL = ['BODY', 'RAMP 1', 'RAMP 2', 'RAMP 3', 'TIP'];
  const LAYOUTS = ['OWN', 'CROWNS', 'PATCHES', 'BANDS', 'SIDES', 'ENDS', 'PARTS'];
  const LCOL = ['RAMP', 'TIP', 'LIGHT', 'BODY', 'CONTRAST', 'DARK', 'PALE'];
  // finishes, one per layer and one for the body: how the surface takes the light
  const GAITS = ['AUTO', 'STILL', 'JET', 'SCREW', 'ROW', 'RIPPLE', 'SQUEEZE', 'TADPOLE', 'CLAP', 'UNDULATE', 'BRANCHES'];
  // each body's own way of swimming (AUTO): worm, coral, fan, blobs, star, spiral, chain, arch, club, lobes, sheet, rosette, trunk, pebble
  const GAIT_OF = [9, 10, 5, 4, 2, 3, 6, 8, 7, 4, 5, 2, 2, 4];
  const FIN = ['PLAIN', 'MATTE', 'WAX', 'VELVET', 'IRON', 'GLOSS', 'SOAP'];
  // [name, body, ramp start, ramp middle, ramp end, tip]
  const PALS = [
    ['CORAL', 0xc8443a, 0xff5a4a, 0xff8f73, 0xffd9c4, 0x2a0d12],
    ['URCHIN', 0x16161c, 0x2a2a33, 0xd8d6d0, 0xffffff, 0x0b0b0e],
    ['LAGOON', 0x1b2fd0, 0x2340ff, 0x6f9bff, 0xeef3ff, 0xffffff],
    ['MOSS', 0x55702c, 0x7d9a3e, 0xb8d07a, 0xf1f6c8, 0xd9e85a],
    ['SUNSET', 0xd93a3a, 0xffb020, 0xff6a3d, 0xff9ad0, 0x30102a],
    ['PEARL', 0x8a7766, 0xf2ece0, 0xd9cbb8, 0xb89a86, 0x3a2a22],
    ['LILAC', 0x5a2f99, 0xb58ae8, 0xe0a0d8, 0xffe6f6, 0x2a1050],
    ['EMBER', 0x2a0d08, 0xffd23f, 0xff5a1f, 0x8a1a10, 0x140806],
    ['VELVET', 0xe8304a, 0xff3d5a, 0xff9a5a, 0xffd36a, 0xff8ad8],
    ['ANEMONE', 0x4a2a8a, 0x8a4cff, 0xc9a0ff, 0xd6f04a, 0x2a6a3a],
    ['WORM', 0x93301f, 0xb23a2a, 0xd8704f, 0xf6d6a6, 0x3e0f1a]
  ];
  const COLOUR_BY = ['ALONG', 'LENGTH', 'SPECKLE'];
  const BACKS = [['LIGHT', 0xe4e6e9, 0x9ea2a8], ['DARK', 0x3b3e46, 0x0e0f12], ['WARM', 0xf0e2cf, 0xa58f78], ['NONE', 0, 0], ['GREY', 0xa3a6ab, 0x5f6267]];
  const LAYER = ['part', 'where', 'density', 'len', 'width', 'col', 'fin'];
  const STRUCT = ['seed', 'body', 'size', 'thick', 'curl', 'branch', 'accent', 'accentPart', 'accentFin', 'bodyFin', 'count', 'layout', 'palette', 'colourBy', 'jitter', 'splay', 'comb', 'variety', 'taper', 'detail', 'fur', 'furLayers', 'furFine', 'head', 'skin', 'spread', 'ruf', 'rufWidth', 'rufWaves', 'rufDepth', 'rufIn', 'rufOut', 'rufLift', 'ruf2', 'ruf2Width', 'ruf2Waves', 'ruf2Depth', 'ruf2In', 'ruf2Out', 'ruf2Lift', 'ruf3', 'ruf3Width', 'ruf3Waves', 'ruf3Depth', 'ruf3In', 'ruf3Out', 'ruf3Lift',
    ...LAYER, ...LAYER.map(k => 'l2' + k), ...LAYER.map(k => 'l3' + k)];

  const rngOf = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const V = (x, y, z) => new T.Vector3(x, y, z);

  // ---------------------------------------------------------------- bodies: a list of tapered segments
  // seg: { a, b, ra, rb, ta, tb, tip } (t: 0 at the root, 1 at the far tips: growth order and colour; tip: nothing
  // carries on from its end)
  function body(rnd) {
    const kind = v('reef.body', 0), S = v('reef.size', 1), TH = v('reef.thick', 1), curl = v('reef.curl', 0.5), br = v('reef.branch', 0.5);
    const segs = [], spread = v('reef.spread', 0.7), cnt = v('reef.count', 0), N = (auto, lo, hi) => (cnt > 0 ? Math.max(lo, Math.min(hi, cnt)) : auto);   // Count: how many arms, balls, turns… (0: its own)
    const turn = (d, amt) => { const r = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(); return d.clone().applyAxisAngle(r, amt).normalize(); };
    // Spread: every point laid down so far pushes new growth away (more the closer and the fatter), so branches
    // fan out instead of crossing or curling back into each other; points of the same path and round the joint it
    // starts from don't count
    const placed = []; let pathId = 0;
    const repel = (p, id, p0, r, r0) => { const f = V(), dd = V();
      for (const q of placed) { if (q.id === id || q.p.distanceTo(p0) < r0 * 1.8) continue;
        dd.subVectors(p, q.p); const dist = dd.length(), reach = (q.r + r) * 2.4 + 0.3 * v('reef.size', 1); if (dist < reach && dist > 1e-6) f.addScaledVector(dd, Math.pow(1 - dist / reach, 2) / dist); }
      return f; };
    const path = (p0, d0, n, len, r0, r1, t0, t1, bend, flat, out) => {
      let p = p0.clone(), d = d0.clone(), spin = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
      const pts = [p0], id = ++pathId;
      for (let i = 0; i < n; i++) {
        spin = turn(spin, 0.6); d.applyAxisAngle(spin, bend * (0.5 + rnd() * 0.5));
        if (spread > 0) { d.addScaledVector(repel(p, id, p0, r0 + (r1 - r0) * (i / n), r0), spread * 1.6); if (out) d.addScaledVector(out(p), spread * 0.18); }
        if (flat) { d.z *= 0.2; } d.normalize();
        p = p.clone().addScaledVector(d, len / n); pts.push(p); placed.push({ p, r: r0 + (r1 - r0) * ((i + 1) / n), id });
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
      const pts = [p];
      for (let i = 0; i < n; i++) {
        yaw = yaw * 0.8 + (rnd() - 0.5) * curl * 0.9; pitch = pitch * 0.8 + (rnd() - 0.5) * curl * 0.7;
        d.applyAxisAngle(V(0, 1, 0), yaw * 0.5).applyAxisAngle(V(0, 0, 1), pitch * 0.5).normalize();
        if (spread > 0) { const f = V(), dd = V(); for (let j = 0; j < pts.length - 5; j++) { dd.subVectors(p, pts[j]); const dist = dd.length(), reach = R * 3.2; if (dist < reach && dist > 1e-6) f.addScaledVector(dd, Math.pow(1 - dist / reach, 2) / dist); }
          if (f.lengthSq() > 1e-8) { d.addScaledVector(f, spread * 1.5).normalize(); yaw *= 0.5; pitch *= 0.5; } }   // it never curls back through itself
        p = p.clone().addScaledVector(d, L / n); pts.push(p);
      }
      const hb = v('reef.head', 0), rad = (u) => Math.max(R * Math.pow(Math.max(0.05, Math.sin(Math.PI * (0.06 + 0.88 * u))), 0.6), R * 1.35 * hb * Math.exp(-(((u - 0.03) / 0.07) ** 2)));   // Head: a round bulb at its first end
      for (let i = 0; i < n; i++) segs.push({ a: pts[i], b: pts[i + 1], ra: rad(i / n), rb: rad((i + 1) / n), ta: i / n, tb: (i + 1) / n });
      segs[0].head = true;   // both ends of a worm are free
    } else if (kind === 1 || kind === 2) {   // CORAL / FAN: branching, a fan stays in one plane
      const flat = kind === 2, depthMax = 2 + Math.round(br * 3), all = [];
      const grow = (p, d, r, depth, t) => {
        const len = S * (flat ? 0.75 : 0.9) * (1 - depth * 0.12) * (0.75 + rnd() * 0.5);
        const tEnd = t + 1;
        const e = path(p, d, 3, len, r, r * 0.78, t, tEnd, 0.18 + curl * 0.35, flat, flat ? null : (q) => V(q.x, 0, q.z).normalize().multiplyScalar(0.6).add(V(0, 0.9, 0)));
        all.push(tEnd);
        if (depth >= depthMax) return;
        const kids = rnd() < 0.35 + br * 0.6 ? 2 + (rnd() < br * 0.4 ? 1 : 0) : 1;
        const ux = V(0, 1, 0).cross(e.dir); if (ux.lengthSq() < 1e-6) ux.set(1, 0, 0); ux.normalize(); const uz = e.dir.clone().cross(ux).normalize(), az0 = rnd() * Math.PI * 2;
        for (let k = 0; k < kids; k++) {
          let nd;
          if (flat) { const a = Math.atan2(e.dir.y, e.dir.x) + (kids === 1 ? (rnd() - 0.5) * 0.4 : (k / (kids - 1) - 0.5) * (0.9 + br * 0.6)); nd = V(Math.cos(a), Math.sin(a), (rnd() - 0.5) * 0.08).normalize(); }
          else if (kids === 1) nd = turn(e.dir, 0.25);
          else { const az = az0 + (k / kids) * Math.PI * 2 * (0.85 + spread * 0.15) + (rnd() - 0.5) * 0.5 * (1 - spread), tl = 0.45 + rnd() * 0.45;   // spaced evenly round the parent, not at random
            nd = e.dir.clone().multiplyScalar(Math.cos(tl)).addScaledVector(ux, Math.sin(tl) * Math.cos(az)).addScaledVector(uz, Math.sin(tl) * Math.sin(az)).normalize(); }
          grow(e.end, nd, r * 0.74, depth + 1, tEnd);
        }
      };
      const r0 = (flat ? 0.16 : 0.22) * S * TH, root = V(0, 0, 0);
      if (cnt > 0 && !flat) { const n = N(2, 1, 7); for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + rnd() * 0.3, tl = n === 1 ? 0.1 : 0.55; grow(root, V(Math.sin(tl) * Math.cos(a), Math.cos(tl), Math.sin(tl) * Math.sin(a)).normalize(), r0 * (n === 1 ? 1 : 0.85), n === 1 ? 0 : 1, 0); } }   // that many trunks from the root
      else { grow(root, V((rnd() - 0.5) * 0.2, 1, (rnd() - 0.5) * 0.2).normalize(), r0, 0, 0);
      if (!flat && br > 0.6) grow(root, V((rnd() - 0.5) * 1.2, 1, (rnd() - 0.5) * 1.2).normalize(), r0 * 0.8, 1, 0); }
      const mx = Math.max(...all); for (const s of segs) { s.ta /= mx; s.tb /= mx; }
    } else if (kind === 3) {   // BLOBS: a cluster of round lumps
      const n = N(3 + Math.floor(rnd() * 3 + br * 3), 1, 9);
      for (let i = 0; i < n; i++) {
        const r = S * TH * (0.32 + rnd() * 0.32) * (i ? 1 : 1.25);
        const c = i ? V(rnd() - 0.5, (rnd() - 0.5) * 0.8, rnd() - 0.5).normalize().multiplyScalar(S * (0.35 + rnd() * 0.45 + curl * 0.3)) : V(0, 0, 0);
        const t = Math.min(1, c.length() / (S * 1.1));
        segs.push({ a: c, b: c, ra: r, rb: r, ta: t, tb: t });
      }
      for (let it = 0; it < 24 * spread; it++) for (let i = 1; i < segs.length; i++) for (let j = 0; j < segs.length; j++) {   // lumps pushed apart until they only just overlap
        if (i === j) continue; const A = segs[i], B = segs[j], dd = A.a.clone().sub(B.a), dist = dd.length() || 1e-3, want = (A.ra + B.ra) * (0.95 - 0.35 * (1 - spread));
        if (dist < want) { A.a.addScaledVector(dd.normalize(), (want - dist) * 0.5); }
      }
    } else if (kind === 5) {   // SPIRAL: a tube coiling up and in, like a horn or a shell
      const turns = cnt > 0 ? N(2, 1, 5) : 1.5 + br * 2.5, n = Math.round(turns * 16), C = 0.75 * S, rise = 0.45 * S * (0.5 + curl), R = 0.26 * S * TH, ph = rnd() * 6.28, pts = [];
      for (let i = 0; i <= n; i++) { const u = i / n, a = ph + u * turns * Math.PI * 2, cr = C * (1 - 0.7 * u); pts.push(V(cr * Math.cos(a), u * turns * rise, cr * Math.sin(a))); }
      for (let i = 0; i < n; i++) { const u0 = i / n, u1 = (i + 1) / n; segs.push({ a: pts[i], b: pts[i + 1], ra: R * (1 - 0.75 * u0) + R * 0.08, rb: R * (1 - 0.75 * u1) + R * 0.08, ta: u0, tb: u1 }); }
      segs[0].head = true;
    } else if (kind === 6) {   // CHAIN: balls in a row on a gently winding line, joined by necks
      const n = N(4 + Math.round(br * 5), 2, 9), R = 0.36 * S * TH, d = V(1, (rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.4).normalize(), balls = [];
      let p = V(0, 0, 0), r = R * (0.8 + rnd() * 0.4);
      for (let i = 0; i < n; i++) {
        balls.push({ c: p, r }); const r2 = R * (0.55 + rnd() * 0.6) * (1 - 0.35 * i / n);
        d.applyAxisAngle(V(0, 1, 0), (rnd() - 0.5) * curl * 1.2).applyAxisAngle(V(0, 0, 1), (rnd() - 0.5) * curl * 0.6).normalize();
        p = p.clone().addScaledVector(d, (r + r2) * (0.75 + 0.2 * spread)); r = r2;
      }
      balls.forEach((b, i) => { const t = i / (n - 1); segs.push({ a: b.c, b: b.c, ra: b.r, rb: b.r, ta: t, tb: t, ball: i === 0 || i === n - 1 });
        if (i) { const q = balls[i - 1]; segs.push({ a: q.c, b: b.c, ra: Math.min(q.r, b.r) * 0.45, rb: Math.min(q.r, b.r) * 0.45, ta: (i - 1) / (n - 1), tb: t }); } });
    } else if (kind === 7) {   // ARCH: a thick tube bowed over, both feet down; a second one across it when it branches
      const A = 1.05 * S, R = 0.24 * S * TH, arch = (yaw, sc) => { const n = 24, pts = [];
        for (let i = 0; i <= n; i++) { const u = i / n, a = Math.PI * u; pts.push(V(A * sc * Math.cos(a), A * sc * Math.sin(a) * (0.8 + curl * 0.3), Math.sin(u * 6.28 + yaw * 3) * curl * 0.15 * S).applyAxisAngle(V(0, 1, 0), yaw)); }
        for (let i = 0; i < n; i++) { const u0 = i / n, u1 = (i + 1) / n, w = (u) => R * (0.75 + 0.35 * Math.sin(Math.PI * u)); segs.push({ a: pts[i], b: pts[i + 1], ra: w(u0), rb: w(u1), ta: Math.abs(u0 - 0.5) * 2, tb: Math.abs(u1 - 0.5) * 2 }); } };
      arch(rnd() * 0.4, 1); if (br > 0.55) arch(Math.PI / 2 + (rnd() - 0.5) * 0.5, 0.85);
    } else if (kind === 8) {   // CLUB: a thin stalk with a big round head
      const e = path(V(0, 0, 0), V((rnd() - 0.5) * 0.3, 1, (rnd() - 0.5) * 0.3).normalize(), 8, 1.3 * S, 0.11 * S * TH, 0.13 * S * TH, 0, 0.6, 0.08 + curl * 0.2, false);
      const H = 0.5 * S * TH * (0.8 + br * 0.5), c = e.end.clone().addScaledVector(e.dir, H * 0.7);
      segs.push({ a: e.end, b: c, ra: 0.13 * S * TH, rb: H * 0.6, ta: 0.6, tb: 0.8 }, { a: c, b: c, ra: H, rb: H, ta: 1, tb: 1, ball: true });
    } else if (kind === 9) {   // LOBES: a round middle budding lobes on short necks, spread evenly round it
      const R = 0.42 * S * TH, k = N(3 + Math.round(br * 4), 1, 9), mid = V(0, 0, 0); segs.push({ a: mid, b: mid, ra: R, rb: R, ta: 0, tb: 0 });
      for (let i = 0; i < k; i++) {
        const y = 1 - (i + 0.5) / k * 1.3, rr = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996 + rnd() * 0.4 * (1 - spread), d = V(rr * Math.cos(a), Math.max(-0.3, y), rr * Math.sin(a)).normalize();
        const L = S * (0.5 + rnd() * 0.25 + curl * 0.2), end = d.clone().multiplyScalar(L), lr = R * (0.55 + rnd() * 0.35);
        segs.push({ a: mid, b: end, ra: R * 0.55, rb: lr * 0.7, ta: 0, tb: 0.8 }, { a: end, b: end, ra: lr, rb: lr, ta: 1, tb: 1, ball: true });
      }
    } else if (kind === 10) {   // SHEET: a wavy plate, rippling more at its edges (a mesh of thin tubes the skin fuses into one)
      const nx = 17, nz = 11, W = 1.1 * S, D = 0.7 * S, R = 0.1 * S * TH, ph = rnd() * 6.28, grid = [];
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const x = (i / (nx - 1) * 2 - 1), z = (j / (nz - 1) * 2 - 1), e = Math.max(Math.abs(x), Math.abs(z));
        grid.push({ p: V(x * W, Math.sin(x * 2 + ph) * 0.22 * curl * S + Math.sin(x * 7 + z * 3 + ph) * 0.14 * S * e * e * (0.5 + curl), z * D), e });
      }
      const at = (i, j) => grid[j * nx + i];
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = at(i, j), w = (q) => R * (1.25 - 0.35 * q.e);
        if (i + 1 < nx) { const b = at(i + 1, j); segs.push({ a: a.p, b: b.p, ra: w(a), rb: w(b), ta: a.e, tb: b.e }); }
        if (j + 1 < nz) { const b = at(i, j + 1); segs.push({ a: a.p, b: b.p, ra: w(a), rb: w(b), ta: a.e, tb: b.e }); } }
    } else if (kind === 11) {   // ROSETTE: whorls of thin forking arms round a short stem, opening up like a cup or a flower
      const R0 = 0.1 * S * TH, hub = V(0, 0.1 * S, 0), tiers = 1 + Math.round(br * 2), stem = path(V(0, -0.6 * S, 0), V(0, 1, 0), 3, 0.7 * S, R0 * 1.6, R0 * 1.5, 0, 0.1, 0.05, false);
      segs.push({ a: stem.end, b: hub, ra: R0 * 1.5, rb: R0 * 2.2, ta: 0.1, tb: 0.15 }, { a: hub, b: hub, ra: R0 * 2.4, rb: R0 * 2.4, ta: 0.15, tb: 0.15 });
      const upward = () => V(0, 1, 0);
      const fork = (p, d, len, r, t, depth) => { const e = path(p, d, 4, len, r, r * 0.8, t, t + 0.3, 0.06 + curl * 0.2, false, upward);
        if (depth <= 0) { segs[segs.length - 1].tip = true; return; }
        const side = V(0, 1, 0).cross(e.dir); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize();
        for (const sgn of [-1, 1]) fork(e.end, e.dir.clone().addScaledVector(side, sgn * (0.45 + spread * 0.2)).add(V(0, 0.3, 0)).normalize(), len * 0.6, r * 0.88, t + 0.3, depth - 1); };
      for (let tr = 0; tr < tiers; tr++) {
        const n = N(7 + Math.round(rnd() * 4), 4, 14) - tr, rise = 0.12 + tr * 0.55 + curl * 0.2, off = tr * 0.45 + rnd() * 0.3;
        for (let i = 0; i < n; i++) { const a = off + (i / n) * Math.PI * 2, d = V(Math.cos(a), rise, Math.sin(a)).normalize();
          fork(hub.clone().addScaledVector(d, R0 * 1.5), d, S * (0.6 - tr * 0.1) * (0.9 + rnd() * 0.2), R0 * (1 - tr * 0.12), 0.2 + tr * 0.1, br > 0.2 ? 1 + (br > 0.65 ? 1 : 0) : 0); }
      }
    } else if (kind === 12) {   // TRUNK: a round body, a neck rising from it, and a hollow ribbed bell on the neck (made in build)
      const R = 0.42 * S * TH, mid = V(0, 0, 0); segs.push({ a: mid, b: mid, ra: R, rb: R, ta: 0, tb: 0 });
      const e = path(V(0, R * 0.7, 0), V((rnd() - 0.5) * 0.3, 1, (rnd() - 0.5) * 0.3).normalize(), 6, S * (0.8 + curl * 0.4), R * 0.42, R * 0.3, 0.1, 0.75, 0.08 + curl * 0.2, false);
      segs[segs.length - 1].bell = { R: S * TH * (0.42 + br * 0.25), H: S * (0.45 + br * 0.2), ribs: 8 + Math.round(rnd() * 6) };
    } else if (kind === 13) {   // PEBBLE: one smooth flattened mass with a few swellings on it
      const R = 0.55 * S * TH, k = N(2 + Math.floor(rnd() * 2), 1, 6);
      for (let i = 0; i < 3; i++) { const c = V((i - 1) * R * 0.55, (rnd() - 0.5) * R * 0.2, (rnd() - 0.5) * R * 0.3); segs.push({ a: c, b: c, ra: R * (i === 1 ? 1 : 0.8), rb: R * (i === 1 ? 1 : 0.8), ta: Math.abs(i - 1) * 0.3, tb: Math.abs(i - 1) * 0.3 }); }
      for (let i = 0; i < k; i++) { const a = (i / k) * Math.PI * 2 + rnd(), d = V(Math.cos(a), 0.4 + rnd() * 0.5, Math.sin(a)).normalize(), c = d.multiplyScalar(R * (0.8 + curl * 0.3)), r = R * (0.35 + rnd() * 0.2);
        c.y *= 0.7; segs.push({ a: c, b: c, ra: r, rb: r, ta: 0.35, tb: 0.35, ball: true }); }
    } else {   // STAR: arms out from a middle, curling up at the ends
      const arms = N(4 + Math.floor(rnd() * 3 + br * 2), 3, 10), R = 0.3 * S * TH, tilt = rnd() * 0.5, mid = V(0, 0, 0);
      segs.push({ a: mid, b: mid, ra: R * 1.5, rb: R * 1.5, ta: 0, tb: 0 });
      for (let k = 0; k < arms; k++) {
        const a = (k / arms) * Math.PI * 2 + rnd() * 0.3, d = V(Math.cos(a), tilt * (rnd() - 0.3), Math.sin(a)).normalize();
        path(mid, d, 8, S * (1.3 + rnd() * 0.4), R, R * 0.25, 0, 1, 0.1 + curl * 0.3, false);
      }
    }
    // groups, for the PARTS layout: each ball its own (blobs, chain, lobes), otherwise each arm or branch by where it points round the middle
    { const balls = segs.filter(q => q.a === q.b), sectors = Math.max(3, cnt || (kind === 4 ? 6 : 5)), mid = V(); for (const q of segs) mid.add(q.a); mid.multiplyScalar(1 / Math.max(1, segs.length));
      for (const q of segs) { const m = q.a.clone().add(q.b).multiplyScalar(0.5);
        if ((kind === 3 || kind === 6 || kind === 9) && balls.length > 1) { let bi = 0, bd = 1e9; balls.forEach((b, i) => { const d = b.a.distanceToSquared(m); if (d < bd) { bd = d; bi = i; } }); q.grp = bi; }
        else { const r = m.clone().sub(mid); q.grp = r.x * r.x + r.z * r.z < 1e-6 ? 0 : Math.floor(((Math.atan2(r.z, r.x) + Math.PI) / (2 * Math.PI)) * sectors) % sectors; } } }
    // free ends (by identity of the shared points, before centring copies them)
    const starts = new Set(segs.map(s => s.a)); for (const s of segs) s.tip = s.a !== s.b && !starts.has(s.b);
    // centred on the origin
    const box = new T.Box3(); for (const s of segs) { box.expandByPoint(s.a); box.expandByPoint(s.b); }
    const c = box.getCenter(V()); for (const s of segs) { const same = s.a === s.b; s.a = s.a.clone().sub(c); s.b = same ? s.a : s.b.clone().sub(c); }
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
    else if (kind === 5) g = new T.CylinderGeometry(0.12, 0.5, 1, 5, 6, true).translate(0, 0.5, 0);
    else if (kind === 6) g = merge([new T.CylinderGeometry(0.07, 0.1, 0.78, 5, 3, true).translate(0, 0.39, 0), new T.SphereGeometry(0.24, 8, 6).translate(0, 0.8, 0)]);
    else if (kind === 8) {   // DISCS: a stem with discs stacked up it, smaller towards the top
      const list = [new T.CylinderGeometry(0.07, 0.09, 1, 5, 1, true).translate(0, 0.5, 0)];
      for (let i = 0; i < 4; i++) list.push(new T.CylinderGeometry(0.5 - i * 0.08, 0.5 - i * 0.08, 0.07, 14, 1, false).translate(0, 0.32 + i * 0.2, 0));
      g = merge(list.map(q => q.index ? q : q));
    } else if (kind === 9) {   // FINGER: a blunt, round-ended tube, bending a little as it goes
      g = merge([new T.CylinderGeometry(0.36, 0.42, 0.78, 9, 6, true).translate(0, 0.39, 0), new T.SphereGeometry(0.36, 9, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.78, 0)]);
      const q = g.attributes.position; for (let i = 0; i < q.count; i++) { const y = q.getY(i); q.setX(i, q.getX(i) + 0.22 * y * y); }
      g.computeVertexNormals();
    } else if (kind === 10) g = new T.SphereGeometry(0.5, 12, 8).scale(1, 1, 0.14).translate(0, 0.5, 0);   // SCALE: a thin rounded plate, laid along the body
    else if (kind === 12) { const cup = () => merge([new T.CylinderGeometry(0.62, 0.2, 0.8, 10, 3, true).translate(0, 0.4, 0), new T.CylinderGeometry(0.62, 0.62, 0.2, 10, 1, true).translate(0, 0.9, 0)]);   // HEAP: cups piled in each other, smaller up the pile
      g = merge([cup().scale(1, 0.45, 1), cup().scale(0.8, 0.4, 0.8).translate(0.06, 0.32, 0), cup().scale(0.62, 0.36, 0.62).translate(-0.04, 0.6, 0.05)]); }
    else if (kind === 11) g = merge([new T.CylinderGeometry(0.5, 0.5, 0.94, 6, 3, true).translate(0, 0.47, 0), new T.CylinderGeometry(1, 1, 0.06, 10, 1, false).translate(0, 0.97, 0)]);   // ROD: a straight rod with a flat cap
    else {   // FRILL: a ruffled ribbon, its length along x (laid along the body)
      g = new T.PlaneGeometry(1, 1, 12, 4).translate(0, 0.5, 0); const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, Math.sin(x * Math.PI * 4) * 0.22 * y * y); p.setX(i, x * (0.7 + 0.5 * y)); }
      g.computeVertexNormals();
    }
    // dark at the base, light at the tip: the parts seem to shade each other
    const p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const y = Math.max(0, Math.min(1, p.getY(i))), k = 0.42 + 0.58 * y * y * (3 - 2 * y); col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k; }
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
  const makeU = () => ({
    uTime: { value: 0 }, uSway: { value: 0.1 }, uSpeed: { value: 1 }, uCurrent: { value: V(0.1, 0, 0) },
    uHand: { value: V(99, 99, 99) }, uHandR: { value: 0.8 }, uPush: { value: 0.6 }, uShy: { value: 0.5 },
    uGrow: { value: 1 }, uRip: { value: [0, 1, 2, 3].map(() => new T.Vector4(0, 0, 0, -99)) }, uRipAmp: { value: 0.7 },
    uBend: { value: 0 }, uBendK: { value: 3 }, uBendSpeed: { value: 1 }, uRooted: { value: 0 }, uWave: { value: 0 }, uWaveK: { value: 8 },
    uFin: { value: new T.Vector4() }, uTip: { value: new T.Color(0) }, uTipAmt: { value: 0 }, uWax: { value: 0.3 }, uSSS: { value: 0.3 },
    uFur: { value: 0 }, uFurD: { value: 40 }, uFurTip: { value: new T.Color(1, 1, 1) }, uStudio: { value: 0 }, uFurHead: { value: 0 }, uQ: { value: 0 }, uKeyDir: { value: V(0.4, 0.8, 0.5) }, uRimDir: { value: V(-0.2, 0.4, -0.9) },
    uSegs: { value: null }, uSegW: { value: 1 }, uCoat: { value: 0 }, uGait: { value: 1 }, uGaitPh: { value: 0 }, uGaitAmp: { value: 0 }, uGaitS: { value: 1 }, uGaitRow: { value: 0 }, uGaitAx: { value: V(0, 1, 0) }, uGaitC: { value: V() }, uGaitSide: { value: V(1, 0, 0) }, uGaitUp: { value: V(0, 1, 0) }, uRelief: { value: 0 }, uRelSize: { value: 1 }, uRidge: { value: 0.5 }, uTrans: { value: 1 }, uKeyCol: { value: new T.Color(1, 0.92, 0.84) }, uRimCol: { value: new T.Color(1, 0.78, 0.8) }
  });
  const VHEAD = `uniform float uFurHead; uniform float uTime, uSway, uSpeed, uHandR, uPush, uShy, uGrow, uRipAmp, uBend, uBendK, uBendSpeed, uRooted, uWave, uWaveK, uFur; uniform vec3 uCurrent, uHand; uniform vec4 uRip[4]; uniform float uCoat, uGait, uGaitPh, uGaitAmp, uGaitS, uGaitRow; uniform vec3 uGaitAx, uGaitC, uGaitSide, uGaitUp;
attribute float aOrder, aDark, aThick; attribute vec3 aBend; varying float vH, vDark, vThick; varying vec3 vMot, vTan; varying float vRuf;
#ifdef REEF_BODY
attribute vec3 aAnchor;
#endif
#ifdef REEF_FUR
attribute float aShell; varying float vShell; varying vec3 vBase;
#endif
#ifdef REEF_RUFFLE
attribute float aRuf;
#endif
#ifdef REEF_SEGS
uniform sampler2D uSegs; uniform float uSegW; attribute float aSeg; attribute vec2 aSegB;
vec4 segOf(float s, float k) { return texture2D(uSegs, vec2((s * 3.0 + k + 0.5) / uSegW, 0.5)); }
vec4 segAt(float k) { return segOf(aSeg, k); }
vec3 qrot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec3 segMoveOf(float s, vec3 p) { return segOf(s, 0.0).xyz + qrot(segOf(s, 1.0), p - segOf(s, 2.0).xyz); }
vec3 segMove(vec3 p) { vec3 a = segMoveOf(aSeg, p); return aSegB.y > 0.0 ? mix(a, segMoveOf(aSegB.x, p), aSegB.y) : a; }   // near a joint, part carried by the next segment too: no tearing where it bends
#endif
// swimming: how the body moves on each stroke, by its gait (t: how far along the body, p: the point on its axis)
vec3 gaitMove(float t, vec3 p) {
  if (uGaitAmp <= 0.0) return vec3(0.0);
  float f = fract(uGaitPh), g = uGait, S = uGaitS; vec3 q = p - uGaitC, perp = q - uGaitAx * dot(q, uGaitAx), d = vec3(0.0);
  float con = smoothstep(0.0, 0.2, f) * (1.0 - smoothstep(0.2, 1.0, f));   // a quick squeeze, a slow release
  if (g < 2.5) d = -perp * 0.3 * con * (0.35 + t);   // JET: closing on itself, the arms most
  else if (g < 4.5) d = vec3(0.0);   // SCREW turns as a whole; ROW is done by its coat
  else if (g < 5.5) d = uGaitUp * sin(6.2831853 * (t * 1.6 - uGaitPh)) * 0.14 * S * t;   // RIPPLE: waves running back along its edges
  else if (g < 6.5) { float ff = fract(uGaitPh - t * 0.9); d = -perp * 0.28 * smoothstep(0.0, 0.15, ff) * (1.0 - smoothstep(0.15, 0.6, ff)); }   // SQUEEZE: ring after ring from the head
  else if (g < 7.5) d = uGaitSide * sin(6.2831853 * (uGaitPh - t * 1.2)) * 0.22 * S * (1.0 - t) * (1.0 - t);   // TADPOLE: its stalk lashing
  else if (g < 8.5) d = -vec3(sign(q.x), 0.0, 0.0) * 0.3 * S * con * t * t;   // CLAP: the legs together
  else if (g < 9.5) d = uGaitSide * sin(6.2831853 * (t * 1.4 - uGaitPh)) * 0.16 * S * (0.3 + t);   // UNDULATE: a wave down its length
  else d = uGaitSide * (con * 2.0 - 0.5) * 0.22 * S * t * t;   // BRANCHES: rowing with its branches
  return d * uGaitAmp;
}
// the whole body bending: a wave travelling along it (a worm) or swaying more toward the tips (rooted things)
vec3 bodyMove(float t, vec3 p) {
  float T = uTime * uBendSpeed, ph = dot(p, vec3(0.5, 0.3, 0.7)) * uRooted, env = mix(1.0, t * t * 1.6, uRooted);
  return vec3(sin(t * uBendK - T + ph), 0.7 * sin(t * uBendK * 0.8 - T * 1.2 + 1.7 + ph), sin(t * uBendK * 0.9 - T * 0.9 + 3.1 + ph)) * uBend * env + gaitMove(t, p);
}
`;
  const VPART = `vec4 mvPosition = vec4( transformed, 1.0 );
float hh = clamp(position.y, 0.0, 1.0); vH = hh; vDark = aDark * (1.0 - 0.6 * hh); vThick = 0.3 - 0.2 * hh; vMot = position; vTan = vec3(0.0); vRuf = 0.0;
#ifdef USE_INSTANCING
  mvPosition.xyz *= smoothstep(aOrder, aOrder + 0.08, uGrow * 1.1);   // grows out from its base
  mvPosition = instanceMatrix * mvPosition;
  vec3 base = instanceMatrix[3].xyz; float len = length(instanceMatrix[1].xyz), w = hh * hh * len;
  vMot = base + position * 0.06; vTan = normalize(normalMatrix * (mat3(instanceMatrix) * vec3(0.0, 1.0, 0.0)));   // along the strand, for its highlight
#ifdef REEF_SEGS
  mvPosition.xyz = segMove(mvPosition.xyz); base = segMove(base);   // carried by its segment
#endif
  float ph = dot(base, vec3(0.55, 0.75, 0.45));   // slow across the body: neighbours sway together instead of into each other
  // pulled back toward the base: ripples going by, waves travelling along the body, a hand close by (Shy)
  float back = uWave * pow(0.5 + 0.5 * sin(aOrder * uWaveK - uTime * uSpeed * 1.4), 6.0) - 0.06 * sin(uTime * uSpeed * 0.7 + ph);
  for (int i = 0; i < 4; i++) { float age = uTime - uRip[i].w; if (age > 0.0 && age < 3.0) { float d = length(base - uRip[i].xyz) - age * 2.2;
    back += exp(-d * d * 6.0) * (1.0 - age / 3.0) * uRipAmp; } }
  vec3 dh = base - uHand; float dl = length(dh), near = max(0.0, 1.0 - dl / uHandR);
  back += near * near * uShy;
  mvPosition.xyz = base + (mvPosition.xyz - base) * (1.0 - clamp(back, -0.2, 0.85));
  // leaning away from the hand, a sway of its own and the current; then carried by the body
  vec3 sw = vec3(sin(uTime * uSpeed + ph), 0.35 * sin(uTime * uSpeed * 1.3 + ph * 1.7), cos(uTime * uSpeed * 0.9 + ph * 0.8));
  mvPosition.xyz += (sw * uSway + uCurrent * (0.6 + 0.4 * sin(uTime * uSpeed * 0.5 + base.y * 1.3)) + (dh / max(dl, 1e-3)) * near * uPush * 1.5) * w * (1.0 - 0.7 * uCoat);
  mvPosition.xyz += aBend * hh * hh;   // the springs: its tip where the coat's physics put it, bending from the root
  if (uGaitRow > 0.0) { vec3 pd = normalize(mat3(instanceMatrix) * vec3(0.0, 1.0, 0.0)), bd = -uGaitAx + pd * dot(uGaitAx, pd); float ff = fract(uGaitPh * 2.0 - dot(base - uGaitC, uGaitAx) * 1.5);
    mvPosition.xyz += normalize(bd + 1e-4) * (ff < 0.3 ? ff / 0.3 : 1.0 - (ff - 0.3) / 0.7) * w * 0.5 * uGaitRow; }   // rowing: each part beats fast back and slowly forward, in waves over the body
  mvPosition.xyz += bodyMove(aOrder, base);
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`;
  const VBODY = `#include <begin_vertex>
vH = 0.0; vDark = aDark; vThick = aThick; vMot = position; vTan = vec3(0.0); vRuf = 0.0; float gg = smoothstep(aOrder, aOrder + 0.08, uGrow * 1.1);
#ifdef REEF_FUR
vShell = aShell; vBase = position; vTan = normalize(normalMatrix * normal); vH = aShell; vRuf = step(0.01, uFurHead) * smoothstep(0.42, 0.0, aOrder);   // vRuf here: how much is head
transformed += normal * aShell * uFur * (1.0 + uFurHead * smoothstep(0.42, 0.0, aOrder));   // longer at the head (Head fur)
transformed += (uCurrent + vec3(sin(uTime * uSpeed + position.x * 3.0), 0.0, cos(uTime * uSpeed * 0.8 + position.z * 3.0)) * uSway) * aShell * aShell * uFur * 2.0;
#endif
#ifdef REEF_RUFFLE
vRuf = aRuf; vThick = 0.08 + 0.1 * (1.0 - aRuf);
transformed += normal * sin(uTime * uSpeed * 1.4 + aOrder * 31.0 + position.x * 3.0) * uSway * 0.35 * aRuf * aRuf;   // the frill flutters at its edge
#endif
transformed = mix(aAnchor, transformed, gg) + bodyMove(aOrder, aAnchor);
#ifdef REEF_SEGS
transformed = segMove(transformed);
#endif`;
  const FHEAD = `uniform vec4 uFin; uniform vec3 uTip, uFurTip, uKeyDir, uRimDir; uniform vec3 uKeyCol, uRimCol; uniform float uTrans, uRelief, uRelSize, uRidge, uTipAmt, uWax, uSSS, uFurD, uStudio, uQ; varying float vH, vDark, vThick; varying vec3 vMot, vTan; varying float vRuf;
float hq(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);   // value noise, for mottling
  return mix(mix(mix(hq(i), hq(i + vec3(1, 0, 0)), f.x), mix(hq(i + vec3(0, 1, 0)), hq(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hq(i + vec3(0, 0, 1)), hq(i + vec3(1, 0, 1)), f.x), mix(hq(i + vec3(0, 1, 1)), hq(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
#ifdef REEF_FUR
varying float vShell; varying vec3 vBase;
float rh(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }
#endif
`;
  const FCOLOUR = `#include <color_fragment>
diffuseColor.rgb = mix(diffuseColor.rgb, uTip, smoothstep(0.55, 1.0, vH) * uTipAmt);
// mottling: living things are never one flat colour
diffuseColor.rgb *= 1.0 + uQ * ((vn(vMot * 2.3) - 0.5) * 0.34 + (vn(vMot * 9.0) - 0.5) * 0.16);
if (uFin.z > 0.0) { float ru = vn(vMot * 11.0) * 0.65 + vn(vMot * 37.0) * 0.35; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.75, 0.42, 0.26) + vec3(0.1, 0.035, 0.01), smoothstep(0.42, 0.62, ru) * uFin.z); }   /* iron: rusty patches */
#ifndef REEF_BODY
diffuseColor.rgb *= mix(1.0, 0.55 + 0.45 * smoothstep(0.0, 0.5, vH), uQ);   // darker where a part meets the body
#endif
#ifdef REEF_RUFFLE
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.25 + 0.04, uQ * smoothstep(0.86, 1.0, vRuf));   // a lighter lip along a frill's edge
#endif
#ifdef REEF_FUR
{ vec3 c = vBase * uFurD * (1.0 - 0.8 * vRuf);
  float hk = vShell * 0.8 * vRuf; vec3 cl = floor(c / 4.0), cc = (cl + 0.5 + (vec3(rh(cl + 3.3), rh(cl + 5.9), rh(cl + 8.2)) - 0.5) * 0.6) * 4.0;   // head fur gathers into tufts toward its tips
  c = (c - cc * hk) / (1.0 - hk);
  vec3 id = floor(c), f = fract(c) - 0.5 - (vec3(rh(id + 1.3), rh(id + 2.7), rh(id + 4.1)) - 0.5) * 0.5; float h = 0.35 + 0.65 * rh(id);   // strands off the grid, a strand per cell, its own height
  if (vShell > h || length(f) > (0.6 * (1.0 - vShell / h) + 0.04) / (1.0 - hk * 0.8)) discard;
  float fine = smoothstep(0.4, 1.2, length(fwidth(c))) * (1.0 - vRuf);   // strands thinner than a pixel: their average colour, so velvet reads smooth instead of speckled (not the head's tufts)
  diffuseColor.rgb = mix(mix(diffuseColor.rgb * 0.55, uFurTip, vShell * 0.85) * (0.93 + 0.14 * rh(id + 9.1)), mix(diffuseColor.rgb * 0.75, uFurTip, 0.2), fine); }   // each strand a little lighter or darker
#endif`;
  // Shade in creases, from the depth picture (screen-space ambient occlusion): around each pixel, points of the
  // picture that stand in front of the surface's own slope darken it, the more the closer. Drawn over the finished
  // picture by multiplying, a little warmer than grey. Needs the depth game.sceneDepth (smooth edges on).
  let aoPass = null;
  function aoStage() {
    if (aoPass || !LAB.screen) return;
    const mat = new T.ShaderMaterial({
      uniforms: { tDepth: { value: null }, res: { value: new T.Vector2() }, near: { value: 0.1 }, far: { value: 200 }, proj: { value: 1 }, rad: { value: 0.3 }, str: { value: 1 } },
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D tDepth; uniform vec2 res; uniform float near, far, proj, rad, str;
float lin(vec2 uv) { float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }
void main() {
  vec2 uv = gl_FragCoord.xy / res; if (texture2D(tDepth, uv).x > 0.99999) { gl_FragColor = vec4(1.0); return; }
  float z = lin(uv), pr = min(rad * proj / z, res.y * 0.15);
  float a1 = lin(uv + vec2(1.0, 0.0) / res) - z, a2 = z - lin(uv - vec2(1.0, 0.0) / res), b1 = lin(uv + vec2(0.0, 1.0) / res) - z, b2 = z - lin(uv - vec2(0.0, 1.0) / res);
  vec2 sl = vec2(abs(a1) < abs(a2) ? a1 : a2, abs(b1) < abs(b2) ? b1 : b2);   // the surface's own slope, from the nearer side
  float jit = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831853, occ = 0.0;
  for (int i = 0; i < 20; i++) {
    float fi = float(i) + 0.5, ang = fi * 2.3999632 + jit; vec2 o = vec2(cos(ang), sin(ang)) * sqrt(fi / 20.0) * pr;
    float dz = z + dot(sl, o) - lin(uv + o / res);
    occ += smoothstep(0.25 * rad, 0.6 * rad, dz) * (1.0 - smoothstep(1.2 * rad, 3.0 * rad, dz));   // steps smaller than fur or grain don't count
  }
  gl_FragColor = vec4(exp(-vec3(1.0, 1.3, 1.55) * occ / 20.0 * str * 1.1), 1.0);
}`,
      depthTest: false, depthWrite: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.DstColorFactor, blendDst: T.ZeroFactor });
    const sc = new T.Scene(), q = new T.Mesh(new T.PlaneGeometry(2, 2), mat), cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); q.frustumCulled = false; sc.add(q);
    aoPass = { mat, on: 0, rad: 0.3 }; KIT.REEF_AO = aoPass;   // for tests
    LAB.screen.addPre({ active: () => aoPass.on > 0, render(r, target) {
      if (!game.sceneDepth) return; const c = game.camera, u = mat.uniforms;
      u.tDepth.value = game.sceneDepth; u.res.value.set(target.width, target.height); u.near.value = c.near; u.far.value = c.far;
      u.proj.value = target.height / (2 * Math.tan((c.fov * Math.PI) / 360)) / (c.zoom || 1); u.rad.value = aoPass.rad; u.str.value = aoPass.on;
      const ac = r.autoClear; r.autoClear = false; r.setRenderTarget(target); r.render(sc, cam); r.autoClear = ac;   // over the picture, not clearing it
    } });
  }
  // Finishing (HIGH and up), one pass over the finished picture and its depth, after the crease shade:
  //  colour bounce: nearby surfaces standing in front of a pixel light it with their own colour, as light bounces
  //    between parts (a few taps round it, weighted like the crease shade);
  //  soft flesh: light spreads a little inside the flesh, red furthest: each channel is blurred over the same
  //    surface (taps at a similar depth only), red widest, blue not at all;
  //  lens blur: what's nearer or further than the creature is blurred by how far it is from that distance.
  let finPass = null;
  function finStage() {
    if (finPass || !LAB.screen) return;
    const mat = new T.ShaderMaterial({
      uniforms: { tCol: { value: null }, tDepth: { value: null }, res: { value: new T.Vector2() }, near: { value: 0.1 }, far: { value: 200 }, proj: { value: 1 }, rad: { value: 0.3 }, focus: { value: 8 },
        bounce: { value: 1 }, soft: { value: 1 }, blur: { value: 0.6 } },
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D tCol, tDepth; uniform vec2 res; uniform float near, far, proj, rad, focus, bounce, soft, blur;
float lin(vec2 uv) { float d = texture2D(tDepth, uv).x; if (d > 0.99999) return far; float z = d * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }
void main() {
  vec2 uv = gl_FragCoord.xy / res; vec3 c = texture2D(tCol, uv).rgb; float z = lin(uv); bool body = z < far * 0.999;
  float jit = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831853;
  if (body) {
    float pr = min(rad * proj / z, res.y * 0.12);
    // colour bounce
    vec3 gi = vec3(0.0);
    for (int i = 0; i < 12; i++) { float fi = float(i) + 0.5, a = fi * 2.3999632 + jit; vec2 o = vec2(cos(a), sin(a)) * sqrt(fi / 12.0) * pr * 1.4;
      vec2 q = uv + o / res; float dz = z - lin(q); float w = smoothstep(0.05 * rad, 0.4 * rad, dz) * (1.0 - smoothstep(1.5 * rad, 3.0 * rad, dz)); gi += texture2D(tCol, q).rgb * w; }
    vec3 hue = c / (max(c.r, max(c.g, c.b)) + 0.05);
    c += gi / 12.0 * bounce * 0.45 * mix(vec3(1.0), hue, 0.6);
    // soft flesh
    vec3 acc = vec3(0.0), wsum = vec3(0.0); float sr = pr * 0.22 * soft;
    for (int i = 0; i < 12; i++) { float fi = float(i) + 0.5, a = fi * 2.3999632 + jit * 0.5; vec2 dir = vec2(cos(a), sin(a)) * sqrt(fi / 12.0);
      for (int k = 0; k < 2; k++) { float sc = k == 0 ? 1.0 : 0.45; vec2 q = uv + dir * sr * sc / res; float same = 1.0 - smoothstep(0.02 * rad, 0.12 * rad, abs(lin(q) - z));
        vec3 wk = same * (k == 0 ? vec3(1.0, 0.25, 0.0) : vec3(0.6, 1.0, 0.15)); acc += texture2D(tCol, q).rgb * wk; wsum += wk; } }
    vec3 spread = acc / max(wsum, vec3(1e-4)); c = mix(c, spread, clamp(soft, 0.0, 1.5) * vec3(0.55, 0.35, 0.08) * step(vec3(1e-3), wsum));
  }
  // lens blur
  float coc = blur * min(abs(z - focus) / max(z, 1e-3), 1.0) * res.y * 0.035;
  if (!body) coc = 0.0;   // the backdrop is soft already, and the specks blur themselves
  if (coc > 0.6) {
    vec3 b = c; float n = 1.0;
    for (int i = 0; i < 16; i++) { float fi = float(i) + 0.5, a = fi * 2.3999632 + jit; vec2 q = uv + vec2(cos(a), sin(a)) * sqrt(fi / 16.0) * coc / res;
      float zq = lin(q), w = zq < z ? smoothstep(0.0, 1.0, blur * min(abs(zq - focus) / max(zq, 1e-3), 1.0) * res.y * 0.035 / coc) : 1.0;   // a sharp thing in front doesn't smear over what's behind it
      b += texture2D(tCol, q).rgb * w; n += w; }
    c = b / n;
  }
  gl_FragColor = vec4(c, 1.0);
}`, depthTest: false, depthWrite: false });
    const copy = new T.MeshBasicMaterial({ map: null, depthTest: false, depthWrite: false });
    const sc = new T.Scene(), q = new T.Mesh(new T.PlaneGeometry(2, 2), mat), cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); q.frustumCulled = false; sc.add(q);
    const sc2 = new T.Scene(), q2 = new T.Mesh(new T.PlaneGeometry(2, 2), copy); q2.frustumCulled = false; sc2.add(q2);
    finPass = { mat, on: 0, rad: 0.3, focus: 8, bounce: 1, soft: 1, blur: 0.6, rt: null }; KIT.REEF_FIN = finPass;
    LAB.screen.addPre({ active: () => finPass.on > 0, render(r, target) {
      if (!game.sceneDepth) return; const c = game.camera, u = mat.uniforms;
      if (!finPass.rt) finPass.rt = new T.WebGLRenderTarget(target.width, target.height, { minFilter: T.LinearFilter, magFilter: T.LinearFilter });
      if (finPass.rt.width !== target.width || finPass.rt.height !== target.height) finPass.rt.setSize(target.width, target.height);
      copy.map = target.texture; r.setRenderTarget(finPass.rt); r.render(sc2, cam);
      u.tCol.value = finPass.rt.texture; u.tDepth.value = game.sceneDepth; u.res.value.set(target.width, target.height); u.near.value = c.near; u.far.value = c.far;
      u.proj.value = target.height / (2 * Math.tan((c.fov * Math.PI) / 360)) / (c.zoom || 1); u.rad.value = finPass.rad; u.focus.value = finPass.focus;
      u.bounce.value = finPass.bounce; u.soft.value = finPass.soft; u.blur.value = finPass.blur;
      const ac = r.autoClear; r.autoClear = false; r.setRenderTarget(target); r.render(sc, cam); r.autoClear = ac;
    } });
  }
  // Relief: a height field of pores, grain and ridges, in the creature's own rest space so it stays put as it moves,
  // tilting the normal by how the height changes across the pixel (bump mapping from screen derivatives). Detail
  // finer than a pixel fades out instead of shimmering.
  const FRELIEF = `#ifndef REEF_FUR
if (uRelief > 0.0) {
  vec3 q = vMot / uRelSize; float w = (vn(q * 3.7 + 2.3) - 0.5) * 2.0;
  vec3 cells = q * 30.0 + vec3(w, w * 0.8, -w * 0.6); float fp = max(length(dFdx(cells)), length(dFdy(cells)));
  float grain = (vn(cells) - 0.5) * (1.0 - smoothstep(0.3, 1.0, fp)) + 0.25 * (vn(cells * 2.17 + 5.1) - 0.5) * (1.0 - smoothstep(0.15, 0.6, fp));
  float ph = dot(q, vec3(5.8, 2.3, -4.4)) + w * 0.9 + 0.25 * sin(q.y * 6.0 + w);
  float ridge = sin(6.2831853 * ph) * (1.0 - smoothstep(0.2, 0.66, fwidth(ph)));
  float h = uRelief * uRelSize * (mix(0.028, 0.008, uRidge) * grain + mix(0.002, 0.016, uRidge) * ridge);
  vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition), tx = cross(dpy, normal), ty = cross(normal, dpx);
  float det = dot(dpx, tx); vec3 sl = (tx * dFdx(h) + ty * dFdy(h)) * sign(det) / max(abs(det), 1e-10);
  normal = normalize(normal - sl / (1.0 + 0.45 * length(sl)));
}
#endif`;
  function hook(m, kind, U, segs) {   // kind: 'P' parts, 'B' body, 'F' fur; segs: follows a skeleton
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U);
      const defs = (kind !== 'P' ? '#define REEF_BODY\n' : '') + (kind === 'F' ? '#define REEF_FUR\n' : '') + (kind === 'R' ? '#define REEF_RUFFLE\n' : '') + (segs ? '#define REEF_SEGS\n' : '');
      s.vertexShader = defs + VHEAD + (kind !== 'P' ? s.vertexShader.replace('#include <begin_vertex>', VBODY) : s.vertexShader.replace('#include <project_vertex>', VPART));
      if (segs) s.vertexShader = s.vertexShader.replace('#include <defaultnormal_vertex>', `vec3 transformedNormal = objectNormal;
#ifdef USE_INSTANCING
mat3 im3 = mat3(instanceMatrix); transformedNormal /= vec3(dot(im3[0], im3[0]), dot(im3[1], im3[1]), dot(im3[2], im3[2])); transformedNormal = im3 * transformedNormal;
#endif
transformedNormal = normalMatrix * qrot(segAt(1.0), transformedNormal);
#ifdef FLIP_SIDED
transformedNormal = - transformedNormal;
#endif`);
      s.fragmentShader = defs + FHEAD + s.fragmentShader
        .replace('#include <color_fragment>', FCOLOUR)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + FRELIEF)
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= 1.0 - vDark; reflectedLight.indirectSpecular *= 1.0 - vDark; reflectedLight.directDiffuse *= 1.0 - 0.4 * vDark;   /* shade from what is close by */')
        .replace('#include <dithering_fragment>', m.isMeshBasicMaterial ? '#include <dithering_fragment>'
          : '{ float fr = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition))); gl_FragColor.rgb += diffuseColor.rgb * uWax * (0.3 + fr * fr * 1.4) + pow(diffuseColor.rgb, vec3(2.2)) * uSSS; if (uQ > 0.5) { vec3 Vv = normalize(vViewPosition); if (dot(vTan, vTan) > 0.01) { vec3 Tn = normalize(vTan), Hh = normalize(uKeyDir + Vv); float th = dot(Tn, Hh); gl_FragColor.rgb += pow(sqrt(max(0.0, 1.0 - th * th)), 40.0) * 0.16 * (0.35 + diffuseColor.rgb); }   /* strands shine along their length */ vec3 nn = normalize(normal), tc = pow(diffuseColor.rgb, vec3(0.6)) * exp(-vec3(1.4, 3.6, 8.0) * vThick * 1.6);   /* light through tissue: thin flesh lets more through, and red through more than blue */ float thK = pow(clamp(dot(Vv, -normalize(uKeyDir + nn * 0.35)), 0.0, 1.0), 3.0) * 1.3 + 0.3 * max(0.0, dot(-nn, uKeyDir)), thR = pow(clamp(dot(Vv, -normalize(uRimDir + nn * 0.35)), 0.0, 1.0), 2.5) * 1.6 + 0.25 * max(0.0, dot(-nn, uRimDir)); gl_FragColor.rgb += tc * (uKeyCol * thK + uRimCol * thR) * uTrans; } { vec3 Vf = normalize(vViewPosition), nf = normalize(normal); float fv = 1.0 - abs(dot(nf, Vf)); gl_FragColor.rgb = gl_FragColor.rgb * mix(1.0, 0.72 + 0.5 * fv, uFin.x) + diffuseColor.rgb * pow(fv, 2.0) * 0.7 * uFin.x; gl_FragColor.rgb += diffuseColor.rgb * uFin.w * (0.25 + fv * fv); if (uFin.y > 0.0) { float hu = fv * 1.6 + vn(vMot * 3.0) * 0.6; vec3 film = 0.5 + 0.5 * cos(6.2831853 * (hu + vec3(0.0, 0.33, 0.67))); gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * 0.55 + film * (0.25 + 0.75 * fv * fv), uFin.y * 0.85); } }   /* finishes: velvet darker facing and bright turning away, extra wax, soap film colours by angle */ vec3 c0 = gl_FragColor.rgb * 0.85, ac = clamp((c0 * (2.51 * c0 + 0.03)) / (c0 * (2.43 * c0 + 0.59) + 0.14), 0.0, 1.0); gl_FragColor.rgb = mix(gl_FragColor.rgb, ac, uStudio * 0.7); }\n#ifdef REEF_FUR\n{ float fs = 1.0 - abs(dot(normalize(vTan), normalize(vViewPosition))); gl_FragColor.rgb += mix(diffuseColor.rgb, uFurTip, 0.5) * pow(fs, 2.0) * 0.2 * uQ; }   /* velvet: brighter where it turns away */\n#endif\n#include <dithering_fragment>');
    };
    m.customProgramCacheKey = () => 'reef' + kind + m.type + (segs ? 'S' : '');
    return m;
  }
  // Studio light: a soft room (a grey box with a big soft light above and two at the sides) baked into an environment
  // map once, so Standard materials are lit all round like a photo studio
  let envTex = null;
  function studioEnv() {
    if (envTex) return envTex;
    const r = game.renderer, room = new T.Scene(), box = new T.Mesh(new T.BoxGeometry(10, 10, 10), new T.MeshBasicMaterial({ color: 0x2a2729, side: T.BackSide })); room.add(box);
    // a big warm softbox above and in front, a cool strip to one side, a dim one behind, warm light bouncing off the floor
    for (const [sx, sy, sz, x, y, z, c] of [[6, 0.2, 5, -1, 4.9, 1.5, [2.1, 1.95, 1.8]], [0.2, 5, 1.2, 4.9, 1, -1, [0.9, 1.1, 1.4]], [3, 2, 0.2, 1, 2, -4.9, [0.8, 0.6, 0.65]], [9, 0.2, 9, 0, -4.9, 0, [0.42, 0.3, 0.24]]]) {
      const m = new T.Mesh(new T.BoxGeometry(sx, sy, sz), new T.MeshBasicMaterial({ color: new T.Color(...c) })); m.position.set(x, y, z); room.add(m); }
    const pm = new T.PMREMGenerator(r); envTex = pm.fromScene(room, 0.04).texture; pm.dispose();
    return envTex;
  }
  let grad = null, gradN = 0;
  // the shadow pass draws the creature as moved by the same shader
  function depthMat(kind, U, segs) { return hook(new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }), kind, U, segs); }
  // Quality: AUTO is HIGH everywhere (a phone like the iPhone 16 Pro runs it). HIGH and ULTRA add shadows on itself, mottling,
  // strand highlights and light through thin edges; ULTRA bigger shadow maps
  const qLevel = () => { const q = v('reef.quality', 0); return q === 0 ? 2 : q; };
  KIT.REEF_Q = qLevel;
  const FINV = [null, [0, 0, 0, 0, 1, 0], [0, 0, 0, 0.45, 0.4, 0], [1, 0, 0, 0, 1, 0], [0, 0, 1, 0, 0.6, 0.55], [0, 0, 0, 0.1, 0.12, 0], [0, 1, 0, 0, 0.08, 0]];   // velvet, soap, rust, wax; roughness, metalness
  function material(col, vc, kind, U, segs, fin) {
    const F = FINV[fin || 0]; if (F) U = { ...U, uFin: { value: new T.Vector4(F[0], F[1], F[2], F[3]) } };   // its own finish; every other setting shared
    const sh = v('stage.shade', 0), base = { color: col, vertexColors: vc, side: T.DoubleSide };
    let m;
    if (sh === 1) m = new T.MeshBasicMaterial(base);
    else if (sh === 2) { const st = v('reef.studio', 0); m = new T.MeshStandardMaterial({ ...base, roughness: st > 0 ? 0.85 : 0.6, metalness: 0 }); if (st > 0) { m.envMap = studioEnv(); m.envMapIntensity = 0.6 * st; } }
    else { const n = v('stage.bands', 3); if (!grad || gradN !== n) { gradN = n; const d = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const g = Math.round(55 + (175 * i) / (n - 1)); d.set([g, g, g, 255], i * 4); }
      grad = new T.DataTexture(d, n, 1, T.RGBAFormat); grad.minFilter = grad.magFilter = T.NearestFilter; grad.generateMipmaps = false; grad.needsUpdate = true; }
      m = new T.MeshToonMaterial({ ...base, gradientMap: grad }); }
    if (F && m.isMeshStandardMaterial) { m.roughness = F[4]; m.metalness = F[5]; }
    m.userData.reefKind = kind; m.extensions = { derivatives: true };   // fur: to know when its strands are smaller than a pixel; all: relief   // fur: to know when its strands are smaller than a pixel
    return hook(m, kind, U, segs);
  }

  // a ruffle along each run of joined segments: samples along the spine, a ribbon standing out from the surface at
  // one or more angles round it, its edge rippling across the ribbon (the edge longer than the base: a frill)
  function ruffle(segs, where, W, waves, depth, lift, cIn, cOut, rnd, tag) {
    const runs = []; let cur = null;
    segs.forEach((s, i) => { if (s.a.distanceToSquared(s.b) < 1e-10) return; if (cur && cur[cur.length - 1].s.b.distanceToSquared(s.a) < 1e-8) cur.push({ s, i }); else { cur = [{ s, i }]; runs.push(cur); } });
    const e = Math.PI / 2 - Math.max(-0.6, Math.min(1.2, lift * 0.6));   // EDGES: Lift moves them up the sides
    const angles = where === 1 ? [0] : where === 2 ? [e, -e] : where === 3 ? [Math.PI] : [0, Math.PI / 2, Math.PI, -Math.PI / 2];
    const pos = [], col = [], anc = [], ord = [], sg = [], sb = [], rv = [], idx = [], balls = [], strips = []; const M = 8;
    const c = V(), Tg = V(), U = V(), Sd = V(), n = V(), out = V(), rn = V(), p = V(), cc = new T.Color();
    const lenOf = (run) => run.reduce((a, r) => a + r.s.a.distanceTo(r.s.b), 0), want = runs.reduce((a, run) => a + Math.min(700, lenOf(run) * waves * 14), 0) * angles.length * (M + 1);
    const thin = Math.min(1, (qLevel() >= 2 ? 50000 : 25000) / Math.max(1, want));   // a budget of points: big branching bodies get coarser frills
    // how far a point is from the skin of the body's other branches: a frill narrows where it would meet one
    const skinGap = (q, mine) => { let best = Infinity; for (let i = 0; i < segs.length; i++) { if (mine.has(i)) continue; const s = segs[i], ab = Tmp.subVectors(s.b, s.a), L2 = ab.lengthSq();
      const u = L2 > 1e-10 ? Math.max(0, Math.min(1, Tmp2.subVectors(q, s.a).dot(ab) / L2)) : 0; best = Math.min(best, Tmp2.copy(s.a).addScaledVector(ab, u).distanceTo(q) - (s.ra + (s.rb - s.ra) * u)); } return best; };
    const Tmp = V(), Tmp2 = V(), edge = V();
    for (const run of runs) {
      const len = lenOf(run); if (len < 1e-3) continue;
      const mine = new Set(run.map(r => r.i));
      const N = Math.max(12, Math.min(700, Math.round(len * waves * 14 * thin)));
      for (const ang of angles) {
        const phase = rnd() * 6.28, base0 = pos.length / 3; strips.push({ base0, N }); let ballAt = -1;
        let k = 0, acc = 0;
        for (let j = 0; j <= N; j++) {
          const sAt = (j / N) * len; while (k < run.length - 1 && acc + run[k].s.a.distanceTo(run[k].s.b) < sAt) { acc += run[k].s.a.distanceTo(run[k].s.b); k++; }
          const sg0 = run[k].s, L = sg0.a.distanceTo(sg0.b), f = Math.max(0, Math.min(1, (sAt - acc) / L));
          c.lerpVectors(sg0.a, sg0.b, f); Tg.subVectors(sg0.b, sg0.a).normalize();
          if (k + 1 < run.length && f > 0.5) { const nx = run[k + 1].s; Tg.lerp(V().subVectors(nx.b, nx.a).normalize(), (f - 0.5)).normalize(); }   // turns smoothly at the joints
          const r = sg0.ra + (sg0.rb - sg0.ra) * f, t = sg0.ta + (sg0.tb - sg0.ta) * f, u = j / N;
          U.set(0, 1, 0); if (Math.abs(Tg.y) > 0.95) U.set(0, 0, 1); U.addScaledVector(Tg, -U.dot(Tg)).normalize(); Sd.crossVectors(Tg, U).normalize();
          n.copy(U).multiplyScalar(Math.cos(ang)).addScaledVector(Sd, Math.sin(ang)).normalize();
          out.copy(n).addScaledVector(U, where === 2 ? 0.15 : 0).normalize(); rn.crossVectors(Tg, out).normalize();   // standing straight out of the surface
          const env = Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (u - 0.03) / 0.94)))), 0.45), scallop = 0.8 + 0.2 * Math.pow(Math.sin(sAt * waves * Math.PI + phase * 0.5), 2), w0 = W * env * scallop * (0.85 + 0.3 * Math.sin(u * 13 + phase));   // rounded lobes along its edge
          edge.copy(c).addScaledVector(n, r * 0.9).addScaledVector(out, w0); const g1 = skinGap(edge, mine), g2 = skinGap(edge.copy(c).addScaledVector(n, r * 0.9).addScaledVector(out, w0 * 0.5), mine);
          const clear = Math.max(0, Math.min(1, Math.min(g1, g2) / (W * 0.6 + 1e-6))), w = w0 * clear * clear * (3 - 2 * clear);   // fades out where it would run into another branch, so frills never cross
          if (sAt - ballAt > W * 0.5) { ballAt = sAt; balls.push({ c: c.clone().addScaledVector(n, r * 0.9).addScaledVector(out, w * 0.45), r: w * 0.42 + 1e-4, tag }); }   // stand-ins for shading what's near it
          for (let m = 0; m <= M; m++) {
            const vv = m / M, ph = sAt * waves * Math.PI * 2 + phase + Math.sin(sAt * 3.1) * 1.3 + Math.sin(sAt * 7.7 + phase) * 0.7,
              wave = (Math.sin(ph) + 0.3 * vv * vv * Math.sin(ph * 2.03 + 1.1)) * (0.75 + 0.4 * Math.sin(sAt * 2.3 + phase * 1.7));   // folds of uneven size, crinkling more at the edge
            const amp = depth * Math.min(w, 0.5 / waves) * Math.pow(vv, 1.3);   // never deeper than the folds are wide: soft, not spiky
            p.copy(c).addScaledVector(n, r * 0.9).addScaledVector(out, w * vv * (1 - 0.12 * Math.abs(wave) * vv)).addScaledVector(rn, wave * amp);
            pos.push(p.x, p.y, p.z);
            const shade = (0.62 + 0.38 * vv) * (0.86 + 0.14 * wave * vv);   // darker at its root and in its folds
            cc.copy(cIn).lerp(cOut, Math.min(1, Math.max(0, (vv - 0.25) / 0.65))).multiplyScalar(shade); col.push(cc.r, cc.g, cc.b);
            anc.push(c.x, c.y, c.z); ord.push(t); sg.push(run[k].i); rv.push(vv);
            if (f > 0.5 && k + 1 < run.length) sb.push(run[k + 1].i, f - 0.5); else if (f < 0.5 && k > 0) sb.push(run[k - 1].i, 0.5 - f); else sb.push(0, 0);
          }
        }
        for (let j = 0; j < N; j++) for (let m = 0; m < M; m++) { const a = base0 + j * (M + 1) + m, b = a + M + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
      }
    }
    if (!pos.length) return null;
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.setAttribute('aAnchor', new T.Float32BufferAttribute(anc, 3)); g.setAttribute('aOrder', new T.Float32BufferAttribute(ord, 1)); g.setAttribute('aSeg', new T.Float32BufferAttribute(sg, 1)); g.setAttribute('aRuf', new T.Float32BufferAttribute(rv, 1)); g.setAttribute('aSegB', new T.Float32BufferAttribute(sb, 2));
    g.setIndex(idx); g.computeVertexNormals(); g.userData.balls = balls; g.userData.strips = strips; g.userData.M = M; return g;
  }

  // Skin: one seamless surface over the whole body instead of a tube per segment and a ball at each joint. Each
  // segment is a capsule (its radius running from one end to the other); their distance fields are joined with a
  // smooth minimum, so branches melt into each other with a soft web the size of Skin, then the surface where the
  // field crosses zero is meshed (surface nets: a point in each grid cell the surface passes through, joined to its
  // neighbours). Each point keeps the segment nearest it (and the next nearest near a joint, for moving with the
  // skeleton), the point on that segment's axis it grows from, and when it grows.
  function skin(segs, blend) {
    const caps = segs.filter(s => s.ra > 1e-4 || s.rb > 1e-4); if (!caps.length) return null;
    const rs = segs.map(s => (s.ra + s.rb) / 2).sort((x, y) => x - y), rMed = rs[rs.length >> 1], rMin = Math.max(rs[0], rMed * 0.25), k = Math.max(1e-4, blend * rMed);
    const lo = V(Infinity, Infinity, Infinity), hi = V(-Infinity, -Infinity, -Infinity);
    for (const s of segs) { const r = Math.max(s.ra, s.rb) + k; lo.min(V(s.a.x - r, s.a.y - r, s.a.z - r)).min(V(s.b.x - r, s.b.y - r, s.b.z - r)); hi.max(V(s.a.x + r, s.a.y + r, s.a.z + r)).max(V(s.b.x + r, s.b.y + r, s.b.z + r)); }
    const ext = hi.clone().sub(lo), maxN = qLevel() >= 2 ? 150 : 96, h = Math.max(Math.min(rMin * 0.55, Math.max(ext.x, ext.y, ext.z) / 56), Math.max(ext.x, ext.y, ext.z) / maxN)   // fine enough for the thinnest part, and never fewer than 56 cells across;
    lo.subScalar(h * 2); const nx = Math.ceil(ext.x / h) + 5, ny = Math.ceil(ext.y / h) + 5, nz = Math.ceil(ext.z / h) + 5, NN = nx * ny * nz;
    const F = new Float32Array(NN).fill(1e9), B1 = new Int32Array(NN).fill(-1), B2 = new Int32Array(NN).fill(-1), D1 = new Float32Array(NN).fill(1e9), D2 = new Float32Array(NN).fill(1e9);
    const id = (i, j, l) => i + nx * (j + ny * l);
    segs.forEach((s, si) => {
      const ax = s.a.x, ay = s.a.y, az = s.a.z, bx = s.b.x - ax, by = s.b.y - ay, bz = s.b.z - az, L2 = bx * bx + by * by + bz * bz, R = Math.max(s.ra, s.rb) + k + 2 * h;
      const i0 = Math.max(0, Math.floor((Math.min(ax, ax + bx) - R - lo.x) / h)), i1 = Math.min(nx - 1, Math.ceil((Math.max(ax, ax + bx) + R - lo.x) / h));
      const j0 = Math.max(0, Math.floor((Math.min(ay, ay + by) - R - lo.y) / h)), j1 = Math.min(ny - 1, Math.ceil((Math.max(ay, ay + by) + R - lo.y) / h));
      const l0 = Math.max(0, Math.floor((Math.min(az, az + bz) - R - lo.z) / h)), l1 = Math.min(nz - 1, Math.ceil((Math.max(az, az + bz) + R - lo.z) / h));
      for (let l = l0; l <= l1; l++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = lo.x + i * h - ax, py = lo.y + j * h - ay, pz = lo.z + l * h - az;
        const u = L2 > 1e-12 ? Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / L2)) : 0, qx = px - bx * u, qy = py - by * u, qz = pz - bz * u;
        const d = Math.sqrt(qx * qx + qy * qy + qz * qz) - (s.ra + (s.rb - s.ra) * u), c = id(i, j, l), f = F[c];
        const g = Math.max(k - Math.abs(f - d), 0) / k; F[c] = Math.min(f, d) - g * g * k * 0.25;   // smooth minimum
        if (d < D1[c]) { D2[c] = D1[c]; B2[c] = B1[c]; D1[c] = d; B1[c] = si; } else if (d < D2[c]) { D2[c] = d; B2[c] = si; }
      }
    });
    // a point in each cell the surface crosses: the average of where it crosses the cell's edges
    const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], O = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
    const vIdx = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1), cid = (i, j, l) => i + (nx - 1) * (j + (ny - 1) * l);
    const pos = [], cellOf = [], fv = new Float32Array(8);
    for (let l = 0; l < nz - 1; l++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let inside = 0; for (let c = 0; c < 8; c++) { fv[c] = F[id(i + O[c][0], j + O[c][1], l + O[c][2])]; if (fv[c] < 0) inside++; }
      if (inside === 0 || inside === 8) continue;
      let sx = 0, sy = 0, sz = 0, n = 0;
      for (const [e0, e1] of E) { const f0 = fv[e0], f1 = fv[e1]; if ((f0 < 0) === (f1 < 0)) continue; const t = f0 / (f0 - f1);
        sx += O[e0][0] + (O[e1][0] - O[e0][0]) * t; sy += O[e0][1] + (O[e1][1] - O[e0][1]) * t; sz += O[e0][2] + (O[e1][2] - O[e0][2]) * t; n++; }
      vIdx[cid(i, j, l)] = pos.length / 3; pos.push(lo.x + (i + sx / n) * h, lo.y + (j + sy / n) * h, lo.z + (l + sz / n) * h); cellOf.push(id(i, j, l));
    }
    // a quad across each grid edge the surface crosses, joining the four cells round it
    const idx = [];
    const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, d, c, a, c, b); else idx.push(a, b, c, a, c, d); };
    for (let l = 1; l < nz - 1; l++) for (let j = 1; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const f0 = F[id(i, j, l)], f1 = F[id(i + 1, j, l)]; if ((f0 < 0) !== (f1 < 0)) quad(vIdx[cid(i, j - 1, l - 1)], vIdx[cid(i, j, l - 1)], vIdx[cid(i, j, l)], vIdx[cid(i, j - 1, l)], f0 < 0); }
    for (let l = 1; l < nz - 1; l++) for (let j = 0; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const f0 = F[id(i, j, l)], f1 = F[id(i, j + 1, l)]; if ((f0 < 0) !== (f1 < 0)) quad(vIdx[cid(i - 1, j, l - 1)], vIdx[cid(i - 1, j, l)], vIdx[cid(i, j, l)], vIdx[cid(i, j, l - 1)], f0 < 0); }
    for (let l = 0; l < nz - 1; l++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const f0 = F[id(i, j, l)], f1 = F[id(i, j, l + 1)]; if ((f0 < 0) !== (f1 < 0)) quad(vIdx[cid(i - 1, j - 1, l)], vIdx[cid(i, j - 1, l)], vIdx[cid(i, j, l)], vIdx[cid(i - 1, j, l)], f0 < 0); }
    const nv = pos.length / 3; if (!nv || !idx.length) return null;
    // per point: smooth normal from the field, the segment(s) it belongs to, its anchor and order
    const th = new Float32Array(nv), nor = new Float32Array(nv * 3), anc = new Float32Array(nv * 3), ord = new Float32Array(nv), sg = new Float32Array(nv), sb = new Float32Array(nv * 2), col = new Float32Array(nv * 3).fill(1);
    const fAt = (x, y, z) => { const gx = Math.max(0, Math.min(nx - 1.001, (x - lo.x) / h)), gy = Math.max(0, Math.min(ny - 1.001, (y - lo.y) / h)), gz = Math.max(0, Math.min(nz - 1.001, (z - lo.z) / h));
      const i = Math.floor(gx), j = Math.floor(gy), l = Math.floor(gz), fx = gx - i, fy = gy - j, fz = gz - l, g = (a, b, c) => { const f = F[id(i + a, j + b, l + c)]; return f > 1e8 ? h * 3 : f; };
      return ((g(0, 0, 0) * (1 - fx) + g(1, 0, 0) * fx) * (1 - fy) + (g(0, 1, 0) * (1 - fx) + g(1, 1, 0) * fx) * fy) * (1 - fz) + ((g(0, 0, 1) * (1 - fx) + g(1, 0, 1) * fx) * (1 - fy) + (g(0, 1, 1) * (1 - fx) + g(1, 1, 1) * fx) * fy) * fz; };
    for (let v = 0; v < nv; v++) {
      const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], e = h * 0.5;
      let gx = fAt(x + e, y, z) - fAt(x - e, y, z), gy = fAt(x, y + e, z) - fAt(x, y - e, z), gz = fAt(x, y, z + e) - fAt(x, y, z - e); const gl = Math.hypot(gx, gy, gz) || 1;
      nor[v * 3] = gx / gl; nor[v * 3 + 1] = gy / gl; nor[v * 3 + 2] = gz / gl;
      const c = cellOf[v], s1 = Math.max(0, B1[c]), s = segs[s1], abx = s.b.x - s.a.x, aby = s.b.y - s.a.y, abz = s.b.z - s.a.z, L2 = abx * abx + aby * aby + abz * abz;
      const u = L2 > 1e-12 ? Math.max(0, Math.min(1, ((x - s.a.x) * abx + (y - s.a.y) * aby + (z - s.a.z) * abz) / L2)) : 0;
      anc[v * 3] = s.a.x + abx * u; anc[v * 3 + 1] = s.a.y + aby * u; anc[v * 3 + 2] = s.a.z + abz * u; ord[v] = s.ta + (s.tb - s.ta) * u; sg[v] = s1;
      if (B2[c] >= 0) { const w = Math.max(0, Math.min(0.5, 0.5 - (D2[c] - D1[c]) / (2 * k + 2 * h))); sb[v * 2] = B2[c]; sb[v * 2 + 1] = w;
        if (w > 0) { const s2 = segs[B2[c]], bx = s2.b.x - s2.a.x, by = s2.b.y - s2.a.y, bz = s2.b.z - s2.a.z, M2 = bx * bx + by * by + bz * bz, u2 = M2 > 1e-12 ? Math.max(0, Math.min(1, ((x - s2.a.x) * bx + (y - s2.a.y) * by + (z - s2.a.z) * bz) / M2)) : 0;
          anc[v * 3] += (s2.a.x + bx * u2 - anc[v * 3]) * w; anc[v * 3 + 1] += (s2.a.y + by * u2 - anc[v * 3 + 1]) * w; anc[v * 3 + 2] += (s2.a.z + bz * u2 - anc[v * 3 + 2]) * w;
          ord[v] += (s2.ta + (s2.tb - s2.ta) * u2 - ord[v]) * w; } }   // where two segments meet, its anchor and order blended between them: no seam when it moves
      let t = h * 0.5; const tMax = rMed * 6; while (t < tMax && fAt(x - nor[v * 3] * t, y - nor[v * 3 + 1] * t, z - nor[v * 3 + 2] * t) < 0) t += h * 0.5;   // how much flesh behind it, straight in
      th[v] = t / (2 * rMed);
    }
    for (let t = 0; t < idx.length; t += 3) {   // faces turned outward, by the field's normal
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], wx = pos[c] - pos[a], wy = pos[c + 1] - pos[a + 1], wz = pos[c + 2] - pos[a + 2];
      if ((uy * wz - uz * wy) * nor[a] + (uz * wx - ux * wz) * nor[a + 1] + (ux * wy - uy * wx) * nor[a + 2] < 0) { const q = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = q; }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
    g.setAttribute('aAnchor', new T.BufferAttribute(anc, 3)); g.setAttribute('aOrder', new T.BufferAttribute(ord, 1)); g.setAttribute('aSeg', new T.BufferAttribute(sg, 1)); g.setAttribute('aSegB', new T.BufferAttribute(sb, 2)); g.setAttribute('aThick', new T.BufferAttribute(th, 1));
    g.setIndex(nv > 65535 ? new T.Uint32BufferAttribute(idx, 1) : new T.Uint16BufferAttribute(idx, 1)); return g;
  }
  // the trunk's bell: a hollow flaring cup on the neck's end, its wall ribbed and thick (an outer and an inner face
  // joined round the rim), a fringe of rods round its rim, lighter inside
  function bellGeo(s, si) {
    const b = s.bell, base = s.b.clone(), ax = s.b.clone().sub(s.a).normalize(), side = V().crossVectors(ax, Math.abs(ax.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0)).normalize(), side2 = V().crossVectors(ax, side);
    const NA = 48, NH = 14, th = b.R * 0.06, pos = [], col = [], anc = [], ord = [], idx = [], sg = [], thk = [];
    const at = (h, a, inner) => { const u = h / NH, r = s.rb + (b.R - s.rb) * Math.pow(u, 1.6), rib = 1 + 0.07 * Math.cos(a * b.ribs) * u, rr = r * rib - (inner ? th : 0);
      return base.clone().addScaledVector(ax, u * b.H).addScaledVector(side, Math.cos(a) * rr).addScaledVector(side2, Math.sin(a) * rr); };
    const add = (p, c, u) => { pos.push(p.x, p.y, p.z); col.push(c, c, c); const a = base.clone().addScaledVector(ax, u * b.H); anc.push(a.x, a.y, a.z); ord.push(0.75 + 0.25 * u); sg.push(si); thk.push(0.15); };
    for (const inner of [false, true]) { const o = pos.length / 3;
      for (let h = 0; h <= NH; h++) for (let i = 0; i <= NA; i++) add(at(h, (i / NA) * Math.PI * 2, inner), inner ? 1.15 : 0.95 - 0.1 * Math.cos(i / NA * Math.PI * 2 * b.ribs) ** 2, h / NH);
      for (let h = 0; h < NH; h++) for (let i = 0; i < NA; i++) { const a = o + h * (NA + 1) + i, c = a + NA + 1; if (inner) idx.push(a, a + 1, c, c, a + 1, c + 1); else idx.push(a, c, a + 1, c, c + 1, a + 1); } }
    const ring = NH * (NA + 1), inn = (NH + 1) * (NA + 1);   // the rim, rolled over between the two faces
    for (let i = 0; i < NA; i++) { const a = ring + i, c = inn + ring + i; idx.push(a, a + 1, c, c, a + 1, c + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.setAttribute('aAnchor', new T.Float32BufferAttribute(anc, 3)); g.setAttribute('aOrder', new T.Float32BufferAttribute(ord, 1)); g.setAttribute('aSeg', new T.Float32BufferAttribute(sg, 1)); g.setAttribute('aThick', new T.Float32BufferAttribute(thk, 1));
    g.setIndex(idx); g.computeVertexNormals();
    // a fringe of rods round the rim, leaning out
    const rods = [], n = 26;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, p = at(NH, a, false), out = p.clone().sub(base.clone().addScaledVector(ax, b.H)).normalize(), d = out.multiplyScalar(0.8).addScaledVector(ax, 0.6).normalize();
      const L = b.R * 0.55, c = new T.CylinderGeometry(b.R * 0.035, b.R * 0.05, L, 5, 1, false).translate(0, L / 2, 0); c.applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d))); c.translate(p.x, p.y, p.z);
      const m = c.attributes.position.count; c.setAttribute('color', new T.Float32BufferAttribute(new Array(m * 3).fill(1.25), 3)); const an = []; for (let k = 0; k < m; k++) an.push(p.x, p.y, p.z);
      c.setAttribute('aAnchor', new T.Float32BufferAttribute(an, 3)); c.setAttribute('aOrder', new T.Float32BufferAttribute(new Array(m).fill(1), 1)); c.setAttribute('aSeg', new T.Float32BufferAttribute(new Array(m).fill(si), 1)); c.setAttribute('aThick', new T.Float32BufferAttribute(new Array(m).fill(0.1), 1));
      rods.push(c); }
    // joined keeping every attribute (merge() keeps only position and normal)
    const list = [g, ...rods], names = ['position', 'normal', 'color', 'aAnchor', 'aOrder', 'aSeg', 'aThick'], out = new T.BufferGeometry(), idx2 = []; let ov = 0;
    for (const nm of names) { const sz = g.attributes[nm].itemSize, arr = new Float32Array(list.reduce((t, q) => t + q.attributes.position.count, 0) * sz); let o = 0; for (const q of list) { arr.set(q.attributes[nm].array, o); o += q.attributes[nm].array.length; } out.setAttribute(nm, new T.BufferAttribute(arr, sz)); }
    for (const q of list) { const n = q.attributes.position.count; if (q.index) for (const i of q.index.array) idx2.push(i + ov); else for (let i = 0; i < n; i++) idx2.push(i + ov); ov += n; }
    out.setIndex(idx2); list.forEach(q => q.dispose()); return out;
  }
  // a frill given thickness: the sheet twice, pushed apart along its normal, joined round its edge by a rounded lip
  function thicken(g, th) {
    const P = g.attributes.position, Nn = g.attributes.normal, n = P.count, { strips, M } = g.userData;
    const edges = []; for (const st of strips) for (let j = 0; j <= st.N; j++) edges.push(st.base0 + j * (M + 1) + M);
    const total = n * 2 + edges.length, out = {};
    for (const k of Object.keys(g.attributes)) { if (k === 'normal') continue; const a = g.attributes[k], sz = a.itemSize, arr = new Float32Array(total * sz);
      arr.set(a.array, 0); arr.set(a.array, n * sz); edges.forEach((e, i) => { for (let c = 0; c < sz; c++) arr[(n * 2 + i) * sz + c] = a.array[e * sz + c]; }); out[k] = arr; }
    const pp = out.position, d = V();
    for (let i = 0; i < n; i++) { const vv = g.attributes.aRuf.array[i], t = th * (1 - 0.35 * vv);
      for (let c = 0; c < 3; c++) { const nv = Nn.array[i * 3 + c] * t; pp[i * 3 + c] += nv; pp[(n + i) * 3 + c] -= nv; } }
    edges.forEach((e, i) => { d.set(P.getX(e) - P.getX(e - 1), P.getY(e) - P.getY(e - 1), P.getZ(e) - P.getZ(e - 1)).normalize().multiplyScalar(th * 0.9);
      pp[(n * 2 + i) * 3] += d.x; pp[(n * 2 + i) * 3 + 1] += d.y; pp[(n * 2 + i) * 3 + 2] += d.z; });
    const src = g.index.array, idx = Array.from(src);
    for (let i = 0; i < src.length; i += 3) idx.push(src[i] + n, src[i + 2] + n, src[i + 1] + n);   // the back sheet, facing the other way
    let ei = 0; for (const st of strips) { for (let j = 0; j < st.N; j++) { const a = edges[ei + j], b = edges[ei + j + 1], ra = n * 2 + ei + j, rb = ra + 1;
      idx.push(a, ra, b, b, ra, rb, ra, a + n, rb, rb, a + n, b + n); } ei += st.N + 1; }
    const h = new T.BufferGeometry(); for (const k of Object.keys(out)) h.setAttribute(k, new T.Float32BufferAttribute(out[k], g.attributes[k].itemSize));
    h.setIndex(idx); h.computeVertexNormals(); h.userData = g.userData; g.dispose(); return h;
  }
  // soft shadow from what's close by (ambient occlusion), baked into vertex colours: each nearby thing a ball (or a
  // capsule for a body segment) darkening a point by how much of the sky above it it hides; own segment skipped
  // the stand-ins sorted into a grid by where they reach, so each point looks only at those close by
  function occGrid(list) {
    const reach = list.map(o => o.a ? { c: o.a.clone().add(o.b).multiplyScalar(0.5), R: o.a.distanceTo(o.b) / 2 + 4 * Math.max(o.ra, o.rb) } : { c: o.c, R: 4 * o.r });
    const sizes = reach.map(x => x.R).sort((x, y) => x - y), h = Math.max(1e-3, sizes[Math.floor(sizes.length / 2)] || 1, (sizes[sizes.length - 1] || 1) / 5), cells = new Map();
    reach.forEach((x, i) => { const lo = [x.c.x - x.R, x.c.y - x.R, x.c.z - x.R].map(v => Math.floor(v / h)), hi = [x.c.x + x.R, x.c.y + x.R, x.c.z + x.R].map(v => Math.floor(v / h));
      for (let X = lo[0]; X <= hi[0]; X++) for (let Y = lo[1]; Y <= hi[1]; Y++) for (let Z = lo[2]; Z <= hi[2]; Z++) { const k = X + ',' + Y + ',' + Z; let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(list[i]); } });
    const none = []; return { near: (p) => cells.get(Math.floor(p.x / h) + ',' + Math.floor(p.y / h) + ',' + Math.floor(p.z / h)) || none };
  }
  function occlusion(p, nx, ny, nz, grid, skipSeg, skipTag, both) {
    let sum = 0;
    for (const o of grid.near(p)) {
      let cx, cy, cz, r;
      if (o.a) { if (o.seg === skipSeg) continue; const abx = o.b.x - o.a.x, aby = o.b.y - o.a.y, abz = o.b.z - o.a.z, L2 = abx * abx + aby * aby + abz * abz;
        const u = L2 > 1e-10 ? Math.max(0, Math.min(1, ((p.x - o.a.x) * abx + (p.y - o.a.y) * aby + (p.z - o.a.z) * abz) / L2)) : 0;
        cx = o.a.x + abx * u; cy = o.a.y + aby * u; cz = o.a.z + abz * u; r = o.ra + (o.rb - o.ra) * u; }
      else { if (o.tag === skipTag) continue; cx = o.c.x; cy = o.c.y; cz = o.c.z; r = o.r; }
      const dx = cx - p.x, dy = cy - p.y, dz = cz - p.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > r * r * 16 || d2 < 1e-8) continue;
      let cs = (dx * nx + dy * ny + dz * nz) / Math.sqrt(d2); if (both) cs = Math.abs(cs); if (cs <= 0) continue;
      sum += Math.min(1, (r * r) / d2) * cs;
    }
    return Math.min(0.75, sum * 0.6);   // how dark: 0 open, 0.75 deep in a crease
  }
  function bakeAO(g, grid, skipTag, both) {
    const P = g.attributes.position, Nn = g.attributes.normal, S = g.attributes.aSeg, p = V(), dk = new Float32Array(P.count);
    for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); dk[i] = occlusion(p, Nn.getX(i), Nn.getY(i), Nn.getZ(i), grid, S ? S.getX(i) : -1, skipTag, both) * (both ? 0.6 : 1); }
    g.setAttribute('aDark', new T.BufferAttribute(dk, 1));
  }

  // ---------------------------------------------------------------- the creature
  KIT.reef = (scene, opts = {}) => {
    const R = { group: new T.Group(), segs: [], grow: 1, growT: 0, radius: 2, spec: opts.spec || null, physics: !!opts.physics };
    const U = makeU(); R.U = U;
    const mat = (col, vc, kind, fin) => material(col, vc, kind, U, R.physics, fin);
    scene.add(R.group);
    // the studio backdrop: a big sphere, light above and darker below
    const backGeo = new T.SphereGeometry(60, 24, 16), backCol = new Float32Array(backGeo.attributes.position.count * 3);
    backGeo.setAttribute('color', new T.BufferAttribute(backCol, 3));
    const back = new T.Mesh(backGeo, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, depthWrite: false, fog: false }));
    back.renderOrder = -10; if (opts.backdrop !== false) scene.add(back);
    let backAt = -1;
    function backdrop() {
      if (opts.backdrop === false) return;
      const b = v('reef.backdrop', 0); if (b === backAt) return; backAt = b; back.visible = b !== 3; if (b === 3) return;
      const top = new T.Color(BACKS[b][1]), bot = new T.Color(BACKS[b][2]), p = backGeo.attributes.position, c = new T.Color();
      for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 60, k = Math.max(0, Math.min(1, 0.45 + y * 0.7)); c.copy(bot).lerp(top, k * k * (3 - 2 * k)); backCol.set([c.r, c.g, c.b], i * 3); }
      backGeo.attributes.color.needsUpdate = true;
    }
    let meshes = [], shadeAt = '';
    const clear = () => { for (const m of meshes) { R.group.remove(m); m.geometry.dispose(); m.material.dispose(); } meshes = []; };
    const keep = (m) => {
      m.frustumCulled = false; R.group.add(m); meshes.push(m);
      const kind = m.material.userData.reefKind;
      if (qLevel() >= 2 && kind && !m.material.isMeshBasicMaterial) { m.receiveShadow = true; m.castShadow = kind !== 'F'; if (m.castShadow) m.customDepthMaterial = depthMat(kind, U, R.physics); }
      return m;
    };

    R.build = () => { const was = SPEC; SPEC = R.spec; try { build(); } finally { SPEC = was; } };
    function build() {
      clear(); backdrop(); R.focusP = null;
      if (qLevel() >= 2) { const rr = game.renderer; if (!rr.shadowMap.enabled) { rr.shadowMap.enabled = true; rr.shadowMap.type = T.PCFSoftShadowMap; } }   // soft shadows
      const rnd = rngOf(v('reef.seed', 1) * 7919 + 13), segs = body(rnd); R.segs = segs;
      const pal = PALS[v('reef.palette', 0)], kind = v('reef.body', 0);
      // how the body moves, by its kind
      U.uRooted.value = kind === 1 || kind === 2 || kind === 4 ? 1 : 0; U.uBendK.value = [6, 2, 2, 2.5, 4][kind] || 3; R.coat = [];
      { // which way it swims: head first for a worm, a chain, a club; along a sheet; otherwise up
        const last = segs[segs.length - 1], balls = segs.filter(q => q.a === q.b), ax = V(0, 1, 0), up = V(0, 1, 0);
        if (kind === 0 && last) ax.copy(segs[0].a).sub(last.b); else if (kind === 6 && balls.length > 1) ax.copy(balls[0].a).sub(balls[balls.length - 1].a);
        else if (kind === 8 && balls.length) ax.copy(balls[balls.length - 1].a).sub(segs[0].a); else if (kind === 10) { ax.set(1, 0, 0); } else if (kind === 2) up.set(0, 0, 1);
        if (ax.lengthSq() < 1e-8) ax.set(0, 1, 0); ax.normalize(); const side = V().crossVectors(ax, Math.abs(ax.y) > 0.9 ? V(0, 0, 1) : V(0, 1, 0)).normalize();
        U.uGaitAx.value.copy(ax); U.uGaitSide.value.copy(side); U.uGaitUp.value.copy(up); U.uGaitC.value.set(0, 0, 0); U.uGaitS.value = v('reef.size', 1); R.gaitKind = kind;
      }
      // ---- the body: a tube per segment and a ball at each end, with what it grows from (anchor) and when (order)
      const pieces = [], rr = segs.map(q => (q.ra + q.rb) / 2).sort((a, b) => a - b)[segs.length >> 1] || 1;
      const add = (g, anchor, orderOf, si) => {
        const p = g.attributes.position, an = new Float32Array(p.count * 3), or = new Float32Array(p.count), col = new Float32Array(p.count * 3).fill(1), sg = new Float32Array(p.count).fill(si);
        for (let i = 0; i < p.count; i++) { an.set([anchor.x, anchor.y, anchor.z], i * 3); or[i] = orderOf(i); }
        g.setAttribute('aThick', new T.BufferAttribute(new Float32Array(p.count).fill((segs[si].ra + segs[si].rb) / (2 * rr)), 1));
        g.setAttribute('aSeg', new T.BufferAttribute(sg, 1));
        g.setAttribute('aAnchor', new T.BufferAttribute(an, 3)); g.setAttribute('aOrder', new T.BufferAttribute(or, 1)); g.setAttribute('color', new T.BufferAttribute(col, 3));
        pieces.push(g);
      };
      const up = V(0, 1, 0), q = new T.Quaternion();
      segs.forEach((s, si) => {
        const L = s.a.distanceTo(s.b);
        if (L > 1e-5) {
          const g = new T.CylinderGeometry(s.rb, s.ra, L, 12, 2, true);   // CylinderGeometry: top is +y
          q.setFromUnitVectors(up, s.b.clone().sub(s.a).normalize());
          const top = []; for (let i = 0; i < g.attributes.position.count; i++) top.push(g.attributes.position.getY(i) / L + 0.5);
          g.translate(0, L / 2, 0).applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(q)).translate(s.a.x, s.a.y, s.a.z);
          add(g, s.a, (i) => s.ta + (s.tb - s.ta) * top[i], si);
        }
        for (const [c, r, t, end] of [[s.a, s.ra, s.ta, 0], [s.b, s.rb, s.tb, 1]]) { if (L <= 1e-5 && end) continue; add(new T.SphereGeometry(r, 12, 9).translate(c.x, c.y, c.z), s.a, () => t, si); }
      });
      // ---- ruffles, made first so the body can be shaded where they stand on it
      const S = v('reef.size', 1), slots = [pal[1], pal[2], pal[3], pal[4], pal[5]], rufs = [];
      ['ruf', 'ruf2', 'ruf3'].forEach((pre, ti) => {
        const where = v('reef.' + pre, 0); if (!where) return;
        const g = ruffle(segs, where, v('reef.' + pre + 'Width', 0.25) * S, v('reef.' + pre + 'Waves', 6) / S, v('reef.' + pre + 'Depth', 0.35), v('reef.' + pre + 'Lift', 0.3),
          new T.Color(slots[v('reef.' + pre + 'In', 4)]), new T.Color(slots[v('reef.' + pre + 'Out', 3)]), rnd, ti);
        if (g) rufs.push({ g, ti, W: v('reef.' + pre + 'Width', 0.25) * S });
      });
      const ao = qLevel() >= 2, occ = segs.map((s, si) => ({ a: s.a, b: s.b, ra: s.ra, rb: s.rb, seg: si })); for (const r of rufs) occ.push(...r.g.userData.balls);
      const occG = ao ? occGrid(occ) : null;
      const skinB = v('reef.skin', 0.6), sk = skinB > 0 ? skin(segs, skinB) : null;
      const bg = sk || merge(pieces); if (!sk) for (const k of ['aAnchor', 'aOrder', 'color', 'aSeg', 'aThick']) { let n = 0; const size = k === 'aOrder' || k === 'aSeg' || k === 'aThick' ? 1 : 3, arr = new Float32Array(bg.attributes.position.count * size); for (const g of pieces) { arr.set(g.attributes[k].array, n); n += g.attributes[k].array.length; } bg.setAttribute(k, new T.BufferAttribute(arr, size)); }
      pieces.forEach(g => g.dispose());
      if (ao) bakeAO(bg, occG, -1, false);
      keep(new T.Mesh(bg, mat(new T.Color(pal[1]), false, 'B', v('reef.bodyFin', 0))));
      { const bi = segs.findIndex(q => q.bell); if (bi >= 0) keep(new T.Mesh(bellGeo(segs[bi], bi), mat(new T.Color(pal[2]).lerp(new T.Color(pal[1]), 0.4), true, 'B', v('reef.bodyFin', 0)))); }
      // ---- fur: the body again, several times, each a little further out, each keeping fewer strands
      const fur = v('reef.fur', 0);
      if (fur > 0) {
        const n = Math.min(qLevel() >= 2 ? 32 : 12, Math.round(v('reef.furLayers', 8))), fg = bg.clone(), sh = new Float32Array(n);
        for (let i = 0; i < n; i++) sh[i] = (i + 1) / n;
        fg.setAttribute('aShell', new T.InstancedBufferAttribute(sh, 1));
        const im = new T.InstancedMesh(fg, mat(new T.Color(pal[1]), false, 'F'), n);
        const id = new T.Matrix4(); for (let i = 0; i < n; i++) im.setMatrixAt(i, id);
        keep(im);
      }
      U.uFur.value = fur * 0.12 * S; U.uFurD.value = (55 / S) * v('reef.furFine', 1); U.uFurTip.value.set(pal[3]);
      // ---- ruffles: a continuous frilled ribbon along the body (a ridge, both edges, the belly or all round),
      // rippling more toward its edge, coloured from its base to its edge, fluttering in the shader
      for (const r of rufs) { let g = r.g; if (ao) { bakeAO(g, occG, r.ti, true); g = thicken(g, r.W * 0.045); } keep(new T.Mesh(g, mat(new T.Color(1, 1, 1), true, 'R'))); }

      // ---- the parts: up to three layers, each scattered over its own zone of the surface by area
      const area = segs.map(s => { const L = s.a.distanceTo(s.b), r = (s.ra + s.rb) / 2; return 2 * Math.PI * r * L + 2 * Math.PI * (s.ra * s.ra + s.rb * s.rb) * (L < 1e-5 ? 1 : 0.5); });
      const tot = area.reduce((a, b) => a + b, 0), cum = []; let acc = 0; for (const a of area) cum.push((acc += a) / tot);
      const inside = (p, skip) => { for (let j = 0; j < segs.length; j++) { if (j === skip) continue; const s = segs[j], ab = s.b.clone().sub(s.a), L2 = ab.lengthSq();
        const u = L2 > 1e-10 ? Math.max(0, Math.min(1, p.clone().sub(s.a).dot(ab) / L2)) : 0; const r = s.ra + (s.rb - s.ra) * u; if (p.distanceToSquared(s.a.clone().addScaledVector(ab, u)) < r * r * 0.92) return true; } return false; };
      // free ends (pom-poms go there) and patches
      const ends = []; segs.forEach((s, si) => { if (s.tip) ends.push({ c: s.b, r: s.rb, out: s.b.clone().sub(s.a).normalize(), t: s.tb, si }); if (s.head) ends.push({ c: s.a, r: s.ra, out: s.a.clone().sub(s.b).normalize(), t: s.ta, si }); if (s.ball) ends.push({ c: s.a, r: s.ra, out: s.a.lengthSq() > 1e-8 ? s.a.clone().normalize() : V(0, 1, 0), t: s.ta, si }); });   // a ball at the end of a chain, a lobe, a club's head
      const spot = () => { for (let k = 0; k < 20; k++) { const x = surface(); if (x) return x; } return null; };
      function surface() {   // a random spot on the surface: { p, n, along, t, si }
        const r0 = rnd(); let si = cum.findIndex(c => c >= r0); if (si < 0) si = segs.length - 1; const s = segs[si];
        const ab = s.b.clone().sub(s.a), L = ab.length(), along = L > 1e-5 ? ab.clone().divideScalar(L) : V(0, 1, 0);
        let p, n, u;
        if (L > 1e-5 && rnd() < (2 * Math.PI * ((s.ra + s.rb) / 2) * L) / area[si]) {   // the tube's side
          u = rnd(); const side = Math.abs(along.y) < 0.9 ? V(0, 1, 0).cross(along).normalize() : V(1, 0, 0).cross(along).normalize(), side2 = along.clone().cross(side), a = rnd() * Math.PI * 2;
          n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(side2, Math.sin(a)); p = s.a.clone().addScaledVector(ab, u).addScaledVector(n, s.ra + (s.rb - s.ra) * u);
        } else {   // a ball at one end
          const end = L < 1e-5 || rnd() < 0.5 ? 0 : 1; u = end; const c = end ? s.b : s.a, r = end ? s.rb : s.ra;
          n = V(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1); if (n.lengthSq() < 1e-4) return null; n.normalize(); p = c.clone().addScaledVector(n, r);
        }
        if (inside(p, si)) return null;
        return { p, n, along, t: s.ta + (s.tb - s.ta) * u, si };
      }
      const patches = []; for (let k = 0; k < 6 + Math.floor(rnd() * 6); k++) { const x = spot(); if (x) patches.push(x.p); }
      if (!ends.length) for (let k = 0; k < 6; k++) { const x = spot(); if (x) ends.push({ c: x.p.clone().addScaledVector(x.n, -0.05), r: 0.12 * S, out: x.n, t: x.t, si: x.si }); }
      const soft = (x, a, b) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
      const upPerp = (along) => { const u = Math.abs(along.y) < 0.95 ? V(0, 1, 0) : V(0, 0, 1); return u.sub(along.clone().multiplyScalar(u.dot(along))).normalize(); };
      function zoned(where) {   // a spot in a zone, or null (try again)
        if (where === 8) {   // HEAD: a ball of parts all round its first end
          const s0 = segs[0], out0 = s0.a.distanceToSquared(s0.b) > 1e-10 ? s0.a.clone().sub(s0.b).normalize() : V(0, 1, 0), n = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().addScaledVector(out0, 0.35).normalize();
          const core = Math.max(...segs.map(q => Math.max(q.ra, q.rb))) * 0.75;   // a ball as fat as the body
          return { p: s0.a.clone().addScaledVector(out0, core * 0.6).addScaledVector(n, core), n, along: out0, t: s0.ta, si: 0 };
        }
        if (where === 6 && !ends.length) return surface();
        if (where === 6) {   // ENDS: a ball of parts at a free end
          const e = ends[Math.floor(rnd() * ends.length)], n = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().addScaledVector(e.out, 0.9).normalize();
          return { p: e.c.clone().addScaledVector(n, e.r * 0.9), n, along: e.out, t: e.t, si: e.si };
        }
        const x = surface(); if (!x) return null;
        const t = x.t, r = rnd();
        if (where === 1 && r > 1 - soft(t, 0.25, 0.45)) return null;
        if (where === 2 && r > soft(t, 0.2, 0.35) * (1 - soft(t, 0.65, 0.8))) return null;
        if (where === 3 && r > soft(t, 0.5, 0.7)) return null;
        if (where === 4 && x.n.dot(upPerp(x.along)) < 0.82) return null;
        if (where === 5 && Math.abs(x.n.dot(upPerp(x.along).cross(x.along))) < 0.86) return null;
        if (where === 7 && !patches.some(c => c.distanceToSquared(x.p) < (0.4 * S) ** 2)) return null;
        if (where === 9 && (t * 5 + 0.25) % 1 > 0.5) return null;   // BANDS: rings round the body
        return x;
      }
      const splay = v('reef.splay', 0.3), comb = v('reef.comb', 0), variety = v('reef.variety', 0.4), taper = v('reef.taper', 0.5), cBy = v('reef.colourBy', 0), jit = v('reef.jitter', 0.15), detail = v('reef.detail', 1);
      const ramp = [new T.Color(pal[2]), new T.Color(pal[3]), new T.Color(pal[4])], tipC = new T.Color(pal[5]), bodyC = new T.Color(pal[1]);
      const rampAt = (k, out) => { k = Math.max(0, Math.min(1, k)); return k < 0.5 ? out.copy(ramp[0]).lerp(ramp[1], k * 2) : out.copy(ramp[1]).lerp(ramp[2], k * 2 - 1); };
      const LAYOUT = v('reef.layout', 0), layout = LAYOUT, patchOf = [];
      const layers = [
        { part: v('reef.part', 0), where: v('reef.where', 0), n: v('reef.density', 2500), len: v('reef.len', 0.35), wid: v('reef.width', 0.25), col: v('reef.col', 0), accent: v('reef.accent', 0), fin: [v('reef.fin', 0), v('reef.accentFin', 0)] },
        { part: v('reef.l2part', 0) - 1, where: v('reef.l2where', 6), n: v('reef.l2density', 600), len: v('reef.l2len', 0.3), wid: v('reef.l2width', 0.2), col: v('reef.l2col', 1), accent: 0, fin: [v('reef.l2fin', 0)] },
        { part: v('reef.l3part', 0) - 1, where: v('reef.l3where', 4), n: v('reef.l3density', 600), len: v('reef.l3len', 0.3), wid: v('reef.l3width', 0.6), col: v('reef.l3col', 2), accent: 0, fin: [v('reef.l3fin', 0)] }
      ];
      // Layout: the body shared out between the layers in use (0: each layer's own Where)
      const live = layers.filter(Ly => Ly.part >= 0); live.forEach((Ly, i) => { Ly.li = i; }); const nl = live.length, tallest = live.reduce((a, Ly) => (Ly.len > a.len ? Ly : a), live[0] || {});
      const patches2 = []; if (layout === 2) for (let i = 0; i < 4 + 3 * nl; i++) { const q = surface(); patches2.push({ c: q.p, li: 1 + (i % Math.max(1, nl - 1)) }); }
      function laid(Ly) {
        const x = surface(); if (!x) return null; const li = Ly.li ?? 0;
        if (layout === 1) { const top = x.n.y > 0.45; return nl === 1 ? (top ? x : null) : ((Ly === tallest) === top ? x : null); }   // CROWNS: the tallest on top of each ball and turn
        if (layout === 2) { const near = patches2.find(q => q.c.distanceToSquared(x.p) < (0.38 * S) ** 2); return (near ? near.li : 0) === li || nl === 1 ? x : null; }   // PATCHES
        if (layout === 3) return Math.floor(x.t * nl * 3) % nl === li ? x : null;   // BANDS
        if (layout === 4) { const y = x.n.y, k = nl === 1 ? 0 : nl === 2 ? (y > 0 ? 0 : 1) : (y > 0.35 ? 0 : y < -0.35 ? 2 : 1); return k === li ? x : null; }   // SIDES: on top, round the middle, underneath
        if (layout === 5) return Math.min(nl - 1, Math.floor(x.t * nl)) === li ? x : null;   // ENDS: one end to the other
        if (layout === 6) return ((segs[x.si] && segs[x.si].grp) || 0) % nl === li ? x : null;   // PARTS: each ball, arm or lobe its own
        return x;
      }
      const m4 = new T.Matrix4(), qq = new T.Quaternion(), qs = new T.Quaternion(), sc = V(), col = new T.Color(), xa = V();
      let reach = 0.05;
      // how wide a part is for its length (kinds: SPINE BEAD TUBE CUP PETAL HAIR STALK FRILL)
      const wOf = (kk, L, wid) => kk === 1 ? L : kk === 5 ? L * wid * 0.5 : kk === 6 ? L * Math.max(0.5, wid * 2.5) : kk === 7 ? L * wid * 3 : L * wid * (kk === 3 ? 1.6 : kk === 4 ? 2.4 : kk === 8 ? 2.2 : kk === 9 ? 1.3 : kk === 10 ? 2 : kk === 11 ? 0.3 : kk === 12 ? 1.7 : 1);
      const thin = (kk) => kk === 0 || kk === 5 || kk === 7 || kk === 10 || kk === 11;   // scales overlap like roof tiles; rods make a pelt   // spines and hairs make a pelt that may cross; frills follow the body
      // Solid parts (beads, tubes, cups, petals, stalks), all layers together: each is sized to the room around it, so
      // neighbours only just touch instead of passing through each other; where there isn't room for half of one, none
      const spreadK = v('reef.spread', 0.7), touch = 0.75 + 0.3 * spreadK;
      let solidH = 1e-3; for (const Ly of layers) for (const kk of [Ly.part, Ly.accent > 0 ? v('reef.accentPart', 1) : -1]) if (kk >= 0 && !thin(kk)) solidH = Math.max(solidH, wOf(kk, Ly.len * S, Ly.wid));
      const solid = new Map(), sKey = (a, b, c) => a + ',' + b + ',' + c, sCell = (p) => [Math.floor(p.x / solidH), Math.floor(p.y / solidH), Math.floor(p.z / solidH)];
      const room = (p) => { const [a, b, c] = sCell(p); let best = Infinity;
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) for (const q of solid.get(sKey(a + i, b + j, c + k)) || []) best = Math.min(best, q.p.distanceTo(p) / touch - q.r);
        return best; };
      const addSolid = (p, r) => { const key = sKey(...sCell(p)); if (!solid.has(key)) solid.set(key, []); solid.get(key).push({ p, r }); };
      layers.forEach((Ly) => {
        if (Ly.part < 0 || Ly.n < 1) return;
        const N = Math.round(Ly.n * detail), len0 = Ly.len * S, lists = [[], []], kinds = [Ly.part, v('reef.accentPart', 1)];
        reach = Math.max(reach, len0);
        // Spread: parts keep a little apart (no two bases closer than part of their width), so crowded patches thin out instead of piling up
        const gap = new Map(), gk = (p, h) => Math.floor(p.x / h) + ',' + Math.floor(p.y / h) + ',' + Math.floor(p.z / h);
        const gh = Math.max(1e-3, wOf(Ly.part, len0, Ly.wid) * 0.9);
        for (let tries = 0; tries < N * 8 && lists[0].length + lists[1].length < N; tries++) {
          const x = layout ? laid(Ly) : zoned(Ly.where); if (!x) continue;
          const k = rnd() < Ly.accent ? 1 : 0, kk = kinds[k], t = x.t;
          const spread = spreadK; if (spread > 0 && thin(kk) && kk !== 7) { const need = wOf(kk, len0, Ly.wid) * 0.45 * spread; let close = false; const b = gk(x.p, gh).split(',').map(Number);
            for (let a = -1; a <= 1 && !close; a++) for (let c = -1; c <= 1 && !close; c++) for (let e = -1; e <= 1 && !close; e++) for (const q of gap.get((b[0] + a) + ',' + (b[1] + c) + ',' + (b[2] + e)) || []) if (q.distanceTo(x.p) < need) { close = true; break; }
            if (close) continue; const key = gk(x.p, gh); if (!gap.has(key)) gap.set(key, []); gap.get(key).push(x.p); }
          const dir = kk === 10 ? x.along.clone().multiplyScalar(-1).addScaledVector(x.n, 0.45 + splay * 0.4).add(V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(splay * 0.3)).normalize()   // a scale lies back along the body, its tip lifted
            : x.n.clone().addScaledVector(x.along, kk === 7 ? 0 : comb).add(V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(splay * (kk === 7 ? 0.5 : 2))).normalize();
          const dn = dir.dot(x.n); if (kk !== 7 && kk !== 10 && dn < 0.35) dir.addScaledVector(x.n, 0.35 - dn).normalize();   // never leaning back into the body
          const prof = Ly.where === 6 || Ly.where === 8 ? 1 : 1 - taper * (kind === 0 ? Math.pow(Math.abs(t * 2 - 1), 1.5) : t * 0.6);
          let L1 = len0 * Math.max(0.15, prof) * (1 - variety * 0.5 + variety * rnd()) * (k ? 0.45 : 1);
          let r1 = 0;
          if (spread > 0 && !thin(kk)) { r1 = wOf(kk, L1, Ly.wid) / 2; const fit = room(x.p); if (fit < r1 * 0.45) continue; if (fit < r1) { L1 *= fit / r1; r1 = fit; } }
          if (kk !== 7) {   // a part that would reach into another branch of the body is shortened, or left out
            let ok = false; for (let h = 0; h < 2 && !ok; h++) { if (!inside(x.p.clone().addScaledVector(dir, L1), -1) && !inside(x.p.clone().addScaledVector(dir, L1 * 0.5), -1)) ok = true; else { L1 *= 0.5; r1 *= 0.5; } }
            if (!ok) continue;
          }
          if (r1 > 0) addSolid(x.p, r1);
          lists[k].push({ p: x.p, dir, along: x.along, n: x.n, L: L1, t, r: rnd(), spin: rnd() * Math.PI * 2, si: x.si });
        }
        let maxL = 1e-6; for (const l of lists) for (const e of l) maxL = Math.max(maxL, e.L);
        lists.forEach((list, k) => {
          if (!list.length) return;
          const kk = kinds[k], g = partGeo(kk), ord = new Float32Array(list.length), sgs = new Float32Array(list.length), dks = new Float32Array(list.length);
          const lift = v('reef.studio', 0) > 0 ? 1 : 1.2, im = new T.InstancedMesh(g, mat(new T.Color(lift, lift, lift), true, 'P', Ly.fin[k] || 0), list.length);   // brighter parts only under the plain light
          list.forEach((e, i) => {
            qq.setFromUnitVectors(up, e.dir);
            if (kk === 7) {   // a frill's length runs along the body, rippling with where it is
              xa.set(1, 0, 0).applyQuaternion(qq); const want = e.along.clone().addScaledVector(e.dir, -e.along.dot(e.dir)).normalize();
              let ang = Math.atan2(xa.clone().cross(want).dot(e.dir), xa.dot(want)); ang += Math.sin(e.t * 90) * 0.5; qs.setFromAxisAngle(up, ang);
            } else if (kk === 10) {   // a scale's flat face turned to face out from the body
              xa.set(0, 0, 1).applyQuaternion(qq); const want = e.n.clone().addScaledVector(e.dir, -e.n.dot(e.dir)).normalize();
              qs.setFromAxisAngle(up, Math.atan2(xa.clone().cross(want).dot(e.dir), xa.dot(want)));
            } else qs.setFromAxisAngle(up, e.spin);
            qq.multiply(qs);
            const w = wOf(kk, e.L, Ly.wid);
            m4.compose(e.p, qq, sc.set(w, e.L, w)); im.setMatrixAt(i, m4);
            if (k) col.copy(tipC).lerp(ramp[2], 0.15);
            else if (Ly.col === 1) col.copy(tipC).lerp(ramp[2], e.r * 0.25);
            else if (Ly.col === 2) col.copy(ramp[2]).lerp(ramp[1], e.r * 0.3);
            else if (Ly.col === 3) col.copy(bodyC).lerp(ramp[0], e.r * 0.3);
            else if (Ly.col === 4) { const hsl = {}; ramp[1].getHSL(hsl); col.setHSL((hsl.h + 0.5 + (e.r - 0.5) * 0.06) % 1, Math.max(0.45, hsl.s), Math.min(0.6, Math.max(0.35, hsl.l))); }   // CONTRAST: the opposite hue
            else if (Ly.col === 5) col.copy(bodyC).lerp(ramp[0], 0.3).multiplyScalar(0.28 + e.r * 0.1);   // DARK
            else if (Ly.col === 6) col.copy(ramp[2]).lerp(new T.Color(1, 0.97, 0.92), 0.7 + e.r * 0.2);   // PALE
            else rampAt(cBy === 0 ? e.t : cBy === 1 ? e.L / maxL : e.r < 0.5 ? e.r * 0.4 : 0.6 + e.r * 0.4, col);
            const j = 1 + (rnd() - 0.5) * jit * 2; dks[i] = ao ? occlusion(e.p, e.dir.x, e.dir.y, e.dir.z, occG, e.si, -1, false) : 0; col.r *= j; col.g *= j; col.b *= j; im.setColorAt(i, col);
            ord[i] = e.t; sgs[i] = e.si;
          });
          if (ao) {   // parts packed close together shade each other's roots: count the neighbours close by (a grid, so it stays quick)
            const Rr = Math.max(1e-3, maxL * 0.7), cell = new Map(), key = (p) => Math.floor(p.x / Rr) + ',' + Math.floor(p.y / Rr) + ',' + Math.floor(p.z / Rr);
            list.forEach((e, i) => { const k = key(e.p); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(i); });
            list.forEach((e, i) => { let crowd = 0; const bx = Math.floor(e.p.x / Rr), by = Math.floor(e.p.y / Rr), bz = Math.floor(e.p.z / Rr);
              for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const j of cell.get((bx + x) + ',' + (by + y) + ',' + (bz + z)) || []) {
                if (j === i) continue; const d = e.p.distanceTo(list[j].p); if (d < Rr) crowd += (1 - d / Rr) * Math.min(1, list[j].L / Math.max(e.L, 1e-4)); }
              dks[i] = Math.min(0.8, dks[i] + crowd * 0.05); });
          }
          g.setAttribute('aOrder', new T.InstancedBufferAttribute(ord, 1)); g.setAttribute('aSeg', new T.InstancedBufferAttribute(sgs, 1)); g.setAttribute('aDark', new T.InstancedBufferAttribute(dks, 1));
          im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
          coatOf(im, g, list, kk);
          keep(im);
        });
      });
      R.reach = reach;
      // how far it reaches from the middle (a study scales the group to fit its screen)
      let rad = 0.1; for (const s of segs) rad = Math.max(rad, s.a.length() + s.ra, s.b.length() + s.rb);
      { const bs = segs.find(q => q.bell); if (bs) rad = Math.max(rad, bs.b.length() + bs.bell.H + bs.bell.R * 0.7); }   // the trunk's bell reaches past its neck
      const rufOut = Math.max(...['ruf', 'ruf2', 'ruf3'].map(p => (v('reef.' + p, 0) ? v('reef.' + p + 'Width', 0.2) : 0))) * S;   // frills reach out too
      R.radius = rad + Math.max(reach * 0.8, rufOut);
      shadeAt = v('stage.shade', 0) + '|' + v('stage.bands', 3) + '|' + (v('reef.studio', 0) > 0) + '|' + qLevel();
      U.uTip.value.set(pal[5]);
      R.minY = Math.min(...segs.map(s => Math.min(s.a.y - s.ra, s.b.y - s.rb)));   // its lowest point (to sit on a floor)
      if (R.physics) skeleton(segs);
    };

    // ---- the skeleton (physics): a joint at each segment end, kept apart by the segments' lengths and across each
    // bend, pulled back toward the rest pose (anchored: the pose as built, roots pinned; free: the pose turned to fit
    // where the joints are now, so it can roll and tumble). Each segment's move goes to the shader.
    let P = null;
    function skeleton(segs) {
      const map = new Map(), J0 = [], rad = [], tj = [];
      const joint = (p, r, t) => { const k = p.x.toFixed(4) + ',' + p.y.toFixed(4) + ',' + p.z.toFixed(4); let i = map.get(k);
        if (i === undefined) { i = J0.length; map.set(k, i); J0.push(p.clone()); rad.push(r); tj.push(t); } else { rad[i] = Math.max(rad[i], r); tj[i] = Math.min(tj[i], t); } return i; };
      const SG = segs.map(s => ({ ja: joint(s.a, s.ra, s.ta), jb: joint(s.b, s.rb, s.tb), L: s.a.distanceTo(s.b) }));
      const starts = new Map(); SG.forEach((g, i) => { if (!starts.has(g.ja)) starts.set(g.ja, []); starts.get(g.ja).push(i); });
      const bends = []; SG.forEach(g => { if (g.ja === g.jb) return; for (const k of starts.get(g.jb) || []) { const h = SG[k]; if (h.jb !== h.ja && h.jb !== g.ja) bends.push([g.ja, h.jb, J0[g.ja].distanceTo(J0[h.jb])]); } });
      const n = J0.length, c0 = V(); J0.forEach(p => c0.add(p)); c0.divideScalar(n);
      const minT = Math.min(...tj);
      P = { n, G0: J0.map(p => p.clone()), J0, rad, t: tj, x: J0.map(p => p.clone()), prev: J0.map(p => p.clone()), SG, bends, root: tj.map(t => t <= minT + 1e-6), q: new T.Quaternion(), c0, grab: -1, grabAt: V() };
      const W = Math.max(1, segs.length * 3); P.data = new Float32Array(W * 4);
      P.tex = new T.DataTexture(P.data, W, 1, T.RGBAFormat, T.FloatType); P.tex.magFilter = P.tex.minFilter = T.NearestFilter; P.tex.generateMipmaps = false;
      U.uSegs.value = P.tex; U.uSegW.value = W; R.joints = P;
      writeSegs(false);
    }
    const qa = new T.Quaternion(), qb = new T.Quaternion(), d0 = V(), d1 = V(), tmp = V(), gl = V();
    function writeSegs(free) {
      P.SG.forEach((g, i) => {
        const a = P.x[g.ja], o = i * 12;
        if (g.ja === g.jb) qa.copy(free ? P.q : qb.identity());
        else {
          d0.subVectors(P.G0[g.jb], P.G0[g.ja]).normalize(); if (free) d0.applyQuaternion(P.q);
          d1.subVectors(P.x[g.jb], a).normalize(); qa.setFromUnitVectors(d0, d1); if (free) qa.multiply(P.q);
        }
        P.data[o] = a.x; P.data[o + 1] = a.y; P.data[o + 2] = a.z; P.data[o + 4] = qa.x; P.data[o + 5] = qa.y; P.data[o + 6] = qa.z; P.data[o + 7] = qa.w;
        const a0 = P.G0[g.ja]; P.data[o + 8] = a0.x; P.data[o + 9] = a0.y; P.data[o + 10] = a0.z;
      });
      P.tex.needsUpdate = true;
    }
    // the best rotation from the rest pose to now (Muller et al. 2016, iterated from last frame's)
    const om = V(), ca = V(), cb = V(), qr = new T.Quaternion(), cm = V();
    function fitRotation() {
      cm.set(0, 0, 0); for (const p of P.x) cm.add(p); cm.divideScalar(P.n);
      for (let it = 0; it < 4; it++) {
        om.set(0, 0, 0); let den = 0;
        for (let i = 0; i < P.n; i++) { ca.subVectors(P.J0[i], P.c0).applyQuaternion(P.q); cb.subVectors(P.x[i], cm); om.add(tmp.crossVectors(ca, cb)); den += ca.dot(cb); }
        om.divideScalar(Math.abs(den) + 1e-9); const w = om.length(); if (w < 1e-9) break;
        qr.setFromAxisAngle(om.divideScalar(w), w); P.q.premultiply(qr).normalize();
      }
      return cm;
    }
    // env: { mode: 1 anchored, 2 free, gravity (vector, creature space), drag (/s), stiff (0..1), current (vector), collide(p, r) }
    R.physStep = (dt, env) => {
      if (!P) return;
      const free = env.mode === 2; R.freeNow = free; const n = P.n, steps = 2, h = Math.min(dt, 1 / 30) / steps, damp = Math.exp(-env.drag * h);
      for (let st = 0; st < steps; st++) {
        const time = U.uTime.value;
        for (let i = 0; i < n; i++) {
          if (!free && P.root[i]) { P.x[i].copy(P.J0[i]); P.prev[i].copy(P.J0[i]); continue; }
          const x = P.x[i], pv = P.prev[i]; tmp.subVectors(x, pv).multiplyScalar(damp); pv.copy(x); x.add(tmp);
          const sway = (0.4 + P.t[i]) * (0.7 + 0.3 * Math.sin(time * 0.9 + i * 0.7));
          x.addScaledVector(env.gravity, h * h).addScaledVector(env.current, sway * h * h);
        }
        const goal = free ? fitRotation() : null;
        for (let it = 0; it < 6; it++) {
          if (P.grab >= 0) P.x[P.grab].lerp(P.grabAt, 0.5);   // pulled toward the hand, but still held by its segments
          for (const g of P.SG) { if (g.ja === g.jb) continue; stick(g.ja, g.jb, g.L, 1); }
          for (const [a, b, L] of P.bends) stick(a, b, L, 0.35);
          for (let i = 0; i < n; i++) {
            if (!free && P.root[i]) continue; if (i === P.grab) continue;
            if (free) gl.subVectors(P.J0[i], P.c0).applyQuaternion(P.q).add(goal); else gl.copy(P.J0[i]);
            P.x[i].lerp(gl, env.stiff * (free ? 0.5 : 1) * (P.grab >= 0 ? 0.15 : 1));   // held: the rest of it gives way to the hand
          }
          if (env.collide) for (let i = 0; i < n; i++) env.collide(P.x[i], P.rad[i] * 0.85);
        }
      }
      writeSegs(free);
    };
    function stick(a, b, L, k) {
      const A = P.x[a], B = P.x[b]; tmp.subVectors(B, A); const d = tmp.length(); if (d < 1e-9) return;
      const wa = P.root[a] && !R.freeNow ? 0 : 1, wb = P.root[b] && !R.freeNow ? 0 : 1; if (!wa && !wb) return;
      tmp.multiplyScalar(((d - L) / d) * k / (wa + wb)); A.addScaledVector(tmp, wa); B.addScaledVector(tmp, -wb);
    }
    R.nearestJoint = (p) => { if (!P) return -1; let best = -1, bd = 1e9; P.x.forEach((x, i) => { const d = x.distanceTo(p) - P.rad[i]; if (d < bd) { bd = d; best = i; } }); return best; };
    R.grab = (i, p) => { if (!P) return; P.grab = i; P.grabAt.copy(p); };
    R.release = () => { if (P) P.grab = -1; };
    // the shape it springs back to: kept as bent (on letting go of an arm), set from a saved pose, or unbent
    R.keepPose = () => {
      if (!P) return;
      if (R.freeNow) { const cm = V(); P.x.forEach(p => cm.add(p)); cm.divideScalar(P.n); const qi = P.q.clone().invert(); P.x.forEach((p, i) => P.J0[i].copy(p).sub(cm).applyQuaternion(qi).add(P.c0)); }
      else P.x.forEach((p, i) => P.J0[i].copy(p));
    };
    R.getPose = () => (P ? P.J0.map(p => [+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4)]) : null);
    R.setPose = (arr) => { if (!P || !arr || arr.length !== P.n) return false; arr.forEach((a, i) => P.J0[i].set(a[0], a[1], a[2])); R.resetPose(); return true; };
    R.unbend = () => { if (!P) return; P.G0.forEach((p, i) => P.J0[i].copy(p)); R.resetPose(); };
    R.bent = () => !!P && P.J0.some((p, i) => p.distanceToSquared(P.G0[i]) > 1e-8);
    R.resetPose = () => { if (!P) return; P.x.forEach((x, i) => x.copy(P.J0[i])); P.prev.forEach((x, i) => x.copy(P.J0[i])); P.q.identity(); writeSegs(false); };
    // the lights in the camera's space (for strand highlights and light through thin things), and the key light's
    // shadow fitted round this creature (one creature alone; a tank fits its own)
    const KEYDIR0 = V(4, 8, 5).normalize(), KEYDIR = KEYDIR0.clone(), m3 = new T.Matrix3(), ctr = V();
    const KEY_CAM = V(-3, 5, 3.5).normalize(), RIM_CAM = V(2, 3, -3).normalize(), FILL_CAM = V(4, -1, 3).normalize(); let studioLit = false;
    function lamps(cam) {
      const L = KIT.lights, st = v('reef.studio', 0), kd = KEYDIR;
      if (st > 0) {   // studio: the lamps move with the camera, like a photographer walking round a specimen: a warm key above left, a pink light behind, a cool fill low right, a warm sky
        const cq = cam.quaternion; kd.copy(KEY_CAM).applyQuaternion(cq); L.key.position.copy(ctr).addScaledVector(kd, 12); L.key.target.position.copy(ctr); L.key.target.updateMatrixWorld();
        L.rim.visible = L.fill.visible = L.sky.visible = true;
        L.key.color.setHex(0xffead7); L.key.intensity = 1.25 + 0.35 * st;
        L.rim.color.setHex(0xffc5c9); L.rim.intensity = 1.1 * st; L.rim.position.copy(RIM_CAM).applyQuaternion(cq).multiplyScalar(10).add(ctr); L.rim.target.position.copy(ctr); L.rim.target.updateMatrixWorld();
        L.fill.color.setHex(0xbde1ff); L.fill.intensity = 0.22 * st; L.fill.position.copy(FILL_CAM).applyQuaternion(cq).multiplyScalar(10).add(ctr); L.fill.target.position.copy(ctr); L.fill.target.updateMatrixWorld();
        L.sky.color.setHex(0xffe6df); L.sky.groundColor.setHex(0x735b73); L.sky.intensity = 0.4 * st;
        U.uKeyDir.value.copy(KEY_CAM); U.uRimDir.value.copy(RIM_CAM); studioLit = true;
      } else if (studioLit) {   // back to the Stage's own lamps
        studioLit = false; kd.copy(KEYDIR0); const n = v('stage.lights', 0);
        L.key.color.setHex(0xfff1dc); L.key.intensity = n === 1 ? 1.15 : 0.8; L.fill.color.setHex(0x8aa0ff); L.fill.intensity = 0.22; L.fill.position.set(-6, 3, -2);
        L.rim.color.setHex(0xffffff); L.rim.intensity = 0.3; L.rim.position.set(-2, 4, -7); L.sky.color.setHex(0xbcd0ff); L.sky.groundColor.setHex(0x3a2c30); L.sky.intensity = 0.3;
        L.fill.visible = L.rim.visible = L.sky.visible = n === 0;
      }
    }
    // Specks: soft points drifting in a box round the creature, each blurred into a bigger, fainter disc the further
    // it is from the creature (out of focus), additive so they glow
    let mote = null;
    function specks(cam) {
      const amt = v('reef.motes', 0.6);
      if (!mote) {
        if (amt <= 0) return;
        const n = qLevel() >= 2 ? 520 : 180, g = new T.BufferGeometry(), pos = new Float32Array(n * 3), sz = new Float32Array(n), ph = new Float32Array(n), br = new Float32Array(n), rr = rngOf(4242);
        for (let i = 0; i < n; i++) { pos.set([rr() * 2 - 1, rr() * 2 - 1, rr() * 2 - 1], i * 3); sz[i] = 0.006 + Math.pow(rr(), 3) * 0.03; ph[i] = rr() * 6.28; br[i] = 0.25 + rr() * 0.75; }
        g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aSize', new T.BufferAttribute(sz, 1)); g.setAttribute('aPh', new T.BufferAttribute(ph, 1)); g.setAttribute('aBr', new T.BufferAttribute(br, 1));
        const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending,
          uniforms: { uTime: U.uTime, uFlow: { value: V() }, uCtr: { value: V() }, uBox: { value: V(1, 1, 1) }, uScale: { value: 1 }, uPx: { value: 500 }, uFocus: { value: 8 }, uAmt: { value: 0.6 }, uCol: { value: new T.Color(1, 0.93, 0.85) } },
          vertexShader: `uniform float uTime, uScale, uPx, uFocus, uAmt; uniform vec3 uCtr, uBox, uFlow; attribute float aSize, aPh, aBr; varying float vA, vSoft;
void main() {
  vec3 p = position * uBox + vec3(sin(uTime * 0.13 + aPh) * 0.4, uTime * (0.03 + 0.05 * aBr), cos(uTime * 0.11 + aPh * 1.3) * 0.4) * uScale;
  p += uFlow; p = mod(p + uBox, 2.0 * uBox) - uBox;   // streaming past as it swims; wrapped round inside the box
  vec4 mv = modelViewMatrix * vec4(uCtr + p, 1.0); float d = max(0.1, -mv.z);
  float s = aSize * uScale * uPx / d, coc = abs(d - uFocus) / d * 0.05 * uPx, all = clamp(s + coc, 1.5, 90.0);
  vec3 e = abs(p) / uBox; float edge = 1.0 - smoothstep(0.75, 1.0, max(e.x, max(e.y, e.z)));
  vA = aBr * uAmt * edge * min(1.0, (s * s + 2.0) / (all * all)) * 1.6; vSoft = clamp(coc / all, 0.0, 1.0);
  gl_PointSize = all; gl_Position = projectionMatrix * mv;
}`,
          fragmentShader: `uniform vec3 uCol; varying float vA, vSoft;
void main() { float r = length(gl_PointCoord * 2.0 - 1.0); float a = (1.0 - smoothstep(1.0 - mix(0.7, 0.12, vSoft), 1.0, r)) * mix(1.0, 0.75 + 0.35 * smoothstep(0.4, 0.95, r), vSoft);   // a soft dot, or a disc with a brighter rim when out of focus
  gl_FragColor = vec4(uCol * a * vA, 1.0); }` });
        mote = new T.Points(g, m); mote.frustumCulled = false; mote.renderOrder = 5; scene.add(mote);
      }
      mote.visible = amt > 0; if (!mote.visible) return;
      const u = mote.material.uniforms, ws = (R.radius || 2) * R.group.getWorldScale(V()).x;
      u.uFlow.value.copy(R.flow || V()); u.uCtr.value.copy(ctr); u.uBox.value.set(ws * 3.2, ws * 2.2, ws * 3.2); u.uScale.value = ws; u.uAmt.value = amt;
      u.uPx.value = game.renderer.getDrawingBufferSize(new T.Vector2()).y / (2 * Math.tan((cam.fov * Math.PI) / 360)); u.uFocus.value = cam.position.distanceTo(ctr);
    }
    function lightUp() {
      const cam = game.camera, L = KIT.lights; if (!cam || !L) return;
      const q = qLevel(); U.uQ.value = q >= 2 ? 1 : 0;
      game.msaa = q >= 2 ? (q >= 3 ? 8 : 4) : 0;   // smooth edges, and the depth picture for shade in creases
      aoStage(); finStage();
      if (finPass) { const on = q >= 2 && opts.backdrop !== false ? 1 : 0; Object.assign(finPass, { rad: Math.max(0.05, R.radius * 0.14 * R.group.getWorldScale(V()).x), bounce: v('reef.bounce', 1), soft: v('reef.soft', 0.7), blur: v('reef.blur', 0.6), focus: finPass.focus + ((R.focusP ? cam.position.distanceTo(R.group.localToWorld(R.focusP.clone())) : cam.position.distanceTo(R.group.getWorldPosition(V()))) - finPass.focus) * 0.15 });   // eased
        const want = on && (finPass.bounce > 0 || finPass.soft > 0 || finPass.blur > 0) ? 1 : 0; if (finPass.on !== want) { finPass.on = want; LAB.screen.sync(); } }
      if (aoPass) { const want = q >= 2 ? v('reef.ao', 1) : 0; aoPass.rad = Math.max(0.05, R.radius * 0.14 * R.group.getWorldScale(V()).x); if (aoPass.on !== want) { aoPass.on = want; LAB.screen.sync(); } }
      if (q < 2) { if (opts.backdrop !== false) { R.group.getWorldPosition(ctr); lamps(cam); specks(cam); } return; }
      m3.setFromMatrix4(cam.matrixWorldInverse);
      U.uKeyDir.value.copy(KEYDIR).applyMatrix3(m3).normalize(); U.uRimDir.value.copy(L.rim.position).normalize().applyMatrix3(m3).normalize();
      if (opts.backdrop === false) return;
      const key = L.key, r = (R.radius || 2) * R.group.scale.x * 1.25; R.group.getWorldPosition(ctr);
      lamps(cam); specks(cam); const kd = KEYDIR;
      key.castShadow = true; key.position.copy(ctr).addScaledVector(kd, 12); key.target.position.copy(ctr); key.target.updateMatrixWorld();
      const sc = key.shadow.camera, size = q >= 3 ? 4096 : 2048;
      if (key.shadow.mapSize.x !== size) { key.shadow.mapSize.set(size, size); if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; } }
      sc.left = sc.bottom = -r; sc.right = sc.top = r; sc.near = 1; sc.far = 24; sc.updateProjectionMatrix();
      key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02 * r; key.shadow.radius = q >= 3 ? 12 : 8; key.shadow.blurSamples = 16;
    }
    R.regrow = () => { R.growT = 0; U.uGrow.value = 0; };
    // ---- the coat on springs. One part in eight is a guide: its tip is a damped spring pulled back to rest, pushed by
    // the current, the hand and ripples going by; every other part follows the guides nearest it. The shader bends
    // each part from its root to that tip. Soft parts (hair, tubes, fingers, rods) give more than stiff ones (beads, scales).
    const SOFT = [0.6, 0.15, 1, 0.5, 0.8, 1.3, 0.9, 0.7, 0.6, 1, 0.25, 1.1, 0.45, 0.6];
    function coatOf(im, g, list, kk) {
      const n = list.length, bend = new Float32Array(n * 3), at = new T.InstancedBufferAttribute(bend, 3); at.setUsage(T.DynamicDrawUsage); g.setAttribute('aBend', at);
      const gi = []; for (let i = 0; i < n; i++) if (n < 64 || i % 8 === 0) gi.push(i);
      const ng = gi.length, cell = new Map(), h = Math.max(1e-3, (R.reach || 0.3) * 1.2), key = (q) => Math.floor(q.x / h) + ',' + Math.floor(q.y / h) + ',' + Math.floor(q.z / h);
      gi.forEach((i, j) => { const k = key(list[i].p); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(j); });
      const fol = new Int32Array(n * 3), fw = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {   // the three guides nearest each part, weighted by closeness
        const p = list[i].p, best = []; let rr = 1;
        while (best.length < 3 && rr < 6) { best.length = 0; const b = key(p).split(',').map(Number);
          for (let x = -rr; x <= rr; x++) for (let y = -rr; y <= rr; y++) for (let z = -rr; z <= rr; z++) for (const j of cell.get((b[0] + x) + ',' + (b[1] + y) + ',' + (b[2] + z)) || []) best.push([p.distanceToSquared(list[gi[j]].p), j]);
          rr++; }
        best.sort((a, c) => a[0] - c[0]); let sw = 0;
        for (let q = 0; q < 3; q++) { const e = best[Math.min(q, best.length - 1)] || [1, 0]; const w = 1 / (Math.sqrt(e[0]) + 0.02); fol[i * 3 + q] = e[1]; fw[i * 3 + q] = w; sw += w; }
        for (let q = 0; q < 3; q++) fw[i * 3 + q] /= sw;
      }
      R.coat.push({ at, bend, n, ng, gi, list, fol, fw, soft: SOFT[kk] ?? 0.7, o: new Float32Array(ng * 3), vel: new Float32Array(ng * 3) });
    }
    function stepCoat(dt) {
      const on = v('reef.coat', 1); U.uCoat.value = on > 0 ? 1 : 0; if (!R.coat || !R.coat.length) return;
      if (on <= 0) { for (const c of R.coat) if (c.moved) { c.bend.fill(0); c.at.needsUpdate = true; c.moved = false; } return; }
      const t = U.uTime.value, sp = U.uSpeed.value, cur = U.uCurrent.value, hand = U.uHand.value, hr = U.uHandR.value, push = U.uPush.value, sway = U.uSway.value * 1.5, rips = U.uRip.value, ramp = U.uRipAmp.value;
      const steps = Math.min(4, Math.max(1, Math.ceil(dt / (1 / 60)))), h = Math.min(dt, 0.1) / steps;
      for (const c of R.coat) {
        const k = 26 / Math.max(0.3, c.soft), damp = 2 * Math.sqrt(k) * 0.22, o = c.o, vv = c.vel;
        for (let j = 0; j < c.ng; j++) {
          const e = c.list[c.gi[j]], p = e.p, L = e.L, ph = p.x * 0.55 + p.y * 0.75 + p.z * 0.45;
          // the push on its tip, in lengths of itself (so long and short parts lean alike): the current (gusting), its own
          // swirl, the hand, ripples going by
          const gust = (0.6 + 0.4 * Math.sin(t * sp * 0.5 + p.y * 1.3)) * on * k * 2.5;
          let fx = cur.x * gust + Math.sin(t * sp + ph) * sway * k, fy = cur.y * gust + 0.35 * Math.sin(t * sp * 1.3 + ph * 1.7) * sway * k, fz = cur.z * gust + Math.cos(t * sp * 0.9 + ph * 0.8) * sway * k;
          const hx = p.x - hand.x, hy = p.y - hand.y, hz = p.z - hand.z, hd = Math.sqrt(hx * hx + hy * hy + hz * hz);
          if (hd < hr && hd > 1e-4) { const f = Math.pow(1 - hd / hr, 2) * push * k * 1.6 / hd; fx += hx * f; fy += hy * f; fz += hz * f; }
          for (const r of rips) { const age = t - r.w; if (age <= 0 || age > 3) continue; const rx = p.x - r.x, ry = p.y - r.y, rz = p.z - r.z, rd = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1, d = rd - age * 2.2;
            const f = Math.exp(-d * d * 6) * (1 - age / 3) * ramp * k * 1.4 / rd; fx += rx * f; fy += ry * f; fz += rz * f; }
          for (let s2 = 0; s2 < steps; s2++) for (let a = 0; a < 3; a++) {   // spring back, damped (o is kept in lengths here)
            const q = j * 3 + a, f = a === 0 ? fx : a === 1 ? fy : fz; vv[q] += (f - k * o[q] - damp * vv[q]) * h; o[q] += vv[q] * h; }
          // never further than most of its length, and never folded back into the body
          let ox = o[j * 3], oy = o[j * 3 + 1], oz = o[j * 3 + 2]; const m = Math.sqrt(ox * ox + oy * oy + oz * oz), lim = 0.8 * Math.min(1, on);
          if (m > lim) { const sc = lim / m; ox *= sc; oy *= sc; oz *= sc; }
          const n = e.n, into = (e.dir.x + ox) * n.x + (e.dir.y + oy) * n.y + (e.dir.z + oz) * n.z - 0.15;
          if (into < 0) { ox -= n.x * into; oy -= n.y * into; oz -= n.z * into; }
          o[j * 3] = ox; o[j * 3 + 1] = oy; o[j * 3 + 2] = oz;
        }
        const b = c.bend, fol = c.fol, fw = c.fw, list = c.list;
        for (let i = 0; i < c.n; i++) { let x = 0, y = 0, z = 0; for (let q = 0; q < 3; q++) { const g = fol[i * 3 + q] * 3, w = fw[i * 3 + q]; x += o[g] * w; y += o[g + 1] * w; z += o[g + 2] * w; }
          const L = list[i].L * c.soft; b[i * 3] = x * L; b[i * 3 + 1] = y * L; b[i * 3 + 2] = z * L; }   // back into its own length; stiff kinds bend less
        c.at.needsUpdate = true; c.moved = true;
      }
    }
    // ---- swimming (with its backdrop, in the Reef study): the stroke's phase, the speed its thrust gives it against the
    // water's drag, the water (specks) streaming past the other way, and a little surge on each stroke
    const FREQ = [0, 0, 0.45, 0.35, 1, 0.55, 0.5, 1, 0.55, 0.45, 0.6], THRUST = [0, 0, 1.6, 0.6, 0.5, 0.6, 1.2, 0.8, 1.3, 0.7, 0.8];
    R.flow = V(); let swimV = 0;
    function swim(dt) {
      const amt = opts.backdrop === false ? 0 : v('reef.swim', 1), sel = v('reef.gait', 0), g = sel === 0 ? (GAIT_OF[R.gaitKind] ?? 4) : sel;
      U.uGait.value = g; const on = g > 1 && amt > 0; U.uGaitAmp.value += ((on ? Math.min(1.5, amt) : 0) - U.uGaitAmp.value) * Math.min(1, dt * 2);   // eases in and out
      U.uGaitRow.value = on ? (g === 4 ? 1 : 0.25) * Math.min(1.5, amt) : 0;
      if (!on && U.uGaitAmp.value < 0.01) { swimV *= Math.exp(-dt); return; }
      U.uGaitPh.value += FREQ[g] * v('reef.speed', 1) * dt; const f = U.uGaitPh.value % 1;
      const stroke = g === 2 || g === 6 || g === 8 ? (f < 0.22 ? 3 : 0) : 1;   // jets, squeezes and claps push on the stroke, then coast
      swimV += (THRUST[g] * stroke * amt * 0.6 - swimV * 1.4) * dt;
      if (g === 3) R.group.rotation.y += swimV * dt * 2.2;   // a coil screws itself along by turning about its axis
      const fw = U.uGaitAx.value.clone().applyQuaternion(R.group.quaternion), S = v('reef.size', 1);
      R.flow.addScaledVector(fw, -swimV * dt * S);   // the water goes by the other way
      const surge = (swimV - THRUST[g] * amt * 0.43) * 0.12 * S; R.surge = fw.multiplyScalar(surge); R.group.position.add(R.surge);   // a surge on each stroke (taken back next frame)
    }
    R.focusOn = (p) => { R.focusP = p.clone(); };   // the lens focuses where you touched (until it is grown again)
    R.pulse = (p) => { const r = U.uRip.value.reduce((a, b) => (b.w < a.w ? b : a)); r.set(p.x, p.y, p.z, U.uTime.value); };
    // where a ray meets the creature: the closest segment it passes within its radius plus the parts' length
    R.cast = (ray) => {
      const inv = new T.Matrix4().copy(R.group.matrixWorld).invert(), r = ray.clone().applyMatrix4(inv);
      let best = null, bt = 1e9; const Pr = V(), Qs = V();
      const segList = P ? P.SG.map((g, i) => ({ a: P.x[g.ja], b: P.x[g.jb], ra: R.segs[i].ra, rb: R.segs[i].rb })) : R.segs;
      for (const s of segList) {
        const d2 = s.a.distanceToSquared(s.b) < 1e-10 ? (r.closestPointToPoint(s.a, Pr), Pr.distanceToSquared(s.a)) : r.distanceSqToSegment(s.a, s.b, Pr, Qs), rad = Math.max(s.ra, s.rb) + R.reach * 0.45;
        if (d2 < rad * rad) { const t = Pr.distanceTo(r.origin) - Math.sqrt(Math.max(0, rad * rad - d2)); if (t < bt) { bt = t; best = r.at(Math.max(0, t), V()); } }
      }
      return best;   // in the creature's own space
    };
    R.update = (dt, hand) => { const was = SPEC; SPEC = R.spec; try { update(dt, hand); } finally { SPEC = was; } };
    function update(dt, hand) {
      const now = (U.uTime.value += dt);
      if (U.uGrow.value < 1) { R.growT += dt; U.uGrow.value = Math.min(1, R.growT / v('reef.growT', 2.5)); }
      const S = v('reef.size', 1);
      U.uSway.value = v('reef.sway', 0.12); U.uSpeed.value = v('reef.speed', 1); U.uCurrent.value.set(v('reef.current', 0.1), 0, v('reef.current', 0.1) * 0.4);
      U.uPush.value = v('reef.push', 0.6); U.uShy.value = v('reef.shy', 0.5); U.uRipAmp.value = v('reef.ripple', 0.7);
      U.uBend.value = R.bendOff ? 0 : v('reef.bend', 0.3) * 0.4 * S; U.uBendSpeed.value = v('reef.bendSpeed', 1); U.uWave.value = v('reef.wave', 0.3); U.uWaveK.value = 4 + v('reef.waveCount', 2) * 6;
      U.uTipAmt.value = v('reef.tips', 0); U.uWax.value = v('reef.wax', 0.3); U.uSSS.value = v('reef.sss', 0.4); U.uStudio.value = v('reef.studio', 0); U.uFurHead.value = v('reef.furHead', 0); U.uRelief.value = v('reef.relief', 0.5); U.uTrans.value = v('reef.trans', 1); U.uRelSize.value = v('reef.reliefSize', 1) * v('reef.size', 1); U.uRidge.value = v('reef.ridges', 0.5); U.uHandR.value = 0.5 + R.reach * 1.5;
      if (hand) U.uHand.value.lerp(hand, Math.min(1, dt * 14)); else U.uHand.value.set(99, 99, 99);
      if (R.surge) R.group.position.sub(R.surge); R.surge = null;
      stepCoat(dt); swim(dt);
      const every = v('reef.breathe', 0); if (every && now - (R.lastBreath || 0) > every) { R.lastBreath = now; const s = R.segs[0]; if (s) R.pulse(s.a); }
      if (opts.float !== false) R.group.position.y = Math.sin(now * 0.6) * 0.06 * S;   // floating
      const key = STRUCT.map(k => v('reef.' + k)).join('|');
      if (key !== R.key) { R.key = key; R.build(); }
      else if (v('stage.shade', 0) + '|' + v('stage.bands', 3) + '|' + (v('reef.studio', 0) > 0) + '|' + qLevel() !== shadeAt) R.build();
      lightUp();
      backdrop();
    }
    { const was = SPEC; SPEC = R.spec; R.key = STRUCT.map(k => v('reef.' + k)).join('|'); SPEC = was; } R.build();
    return R;
  };
  KIT.REEF = { BODIES, PARTS, PALS, WHERE, LCOL, STRUCT, snapshot: () => Object.fromEntries(KNOBS().map(k => ['reef.' + k.id, LAB.get('reef.' + k.id)])) };

  const part = (pre, label, value, off) => ({ id: pre + 'part', label, help: (off ? 'OFF, or ' : '') + 'SPINE, BEAD, TUBE (polyps), CUP, PETAL, HAIR, STALK (a ball on a stem), FRILL (a ruffle along the body), DISCS (stacked on a stem), FINGER, SCALE (lying along the body), ROD, HEAP (cups piled up)',
    min: 0, max: PARTS.length - (off ? 0 : 1), step: 1, value, fmt: (x) => (off ? ['OFF', ...PARTS][x] : PARTS[x]) });
  const where = (pre, value) => ({ id: pre + 'where', label: 'Where', help: 'ALL over, ROOT, MIDDLE, TIPS, a RIDGE along the top, the EDGES (both sides), ENDS (pom-poms at the free ends), PATCHES, HEAD (a pom-pom at its first end), BANDS (rings round it)', min: 0, max: WHERE.length - 1, step: 1, value, fmt: (x) => WHERE[x] });
  const fin = (id, label) => ({ id, label, help: 'How it takes the light: PLAIN, MATTE, WAX, VELVET, IRON (rusty metal), GLOSS (wet), SOAP (film colours)', min: 0, max: FIN.length - 1, step: 1, value: 0, fmt: (x) => FIN[x] });
  const lcol = (pre, value) => ({ id: pre + 'col', label: 'Colour', help: 'RAMP (the palette ramp), TIP colour, LIGHT end of the ramp, BODY colour, CONTRAST (the opposite hue), DARK, PALE', min: 0, max: LCOL.length - 1, step: 1, value, fmt: (x) => LCOL[x] });
  // a random species: the knobs Mutate rolls (a body, parts, layers, palette, fur, motion)
  KIT.REEF.random = () => {
  const r = Math.random, pick = (n) => Math.floor(r() * n), P = { BODIES, PARTS, PALS, WHERE };
    // weighted by her journal: CORAL is the favourite; BLOBS came out as random balls and bulges; a coat of FRILLs is too busy;
    // the HEAD zone (a ball of parts at one end) looked stuck on. Fewer ingredients at once.
    const finR = () => (r() < 0.45 ? 0 : 1 + pick(6));   // a finish now and then: mixed materials
    const weighted = (w) => { let x = r() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < w.length; i++) if ((x -= w[i]) < 0) return i; return 0; };
    const body = weighted([0.1, 0.3, 0.1, 0.05, 0.1, 0.08, 0.07, 0.05, 0.07, 0.08, 0.06, 0.15, 0.07, 0.06]), coat = P.PARTS.map((_, i) => i).filter(i => i !== 7), part = coat[pick(coat.length)], zone = () => pick(P.WHERE.length - 1);
    const lay = (pre, on) => on ? { [pre + 'part']: 1 + pick(P.PARTS.length), [pre + 'where']: zone(), [pre + 'density']: 200 + pick(15) * 100, [pre + 'len']: 0.1 + r() * 0.4, [pre + 'width']: 0.1 + r() * 0.5, [pre + 'col']: pick(7), [pre + 'fin']: finR() } : { [pre + 'part']: 0 };
    const vals = { 'reef.body': body, 'reef.part': part, 'reef.where': r() < 0.7 ? 0 : zone(), 'reef.col': r() < 0.7 ? 0 : pick(7), 'reef.fin': finR(), 'reef.accentFin': finR(), 'reef.bodyFin': finR(), 'reef.accentPart': pick(P.PARTS.length), 'reef.accent': r() < 0.6 ? 0 : 0.1 + r() * 0.3, 'reef.palette': pick(P.PALS.length),
      'reef.colourBy': pick(3), 'reef.len': part === 1 ? 0.05 + r() * 0.15 : 0.1 + r() * 0.45, 'reef.width': 0.1 + r() * 0.4, 'reef.splay': r() * 0.6, 'reef.comb': r() < 0.5 ? 0 : (r() - 0.3) * 1.4,
      'reef.taper': r(), 'reef.variety': r() * 0.8, 'reef.curl': r() * 1.2, 'reef.branch': r(), 'reef.thick': 0.6 + r() * 1.1, 'reef.tips': r() < 0.5 ? 0 : r(), 'reef.seed': 1 + pick(999),
      'reef.fur': r() < 0.5 ? 0 : 0.3 + r() * 0.9, 'reef.bend': 0.1 + r() * 0.2, 'reef.wave': r() < 0.8 ? 0 : 0.06 + r() * 0.12, 'reef.sway': 0.02 + r() * 0.04, 'reef.sss': 0.3 + r() * 0.4, 'reef.relief': 0.2 + r() * 0.9, 'reef.reliefSize': 0.5 + r() * 1.8, 'reef.ridges': r(),
      ...lay('reef.l2', r() < 0.65), ...lay('reef.l3', r() < 0.2) };
    // sometimes a ruffle or two, and finer fur
    Object.assign(vals, { 'reef.ruf': r() < 0.45 ? 1 + pick(4) : 0, 'reef.rufWidth': 0.15 + r() * 0.35, 'reef.rufWaves': 4 + r() * 14, 'reef.rufDepth': 0.2 + r() * 0.8, 'reef.rufIn': pick(5), 'reef.rufOut': pick(5),
      'reef.ruf2': r() < 0.25 ? 1 + pick(4) : 0, 'reef.ruf2Width': 0.15 + r() * 0.35, 'reef.ruf2Waves': 4 + r() * 14, 'reef.ruf2Depth': 0.2 + r() * 0.8, 'reef.ruf2In': pick(5), 'reef.ruf2Out': pick(5),
      'reef.furFine': vals['reef.fur'] ? 1 + r() * 2.5 : 1,
      // a head now and then: a small bulb on a worm, longer fur at one end only when there is fur
      'reef.head': body === 0 && r() < 0.3 ? 0.3 + r() * 0.35 : 0, 'reef.furHead': vals['reef.fur'] && r() < 0.25 ? 0.4 + r() * 0.8 : 0 });
    if (vals['reef.ruf'] || vals['reef.ruf2']) vals['reef.l3part'] = 0;   // a ruffle counts as an ingredient: then two layers at most
    return vals;
  };
  const KNOBS = () => [
    { id: 'seed', label: 'Species', help: 'Which one: every number is a different creature with the same knobs', min: 1, max: 999, step: 1, value: 1 },
    { id: 'body', label: 'Body', help: 'WORM, CORAL (branching), FAN (branching flat), BLOBS, STAR, SPIRAL, CHAIN (balls in a row), ARCH, CLUB (a head on a stalk), LOBES, SHEET (a wavy plate), ROSETTE (whorls of forking arms), TRUNK (a neck and a ribbed bell), PEBBLE (one smooth mass)', min: 0, max: BODIES.length - 1, step: 1, value: 0, fmt: (x) => BODIES[x] },
    { id: 'palette', label: 'Palette', help: 'Body colour, a ramp of three for the parts, and a tip colour', min: 0, max: PALS.length - 1, step: 1, value: 0, fmt: (x) => PALS[x][0] },
    part('', 'Coat', 0, false), where('', 0),
    { id: 'density', label: 'Coat amount', help: 'How many parts in the coat', min: 0, max: 8000, step: 100, value: 2500 },
    { id: 'len', label: 'Coat length', help: 'How long the coat\'s parts are', min: 0.05, max: 1.2, step: 0.05, value: 0.35 },
    { id: 'width', label: 'Coat width', help: 'How thick, for their length', min: 0.05, max: 1, step: 0.05, value: 0.25 }, lcol('', 0), fin('fin', 'Finish'),
    { id: 'accentPart', label: 'Accent parts', help: 'A second kind mixed into the coat, small, in the tip colour', min: 0, max: PARTS.length - 1, step: 1, value: 1, fmt: (x) => PARTS[x] },
    fin('accentFin', 'Accent finish'),
    { id: 'accent', label: 'Accent amount', help: 'How many of the coat\'s parts are the accent kind', min: 0, max: 0.6, step: 0.05, value: 0 },
    part('l2', 'Layer 2', 0, true), where('l2', 6),
    { id: 'l2density', label: 'Layer 2 amount', help: 'How many', min: 0, max: 6000, step: 100, value: 600 },
    { id: 'l2len', label: 'Layer 2 length', help: 'How long', min: 0.05, max: 1.2, step: 0.05, value: 0.3 },
    { id: 'l2width', label: 'Layer 2 width', help: 'How thick', min: 0.05, max: 1, step: 0.05, value: 0.2 }, lcol('l2', 1), fin('l2fin', 'Layer 2 finish'),
    part('l3', 'Layer 3', 0, true), where('l3', 4),
    { id: 'l3density', label: 'Layer 3 amount', help: 'How many', min: 0, max: 6000, step: 100, value: 600 },
    { id: 'l3len', label: 'Layer 3 length', help: 'How long', min: 0.05, max: 1.2, step: 0.05, value: 0.3 },
    { id: 'l3width', label: 'Layer 3 width', help: 'How thick', min: 0.05, max: 1, step: 0.05, value: 0.6 }, lcol('l3', 2), fin('l3fin', 'Layer 3 finish'),
    fin('bodyFin', 'Body finish'),
    { id: 'fur', label: 'Fur', help: 'Velvet on the body itself: stacked see-through shells (0 bare skin)', min: 0, max: 1.5, step: 0.05, value: 0 },
    { id: 'furLayers', label: 'Fur layers', help: 'More layers: smoother, longer strands, slower', min: 3, max: 32, step: 1, value: 8 },
    { id: 'furHead', label: 'Head fur', help: 'Fur this many times longer at its first end (a fluffy head)', min: 0, max: 6, step: 0.25, value: 0 },
    { id: 'furFine', label: 'Fur fineness', help: 'Thinner, more strands (velvet at 3 or 4)', min: 0.5, max: 5, step: 0.25, value: 1 },
    ...[['ruf', 'Ruffle', 0, 0.25, 6, 0.35, 4, 3, 0.3], ['ruf2', 'Ruffle 2', 0, 0.2, 9, 0.45, 2, 3, 0.4], ['ruf3', 'Ruffle 3', 0, 0.2, 10, 0.5, 3, 3, 0.8]].flatMap(([p, L, w0, wd, wv, dp, ci, co, lf]) => [
      { id: p, label: L, help: 'A frilled ribbon along the body: OFF, RIDGE (along the top), EDGES (both sides), BELLY, ALL ROUND', min: 0, max: RUF.length - 1, step: 1, value: w0, fmt: (x) => RUF[x] },
      { id: p + 'Width', label: L + ' width', help: 'How far it stands out', min: 0.05, max: 1, step: 0.01, value: wd },
      { id: p + 'Waves', label: L + ' waves', help: 'Ripples along it', min: 1, max: 30, step: 0.5, value: wv },
      { id: p + 'Depth', label: L + ' depth', help: 'How deep the ripples at its edge', min: 0, max: 1.2, step: 0.05, value: dp },
      { id: p + 'Lift', label: L + ' lift', help: 'EDGES: how far up the sides they grow (0: halfway round)', min: -1, max: 2, step: 0.05, value: lf },
      { id: p + 'In', label: L + ' base', help: 'Colour at its base: BODY, RAMP 1-3, TIP', min: 0, max: RCOL.length - 1, step: 1, value: ci, fmt: (x) => RCOL[x] },
      { id: p + 'Out', label: L + ' edge', help: 'Colour at its edge', min: 0, max: RCOL.length - 1, step: 1, value: co, fmt: (x) => RCOL[x] }]),
    { id: 'detail', label: 'Detail', help: 'Times every layer\'s amount: under 1 for an older phone, 2 or 3 on a laptop', min: 0.25, max: 4, step: 0.25, value: 1, fmt: (x) => '×' + x },
    { id: 'colourBy', label: 'Colour by', help: 'ALONG the body from root to tips, by LENGTH of each part, or SPECKLE at random', min: 0, max: 2, step: 1, value: 0, fmt: (x) => COLOUR_BY[x] },
    { id: 'tips', label: 'Tips', help: 'How much each part\'s tip takes the tip colour', min: 0, max: 1, step: 0.05, value: 0 },
    { id: 'variety', label: 'Variety', help: 'Some long, some short', min: 0, max: 1, step: 0.05, value: 0.4 },
    { id: 'taper', label: 'Taper', help: 'Shorter toward the ends and tips', min: 0, max: 1, step: 0.05, value: 0.5 },
    { id: 'splay', label: 'Splay', help: 'How messily they point: 0 straight out of the surface', min: 0, max: 1, step: 0.05, value: 0.3 },
    { id: 'comb', label: 'Comb', help: 'Laid along the body like fur (below 0: the other way)', min: -1.5, max: 1.5, step: 0.1, value: 0 },
    { id: 'jitter', label: 'Colour jitter', help: 'Each part a little lighter or darker', min: 0, max: 0.5, step: 0.05, value: 0.15 },
    { id: 'size', label: 'Size', help: 'How big the body is', min: 0.4, max: 2, step: 0.05, value: 1 },
    { id: 'thick', label: 'Thickness', help: 'How fat the body is', min: 0.3, max: 2.5, step: 0.05, value: 1 },
    { id: 'head', label: 'Head', help: 'WORM: a round bulb at its first end (0: none)', min: 0, max: 1.6, step: 0.05, value: 0 },
    { id: 'curl', label: 'Curl', help: 'How much it bends and winds', min: 0, max: 1.5, step: 0.05, value: 0.5 },
    { id: 'spread', label: 'Spread', help: 'Branches and lumps keep apart instead of crossing or curling into each other', min: 0, max: 1.5, step: 0.05, value: 0.7 },
    { id: 'branch', label: 'Branching', help: 'More branches, lumps or arms', min: 0, max: 1, step: 0.05, value: 0.5 },
    { id: 'bend', label: 'Bend', help: 'The whole body moving: a worm undulates, coral and arms sway from the root', min: 0, max: 2, step: 0.05, value: 0.4 },
    { id: 'bendSpeed', label: 'Bend speed', help: 'How fast the body moves', min: 0, max: 3, step: 0.1, value: 0.8 },
    { id: 'wave', label: 'Wave', help: 'Bands of parts closing and opening, travelling along the body', min: 0, max: 1, step: 0.05, value: 0.35 },
    { id: 'waveCount', label: 'Waves', help: 'How many bands at once', min: 0, max: 3, step: 0.5, value: 1 },
    { id: 'sway', label: 'Sway', help: 'Each part waving on its own', min: 0, max: 0.6, step: 0.02, value: 0.12 },
    { id: 'current', label: 'Current', help: 'All bending one way, like water flowing past', min: 0, max: 0.8, step: 0.05, value: 0.1 },
    { id: 'speed', label: 'Sway speed', help: 'How fast the parts move', min: 0, max: 4, step: 0.1, value: 1 },
    { id: 'push', label: 'Lean away', help: 'Parts bending away from your hand', min: 0, max: 1.5, step: 0.05, value: 0.6 },
    { id: 'shy', label: 'Shy', help: 'Parts pulling in where your hand is, like polyps hiding', min: 0, max: 1, step: 0.05, value: 0.5 },
    { id: 'ripple', label: 'Ripple', help: 'How hard a pulse makes the parts flinch as it spreads', min: 0, max: 1, step: 0.05, value: 0.7 },
    { id: 'breathe', label: 'Breathe', help: 'A pulse by itself every few seconds from the root', min: 0, max: 10, step: 0.5, value: 0, fmt: (x) => (x ? x + ' s' : 'OFF') },
    { id: 'growT', label: 'Grow time', help: 'Seconds to grow in from the root', min: 0.5, max: 8, step: 0.5, value: 2.5 },
    { id: 'skin', label: 'Skin', help: 'One smooth skin over the whole body, branches melting into each other; higher, a softer web where they meet. 0: tubes and balls', min: 0, max: 2, step: 0.05, value: 0.6 },
    { id: 'lock', label: 'Lock', help: 'What Mutate keeps: NOTHING, the BODY (its shape), or the PARTS (everything else)', min: 0, max: 2, step: 1, value: 0, fmt: (x) => ['NOTHING', 'BODY', 'PARTS'][x] },
    { id: 'count', label: 'Count', help: 'How many arms, balls, lobes, trunks or turns (0: its own)', min: 0, max: 12, step: 1, value: 0, fmt: (x) => (x ? String(x) : 'OWN') },
    { id: 'layout', label: 'Layout', help: 'How the layers share the body: OWN (each its Where), CROWNS (the tallest on top), PATCHES, BANDS, SIDES (top, middle, underneath), ENDS (one end to the other), PARTS (each ball or arm its own)', min: 0, max: LAYOUTS.length - 1, step: 1, value: 0, fmt: (x) => LAYOUTS[x] },
    { id: 'swim', label: 'Swim', help: 'How hard it swims, its own way (Gait); 0 keeps it still', min: 0, max: 2, step: 0.05, value: 1 },
    { id: 'gait', label: 'Gait', help: 'AUTO (its body chooses), STILL, JET (squeezes and coasts), SCREW (turns about its axis), ROW (its coat beats), RIPPLE (waves along its edges), SQUEEZE (ring after ring), TADPOLE, CLAP, UNDULATE, BRANCHES (rows with them)', min: 0, max: 10, step: 1, value: 0, fmt: (x) => GAITS[x] },
    { id: 'coat', label: 'Springs', help: 'The parts on springs: they lag behind the current, swing back, and part round your hand and ripples. 0: the plain sway', min: 0, max: 2, step: 0.05, value: 1 },
    { id: 'trans', label: 'Light through', help: 'Warm light shining through thin flesh, frills and tips, most when lit from behind (HIGH and up)', min: 0, max: 2.5, step: 0.05, value: 1 },
    { id: 'motes', label: 'Specks', help: 'Specks drifting round it, soft and big when out of focus', min: 0, max: 2, step: 0.05, value: 0.6 },
    { id: 'bounce', label: 'Colour bounce', help: 'Light bouncing between parts, tinted by their colour (HIGH and up)', min: 0, max: 2, step: 0.05, value: 1 },
    { id: 'soft', label: 'Soft flesh', help: 'Light spreading a little inside the flesh, red furthest (HIGH and up)', min: 0, max: 1.5, step: 0.05, value: 0.7 },
    { id: 'blur', label: 'Lens blur', help: 'Blur on what is nearer or further than the creature (HIGH and up)', min: 0, max: 2, step: 0.05, value: 0.6 },
    { id: 'ao', label: 'Crease shade', help: 'Darker in creases and between parts, from the depth of the picture (HIGH and up)', min: 0, max: 2, step: 0.05, value: 1 },
    { id: 'relief', label: 'Relief', help: 'Tiny bumps on the surface that catch the light: pores and grain', min: 0, max: 2, step: 0.05, value: 0.5 },
    { id: 'reliefSize', label: 'Relief size', help: 'How big the bumps are', min: 0.2, max: 4, step: 0.05, value: 1 },
    { id: 'ridges', label: 'Grain to ridges', help: 'Round pores and grain, or fine ridges running across', min: 0, max: 1, step: 0.05, value: 0.5 },
    { id: 'wax', label: 'Wax', help: 'Light seeming to glow through the edges (soft, waxy)', min: 0, max: 1.2, step: 0.05, value: 0.3 },
    { id: 'quality', label: 'Quality', help: 'AUTO (HIGH), PHONE (quicker), HIGH (shadows on itself, mottling, strands that shine, light through thin edges), ULTRA (sharper shadows)', min: 0, max: 3, step: 1, value: 0, fmt: (x) => ['AUTO', 'PHONE', 'HIGH', 'ULTRA'][x] },
    { id: 'studio', label: 'Studio light', help: 'Soft light from all round, like a photo studio, and film-like colour (Stage shade SOFT)', min: 0, max: 1.5, step: 0.05, value: 0 },
    { id: 'sss', label: 'Glow through', help: 'Shadows filled with the colour itself instead of grey, as if light passes through', min: 0, max: 1.5, step: 0.05, value: 0.4 },
    { id: 'backdrop', label: 'Backdrop', help: 'Studio sweep: LIGHT, DARK, WARM, NONE (the Stage sky), GREY', min: 0, max: BACKS.length - 1, step: 1, value: 0, fmt: (x) => BACKS[x][0] }
  ];
  LAB.shelf('reef', 'Reef', KNOBS);
  // Breeding: a kid takes the body of one parent (its shape knobs, and how it is staged) and every other trait of the
  // other (parts, layers, colours, finishes, fur, frills, motion), then a few numbers are nudged; wild nudges more
  // and more often rolls a new individual of the body's kind (a new seed)
  const BODYK = ['seed', 'body', 'size', 'thick', 'curl', 'branch', 'spread', 'skin', 'head', 'taper', 'tips', 'count'];
  const LOOKK = ['quality', 'studio', 'backdrop', 'ao', 'bounce', 'soft', 'blur', 'motes', 'growT'];   // how it's shown, not what it is: never nudged
  KIT.REEF.BODYK = BODYK;
  KIT.REEF.breed = (a, b, wild = 0) => {
    const kid = { ...a, ...b };
    for (const k of BODYK) if (('reef.' + k) in a) kid['reef.' + k] = a['reef.' + k];
    for (const k in a) if (!k.startsWith('reef.')) kid[k] = a[k];
    const nums = KNOBS().filter(q => !q.fmt && !BODYK.includes(q.id) && !LOOKK.includes(q.id));
    for (let i = 0, n = 2 + Math.round(wild * 4); i < n; i++) {
      const q = nums[Math.floor(Math.random() * nums.length)], id = 'reef.' + q.id, cur = kid[id] ?? q.value;
      const nv = cur + (Math.random() - 0.5) * (q.max - q.min) * (0.12 + wild * 0.25);
      kid[id] = Math.max(q.min, Math.min(q.max, Math.round(nv / q.step) * q.step));
    }
    if (Math.random() < 0.4 + wild * 0.4) kid['reef.seed'] = 1 + Math.floor(Math.random() * 999);
    return kid;
  };
})();
