// Ingredient: Paper. A sheet you can grab, fold, crease, cut and crumple, that keeps what you did to it.
//   The sheet is a fine mesh of triangles (Grain: points across). Position-based dynamics, a few small steps a frame:
//   - sticks along every triangle edge keep it from stretching (paper doesn't);
//   - hinges: every inner edge measures its own fold angle (signed: mountain or valley) and turns its two triangles back
//     toward the angle it remembers; plus sticks along straight lines (each point to the one two along) for stiffness
//     over bigger distances (Stiffness). Real paper bends more easily along its grain: hinges whose edge runs with the
//     grain (the sheet's left-right) are softer by the type's grain ratio;
//   - memory: fold a hinge past Yield (degrees) and it remembers the new angle, mountain or valley, so a fold stays
//     folded the way it was folded and a crumple stays crumpled (Memory: how fast);
//   - Paper type sets all of these together (Tissue, Printer, Origami, Newsprint, Card, Foil); the knobs under it scale
//     the type (x1 is the type as it is);
//   - air pushes back on the sheet's face, so it floats and flutters as it falls (Air); a table, with Friction;
//   - points keep a little apart from each other, so it doesn't pass through itself much (cheap: points, not faces).
//   Cutting splits every triangle the cut crosses into new triangles on each side, with new points along the cut,
//   so cuts are clean lines (they stop at the last whole triangle).
// const P = KIT.paper(scene, { y }); P.step(dt); P.grab(point) / P.drag(target) / P.drop(); P.cut(uvA, uvB);
// P.press(point, radius, iron) (flatten; iron also takes creases out); P.crumple(point, radius, dt); P.pick(raycaster).
(() => {
  const game = LAB.game, T = game.THREE;
  const v = (id, d) => LAB.get(id) ?? d;
  const PAPERS = [['ORIGAMI', 0xd8413a, 0xf4ecd8], ['KAMI BLUE', 0x2f6fd0, 0xf4f1e8], ['KRAFT', 0xb58a5a, 0x9c7448], ['NEWS', 0xe7e3d6, 0xd2cdbd], ['WHITE', 0xf6f3ea, 0xe9e5da],
    ['GOLD FOIL', 0xe8b64a, 0xf2efe6], ['PINK', 0xff4fd8, 0xffe6f7], ['INK', 0x1b1a22, 0xf4ecd8]];
  // [name, stiffness, memory, yield (degrees), air, weight, grain ratio (across the grain is this much stiffer)]
  const TYPES = [['TISSUE', 0.05, 0.25, 20, 0.95, 0.4, 1.2], ['PRINTER', 0.5, 0.45, 10, 0.5, 1, 1.4], ['ORIGAMI', 0.35, 0.8, 4, 0.55, 0.8, 1.2],
    ['NEWSPRINT', 0.25, 0.9, 2, 0.6, 0.8, 1.6], ['CARD', 0.9, 0.3, 18, 0.3, 1.6, 1.8], ['FOIL', 0.4, 1, 0.5, 0.2, 1.2, 1]];
  const type = () => TYPES[v('paper.type', 2)];
  // Detail: how fine the sheet is, and whether it collides with itself properly (points against whole triangles) or
  // cheaply (points keep apart). AUTO measures this device once and picks the finest level that keeps physics under
  // about 7 ms a frame (kept in localStorage ha.paper.detail).
  const DETAILS = [['AUTO'], ['PHONE', 32, false], ['LAPTOP', 64, true], ['ULTRA', 96, true]];
  const autoLevel = () => { try { return Math.max(1, Math.min(3, +localStorage.getItem('ha.paper.detail') || 1)); } catch (e) { return 1; } };
  const level = () => { const d = v('paper.detail', 0); return d ? d : autoLevel(); };
  KIT.paperLevel = () => DETAILS[level()];
  const key = (a, b) => (a < b ? a * 1048576 + b : b * 1048576 + a);

  KIT.paper = (scene, at = {}) => {
    const P = { n: 0, cap: 0, x: null, xp: null, vel: null, uv: null, w: null, tris: [], st: null, hg: null, sk: null, rest: new Map(), ang: new Map(), border: [], grabbed: null,
      table: at.y || 0, size: 0, sp: 0, thick: 0 };
    // ---- drawing: front and back faces in their own colours, a dark line round every edge, an invisible mesh to point at
    const geo = new T.BufferGeometry(), front = KIT.mesh(geo, 0xffffff, { outline: false }), back = KIT.mesh(geo, 0xffffff, { outline: false, side: T.BackSide });
    front.frustumCulled = back.frustumCulled = false; scene.add(front, back);
    const lineGeo = new T.BufferGeometry(), lines = new T.LineSegments(lineGeo, new T.LineBasicMaterial({ color: 0x15131a })); lines.frustumCulled = false; scene.add(lines);
    const pickMesh = new T.Mesh(geo, new T.MeshBasicMaterial({ side: T.DoubleSide }));
    const grow = (need) => {
      if (need <= P.cap) return;
      const cap = Math.ceil(need * 1.5), cp = (a, k) => { const b = new Float32Array(cap * k); if (a) b.set(a); return b; };
      P.x = cp(P.x, 3); P.xp = cp(P.xp, 3); P.vel = cp(P.vel, 3); P.uv = cp(P.uv, 2); P.w = cp(P.w, 1); P.cap = cap;
      geo.setAttribute('position', new T.BufferAttribute(new Float32Array(cap * 3), 3).setUsage(T.DynamicDrawUsage));
      geo.setAttribute('uv', new T.BufferAttribute(new Float32Array(cap * 2), 2));
      geo.deleteAttribute('normal');   // worked out again at the new size
      geo.boundingSphere = new T.Sphere(new T.Vector3(), 1e4);
    };
    const addPoint = (x, y, z, u, w, vx = 0, vy = 0, vz = 0) => {
      grow(P.n + 1); const i = P.n++;
      P.x.set([x, y, z], i * 3); P.xp.set([x, y, z], i * 3); P.vel.set([vx, vy, vz], i * 3); P.uv.set([u, w], i * 2); P.w[i] = 1; return i;
    };
    // a remembered (bent) length is never longer than the paper flat: folding only brings points closer. Without this,
    // a stretch the solver hadn't caught up with got remembered, pushed further, remembered again, and blew up
    const remember = (i, r) => { P.skR[i] = Math.max(0, Math.min(P.skF[i], r)); };
    const dist = (a, b) => Math.hypot(P.x[a * 3] - P.x[b * 3], P.x[a * 3 + 1] - P.x[b * 3 + 1], P.x[a * 3 + 2] - P.x[b * 3 + 2]);
    const flat = (a, b) => Math.hypot(P.uv[a * 2] - P.uv[b * 2], P.uv[a * 2 + 1] - P.uv[b * 2 + 1]) * P.size;
    // ---- a new sheet, flat on the table
    P.reset = () => {
      const L = DETAILS[level()], res = L[1], size = v('paper.size', 0.8);
      P.level = level(); P.triCollide = L[2]; P.frames = 0; P.msSum = 0; P.touched = false;
      P.n = 0; P.cap = 0; P.x = null; P.xp = null; P.vel = null; P.uv = null; P.w = null; P.tris = []; P.rest = new Map(); P.ang = new Map(); P.hgKey = null; P.skKey = null; P.grabbed = null;
      P.size = size; P.sp = size / res; P.thick = P.sp * 0.3;
      for (let j = 0; j <= res; j++) for (let i = 0; i <= res; i++) addPoint((i / res - 0.5) * size, P.table + P.thick, (j / res - 0.5) * size, i / res, j / res);
      const id = (i, j) => j * (res + 1) + i;
      for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {   // diagonals alternate, so it bends the same every way
        const a = id(i, j), b = id(i + 1, j), c = id(i + 1, j + 1), d = id(i, j + 1);
        if ((i + j) % 2) P.tris.push([a, d, c], [a, c, b]); else P.tris.push([a, d, b], [b, d, c]);
      }
      rebuild(true);
    };
    // ---- the sticks, worked out from the triangles (after every cut too)
    // What's remembered lives in flat number arrays while it runs (fast), and in maps by point pair between rebuilds
    // (so a cut, which renumbers the sticks, keeps every remembered fold).
    function keep() {
      if (P.hgKey) for (let i = 0; i < P.hgKey.length; i++) P.ang.set(P.hgKey[i], P.hgA[i]);
      if (P.skKey) for (let i = 0; i < P.skKey.length; i++) P.rest.set(P.skKey[i], P.skR[i]);
    }
    function rebuild(fresh) {
      keep();
      const edges = new Map();
      P.tris.forEach((t, ti) => { for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], kk = key(a, b);
        let e = edges.get(kk); if (!e) edges.set(kk, (e = { a, b, opp: [] })); e.opp.push(c); } });
      const st = [], hg = [], border = [];
      const restOf = (a, b) => { const kk = key(a, b); if (!P.rest.has(kk)) P.rest.set(kk, fresh ? flat(a, b) : Math.min(flat(a, b), dist(a, b))); return kk; };
      const nb = new Map();   // neighbours, for the straight-line sticks
      for (const e of edges.values()) {
        st.push(e.a, e.b, flat(e.a, e.b));
        if (e.opp.length === 2) {   // a hinge: edge a-b, the two points opposite it c and d; its remembered angle; how much it runs with the grain
          const kk = key(e.a, e.b); if (!P.ang.has(kk)) P.ang.set(kk, fresh ? 0 : angle(e.a, e.b, e.opp[0], e.opp[1]));
          const du = P.uv[e.b * 2] - P.uv[e.a * 2], dv = P.uv[e.b * 2 + 1] - P.uv[e.a * 2 + 1];
          hg.push(e.a, e.b, e.opp[0], e.opp[1], kk, Math.abs(du) / (Math.hypot(du, dv) || 1));
        } else border.push(e.a, e.b);
        (nb.get(e.a) || nb.set(e.a, []).get(e.a)).push(e.b); (nb.get(e.b) || nb.set(e.b, []).get(e.b)).push(e.a);
      }
      // each point to the next-but-one along a straight line through it
      const sk = [], seen = new Set();
      for (const [b, list] of nb) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], c = list[j], ax = P.uv[a * 2] - P.uv[b * 2], ay = P.uv[a * 2 + 1] - P.uv[b * 2 + 1], cx = P.uv[c * 2] - P.uv[b * 2], cy = P.uv[c * 2 + 1] - P.uv[b * 2 + 1];
        const d = (ax * cx + ay * cy) / (Math.hypot(ax, ay) * Math.hypot(cx, cy) || 1);
        if (d < -0.97) { const kk = key(a, c); if (seen.has(kk)) continue; seen.add(kk); restOf(a, c); sk.push(a, c, kk, flat(a, c)); }
      }
      P.st = Float64Array.from(st);
      const nh = hg.length / 6; P.hg = new Int32Array(nh * 4); P.hgKey = new Array(nh); P.hgA = new Float64Array(nh); P.hgG = new Float64Array(nh);
      for (let i = 0; i < nh; i++) { for (let q = 0; q < 4; q++) P.hg[i * 4 + q] = hg[i * 6 + q]; P.hgKey[i] = hg[i * 6 + 4]; P.hgA[i] = P.ang.get(hg[i * 6 + 4]); P.hgG[i] = hg[i * 6 + 5]; }
      const ns = sk.length / 4; P.sk = new Int32Array(ns * 2); P.skKey = new Array(ns); P.skR = new Float64Array(ns); P.skF = new Float64Array(ns);
      for (let i = 0; i < ns; i++) { P.sk[i * 2] = sk[i * 4]; P.sk[i * 2 + 1] = sk[i * 4 + 1]; P.skKey[i] = sk[i * 4 + 2]; P.skR[i] = P.rest.get(sk[i * 4 + 2]); P.skF[i] = sk[i * 4 + 3]; }
      P.border = border;
      const idx = []; for (const t of P.tris) idx.push(t[0], t[1], t[2]);
      geo.setIndex(idx); lineGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(border.length * 3), 3).setUsage(T.DynamicDrawUsage));
    }
    // ---- one frame of physics, in steps of at most 1/120 s
    P.step = (dt) => {
      const t0 = performance.now();
      const n = Math.max(1, Math.min(4, Math.ceil(dt / (1 / 120)))), h = dt / n, iters = Math.round(v('paper.iters', 8));
      const ty = type(), g = -9.8 * ty[5] * v('paper.weight', 1), air = Math.min(1, ty[4] * v('paper.air', 1)), fr = v('paper.friction', 0.6);
      const stiff = Math.max(0.003, Math.min(1, ty[1] * v('paper.stiff', 1))), kb = 1 - Math.pow(1 - stiff, 1 / iters), grain = ty[6];
      const mem = Math.min(1, ty[2] * v('paper.memory', 1)), yieldA = (ty[3] * v('paper.yield', 1) * Math.PI) / 180, yieldD = P.sp * 0.05 * v('paper.yield', 1);
      const N = geo.attributes.normal ? geo.attributes.normal.array : null, X = P.x, XP = P.xp, V = P.vel, W = P.w, floor = P.table + P.thick;
      for (let s = 0; s < n; s++) {
        for (let i = 0; i < P.n; i++) {
          const o = i * 3; XP[o] = X[o]; XP[o + 1] = X[o + 1]; XP[o + 2] = X[o + 2];
          if (!W[i]) continue;
          V[o + 1] += g * h;
          if (N && i * 3 + 2 < N.length) { const vn = V[o] * N[o] + V[o + 1] * N[o + 1] + V[o + 2] * N[o + 2], k = Math.min(1, air * 25 * h) * vn; V[o] -= N[o] * k; V[o + 1] -= N[o + 1] * k; V[o + 2] -= N[o + 2] * k; }
          X[o] += V[o] * h; X[o + 1] += V[o + 1] * h; X[o + 2] += V[o + 2] * h;
        }
        if (P.grabbed) carry();
        if (P.tool) P.tool(h);
        for (let it = 0; it < iters; it++) {
          solveSt(); hinges(kb, grain); solveSk(kb * 0.35);
          for (let i = 0; i < P.n; i++) if (X[i * 3 + 1] < floor) X[i * 3 + 1] = floor;
        }
        hashPoints();
        apart();
        if (P.triCollide) faces();
        for (let i = 0; i < P.n; i++) {
          const o = i * 3; if (!W[i]) { V[o] = V[o + 1] = V[o + 2] = 0; continue; }
          V[o] = (X[o] - XP[o]) / h * 0.998; V[o + 1] = (X[o + 1] - XP[o + 1]) / h * 0.998; V[o + 2] = (X[o + 2] - XP[o + 2]) / h * 0.998;
          const sp2 = V[o] * V[o] + V[o + 1] * V[o + 1] + V[o + 2] * V[o + 2];   // a speed limit: stiff paper squeezed hard could otherwise fly apart
          if (sp2 > 36) { const k = 6 / Math.sqrt(sp2); V[o] *= k; V[o + 1] *= k; V[o + 2] *= k; }
          if (X[o + 1] <= floor + 1e-4) { const k = Math.exp(-fr * 12 * h); V[o] *= k; V[o + 2] *= k; if (V[o + 1] < 0) V[o + 1] = 0; }   // friction per second, not per step
          if (touch[i]) { const k = Math.exp(-40 * h); V[o] *= k; V[o + 1] *= k; V[o + 2] *= k; }   // paper rubbing on paper: layers in contact lose their speed (no endless buzzing in a crumple)
        }
        // memory: a bending stick pushed past Yield takes on its new length
        const rate = Math.min(1, mem * mem * 60 * h);
        if (rate > 0) {
          const H = P.hg, A = P.hgA, min2 = P.sp * P.sp * 0.0025;   // hinges remember their angle, signed: a valley stays a valley
          for (let i = 0; i < A.length; i++) {
            const now = angle(H[i * 4], H[i * 4 + 1], H[i * 4 + 2], H[i * 4 + 3]);
            if (Uu < min2 || Ww < min2) continue;
            const diff = wrap(now - A[i]);
            if (diff > yieldA || diff < -yieldA) A[i] = clampA(A[i] + (diff - Math.sign(diff) * yieldA) * rate);
          }
          const S = P.sk, R = P.skR;
          for (let i = 0; i < R.length; i++) { const d = dist(S[i * 2], S[i * 2 + 1]), diff = d - R[i]; if (diff > yieldD || diff < -yieldD) remember(i, R[i] + (diff - Math.sign(diff) * yieldD) * rate); }
        }
      }
      draw();
      // AUTO: after 60 frames at the phone level, see how much room there is and step up (only before you've touched it)
      P.frames++; P.msSum += performance.now() - t0;
      if (!v('paper.detail', 0) && P.frames === 60 && !P.touched) {
        const per = P.msSum / 60, n32 = 33 * 33, pick = per * ((97 * 97) / n32) * 2.2 < 7 ? 3 : per * ((65 * 65) / n32) * 2.2 < 7 ? 2 : 1;
        try { if (P.level === 1 || pick > P.level) localStorage.setItem('ha.paper.detail', String(pick)); } catch (e) {}
        P.measured = { msPerFrame: +per.toFixed(2), picked: DETAILS[pick][0] };
        if (pick !== P.level && P.level === 1) { P.reset(); if (P.onLevel) P.onLevel(DETAILS[pick][0]); }
      }
    };
    // the sticks along every edge: [a, b, rest] (paper doesn't stretch)
    function solveSt() {
      const X = P.x, W = P.w, L = P.st;
      for (let j = 0; j < L.length; j += 3) {
        const ia = L[j], ib = L[j + 1], wa = W[ia], wb = W[ib], ws = wa + wb; if (!ws) continue;
        const a = ia * 3, b = ib * 3, dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9, c = (d - L[j + 2]) / (d * ws);
        X[a] += dx * c * wa; X[a + 1] += dy * c * wa; X[a + 2] += dz * c * wa; X[b] -= dx * c * wb; X[b + 1] -= dy * c * wb; X[b + 2] -= dz * c * wb;
      }
    }
    // the straight-line sticks (each point to the next-but-one), with remembered lengths
    function solveSk(k) {
      const X = P.x, W = P.w, S = P.sk, R = P.skR;
      for (let i = 0; i < R.length; i++) {
        const ia = S[i * 2], ib = S[i * 2 + 1], wa = W[ia], wb = W[ib], ws = wa + wb; if (!ws) continue;
        const a = ia * 3, b = ib * 3, dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9, c = (k * (d - R[i])) / (d * ws);
        X[a] += dx * c * wa; X[a + 1] += dy * c * wa; X[a + 2] += dz * c * wa; X[b] -= dx * c * wb; X[b + 1] -= dy * c * wb; X[b + 2] -= dz * c * wb;
      }
    }
    // ---- hinges: the fold angle at edge a-b between triangles a-b-c and a-b-d. 0 is flat; turning d's triangle
    // the right-handed way round the edge (a to b) makes it bigger. Folded flat is about +-180 degrees.
    // angle() leaves the edge's direction (ex, ey, ez) and how far c and d sit off the edge (Uu, Ww, squared) for turn()
    let ex = 0, ey = 0, ez = 0, Uu = 0, Ww = 0;
    const wrap = (x) => (x > Math.PI ? x - 2 * Math.PI : x < -Math.PI ? x + 2 * Math.PI : x);
    const clampA = (x) => Math.max(-Math.PI + 0.03, Math.min(Math.PI - 0.03, x));   // never quite through itself
    function angle(a, b, c, d) {
      const X = P.x, ao = a * 3, bo = b * 3, co = c * 3, dd = d * 3;
      ex = X[bo] - X[ao]; ey = X[bo + 1] - X[ao + 1]; ez = X[bo + 2] - X[ao + 2]; const L = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1e-9; ex /= L; ey /= L; ez /= L;
      let ux = X[co] - X[ao], uy = X[co + 1] - X[ao + 1], uz = X[co + 2] - X[ao + 2], t = ux * ex + uy * ey + uz * ez; ux -= ex * t; uy -= ey * t; uz -= ez * t;
      let wx = X[dd] - X[ao], wy = X[dd + 1] - X[ao + 1], wz = X[dd + 2] - X[ao + 2]; t = wx * ex + wy * ey + wz * ez; wx -= ex * t; wy -= ey * t; wz -= ez * t;
      Uu = ux * ux + uy * uy + uz * uz; Ww = wx * wx + wy * wy + wz * wz;
      const cx = -uy * wz + uz * wy, cy = -uz * wx + ux * wz, cz = -ux * wy + uy * wx;   // (-u) x w
      return Math.atan2(ex * cx + ey * cy + ez * cz, -(ux * wx + uy * wy + uz * wz));
    }
    function turn(p, a, phi) {   // point p turned by phi round the line through a along the edge (Rodrigues)
      const X = P.x, o = p * 3, ao = a * 3, vx = X[o] - X[ao], vy = X[o + 1] - X[ao + 1], vz = X[o + 2] - X[ao + 2], c = Math.cos(phi), s = Math.sin(phi);
      const kx = ey * vz - ez * vy, ky = ez * vx - ex * vz, kz = ex * vy - ey * vx, d = (ex * vx + ey * vy + ez * vz) * (1 - c);
      X[o] = X[ao] + vx * c + kx * s + ex * d; X[o + 1] = X[ao + 1] + vy * c + ky * s + ey * d; X[o + 2] = X[ao + 2] + vz * c + kz * s + ez * d;
    }
    function hinges(kb, grain) {
      const H = P.hg, A = P.hgA, G = P.hgG, W = P.w, X = P.x, min2 = P.sp * P.sp * 0.0025;
      for (let i = 0; i < A.length; i++) {
        const a = H[i * 4], b = H[i * 4 + 1], c = H[i * 4 + 2], d = H[i * 4 + 3], wc = W[c], wd = W[d], ws = wc + wd; if (!ws) continue;
        const now = angle(a, b, c, d);
        if (Uu < min2 || Ww < min2) continue;   // a triangle too thin to measure (left along a cut): no reliable angle
        const delta = wrap(A[i] - now); if (delta < 1e-5 && delta > -1e-5) continue;
        const kk = Math.min(0.5, kb * (1 + (grain - 1) * (1 - G[i])));   // across the grain: stiffer (capped: one hinge can't overcorrect)
        // turn the two wings, then move the edge's two points the other way by the same total, so a hinge never pushes
        // the paper along (without this, stiff card slowly curled and spun itself)
        const c3 = c * 3, d3 = d * 3, cx = X[c3], cy = X[c3 + 1], cz = X[c3 + 2], dx0 = X[d3], dy0 = X[d3 + 1], dz0 = X[d3 + 2];
        const step = Math.max(-0.15, Math.min(0.15, kk * delta));   // at most about 9 degrees a round: a big error is fixed over several rounds, not by flinging a point
        turn(d, a, step * (wd / ws)); turn(c, a, -step * (wc / ws));
        const wa = W[a], wb = W[b], we = wa + wb;
        if (we) {
          const mx = (X[c3] - cx) + (X[d3] - dx0), my = (X[c3 + 1] - cy) + (X[d3 + 1] - dy0), mz = (X[c3 + 2] - cz) + (X[d3 + 2] - dz0), a3 = a * 3, b3 = b * 3, fa = wa / we, fb = wb / we;
          X[a3] -= mx * fa; X[a3 + 1] -= my * fa; X[a3 + 2] -= mz * fa; X[b3] -= mx * fb; X[b3 + 1] -= my * fb; X[b3 + 2] -= mz * fb;
        }
      }
    }
    // ---- a spatial hash of the points, rebuilt each step in flat arrays: cell size about one gap
    let hSize = 0, hStart = null, hItems = null, hCell = 0, hInv = 0, touch = new Uint8Array(0);   // touch: pushed by another layer this step
    const hkey = (x, y, z) => (((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) >>> 0) & (hSize - 1);
    function hashPoints() {
      const X = P.x, n = P.n; hCell = P.sp * 0.9; hInv = 1 / hCell;
      let size = 1024; while (size < n * 2) size *= 2;
      if (size !== hSize || !hItems || hItems.length < n) { hSize = size; hStart = new Int32Array(size + 1); hItems = new Int32Array(Math.max(n, 16) * 2); }
      hStart.fill(0); if (touch.length < n) touch = new Uint8Array(P.cap); else touch.fill(0);
      for (let i = 0; i < n; i++) hStart[hkey(Math.floor(X[i * 3] * hInv), Math.floor(X[i * 3 + 1] * hInv), Math.floor(X[i * 3 + 2] * hInv)) + 1]++;
      for (let i = 0; i < size; i++) hStart[i + 1] += hStart[i];
      const fill = hStart.slice(0, size);
      for (let i = 0; i < n; i++) hItems[fill[hkey(Math.floor(X[i * 3] * hInv), Math.floor(X[i * 3 + 1] * hInv), Math.floor(X[i * 3 + 2] * hInv))]++] = i;
    }
    // points keep a little apart (the cheap self-collision)
    function apart() {
      const X = P.x, W = P.w, U = P.uv, m = P.sp * 0.9, m2 = m * m, nb = (2.3 * P.sp / P.size) ** 2;   // near a whole gap: layers of a fold can't slip between each other's points
      // points close on the paper itself (within about two gaps: neighbours, hinge wings) are left to the sticks and hinges:
      // pushing those apart too would fight every sharp crease forever (the buzz in a crumple), and squeeze a fresh cut open
      for (let i = 0; i < P.n; i++) {
        const o = i * 3, cx = Math.floor(X[o] * hInv), cy = Math.floor(X[o + 1] * hInv), cz = Math.floor(X[o + 2] * hInv);
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
          const h = hkey(cx + a, cy + b, cz + c);
          for (let q = hStart[h], end = hStart[h + 1]; q < end; q++) {
            const j = hItems[q]; if (j <= i) continue;
            const p = j * 3, dx = X[p] - X[o], dy = X[p + 1] - X[o + 1], dz = X[p + 2] - X[o + 2], d2 = dx * dx + dy * dy + dz * dz;
            if (d2 < m2 && d2 > 1e-12) { const du = U[i * 2] - U[j * 2], dv = U[i * 2 + 1] - U[j * 2 + 1]; if (du * du + dv * dv < nb) continue; const ws = W[i] + W[j]; if (!ws) continue; const d = Math.sqrt(d2), k = ((m - d) / (d * ws)) * 0.5;
              X[o] -= dx * k * W[i]; X[o + 1] -= dy * k * W[i]; X[o + 2] -= dz * k * W[i]; X[p] += dx * k * W[j]; X[p + 1] += dy * k * W[j]; X[p + 2] += dz * k * W[j]; touch[i] = touch[j] = 1; }
          }
        }
      }
    }
    // ---- real self-collision: every point against every nearby triangle it isn't part of. A point that ends a step too
    // close to a triangle, or on its other side, is put back on the side it started on, a thickness away; the
    // triangle's corners give way in turn. Each triangle looks for points in the cells its box covers.
    function faces() {
      const X = P.x, XP = P.xp, W = P.w, U = P.uv, th = P.sp * 0.22, T3 = P.tris, nb = (2.3 * P.sp / P.size) ** 2;
      for (let t = 0; t < T3.length; t++) {
        const tr = T3[t], a = tr[0], b = tr[1], c = tr[2], A = a * 3, B = b * 3, C = c * 3;
        const e1x = X[B] - X[A], e1y = X[B + 1] - X[A + 1], e1z = X[B + 2] - X[A + 2], e2x = X[C] - X[A], e2y = X[C + 1] - X[A + 1], e2z = X[C + 2] - X[A + 2];
        let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x; const nl = Math.sqrt(nx * nx + ny * ny + nz * nz); if (nl < 1e-12) continue; nx /= nl; ny /= nl; nz /= nl;
        const d00 = e1x * e1x + e1y * e1y + e1z * e1z, d01 = e1x * e2x + e1y * e2y + e1z * e2z, d11 = e2x * e2x + e2y * e2y + e2z * e2z, den = d00 * d11 - d01 * d01; if (Math.abs(den) < 1e-18) continue;
        const x0 = Math.floor((Math.min(X[A], X[B], X[C]) - th) * hInv), x1 = Math.floor((Math.max(X[A], X[B], X[C]) + th) * hInv);
        const y0 = Math.floor((Math.min(X[A + 1], X[B + 1], X[C + 1]) - th) * hInv), y1 = Math.floor((Math.max(X[A + 1], X[B + 1], X[C + 1]) + th) * hInv);
        const z0 = Math.floor((Math.min(X[A + 2], X[B + 2], X[C + 2]) - th) * hInv), z1 = Math.floor((Math.max(X[A + 2], X[B + 2], X[C + 2]) + th) * hInv);
        if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > 64) continue;   // a triangle stretched far past its size (mid-yank): skipped this step, or it would search half the sheet
        for (let ix = x0; ix <= x1; ix++) for (let iy = y0; iy <= y1; iy++) for (let iz = z0; iz <= z1; iz++) {
          const h = hkey(ix, iy, iz);
          for (let q = hStart[h], end = hStart[h + 1]; q < end; q++) {
            const p = hItems[q]; if (p === a || p === b || p === c || !W[p]) continue;
            const du = U[p * 2] - U[a * 2], dv = U[p * 2 + 1] - U[a * 2 + 1]; if (du * du + dv * dv < nb) continue;   // its own neighbours: the hinges' job
            const o = p * 3, px = X[o] - X[A], py = X[o + 1] - X[A + 1], pz = X[o + 2] - X[A + 2], d = px * nx + py * ny + pz * nz;
            if (d > th * 1.5 || d < -th * 1.5) continue;
            const qd = (XP[o] - XP[A]) * nx + (XP[o + 1] - XP[A + 1]) * ny + (XP[o + 2] - XP[A + 2]) * nz, side = qd >= 0 ? 1 : -1;
            if (d * side >= th) continue;
            const qx = px - nx * d, qy = py - ny * d, qz = pz - nz * d, d20 = qx * e1x + qy * e1y + qz * e1z, d21 = qx * e2x + qy * e2y + qz * e2z;
            const bv = (d11 * d20 - d01 * d21) / den, bw = (d00 * d21 - d01 * d20) / den, bu = 1 - bv - bw;
            if (bu < -0.02 || bv < -0.02 || bw < -0.02) continue;
            const push = side * th - d, wp = W[p], wt = W[a] * bu * bu + W[b] * bv * bv + W[c] * bw * bw, ws = wp + wt; if (!ws) continue;
            const kp = (push * wp) / ws; X[o] += nx * kp; X[o + 1] += ny * kp; X[o + 2] += nz * kp; touch[p] = touch[a] = touch[b] = touch[c] = 1;
            if (wt) { const sc = (push * wt) / ws / wt, ma = W[a] * bu * sc, mb = W[b] * bv * sc, mc = W[c] * bw * sc;
              X[A] -= nx * ma; X[A + 1] -= ny * ma; X[A + 2] -= nz * ma; X[B] -= nx * mb; X[B + 1] -= ny * mb; X[B + 2] -= nz * mb; X[C] -= nx * mc; X[C + 1] -= ny * mc; X[C + 2] -= nz * mc; }
          }
        }
      }
    }
    // ---- drawing
    function draw() {
      const pa = geo.attributes.position, ua = geo.attributes.uv;
      pa.array.set(P.x.subarray(0, P.n * 3)); pa.needsUpdate = true; ua.array.set(P.uv.subarray(0, P.n * 2)); ua.needsUpdate = true;
      geo.computeVertexNormals();
      const la = lineGeo.attributes.position, A = la.array, B = P.border, X = P.x;
      for (let k = 0; k < B.length; k++) { const o = B[k] * 3, n = geo.attributes.normal.array; A[k * 3] = X[o] + n[o] * 0.002; A[k * 3 + 1] = X[o + 1] + n[o + 1] * 0.002; A[k * 3 + 2] = X[o + 2] + n[o + 2] * 0.002; }
      la.needsUpdate = true;
      const pp = PAPERS[v('paper.colours', 0)];
      if (front.userData.col.getHex() !== pp[1] || back.userData.col.getHex() !== pp[2]) { front.userData.col.setHex(pp[1]); back.userData.col.setHex(pp[2]); KIT.restyle(); }
    }
    // ---- pointing at it: the point and its place on the paper (uv)
    P.pick = (ray) => { const h = ray.intersectObject(pickMesh, false)[0]; return h ? { point: h.point.clone(), uv: h.uv.clone(), face: h.face } : null; };
    const nearest = (p) => { let best = -1, bd = 1e9; for (let i = 0; i < P.n; i++) { const d = (P.x[i * 3] - p.x) ** 2 + (P.x[i * 3 + 1] - p.y) ** 2 + (P.x[i * 3 + 2] - p.z) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
    // ---- grabbing: the nearest point follows the hand; points round it come along, less the further they are
    P.grab = (p) => {
      P.touched = true;
      const c = nearest(p); if (c < 0) return false;
      const r = P.sp * 2.6, list = [];
      for (let i = 0; i < P.n; i++) { const d = dist(i, c); if (d < r) list.push([i, 1 - d / r, P.x[i * 3] - P.x[c * 3], P.x[i * 3 + 1] - P.x[c * 3 + 1], P.x[i * 3 + 2] - P.x[c * 3 + 2]]); }
      P.grabbed = { c, list, target: new T.Vector3(P.x[c * 3], P.x[c * 3 + 1], P.x[c * 3 + 2]) }; P.w[c] = 0; return true;
    };
    P.drag = (t) => { if (P.grabbed) P.grabbed.target.copy(t); };
    P.drop = () => { if (!P.grabbed) return; P.w[P.grabbed.c] = 1; P.grabbed = null; };
    function carry() {
      const G = P.grabbed, X = P.x, t = G.target;
      for (const [i, w, ox, oy, oz] of G.list) { const o = i * 3; if (i === G.c) { X[o] = t.x; X[o + 1] = t.y; X[o + 2] = t.z; continue; }
        const k = w * 0.35; X[o] += (t.x + ox - X[o]) * k; X[o + 1] += (t.y + oy - X[o + 1]) * k; X[o + 2] += (t.z + oz - X[o + 2]) * k; }
    }
    // ---- pressing: flatten under the hand and set the creases there (iron: flatten and take them out)
    P.press = (p, r, iron) => {
      P.touched = true;
      const X = P.x, floor = P.table + P.thick, near = new Set();
      // pushed down, not snapped to the table: folded layers stay stacked (keeping apart sorts out how high each is)
      for (let i = 0; i < P.n; i++) { const o = i * 3, d = Math.hypot(X[o] - p.x, X[o + 2] - p.z); if (d < r && X[o + 1] < p.y + 0.05) { near.add(i); X[o + 1] = Math.max(floor, X[o + 1] - P.sp * 0.15 * (1 - d / r)); } }
      const H = P.hg, A = P.hgA;   // pressed: hinges take the angle they're at (a crease); ironed: back toward flat
      for (let i = 0; i < A.length; i++) if (near.has(H[i * 4]) && near.has(H[i * 4 + 1])) A[i] = clampA(iron ? A[i] * 0.85 : A[i] + wrap(angle(H[i * 4], H[i * 4 + 1], H[i * 4 + 2], H[i * 4 + 3]) - A[i]) * 0.6);
      const S = P.sk, R = P.skR;
      for (let i = 0; i < R.length; i++) if (near.has(S[i * 2]) && near.has(S[i * 2 + 1])) remember(i, iron ? R[i] + (P.skF[i] - R[i]) * 0.15 : R[i] + (dist(S[i * 2], S[i * 2 + 1]) - R[i]) * 0.5);
    };
    // ---- crumpling: everything near the hand pulled into a ball, creasing as it goes
    P.crumple = (p, r, h) => {
      P.touched = true;
      const X = P.x, c = { x: p.x, y: p.y + r * 0.45, z: p.z }, near = new Set();
      for (let i = 0; i < P.n; i++) { const o = i * 3, d = Math.hypot(X[o] - c.x, X[o + 1] - c.y, X[o + 2] - c.z); if (d < r * 1.6) near.add(i); }
      // a ball can't be smaller than the paper in it: each point needs about a gap of room. Squeezing past that only
      // packs layers into each other, which then fight to get apart for ever after (and cost a fortune to sort out)
      const Rb = Math.cbrt((3 * near.size * (P.sp * 0.9) ** 3) / (4 * Math.PI));
      for (const i of near) { const o = i * 3, d = Math.hypot(X[o] - c.x, X[o + 1] - c.y, X[o + 2] - c.z); if (d <= Rb) continue;
        const k = Math.min(1, 6 * h) * (1 - d / (r * 1.6) * 0.5) * (1 - Rb / d), j = P.sp * 0.6;
        X[o] += (c.x - X[o]) * k + (Math.random() - 0.5) * j * k; X[o + 1] += (c.y - X[o + 1]) * k + (Math.random() - 0.5) * j * k; X[o + 2] += (c.z - X[o + 2]) * k + (Math.random() - 0.5) * j * k; }
      const H = P.hg, A = P.hgA;
      for (let i = 0; i < A.length; i++) if (near.has(H[i * 4]) || near.has(H[i * 4 + 1])) A[i] = clampA(A[i] + wrap(angle(H[i * 4], H[i * 4 + 1], H[i * 4 + 2], H[i * 4 + 3]) - A[i]) * 0.3);
      const S = P.sk, R = P.skR;
      for (let i = 0; i < R.length; i++) if (near.has(S[i * 2]) || near.has(S[i * 2 + 1])) remember(i, R[i] + (dist(S[i * 2], S[i * 2 + 1]) - R[i]) * 0.3);
    };
    // ---- cutting along a line on the paper (uv), splitting each triangle it crosses all the way
    P.cut = (A, B) => {
      const dx = B.x - A.x, dy = B.y - A.y, LL = dx * dx + dy * dy; if (LL < 1e-12) return 0;
      // which side of the line a point is on; a point exactly on it counts as the + side, decided the same way every
      // time, so every triangle is crossed on exactly two edges or none (no nudging the line, no half-cut triangles)
      const raw = (i) => dx * (P.uv[i * 2 + 1] - A.y) - dy * (P.uv[i * 2] - A.x), side = (i) => (raw(i) < -1e-12 ? -1 : 1);
      const made = new Map();
      const cross = (a, b) => {   // where the line crosses edge a-b, if it does within the cut (the same from either triangle)
        const lo = Math.min(a, b), hi = Math.max(a, b); if (side(lo) === side(hi)) return null;
        const rl = raw(lo), rh = raw(hi), s = Math.max(0, Math.min(1, rl / (rl - rh)));
        const x = P.uv[lo * 2] + (P.uv[hi * 2] - P.uv[lo * 2]) * s, y = P.uv[lo * 2 + 1] + (P.uv[hi * 2 + 1] - P.uv[lo * 2 + 1]) * s, u = ((x - A.x) * dx + (y - A.y) * dy) / LL;
        return u >= 0 && u <= 1 ? { lo, hi, s } : null;
      };
      const point = (c, sd) => {   // one new point per crossed edge per side
        const kk = c.lo * 2097152 + c.hi * 2 + (sd > 0 ? 1 : 0); if (made.has(kk)) return made.get(kk);
        const a = c.lo * 3, b = c.hi * 3, s = c.s, l = (q, o) => q[a + o] + (q[b + o] - q[a + o]) * s;
        const i = addPoint(l(P.x, 0), l(P.x, 1), l(P.x, 2), P.uv[c.lo * 2] + (P.uv[c.hi * 2] - P.uv[c.lo * 2]) * s, P.uv[c.lo * 2 + 1] + (P.uv[c.hi * 2 + 1] - P.uv[c.lo * 2 + 1]) * s, l(P.vel, 0), l(P.vel, 1), l(P.vel, 2));
        made.set(kk, i); return i;
      };
      const out = []; let splits = 0;
      for (const t of P.tris) {
        const hits = [cross(t[0], t[1]), cross(t[1], t[2]), cross(t[2], t[0])];
        const n = hits.filter(Boolean).length;
        if (n !== 2) { out.push(t); continue; }
        const k = hits.findIndex(h => !h), L = t[(k + 2) % 3], O1 = t[k], O2 = t[(k + 1) % 3];   // L: the corner alone on its side
        const sL = side(L) || 1, sO = -sL, h1 = hits[(k + 2) % 3], h2 = hits[(k + 1) % 3];   // h1 on edge L-O1, h2 on edge O2-L
        const X1a = point(h1, sL), X2a = point(h2, sL), X1b = point(h1, sO), X2b = point(h2, sO);
        out.push([L, X1a, X2a], [X1b, O1, O2], [X1b, O2, X2b]); splits++;   // same turning order as the triangle it replaces
      }
      if (!splits) return 0;
      // slivers (24 triangles or fewer) snipped off where a wobbly stroke overlaps itself: gone, scissors don't leave confetti
      const par = new Int32Array(P.n).map((_, i) => i), find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
      for (const t of out) { par[find(t[1])] = find(t[0]); par[find(t[2])] = find(t[0]); }
      const count = new Map(); for (const t of out) { const r = find(t[0]); count.set(r, (count.get(r) || 0) + 1); }
      P.tris = out.filter(t => count.get(find(t[0])) > 24);
      const used = new Uint8Array(P.n); for (const t of P.tris) used[t[0]] = used[t[1]] = used[t[2]] = 1;
      for (let i = 0; i < P.n; i++) if (!used[i]) { P.w[i] = 0; P.x[i * 3 + 1] = -50; P.xp[i * 3 + 1] = -50; }   // unused points: parked out of the way
      rebuild(false); return splits;
    };
    // ---- scissors: a stroke of cuts. Each piece ends just past the far edge of the triangle the scissors are in, and the
    // next starts just before it, so every triangle on the way is crossed whole by exactly one piece (no strips, no gaps)
    const inTri = (u) => { for (const t of P.tris) {
      const ax = P.uv[t[0] * 2], ay = P.uv[t[0] * 2 + 1], bx = P.uv[t[1] * 2], by = P.uv[t[1] * 2 + 1], cx = P.uv[t[2] * 2], cy = P.uv[t[2] * 2 + 1];
      const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(d) < 1e-12) continue;
      const l1 = ((by - cy) * (u.x - cx) + (cx - bx) * (u.y - cy)) / d, l2 = ((cy - ay) * (u.x - cx) + (ax - cx) * (u.y - cy)) / d;
      if (l1 >= -1e-6 && l2 >= -1e-6 && l1 + l2 <= 1 + 1e-6) return t; } return null; };
    const exitPast = (from, to) => {   // where the line from->to leaves the triangle that holds 'to', a hair beyond
      const L = Math.hypot(to.x - from.x, to.y - from.y), dx = (to.x - from.x) / L, dy = (to.y - from.y) / L, step = P.sp / P.size, t = inTri(to);
      if (!t) return { x: to.x + dx * step * 2, y: to.y + dy * step * 2 };
      let best = step * 3;
      for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], ex = P.uv[b * 2] - P.uv[a * 2], ey = P.uv[b * 2 + 1] - P.uv[a * 2 + 1], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-12) continue;
        const ox = P.uv[a * 2] - to.x, oy = P.uv[a * 2 + 1] - to.y, r = (ox * ey - oy * ex) / den, sE = (ox * dy - oy * dx) / den;
        if (r > 1e-9 && sE >= -1e-6 && sE <= 1 + 1e-6 && r < best) best = r; }
      return { x: to.x + dx * (best + step * 0.03), y: to.y + dy * (best + step * 0.03) };
    };
    let from = null, dir = null, stroke = [], piecesBefore = 0;
    const pieces = () => { const par = new Int32Array(P.n).map((_, i) => i), f = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
      for (const t of P.tris) { par[f(t[1])] = f(t[0]); par[f(t[2])] = f(t[0]); } const r = new Set(); for (const t of P.tris) r.add(f(t[0])); return r.size; };
    P.pieces = pieces;
    P.cutStart = (uv, fromOutside) => {
      P.touched = true; from = { x: uv.x, y: uv.y }; dir = null; P.cutOutside = !!fromOutside; stroke = [{ x: uv.x, y: uv.y }]; piecesBefore = pieces(); P.strokeOutside = !!fromOutside; };
    P.cutTo = (uv) => {
      if (!from) return P.cutStart(uv);
      const step = P.sp / P.size, d = Math.hypot(uv.x - from.x, uv.y - from.y); if (d < step * 0.8) return;
      if (dir && (uv.x - from.x) * dir.x + (uv.y - from.y) * dir.y < step * 0.5) return;   // the last piece already reached past here: wait till the scissors are ahead
      if (dir) {   // nearly straight on: carry on along exactly the same line (a hand's hair-wide wobble criss-crossing the cut just made tangles it)
        const along = (uv.x - from.x) * dir.x + (uv.y - from.y) * dir.y, off = (uv.x - from.x) * dir.y - (uv.y - from.y) * dir.x;
        if (Math.abs(off) < step * 0.25) uv = { x: from.x + dir.x * along, y: from.y + dir.y * along };
      }
      const dd = Math.hypot(uv.x - from.x, uv.y - from.y), ux = (uv.x - from.x) / dd, uy = (uv.y - from.y) / dd, back = P.cutOutside ? step * 3 : step * 0.4, end = exitPast(from, uv);   // a little overlap at each join always crosses it (end to end exactly doesn't)
      const a0 = { x: from.x - ux * back, y: from.y - uy * back };
      P.cut(a0, end); unpin(a0, end); stroke.push({ x: uv.x, y: uv.y });
      from = end; dir = { x: ux, y: uy }; P.cutOutside = false;
    };
    // the safety net: a point lying on the cut that still holds triangles from both sides is split in two, one copy per
    // side (whatever the splitting did, the two sides can't stay pinned together at a point on the line)
    function unpin(A, B) {
      const dx = B.x - A.x, dy = B.y - A.y, LL = dx * dx + dy * dy, L = Math.sqrt(LL), tol = (P.sp / P.size) * 0.002; if (LL < 1e-12) return;
      const at = new Map();
      P.tris.forEach((t, ti) => { for (const i of t) (at.get(i) || at.set(i, []).get(i)).push(ti); });
      let changed = false;
      for (const [i, list] of at) {
        const u = P.uv[i * 2], v = P.uv[i * 2 + 1], along = ((u - A.x) * dx + (v - A.y) * dy) / LL;
        if (along < -0.01 || along > 1.01 || Math.abs((u - A.x) * dy - (v - A.y) * dx) / L > tol) continue;   // only points on this piece of the cut
        const neg = [], pos = [];
        for (const ti of list) { const t = P.tris[ti], cu = (P.uv[t[0] * 2] + P.uv[t[1] * 2] + P.uv[t[2] * 2]) / 3, cv = (P.uv[t[0] * 2 + 1] + P.uv[t[1] * 2 + 1] + P.uv[t[2] * 2 + 1]) / 3, sd = dx * (cv - A.y) - dy * (cu - A.x);
          if (sd < -1e-9) neg.push(ti); else if (sd > 1e-9) pos.push(ti); }
        if (!neg.length || !pos.length) continue;
        const o = i * 3, c = addPoint(P.x[o], P.x[o + 1], P.x[o + 2], u, v, P.vel[o], P.vel[o + 1], P.vel[o + 2]);
        for (const ti of neg) P.tris[ti] = P.tris[ti].map(x => (x === i ? c : x)); changed = true;
      }
      if (changed) rebuild(false);
    }
    // fewer, longer straight pieces for a wobbly line (Ramer-Douglas-Peucker: keep a point only if it's tol off the line)
    function simplify(pts, tol) {
      if (pts.length < 3) return pts;
      const A = pts[0], B = pts[pts.length - 1], L = Math.hypot(B.x - A.x, B.y - A.y) || 1e-9; let worst = 0, at = 0;
      for (let i = 1; i < pts.length - 1; i++) { const d = Math.abs((pts[i].x - A.x) * (B.y - A.y) - (pts[i].y - A.y) * (B.x - A.x)) / L; if (d > worst) { worst = d; at = i; } }
      return worst > tol ? [...simplify(pts.slice(0, at + 1), tol).slice(0, -1), ...simplify(pts.slice(at), tol)] : [A, B];
    }
    P.cutEnd = (offEdge) => {   // ran off the paper: carry on out past the edge, so no strip is left joining the pieces
      const step = P.sp / P.size;
      if (offEdge && from && dir) { const a0 = { x: from.x - dir.x * step * 0.4, y: from.y - dir.y * step * 0.4 }, b0 = { x: from.x + dir.x * step * 4, y: from.y + dir.y * step * 4 }; P.cut(a0, b0); unpin(a0, b0); }
      // a second pass: a stroke right across the sheet that didn't make a new piece re-cuts along a straightened copy of
      // itself (long straight pieces, overlapping a little): whatever join the live cut fumbled gets crossed whole
      if (offEdge && P.strokeOutside && dir && stroke.length > 1 && pieces() <= piecesBefore) {
        const pts = simplify([{ x: stroke[0].x - dir.x * 0, y: stroke[0].y }, ...stroke.slice(1), { x: from.x + dir.x * step * 4, y: from.y + dir.y * step * 4 }], step * 0.3);
        const d0 = { x: pts[1].x - pts[0].x, y: pts[1].y - pts[0].y }, l0 = Math.hypot(d0.x, d0.y) || 1; pts[0] = { x: pts[0].x - d0.x / l0 * step * 3, y: pts[0].y - d0.y / l0 * step * 3 };
        for (let i = 0; i + 1 < pts.length; i++) {
          const A = pts[i], B = pts[i + 1], L = Math.hypot(B.x - A.x, B.y - A.y) || 1, ux = (B.x - A.x) / L, uy = (B.y - A.y) / L, o = step * 0.4;
          const a1 = { x: A.x - ux * o, y: A.y - uy * o }, b1 = { x: B.x + ux * o, y: B.y + uy * o }; P.cut(a1, b1); unpin(a1, b1);
        }
      }
      stroke = [];
      from = null; dir = null;
    };
    P.reset();
    P.meshes = [front, back, lines];
    KIT.paperNow = P;   // for tests
    return P;
  };
  KIT.PAPERS = PAPERS; KIT.PAPER_TYPES = TYPES;
  LAB.shelf('paper', 'Paper', () => [
    { id: 'colours', label: 'Paper', help: 'Front and back colours', min: 0, max: PAPERS.length - 1, step: 1, value: 0, fmt: (x) => PAPERS[x][0] },
    { id: 'type', label: 'Paper type', help: 'What it is: sets stiffness, memory, yield, air, weight and grain together', min: 0, max: TYPES.length - 1, step: 1, value: 2, fmt: (x) => TYPES[x][0] },
    { id: 'stiff', label: 'Stiffness', help: 'Times the type: how hard it resists bending', min: 0.1, max: 3, step: 0.05, value: 1, fmt: (x) => '×' + x.toFixed(2) },
    { id: 'memory', label: 'Memory', help: 'Times the type: how quickly a bend becomes a crease that stays', min: 0, max: 2, step: 0.05, value: 1, fmt: (x) => '×' + x.toFixed(2) },
    { id: 'yield', label: 'Yield', help: 'Times the type: how far it springs back by itself before it creases', min: 0, max: 4, step: 0.1, value: 1, fmt: (x) => '×' + x.toFixed(1) },
    { id: 'air', label: 'Air', help: 'Times the type: high floats and flutters', min: 0, max: 2, step: 0.05, value: 1, fmt: (x) => '×' + x.toFixed(2) },
    { id: 'weight', label: 'Weight', help: 'Times the type: gravity', min: 0.1, max: 3, step: 0.05, value: 1, fmt: (x) => '×' + x.toFixed(2) },
    { id: 'friction', label: 'Friction', help: 'How much it grips the table', min: 0, max: 1, step: 0.05, value: 0.6 },
    { id: 'size', label: 'Size', help: 'Metres across (new sheet)', min: 0.3, max: 1.5, step: 0.05, value: 0.8 },
    { id: 'detail', label: 'Detail', help: 'PHONE 32 points across; LAPTOP 64 and real self-collision; ULTRA 96. AUTO measures this device (new sheet)', min: 0, max: 3, step: 1, value: 0,
      fmt: (x) => (x ? DETAILS[x][0] : 'AUTO · ' + DETAILS[autoLevel()][0]) },
    { id: 'iters', label: 'Solver', help: 'Rounds of sticks a step: stiffer and slower', min: 2, max: 16, step: 1, value: 8 }
  ]);
})();
