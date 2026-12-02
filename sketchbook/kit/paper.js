// Ingredient: Paper. A sheet you can grab, fold, crease, cut and crumple, that keeps what you did to it.
//   The sheet is a fine mesh of triangles (Grain: points across). Position-based dynamics, a few small steps a frame:
//   - sticks along every triangle edge keep it from stretching (paper doesn't);
//   - bending sticks resist bending: across each edge (between the two points opposite it) and along straight lines
//     (each point to the one two along), so it bends like paper, not cloth (Stiffness);
//   - memory: bend a spot past Yield and its bending sticks take on the new shape, so a fold stays folded and a crumple
//     stays crumpled (Memory: how fast);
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
  const key = (a, b) => (a < b ? a * 1048576 + b : b * 1048576 + a);

  KIT.paper = (scene, at = {}) => {
    const P = { n: 0, cap: 0, x: null, xp: null, vel: null, uv: null, w: null, tris: [], st: null, bd: null, sk: null, rest: new Map(), border: [], grabbed: null,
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
    const remember = (L, k, r) => P.rest.set(L[k + 2], Math.max(0, Math.min(L[k + 3], r)));
    const dist = (a, b) => Math.hypot(P.x[a * 3] - P.x[b * 3], P.x[a * 3 + 1] - P.x[b * 3 + 1], P.x[a * 3 + 2] - P.x[b * 3 + 2]);
    const flat = (a, b) => Math.hypot(P.uv[a * 2] - P.uv[b * 2], P.uv[a * 2 + 1] - P.uv[b * 2 + 1]) * P.size;
    // ---- a new sheet, flat on the table
    P.reset = () => {
      const res = Math.round(v('paper.grain', 32)), size = v('paper.size', 0.8);
      P.n = 0; P.cap = 0; P.x = null; P.xp = null; P.vel = null; P.uv = null; P.w = null; P.tris = []; P.rest = new Map(); P.grabbed = null;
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
    function rebuild(fresh) {
      const edges = new Map();
      P.tris.forEach((t, ti) => { for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], kk = key(a, b);
        let e = edges.get(kk); if (!e) edges.set(kk, (e = { a, b, opp: [] })); e.opp.push(c); } });
      const st = [], bd = [], border = [];
      const restOf = (a, b) => { const kk = key(a, b); if (!P.rest.has(kk)) P.rest.set(kk, fresh ? flat(a, b) : Math.min(flat(a, b), dist(a, b))); return kk; };
      const nb = new Map();   // neighbours, for the straight-line sticks
      for (const e of edges.values()) {
        st.push(e.a, e.b, flat(e.a, e.b));
        if (e.opp.length === 2) { const kk = restOf(e.opp[0], e.opp[1]); bd.push(e.opp[0], e.opp[1], kk, flat(e.opp[0], e.opp[1])); } else border.push(e.a, e.b);
        (nb.get(e.a) || nb.set(e.a, []).get(e.a)).push(e.b); (nb.get(e.b) || nb.set(e.b, []).get(e.b)).push(e.a);
      }
      // each point to the next-but-one along a straight line through it
      const sk = [], seen = new Set();
      for (const [b, list] of nb) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], c = list[j], ax = P.uv[a * 2] - P.uv[b * 2], ay = P.uv[a * 2 + 1] - P.uv[b * 2 + 1], cx = P.uv[c * 2] - P.uv[b * 2], cy = P.uv[c * 2 + 1] - P.uv[b * 2 + 1];
        const d = (ax * cx + ay * cy) / (Math.hypot(ax, ay) * Math.hypot(cx, cy) || 1);
        if (d < -0.97) { const kk = key(a, c); if (seen.has(kk)) continue; seen.add(kk); restOf(a, c); sk.push(a, c, kk, flat(a, c)); }
      }
      P.st = st; P.bd = bd; P.sk = sk; P.border = border;
      const idx = []; for (const t of P.tris) idx.push(t[0], t[1], t[2]);
      geo.setIndex(idx); lineGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(border.length * 3), 3).setUsage(T.DynamicDrawUsage));
    }
    // ---- one frame of physics, in steps of at most 1/120 s
    const hash = new Map();
    P.step = (dt) => {
      const n = Math.max(1, Math.min(4, Math.ceil(dt / (1 / 120)))), h = dt / n, iters = Math.round(v('paper.iters', 8));
      const g = -9.8 * v('paper.weight', 1), air = v('paper.air', 0.5), fr = v('paper.friction', 0.6);
      const kb = 1 - Math.pow(1 - v('paper.stiff', 0.6), 1 / iters), mem = v('paper.memory', 0.6), yieldD = v('paper.yield', 0.05) * P.sp;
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
          solve(P.st, 1, 3, false); solve(P.bd, kb, 4, true); solve(P.sk, kb * 0.5, 4, true);
          for (let i = 0; i < P.n; i++) if (X[i * 3 + 1] < floor) X[i * 3 + 1] = floor;
        }
        apart(hash);
        for (let i = 0; i < P.n; i++) {
          const o = i * 3; if (!W[i]) { V[o] = V[o + 1] = V[o + 2] = 0; continue; }
          V[o] = (X[o] - XP[o]) / h * 0.998; V[o + 1] = (X[o + 1] - XP[o + 1]) / h * 0.998; V[o + 2] = (X[o + 2] - XP[o + 2]) / h * 0.998;
          const sp2 = V[o] * V[o] + V[o + 1] * V[o + 1] + V[o + 2] * V[o + 2];   // a speed limit: stiff paper squeezed hard could otherwise fly apart
          if (sp2 > 36) { const k = 6 / Math.sqrt(sp2); V[o] *= k; V[o + 1] *= k; V[o + 2] *= k; }
          if (X[o + 1] <= floor + 1e-4) { const k = Math.exp(-fr * 12 * h); V[o] *= k; V[o + 2] *= k; if (V[o + 1] < 0) V[o + 1] = 0; }   // friction per second, not per step
        }
        // memory: a bending stick pushed past Yield takes on its new length
        const rate = Math.min(1, mem * mem * 60 * h);
        if (rate > 0) for (const L of [P.bd, P.sk]) for (let k = 0; k < L.length; k += 4) {
          const r = P.rest.get(L[k + 2]), d = dist(L[k], L[k + 1]), diff = d - r;
          if (Math.abs(diff) > yieldD) remember(L, k, r + (diff - Math.sign(diff) * yieldD) * rate);
        }
      }
      draw();
    };
    // a list of sticks: [a, b, rest] (3) or [a, b, restKey, flat] (4, rest kept in P.rest)
    function solve(L, k, stride, keyed) {
      const X = P.x, W = P.w;
      for (let j = 0; j < L.length; j += stride) {
        const a = L[j] * 3, b = L[j + 1] * 3, wa = W[L[j]], wb = W[L[j + 1]], ws = wa + wb; if (!ws) continue;
        const dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2], d = Math.hypot(dx, dy, dz) || 1e-9;
        const r = keyed ? P.rest.get(L[j + 2]) : L[j + 2], c = (k * (d - r)) / (d * ws);
        X[a] += dx * c * wa; X[a + 1] += dy * c * wa; X[a + 2] += dz * c * wa; X[b] -= dx * c * wb; X[b + 1] -= dy * c * wb; X[b + 2] -= dz * c * wb;
      }
    }
    // points keep a little apart (a spatial hash, cells the size of the gap)
    function apart(map) {
      const X = P.x, W = P.w, m = P.sp * 0.9, inv = 1 / m; map.clear();   // near a whole gap: layers of a fold can't slip between each other's points
      const cell = (x, y, z) => ((Math.floor(x * inv) * 73856093) ^ (Math.floor(y * inv) * 19349663) ^ (Math.floor(z * inv) * 83492791));
      for (let i = 0; i < P.n; i++) { const c = cell(X[i * 3], X[i * 3 + 1], X[i * 3 + 2]); let l = map.get(c); if (!l) map.set(c, (l = [])); l.push(i); }
      for (let i = 0; i < P.n; i++) {
        const o = i * 3, cx = Math.floor(X[o] * inv), cy = Math.floor(X[o + 1] * inv), cz = Math.floor(X[o + 2] * inv);
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
          const l = map.get(((cx + a) * 73856093) ^ ((cy + b) * 19349663) ^ ((cz + c) * 83492791)); if (!l) continue;
          for (const j of l) { if (j <= i) continue; const p = j * 3, dx = X[p] - X[o], dy = X[p + 1] - X[o + 1], dz = X[p + 2] - X[o + 2], d2 = dx * dx + dy * dy + dz * dz;
            if (d2 < m * m && d2 > 1e-12) { const d = Math.sqrt(d2), ws = W[i] + W[j]; if (!ws) continue; const k = (m - d) / (d * ws) * 0.5;
              X[o] -= dx * k * W[i]; X[o + 1] -= dy * k * W[i]; X[o + 2] -= dz * k * W[i]; X[p] += dx * k * W[j]; X[p + 1] += dy * k * W[j]; X[p + 2] += dz * k * W[j]; } }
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
      const X = P.x, floor = P.table + P.thick, near = new Set();
      // pushed down, not snapped to the table: folded layers stay stacked (keeping apart sorts out how high each is)
      for (let i = 0; i < P.n; i++) { const o = i * 3, d = Math.hypot(X[o] - p.x, X[o + 2] - p.z); if (d < r && X[o + 1] < p.y + 0.05) { near.add(i); X[o + 1] = Math.max(floor, X[o + 1] - P.sp * 0.15 * (1 - d / r)); } }
      for (const L of [P.bd, P.sk]) for (let k = 0; k < L.length; k += 4) if (near.has(L[k]) && near.has(L[k + 1])) {
        const r0 = P.rest.get(L[k + 2]); remember(L, k, iron ? r0 + (L[k + 3] - r0) * 0.15 : r0 + (dist(L[k], L[k + 1]) - r0) * 0.5);
      }
    };
    // ---- crumpling: everything near the hand pulled into a ball, creasing as it goes
    P.crumple = (p, r, h) => {
      const X = P.x, c = { x: p.x, y: p.y + r * 0.45, z: p.z }, near = new Set();
      for (let i = 0; i < P.n; i++) { const o = i * 3, d = Math.hypot(X[o] - c.x, X[o + 1] - c.y, X[o + 2] - c.z); if (d < r * 1.6) {
        near.add(i); const k = Math.min(1, 6 * h) * (1 - d / (r * 1.6) * 0.5), j = P.sp * 0.6;
        X[o] += (c.x - X[o]) * k + (Math.random() - 0.5) * j * k; X[o + 1] += (c.y - X[o + 1]) * k + (Math.random() - 0.5) * j * k; X[o + 2] += (c.z - X[o + 2]) * k + (Math.random() - 0.5) * j * k; } }
      for (const L of [P.bd, P.sk]) for (let k = 0; k < L.length; k += 4) if (near.has(L[k]) || near.has(L[k + 1])) { const r0 = P.rest.get(L[k + 2]); remember(L, k, r0 + (dist(L[k], L[k + 1]) - r0) * 0.3); }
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
    let from = null, dir = null;
    P.cutStart = (uv, fromOutside) => { from = { x: uv.x, y: uv.y }; dir = null; P.cutOutside = !!fromOutside; };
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
      P.cut(a0, end); unpin(a0, end);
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
    P.cutEnd = (offEdge) => {   // ran off the paper: carry on out past the edge, so no strip is left joining the pieces
      const step = P.sp / P.size;
      if (offEdge && from && dir) { const a0 = { x: from.x - dir.x * step * 0.4, y: from.y - dir.y * step * 0.4 }, b0 = { x: from.x + dir.x * step * 4, y: from.y + dir.y * step * 4 }; P.cut(a0, b0); unpin(a0, b0); }
      from = null; dir = null;
    };
    P.reset();
    P.meshes = [front, back, lines];
    KIT.paperNow = P;   // for tests
    return P;
  };
  KIT.PAPERS = PAPERS;
  LAB.shelf('paper', 'Paper', () => [
    { id: 'colours', label: 'Paper', help: 'Front and back colours', min: 0, max: PAPERS.length - 1, step: 1, value: 0, fmt: (x) => PAPERS[x][0] },
    { id: 'stiff', label: 'Stiffness', help: 'How hard it resists bending: tissue to card', min: 0.02, max: 1, step: 0.02, value: 0.6 },
    { id: 'memory', label: 'Memory', help: 'How quickly a bend becomes a crease that stays', min: 0, max: 1, step: 0.05, value: 0.6 },
    { id: 'yield', label: 'Yield', help: 'How far it bends back by itself before it creases', min: 0, max: 0.4, step: 0.01, value: 0.05 },
    { id: 'air', label: 'Air', help: 'How much air holds it up: high floats and flutters', min: 0, max: 1, step: 0.05, value: 0.5 },
    { id: 'weight', label: 'Weight', help: 'Gravity', min: 0.1, max: 2, step: 0.05, value: 1 },
    { id: 'friction', label: 'Friction', help: 'How much it grips the table', min: 0, max: 1, step: 0.05, value: 0.6 },
    { id: 'size', label: 'Size', help: 'Metres across (new sheet)', min: 0.3, max: 1.5, step: 0.05, value: 0.8 },
    { id: 'grain', label: 'Grain', help: 'Points across: finer creases, slower (new sheet)', min: 12, max: 48, step: 2, value: 32 },
    { id: 'iters', label: 'Solver', help: 'Rounds of sticks a step: stiffer and slower', min: 2, max: 16, step: 1, value: 8 }
  ]);
})();
