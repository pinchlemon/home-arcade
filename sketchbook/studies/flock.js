// Study: Flock. Birds (boids) that each follow three rules about the others they can see: keep Apart from the
// closest, Align with their heading, and stay Together toward their middle. Nothing leads, yet they flock, school
// and swirl. The stick moves a lure they're drawn to (Lure pull); A scatters them, B turns the lure on and off.
(() => {
  const SHAPES = ['DART', 'BEAD', 'SHARD'], BY = ['SPEED', 'BIRD', 'HEIGHT'];
  LAB.shelf('flock', 'Flock', () => [
    { id: 'count', label: 'Birds', help: 'How many', min: 10, max: 400, step: 10, value: 160 },
    { id: 'apart', label: 'Apart', help: 'Keep away from the closest', min: 0, max: 3, step: 0.1, value: 1.5 },
    { id: 'align', label: 'Align', help: 'Fly the way the others fly', min: 0, max: 3, step: 0.1, value: 1 },
    { id: 'together', label: 'Together', help: 'Head for the middle of the others', min: 0, max: 3, step: 0.1, value: 1 },
    { id: 'sight', label: 'Sight', help: 'How far each one sees', min: 0.2, max: 2.5, step: 0.1, value: 0.9 },
    { id: 'speed', label: 'Speed', help: 'How fast they fly', min: 0.5, max: 6, step: 0.1, value: 2.5 },
    { id: 'lure', label: 'Lure pull', help: 'How strongly they go for the lure', min: 0, max: 3, step: 0.1, value: 1 },
    { id: 'box', label: 'Space', help: 'How big the space they keep to', min: 2, max: 8, step: 0.5, value: 4 },
    { id: 'shape', label: 'Shape', help: 'DART, BEAD or SHARD', min: 0, max: 2, step: 1, value: 0, fmt: (x) => SHAPES[x] },
    { id: 'size', label: 'Size', help: 'How big each one is', min: 0.3, max: 3, step: 0.1, value: 1 },
    { id: 'pal', label: 'Palette', help: 'The colours', min: 0, max: 6, step: 1, value: 0, fmt: (x) => KIT.PALETTE_NAMES[x] },
    { id: 'by', label: 'Colour by', help: 'SPEED, BIRD (each its own) or HEIGHT', min: 0, max: 2, step: 1, value: 1, fmt: (x) => BY[x] }
  ]);
  SKETCH.study({
    id: 'flock',
    name: 'Flock',
    shelves: ['flock'],
    actName: 'Scatter',
    hopName: 'Lure',
    idea: 'Birds following three rules about each other: keep apart, align, stay together. Nobody leads, yet they flock.',
    hint: '<b>Lure</b> stick, left half or WASD · <b>Scatter</b> A or Space · <b>Lure on/off</b> B or K<br><b>Knobs</b> Start or Tab · <b>Look</b> L1/R1 · <b>Snap</b> Select or P',
    looks: [
      { name: 'Starlings', how: '160 darts, each its own Hedron colour, flocking loosely round the lure.', recipe: { 'stage.sky': 3, 'view.pitch': 25, 'view.dist': 11 } },
      { name: 'School', how: '300 small beads that align hard and keep close: a shoal turning as one. Studio blues by speed, under fog.',
        recipe: { 'view.pitch': 30, 'view.dist': 11, 'flock.count': 300, 'flock.shape': 1, 'flock.size': 0.6, 'flock.align': 2.6, 'flock.together': 1.6, 'flock.apart': 1.2, 'flock.pal': 1, 'flock.by': 0, 'ps1.fog': 0.6 } },
      { name: 'Swarm', how: 'Shards that barely align: a buzzing swarm. Ember colours, glow and trails.',
        recipe: { 'stage.sky': 3, 'view.pitch': 20, 'view.dist': 11, 'flock.shape': 2, 'flock.align': 0.2, 'flock.together': 2.2, 'flock.speed': 4, 'flock.pal': 6, 'flock.by': 0, 'tone.glow': 1, 'look.trails': 0.7 } },
      { name: 'Paper birds', how: 'Big darts drawn in two inks on paper, slow and wide apart.',
        recipe: { 'stage.sky': 2, 'view.pitch': 35, 'view.dist': 12, 'flock.count': 60, 'flock.size': 2, 'flock.speed': 1.4, 'flock.apart': 2.5, 'flock.pal': 5, 'ink.n': 2, 'ink.edge': 1 } }
    ],
    build(kit) {
      const T = kit.THREE, v = (id) => LAB.get(id), MAXN = 400;
      const P = new Float32Array(MAXN * 3), V = new Float32Array(MAXN * 3);
      for (let i = 0; i < MAXN; i++) for (let k = 0; k < 3; k++) { P[i * 3 + k] = (Math.random() - 0.5) * 4; V[i * 3 + k] = Math.random() - 0.5; }
      const geos = [new T.ConeGeometry(0.05, 0.22, 5).rotateX(Math.PI / 2), new T.SphereGeometry(0.06, 8, 6), new T.OctahedronGeometry(0.09).scale(0.6, 0.6, 1.6)];
      const mat = new T.MeshBasicMaterial({ color: 0xffffff });
      let mesh = null, shape = -1;
      const centre = new T.Object3D(); centre.position.y = -0.8; kit.scene.add(centre); kit.follow(centre);   // looks at y*0.5+0.8: y = 0.4
      const lure = new T.Mesh(new T.SphereGeometry(0.08, 12, 8), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 })); kit.scene.add(lure);
      const L = new T.Vector3(0, 0.4, 0); let lureOn = true;
      const m4 = new T.Matrix4(), q = new T.Quaternion(), s3 = new T.Vector3(), p3 = new T.Vector3(), d3 = new T.Vector3(), z3 = new T.Vector3(0, 0, 1), col = new T.Color();
      const mk = () => { if (mesh) kit.scene.remove(mesh); shape = v('flock.shape'); mesh = new T.InstancedMesh(geos[shape], mat, MAXN); mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); kit.scene.add(mesh); };
      return {
        frame(dt, input, camYaw) {
          if (v('flock.shape') !== shape) mk();
          dt = Math.min(dt, 1 / 30);
          const n = v('flock.count'), sight = v('flock.sight'), s2 = sight * sight, ap = v('flock.apart'), al = v('flock.align'), to = v('flock.together'), sp = v('flock.speed'), B = v('flock.box'), lp = lureOn ? v('flock.lure') : 0;
          // the lure: moved by the stick, the way the camera faces
          const c = Math.cos(camYaw), s = Math.sin(camYaw);
          L.x += (input.x * c + input.z * s) * dt * 4; L.z += (-input.x * s + input.z * c) * dt * 4;
          L.x = Math.max(-B, Math.min(B, L.x)); L.z = Math.max(-B, Math.min(B, L.z)); L.y = 0.4 + Math.sin(performance.now() / 1300) * 0.6;
          lure.position.copy(L); lure.visible = lureOn;
          const pal = KIT.PATCH.PALS[v('flock.pal')][1], by = v('flock.by'), size = v('flock.size');
          for (let i = 0; i < n; i++) {
            const ix = i * 3; let sx = 0, sy = 0, sz = 0, ax = 0, ay = 0, az = 0, cx = 0, cy = 0, cz = 0, k = 0;
            for (let j = 0; j < n; j++) {
              if (j === i) continue;
              const jx = j * 3, dx = P[jx] - P[ix], dy = P[jx + 1] - P[ix + 1], dz = P[jx + 2] - P[ix + 2], d2 = dx * dx + dy * dy + dz * dz;
              if (d2 > s2) continue;
              k++; ax += V[jx]; ay += V[jx + 1]; az += V[jx + 2]; cx += dx; cy += dy; cz += dz;
              if (d2 < s2 * 0.25) { const w = 1 / Math.max(0.01, d2); sx -= dx * w; sy -= dy * w; sz -= dz * w; }
            }
            let fx = 0, fy = 0, fz = 0;
            if (k) { fx += (ax / k - V[ix]) * al + (cx / k) * to + sx * ap * 0.02; fy += (ay / k - V[ix + 1]) * al + (cy / k) * to + sy * ap * 0.02; fz += (az / k - V[ix + 2]) * al + (cz / k) * to + sz * ap * 0.02; }
            fx += (L.x - P[ix]) * lp * 0.15; fy += (L.y - P[ix + 1]) * lp * 0.15; fz += (L.z - P[ix + 2]) * lp * 0.15;
            // soft walls: a box round the middle, lower and flatter than it is wide
            const lim = [B, B * 0.5, B];
            for (let a = 0; a < 3; a++) { const off = P[ix + a] - (a === 1 ? 0.4 : 0); if (off > lim[a]) (a === 0 ? (fx -= (off - lim[a]) * 4) : a === 1 ? (fy -= (off - lim[a]) * 4) : (fz -= (off - lim[a]) * 4)); if (off < -lim[a]) (a === 0 ? (fx -= (off + lim[a]) * 4) : a === 1 ? (fy -= (off + lim[a]) * 4) : (fz -= (off + lim[a]) * 4)); }
            V[ix] += fx * dt * 3; V[ix + 1] += fy * dt * 3; V[ix + 2] += fz * dt * 3;
            const m = Math.hypot(V[ix], V[ix + 1], V[ix + 2]) || 1, want = Math.max(sp * 0.6, Math.min(sp * 1.3, m)) / m;
            V[ix] *= want; V[ix + 1] *= want; V[ix + 2] *= want;
          }
          for (let i = 0; i < n; i++) {
            const ix = i * 3; for (let a = 0; a < 3; a++) P[ix + a] += V[ix + a] * dt;
            p3.set(P[ix], P[ix + 1], P[ix + 2]); d3.set(V[ix], V[ix + 1], V[ix + 2]).normalize(); q.setFromUnitVectors(z3, d3); s3.setScalar(size);
            m4.compose(p3, q, s3); mesh.setMatrixAt(i, m4);
            const f = by === 0 ? Math.min(0.999, Math.hypot(V[ix], V[ix + 1], V[ix + 2]) / (sp * 1.3)) : by === 1 ? (i % pal.length) / pal.length : Math.max(0, Math.min(0.999, (P[ix + 1] - 0.4) / B + 0.5));
            mesh.setColorAt(i, col.set(pal[Math.floor(f * pal.length)]));
          }
          mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        },
        act() { for (let i = 0; i < MAXN * 3; i++) V[i] += (Math.random() - 0.5) * 12; kit.shake(0.05); },
        hop() { lureOn = !lureOn; kit.say(lureOn ? 'Lure on' : 'Lure off'); }
      };
    }
  });
})();
