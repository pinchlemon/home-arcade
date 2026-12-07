// Lab shelf: Spells. Each wizard's own two abilities, with effects from vfx.lab (lib/vfx-lab, MIT, by Spellbound Labs).
// They run when the Abilities shelf is on with Abilities from WIZARD: L1 the small one, L2 the big one, paid for with the
// Solid's resonance like the solids' own, and only while you hold the Solid. Each is built around the pass:
//   Blue   COMET PASS (Arcane Comet): your next pass is a comet: defenders near its path are knocked aside (it can't be
//          swatted), and a teammate's catch adds 1 resonance.
//          RIFT (Rift Portal): a portal by you and one by the teammate you face; your next throw goes in and comes out at
//          their hands.
//   Red    EMBER SHOT (Flame Pillar): where your next throw lands (or hits the Archon) a pillar of flame stands for a few
//          seconds: defenders can't cross it, and the Archon in it burns.
//          METEOR (Meteor Strike): your next throw that hits the Archon brings a meteor down on it: big damage, Exposed.
//   Green  MEND (Mending Aura): heals the Solid (Solid life) and stands up knocked-down teammates near you, at full health.
//          WARD (Spiral Ward): a dome around you that the Archon's light orbs and gaze can't pass, for a few seconds.
//   Purple MENACE (Menace Aura): defenders lose their nerve: none rush the passer for a while, and the near ones back off.
//          BLACK HOLE: pulls every defender near the spot in front of you into it and holds them there.
//   Gold   THUNDER (Thunder Strike): lightning on the Archon: it's stunned (its attack stops) and Exposed, and the
//          defenders near it are stunned.
//          HOLY SMITE: a column of light on the Archon; the more different wizards caught the Solid this play, the
//          harder it hits (a play ends when the Solid drops or a defender gets it).
// Shared moments (Moments): Manga Impact on a perfect catch and a sack, Level Up at full resonance (without its confetti layer: `drop` leaves layers out by name), Dash Trail on a dive,
// Fury Mark over a defender that rushes you.
// The effects: vfx.lab's engine (with its layers drawn in the object's own space) placed in the game's own scene, so
// the game's look, bloom and screen effects work on them; vfx.lab's own renderer, bloom, looks and manga overlays aren't
// used. They're loaded the first time they're needed. Effects, Particles, Brightness and Flash change how they look;
// with Effects off the abilities still work. LAB.spells is what the Abilities shelf calls (names, use, status, tick).
LAB.shelf('spells', 'Spells', (game) => {
  const T = game.THREE, FX = window.FEATURES, o = game.orb, D = game.demon;
  const get = (k, d) => { const v = LAB.get('spells.' + k); return v == null ? d : v; };
  const V3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const pop = (text, at, col) => { try { game.popup(text, V3(at.x, at.y == null ? 2.4 : at.y, at.z), col || '#ffffff', true); } catch (e) {} };
  const live = () => D.alive && !D.dying;
  const guards = () => (LAB.archonGuards ? LAB.archonGuards() : []).filter(Gd => Gd.up && Gd.g.visible);
  const ab = () => LAB.abilities && LAB.abilities.st;   // the Abilities shelf's conditions (Burning, Exposed)

  // ---------------------------------------------------------------- whose abilities
  const KEY = { you: 'blue', buddy: 'red', green: 'green', purple: 'purple', gold: 'gold' };
  const who = (W) => KEY[W.labKey] || (W === game.player ? 'blue' : W === game.buddy ? 'red' : null);
  const NAMES = { blue: ['COMET PASS', 'RIFT'], red: ['EMBER SHOT', 'METEOR'], green: ['MEND', 'WARD'], purple: ['MENACE', 'BLACK HOLE'], gold: ['THUNDER', 'HOLY SMITE'] };
  const COL = { blue: '#7fb6ff', red: '#ff8a4a', green: '#7dff9a', purple: '#c08aff', gold: '#ffd36a' };

  // ---------------------------------------------------------------- vfx.lab: loading, and playing an effect in the game's scene
  let vfx = 0;   // 0 not loaded, 1 loading, 2 ready, 3 failed
  function loadVfx() {
    if (vfx) return; vfx = 1;
    const add = (src) => new Promise((res, rej) => { const s = document.createElement('script'); s.src = new URL(src, location.href).href; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
    add('../lib/vfx-lab/engine.js').then(() => add('../lib/vfx-lab/presets.js')).then(() => { vfx = 2; }).catch((e) => { vfx = 3; console.error('vfx.lab', e); });
  }
  const SKIP = { manga: 1, occluder: 1, media: 1 };   // screen overlays and depth masks: the game has its own
  let shared = null;
  const plays = [];
  const flashEl = document.createElement('div');
  flashEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:4;mix-blend-mode:screen;opacity:0;display:none';
  document.body.appendChild(flashEl);
  // play(name, { at, yaw, scale, path (points in the effect's own space), speed, dur, loop, follow(P), at time: fn })
  function play(name, opt) {
    opt = opt || {};
    if (vfx !== 2 || !get('fx', 1)) return null;
    const P = window.VFX.data.PRESETS.find(p => p.name === name); if (!P) return null;
    if (!shared) {
      const blank = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, T.RGBAFormat); blank.needsUpdate = true;
      const nullPath = new window.VFX.PathData(); nullPath.update({ points: [[0, 0, 0], [0, 1, 0]] });
      shared = { blank, nullPath, UP: V3(0, 1, 0), QX90: new T.Quaternion().setFromAxisAngle(V3(1, 0, 0), Math.PI / 2) };
    }
    const proj = P.build(), lite = get('lite', 0.6), bri = get('bright', 0.55);
    proj.layers = proj.layers.filter(l => !SKIP[l.type] && !(opt.drop && opt.drop.includes(l.name))).map(l => window.VFX.data.upgradeLayer(l));   // opt.drop: layers left out, by name
    for (const l of proj.layers) {
      if (l.type === 'particles') l.count = Math.max(4, Math.round(l.count * lite));
      if (typeof l.intensity === 'number') l.intensity *= bri;
      if (l.type === 'text' && typeof l.bright === 'number') l.bright *= Math.min(1, bri + 0.2);
    }
    if (opt.path && proj.paths[0]) proj.paths[0].points = opt.path;
    const root = new T.Group(); if (opt.at) root.position.copy(opt.at); root.rotation.y = opt.yaw || 0; root.scale.setScalar((opt.scale || 1) * get('size', 1));
    game.scene.add(root); root.updateMatrixWorld(true);
    const cam = new T.Object3D();   // the camera as seen from the effect's own space (for things that face it)
    const E = Object.create(window.VFX.Engine.prototype);
    Object.assign(E, { paths: new Map(), fx: new Map(), lines: new Map(), helpers: new T.Group(), root, project: null, fFlash: [0, 0, 0], fShake: [0, 0],
      media: new Map(), fBack: { on: false }, fFront: { on: false }, fManga: [], fImpact: null, blankTex: shared.blank, nullPath: shared.nullPath,
      UP: shared.UP, QX90: shared.QX90, camera: cam, particleCount: 0 });
    try { E.setProject(proj); } catch (e) { console.error('vfx.lab ' + name, e); game.scene.remove(root); return null; }
    const shot = { E, proj, root, cam, t: 0, speed: opt.speed || 1, until: opt.dur || proj.duration, loop: !!opt.loop, follow: opt.follow, cues: (opt.cues || []).slice(), stop: false };
    plays.push(shot); return shot;
  }
  function drop(P) {
    P.E.fx.forEach(f => { try { f.dispose(); } catch (e) {} }); P.E.paths.forEach(pd => pd.tex.dispose());
    P.E.lines.forEach(l => { l.geometry.dispose(); l.material.dispose(); });
    game.scene.remove(P.root);
  }
  const tq = new T.Quaternion(), flash = [0, 0, 0];
  function tickFx(dt) {
    flash[0] = flash[1] = flash[2] = 0; let shake = 0;
    for (let i = plays.length - 1; i >= 0; i--) {
      const P = plays[i]; P.t += dt * P.speed;
      for (const c of P.cues) if (!c.done && P.t >= c.at) { c.done = true; try { c.fn(P); } catch (e) { console.error(e); } }
      if (P.follow) P.follow(P);
      if (P.stop || P.t > P.until) { drop(P); plays.splice(i, 1); continue; }
      const time = P.loop ? P.t % P.proj.duration : P.t, E = P.E;
      P.root.updateMatrixWorld(true); P.root.getWorldQuaternion(tq); P.cam.quaternion.copy(tq.invert()).multiply(game.camera.quaternion);
      E.fFlash[0] = E.fFlash[1] = E.fFlash[2] = 0; E.fShake[0] = E.fShake[1] = 0;
      for (const l of P.proj.layers) if (l.type === 'screen') { const f = E.fx.get(l.id); if (f) f.update(l, time, E); }
      for (const l of P.proj.layers) if (l.type !== 'screen') { const f = E.fx.get(l.id); if (f) f.update(l, time, E); }
      for (let k = 0; k < 3; k++) flash[k] = Math.max(flash[k], E.fFlash[k]);
      shake = Math.max(shake, Math.hypot(E.fShake[0], E.fShake[1]));
    }
    const f = Math.max(flash[0], flash[1], flash[2]) * get('flash', 0.5);
    if (f > 0.01) { flashEl.style.display = ''; flashEl.style.opacity = Math.min(1, f * 1.6); flashEl.style.background = `rgb(${Math.min(255, flash[0] / (f || 1) * 255 * get('flash', 0.5)) | 0},${Math.min(255, flash[1] / (f || 1) * 255 * get('flash', 0.5)) | 0},${Math.min(255, flash[2] / (f || 1) * 255 * get('flash', 0.5)) | 0})`; }
    else if (flashEl.style.display !== 'none') flashEl.style.display = 'none';
    if (shake > 0.01) game.shake(Math.min(0.4, shake * 1.5));
  }
  const ground = (p) => V3(p.x, 0, p.z);
  const follow = (W, y) => (P) => { P.root.position.set(W.pos.x, (W.y || 0) + (y || 0), W.pos.z); };

  // ---------------------------------------------------------------- what each one does
  const st = { comet: null, rift: null, ember: null, pillars: [], meteor: null, wards: [], hole: null, played: new Set() };
  const solidAirBy = (W) => o.state === 'air' && o.last === W;
  function mateFor(Y) {   // the teammate Y faces (else the nearest)
    let R = game.passTarget ? game.passTarget(Y, Math.sin(Y.yaw), Math.cos(Y.yaw)) : null;
    if (!R || R === Y) { let bd = 1e9; for (const W of game.ALL) if (W !== Y && W.downT <= 0) { const d = hd(W.pos, Y.pos); if (d < bd) { bd = d; R = W; } } }
    return R && R !== Y ? R : null;
  }
  function archonAt() { return live() ? V3(D.pos.x, 0, D.pos.z) : null; }
  function hurtArchon(dmg, col) { if (!live()) return; const p = game.demonParts()[0]; game.hurtDemon(p, dmg, col); }
  function exposeArchon(sec) { const s = ab(); if (s && live()) { s.exposeT = Math.max(s.exposeT, sec); s.exposeMul = Math.max(s.exposeMul || 1.5, 1.5); pop('EXPOSED', V3(D.pos.x, 4, D.pos.z), '#ffffff'); } }
  function stopAttack(sec) { if (!live()) return; D.stunT = Math.max(D.stunT || 0, sec); if (D.state === 'windup' || D.state === 'strike') { D.state = 'recover'; D.atkT = 0.6; } }

  const SPELLS = {
    blue: [
      (Y, r) => { st.comet = { by: Y, t: 8, flying: false, hit: new Set(), mul: r.mul }; pop('COMET READY', Y.pos, COL.blue); },
      (Y, r) => {
        const R = mateFor(Y); if (!R) return 'NOBODY TO PASS TO';
        const fx = Math.sin(Y.yaw), fz = Math.cos(Y.yaw), a = V3(Y.pos.x + fx * 1.6, 0, Y.pos.z + fz * 1.6);
        const P = { by: Y, to: R, t: 8 * r.mul, a, used: false, fx: [] };
        P.fx.push(play('Rift Portal', { at: a, scale: 0.55, loop: true, dur: 60 }));
        P.fx.push(play('Rift Portal', { at: ground(R.pos), scale: 0.55, loop: true, dur: 60, follow: (S) => { const b = bSpot(P); S.root.position.copy(b).setY(0); } }));
        if (st.rift) endRift(); st.rift = P; pop('RIFT OPEN', Y.pos, COL.blue);
      }
    ],
    red: [
      (Y, r) => { st.ember = { by: Y, t: 8, flying: false, mul: r.mul, crit: r.crit }; pop('EMBER READY', Y.pos, COL.red); },
      (Y, r) => { if (!live()) return 'NO ARCHON'; st.meteor = { by: Y, t: 12, mul: r.mul, crit: r.crit }; pop('METEOR READY · HIT THE ARCHON', Y.pos, COL.red); }
    ],
    green: [
      (Y, r) => {
        const healed = LAB.archonHeal ? LAB.archonHeal(get('mend', 3) * r.mul) : 0; let up = 0;
        for (const W of game.ALL) {
          if (W === Y || hd(W.pos, Y.pos) > get('mendR', 10)) continue;
          if (W.downT > 0) { W.downT = Math.min(W.downT, 0.05); up++; }
          if (W.labMax) W.labHp = W.labMax;
        }
        if (Y.labMax) Y.labHp = Y.labMax;
        play('Mending Aura', { at: ground(Y.pos), scale: 0.9, follow: follow(Y) });
        pop(healed > 0 ? 'MEND +' + (Math.round(healed * 10) / 10) : up ? 'MEND · ' + up + ' UP' : 'MEND', Y.pos, COL.green);
      },
      (Y, r) => {
        const R0 = get('wardR', 4.5) * (r.crit ? 1.3 : 1), t = get('ward', 6) * r.mul;
        const w = { x: Y.pos.x, z: Y.pos.z, r: R0, t };
        w.fx = play('Spiral Ward', { at: V3(w.x, 0, w.z), scale: R0 / 2, loop: true, dur: t });
        st.wards.push(w); pop('WARD', Y.pos, COL.green);
      }
    ],
    purple: [
      (Y, r) => {
        const sec = get('menace', 8) * r.mul; LAB.calmT = game.time + sec;
        for (const Gd of guards()) { const d = hd(Gd.pos, Y.pos); if (d < 8) { const k = (8 - d) / 8 * 10; Gd.vel.x += (Gd.pos.x - Y.pos.x) / (d || 1) * k; Gd.vel.z += (Gd.pos.z - Y.pos.z) / (d || 1) * k; Gd.stunT = Math.max(Gd.stunT, 0.6); } }
        play('Menace Aura', { at: ground(Y.pos), scale: 0.9, follow: follow(Y) });
        pop('MENACE', Y.pos, COL.purple);
      },
      (Y, r) => {
        const fx = Math.sin(Y.yaw), fz = Math.cos(Y.yaw), at = V3(Y.pos.x + fx * 7, 0, Y.pos.z + fz * 7), t = get('hole', 4) * r.mul;
        st.hole = { at, t, len: t, caught: new Set() };
        st.hole.fx = play('Black Hole', { at: V3(at.x, 1.2, at.z), scale: 0.8, loop: true, dur: t + 0.3 });
        pop('BLACK HOLE', Y.pos, COL.purple);
      }
    ],
    gold: [
      (Y, r) => {
        if (!live()) return 'NO ARCHON';
        const at = archonAt(), sec = get('stun', 1.5) * r.mul * (r.crit ? 1.5 : 1);
        play('Thunder Strike', { at, scale: 1.5, cues: [{ at: 0.3, fn: () => {
          stopAttack(sec); exposeArchon(5 * r.mul);
          for (const Gd of guards()) if (hd(Gd.pos, at) < 9) Gd.stunT = Math.max(Gd.stunT, 2);
          pop('THUNDER', V3(at.x, 5, at.z), COL.gold);
        } }] });
        if (vfx !== 2 || !get('fx', 1)) { stopAttack(sec); exposeArchon(5 * r.mul); for (const Gd of guards()) if (hd(Gd.pos, at) < 9) Gd.stunT = Math.max(Gd.stunT, 2); pop('THUNDER', V3(at.x, 5, at.z), COL.gold); }
      },
      (Y, r) => {
        if (!live()) return 'NO ARCHON';
        const n = Math.max(1, st.played.size), dmg = (get('smite', 10) + get('smitePer', 8) * n) * r.mul * (r.crit ? 1.5 : 1), at = archonAt();
        const hit = () => { hurtArchon(dmg, 0xffe6a0); stopAttack(0.8); pop('HOLY SMITE ×' + n, V3(at.x, 5, at.z), COL.gold); };
        if (!play('Holy Smite', { at, scale: 1.4, cues: [{ at: 0.6, fn: hit }] })) hit();
        st.played.clear();
      }
    ]
  };

  // the Rift's far portal: a little in front of the receiver, toward the thrower
  function bSpot(P) { const R = P.to, Y = P.by, dx = Y.pos.x - R.pos.x, dz = Y.pos.z - R.pos.z, d = Math.hypot(dx, dz) || 1; return V3(R.pos.x + dx / d * 2, 1.3, R.pos.z + dz / d * 2); }
  function endRift() { if (!st.rift) return; for (const f of st.rift.fx) if (f) f.stop = true; st.rift = null; }

  // ---------------------------------------------------------------- the game's events
  FX.on('throw', (W) => {
    if (st.comet && st.comet.by === W) { st.comet.flying = true; st.comet.armedFx = false; }
    if (st.ember && st.ember.by === W) st.ember.flying = true;
    if (st.rift && st.rift.by === W && !st.rift.used) st.rift.used = 0.06;   // through, a moment after it leaves the hand
  }, 'lab');
  FX.on('pass', (W, R) => { if (st.rift && st.rift.by === W && R && R !== st.rift.to) st.rift.to = R; }, 'lab');   // a Madden pass names its receiver
  FX.on('catch', (W, caught) => {
    if (!caught) return;
    if (st.comet && st.comet.flying && W !== st.comet.by && o.last === st.comet.by) { o.res = Math.min(5, (o.res || 0) + 1); pop('+1 RESONANCE', W.pos, COL.blue); st.comet = null; }
    if (st.ember && st.ember.flying) st.ember = null;   // a teammate caught it: no pillar
    st.played.add(W);
  }, 'lab');
  FX.on('demonHit', () => {
    if (st.inHit) return; st.inHit = true;
    try {
      if (st.meteor && o.last === st.meteor.by && (o.state === 'air' || o.state === 'ground')) {
        const M = st.meteor; st.meteor = null; const at = archonAt();
        const hit = () => { hurtArchon(get('meteor', 40) * M.mul * (M.crit ? 1.5 : 1), 0xff7a2a); exposeArchon(6); stopAttack(1); pop('METEOR', V3(at.x, 5, at.z), COL.red); };
        if (!at) return;
        if (!play('Meteor Strike', { at, scale: 1.6, cues: [{ at: 1.0, fn: hit }] })) hit();
      }
      if (st.ember && st.ember.flying && o.last === st.ember.by) { const at = archonAt(); if (at) pillar(at, st.ember, true); st.ember = null; }
    } finally { st.inHit = false; }
  }, 'lab');
  FX.on('perfectCatch', (W) => { if (moments()) play('Manga Impact', { at: ground(W.pos), scale: 0.5, follow: follow(W) }); }, 'lab');
  FX.on('dive', (W) => { if (moments() && W.human) play('Dash Trail', { at: V3(W.pos.x, 0, W.pos.z), yaw: W.yaw - Math.PI / 2, scale: 0.45 }); }, 'lab');
  const moments = () => get('moments', 1) && running();

  function pillar(at, E, onArchon) {
    const t = get('ember', 5) * E.mul * (E.crit ? 1.4 : 1), p = { x: at.x, z: at.z, r: onArchon ? 3.2 : 1.8, t, archon: onArchon };
    p.fx = play('Flame Pillar', { at: V3(at.x, 0, at.z), scale: onArchon ? 1.4 : 0.8, loop: true, dur: t });
    st.pillars.push(p); pop('EMBER', V3(at.x, 2.5, at.z), COL.red);
    if (onArchon && ab()) { const s = ab(); s.burnT = Math.max(s.burnT, t); s.burnDps = LAB.get('abilities.burn') ?? 4; pop('BURNING', V3(at.x, 4.5, at.z), '#ff8a4a'); }
  }
  // the Ward: does the line from a to b cross into a dome? (the Archon's light orbs and gaze ask through LAB.blocked)
  LAB.spellBlocked = (a, b) => {
    for (const w of st.wards) {
      if ((a.y || 0) > w.r && (b.y || 0) > w.r) continue;
      const ia = Math.hypot(a.x - w.x, a.z - w.z) < w.r, ib = Math.hypot(b.x - w.x, b.z - w.z) < w.r;
      if (ia !== ib) return true;
      if (!ia) {   // both outside: does the segment pass through it?
        const dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz; if (L < 1e-9) continue;
        const u = Math.max(0, Math.min(1, ((w.x - a.x) * dx + (w.z - a.z) * dz) / L));
        if (Math.hypot(a.x + dx * u - w.x, a.z + dz * u - w.z) < w.r) return true;
      }
    }
    return false;
  };

  // ---------------------------------------------------------------- every frame (from the Abilities shelf)
  const running = () => !!(LAB.get('abilities.on') && (LAB.get('abilities.by') ?? 1) === 1);
  let lastRes = 0, lastSacks = 0;
  const rushed = new Set();
  function tick(dt) {
    if (!vfx && (get('fx', 1))) loadVfx();
    // Comet: clears its lane while it flies
    const C = st.comet;
    if (C) {
      C.t -= dt;
      if (C.flying) {
        if (!C.armedFx && o.state === 'air') {   // the comet: along where the Solid will go
          C.armedFx = true; const pts = [], g = game.G * (game.solid.grav || 1); let tf = 0;
          for (let k = 0; k <= 30; k++) { const tt = k * 0.05, y = o.p.y + o.v.y * tt - 0.5 * g * tt * tt; pts.push([o.p.x + o.v.x * tt, Math.max(0.3, y), o.p.z + o.v.z * tt]); tf = tt; if (y < 0.3 && k > 2) break; }
          const pick = [0, 0.25, 0.5, 0.75, 1].map(u => pts[Math.round(u * (pts.length - 1))]);
          play('Arcane Comet', { path: pick, speed: 1.2 / Math.max(0.25, tf), dur: 2.4 });
        }
        if (o.state === 'air') for (const Gd of guards()) {
          if (C.hit.has(Gd)) { Gd.stunT = Math.max(Gd.stunT, 0.3); continue; }
          const ax = o.p.x + o.v.x * 0.15, az = o.p.z + o.v.z * 0.15;
          if (Math.hypot(Gd.pos.x - ax, Gd.pos.z - az) < 3.2 || hd(Gd.pos, o.p) < 3.2) { C.hit.add(Gd); LAB.archonHurtGuard(Gd, 1, o.p.x, o.p.z, 10); pop('KNOCKED ASIDE', V3(Gd.pos.x, 2.5, Gd.pos.z), COL.blue); }
        }
        else st.comet = null;
      }
      if (st.comet && st.comet.t <= 0) st.comet = null;
    }
    // Rift: the throw goes through
    const R = st.rift;
    if (R) {
      R.t -= dt;
      if (typeof R.used === 'number' && R.used > 0) {
        R.used -= dt;
        if (R.used <= 0 && o.state === 'air' && o.last === R.by) {
          const b = bSpot(R), to = R.to, g = game.G * (game.solid.grav || 1), tt = 0.35;
          o.p.copy(b); o.v.set((to.pos.x - b.x) / tt + (to.vel ? to.vel.x : 0), ((to.y || 0) + 1.2 - b.y + 0.5 * g * tt * tt) / tt, (to.pos.z - b.z) / tt + (to.vel ? to.vel.z : 0));
          for (const Gd of guards()) if (hd(Gd.pos, b) < 5) Gd.stunT = Math.max(Gd.stunT, 0.6);
          game.sparkBurst(o.p.clone(), 20, 3, 0.5, 2, 0x9fb8ff); pop('THROUGH THE RIFT', to.pos, COL.blue);
          R.t = Math.min(R.t, 0.6); R.used = -1;
        }
      }
      if (R.t <= 0 || !R.to || !game.ALL.includes(R.to)) endRift();
    }
    // Ember: a pillar where it lands
    const E = st.ember;
    if (E) {
      E.t -= dt;
      if (E.flying && o.state === 'ground') { pillar(o.p, E, false); st.ember = null; }
      else if (E.flying && o.state !== 'air') st.ember = null;
      else if (E.t <= 0) st.ember = null;
    }
    for (let i = st.pillars.length - 1; i >= 0; i--) {
      const p = st.pillars[i]; p.t -= dt;
      if (p.t <= 0) { if (p.fx) p.fx.stop = true; st.pillars.splice(i, 1); continue; }
      for (const Gd of guards()) { const d = Math.hypot(Gd.pos.x - p.x, Gd.pos.z - p.z), m = p.r + 0.9; if (d < m) { const k = (m - d) / (d || 1); Gd.pos.x += (Gd.pos.x - p.x) * k; Gd.pos.z += (Gd.pos.z - p.z) * k; Gd.vel.multiplyScalar(0.3); } }
    }
    if (st.meteor) { st.meteor.t -= dt; if (st.meteor.t <= 0) st.meteor = null; }
    // Ward
    for (let i = st.wards.length - 1; i >= 0; i--) { const w = st.wards[i]; w.t -= dt; if (w.t <= 0) { if (w.fx) w.fx.stop = true; st.wards.splice(i, 1); } }
    // Black Hole: pulls defenders in and holds them
    const H = st.hole;
    if (H) {
      H.t -= dt;
      for (const Gd of guards()) {
        if (!H.caught.has(Gd) && hd(Gd.pos, H.at) < get('holeR', 16)) H.caught.add(Gd);
        if (!H.caught.has(Gd)) continue;
        const i = [...H.caught].indexOf(Gd), a = i * 2.1 + game.time * 2.5, k = 1 - Math.exp(-dt * 5);
        Gd.pos.x += (H.at.x + Math.cos(a) * 1.4 - Gd.pos.x) * k; Gd.pos.z += (H.at.z + Math.sin(a) * 1.4 - Gd.pos.z) * k;
        Gd.vel.set(0, 0, 0); Gd.stunT = Math.max(Gd.stunT, 0.35);
      }
      if (H.t <= 0) { for (const Gd of H.caught) Gd.stunT = Math.max(Gd.stunT, 0.8); if (H.fx) H.fx.stop = true; st.hole = null; }
    }
    // Holy Smite's play: who has caught it since it was last loose or taken
    if (o.state === 'ground' || o.state === 'labHeld') st.played.clear();
    if (o.state === 'held' && o.holder) st.played.add(o.holder);
    // shared moments
    if (moments()) {
      const r = o.res || 0;
      if (r >= 5 && lastRes < 5) { const W = o.state === 'held' && o.holder ? o.holder : game.you; play('Level Up', { at: ground(W.pos), scale: 0.8, follow: follow(W), drop: ['Confetti'] }); }
      const s = LAB.archonStats ? LAB.archonStats.sacks : 0;
      if (s > lastSacks) { const W = game.you; play('Manga Impact', { at: ground(W.pos), scale: 0.6 }); }
      for (const Gd of guards()) {
        if (Gd.rushing && !rushed.has(Gd)) { rushed.add(Gd); play('Fury Mark', { at: V3(Gd.pos.x, Gd.y + 1.2, Gd.pos.z), scale: 0.6, follow: (P) => P.root.position.set(Gd.pos.x, Gd.y + 1.2, Gd.pos.z) }); }
        if (!Gd.rushing) rushed.delete(Gd);
      }
    }
    lastRes = o.res || 0; lastSacks = LAB.archonStats ? LAB.archonStats.sacks : 0;
    tickFx(dt);
  }
  function off() {
    for (const P of plays) drop(P); plays.length = 0; flashEl.style.display = 'none';
    st.comet = st.rift = st.ember = st.meteor = st.hole = null; st.pillars.length = 0; st.wards.length = 0; st.played.clear(); LAB.calmT = 0;
  }

  LAB.spells = {
    names: (W) => { const k = who(W); return k ? NAMES[k] : null; },
    use: (Y, big, r) => { const k = who(Y); if (!k) return 'NO ABILITIES'; return SPELLS[k][big ? 1 : 0](Y, r || { mul: 1, crit: false }) || null; },
    status: () => {
      const p = []; if (st.comet) p.push('COMET READY'); if (st.rift) p.push('RIFT OPEN'); if (st.ember) p.push('EMBER READY'); if (st.meteor) p.push('METEOR READY');
      if (st.wards.length) p.push('WARD ' + Math.ceil(Math.max(...st.wards.map(w => w.t)))); if (st.hole) p.push('BLACK HOLE'); if (LAB.calmT > game.time) p.push('MENACE ' + Math.ceil(LAB.calmT - game.time));
      return p.join(' · ');
    },
    tick, off, play, st, get loaded() { return vfx; }, plays
  };

  return [
    { id: 'fx', label: 'Effects', help: 'The abilities\' effects from vfx.lab (off: the abilities still work, without them)', kind: 'onoff', value: 1, dice: false, apply: (v) => { if (!v) { for (const P of plays) drop(P); plays.length = 0; } } },
    { id: 'moments', label: 'Moments', help: 'Shared effects: Manga Impact on a perfect catch and a sack, Level Up at full resonance, Dash Trail on a dive, Fury Mark over a defender that rushes you', kind: 'onoff', value: 1, dice: false },
    { id: 'size', label: 'Effect size', help: 'How big the effects are', min: 0.4, max: 2, step: 0.05, value: 1, dice: false, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'lite', label: 'Particles', help: 'How many particles each effect has (fewer runs faster on the phone)', min: 0.15, max: 1, step: 0.05, value: 0.6, dice: false, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'bright', label: 'Brightness', help: 'How bright the effects are (they were made for a strong bloom)', min: 0.2, max: 1.5, step: 0.05, value: 0.55, dice: false, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'flash', label: 'Screen flash', help: 'How much the big ones flash the screen', min: 0, max: 1, step: 0.05, value: 0.5, dice: false, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'meteor', label: 'Meteor damage', help: 'Red\'s Meteor', min: 10, max: 120, step: 5, value: 40, dice: false },
    { id: 'ember', label: 'Ember lasts', help: 'Seconds Red\'s pillar of flame stands', min: 2, max: 12, step: 0.5, value: 5, dice: false, fmt: (x) => x + ' S' },
    { id: 'mend', label: 'Mend heals', help: 'Solid life Green\'s Mend gives back', min: 1, max: 10, step: 0.5, value: 3, dice: false },
    { id: 'mendR', label: 'Mend reach', help: 'How far Green\'s Mend stands teammates back up', min: 3, max: 30, step: 1, value: 10, dice: false },
    { id: 'ward', label: 'Ward lasts', help: 'Seconds Green\'s Ward stands', min: 2, max: 15, step: 0.5, value: 6, dice: false, fmt: (x) => x + ' S' },
    { id: 'wardR', label: 'Ward size', help: 'How wide Green\'s Ward is', min: 2, max: 9, step: 0.5, value: 4.5, dice: false },
    { id: 'menace', label: 'Menace lasts', help: 'Seconds Purple\'s Menace stops defenders rushing', min: 3, max: 20, step: 1, value: 8, dice: false, fmt: (x) => x + ' S' },
    { id: 'hole', label: 'Black Hole lasts', help: 'Seconds Purple\'s Black Hole holds the defenders', min: 1, max: 10, step: 0.5, value: 4, dice: false, fmt: (x) => x + ' S' },
    { id: 'holeR', label: 'Black Hole reach', help: 'How far Purple\'s Black Hole pulls from', min: 6, max: 40, step: 1, value: 16, dice: false },
    { id: 'stun', label: 'Thunder stun', help: 'Seconds Gold\'s Thunder stuns the Archon', min: 0.5, max: 5, step: 0.25, value: 1.5, dice: false, fmt: (x) => x + ' S' },
    { id: 'smite', label: 'Smite damage', help: 'Gold\'s Holy Smite: this, plus Each wizard for every wizard who caught the Solid this play', min: 0, max: 60, step: 2, value: 10, dice: false },
    { id: 'smitePer', label: 'Each wizard', help: 'Holy Smite\'s extra damage for each different wizard who caught it this play', min: 0, max: 30, step: 1, value: 8, dice: false }
  ];
});
