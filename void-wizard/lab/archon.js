// Lab shelf: Archon. A boss in place of the centipede: a "biblically accurate" angel floating in the middle of the
// arena. A great eye at its heart (the weak spot), three rings of eyes turning around it like a gyroscope, six wings.
// Everything is plain geometry, so it needs no character animation.
//   It stays in the middle and turns to face whoever has the Solid (or the nearest wizard). Every eye follows the Solid.
//   Its attacks, each with a clear warning, then an opening:
//     Light orbs: the rings fall into line and go red while sparks gather into its eye; then it fires waves of glowing
//       orbs across the floor at chest height. RING (full circles with gaps, each wave turned half a step), FAN (aimed
//       at whoever has the Solid) or SPIRAL (two turning streams). Walk through the gaps, run, or dive. Blocks stop them.
//     Gaze (beam): a red fan lights up on the ground; then a wall of light sweeps the fan, starting at its bright edge.
//       Dive through it or be somewhere else. The cube's blocks and walls stop it.
//   After each attack it sinks low and dims for a moment: the core hangs at throwing height. That's the opening.
//   Hits on the core count as head hits; hits on a ring's eye make that eye blink shut. The cube's hit cancels a
//   warning (as with the centipede), the icosahedron's slows it, Freeze and Confused stop it attacking.
// Defenders: smaller wheels with one eye each, circling the Archon. While someone holds the Solid they slide into the
// passing lanes; when a pass is in the air the one that can get there first goes for it and swats it away (it loses
// its resonance). Lobs that fly over their reach get past. A fast throw that hits one hurts it (and still bounces off):
// break one and its lane is open until it comes back. With Shield on, the Archon takes half damage while any stand.
// Rushing the passer: hold the Solid too long and some defenders leave their lanes and rush you. How many depends on
// where you are: close to the Archon most of them come, far out they hang back and cover your receivers. A rusher turns
// red, shows "!" and runs at you; if it reaches you before you throw, you go down and lose the Solid (taken, with Solid
// life on; knocked loose, without). A dive gets you past it.
// Solid life (an option): the Solid has health, the team's shared life. A defender that reaches a pass takes it
// instead of swatting it: it holds it, drifting home, while it shakes and swells with light. Reach it in time (run into
// it) and you tackle it free; if not, it lets out a pulse that hurts the Solid, knocks down anyone close, and throws
// the Solid loose. Catches from a pass heal it a little. At zero the Solid shatters: with Match on the match is lost,
// otherwise the Archon heals to full. While a defender holds it, the Solid's state is 'labHeld' (nobody can catch it).
// Through the game's bossHook: the game asks it for the demon's parts, its mouth and its moves. Its health, death,
// capture and respawn are the demon's own, so Match, Health, Abilities and Swords work on it unchanged.
// Nothing is made until it is switched on (three.js uses Math.random to name new things).
LAB.shelf('archon', 'Archon', (game) => {
  const T = game.THREE, D = game.demon;
  const get = (k, d) => { const v = LAB.get('archon.' + k); return v == null ? d : v; };
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (u) => u * u * (3 - 2 * u);
  const RED = new T.Color(0xff2a40), GOLD = new T.Color(0xffc860);
  let A = null;        // the Archon's meshes
  const parts = [];    // the demon as spheres, for the game: the core first
  const tv = V(), tv2 = V(), tv3 = V(), ZAX = V(0, 0, 1), tq = new T.Quaternion(), tq2 = new T.Quaternion(), tq3 = new T.Quaternion(), tm = new T.Matrix4(), UP = V(0, 1, 0);
  const FLAT = new T.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2);   // a ring lying flat, like a halo
  const ORB_Y = 1.0;   // light orbs fly at chest height
  // hit by one of its attacks: knocked down, and with Fly the way you run (sent on in the direction you were going; the
  // Solid you held flies loose the same way, as the game's knockdown drops it along the push), else away from the hit
  function fly(W, dx, dz, power) {
    if (get('flyTravel', 1)) { const v = Math.hypot(W.vel.x, W.vel.z); if (v > 1.5) { const k = Math.min(1, (v - 1.5) / 3); dx = dx * (1 - k) + W.vel.x / v * k; dz = dz * (1 - k) + W.vel.z / v * k; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; } }
    const M = game.MOD, was = M.knock; if (get('alwaysKnock', 1)) M.knock = 1;   // its attacks knock you down even with No knockdowns
    game.knockDown(W, dx, dz, power); M.knock = was;
  }
  LAB.archonFly = fly;

  // ---------------------------------------------------------------- the body
  function lambert(col, emi) { const m = new T.MeshLambertMaterial({ color: col, emissive: emi || 0x000000 }); m.userData.base = m.emissive.clone(); return m; }
  // add: glowing (adds light); otherwise painted on top, which reads better on the bright grass
  function glow(col, op, add) { return new T.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, blending: add ? T.AdditiveBlending : T.NormalBlending, side: T.DoubleSide }); }
  let featherGeo = null;
  function feathers() {
    if (featherGeo) return featherGeo;
    const sh = new T.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(0.16, 0.45, 0, 1); sh.quadraticCurveTo(-0.16, 0.45, 0, 0);
    return (featherGeo = new T.ShapeGeometry(sh, 6));
  }
  function build() {
    const root = new T.Group(), body = new T.Group(); root.add(body); root.visible = false; game.scene.add(root);
    const mats = [];
    // the core: a great eye that turns to look
    const look = new T.Group(); body.add(look);
    const coreMat = lambert(0xa89a7c, 0x080402); mats.push(coreMat);
    const core = new T.Mesh(new T.SphereGeometry(1, 20, 14), coreMat); look.add(core);
    const irisMat = new T.MeshBasicMaterial({ color: 0xc8203a });
    const iris = new T.Mesh(new T.CircleGeometry(0.6, 28), irisMat); iris.position.z = 0.985; look.add(iris);
    const pupil = new T.Mesh(new T.CircleGeometry(0.28, 20), new T.MeshBasicMaterial({ color: 0x050205 })); pupil.position.z = 0.995; look.add(pupil);
    const shine = new T.Mesh(new T.CircleGeometry(0.08, 10), new T.MeshBasicMaterial({ color: 0xffffff })); shine.position.set(0.16, 0.16, 1.0); look.add(shine);
    const halo = new T.Mesh(new T.SphereGeometry(1.35, 16, 12), glow(0xff3048, 0, true)); body.add(halo);
    // three rings of eyes, turning on different axes
    const ringMat = lambert(0xa87a28, 0x120a02); mats.push(ringMat);
    const eyeMat = lambert(0xe8e0d0, 0x202020); mats.push(eyeMat);
    const pupMat = new T.MeshBasicMaterial({ color: 0x0a0408 });
    const eyeGeo = new T.SphereGeometry(0.24, 12, 8), pupGeo = new T.SphereGeometry(0.12, 8, 6);
    const rings = [];
    [[2.1, 6, V(1, 0, 0), 0.55], [2.75, 8, V(0, 1, 0), -0.4], [3.4, 10, V(1, 0, 1).normalize(), 0.3]].forEach(([R, n, axis, sp], i) => {
      const g = new T.Group(); body.add(g);
      g.add(new T.Mesh(new T.TorusGeometry(R, 0.075, 6, 72), ringMat));
      const eyes = [];
      for (let k = 0; k < n; k++) {
        const a = (k + i * 0.5) / n * Math.PI * 2, e = new T.Group();
        e.position.set(Math.cos(a) * R, Math.sin(a) * R, 0); g.add(e);
        const ball = new T.Mesh(eyeGeo, eyeMat); e.add(ball);
        const p = new T.Mesh(pupGeo, pupMat); e.add(p);
        eyes.push({ e, ball, p, blink: 0, part: { x: 0, y: 0, z: 0, r: 0.5, weak: false, flash: 0 } });
      }
      rings.push({ g, R, axis, sp, ang: i * 1.7, eyes });
    });
    // six wings: two up, two out, two down, behind the core
    const wingMat = lambert(0x6a5f52, 0x000000); wingMat.side = T.DoubleSide; mats.push(wingMat);
    const wings = [];
    for (const [tilt, side] of [[0.55, 1], [0.55, -1], [1.45, 1], [1.45, -1], [2.45, 1], [2.45, -1]]) {
      const w = new T.Group(); w.position.set(side * 0.7, 0, -0.75); body.add(w);
      const fan = new T.Group(); w.add(fan);
      for (let f = 0; f < 7; f++) {
        const m = new T.Mesh(feathers(), wingMat), len = 3.1 - f * 0.28;
        m.scale.set(1.5, len, 1); m.rotation.z = -side * (f * 0.13); m.position.z = -f * 0.02; fan.add(m);
      }
      wings.push({ w, fan, tilt, side });
    }
    const light = new T.PointLight(0xffe0a0, 0, 8, 2); body.add(light);
    // on the ground: a soft disc and a thin circle around its feet
    const floor = new T.Group(); game.scene.add(floor); floor.visible = false;
    const disc = new T.Mesh(new T.CircleGeometry(1, 40), glow(0x000000, 0.3)); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.02; floor.add(disc);
    const circle = new T.Mesh(new T.RingGeometry(0.96, 1, 64), glow(0xc89030, 0.8)); circle.rotation.x = -Math.PI / 2; circle.position.y = 0.025; floor.add(circle);
    // the beam's warning fan and the beam itself (the fan's geometry is made for each attack)
    const fanMat = glow(0xe0102a, 0), fanMesh = new T.Mesh(new T.BufferGeometry(), fanMat); fanMesh.position.y = 0.04; fanMesh.visible = false; game.scene.add(fanMesh);
    const edgeMat = glow(0xff2030, 0), edge = new T.Mesh(new T.PlaneGeometry(1, 1), edgeMat); edge.visible = false; game.scene.add(edge);
    const beam = new T.Group(); beam.visible = false; game.scene.add(beam);
    const cyl = new T.CylinderGeometry(1, 1, 1, 10, 1, true);
    const ray = new T.Mesh(cyl, glow(0xffffff, 0.95)), rayGlow = new T.Mesh(cyl, glow(0xffa030, 0.35, true)); beam.add(ray, rayGlow);
    const wall = new T.Mesh(new T.PlaneGeometry(1, 1), glow(0xfff4d8, 0.85)), wallGlow = new T.Mesh(new T.PlaneGeometry(1, 1), glow(0xffa040, 0.25, true));
    const strip = new T.Mesh(new T.PlaneGeometry(1, 1), glow(0xd02010, 0.7));
    game.scene.add(wall, wallGlow, strip); wall.visible = wallGlow.visible = strip.visible = false;
    // light orbs: a white-hot core in a red-gold glow, with a shadow on the ground so you can tell where they are
    const oCore = new T.SphereGeometry(0.26, 10, 8), oGlow = new T.SphereGeometry(0.44, 10, 8), oShadow = new T.CircleGeometry(0.42, 14);
    const oCoreM = new T.MeshBasicMaterial({ color: 0xfff4dc }), oGlowM = glow(0xff5020, 0.4, true), oShadowM = glow(0x000000, 0.32);
    const orbs = [];
    for (let i = 0; i < 140; i++) {
      const g = new T.Group(); g.add(new T.Mesh(oCore, oCoreM), new T.Mesh(oGlow, oGlowM)); g.visible = false; game.scene.add(g);
      const sh = new T.Mesh(oShadow, oShadowM); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.03; sh.visible = false; game.scene.add(sh);
      orbs.push({ g, sh, p: V(), v: V(), alive: false, d: 0 });
    }
    A = { root, body, look, core, iris, irisMat, halo, rings, wings, light, floor, disc, circle, fanMesh, fanMat, edge, edgeMat, beam, ray, rayGlow, wall, wallGlow, strip, mats,
      orbs, orbNext: 0, volley: null, ringMat, eyeMat, pupMat,
      grow: 0, y: 3.8, dodge: new Map(), yaw: 0, pitch: 0, align: 0, spread: 1, red: 0, dim: 0, flashT: 0, struck: new Set(), sweep: null, dieT: 0 };
    parts.length = 0; parts.push({ x: 0, y: 3, z: 0, r: 1.2, weak: true, flash: 0 });
    for (const R of rings) for (const E of R.eyes) parts.push(E.part);
  }

  // ---------------------------------------------------------------- turning it on and off
  const hook = { update, spawn, parts: () => (D.dummy ? dumParts : parts), mouth: (out) => { if (D.dummy && dumParts[0]) return out.set(dumParts[0].x, dumParts[0].y, dumParts[0].z); if (!A) return out.set(0, 3, 0); return A.core.getWorldPosition(out); } };
  function hideCentipede() {
    D.g.visible = false; for (const S of D.segs) S.g.visible = false;
    if (game.legGroup) game.legGroup.visible = false; if (D.disc) D.disc.material.opacity = 0;
    for (const v of game.venoms) { v.alive = false; v.g.visible = false; if (v.puddle) v.puddle.material.opacity = 0; }
  }
  function enable(v) {
    if (v) {
      if (!A) build();
      if (game.bossHook !== hook) { game.bossHook = hook; hideCentipede(); D.alive = false; D.dying = false; D.spawnT = 0.6; game.hpBar.visible = false; summon.wait = true; }
    } else if (game.bossHook === hook) {
      game.bossHook = null; topEl.style.display = 'none'; ringFrame(0, false); igFrame(); summonFrame(false); dummyFrame(0, false); D.dummy = false; clearAttack(); clearOrbs(); A.root.visible = false; A.floor.visible = false; hideGuards();
      D.alive = false; D.dying = false; D.spawnT = 0.8; D.state = 'walk'; game.hpBar.visible = false; game.labBreathing = false;
    }
  }
  // the whole Archon flashes white when it's hit (the Demon shelf's White flash knobs); Shield gives back half
  window.FEATURES.on('demonHit', (dmg) => {
    if (!A || game.bossHook !== hook) return;
    if (D.dummy) { D.hp = game.demonMax; dummyHit(dmg); return; }   // the practice dummy can't be hurt
    if (game.orb.labSuper && get('superCatch', 1) && !grab.on) grab.want = true;   // a super shot: it catches the Solid (next frame)
    if (LAB.get('demon.flash')) A.flashT = LAB.get('demon.flashLen') ?? 0.3;
    if (get('shield', 0) && D.alive && !D.dying && guardsUp() > 0 && dmg > 0) { D.hp += dmg * 0.5; if (D.hp > 0 && Math.random() < 0.5) shieldFx(); }
  }, 'lab');

  // ---------------------------------------------------------------- where it is and who it watches
  const size = () => get('size', 1);
  function target() {
    const o = game.orb; let Tg = o.state === 'held' ? o.holder : null;
    if (!Tg || Tg.downT > 0) { let bd = 1e9; for (const W of game.ALL) { if (W.downT > 0) continue; const d = Math.hypot(W.pos.x - D.pos.x, W.pos.z - D.pos.z); if (d < bd) { bd = d; Tg = W; } } }
    return Tg || game.ALL[0];
  }
  function spawn() {
    if (!A) build();
    hideCentipede();
    D.pos.set(0, 0, 0); D.vel.set(0, 0, 0); D.yaw = 0;
    D.hp = game.demonMax; D.alive = true; D.dying = false; D.headGone = false; D.scale = 0.05; D.state = 'walk'; D.atkT = 0; D.cd = 2.5; D.mode = 'prowl'; D.modeT = 99; D.stunT = 0; D.slowT = 0; D.flash = 0;
    A.root.visible = true; A.floor.visible = true; A.grow = 0; A.dieT = 0; A.y = 0.5; A.align = 0; A.spread = 1; A.dim = 0; A.red = 0;
    clearAttack(); clearOrbs();
    for (const R of A.rings) for (const E of R.eyes) { E.blink = 0; E.ball.scale.setScalar(1); E.e.visible = true; }
    A.core.scale.setScalar(1); A.look.scale.setScalar(1);
    // it rises out of the floor and blows back anyone standing in its place
    const s = size();
    for (const W of game.ALL) { const dx = W.pos.x - D.pos.x, dz = W.pos.z - D.pos.z, d = Math.hypot(dx, dz) || 1; if (d < 6 * s) game.pushBack(W, dx / d, dz / d, 9); }
    game.fxRing(D.pos.x, D.pos.z, 0xffd890, 7 * s, 0.7); game.fxPillar(D.pos.x, D.pos.z, 0xffe0a0, 14, 2 * s, 0.9);
    game.spawnPuffs(20, 4 * s, tv.set(D.pos.x, 0, D.pos.z), 1.6); game.shake(0.2);
    resetLife();
    for (const Gd of G) { if (Gd.hold) letGo(Gd); Gd.hp = get('guardHp', 3); Gd.backT = 0.6 + Gd.i * 0.25; Gd.up = false; Gd.g.visible = false; Gd.sh.visible = false; }
  }

  // ---------------------------------------------------------------- attacks
  function clearAttack() {
    if (!A) return;
    A.fanMesh.visible = false; A.edge.visible = false; A.beam.visible = false; A.wall.visible = A.wallGlow.visible = A.strip.visible = false;
    A.sweep = null; A.volley = null; game.labBreathing = false;
    if (LAB.archonFloor) LAB.archonFloor.clear();
  }
  // the warning fan: a flat ring sector on the ground, from angle a0 to a1 (angles as the game's yaw: 0 is +z)
  function makeFan(a0, a1, r0, r1) {
    const n = Math.max(8, Math.ceil(Math.abs(a1 - a0) / 0.05)), pos = [], idx = [];
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, sx = Math.sin(a), sz = Math.cos(a); pos.push(sx * r0, 0, sz * r0, sx * r1, 0, sz * r1); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    A.fanMesh.geometry.dispose(); A.fanMesh.geometry = g;
  }
  // a strip from the centre out along angle a, from r0 to r1, w wide: flat on the ground, or standing up like a wall
  function layStrip(m, a, r0, r1, w, y, up) {
    const mid = (r0 + r1) / 2, sx = Math.sin(a), sz = Math.cos(a);
    m.position.set(D.pos.x + sx * mid, y, D.pos.z + sz * mid);
    m.rotation.set(up ? 0 : -Math.PI / 2, a - Math.PI / 2, 0, 'YXZ');
    m.scale.set(r1 - r0, w, 1);
  }
  const PATTERNS = ['ring', 'fan', 'spiral'];
  function startAttack(Tg) {
    const s = size(), mode = get('attacks', 0), dx = Tg.pos.x - D.pos.x, dz = Tg.pos.z - D.pos.z;
    const beam = mode === 1 || (mode === 2 && Math.random() < 0.45);
    A.dodge.clear(); for (const W of game.ALL) A.dodge.set(W, Math.random() < get('dodge', 0.75));
    D.state = 'windup'; D.kind = beam ? 'beam' : 'orbs'; D.atkT = get('windup', 1.3); D.atkLen = D.atkT; A.struck.clear();
    if (LAB.archonFloor && LAB.archonFloor.want()) {   // the Floor shelf's floor warnings: the floor lights up where light will strike
      D.kind = 'floor'; D.atkT = LAB.archonFloor.start(); D.atkLen = D.atkT; game.shake(0.05); return;
    }
    if (beam) {
      const mid = Math.atan2(dx, dz), sw = get('sweep', 110) * Math.PI / 180, dir = Math.random() < 0.5 ? 1 : -1;
      A.sweep = { a0: mid - dir * sw / 2, a1: mid + dir * sw / 2, dir, prev: mid - dir * sw / 2 };
      makeFan(A.sweep.a0, A.sweep.a1, 1.6 * s, get('reach', 24)); A.fanMesh.position.set(D.pos.x, 0.04, D.pos.z); A.fanMesh.visible = true; A.fanMat.opacity = 0;
      A.edge.visible = true; A.edgeMat.opacity = 0;
    } else {
      const pk = get('pattern', 0), kind = pk ? PATTERNS[pk - 1] : PATTERNS[Math.floor(Math.random() * 3)];
      A.volley = { kind, t: 0, fired: 0, base: Math.random() * Math.PI * 2, dir: Math.random() < 0.5 ? 1 : -1 };
    }
    game.shake(0.05);
  }
  function beamFrame(dt, k) {   // during the strike: k is how far through the sweep (0 to 1)
    const S = A.sweep, s = size(), reach = get('reach', 24), a = S.a0 + (S.a1 - S.a0) * k, sx = Math.sin(a), sz = Math.cos(a);
    const near = 3.2 * s;
    // the ray from the eye down to the ground, then a wall of light along the ground out to its reach
    A.core.getWorldPosition(tv); tv2.set(D.pos.x + sx * near, 0.1, D.pos.z + sz * near);
    const len = tv.distanceTo(tv2), wob = 1 + Math.sin(game.time * 60) * 0.12;
    A.beam.visible = true; A.beam.position.copy(tv).lerp(tv2, 0.5); A.beam.quaternion.setFromUnitVectors(UP, tv3.copy(tv2).sub(tv).normalize());
    A.ray.scale.set(0.16 * s * wob, len, 0.16 * s * wob); A.rayGlow.scale.set(0.42 * s * wob, len, 0.42 * s * wob);
    A.wall.visible = A.wallGlow.visible = A.strip.visible = true;
    layStrip(A.wall, a, near, reach, 0.9, 0.45, true); layStrip(A.wallGlow, a, near, reach, 1.4, 0.7, true);
    layStrip(A.strip, a, near, reach, 0.9, 0.05, false);
    A.wall.material.opacity = 0.8 * wob; A.wallGlow.material.opacity = 0.22 * wob;
    for (let i = 0; i < 3; i++) { const r = near + Math.random() * (reach - near); tv2.set(D.pos.x + sx * r, 0.2, D.pos.z + sz * r); tv.set((Math.random() - 0.5) * 3, 2 + Math.random() * 3, (Math.random() - 0.5) * 3); game.spark(tv2, tv, 0.35, 0.5, Math.random() < 0.5 ? 0xfff0c0 : 0xff6040, 2); }
    game.shake(0.06);
    // anyone the line passes over who is on the ground, not diving, and not behind a block goes down
    for (const W of game.ALL) {
      if (A.struck.has(W) || W.downT > 0 || W.diveT > 0 || W.y > 0.9) continue;
      const wx = W.pos.x - D.pos.x, wz = W.pos.z - D.pos.z, wd = Math.hypot(wx, wz);
      if (wd < near - 0.5 || wd > reach + 0.5) continue;
      const wa = Math.atan2(wx, wz), tol = 0.6 / wd;
      const rel = (x) => Math.atan2(Math.sin(x - S.a0), Math.cos(x - S.a0)) * S.dir;   // how far along the sweep
      const now = rel(a), was = rel(S.prev), at = rel(wa);
      if (A.dodge.get(W) && at > now && at - now < (now - was) * 9 + 0.9 / wd) hop(W);   // a teammate sees it coming
      if (at < Math.min(now, was) - tol || at > Math.max(now, was) + tol) continue;
      if (LAB.blocked && LAB.blocked({ x: D.pos.x, z: D.pos.z }, W.pos)) continue;
      A.struck.add(W);
      const tx = Math.cos(a) * S.dir, tz = -Math.sin(a) * S.dir;   // pushed the way the beam is sweeping, and outward
      fly(W, tx * 0.8 + wx / wd * 0.6, tz * 0.8 + wz / wd * 0.6, 11);
      game.fxSphere(tv.set(W.pos.x, 0.8, W.pos.z), 0xfff0c0, 1.6, 0.3); game.shake(0.25);
    }
    S.prev = a;
  }
  // a teammate brain jumps it: a full jump (held), let go once it's in the air a while
  function hop(W) { if (W.human || !W.grounded || W.crouchT > 0 || W.downT > 0) return; W.jumpQ = true; W.jumpHeld = true; W.labHopT = 0.45; }
  function hops(dt) { for (const W of game.ALL) if (W.labHopT > 0) { W.labHopT -= dt; if (W.labHopT <= 0 && !W.human) W.jumpHeld = false; } }

  // ---------------------------------------------------------------- light orbs
  function fire(a) {
    const O = A.orbs[A.orbNext]; A.orbNext = (A.orbNext + 1) % A.orbs.length;
    const s = size(), sp = get('orbSpeed', 8), r0 = 1.8 * s;
    O.p.set(D.pos.x + Math.sin(a) * r0, ORB_Y, D.pos.z + Math.cos(a) * r0); O.v.set(Math.sin(a) * sp, 0, Math.cos(a) * sp);
    O.alive = true; O.d = r0; O.g.visible = true; O.sh.visible = true; O.g.scale.setScalar(0.2);
  }
  function volleyFrame(dt) {   // during the strike: fires the waves of its pattern; returns true when it's done
    const Vl = A.volley, n = Math.round(get('orbs', 14)); Vl.t += dt;
    const shoot = (k) => { A.core.getWorldPosition(tv); game.fxSphere(tv, 0xffd0a0, 2.2, 0.2); game.shake(0.08); A.flashT = Math.max(A.flashT, 0.05); return k; };
    if (Vl.kind === 'ring') {   // three full rings, each turned half a step, so the gaps move
      while (Vl.fired < 3 && Vl.t >= Vl.fired * 0.55) { const off = Vl.base + (Vl.fired % 2) * Math.PI / n; for (let i = 0; i < n; i++) fire(off + i / n * Math.PI * 2); Vl.fired = shoot(Vl.fired + 1); }
      return Vl.t > 1.3;
    }
    if (Vl.kind === 'fan') {    // four aimed sprays at whoever has the Solid
      const Tg = target(), m = Math.max(3, Math.round(n / 2)), spread = 1.1;
      while (Vl.fired < 4 && Vl.t >= Vl.fired * 0.4) {
        const mid = Tg ? Math.atan2(Tg.pos.x - D.pos.x, Tg.pos.z - D.pos.z) : Vl.base;
        for (let i = 0; i < m; i++) fire(mid - spread / 2 + spread * i / (m - 1) + (Vl.fired % 2 ? spread / (m - 1) / 2 : 0));
        Vl.fired = shoot(Vl.fired + 1); A.yaw = lerpAng(A.yaw, mid, 0.6);
      }
      return Vl.t > 1.5;
    }
    // spiral: two streams turning around it
    const len = 2.2, every = Math.max(0.05, 1.6 / n);
    while (Vl.t >= Vl.fired * every && Vl.fired * every < len) {
      const a = Vl.base + Vl.dir * Vl.fired * every * 2.2;
      fire(a); fire(a + Math.PI); Vl.fired++; if (Vl.fired % 4 === 0) shoot(0);
    }
    return Vl.t > len;
  }
  function clearOrbs() { if (A) for (const O of A.orbs) { O.alive = false; O.g.visible = false; O.sh.visible = false; } }
  function orbsFrame(dt) {
    const reach = get('reach', 24) * 1.2, hitR = 0.75;
    for (const O of A.orbs) {
      if (!O.alive) continue;
      tv3.copy(O.p); O.p.addScaledVector(O.v, dt); O.d += O.v.length() * dt;
      const fade = clamp((reach - O.d) / (reach * 0.15), 0, 1);
      O.g.position.copy(O.p); O.g.scale.setScalar(Math.min(1, O.g.scale.x + dt * 6) * (0.3 + 0.7 * fade) * (1 + Math.sin(game.time * 30 + O.d) * 0.08));
      O.sh.position.set(O.p.x, 0.03, O.p.z); O.sh.scale.setScalar(0.4 + 0.6 * fade);
      let pop = O.d > reach || (LAB.blocked && LAB.blocked(tv3, O.p));
      if (!pop) for (const W of game.ALL) {
        if (W.downT > 0) continue;
        const dx = W.pos.x - O.p.x, dz = W.pos.z - O.p.z, d = Math.hypot(dx, dz);
        if (!W.human && A.dodge.get(W) && d < 2.2 && (dx * O.v.x + dz * O.v.z) > 0) {   // a teammate sees one coming at them
          const along = (dx * O.v.x + dz * O.v.z) / O.v.length(), side = Math.abs(dx * O.v.z - dz * O.v.x) / O.v.length();
          if (side < hitR + 0.2 && along < 1.4) hop(W);
        }
        if (d > hitR || W.diveT > 0 || W.y > ORB_Y + 0.25) continue;
        const l = O.v.length() || 1; fly(W, O.v.x / l, O.v.z / l, 8); stats.orbHits++; game.shake(0.18); pop = true; break;
      }
      if (pop) { O.alive = false; O.g.visible = false; O.sh.visible = false; if (O.d <= reach) { game.fxSphere(O.p, 0xffd0a0, 1.1, 0.25); game.sparkBurst(O.p, 8, 3, 0.4, 2, 0xffb060); } }
    }
  }

  // ---------------------------------------------------------------- defenders
  const G = [];
  function buildGuard(i) {
    const g = new T.Group(), spin = new T.Group(); g.add(spin); g.visible = false; game.scene.add(g);
    const ringM = lambert(0xa87a28, 0x120a02), eyeM = lambert(0xe8e0d0, 0x202020), wingM = lambert(0x6a5f52, 0); wingM.side = T.DoubleSide;
    spin.add(new T.Mesh(new T.TorusGeometry(0.85, 0.08, 6, 40), ringM));
    const inner = new T.Mesh(new T.TorusGeometry(0.62, 0.05, 6, 32), ringM); spin.add(inner);
    const eye = new T.Group(); g.add(eye);
    eye.add(new T.Mesh(new T.SphereGeometry(0.42, 14, 10), eyeM));
    const irisM = new T.MeshBasicMaterial({ color: 0xc8203a });
    const iris = new T.Mesh(new T.CircleGeometry(0.24, 18), irisM); iris.position.z = 0.415; eye.add(iris);
    const pup = new T.Mesh(new T.CircleGeometry(0.11, 12), new T.MeshBasicMaterial({ color: 0x050205 })); pup.position.z = 0.42; eye.add(pup);
    const wings = [];
    for (const side of [1, -1]) {
      const w = new T.Group(); w.position.set(side * 0.55, 0.1, -0.2); g.add(w);
      for (let f = 0; f < 4; f++) { const m = new T.Mesh(feathers(), wingM); m.scale.set(0.9, 1.3 - f * 0.18, 1); m.rotation.z = -side * (0.9 + f * 0.28); w.add(m); }
      wings.push({ w, side });
    }
    const sh = new T.Mesh(new T.CircleGeometry(0.8, 18), glow(0x000000, 0.3)); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.025; sh.visible = false; game.scene.add(sh);
    const ringFx = new T.Mesh(new T.RingGeometry(0.9, 1, 40), glow(0xff2a40, 0)); ringFx.rotation.x = -Math.PI / 2; ringFx.position.y = 0.035; ringFx.visible = false; game.scene.add(ringFx);
    const Gd = { i, g, spin, inner, eye, iris, irisM, wings, sh, ringFx, mats: [ringM, eyeM, wingM], pos: V(Math.sin(i) * 12, 0, Math.cos(i) * 12), vel: V(), y: 1.6,
      hp: 3, up: false, backT: 0, stunT: 0, swatCD: 0, flash: 0, red: 0, yaw: 0, chase: false };
    for (const m of Gd.mats) m.userData.base = m.emissive.clone();
    return Gd;
  }
  LAB.archonGuards = () => G;   // the defenders, for other shelves (and tests)
  // its meshes and state, for the Surfaces shelf: the eye's sphere, the rings, each defender's rings, how red, hit or not
  // (and for the ferrofluid: what it's doing, how far into a warning, each defender's eyeball and what it's up to)
  LAB.archonLook = () => A && game.bossHook === hook ? {
    core: A.core, rings: A.rings.map(R => R.g.children[0]), red: A.red, flash: A.flashT > 0,
    state: D.dying ? 'dying' : !D.alive ? 'gone' : D.state, kind: D.kind, k: D.atkLen ? clamp(1 - D.atkT / D.atkLen, 0, 1) : 0, dim: A.dim,
    guards: G.map(Gd => ({ rings: Gd.spin.children.filter(m => m.isMesh), eye: Gd.eye.children[0], red: Gd.red, flash: Gd.flash > 0.5,
      up: Gd.up, chase: !!Gd.chase, rush: !!Gd.rushing, hold: !!Gd.hold, stun: Gd.stunT > 0 }))
  } : null;
  const rush = { holder: null, set: new Set(), count: 0, after: 0, last: 0 };   // who's rushing the passer this hold
  const stats = LAB.archonStats = { sacks: 0, swats: 0, breaks: 0, orbHits: 0, steals: 0, rescues: 0, pulses: 0, shatters: 0 };   // counts, for tests

  // Intercepted: control moves to your wizard nearest the defender who picked it off, to go after it
  // Stopped right by the passer (picked off, taken or knocked away within Stay with passer of where it left): you go
  // back to the wizard who threw it, since that's who's next to the defender, instead of staying on the far receiver
  function passerBack(Gd, thrower, far) {
    if (!get('passerBack', 1) || !game.swapTo || game.DUEL || !thrower || thrower.team !== game.you.team) return false;
    if (far > get('passerNear', 8) || thrower === game.you) return far <= get('passerNear', 8);
    game.swapTo(thrower); return true;
  }
  function pickSwitch(Gd, thrower, far) {
    if (passerBack(Gd, thrower, far)) return;
    if (!get('pickSwitch', 1) || !game.swapTo || game.DUEL) return;
    let best = null, bd = 1e9;
    for (const W of game.ALL) { if (W.team !== game.you.team) continue; const d = Math.hypot(W.pos.x - Gd.pos.x, W.pos.z - Gd.pos.z); if (d < bd) { bd = d; best = W; } }
    if (best && best !== game.you) game.swapTo(best);
  }
  // where the last throw left from (for Intercepts: how far a pass had gone when a defender reached it)
  const throwFrom = { W: null, x: 0, z: 0 };
  window.FEATURES.on('throw', (W) => { throwFrom.W = W; throwFrom.x = W.pos.x; throwFrom.z = W.pos.z; }, 'lab');
  // ---------------------------------------------------------------- Solid life: the team's shared health, on the Solid
  const life = { hp: 10, max: 10, shown: '' };
  const lifeOn = () => !!(get('solidLife', 0) && game.bossHook === hook);
  // ---------------------------------------------------------------- the HUD
  // Boss bar TOP: a thin, quiet bar at the top under Match's lives: its name, WARNING / OPENING, a dot per stage left
  // (Stages), damage draining away. Solid bar RING: in the bottom left corner, a ring of health round a copy of the
  // Solid turning slowly, with the same fire aura and sparks as the one on the field (Ball play's Fire aura, through
  // LAB.solidFire). BAR and PIPS are the older Solid bars, under the boss bar.
  const css = document.createElement('style');
  css.textContent = `.ar-top{position:fixed;left:50%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:7px;pointer-events:none;z-index:6;font-family:var(--font-pixel,monospace);color:#fff;text-shadow:0 0 3px #000;width:min(80vw,calc(440px * var(--hs,1)))}
  .ar-boss{width:100%;display:none}
  .ar-bh{display:flex;align-items:baseline;gap:calc(10px * var(--hs,1));margin:0 0 calc(5px * var(--hs,1));font-size:calc(10px * var(--hs,1));letter-spacing:calc(3px * var(--hs,1))}
  .ar-name{color:#f2e6cc;opacity:.95}
  .ar-tag{font-size:calc(9px * var(--hs,1));letter-spacing:calc(2px * var(--hs,1));color:#ff7a6a;opacity:0}
  .ar-tag.on{opacity:1}
  .ar-tag.open{color:#fff0c8;animation:arLow .6s steps(2) infinite}
  .ar-row{display:flex;align-items:center;gap:calc(10px * var(--hs,1))}
  .ar-bar{position:relative;flex:1;height:calc(5px * var(--hs,1));background:rgba(255,255,255,.2);box-shadow:0 0 0 1px rgba(0,0,0,.6)}
  .ar-bar b{position:absolute;left:0;top:0;bottom:0;width:100%;transform-origin:left}
  .ar-bar .chip{background:rgba(255,255,255,.55)}
  .ar-bar .fill{background:linear-gradient(90deg,#c89a50,#f4e2b8);box-shadow:0 0 5px rgba(255,210,140,.45)}
  .ar-bar.red .fill{background:linear-gradient(90deg,#c85048,#ffb0a0)}
  .ar-bar.hit .fill{background:#fff}
  .ar-bar.weak .fill{background:var(--mt-col,#b07aff);animation:arLow .5s steps(2) infinite}
  .ar-bar.shield{box-shadow:0 0 0 1px rgba(0,0,0,.6),0 0 6px #7ac8ff}
  .ar-bar .tick{position:absolute;top:-1px;bottom:-1px;width:2px;margin-left:-1px;background:#000}
  .ar-bar .mark{position:absolute;top:-3px;bottom:-3px;width:1px;background:#fff;display:none}
  .ar-stages{display:flex;gap:calc(7px * var(--hs,1))}
  .ar-stages i{width:calc(8px * var(--hs,1));height:calc(8px * var(--hs,1));transform:rotate(45deg);background:#f4e2b8;box-shadow:0 0 4px rgba(255,200,120,.6)}
  .ar-stages i.off{background:none;box-shadow:inset 0 0 0 1px rgba(255,255,255,.25)}
  .ar-stages i.now{animation:arLow .5s steps(2) infinite}
  .ar-stages i.gone{animation:arGone .7s steps(4) 1 forwards}
  .ar-life{display:flex;align-items:center;gap:6px;font-size:9px;letter-spacing:1px}
  .ar-life i{width:9px;height:12px;background:#fff4dc;clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%);filter:drop-shadow(0 0 3px #ffb060)}
  .ar-life i.off{background:#3a2a22;filter:none}
  .ar-life i.hit{animation:arHit .8s steps(6) 1}
  .ar-life.low i:not(.off){animation:arLow .5s steps(2) infinite}
  .ar-sl{display:flex;align-items:center;gap:7px;width:70%;font-size:8px;letter-spacing:2px}
  .ar-ico{width:13px;height:13px;flex:none;background:var(--sc,#fff);filter:drop-shadow(0 0 4px var(--sc,#fff))}
  .ar-sbar{position:relative;flex:1;height:5px;background:#0c0a14;border:1px solid #ffffff60}
  .ar-sbar b{position:absolute;left:0;top:0;bottom:0;transform-origin:left;width:100%}
  .ar-sbar .chip{background:#ff4050}
  .ar-sbar .fill{background:var(--sc,#fff);box-shadow:0 0 5px var(--sc,#fff)}
  .ar-sbar .tick{position:absolute;top:0;bottom:0;width:1px;background:#000000a0}
  .ar-sl.low .fill{animation:arLow .5s steps(2) infinite}
  .ar-n{min-width:16px;text-align:right}
  .ar-ring{position:fixed;left:max(calc(14px * var(--hs,1)),env(safe-area-inset-left,0px));bottom:calc(14px * var(--hs,1) + env(safe-area-inset-bottom,0px));width:calc(104px * var(--hs,1));height:calc(104px * var(--hs,1));pointer-events:none;z-index:6;display:none}
  .ar-ring canvas{position:absolute;inset:0;width:100%;height:100%}
  .ar-ring .chg{position:absolute;left:50%;bottom:calc(16px * var(--hs,1));transform:translateX(-50%);display:flex;gap:calc(4px * var(--hs,1));pointer-events:none}
  .ar-ring .chg i{width:calc(6px * var(--hs,1));height:calc(6px * var(--hs,1));transform:rotate(45deg);background:#fff;box-shadow:0 0 0 calc(1px * var(--hs,1)) rgba(0,0,0,.7)}
  .ar-ring .chg i.off{background:rgba(255,255,255,.18)}
  .ar-ring .num{position:absolute;left:50%;bottom:calc(-4px * var(--hs,1));transform:translateX(-50%);font-family:var(--font-pixel,monospace);font-size:calc(11px * var(--hs,1));line-height:1;color:#fff;background:rgba(0,0,0,.55);padding:calc(2px * var(--hs,1)) calc(5px * var(--hs,1));border-radius:calc(3px * var(--hs,1));text-shadow:0 0 2px #000}
  @keyframes arHit{0%,50%{background:#ff4050}100%{background:#3a2a22}}
  @keyframes arLow{50%{opacity:.35}}
  @keyframes arGone{0%{background:#fff;box-shadow:0 0 10px #fff;transform:rotate(45deg) scale(2)}100%{background:none;box-shadow:inset 0 0 0 1px rgba(255,255,255,.25);transform:rotate(45deg)}}
  @keyframes arShake{0%{transform:translateX(-3px)}50%{transform:translateX(3px)}100%{transform:none}}`;
  document.head.appendChild(css);
  const topEl = document.createElement('div'); topEl.className = 'ar-top'; topEl.style.display = 'none';
  topEl.innerHTML = `<div class="ar-boss"><div class="ar-bh"><span class="ar-name">ARCHON</span><span class="ar-tag"></span></div>
    <div class="ar-row"><div class="ar-bar"><b class="chip"></b><b class="fill"></b><i class="mark"></i></div><span class="ar-stages"></span></div></div>
    <div class="ar-life" style="display:none"></div>
    <div class="ar-sl" style="display:none"><i class="ar-ico"></i><span>SOLID</span><div class="ar-sbar"><b class="chip"></b><b class="fill"></b></div><span class="ar-n"></span></div>`;
  document.body.appendChild(topEl);
  const q = (c) => topEl.querySelector(c);
  const bossEl = q('.ar-boss'), barEl = q('.ar-bar'), bFill = q('.ar-bar .fill'), bChip = q('.ar-bar .chip'), bMark = q('.ar-bar .mark'), tagEl = q('.ar-tag'), stagesEl = q('.ar-stages');
  const lifeEl = q('.ar-life'), slEl = q('.ar-sl'), sFill = q('.ar-sbar .fill'), sChip = q('.ar-sbar .chip'), sN = q('.ar-n'), sIco = q('.ar-ico'), sBar = q('.ar-sbar');
  const ICON = { tetrahedron: 'polygon(50% 4%,96% 92%,4% 92%)', cube: 'polygon(12% 12%,88% 12%,88% 88%,12% 88%)', octahedron: 'polygon(50% 0,100% 50%,50% 100%,0 50%)',
    dodecahedron: 'polygon(50% 2%,98% 38%,80% 96%,20% 96%,2% 38%)', icosahedron: 'polygon(50% 0,93% 25%,93% 75%,50% 100%,7% 75%,7% 25%)' };
  const hud = { bossChip: 1, bossHold: 0, lastHp: -1, hitT: 0, s: 1, sChip: 1, sHold: 0, healT: 0, ticks: '', sticks: '', place: 0, stages: '', solidKey: '', gone: -1 };
  const pct = (el, k) => { const v = 'scaleX(' + Math.max(0, Math.min(1, k)).toFixed(4) + ')'; if (el.style.transform !== v) el.style.transform = v; };
  const hexOf = (S) => '#' + ((S && S.color ? S.color.getHex() : S ? S.col : 0xffffff) >>> 0).toString(16).padStart(6, '0');
  // HUD size: bigger on bigger screens (a laptop), never smaller than on the phone; HUD size knob on top
  function hudScale() { const k = Math.max(1, Math.min(2.2, Math.min(innerWidth / 820, innerHeight / 480))) * get('hudScale', 1); return Math.round(k * 100) / 100; }
  function placeTop() {
    const hs = hudScale() + ''; if (topEl.style.getPropertyValue('--hs') !== hs) topEl.style.setProperty('--hs', hs);
    if (RG && RG.el.style.getPropertyValue('--hs') !== hs) RG.el.style.setProperty('--hs', hs);
    const mt = document.querySelector('.mt-hud'), below = mt && mt.style.display !== 'none' ? mt.getBoundingClientRect().bottom + 6 : 10;
    const tall = innerHeight > innerWidth ? 92 : 0;   // upright, below the corner buttons
    topEl.style.top = 'max(' + Math.round(Math.max(below, tall)) + 'px, env(safe-area-inset-top))';
  }
  LAB.archonTopBar = () => !!(A && game.bossHook === hook && get('bossBar', 1) && D.alive && !D.dying);

  // ---- stages: the Archon's health in parts; each opening, enough damage breaks one (a dot goes out)
  const stg = { prev: -1, broke: false, wasOpen: false, hooked: false };
  const stages = () => Math.max(1, Math.round(get('stages', 4)));
  const stageSize = () => (game.demonMax || 1) / stages();
  const stagesLeft = (hp) => Math.max(0, Math.ceil(hp / stageSize() - 1e-6));
  const isOpen = () => (D.state === 'recover' || (D.stunT || 0) > 0) && !stg.broke;
  function stageHit() {   // after every other shelf's demonHit (hooked on the first frame), so Exposed and Match have had their say
    if (!A || game.bossHook !== hook || !D.alive || D.dying || D.dummy || stages() < 2 || (D.hp <= 0 && LAB.get('match.on'))) { stg.prev = D.hp; return; }   // (Match lets it below 0 only for a capture)
    const prev = stg.prev < 0 ? game.demonMax : stg.prev, n = stagesLeft(prev), floor = (n - 1) * stageSize(), open = isOpen();
    if (!open && D.hp > 0 && D.hp < prev) D.hp = prev - (prev - D.hp) * get('outside', 0.3);   // outside the opening it only grazes it
    if (n > 1 && D.hp <= floor + 1e-6) {
      if (open) breakStage(floor); else D.hp = floor + stageSize() * 0.02;   // a stage only breaks in the opening
    }
    stg.prev = D.hp;
  }
  function breakStage(floor) {
    D.hp = floor; stg.broke = true; hud.gone = stagesLeft(floor);
    A.core.getWorldPosition(tv);
    if (LAB.lightBurst) LAB.lightBurst(tv.clone(), 1.3); else { game.fxSphere(tv, 0xfff0c0, 5, 0.5); game.sparkBurst(tv, 50, 8, 0.9, 3, 0xffe0a0); }
    game.fxRing(D.pos.x, D.pos.z, 0xffd890, 9 * size(), 0.6); game.shake(0.45); A.flashT = 0.6;
    try { game.popup('BREAK!', new T.Vector3(tv.x, tv.y + 2.5, tv.z), '#fff0c0', true); } catch (e) {}
    D.state = 'recover'; D.atkT = Math.min(D.atkT, 0.8);   // it rises again soon after
  }
  function stageFrame() {
    if (!stg.hooked) { stg.hooked = true; window.FEATURES.on('demonHit', stageHit, 'lab'); }
    const open = D.state === 'recover' || (D.stunT || 0) > 0;
    if (open && !stg.wasOpen) stg.broke = false;   // a new opening
    stg.wasOpen = open;
    if (!D.alive) stg.prev = -1; else if (stg.prev < 0 || D.hp > stg.prev) stg.prev = D.hp;   // a new Archon, or healed
  }

  // ---- the Solid ring: a small 3D scene of its own, drawn by its own renderer. A copy of the Solid turns slowly in the
  // middle, its core, edges and glow copied each frame from the real one (so Solid look and Fire aura show), with the
  // same flame aura and orbiting sparks (Ball play's LAB.solidFire). It gives off real light (a point light in its
  // colour, as strong as the real one's), which lights a dark metal ring round it: the health is a band set into the
  // ring, lit by it too, a red band where it just lost some.
  let RG = null;
  const WHITE = new T.Color(1, 1, 1), RED2 = new T.Color(0xff3048);
  function arcMat(col, emi, metal) {   // a lit material that only shows the part of the ring between uFrom and uTo (0 to 1, from the top, clockwise)
    const m = new T.MeshStandardMaterial({ color: col, emissive: emi, metalness: metal == null ? 0.35 : metal, roughness: 0.35 });
    m.userData.from = { value: 0 }; m.userData.to = { value: 1 };
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uFrom = m.userData.from; sh.uniforms.uTo = m.userData.to;
      sh.vertexShader = 'varying vec3 vLoc;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLoc = position;');
      sh.fragmentShader = 'varying vec3 vLoc; uniform float uFrom, uTo;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n  float a = atan(vLoc.x, vLoc.y) / 6.2831853; if (a < 0.0) a += 1.0; if (a < uFrom || a > uTo) discard;');
    };
    return m;
  }
  function makeRing() {
    const el = document.createElement('div'); el.className = 'ar-ring';
    el.innerHTML = `<canvas></canvas><span class="chg"></span><span class="num"></span>`;
    document.body.appendChild(el);
    const cv = el.querySelector('canvas'), PX = 104;
    const R = new T.WebGLRenderer({ canvas: cv, alpha: true, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: true });
    R.setPixelRatio(1); R.setSize(PX, PX, false); R.setClearColor(0x000000, 0);
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, 0.1, 20); cam.position.set(0, 0.12, 4.1); cam.lookAt(0, 0, 0);
    scene.add(new T.AmbientLight(0x6a6080, 0.35));
    const key = new T.DirectionalLight(0xfff0e0, 0.35); key.position.set(-1, 2, 2); scene.add(key);
    const light = new T.PointLight(0xffffff, 2, 3.2, 2); scene.add(light);
    const spin = new T.Group(); scene.add(spin);
    // the ring: one 3D ring; the health is its lit part in the Solid's colour, red just after a hit, dark metal where it's gone
    const ring = new T.Group(); scene.add(ring);
    const RR = 0.98, ringGeo = new T.TorusGeometry(RR, 0.1, 8, 72);
    const hpMat = arcMat(0xffffff, 0x000000), chipMat = arcMat(0xff3048, 0x400810), restMat = arcMat(0x2a2632, 0x000000, 0.85);
    for (const m of [hpMat, chipMat, restMat]) ring.add(new T.Mesh(ringGeo, m));
    const shapes = new Map();
    const sats = []; const sg = new T.IcosahedronGeometry(0.055, 0);
    for (let i = 0; i < 15; i++) { const m = new T.Mesh(sg, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); m.visible = false; scene.add(m); sats.push(m); }
    RG = { el, R, scene, cam, spin, ring, light, hpMat, chipMat, restMat, px: PX, shapes, sats, flame: null, num: el.querySelector('.num'), chg: el.querySelector('.chg'), chgKey: '', t: 0, chip: 1, hold: 0, last: -1, heal: 0, shake: 0, show: false };
    window.FEATURES.on('camera', ringDraw, 'lab');   // drawn just before the game's own picture, once every shelf has set the real Solid's look
  }
  const SF = 0.44 / 0.26;   // the copy is this much bigger than the Solid on the field (and its aura with it)
  function ringShape(S) {
    let g = RG.shapes.get(S); if (g) return g;
    g = new T.Group();
    const line = new T.LineSegments(new T.EdgesGeometry(S.geo), new T.LineBasicMaterial({ color: 0xffffff }));
    const core = new T.Mesh(S.geo, new T.MeshBasicMaterial({ color: 0xffffff })); core.scale.setScalar(0.42);
    const fill = new T.Mesh(S.geo, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, blending: T.AdditiveBlending, depthWrite: false }));
    g.add(line, core, fill); g.scale.setScalar(0.44 / S.circ); g.userData = { line, core, fill };
    RG.spin.add(g); RG.shapes.set(S, g); return g;
  }
  function ringFrame(dt, show) {   // state, each frame (the drawing is in ringDraw)
    if (!show) { if (RG) { RG.el.style.display = 'none'; RG.show = false; } badgeOff(false); return; }
    if (!RG) makeRing();
    RG.el.style.display = 'block'; RG.show = true; badgeOff(true);
    RG.t += dt; RG.dt = dt;
    const kk = life.hp / (life.max || 1);
    if (RG.last >= 0 && kk < RG.last - 1e-4) { RG.hold = 0.5; RG.shake = 0.35; }
    if (RG.last >= 0 && kk > RG.last + 1e-4) RG.heal = 0.4;
    RG.last = kk;
    if ((RG.hold -= dt) <= 0) RG.chip += (kk - RG.chip) * (1 - Math.exp(-5 * dt)); if (RG.chip < kk) RG.chip = kk;
    RG.heal -= dt; RG.shake = Math.max(0, RG.shake - dt);
    const nTxt = hp100() + ''; if (RG.num.textContent !== nTxt) RG.num.textContent = nTxt;
    { const sv = LAB.resSaves ? LAB.resSaves() : null, key = sv && sv.max ? sv.n + '/' + sv.max : '';   // Resonance saves, as diamonds over the number
      if (key !== RG.chgKey) { RG.chgKey = key; RG.chg.innerHTML = sv && sv.max ? Array.from({ length: sv.max }, (_, i) => i < sv.n ? '<i></i>' : '<i class="off"></i>').join('') : ''; } }
  }
  function ringDraw() {
    if (!RG || !RG.show) return;
    const S = game.solid, F = LAB.solidFire || { k: 0, n: 0 }, k = F.k || 0, col = S.color, dt = RG.dt || 0.016;
    // the copy: the real one's colours this frame (core brightness, glow, the fire's white heat)
    for (const [S2, g] of RG.shapes) g.visible = S2 === S;
    const g = ringShape(S), u = g.userData;
    u.line.material.color.copy(S.lineMat ? S.lineMat.color : col); u.core.material.color.copy(S.coreMat ? S.coreMat.color : col);
    u.fill.material.color.copy(S.fillMat ? S.fillMat.color : col); u.fill.material.opacity = Math.min(0.9, (S.fillMat ? S.fillMat.opacity : 0.14) * 1.4);
    RG.spin.rotation.y += dt * 0.5; RG.spin.rotation.x = 0.25 + Math.sin(RG.t * 0.7) * 0.12;
    // its light: as strong as the real one's (which Solid look, resonance and the fire raise), flickering with the fire
    const li = game.orbLight ? game.orbLight.intensity : 1.5;
    RG.light.color.copy(col); RG.light.intensity = Math.min(6, 0.9 + li * 0.55) * (1 + (Math.random() - 0.5) * 0.25 * k);
    // the ring: tipped back a little and swaying, shaking when hit
    const sh = RG.shake > 0 ? Math.sin(RG.t * 70) * RG.shake * 0.25 : 0;
    RG.ring.rotation.set(-0.38 + Math.sin(RG.t * 0.5) * 0.05, Math.sin(RG.t * 0.37) * 0.08 + sh, sh * 0.5);
    const kk = Math.max(0, life.hp / (life.max || 1)), low = kk <= 0.3;
    const ch = Math.max(kk, RG.chip);
    RG.hpMat.userData.to.value = kk; RG.chipMat.userData.from.value = kk; RG.chipMat.userData.to.value = ch; RG.restMat.userData.from.value = ch;
    RG.hpMat.visible = kk > 0.001; RG.chipMat.visible = ch - kk > 0.001; RG.restMat.visible = ch < 0.999;
    // its pixels: as fine as the Solid's on the field (the game draws the Solid sharper than the world when Pixels is on)
    const opx = IG.r && IG.r.hudRT && IG.r.hudRT.width ? 112 / IG.r.hudRT.width : 1 / Math.min(devicePixelRatio || 1, 2);
    const px = Math.max(32, Math.min(260, Math.round(RG.el.offsetWidth / opx)));
    if (px !== RG.px) { RG.px = px; RG.R.setSize(px, px, false); }
    RG.hpMat.color.copy(col); RG.hpMat.emissive.copy(col).multiplyScalar(RG.heal > 0 ? 0.9 : low ? 0.15 + 0.45 * (Math.sin(RG.t * 12) * 0.5 + 0.5) : 0.42);
    if (RG.heal > 0) RG.hpMat.emissive.lerp(WHITE, 0.6);
    // the fire aura: a copy of the field's own flame (same shader, same clock, same strength), facing the camera
    if (F.mat && !RG.flame) {
      const fm = F.mat.clone();   // added light that leaves the canvas see-through (alpha untouched), so it glows over the game
      Object.assign(fm, { blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor });
      const m = new T.Mesh(new T.PlaneGeometry(1, 1), fm); m.scale.setScalar(3.2 * SF); m.position.z = -0.35 * SF; m.renderOrder = -1; RG.scene.add(m); RG.flame = m;
    }
    if (RG.flame) { RG.flame.visible = k > 0.01; const U = RG.flame.material.uniforms; U.t.value = F.t || 0; U.k.value = k; U.col.value.copy(col); U.rs.value = 0.26; }
    for (let i = 0; i < RG.sats.length; i++) {
      const s = RG.sats[i]; s.visible = i < (F.n || 0); if (!s.visible) continue;
      const n = F.n, a = F.even ? F.spin + i * Math.PI * 2 / n : F.spin * (i % 2 ? 1 : -0.8) + i * 2.399, tilt = F.even ? 0.45 : i * 0.7, r = (0.42 + F.res * 0.05) * F.dist * SF;
      s.position.set(Math.cos(a) * r, Math.sin(a) * r * Math.sin(tilt), Math.sin(a) * r * Math.cos(tilt));
      s.material.color.copy(col).lerp(WHITE, 0.4 + 0.1 * (i % 3)); s.scale.setScalar(F.size * SF);
    }
    RG.R.render(RG.scene, RG.cam);
  }
  let badgeHidden = false;
  function badgeOff(on) {   // the game's own corner badge sits in the same corner: it steps aside while the ring shows
    if (on === badgeHidden) return; badgeHidden = on;
    const b = LAB.get('hud.badge') ?? 1;
    document.body.classList.toggle('lab-nobadge', on || !b); game.hudOff = on || !b;
  }

  // ---- IN GAME (HUD style): the boss bar and the Solid ring painted into the game's own picture before the screen
  // effects (LAB.screen.addPre), so pixels, colours, the curved screen, PS1, PS2 and film work on them like on the rest.
  // Each is drawn into a small 2D canvas from where its DOM copy sits (kept, see-through, for the layout), then laid on
  // a quad over that place.
  const IG = { added: false, on: false, qs: null, qc: null, layers: [], goneAt: 0, gone: -1, shakeAt: 0 };
  const inGame = () => get('hudStyle', 1) === 1 && !!LAB.screen;
  const igStage = { active: () => IG.on, render: (r, rt) => igRender(r, rt) };
  function igLayer(i) {
    let L = IG.layers[i]; if (L) return L;
    const cv = document.createElement('canvas'), cx = cv.getContext('2d'), tex = new T.CanvasTexture(cv);
    tex.minFilter = T.LinearFilter; tex.generateMipmaps = false; tex.premultiplyAlpha = true;
    const mat = new T.ShaderMaterial({ transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false,
      uniforms: { tMap: { value: tex }, uRect: { value: new T.Vector4() }, uBri: { value: 1 } },
      vertexShader: 'uniform vec4 uRect; varying vec2 vU; void main(){ vU = position.xy * 0.5 + 0.5; gl_Position = vec4(mix(uRect.xy, uRect.zw, vU), 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D tMap; uniform float uBri; varying vec2 vU; void main(){ vec4 c = texture2D(tMap, vU); c.rgb *= uBri; gl_FragColor = c; }' });
    const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), mat); mesh.frustumCulled = false;
    if (!IG.qs) { IG.qs = new T.Scene(); IG.qc = new T.Camera(); }
    IG.qs.add(mesh); return (IG.layers[i] = { cv, cx, tex, mesh, w: 0, h: 0 });
  }
  function igText(c, str, x, y, size, col, sp) {   // pixel font, letter by letter (letter spacing everywhere), with a dark outline so it reads through the screen effects
    c.font = size + 'px Silkscreen, ui-monospace, monospace'; c.textBaseline = 'top'; c.lineJoin = 'round'; c.lineWidth = Math.max(1.5, size * 0.2); c.strokeStyle = 'rgba(0,0,0,0.8)'; c.fillStyle = col;
    let xx = x; for (const ch of str) { c.strokeText(ch, xx, y); xx += c.measureText(ch).width + sp; }
    for (const ch of str) { c.fillText(ch, x, y); x += c.measureText(ch).width + sp; }
  }
  const fsz = (el) => parseFloat(getComputedStyle(el).fontSize) || 10, lsp = (el) => parseFloat(getComputedStyle(el).letterSpacing) || 0;
  function igBoss(c, now) {
    const n = tagEl.getBoundingClientRect(), nm = q('.ar-name').getBoundingClientRect(), b = barEl.getBoundingClientRect();
    const ne = q('.ar-name'); igText(c, 'ARCHON', nm.left, nm.top, fsz(ne), '#f2e6cc', lsp(ne));
    const tag = tagEl.textContent;
    if (tag && !(tag === 'OPENING' && Math.floor(now * 3.3) % 2)) igText(c, tag, n.left, n.top, fsz(tagEl), tag === 'WARNING' ? '#ff7a6a' : '#fff0c8', lsp(tagEl));
    const k = Math.max(0, D.hp / (game.demonMax || 1)), cls = barEl.className;
    c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(b.left - 1, b.top - 1, b.width + 2, b.height + 2);
    c.fillStyle = 'rgba(255,255,255,0.2)'; c.fillRect(b.left, b.top, b.width, b.height);
    c.fillStyle = 'rgba(255,255,255,0.55)'; c.fillRect(b.left, b.top, b.width * hud.bossChip, b.height);
    let g;
    if (cls.includes('hit')) g = '#ffffff';
    else if (cls.includes('weak')) g = Math.floor(now * 4) % 2 ? (barEl.style.getPropertyValue('--mt-col') || '#b07aff') : 'rgba(176,122,255,0.35)';
    else { g = c.createLinearGradient(b.left, 0, b.right, 0); const red = cls.includes('red'); g.addColorStop(0, red ? '#c85048' : '#c89a50'); g.addColorStop(1, red ? '#ffb0a0' : '#f4e2b8'); }
    c.fillStyle = g; c.shadowColor = 'rgba(255,210,140,0.45)'; c.shadowBlur = 5; c.fillRect(b.left, b.top, b.width * k, b.height); c.shadowBlur = 0;
    c.fillStyle = '#000'; const ns = stages(); for (let i = 1; i < ns; i++) c.fillRect(b.left + b.width * i / ns - 1, b.top - 1, 2, b.height + 2);
    if (bMark.style.display === 'block') { c.fillStyle = '#fff'; c.fillRect(b.left + b.width * (LAB.get('match.capture') ?? 0.2), b.top - 3, 1, b.height + 6); }
    if (cls.includes('shield')) { c.strokeStyle = '#7ac8ff'; c.lineWidth = 1; c.strokeRect(b.left - 2, b.top - 2, b.width + 4, b.height + 4); }
    // the stage dots
    [...stagesEl.children].forEach((d, i) => {
      const r = d.getBoundingClientRect(), cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2, h = d.offsetWidth * 0.7;
      let lit = !d.classList.contains('off') && !d.classList.contains('gone'), sc = 1;
      if (d.classList.contains('now') && Math.floor(now * 4) % 2) lit = false;
      if (d.classList.contains('gone')) { const u = (now - IG.goneAt) / 0.7; if (u < 1) { lit = true; sc = 2 - u; } }
      c.beginPath(); c.moveTo(cx, cy - h * sc); c.lineTo(cx + h * sc, cy); c.lineTo(cx, cy + h * sc); c.lineTo(cx - h * sc, cy); c.closePath();
      if (lit) { c.fillStyle = sc > 1 ? '#ffffff' : '#f4e2b8'; c.shadowColor = 'rgba(255,200,120,0.7)'; c.shadowBlur = 5; c.fill(); c.shadowBlur = 0; }
      else { c.strokeStyle = 'rgba(255,255,255,0.3)'; c.lineWidth = 1; c.stroke(); }
    });
  }
  function igRing(c, now, b) {
    c.drawImage(RG.R.domElement, b.left, b.top, b.width, b.height);
    // the number in a small dark tag under the ring, at the same place and size as its DOM copy
    const k = b.width / RG.el.offsetWidth, nr = RG.num, w = nr.offsetWidth * k, h = nr.offsetHeight * k, x = b.left + b.width / 2 - w / 2, y = b.bottom - (RG.el.offsetHeight - nr.offsetTop - nr.offsetHeight) * k - h;
    c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(x, y, w, h);
    const fs = fsz(nr) * k; c.font = fs + 'px Silkscreen, ui-monospace, monospace'; const tw = c.measureText(nr.textContent).width;
    igText(c, nr.textContent, x + (w - tw) / 2, y + (h - fs) / 2, fs, '#ffffff', 0);
    for (const d of RG.chg.children) {   // the Resonance saves, where they sit over the number
      const r = d.getBoundingClientRect(), er = RG.el.getBoundingClientRect(), cx = b.left + (r.left + r.width / 2 - er.left) * k, cy = b.top + (r.top + r.height / 2 - er.top) * k, q = r.width * k * 0.75;
      c.save(); c.translate(cx, cy); c.rotate(Math.PI / 4); c.fillStyle = 'rgba(0,0,0,0.7)'; c.fillRect(-q / 2 - k, -q / 2 - k, q + 2 * k, q + 2 * k);
      c.fillStyle = d.classList.contains('off') ? 'rgba(255,255,255,0.18)' : '#ffffff'; c.fillRect(-q / 2, -q / 2, q, q); c.restore();
    }
  }
  // where to paint the ring so that, once Curve, Bulge and Swirl have bent the picture, it shows whole, a little in
  // from the corner of what's left of the picture, at its own size
  function ringPic() { return cornerPic(-1, RG.el.getBoundingClientRect()); }
  // a ring-sized box in a bottom corner (side -1 left, 1 right), as cornerPic would paint it IN GAME, or where the DOM
  // ring sits (mirrored for the right): the D-pad map (Team shelf) is centred where the ring is, in the other corner
  function domCorner(side) {
    const hs = hudScale(), w = 104 * hs, m = 14 * hs, left = side < 0 ? m : innerWidth - m - w, bottom = innerHeight - m;
    return { left, top: bottom - w, right: left + w, bottom, width: w, height: w };
  }
  LAB.hudCorner = (side) => (inGame() && LAB.onScreen ? cornerPic(side, domCorner(side)) : domCorner(side));
  LAB.hudInGame = () => inGame();
  LAB.hudScale = () => hudScale();
  LAB.igText = (...a) => igText(...a);
  const igJobs = new Map();   // other shelves' IN GAME pieces: key -> () => [rect, draw(c, now, rect), pad] or null
  LAB.igJob = (key, fn) => { if (fn) igJobs.set(key, fn); else igJobs.delete(key); };
  function cornerPic(side, rr) {
    const W = innerWidth, H = innerHeight, on = LAB.onScreen;
    if (!on) return rr;
    const c0 = on(side < 0 ? 0 : 1, 0), m = 14 * hudScale();   // the picture's bottom corner, on screen (0..1, y up)
    const sx = side < 0 ? c0[0] * W + m + rr.width / 2 : c0[0] * W - m - rr.width / 2, sy = (1 - c0[1]) * H - m - rr.height / 2;   // the box's centre on screen, in px from the top
    let px = sx / W, py = 1 - sy / H;
    for (let i = 0; i < 8; i++) { const o = on(px, py); px += sx / W - o[0]; py += (1 - sy / H) - o[1]; }   // the picture point that lands there
    const d = 0.01, o1 = on(px, py), o2 = on(px + d, py), k = Math.max(0.3, Math.hypot((o2[0] - o1[0]) * W, (o2[1] - o1[1]) * H) / (d * W));
    const w = rr.width / k, cx = px * W, cy = (1 - py) * H;
    return { left: cx - w / 2, top: cy - w / 2, right: cx + w / 2, bottom: cy + w / 2, width: w, height: w };
  }
  function igRender(r, rt) {
    IG.r = r;
    const W = innerWidth, H = innerHeight, sx = rt.width / W, sy = rt.height / H, now = performance.now() / 1000, jobs = [];
    if (bossEl.style.display === 'block' && topEl.style.display !== 'none') jobs.push([bossEl.getBoundingClientRect(), igBoss, 14]);
    if (RG && RG.el.style.display === 'block') jobs.push([ringPic(), igRing, 10 * hudScale()]);
    for (const fn of igJobs.values()) { const j = fn(); if (j) jobs.push(j); }
    IG.layers.forEach(L => { L.mesh.visible = false; });
    jobs.forEach(([b, draw, pad], i) => {
      const L = igLayer(i), x0 = Math.floor(b.left - pad), y0 = Math.floor(b.top - pad), x1 = Math.ceil(b.right + pad), y1 = Math.ceil(b.bottom + pad);
      const cw = Math.max(2, Math.round((x1 - x0) * sx)), ch = Math.max(2, Math.round((y1 - y0) * sy));
      if (L.w !== cw || L.h !== ch) { L.cv.width = cw; L.cv.height = ch; L.w = cw; L.h = ch; L.tex.dispose(); }
      const c = L.cx; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cw, ch); c.setTransform(sx, 0, 0, sy, -x0 * sx, -y0 * sy);
      draw(c, now, b);
      L.tex.needsUpdate = true; L.mesh.visible = true;
      const U = L.mesh.material.uniforms; U.uRect.value.set(x0 / W * 2 - 1, 1 - y1 / H * 2, x1 / W * 2 - 1, 1 - y0 / H * 2); U.uBri.value = get('hudBright', 0.9);
    });
    if (!jobs.length) return;
    const ac = r.autoClear; r.autoClear = false; r.setRenderTarget(rt); r.render(IG.qs, IG.qc); r.autoClear = ac;
  }
  function igFrame() {   // each frame: is it on, and the DOM copies see-through while it is
    let extra = false; for (const fn of igJobs.values()) if (fn()) { extra = true; break; }
    const want = inGame() && (extra || (bossEl.style.display === 'block' && topEl.style.display !== 'none') || !!(RG && RG.el.style.display === 'block'));
    if (want && !IG.added) { LAB.screen.addPre(igStage); IG.added = true; }
    if (want !== IG.on) { IG.on = want; if (LAB.screen) LAB.screen.sync(); }
    const op = want ? '0' : '';
    if (bossEl.style.opacity !== op) bossEl.style.opacity = op;
    if (RG && RG.el.style.opacity !== op) RG.el.style.opacity = op;
    if (hud.gone !== IG.gone) { IG.gone = hud.gone; IG.goneAt = performance.now() / 1000; }
  }
  window.FEATURES.on('frame', () => { if (igJobs.size) igFrame(); }, 'lab');   // with the Archon off too, for the other shelves' pieces
  function hudFrame(dt) {   // every frame while the Archon is on
    stageFrame();
    const bossOn = !!(A && get('bossBar', 1) && D.alive && !D.dying && !D.dummy && A.grow > 0.3), lifeShown = lifeOn(), style = get('lifeStyle', 2);
    ringFrame(dt, lifeShown && style === 2);
    const topLife = lifeShown && style < 2;
    topEl.style.display = bossOn || topLife ? 'flex' : 'none';
    if ((hud.place -= dt) <= 0) { hud.place = 0.3; placeTop(); }
    if (!bossOn && !topLife) return;
    bossEl.style.display = bossOn ? 'block' : 'none';
    if (bossOn) {
      const max = game.demonMax || 1, k = Math.max(0, D.hp / max);
      if (hud.lastHp >= 0 && D.hp < hud.lastHp - 0.01) { hud.hitT = 0.1; hud.bossHold = 0.55; }
      hud.lastHp = D.hp;
      if ((hud.bossHold -= dt) <= 0) hud.bossChip += (k - hud.bossChip) * (1 - Math.exp(-5 * dt));
      if (hud.bossChip < k) hud.bossChip = k;
      pct(bFill, k); pct(bChip, hud.bossChip); hud.hitT -= dt;
      const n = stages(), tk = n + '';
      if (tk !== hud.ticks) { hud.ticks = tk; barEl.querySelectorAll('.tick').forEach(e => e.remove()); for (let i = 1; i < n; i++) { const t = document.createElement('i'); t.className = 'tick'; t.style.left = (i / n * 100) + '%'; barEl.appendChild(t); } }
      const shield = get('shield', 0) && guardsUp() > 0, match = !!LAB.get('match.on'), cap = LAB.get('match.capture') ?? 0.2, weak = match && k <= cap;
      bMark.style.display = match ? 'block' : 'none';
      if (match) { bMark.style.left = (cap * 100).toFixed(1) + '%'; const mt = document.querySelector('.mt-hud'); if (mt) barEl.style.setProperty('--mt-col', mt.style.getPropertyValue('--mt-col')); }
      const cls = 'ar-bar' + (weak ? ' weak' : A.red > 0.3 ? ' red' : '') + (hud.hitT > 0 ? ' hit' : '') + (shield ? ' shield' : '');
      if (barEl.className !== cls) barEl.className = cls;
      const open = n > 1 && isOpen() && A.dim > 0.5;
      const tag = weak ? '' : A.red > 0.3 ? 'WARNING' : A.dim > 0.5 ? (stg.broke ? 'BROKEN' : 'OPENING') : '', tcls = 'ar-tag' + (tag ? ' on' : '') + (tag === 'OPENING' ? ' open' : '');
      if (tagEl.textContent !== tag) tagEl.textContent = tag; if (tagEl.className !== tcls) tagEl.className = tcls;
      // a dot for each stage: lit while it stands, blinking while it can be broken, flashing out when it breaks
      const left = stagesLeft(D.hp), key = n > 1 ? n + ':' + left + ':' + (open ? 1 : 0) + ':' + hud.gone : '';
      if (key !== hud.stages) { hud.stages = key; stagesEl.innerHTML = n > 1 ? Array.from({ length: n }, (_, i) => `<i class="${i < left ? (open && i === left - 1 ? 'now' : '') : (i === hud.gone ? 'gone' : 'off')}"></i>`).join('') : ''; }
    } else hud.lastHp = -1;
    // the Solid, up here (BAR or PIPS)
    const bar = style === 1;
    lifeEl.style.display = topLife && !bar ? 'flex' : 'none';
    slEl.style.display = topLife && bar ? 'flex' : 'none';
    if (topLife && bar) {
      const k = life.hp / (life.max || 1);
      if (k < hud.s - 1e-4) hud.sHold = 0.5;
      hud.s = k;
      if ((hud.sHold -= dt) <= 0) hud.sChip += (k - hud.sChip) * (1 - Math.exp(-5 * dt)); if (hud.sChip < k) hud.sChip = k;
      pct(sFill, k); pct(sChip, hud.sChip);
      const tk = life.max + ''; if (tk !== hud.sticks) { hud.sticks = tk; sBar.querySelectorAll('.tick').forEach(e => e.remove()); for (let i = 1; i < life.max; i++) { const t = document.createElement('i'); t.className = 'tick'; t.style.left = (i / life.max * 100) + '%'; sBar.appendChild(t); } }
      const S = game.solid, key = S ? S.name + ':' + hexOf(S) : '';
      if (key !== hud.solidKey) { hud.solidKey = key; slEl.style.setProperty('--sc', hexOf(S)); sIco.style.clipPath = ICON[S && S.name] || ICON.octahedron; }
      const nTxt = hp100() + ''; if (sN.textContent !== nTxt) sN.textContent = nTxt;
      const lc = 'ar-sl' + (k <= 0.3 ? ' low' : ''); if (slEl.className !== lc) slEl.className = lc;
    }
  }
  function drawLife(lost) {   // PIPS (the old look), redrawn when it changes; BAR and RING are drawn each frame by hudFrame
    const on = lifeOn(); if (!on) { lifeEl.style.display = 'none'; return; }
    if (get('lifeStyle', 2)) return;
    const k = life.max + ':' + life.hp + ':' + (lost || 0); if (k === life.shown && !lost) return; life.shown = k;
    const n = Math.ceil(life.hp - 1e-6);
    lifeEl.className = 'ar-life' + (life.hp <= life.max * 0.3 ? ' low' : '');
    lifeEl.innerHTML = 'SOLID ' + Array.from({ length: life.max }, (_, i) => `<i class="${i < n ? '' : 'off'}${lost && i >= n && i < n + lost ? ' hit' : ''}"></i>`).join('');
  }
  // for the Floor shelf: hurt the Solid (a floor burst it's caught in)
  LAB.archonHurtSolid = (n, at) => {
    if (!lifeOn() || n <= 0) return 0;
    const was = life.hp; life.hp = Math.max(0, life.hp - n); drawLife(Math.min(n, life.max));
    const o = game.orb; try { game.popup('-' + n, new T.Vector3(o.p.x, o.p.y + 1.6, o.p.z), '#ff6a5a', true); } catch (e) {}
    game.sparkBurst(o.p, 20, 4, 0.5, 2.5, 0xff6070);
    if (life.hp <= 0) shatter();
    return was - life.hp;
  };
  function hp100() { return Math.max(0, Math.ceil(life.hp / (life.max || 1) * 100 - 1e-6)); }   // the number shown: out of 100, whatever the max
  function resetLife() { life.max = Math.round(get('solidHp', 10)); life.hp = life.max; life.shown = ''; drawLife(); }
  // for the Spells shelf: heal the Solid, hurt a defender (and break it at 0, as a hard throw does)
  LAB.archonHeal = (n) => { if (!lifeOn() || life.hp >= life.max) return 0; const was = life.hp; life.hp = Math.min(life.max, life.hp + n); drawLife(); return life.hp - was; };
  LAB.archonHurtGuard = (Gd, n, px, pz, push) => {
    if (!Gd.up) return;
    Gd.hp -= n; Gd.stunT = Math.max(Gd.stunT, 1.6); Gd.flash = 1;
    const dx = Gd.pos.x - px, dz = Gd.pos.z - pz, d = Math.hypot(dx, dz) || 1; Gd.vel.set(dx / d * (push || 6), 0, dz / d * (push || 6));
    if (Gd.hp <= 0) {
      if (Gd.hold) letGo(Gd); Gd.up = false; Gd.backT = get('guardBack', 12); stats.breaks++; tv.set(Gd.pos.x, Gd.y, Gd.pos.z);
      game.fxSphere(tv, 0xfff0c0, 3, 0.4); game.sparkBurst(tv, 40, 6, 0.8, 3, 0xffe0a0);
      Gd.g.visible = false; Gd.sh.visible = false; Gd.ringFx.visible = false;
    }
  };
  window.FEATURES.on('catch', (W, caught) => { if (lifeOn() && caught && life.hp < life.max) { life.hp = Math.min(life.max, life.hp + get('heal', 0.5)); drawLife(); } }, 'lab');
  function shatter() {
    const o = game.orb; stats.shatters++;
    game.fxSphere(o.p, 0xffffff, 6, 0.5); game.sparkBurst(o.p, 70, 9, 1, 3, 0xfff0c0); game.fxRing(o.p.x, o.p.z, 0xff4050, 9, 0.6); game.shake(0.5);
    try { game.popup('THE SOLID SHATTERED', new T.Vector3(o.p.x, o.p.y + 2, o.p.z), '#ff6a5a', true); } catch (e) {}
    if (!(LAB.matchLose && LAB.matchLose('solid'))) { D.hp = game.demonMax; A.flashT = 0.6; }   // without Match: the Archon is whole again
    resetLife();
  }
  function loose(o, vx, vy, vz) {   // put the Solid back in the air, nobody's
    o.state = 'air'; o.holder = null; o.v.set(vx, vy, vz); o.w.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
    o.res = 0; o.chain = null; o.special = null; o.fast = false; o.oop = false; o.bowl = false; o.hitCD = 0.35; o.last = null; o.touched = true;
    o.labTo = null; o.labMadden = null; o.labSuper = null; o.labMul = null;
  }
  function letGo(Gd) { if (Gd.hold && game.orb.state === 'labHeld') loose(game.orb, 0, 5, 0); Gd.hold = null; if (Gd.aura) Gd.aura.visible = false; }
  function take(Gd, o) {   // a defender takes the Solid
    o.labLostTo = performance.now();   // (Resonance keeping: a defender's doing costs more)
    loose(o, 0, 0, 0); o.state = 'labHeld'; o.touched = false; Gd.hold = { t: 0 }; stats.steals++;
    tv.set(Gd.pos.x, Gd.y, Gd.pos.z); game.fxRing(Gd.pos.x, Gd.pos.z, 0xff4050, 2.6, 0.4); game.sparkBurst(tv, 16, 3, 0.4, 2, 0xff6070); game.shake(0.12);
    try { game.popup('TAKEN', new T.Vector3(Gd.pos.x, Gd.y + 2, Gd.pos.z), '#ff6a7a', true); } catch (e) {}
  }
  function holdFrame(Gd, dt) {   // returns true while it still holds the Solid
    const o = game.orb;
    if (o.state !== 'labHeld') { Gd.hold = null; if (Gd.aura) Gd.aura.visible = false; return false; }   // the game took it back (a reset)
    const H = Gd.hold, len = get('stealTime', 1.4); H.t += dt; const k = Math.min(1, H.t / len);
    // shaking in front of its eye, the light around it swelling
    const j = 0.04 + k * 0.22;
    o.p.set(Gd.pos.x + Math.sin(Gd.yaw) * 0.9 + (Math.random() - 0.5) * j, Gd.y + (Math.random() - 0.5) * j, Gd.pos.z + Math.cos(Gd.yaw) * 0.9 + (Math.random() - 0.5) * j);
    o.v.set(0, 0, 0); game.orb.flash = k * 2;
    if (!Gd.aura) { Gd.aura = new T.Mesh(new T.SphereGeometry(1, 16, 12), glow(0xffe0b0, 0, true)); game.scene.add(Gd.aura); }
    Gd.aura.visible = true; Gd.aura.position.set(Gd.pos.x, Gd.y, Gd.pos.z); Gd.aura.scale.setScalar(0.8 + k * 1.5 + Math.sin(game.time * 40) * 0.08 * k); Gd.aura.material.opacity = 0.08 + k * 0.22;
    if (Math.random() < 0.3 + k) { tv.copy(o.p); tv2.set((Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.5) * 4); game.spark(tv, tv2, 0.3, 0.5, Math.random() < 0.5 ? 0xfff0c0 : 0xff6070, 2); }
    game.shake(0.02 + k * 0.05);
    // run into it in time and it lets go
    for (const W of game.ALL) {
      if (W.downT > 0) continue;
      if (Math.hypot(W.pos.x - Gd.pos.x, W.pos.z - Gd.pos.z) < 1.45) {
        const dx = W.pos.x - Gd.pos.x, dz = W.pos.z - Gd.pos.z, dl = Math.hypot(dx, dz) || 1;
        Gd.hold = null; Gd.aura.visible = false; Gd.stunT = 1.4; Gd.flash = 1; stats.rescues++;
        o.p.set(Gd.pos.x + dx / dl * 0.6, Gd.y + 0.3, Gd.pos.z + dz / dl * 0.6); loose(o, dx / dl * 2, 5.5, dz / dl * 2); o.touched = false;
        tv.copy(o.p); game.sparkBurst(tv, 22, 4, 0.5, 2.5, 0xffffff); game.shake(0.15);
        try { game.popup('FREED', new T.Vector3(W.pos.x, 2.4, W.pos.z), '#ffffff', true); } catch (e) {}
        return false;
      }
    }
    if (H.t < len) return true;
    // too late: the pulse
    const dmg = get('stealDmg', 3); life.hp = Math.max(0, life.hp - dmg); stats.pulses++;
    tv.set(Gd.pos.x, Gd.y, Gd.pos.z); game.fxSphere(tv, 0xfff0c0, 4.5, 0.4); game.fxRing(Gd.pos.x, Gd.pos.z, 0xffd0a0, 4.5, 0.5); game.sparkBurst(tv, 40, 7, 0.7, 3, 0xffe0b0); game.shake(0.35);
    for (const W of game.ALL) { const dx = W.pos.x - Gd.pos.x, dz = W.pos.z - Gd.pos.z, d = Math.hypot(dx, dz) || 1; if (d < 3.6 && W.downT <= 0 && W.diveT <= 0) game.knockDown(W, dx / d, dz / d, 9); }
    const ax = Gd.pos.x - D.pos.x, az = Gd.pos.z - D.pos.z, al = Math.hypot(ax, az) || 1;
    // the Solid goes flying, somewhere new each time (mostly away from the Archon), and they leave it be for a moment
    const fa = Math.atan2(ax, az) + (Math.random() - 0.5) * 2.4, fs = get('pulseFling', 13) * (0.75 + Math.random() * 0.5);
    loose(o, Math.sin(fa) * fs, 9 + Math.random() * 3, Math.cos(fa) * fs); o.labNoGrab = game.time + get('regrab', 2);
    Gd.hold = null; Gd.aura.visible = false; Gd.swatCD = 1.5;
    drawLife(Math.min(dmg, life.max));
    if (life.hp <= 0) shatter();
    return false;
  }
  function hideGuards() { for (const Gd of G) { if (Gd.hold) letGo(Gd); Gd.up = false; Gd.g.visible = false; Gd.sh.visible = false; Gd.ringFx.visible = false; } }
  function guardsUp() { let n = 0; const c = get('guards', 4); for (const Gd of G) if (Gd.i < c && Gd.up) n++; return n; }
  function shieldFx() { const n = guardsUp(); if (!n) return; A.core.getWorldPosition(tv); for (const Gd of G) if (Gd.up && Gd.i < get('guards', 4)) { tv2.set(Gd.pos.x, Gd.y, Gd.pos.z); const b = tv2.clone(); game.fxSphere(b, 0xff8a60, 0.9, 0.25); } game.fxSphere(tv, 0xff6a50, 3.2 * size(), 0.3); }
  function knockOff(Gd, o, hard) {   // the Solid bounces off a defender: it's loose, its resonance gone
    o.labLostTo = performance.now();
    const hs = Math.hypot(o.v.x, o.v.z) || 1;
    let ax = o.p.x - Gd.pos.x, az = o.p.z - Gd.pos.z; const al = Math.hypot(ax, az) || 1; ax /= al; az /= al;
    const side = Math.random() < 0.5 ? 1 : -1, bx = ax * 0.6 - o.v.z / hs * side * 0.5 - o.v.x / hs * 0.4, bz = az * 0.6 + o.v.x / hs * side * 0.5 - o.v.z / hs * 0.4, bl = Math.hypot(bx, bz) || 1;
    const out = hard ? 4 : 5.5;
    o.v.set(bx / bl * out, hard ? 9 : 7.5, bz / bl * out); o.w.set((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16);
    o.p.set(Gd.pos.x + ax * 1.15, Math.max(o.p.y, Gd.y), Gd.pos.z + az * 1.15);
    o.res = 0; o.chain = null; o.special = null; o.fast = false; o.oop = false; o.bowl = false; o.hitCD = 0.5; o.last = null; o.touched = false;
    o.labTo = null; o.labMadden = null; o.labSuper = null; o.labMul = null;
    tv.set(Gd.pos.x, Gd.y, Gd.pos.z); game.fxRing(Gd.pos.x, Gd.pos.z, 0xff4050, 2.4, 0.35); game.sparkBurst(tv, 18, 4, 0.5, 2.5, hard ? 0xffffff : 0xff6070);
    Gd.flash = 1; game.shake(hard ? 0.2 : 0.12);
  }
  // a wizard (not the thrower) right there to catch it: the defenders leave that one alone
  function catcherNear(x, z, thrower) { for (const W of game.ALL) if (W !== thrower && W.downT <= 0 && Math.hypot(W.pos.x - x, W.pos.z - z) < 2.2) return true; return false; }
  function tackleGuard(Gd, W, ux, uz) {
    const len = get('tackledFor', 2.2), o = game.orb;
    Gd.downT = len; Gd.stunT = Math.max(Gd.stunT, len); Gd.fallSide = Math.random() < 0.5 ? -1 : 1; Gd.flash = 1; Gd.swatCD = Math.max(Gd.swatCD, len);
    Gd.vel.set(ux * 7, 0, uz * 7); rush.set.delete(Gd); stats.tackles = (stats.tackles || 0) + 1;
    tv.set(Gd.pos.x, Gd.y, Gd.pos.z); game.sparkBurst(tv, 20, 4, 0.5, 2.5, 0xffe0b0); game.fxRing(Gd.pos.x, Gd.pos.z, 0xffffff, 2.4, 0.35); game.shake(0.2);
    if (game.rumble) try { game.rumble(W, 0.6, 0.6, 140); } catch (e) {}
    try { game.popup('TACKLED', new T.Vector3(Gd.pos.x, Gd.y + 2, Gd.pos.z), '#ffffff', true); } catch (e) {}
    if (Gd.hold && o.state === 'labHeld') {   // it lets go: the Solid pops up toward whoever tackled it
      Gd.hold = null; if (Gd.aura) Gd.aura.visible = false; stats.rescues++;
      o.p.set(Gd.pos.x, Gd.y + 0.8, Gd.pos.z); loose(o, -ux * 2.5, 6.5, -uz * 2.5); o.touched = false; o.labNoGrab = game.time + get('regrab', 2);
    }
    if (get('tackleHurt', 0)) LAB.archonHurtGuard && LAB.archonHurtGuard(Gd, 1, W.pos.x, W.pos.z, 7);
  }
  function guardsFrame(dt) {
    const count = A && D.alive && !D.dying && A.grow >= 1 ? Math.round(get('guards', 4)) : 0;
    while (G.length < count) G.push(buildGuard(G.length));
    const o = game.orb, s = size(), ring = get('guardRing', 13), speed = get('guardSpeed', 5.5), reachR = get('guardReach', 1.4), t = game.time;
    const holder = o.state === 'held' ? o.holder : null;
    // passing lanes: a point a little past halfway from the holder to each teammate who's up
    const lanes = [];
    if (holder) for (const W of game.ALL) { if (W === holder || W.downT > 0) continue; const dx = W.pos.x - holder.pos.x, dz = W.pos.z - holder.pos.z; if (Math.hypot(dx, dz) > 4) lanes.push(V(holder.pos.x + dx * 0.58, 0, holder.pos.z + dz * 0.58)); }
    // a pass or shot in the air: the defender that can get under it first goes for it
    let chaser = null, chaseAt = null;
    const flying = o.state === 'air' && !o.touched && o.last && Math.hypot(o.v.x, o.v.z) > 2;
    if (flying) {
      let best = 1e9; const g = game.G * (game.solid.grav || 1);
      for (let k = 1; k <= 24; k++) {
        const tt = k * 0.06, px = o.p.x + o.v.x * tt, pz = o.p.z + o.v.z * tt, py = o.p.y + o.v.y * tt - 0.5 * g * tt * tt;
        if (py < 0.2) break;
        if (py > 3.2) continue;   // over their heads
        if (catcherNear(px, pz, o.last)) continue;   // a teammate's catch: theirs
        for (const Gd of G) { if (Gd.i >= count || !Gd.up || Gd.stunT > 0 || Gd.hold) continue; const d = Math.hypot(px - Gd.pos.x, pz - Gd.pos.z) - reachR; if (d <= speed * 1.6 * tt && tt < best) { best = tt; chaser = Gd; chaseAt = V(px, py, pz); } }
        if (chaser) break;
      }
    }
    const used = new Set();
    if (chaser) used.add(chaser);
    // rushing the passer: decided once per hold, from how close the holder is to the Archon
    if (holder && get('rush', 1) && !(LAB.calmT > game.time)) {   // (the Spells shelf's Menace calms them)
      if (rush.holder !== holder || o.heldFor < rush.last) {   // a new hold
        const dd = Math.hypot(holder.pos.x - D.pos.x, holder.pos.z - D.pos.z), near = get('rushNear', 10) * s, far = Math.max(near + 1, get('rushFar', 28) * s);
        const p = clamp((far - dd) / (far - near), 0, 1), max = get('rushMax', 2);
        rush.holder = holder; rush.set.clear(); rush.count = Math.min(max, Math.floor(p * max + Math.random() * Math.min(1, p * 2)));
        rush.after = get('rushAfter', 1.2) * (0.7 + Math.random() * 0.6) * (1 - 0.35 * p);
      }
      rush.last = o.heldFor;
      if (o.heldFor >= rush.after && rush.set.size < rush.count) {
        const free = G.filter(Gd => Gd.i < count && Gd.up && Gd.stunT <= 0 && !Gd.hold && !rush.set.has(Gd) && Gd !== chaser)
          .sort((a, b) => Math.hypot(a.pos.x - holder.pos.x, a.pos.z - holder.pos.z) - Math.hypot(b.pos.x - holder.pos.x, b.pos.z - holder.pos.z));
        for (const Gd of free.slice(0, rush.count - rush.set.size)) {
          rush.set.add(Gd); Gd.flash = 0.6;
          try { game.popup('!', new T.Vector3(Gd.pos.x, Gd.y + 1.8, Gd.pos.z), '#ff4050', true); } catch (e) {}
        }
      }
      for (const Gd of rush.set) used.add(Gd);
    } else { rush.holder = null; rush.set.clear(); }
    // a loose Solid (on the ground, or bouncing about with nobody's throw behind it): the nearest free defenders go for it
    const looseBall = (o.state === 'ground' || (o.state === 'air' && !flying)) && get('loose', 1) && !(game.time < (o.labNoGrab || 0));
    if (looseBall) {
      const free = G.filter(Gd => Gd.i < count && Gd.up && Gd.stunT <= 0 && !Gd.hold && !used.has(Gd))
        .sort((a, b) => Math.hypot(a.pos.x - o.p.x, a.pos.z - o.p.z) - Math.hypot(b.pos.x - o.p.x, b.pos.z - o.p.z));
      for (const Gd of free.slice(0, Math.round(get('looseMax', 1)))) { used.add(Gd); Gd.goal = V(o.p.x + o.v.x * 0.3, 0, o.p.z + o.v.z * 0.3); Gd.pursue = true; }
    }
    // a loose Solid nobody's sent after (or not yet): the rest keep their distance from it, so it isn't crowded
    const crowd = o.state === 'ground' || o.state === 'air' && !flying ? 5 : 0;
    for (const L of lanes) {   // each lane gets the nearest free defender
      let b = null, bd = 1e9; for (const Gd of G) { if (Gd.i >= count || !Gd.up || Gd.stunT > 0 || Gd.hold || used.has(Gd)) continue; const d = Math.hypot(L.x - Gd.pos.x, L.z - Gd.pos.z); if (d < bd) { bd = d; b = Gd; } }
      if (b) { used.add(b); b.goal = L; }
    }
    for (const Gd of G) {
      if (Gd.i >= count) { if (Gd.hold) letGo(Gd); if (Gd.up || Gd.g.visible) { Gd.up = false; Gd.g.visible = false; Gd.sh.visible = false; Gd.ringFx.visible = false; } continue; }
      if (!Gd.up) {   // gone: back after a while, out of the floor near its post
        Gd.backT -= dt; Gd.g.visible = false; Gd.sh.visible = false; Gd.ringFx.visible = false;
        if (Gd.backT <= 0 && D.alive && !D.dying && A.grow >= 1) {
          const a = Gd.i / Math.max(1, count) * Math.PI * 2 + t * 0.08; Gd.pos.set(D.pos.x + Math.sin(a) * ring, 0, D.pos.z + Math.cos(a) * ring); Gd.vel.set(0, 0, 0);
          Gd.up = true; Gd.hp = get('guardHp', 3); Gd.y = 0.2; Gd.stunT = 0.6; Gd.flash = 1; Gd.g.visible = true; Gd.sh.visible = true;
          game.fxPillar(Gd.pos.x, Gd.pos.z, 0xffd890, 5, 0.9, 0.5); game.fxRing(Gd.pos.x, Gd.pos.z, 0xffd890, 2.5, 0.5);
        }
        continue;
      }
      Gd.stunT = Math.max(0, Gd.stunT - dt); Gd.swatCD = Math.max(0, Gd.swatCD - dt); Gd.flash = Math.max(0, Gd.flash - dt * 3);
      // where it wants to be
      const home = Gd.i / Math.max(1, count) * Math.PI * 2 + t * 0.08;
      let gx = D.pos.x + Math.sin(home) * ring, gz = D.pos.z + Math.cos(home) * ring, sp = speed;
      const holding = Gd.hold ? holdFrame(Gd, dt) : false;
      Gd.chase = Gd === chaser && !holding;
      if (holding) { const hx = Gd.pos.x - D.pos.x, hz = Gd.pos.z - D.pos.z, hl = Math.hypot(hx, hz) || 1; gx = D.pos.x + hx / hl * 5 * s; gz = D.pos.z + hz / hl * 5 * s; sp = speed * 0.45; }
      Gd.rushing = !holding && holder && rush.set.has(Gd);
      if (Gd.rushing) {
        gx = holder.pos.x; gz = holder.pos.z; sp = speed * get('rushSpeed', 1.4);
        // it gets there before the throw: down you go, and the Solid with you
        const rx = holder.pos.x - Gd.pos.x, rz = holder.pos.z - Gd.pos.z, rd = Math.hypot(rx, rz) || 1;
        if (rd < 1.2 && Gd.stunT <= 0 && holder.downT <= 0 && holder.diveT <= 0 && o.heldFor > 0.3) {
          game.knockDown(holder, rx / rd, rz / rd, 8); stats.sacks++; rush.set.delete(Gd);
          try { game.popup('SACKED', new T.Vector3(holder.pos.x, 2.4, holder.pos.z), '#ff4050', true); } catch (e) {}
          o.p.set(holder.pos.x, 1.2, holder.pos.z);
          if (lifeOn() && !G.some(H => H.hold)) take(Gd, o); else loose(o, rx / rd * 3, 6, rz / rd * 3);
          Gd.swatCD = 1; game.shake(0.25);
        }
      }
      else if (Gd.chase) { gx = chaseAt.x; gz = chaseAt.z; sp = speed * 1.6; }
      else if (Gd.goal && used.has(Gd)) {
        gx = Gd.goal.x; gz = Gd.goal.z;
        if (Gd.pursue) {   // after the loose Solid: faster, and when it gets there it takes it (Solid life) or knocks it back toward the Archon
          sp = speed * get('looseSpeed', 1.3);
          const bx = o.p.x - Gd.pos.x, bz = o.p.z - Gd.pos.z;
          if (Math.hypot(bx, bz) < 1.15 && o.p.y < Gd.y + 1.4 && Gd.swatCD <= 0 && (o.state === 'ground' || o.state === 'air') && !(game.time < (o.labNoGrab || 0))) {
            if (lifeOn() && !G.some(H => H.hold)) take(Gd, o);
            else { const ax = D.pos.x - o.p.x, az = D.pos.z - o.p.z, al = Math.hypot(ax, az) || 1; loose(o, ax / al * 6, 7, az / al * 6); o.touched = false; tv.set(Gd.pos.x, Gd.y, Gd.pos.z); game.sparkBurst(tv, 14, 3, 0.4, 2, 0xff6070); }
            Gd.swatCD = 1; Gd.flash = 1; stats.scoops = (stats.scoops || 0) + 1;
          }
        }
      }
      if (crowd && !Gd.pursue && !Gd.chase && !Gd.hold) { const cx = gx - o.p.x, cz = gz - o.p.z, cd = Math.hypot(cx, cz); if (cd < crowd) { const ux = cd > 0.01 ? cx / cd : Math.sin(Gd.i), uz = cd > 0.01 ? cz / cd : Math.cos(Gd.i); gx = o.p.x + ux * crowd * 1.2; gz = o.p.z + uz * crowd * 1.2; } }
      Gd.goal = null; Gd.pursue = false;
      if (Gd.stunT > 0) sp *= 0.15;
      const dx = gx - Gd.pos.x, dz = gz - Gd.pos.z, dl = Math.hypot(dx, dz);
      const want = dl > 0.3 ? Math.min(sp, dl * 3) : 0, a = 1 - Math.exp(-(Gd.chase ? 9 : 5) * dt);
      Gd.vel.x += ((dl ? dx / dl : 0) * want - Gd.vel.x) * a; Gd.vel.z += ((dl ? dz / dl : 0) * want - Gd.vel.z) * a;
      // keep apart, out of the Archon's column, and off the wizards
      for (const H of G) { if (H === Gd || !H.up || H.i >= count) continue; const hx = Gd.pos.x - H.pos.x, hz = Gd.pos.z - H.pos.z, hd = Math.hypot(hx, hz) || 0.01; if (hd < 2.2) { Gd.vel.x += hx / hd * (2.2 - hd) * 6 * dt; Gd.vel.z += hz / hd * (2.2 - hd) * 6 * dt; } }
      Gd.pos.addScaledVector(Gd.vel, dt);
      { const cx = Gd.pos.x - D.pos.x, cz = Gd.pos.z - D.pos.z, cd = Math.hypot(cx, cz) || 0.01, minR = 4.5 * s; if (cd < minR) { Gd.pos.x = D.pos.x + cx / cd * minR; Gd.pos.z = D.pos.z + cz / cd * minR; } }
      for (const W of game.ALL) { if (W.y > Gd.y + 1) continue; const wx = W.pos.x - Gd.pos.x, wz = W.pos.z - Gd.pos.z, wd = Math.hypot(wx, wz) || 0.01; if (wd < 0.95) { W.pos.x += wx / wd * (0.95 - wd); W.pos.z += wz / wd * (0.95 - wd); } }
      // Tackles: dive or tackle into one without the Solid and it goes down, letting go of anything it holds
      Gd.downT = Math.max(0, (Gd.downT || 0) - dt);
      if (get('tackle', 1) && Gd.downT <= 0) for (const W of game.ALL) {
        if (!(W.diveT > 0 || W.lungeT > 0) || W.downT > 0 || (o.state === 'held' && o.holder === W)) continue;
        const wx = Gd.pos.x - W.pos.x, wz = Gd.pos.z - W.pos.z, wd = Math.hypot(wx, wz);
        if (wd > get('tackleReach', 1.6) * s) continue;
        tackleGuard(Gd, W, wd > 0.01 ? wx / wd : Math.sin(W.yaw), wd > 0.01 ? wz / wd : Math.cos(W.yaw)); break;
      }
      // the Solid: swatted when it comes in reach; a fast throw hurts it
      Gd.hurtCD = Math.max(0, (Gd.hurtCD || 0) - dt);
      if (!Gd.hold && o.state === 'air' && o.last && o.hitCD <= 0 && o.p.y > 0.2 && o.p.y < Gd.y + 1.6) {
        const ox = o.p.x - Gd.pos.x, oz = o.p.z - Gd.pos.z, od = Math.hypot(ox, oz), spd = o.v.length();
        // Shots kill (on): a shot (no pass, hard or a super shot) breaks it at once, a super shot flies on through; a pass never hurts it
        const shotKill = get('shotKill', 1), pass = !!o.labTo, superShot = !pass && !!o.labSuper;
        const hard = (shotKill ? !pass && (spd > 17 || superShot) : spd > 17) && Gd.hurtCD <= 0, ready = Gd.stunT <= 0 && Gd.swatCD <= 0;
        // ready, it swats anything in its reach; hurt or busy, only a fast throw at its body connects
        if (((ready && od < reachR + 0.3) || (hard && od < 1.1 + (superShot ? 0.4 : 0) && Math.abs(o.p.y - Gd.y) < 1.1)) && !catcherNear(o.p.x, o.p.z, o.last)) {
          if (!hard) {
            // a pass: close to the thrower it's usually only knocked away; further out it's usually picked off
            // (Intercepts: taken with Solid life, else caught and thrown back toward the Archon)
            const thrower = o.last, from = throwFrom.W === o.last ? throwFrom : o.last.pos, far = Math.hypot(Gd.pos.x - from.x, Gd.pos.z - from.z);
            const near = get('deflectNear', 7), long = Math.max(near + 1, get('interceptFar', 18));
            const pick = get('intercept', 1) ? clamp((far - near) / (long - near), 0, 1) * get('interceptMax', 0.85) + 0.05 : (lifeOn() ? 1 : 0);
            if (Math.random() < pick) {
              if (lifeOn() && !G.some(H => H.hold)) { take(Gd, o); Gd.swatCD = 0.8; stats.picks = (stats.picks || 0) + 1; pickSwitch(Gd, thrower, far); continue; }
              if (get('intercept', 1)) {
                const ax = D.pos.x - Gd.pos.x, az = D.pos.z - Gd.pos.z, al = Math.hypot(ax, az) || 1;
                o.p.set(Gd.pos.x, Gd.y + 0.6, Gd.pos.z); loose(o, ax / al * 7, 6, az / al * 7); o.touched = false;
                tv.set(Gd.pos.x, Gd.y, Gd.pos.z); game.fxRing(Gd.pos.x, Gd.pos.z, 0xff4050, 2.6, 0.4); game.sparkBurst(tv, 16, 3, 0.4, 2, 0xff6070); game.shake(0.12);
                try { game.popup('PICKED OFF', new T.Vector3(Gd.pos.x, Gd.y + 2, Gd.pos.z), '#ff6a7a', true); } catch (e) {}
                Gd.swatCD = 0.8; Gd.flash = 1; stats.picks = (stats.picks || 0) + 1; pickSwitch(Gd, thrower, far); continue;
              }
            } else if (get('intercept', 1)) { try { game.popup('DEFLECTED', new T.Vector3(Gd.pos.x, Gd.y + 2, Gd.pos.z), '#ffd0a0', true); } catch (e) {} stats.deflects = (stats.deflects || 0) + 1; }
            if (o.state === 'air') passerBack(Gd, thrower, far);   // knocked away right by the passer
          }
          const pierce = hard && shotKill && superShot;
          if (!pierce) { knockOff(Gd, o, hard); stats.swats++; }
          Gd.swatCD = 0.8; if (hard) Gd.hurtCD = 0.3;
          if (hard) {
            Gd.hp = shotKill ? 0 : Gd.hp - 1; Gd.stunT = 1.6; Gd.vel.set(-ox / (od || 1) * 6, 0, -oz / (od || 1) * 6);
            if (Gd.hp <= 0) {
              try { game.popup(pierce ? 'PIERCED' : 'BROKEN', new T.Vector3(Gd.pos.x, Gd.y + 2, Gd.pos.z), '#fff0c0', true); } catch (e) {}
              if (Gd.hold) letGo(Gd); Gd.up = false; Gd.backT = get('guardBack', 12); stats.breaks++; tv.set(Gd.pos.x, Gd.y, Gd.pos.z);
              game.fxSphere(tv, 0xfff0c0, 3, 0.4); game.fxPillar(Gd.pos.x, Gd.pos.z, 0xffe0a0, 8, 1.2, 0.6); game.sparkBurst(tv, 40, 6, 0.8, 3, 0xffe0a0); game.shake(0.3);
              Gd.g.visible = false; Gd.sh.visible = false; Gd.ringFx.visible = false; continue;
            }
          }
        }
      }
      // how it looks: hovering, the ring turning, red and fast when it goes for a pass, wobbling when hurt
      Gd.y += ((Gd.downT > 0 ? 0.35 : Gd.stunT > 0 ? 0.9 : 1.6 + Math.sin(t * 2 + Gd.i) * 0.12) - Gd.y) * (1 - Math.exp(-(Gd.downT > 0 ? 9 : 4) * dt));
      Gd.red += ((Gd.chase || Gd.hold || Gd.rushing ? 1 : lanes.length && used.has(Gd) ? 0.35 : 0) - Gd.red) * (1 - Math.exp(-10 * dt));
      const face = Math.atan2(o.p.x - Gd.pos.x, o.p.z - Gd.pos.z); Gd.yaw = lerpAng(Gd.yaw, face, 1 - Math.exp(-8 * dt));
      Gd.g.position.set(Gd.pos.x, Gd.y * s, Gd.pos.z); Gd.g.scale.setScalar(s); Gd.g.rotation.set(0, Gd.yaw, 0);
      Gd.eye.rotation.x = clamp(-Math.atan2(o.p.y - Gd.y, Math.hypot(o.p.x - Gd.pos.x, o.p.z - Gd.pos.z) || 1), -0.8, 0.8);
      Gd.spin.rotation.z += dt * (1.5 + Gd.red * 9); Gd.inner.rotation.y += dt * (2 + Gd.red * 6);
      if (Gd.downT > 0) Gd.g.rotation.z = (Gd.fallSide || 1) * 1.2 * Math.min(1, (get('tackledFor', 2.2) - Gd.downT) * 6) + Math.sin(t * 30) * 0.05;   // knocked over on its side
      else if (Gd.stunT > 0) Gd.g.rotation.z = Math.sin(t * 30) * 0.25 * Gd.stunT;
      for (const Wg of Gd.wings) Wg.w.rotation.y = Wg.side * (0.3 + Math.sin(t * (8 + Gd.red * 10) + Gd.i) * 0.35);
      const lit = Gd.flash > 0 && Math.floor(t * 24) % 2 === 0;
      for (const m of Gd.mats) { if (lit) m.emissive.setRGB(1, 1, 1); else m.emissive.copy(m.userData.base).lerp(RED, Gd.red * 0.5); }
      Gd.irisM.color.setRGB(0.78 + 0.22 * Gd.red, 0.13 * (1 - Gd.red), 0.23 * (1 - Gd.red));
      Gd.g.visible = true; Gd.sh.visible = true; Gd.sh.position.set(Gd.pos.x, 0.025, Gd.pos.z);
      // its reach, drawn on the ground while it's guarding a lane or going for a pass
      Gd.ringFx.visible = Gd.red > 0.05; Gd.ringFx.position.set(Gd.pos.x, 0.035, Gd.pos.z); Gd.ringFx.scale.setScalar(reachR + 0.3); Gd.ringFx.material.opacity = 0.25 + 0.55 * Gd.red;
    }
  }

  // ---------------------------------------------------------------- every frame (the game calls this in place of the centipede)
  // ---- Super shot finisher: a super shot that hits it is caught and held in front of its eye a moment, gathering light,
  // then blasted out toward the edge of the arena (somewhere new each time)
  const grab = { want: false, on: false, t: 0 };
  function edgeR() {
    const m = LAB.get('map.pick') || 0;
    return m === 1 ? (LAB.get('map.size') ?? 38) : m === 2 ? (LAB.get('astral.size') ?? 42) : 24;
  }
  function grabFrame(dt) {
    const o = game.orb;
    if (grab.want) {
      grab.want = false;
      if (D.alive && !D.dying && (o.state === 'air' || o.state === 'ground')) {
        grab.on = true; grab.t = 0; loose(o, 0, 0, 0); o.state = 'labHeld'; o.touched = false; o.labSuper = false;
        A.core.getWorldPosition(tv); game.sparkBurst(tv, 24, 4, 0.6, 3, 0xff4050); game.shake(0.2);
        try { game.popup('CAUGHT', new T.Vector3(tv.x, tv.y + 2.5, tv.z), '#ff6a7a', true); } catch (e) {}
      }
    }
    if (!grab.on) return;
    if (o.state !== 'labHeld' || !D.alive || D.dying) { grab.on = false; return; }   // the game took it back, or it fell
    const len = get('superHold', 1), s = size(); grab.t += dt; const k = Math.min(1, grab.t / len);
    // held shaking in front of its eye, the light round it gathering
    A.core.getWorldPosition(tv); const j = 0.05 + k * 0.3;
    o.p.set(tv.x + Math.sin(A.yaw) * 2.2 * s + (Math.random() - 0.5) * j, tv.y + (Math.random() - 0.5) * j, tv.z + Math.cos(A.yaw) * 2.2 * s + (Math.random() - 0.5) * j);
    o.v.set(0, 0, 0); o.flash = 1 + k * 3; A.flashT = Math.max(A.flashT, k * 0.3);
    if (Math.random() < dt * 14) { tv3.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(-5); tv2.copy(o.p).addScaledVector(tv3, -0.6); game.spark(tv2, tv3, 0.4, 0.7, game.solid.col, 2); }
    if (k < 1) return;
    // blasted out: toward a point near the edge, landing there
    grab.on = false;
    const R = edgeR() * get('superFar', 0.7), a = Math.random() * Math.PI * 2, tx = Math.sin(a) * R, tz = Math.cos(a) * R;
    const dx = tx - o.p.x, dz = tz - o.p.z, d = Math.hypot(dx, dz) || 1, Tt = Math.max(0.6, d / get('superBlast', 22)), g = game.G * game.solid.grav;
    const vy = (0.4 - o.p.y + 0.5 * g * Tt * Tt) / Tt;
    loose(o, dx / Tt, vy, dz / Tt); o.touched = false; o.labNoGrab = game.time + get('regrab', 2);
    tv.copy(o.p);
    if (LAB.lightBurst) LAB.lightBurst(tv.clone(), 1.2); else game.fxSphere(tv.clone(), 0xffffff, 4, 0.4);
    game.fxSphere(tv.clone(), game.solid.col, 3, 0.35); game.fxRing(D.pos.x, D.pos.z, 0xff4050, 10 * s, 0.6); game.shake(0.5);
    game.sparkBurst(tv, 40, 9, 0.8, 3, game.solid.col);
  }
  // ---- Summon: the game starts with just the wizards; Start (Enter on a keyboard) brings the Archon. Beaten, it waits
  // for Start again. (The Lab's Start button: hold it to open the Lab meanwhile.)
  const summon = { wait: false, el: null };
  LAB.startWants = () => !!(A && game.bossHook === hook && summon.wait && (!D.alive || D.dummy) && !D.dying && get('summon', 1));
  LAB.startPress = () => { if (!LAB.startWants()) return; summon.wait = false; leaveDummy(); D.spawnT = 0; game.shake(0.15); summonFrame(false); };
  function summonFrame(on) {
    if (!summon.el) {
      if (!on) return;
      summon.el = document.createElement('div');
      summon.el.style.cssText = 'position:fixed;left:50%;bottom:22%;transform:translateX(-50%);z-index:6;pointer-events:none;font:calc(12px * var(--hs,1)) var(--font-pixel,monospace);letter-spacing:.3em;color:#ffe2a0;text-shadow:0 0 6px #ff9a40,0 0 2px #000,0 0 2px #000;animation:arLow 1.2s steps(2) infinite';
      document.body.appendChild(summon.el);
    }
    summon.el.style.display = on ? 'block' : 'none';
    if (on) { summon.el.textContent = 'START: ARCHON'; summon.el.style.setProperty('--hs', topEl.style.getPropertyValue('--hs') || 1); }
  }
  // ---- the practice dummy: while it waits for Start, a straw puppet of the Archon on a post in the middle. Throw the
  // Solid at it: it rocks on its post, the Solid bounces off, and how hard you hit it pops up. Start sends it away.
  let dum = null;
  const dv = new T.Vector3();
  function makeDummy() {
    const g = new T.Group(), M = (c, e) => new T.MeshLambertMaterial({ color: c, emissive: e || 0x000000 });
    const wood = M(0x6b4a2c), straw = M(0xc9a35a), cloth = M(0x8a3b2a);
    const post = new T.Mesh(new T.CylinderGeometry(0.12, 0.16, 1.6, 6), wood); post.position.y = 0.8; g.add(post);
    const base = new T.Mesh(new T.CylinderGeometry(0.8, 0.9, 0.18, 8), wood); base.position.y = 0.09; g.add(base);
    const rock = new T.Group(); rock.position.y = 1.5; g.add(rock);   // everything above here rocks on the post
    const body = new T.Mesh(new T.CylinderGeometry(0.5, 0.62, 1.3, 8), straw); body.position.y = 0.7; rock.add(body);
    const sash = new T.Mesh(new T.CylinderGeometry(0.53, 0.6, 0.22, 8), cloth); sash.position.y = 0.45; rock.add(sash);
    const arms = new T.Mesh(new T.CylinderGeometry(0.09, 0.09, 2.1, 6), wood); arms.rotation.z = Math.PI / 2; arms.position.y = 1.05; rock.add(arms);
    const head = new T.Mesh(new T.SphereGeometry(0.55, 10, 8), straw); head.position.y = 1.85; rock.add(head);
    const eyeW = new T.Mesh(new T.CircleGeometry(0.33, 16), M(0xf4efe0)); eyeW.position.set(0, 1.88, 0.575); rock.add(eyeW);
    const eyeR = new T.Mesh(new T.CircleGeometry(0.2, 16), M(0xd8342c, 0x401010)); eyeR.position.set(0, 1.88, 0.585); rock.add(eyeR);
    const eyeP = new T.Mesh(new T.CircleGeometry(0.09, 12), M(0x101010)); eyeP.position.set(0, 1.88, 0.595);   // (in front of the head's flat facets, which poked through when it sat at 0.5)
    // painted layers drawn over each other by depth offset, not by their tiny gaps (at the game's camera distance the
    // depth buffer can't tell 0.01 apart, so they flickered through each other)
    [eyeW, eyeR, eyeP].forEach((m, i) => { m.material.polygonOffset = true; m.material.polygonOffsetFactor = -2 * (i + 1); m.material.polygonOffsetUnits = -8 * (i + 1); }); rock.add(eyeP);
    // the ring on an axle: a rod through the head from side to side, pinned to the ring at both ends, turned by a motor
    // inside, so the ring tips forward and back (see dummyFrame)
    const metal = new T.MeshLambertMaterial({ color: 0x8a8f9a, emissive: 0x15161a }), RR = 0.95;
    const axle = new T.Mesh(new T.CylinderGeometry(0.045, 0.045, RR * 2 + 0.24, 8), metal); axle.rotation.z = Math.PI / 2; axle.position.y = 1.85; rock.add(axle);
    const halo = new T.Group(); halo.position.y = 1.85; rock.add(halo);
    const band = new T.Mesh(new T.TorusGeometry(RR, 0.05, 6, 32), M(0xff6a2a, 0x401808)); band.rotation.x = Math.PI / 2; halo.add(band);   // lying flat, at rest
    for (const sx of [-1, 1]) {   // a hub and a little gear where the axle meets the ring on each side
      const hub = new T.Mesh(new T.CylinderGeometry(0.11, 0.11, 0.12, 10), metal); hub.rotation.z = Math.PI / 2; hub.position.x = sx * RR; halo.add(hub);
      const gear = new T.Mesh(new T.CylinderGeometry(0.17, 0.17, 0.04, 8), metal); gear.rotation.z = Math.PI / 2; gear.position.set(sx * (RR + 0.09), 1.85, 0); rock.add(gear);
      const cap = new T.Mesh(new T.CylinderGeometry(0.1, 0.1, 0.06, 10), M(0x2a2a30)); cap.rotation.z = Math.PI / 2; cap.position.set(sx * 0.56, 1.85, 0); rock.add(cap);   // where the rod comes out of the head
    }
    for (let i = 0; i < 6; i++) { const t = new T.Mesh(new T.ConeGeometry(0.06, 0.4, 4), straw); const a = i / 6 * Math.PI * 2; t.position.set(Math.cos(a) * 0.5, 0.02, Math.sin(a) * 0.5); t.rotation.z = Math.PI; rock.add(t); }   // straw poking out
    g.visible = false; game.scene.add(g);
    dum = { g, rock, head, halo, gears: rock.children.filter(c => c.geometry && c.geometry.parameters && c.geometry.parameters.radiusTop === 0.17), ax: 0, az: 0, vx: 0, vz: 0, sq: 0, sv: 0, show: 0, hits: 0, tilt: 0, tv: 0, dir: 1, wait: 0 };
  }
  function dummyFrame(dt, on) {
    if (!on || !get('dummy', 1)) { if (dum && dum.g.visible) { tv.set(0, 1, 0); game.spawnPuffs(14, 2.2, tv.set(0, 0, 0), 1.2); dum.g.visible = false; } return; }
    if (!dum) makeDummy();
    if (!dum.g.visible) { dum.g.visible = true; dum.show = 0; game.spawnPuffs(10, 1.6, tv.set(0, 0, 0), 1); }
    const s = size(); dum.show = Math.min(1, dum.show + dt * 3); dum.g.scale.setScalar(s * (0.2 + 0.8 * dum.show)); dum.g.position.set(0, 0, 0);
    // turn to face you (the wizard you control), keeping up as you move
    const W = game.you && game.ALL.includes(game.you) ? game.you : target(); let dy = Math.atan2(W.pos.x, W.pos.z) - dum.g.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); dum.g.rotation.y += dy * (1 - Math.exp(-get('dummyTurn', 6) * dt));
    // rocking: a spring back to upright
    for (const k of ['x', 'z']) { const a = 'a' + k, v = 'v' + k; dum[v] += (-dum[a] * 60 - dum[v] * 4) * dt; dum[a] += dum[v] * dt; }
    dum.rock.rotation.set(dum.ax, 0, dum.az); // the motor: it drives the ring round its axle toward one stop, slows as it nears it, waits, then twists back the
    // other way. The stops are just short of where the ring's edge would meet the shoulders (about 50°, worked out
    // from the ring's size and the top of the body).
    {
      const RR = 0.95, lim = Math.acos(0.68 / RR) - 0.04, goal = dum.dir * lim, spd = 2.2;
      if (dum.wait > 0) { dum.wait -= dt; if (dum.wait <= 0) dum.dir = -dum.dir; }
      else {
        const left = goal - dum.tilt, want = Math.sign(left) * Math.min(spd, Math.abs(left) * 4 + 0.15);   // easing in at the end
        dum.tv += (want - dum.tv) * (1 - Math.exp(-10 * dt));
        dum.tilt += dum.tv * dt;
        if (Math.abs(goal - dum.tilt) < 0.01 || Math.sign(goal - dum.tilt) !== Math.sign(left)) { dum.tilt = goal; dum.tv = 0; dum.wait = 0.25 + Math.random() * 0.35; }
      }
      dum.tilt = Math.max(-lim, Math.min(lim, dum.tilt));
      dum.halo.rotation.set(dum.tilt, 0, 0);
      for (const g of dum.gears) g.rotation.x = dum.tilt * 3;   // the little gears turn with it, faster
    }
    // what the game aims at and hits: its head (the weak spot) and its body, like any enemy
    dum.head.getWorldPosition(dv); dumParts[0] = { x: dv.x, y: dv.y, z: dv.z, r: 0.62 * s, weak: true };
    dum.rock.localToWorld(dv.set(0, 0.7, 0)); dumParts[1] = { x: dv.x, y: dv.y, z: dv.z, r: 0.7 * s };
    // squash and stretch when hit, settling
    dum.sv += (-dum.sq * 90 - dum.sv * 7) * dt; dum.sq += dum.sv * dt;
    dum.rock.scale.set(1 + dum.sq * 0.6, 1 - dum.sq, 1 + dum.sq * 0.6);
  }
  const dumParts = [];
  // hit by anything (the Solid, spells, blasts): it takes no damage, wobbles hard the way the hit came, and shows the number
  function dummyHit(dmg) {
    if (!dum) return;
    const o = game.orb, s = size(); let hx = o.v.x, hz = o.v.z;
    const near = o.state === 'air' && Math.hypot(o.p.x, o.p.z) < 4 * s; if (!near || Math.hypot(hx, hz) < 0.5) { const a = Math.random() * Math.PI * 2; hx = Math.sin(a); hz = Math.cos(a); }
    const l = Math.hypot(hx, hz) || 1, yaw = dum.g.rotation.y, c = Math.cos(yaw), sn = Math.sin(yaw), ux = hx / l, uz = hz / l;
    const lx = ux * c - uz * sn, lz = ux * sn + uz * c, f = 0.6 + Math.min(1.2, (dmg || 1) * 0.08);   // the push in its own space
    dum.vz -= lx * f * 5; dum.vx += lz * f * 5; dum.sv += 6 * f; dum.hits++;
    dum.head.getWorldPosition(dv);
    try { game.popup(String(Math.max(1, Math.round(dmg || 1))), new T.Vector3(dv.x, dv.y + 1.2 * s, dv.z), '#ffe2a0', true); } catch (e) {}
  }
  function enterDummy() { D.dummy = true; D.alive = true; D.dying = false; D.hp = game.demonMax; D.state = 'walk'; D.stunT = 0; D.pos.set(0, 0, 0); clearAttack(); clearOrbs(); hideGuards(); }
  function leaveDummy() { if (!D.dummy) return; D.dummy = false; D.alive = false; D.dying = false; dummyFrame(0, false); }
  function update(dt) {
    if (!A) return;
    grabFrame(dt);
    if (D.g.visible || (game.legGroup && game.legGroup.visible)) hideCentipede();
    if (D.dummy) {   // the practice dummy stands in for it: an enemy everything aims at, that never attacks or dies
      if (!summon.wait || !get('summon', 1) || !get('dummy', 1)) { leaveDummy(); return; }
      A.root.visible = false; A.floor.visible = false; D.scale = 1; D.hp = game.demonMax; drawLife(); hudFrame(dt); igFrame(); summonFrame(true); dummyFrame(dt, true); return;   // (full size, so the game lets the Solid hit it)
    }
    const s = size(), t = game.time;
    orbsFrame(dt); hops(dt); guardsFrame(dt); drawLife(); hudFrame(dt); igFrame();
    if (D.dying) { die(dt, s); return; }
    if (!D.alive) {
      A.root.visible = false; A.floor.visible = false;
      if (summon.wait && get('summon', 1)) { if (get('dummy', 1)) { enterDummy(); return; } summonFrame(true); return; }   // Summon: only the wizards (and the practice dummy), until Start
      D.spawnT -= dt; if (D.spawnT <= 0) spawn(); return;
    }
    summonFrame(false); dummyFrame(dt, false);
    A.grow = Math.min(1, A.grow + dt / 1.4); D.scale = A.grow;
    D.stunT = Math.max(0, (D.stunT || 0) - dt); D.slowT = Math.max(0, (D.slowT || 0) - dt); D.cd = Math.max(0, (D.cd || 0) - dt);
    const slow = D.slowT > 0 ? 0.55 : 1, sdt = dt * slow, stunned = D.stunT > 0;
    D.pos.lerp(tv.set(0, 0, 0), 1 - Math.exp(-2 * dt)); D.vel.set(0, 0, 0);   // pushed (Gust), it drifts back to the middle
    const Tg = target();
    // what it's doing
    let yGoal = 3.8, alignGoal = 0, spreadGoal = 1, redGoal = 0, dimGoal = 0, turn = 1.3;
    if (D.state === 'walk') {
      if (!stunned && D.cd <= 0 && A.grow >= 1 && Tg) startAttack(Tg);
    } else if (D.state === 'windup') {
      if (stunned) { D.state = 'recover'; D.atkT = 1.1; clearAttack(); }
      else {
        D.atkT -= sdt; const k = clamp(1 - D.atkT / D.atkLen, 0, 1);
        redGoal = k; alignGoal = 1; turn = D.kind === 'beam' ? 0 : 0.8;
        if (D.kind === 'beam') {
          A.fanMat.opacity = (0.22 + 0.33 * k) * (0.75 + 0.25 * Math.sin(t * (8 + 18 * k)));
          layStrip(A.edge, A.sweep.a0, 1.6 * s, get('reach', 24), 0.35, 0.05, false); A.edgeMat.opacity = 0.6 + 0.4 * k;
          A.yaw = lerpAng(A.yaw, A.sweep.a0, 1 - Math.exp(-4 * dt)); A.pitch += (0.55 - A.pitch) * (1 - Math.exp(-4 * dt));
        } else if (D.kind === 'floor') { LAB.archonFloor.windup(sdt); spreadGoal = 1.4; yGoal = 4.6;   // it rises, rings wide, while the floor charges
        } else {   // light gathers into the eye from the rings
          spreadGoal = 1.25; yGoal = 3.2;
          if (Math.random() < 0.4 + k) { A.core.getWorldPosition(tv); const a = Math.random() * Math.PI * 2, r = 3.5 * s; tv2.set(tv.x + Math.sin(a) * r, tv.y + (Math.random() - 0.5) * 2, tv.z + Math.cos(a) * r); tv3.subVectors(tv, tv2).multiplyScalar(2.2); game.spark(tv2, tv3, 0.45, 0.5, Math.random() < 0.5 ? 0xffd0a0 : 0xff6a30, 0); }
        }
        A.light.intensity = 0.3 + 1.2 * k;
        if (D.atkT <= 0) {
          D.state = 'strike';
          if (D.kind === 'beam') { D.atkT = get('sweepTime', 1.6); D.atkLen = D.atkT; A.fanMesh.visible = false; A.edge.visible = false; game.labBreathing = true; game.shake(0.2); }
          else { D.atkT = 9; D.atkLen = 9; if (D.kind === 'floor') game.shake(0.15); }
        }
      }
    } else if (D.state === 'strike') {
      D.atkT -= sdt; const k = clamp(1 - D.atkT / D.atkLen, 0, 1); redGoal = 1; alignGoal = 1; turn = 0;
      if (D.kind === 'beam') {
        beamFrame(dt, k); A.yaw = A.sweep.a0 + (A.sweep.a1 - A.sweep.a0) * k; A.pitch = 0.55; A.light.intensity = 1.5;
        if (D.atkT <= 0) { clearAttack(); D.state = 'recover'; D.atkT = get('opening', 1.8); }
      } else if (D.kind === 'floor') {
        spreadGoal = 1.4; yGoal = 4.6; turn = 0.4;
        if (LAB.archonFloor.strike(sdt)) { clearAttack(); D.state = 'recover'; D.atkT = get('opening', 1.8); }
      } else {
        spreadGoal = 1.25; yGoal = 3.2; turn = 0.8;
        if (!A.volley || volleyFrame(sdt)) { clearAttack(); D.state = 'recover'; D.atkT = get('opening', 1.8); }
      }
    } else if (D.state === 'recover') {   // the opening: it sinks and dims, the core at throwing height
      clearAttack(); D.atkT -= sdt; yGoal = 1.7; dimGoal = 1; alignGoal = 1; turn = 0.3;
      if (D.atkT <= 0) { D.state = 'walk'; D.cd = get('rest', 2.2); }
    }
    if (stunned) { turn = 0; dimGoal = 0.5; }
    // pose
    const kk = (r) => 1 - Math.exp(-r * dt);
    A.y += (yGoal - A.y) * kk(D.state === 'recover' ? 5 : 2.5);
    A.align += (alignGoal - A.align) * kk(alignGoal ? 5 : 2);
    A.spread += (spreadGoal - A.spread) * kk(4);
    A.red += (redGoal - A.red) * kk(8); A.dim += (dimGoal - A.dim) * kk(4);
    A.open = (A.open || 0) + (((D.state === 'recover' || stunned) ? 1 : 0) - (A.open || 0)) * kk(4);
    if (get('hover', 1)) A.y = Math.max(A.y, 3.66 * A.spread * (1 - A.dim * 0.12) + 0.35);   // Hover: high enough that its rings never touch the ground
    if (Tg && turn > 0) { const want = Math.atan2(Tg.pos.x - D.pos.x, Tg.pos.z - D.pos.z), dd = Math.atan2(Math.sin(want - A.yaw), Math.cos(want - A.yaw)); A.yaw += clamp(dd * 3, -turn, turn) * sdt; }
    if (D.state !== 'strike' && !(D.state === 'windup' && D.kind === 'beam')) A.pitch += (0.12 - A.pitch) * kk(3);
    D.yaw = A.yaw;
    const g = ease(A.grow), bob = Math.sin(t * 1.3) * 0.15 * (1 - A.dim), shiver = stunned ? Math.sin(t * 40) * 0.06 : 0;
    A.root.position.set(D.pos.x, 0, D.pos.z); A.root.scale.setScalar(s * Math.max(0.05, g));
    A.body.position.set(shiver, A.y + bob, 0); A.body.rotation.set(0, A.yaw, 0);
    A.look.rotation.set(A.pitch, 0, 0);
    // rings: turning like a gyroscope; on a warning they fall into line, flat, and spread
    for (const R of A.rings) {
      R.ang += R.sp * sdt * (1 + A.red * 2) * (1 - A.dim * 0.7) * (stunned ? 0.2 : 1);
      const mode = get('rings', 1), cp = game.camera.position, face = Math.atan2(cp.x - D.pos.x, cp.z - D.pos.z) - A.yaw;   // face: toward the camera
      const ri = A.rings.indexOf(R), lean = (ri - 1) * 0.3 + Math.sin(game.time * 0.4 + ri * 2) * 0.1;
      if (mode === 0) {   // GYRO: turning on every axis; on a warning and in the opening they fall into line, flat
        tq.setFromAxisAngle(R.axis, R.ang); tq2.setFromAxisAngle(ZAX, R.ang * 0.7).premultiply(FLAT);
        R.g.quaternion.slerpQuaternions(tq, tq2, ease(A.align));
      } else if (mode === 1) {   // OPENS: spinning round it on every axis while it's closed; open, they line up round the eye, facing you
        tq.setFromAxisAngle(R.axis, R.ang);
        tq2.setFromAxisAngle(ZAX, R.ang); tq3.setFromAxisAngle(UP, face + lean * 0.4); tq2.premultiply(tq3);
        R.g.quaternion.slerpQuaternions(tq, tq2, ease(clamp(A.open, 0, 1)));
      } else {   // UPRIGHT: always standing round the eye, facing you, each turning in its own plane, leaning a little
        tq.setFromAxisAngle(ZAX, R.ang); tq3.setFromAxisAngle(UP, face + lean); tq.premultiply(tq3);
        tq2.setFromAxisAngle(ZAX, R.ang * 0.7); tq3.setFromAxisAngle(UP, face); tq2.premultiply(tq3);
        R.g.quaternion.slerpQuaternions(tq, tq2, ease(A.align));
      }
      R.g.scale.setScalar(A.spread * (1 - A.dim * 0.12));
    }
    // wings: slow beats, spread while it fires, drooping in the opening
    const beat = Math.sin(t * 2.2) * 0.18 * (1 - A.dim) + (D.kind === 'orbs' && D.state !== 'walk' && D.state !== 'recover' ? -0.25 : 0) + A.dim * 0.45;
    for (const Wg of A.wings) { Wg.w.rotation.set(-0.25, 0, -Wg.side * (Wg.tilt + beat * (Wg.tilt < 1 ? 1 : 0.6))); Wg.fan.rotation.y = Wg.side * (0.35 + beat * 0.5); }
    // colours: red as it warns, dim in the opening, white while hit
    A.flashT = Math.max(0, A.flashT - dt);
    const lit = A.flashT > 0 && Math.floor(performance.now() / 1000 * (LAB.get('demon.flashRate') ?? 12) * 2) % 2 === 0;
    for (const m of A.mats) { if (lit) m.emissive.setRGB(1, 1, 1); else m.emissive.copy(m.userData.base).lerp(RED, A.red * 0.4).multiplyScalar(1 - A.dim * 0.6); }
    A.irisMat.color.setRGB(0.78 + 0.22 * A.red, 0.13 * (1 - A.red), 0.23 * (1 - A.red));
    A.look.scale.setScalar(1 + A.red * 0.12 - A.dim * 0.1);
    A.halo.material.opacity = 0.18 * A.red;
    if (D.state === 'walk' || D.state === 'recover') A.light.intensity = 0.3 * (1 - A.dim * 0.7);
    A.light.color.copy(GOLD).lerp(RED, A.red);
    A.floor.visible = true; A.floor.position.set(D.pos.x, 0, D.pos.z); A.floor.scale.setScalar(3.4 * s * g);
    A.disc.material.opacity = 0.3; A.circle.material.color.copy(GOLD).lerp(RED, A.red);
    // every eye follows the Solid, and blinks shut when it's hit
    A.root.updateMatrixWorld(true);
    const o = game.orb.p;
    for (const R of A.rings) {
      tm.copy(R.g.matrixWorld).invert();
      for (const E of R.eyes) {
        if (E.part.flash > 0) { E.blink = 1; E.part.flash = 0; }
        E.blink = Math.max(0, E.blink - dt * 2.5);
        tv.copy(o).applyMatrix4(tm).sub(E.e.position).normalize();
        E.p.position.copy(tv).multiplyScalar(0.17); E.p.scale.setScalar(1 + A.red * 0.5);
        E.ball.scale.set(1, Math.max(0.12, 1 - E.blink * 0.9), 1); E.p.visible = E.blink < 0.6;
        E.e.getWorldPosition(tv); E.part.x = tv.x; E.part.y = tv.y; E.part.z = tv.z; E.part.r = 0.5 * s * g;
      }
    }
    const C = parts[0]; A.core.getWorldPosition(tv); C.x = tv.x; C.y = tv.y; C.z = tv.z; C.r = 1.15 * s * g;
    // nobody walks through its column
    for (const W of game.ALL) {
      if (W.y > C.y + C.r) continue;
      const dx = W.pos.x - D.pos.x, dz = W.pos.z - D.pos.z, d = Math.hypot(dx, dz) || 0.001, r = 1.5 * s * g;
      if (d < r) { W.pos.x += dx / d * (r - d); W.pos.z += dz / d * (r - d); }
    }
    // the health bar, above it
    const hb = game.hpBar, max = game.demonMax;
    hb.visible = D.hp < max && !get('bossBar', 1); hb.position.set(D.pos.x, (A.y + 4.2) * s, D.pos.z); hb.quaternion.copy(game.camera.quaternion); hb.scale.setScalar(2.2 * s);
    if (hb.children[1]) hb.children[1].scale.x = Math.max(0.001, Math.min(1, D.hp / max));
  }
  function lerpAng(a, b, k) { return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k; }

  // ---------------------------------------------------------------- beaten: the rings fly apart, the eyes close, a burst of light
  function die(dt, s) {
    clearAttack(); game.hpBar.visible = false;
    if (A.dieT === 0) { game.shake(0.3); for (const Gd of G) if (Gd.up) { if (Gd.hold) letGo(Gd); Gd.up = false; Gd.backT = 99; tv.set(Gd.pos.x, Gd.y, Gd.pos.z); game.fxSphere(tv, 0xfff0c0, 2.5, 0.4); Gd.g.visible = false; Gd.sh.visible = false; Gd.ringFx.visible = false; } }
    A.dieT += dt; const k = A.dieT;
    for (const R of A.rings) { R.ang += dt * 6; tq.setFromAxisAngle(R.axis, R.ang); R.g.quaternion.copy(tq); R.g.scale.setScalar(1 + k * 1.6); for (const E of R.eyes) E.ball.scale.set(1, Math.max(0.1, 1 - k * 1.2), 1); }
    A.body.position.y += dt * 0.8; A.body.rotation.y += dt * (2 + k * 6);
    const lit = Math.floor(k * 18) % 2 === 0; for (const m of A.mats) m.emissive.setRGB(lit ? 1 : 0.4, lit ? 1 : 0.35, lit ? 1 : 0.25);
    if (Math.random() < 0.7) { A.core.getWorldPosition(tv); tv2.set((Math.random() - 0.5) * 6, Math.random() * 5, (Math.random() - 0.5) * 6); game.spark(tv, tv2, 0.6, 0.6, Math.random() < 0.5 ? 0xffe0a0 : 0xffffff, 2); }
    if (k > 1.2 && A.root.visible) {
      A.core.getWorldPosition(tv); game.fxSphere(tv, 0xfff0c0, 7 * s, 0.6); game.fxPillar(D.pos.x, D.pos.z, 0xffe0a0, 18, 3 * s, 0.9);
      game.fxRing(D.pos.x, D.pos.z, 0xffd890, 10 * s, 0.7); game.sparkBurst(tv, 60, 8, 0.9, 3, 0xffe0a0); game.shake(0.4);
      A.root.visible = false; A.floor.visible = false; clearOrbs();
    }
    if (k > 1.7) { D.alive = false; D.dying = false; D.spawnT = 3; summon.wait = true; }   // beaten: with Summon, Start brings it back
  }

  const ATT = ['ORBS', 'BEAM', 'BOTH'], PAT = ['MIX', 'RING', 'FAN', 'SPIRAL'];
  return [
    { id: 'on', label: 'Archon', help: 'A boss in place of the centipede: an angel of rings and eyes in the middle of the arena, with defenders. It warns, attacks, then sinks low: hit its core then', kind: 'onoff', value: 0, dice: false,
      apply: (v) => enable(v), frame: () => { if (game.bossHook !== hook) enable(1); } },
    { id: 'size', label: 'Archon size', help: 'How big it is (and its defenders)', min: 0.6, max: 1.8, step: 0.1, value: 1, fmt: (x) => x.toFixed(1) + '×' },
    { id: 'attacks', label: 'Attacks', help: 'ORBS: waves of light orbs across the floor, walk through the gaps or dive. BEAM: a sweeping wall of light over a red fan. BOTH: it picks', min: 0, max: 2, step: 1, value: 0, fmt: (x) => ATT[x] },
    { id: 'pattern', label: 'Orb pattern', help: 'RING: full circles with gaps. FAN: aimed sprays at whoever has the Solid. SPIRAL: two turning streams. MIX: it picks', min: 0, max: 3, step: 1, value: 0, fmt: (x) => PAT[x] },
    { id: 'orbs', label: 'Orbs a wave', help: 'How many orbs in a ring (a fan has half as many; a spiral fires them faster)', min: 6, max: 32, step: 1, value: 14 },
    { id: 'orbSpeed', label: 'Orb speed', help: 'How fast the orbs fly', min: 3, max: 18, step: 0.5, value: 8 },
    { id: 'windup', label: 'Warning time', help: 'How long it warns before it attacks (the rings lining up, light gathering, the red fan)', min: 0.5, max: 2.5, step: 0.1, value: 1.3, fmt: (x) => x.toFixed(1) + ' S' },
    { id: 'sweep', label: 'Beam sweep', help: 'How wide the beam sweeps', min: 40, max: 220, step: 10, value: 110, fmt: (x) => x + '°' },
    { id: 'sweepTime', label: 'Sweep time', help: 'How long the sweep takes (shorter is faster)', min: 0.5, max: 3, step: 0.1, value: 1.6, fmt: (x) => x.toFixed(1) + ' S' },
    { id: 'reach', label: 'Reach', help: 'How far the beam and the orbs go', min: 10, max: 44, step: 2, value: 24, fmt: (x) => x + ' M' },
    { id: 'opening', label: 'Opening', help: 'How long it sinks low after an attack, its core in reach', min: 0.4, max: 4, step: 0.1, value: 1.8, fmt: (x) => x.toFixed(1) + ' S' },
    { id: 'dodge', label: 'Teammates dodge', help: 'How often the teammate brains jump the beam and the orbs', min: 0, max: 1, step: 0.05, value: 0.75, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'rest', label: 'Rest', help: 'How long it waits after the opening before the next warning (Aggression shortens it)', min: 0.3, max: 6, step: 0.1, value: 2.2, fmt: (x) => x.toFixed(1) + ' S' },
    { id: 'guards', label: 'Defenders', help: 'Smaller wheels with one eye that cover the passing lanes and swat passes away', min: 0, max: 5, step: 1, value: 4, fmt: (x) => (x ? '' + x : 'NONE') },
    { id: 'guardSpeed', label: 'Defender speed', help: 'How fast they move (half as fast again going for a pass)', min: 1, max: 14, step: 0.5, value: 5.5 },
    { id: 'guardReach', label: 'Swat reach', help: 'How close a pass has to come for them to swat it (lobs over their heads get past)', min: 0.5, max: 3, step: 0.1, value: 1.4, fmt: (x) => x.toFixed(1) + ' M' },
    { id: 'guardRing', label: 'Guard distance', help: 'How far from the Archon they circle when there are no lanes to cover', min: 6, max: 26, step: 1, value: 13, fmt: (x) => x + ' M' },
    { id: 'guardHp', label: 'Defender toughness', help: 'Fast throws it takes to break one', min: 1, max: 8, step: 1, value: 3 },
    { id: 'guardBack', label: 'Defender return', help: 'How long a broken one stays gone', min: 2, max: 40, step: 1, value: 12, fmt: (x) => x + ' S' },
    { id: 'intercept', label: 'Intercepts', help: 'A pass a defender reaches close to the thrower is usually only deflected; further out it\'s usually picked off (taken with Solid life, else caught and thrown back toward the Archon). OFF: always swatted (taken with Solid life)', kind: 'onoff', value: 1 },
    { id: 'deflectNear', label: 'Deflects within', help: 'Closer than this to the thrower, passes are deflected', min: 2, max: 20, step: 1, value: 7, fmt: (x) => x + ' M' },
    { id: 'interceptFar', label: 'Picked off past', help: 'Further than this from the thrower, passes are picked off as often as they can be', min: 6, max: 40, step: 1, value: 18, fmt: (x) => x + ' M' },
    { id: 'interceptMax', label: 'Pick-off chance', help: 'How often a long pass a defender reaches is picked off', min: 0, max: 1, step: 0.05, value: 0.85, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'tackle', label: 'Tackle defenders', help: 'Without the Solid, dive or tackle into a defender and it falls over and lets go of anything it holds (the Solid pops up toward you)', kind: 'onoff', value: 1 },
    { id: 'tackleReach', label: 'Tackle reach', help: 'How close a dive or tackle has to come to knock one over', min: 0.8, max: 3, step: 0.1, value: 1.6, fmt: (x) => x.toFixed(1) + ' M' },
    { id: 'tackledFor', label: 'Down for', help: 'How long a tackled defender stays down', min: 0.5, max: 6, step: 0.1, value: 2.2, fmt: (x) => x.toFixed(1) + ' S' },
    { id: 'tackleHurt', label: 'Tackles hurt', help: 'A tackle also takes one hit off it (Defender toughness)', kind: 'onoff', value: 0 },
    { id: 'pulseFling', label: 'Pulse fling', help: 'How hard a defender\'s pulse throws the Solid (somewhere new each time, mostly away from the Archon)', min: 4, max: 24, step: 1, value: 13 },
    { id: 'regrab', label: 'Hands off', help: 'After a pulse or a tackle, how long before any defender may grab the loose Solid again', min: 0, max: 5, step: 0.25, value: 2, fmt: (x) => x.toFixed(2) + ' S' },
    { id: 'passerBack', label: 'Stay with passer', help: 'When a defender stops a pass right by the wizard who threw it, you go back to (or stay as) the thrower instead of the receiver', kind: 'onoff', value: 1 },
    { id: 'passerNear', label: 'Stay with passer within', help: 'How close to where the pass left the defender has to be', min: 2, max: 20, step: 1, value: 8, fmt: (x) => x + ' M' },
    { id: 'pickSwitch', label: 'Switch on a pick-off', help: 'When a defender picks off a pass, you take over the wizard nearest it', kind: 'onoff', value: 1 },
    { id: 'superCatch', label: 'Catches super shots', help: 'A super shot that hits it is caught and held in front of its eye, gathering light, then blasted out toward the edge of the arena', kind: 'onoff', value: 1 },
    { id: 'superHold', label: 'Holds it for', help: 'How long it holds a caught super shot before blasting it out', min: 0.3, max: 3, step: 0.1, value: 1, fmt: (x) => x.toFixed(1) + ' S' },
    { id: 'superFar', label: 'Blasts it to', help: 'How far out it sends it, as a share of the arena\'s radius', min: 0.3, max: 1, step: 0.05, value: 0.7, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'superBlast', label: 'Blast speed', help: 'How fast it flies out', min: 8, max: 40, step: 1, value: 22 },
    { id: 'loose', label: 'Go for loose balls', help: 'A loose Solid (on the ground, or bouncing with nobody\'s throw behind it): the nearest defender goes for it, then takes it (with Solid life) or knocks it back toward the Archon', kind: 'onoff', value: 1 },
    { id: 'looseMax', label: 'Loose ball chasers', help: 'How many defenders go for a loose Solid', min: 1, max: 5, step: 1, value: 1 },
    { id: 'looseSpeed', label: 'Loose ball speed', help: 'How fast they go for it, times Defender speed', min: 0.8, max: 2.5, step: 0.05, value: 1.3, fmt: (x) => x.toFixed(2) + '×' },
    { id: 'rush', label: 'Rush the passer', help: 'Hold the Solid too long and defenders rush you: more of them the closer you are to the Archon', kind: 'onoff', value: 1 },
    { id: 'rushAfter', label: 'Rush after', help: 'About how long you can hold the Solid before they come (sooner close to the Archon)', min: 0.3, max: 5, step: 0.1, value: 1.2, fmt: (x) => x.toFixed(1) + ' S' },
    { id: 'rushMax', label: 'Most rushers', help: 'How many can rush at once, close to the Archon', min: 1, max: 5, step: 1, value: 2 },
    { id: 'rushNear', label: 'All-out within', help: 'Closer than this to the Archon, the most rushers come', min: 4, max: 30, step: 1, value: 10, fmt: (x) => x + ' M' },
    { id: 'rushFar', label: 'Nobody past', help: 'Further than this from the Archon, they all stay back and cover', min: 8, max: 50, step: 1, value: 28, fmt: (x) => x + ' M' },
    { id: 'rushSpeed', label: 'Rush speed', help: 'How fast a rusher runs, times Defender speed', min: 1, max: 2.5, step: 0.05, value: 1.4, fmt: (x) => x.toFixed(2) + '×' },
    { id: 'shotKill', label: 'Shots break them', help: 'ON: a shot breaks a defender in one hit and a super shot flies on through it; a pass never hurts one. OFF: any fast throw hurts one (Defender toughness)', kind: 'onoff', value: 1 },
    { id: 'rings', label: 'Rings', help: 'OPENS: the rings of eyes spin all round it while it\'s closed, and line up round the core eye, facing you, when it opens. UPRIGHT: always standing round the eye. GYRO: always spinning, lying flat on a warning', min: 0, max: 2, step: 1, value: 1, fmt: (x) => ['GYRO', 'OPENS', 'UPRIGHT'][x] },
    { id: 'flyTravel', label: 'Fly the way you run', help: 'Hit by one of its attacks (orbs, beam, floor), you fly on the way you were running, and drop the Solid that way; standing still, away from the hit', kind: 'onoff', value: 1 },
    { id: 'alwaysKnock', label: 'Its hits knock down', help: 'Its attacks (orbs, beam, floor) knock you down and make you drop the Solid even with No knockdowns on (Wizards shelf)', kind: 'onoff', value: 1 },
    { id: 'summon', label: 'Summon', help: 'The game starts with just the wizards; press Start (Enter on a keyboard) to bring the Archon, and again after you beat it. Hold Start to open the Lab meanwhile. OFF: it comes by itself', kind: 'onoff', value: 1, apply: (v) => { if (!v) summonFrame(false); } },
    { id: 'dummy', label: 'Practice dummy', help: 'While it waits for Start, a straw puppet of it stands in the middle: an enemy to everyone (your team goes for it when you direct them) that never attacks and can\'t be hurt. It wobbles when hit', kind: 'onoff', value: 1 },
    { id: 'dummyTurn', label: 'Dummy turn speed', help: 'How quickly the practice dummy turns to face you', min: 0.5, max: 20, step: 0.5, value: 6, dice: false },
    { id: 'hover', label: 'Hover', help: 'It floats high enough that its rings never touch the ground (its core is higher in the opening too)', kind: 'onoff', value: 1 },
    { id: 'hudStyle', label: 'Bars drawn', help: 'IN GAME: the boss bar and the Solid ring are painted into the game\'s own picture, so every screen effect (pixels, colours, the curved screen, PS1, PS2, film) works on them too. OVERLAY: drawn sharp over the screen', min: 0, max: 1, step: 1, value: 1, dice: false, fmt: (x) => ['OVERLAY', 'IN GAME'][x] },
    { id: 'hudBright', label: 'Bars brightness', help: 'How bright the bars are painted in (IN GAME): lower keeps the screen\'s bloom from turning them white', min: 0.3, max: 1.5, step: 0.05, value: 0.9, dice: false, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'hudScale', label: 'Bars size', help: 'How big the boss bar and the Solid ring are (they already grow on bigger screens, like a laptop)', min: 0.6, max: 2.5, step: 0.05, value: 1, dice: false, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'bossBar', label: 'Boss bar', help: 'TOP: a thin bar at the top of the screen with its name, warnings, a dot for each stage and the damage draining away. OVER IT: the small bar above it', min: 0, max: 1, step: 1, value: 1, dice: false, fmt: (x) => ['OVER IT', 'TOP'][x] },
    { id: 'stages', label: 'Stages', help: 'Its health in parts, a dot each by the boss bar. Each opening, hurt it enough to break one stage (it can\'t lose more than one an opening). 1: no stages', min: 1, max: 8, step: 1, value: 4 },
    { id: 'outside', label: 'Outside the opening', help: 'How much a hit does while it isn\'t open (with Stages): a stage only breaks in the opening', min: 0, max: 1, step: 0.05, value: 0.3, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'solidLife', label: 'Solid life', help: 'The Solid has health, the team\'s life. A defender that reaches a pass takes it, then pulses and hurts it unless you run into it in time', kind: 'onoff', value: 0,
      apply: (v) => { if (v) resetLife(); else { for (const Gd of G) if (Gd.hold) letGo(Gd); drawLife(); } } },
    { id: 'solidHp', label: 'Solid health', help: 'How much the Solid can take before it shatters', min: 3, max: 20, step: 1, value: 10, apply: () => resetLife() },
    { id: 'lifeStyle', label: 'Solid bar', help: 'RING: a ring of health in the bottom left corner round a copy of the Solid, turning slowly, with the same aura as the real one. BAR: a bar under the boss bar. PIPS: a row of diamonds', min: 0, max: 2, step: 1, value: 2, dice: false, fmt: (x) => ['PIPS', 'BAR', 'RING'][x], apply: () => { life.shown = ''; drawLife(); } },
    { id: 'stealDmg', label: 'Pulse damage', help: 'What a defender\'s pulse takes from the Solid', min: 1, max: 10, step: 1, value: 3 },
    { id: 'stealTime', label: 'Time to free it', help: 'How long a defender holds the Solid before it pulses: run into it before then', min: 0.4, max: 4, step: 0.1, value: 1.4, fmt: (x) => x.toFixed(1) + ' S' },
    { id: 'heal', label: 'Catch heals', help: 'Health a catch from a pass gives back to the Solid', min: 0, max: 3, step: 0.25, value: 0.5 },
    { id: 'shield', label: 'Shield', help: 'While any defender stands, the Archon takes half damage', kind: 'onoff', value: 0 }
  ];
});
