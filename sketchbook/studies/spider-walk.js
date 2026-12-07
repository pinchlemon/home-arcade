// Study: Spider walk. Legs that find their own footing (kit/spider.js, kit/legs.js) on bumpy ground with mounds and
// stone blocks to climb; the body follows the feet up and down and tilts to the slope. A pounces, B rears up.
SKETCH.study({
  id: 'spider-walk',
  shelves: ['spider'],
  name: 'Spider walk',
  actName: 'Pounce',
  hopName: 'Rear',
  idea: 'Legs that step by themselves over bumpy ground. Swap spiders: the same walking rules, very different feel.',
  looks: [
    { name: 'House spider', how: 'Eight legs stepping in two alternating groups (like a real spider), knees arched, a short tarsus on each foot, the body bobbing on a spring over its feet.',
      recipe: { 'stage.outline': 0.015, 'stage.sky': 5, 'spider.skin': 0, 'view.dist': 6 } },
    { name: 'Daddy long legs', how: 'A tiny body on 2.4 m legs, knees high above it, legs stepping in a slow ripple (WAVE) so no two neighbours lift together, the body floating on a soft spring.',
      recipe: { 'stage.outline': 0.01, 'stage.sky': 2, 'spider.skin': 2, 'spider.legLen': 2.4, 'spider.size': 0.45, 'spider.height': 0.9, 'spider.kneeUp': 2, 'spider.gait': 1, 'spider.speed': 1.6,
        'spider.step': 0.7, 'spider.stepTime': 1.4, 'spider.bobF': 1.2, 'spider.bobZ': 0.35, 'view.dist': 9, 'view.pitch': 25 } },
    { name: 'Spider mech', how: 'Four thick legs without a tarsus, slow heavy steps, a big body on a loose spring so it lurches with every footfall. One light, two toon bands, thick lines.',
      recipe: { 'stage.outline': 0.03, 'stage.sky': 1, 'stage.lights': 1, 'stage.bands': 2, 'spider.legs': 4, 'spider.legLen': 1.6, 'spider.size': 1.25, 'spider.height': 0.45, 'spider.kneeUp': 0.7, 'spider.tarsus': 0,
        'spider.speed': 1.6, 'spider.stepTime': 1.8, 'spider.step': 0.55, 'spider.bobF': 1.6, 'spider.bobZ': 0.2, 'spider.skin': 3, 'view.dist': 9 } },
    { name: 'Night hunter', how: 'Black spider, glowing red eyes caught by bloom, one light, fog closing in. Quick, low and wide.',
      recipe: { 'stage.sky': 3, 'stage.lights': 1, 'spider.skin': 1, 'spider.eyes': 3, 'spider.speed': 4, 'spider.height': 0.25, 'spider.spread': 0.95, 'spider.step': 0.5,
        'glow.bloom': 1.6, 'glow.threshold': 0.93, 'glow.radius': 0.35, 'ps1.fog': 0.75, 'view.dist': 6 } }
  ],
  build(kit) {
    const T = kit.THREE, scene = kit.scene, M = KIT.mesh, R = 11;
    // the ground: rolling bumps, three mounds and two flat stone blocks to climb onto
    const MOUNDS = [[4, -3, 1.4, 2.2], [-5, 2, 1.0, 1.6], [1.5, 6, 0.8, 1.3]];
    const BLOCKS = [[-3, -5, 2.4, 1.6, 0.55, 0.4], [6, 3, 1.6, 2.2, 0.8, -0.3]];   // x, z, width, depth, top, turn
    function ground(x, z, noBlocks) {
      let h = 0.22 * Math.sin(x * 0.45 + 1) * Math.cos(z * 0.38) + 0.1 * Math.sin(x * 1.3 + z * 0.9);
      for (const [mx, mz, mh, mw] of MOUNDS) h += mh * Math.exp(-((x - mx) ** 2 + (z - mz) ** 2) / (mw * mw));
      if (!noBlocks) for (const [bx, bz, bw, bd, top, a] of BLOCKS) {
        const dx = x - bx, dz = z - bz, lx = dx * Math.cos(a) - dz * Math.sin(a), lz = dx * Math.sin(a) + dz * Math.cos(a);
        if (Math.abs(lx) < bw / 2 && Math.abs(lz) < bd / 2) h = Math.max(h, top);
      }
      return h;
    }
    const geo = new T.PlaneGeometry(2 * R + 4, 2 * R + 4, 90, 90); geo.rotateX(-Math.PI / 2);
    const P = geo.attributes.position, cols = new Float32Array(P.count * 3), lo = new T.Color(0x6f8a4e), hi = new T.Color(0xc8c07a), c = new T.Color();
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), z = P.getZ(i), inside = Math.hypot(x, z) < R + 0.5;
      const h = ground(x, z, true);   // the blocks are drawn as boxes
      P.setY(i, inside ? h : h - 0.3);
      c.copy(lo).lerp(hi, Math.min(1, Math.max(0, h / 1.4))); if (!inside) c.multiplyScalar(0.6);
      cols.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new T.BufferAttribute(cols, 3)); geo.computeVertexNormals();
    scene.add(M(geo, 0xffffff, { vc: true, outline: false }));
    for (const [bx, bz, bw, bd, top, a] of BLOCKS) { const b = M(new T.BoxGeometry(bw, top + 1, bd), 0x9a958c); b.position.set(bx, (top - 1) / 2, bz); b.rotation.y = a; scene.add(b); }
    // a few pebbles for scale
    let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 14; i++) { const a = rnd() * 6.28, d = rnd() * (R - 1), x = Math.sin(a) * d, z = Math.cos(a) * d, r = 0.08 + rnd() * 0.12;
      const p = M(new T.DodecahedronGeometry(r, 0), 0x8a8379, { flat: true, outline: false }); p.position.set(x, ground(x, z) + r * 0.3, z); scene.add(p); }
    const S = KIT.spider(scene, { x: 0, z: 0, ground });
    kit.follow(S.target);
    S.block = (p, r) => { const d = Math.hypot(p.x, p.z), lim = R - 1 - r; if (d > lim) { p.x *= lim / d; p.z *= lim / d; } };
    return {
      frame(dt, input, camYaw) { S.update(dt, input, camYaw); },
      act() { S.pounce(); kit.shake(0.05); },
      hop() { S.rear(); }
    };
  }
});
