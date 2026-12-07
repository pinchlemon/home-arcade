// Lab shelf: Passing (Madden). While you hold the Solid, each face button passes to one teammate, the way a football
// game does it. Their button shows over their head:
//   Triangle: the tetrahedron's wizard, Square: the cube's, Cross: the octahedron's, Circle: the icosahedron's,
//   and the dodecahedron's wizard takes the button of whoever holds it (with Own solids off: in order).
//   Tap for a lob (high and soft), hold for a bullet (fast and flat); in between is a touch pass. Let go to throw.
//   The left stick leads the pass: it lands that much ahead of the receiver in the stick's direction.
//   Throwing on the run, or with the demon close, makes it less accurate; holding far past a full bullet too.
//   You move freely while you hold it, so you can throw on the run. R1 (held, then let go) shoots at the demon instead,
//   and with Super shot on, a full shot with enough resonance is a super shot.
//   After the throw you take over the receiver (Take over), so you make the catch yourself.
//   Keyboard: I (Triangle), J (Square), K (Cross), L (Circle), O (shot).
// Ball play reads Square and R1 itself; it stands aside while W.labMadden is set (you holding it with this on).
LAB.shelf('madden', 'Passing', (game) => {
  const T = game.THREE, FX = window.FEATURES, o = game.orb;
  const get = (k, d) => { const v = LAB.get('madden.' + k); return v == null ? d : v; };
  const btn = (gp, i) => !!(gp && gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.3));
  const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const KEY = { 3: 'KeyI', 2: 'KeyJ', 0: 'KeyK', 1: 'KeyL', 5: 'KeyO' };
  const NAME = { 4: 'L1', 5: 'R1', 6: 'L2', 7: 'R2', 10: 'L3', 11: 'R3' };
  const BTN_OF = { tetrahedron: 3, cube: 2, octahedron: 0, icosahedron: 1 };
  // the buttons' shapes, drawn small, in the usual colours
  const GLYPH = {
    3: '<svg viewBox="0 0 20 20"><path d="M10 3 L17.5 16 H2.5 Z" fill="none" stroke="#5fe0a0" stroke-width="2.6" stroke-linejoin="round"/></svg>',
    1: '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="6.5" fill="none" stroke="#ff6a6a" stroke-width="2.6"/></svg>',
    0: '<svg viewBox="0 0 20 20"><path d="M4.5 4.5 L15.5 15.5 M15.5 4.5 L4.5 15.5" stroke="#7ab8ff" stroke-width="2.8" stroke-linecap="round"/></svg>',
    2: '<svg viewBox="0 0 20 20"><rect x="4" y="4" width="12" height="12" fill="none" stroke="#ff8ad8" stroke-width="2.6"/></svg>'
  };

  const css = document.createElement('style');
  css.textContent = `
  .md-ic{position:fixed;left:0;top:0;width:22px;height:22px;border-radius:50%;background:#000;box-shadow:0 0 0 1.5px #fff3;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:6;transform:translate(-50%,-100%)}
  .md-ic svg{width:16px;height:16px;display:block}
  .md-ic.down{opacity:.3}
  .md-ic.on{box-shadow:0 0 0 2px #fff;background:#222}
  .md-m{position:fixed;left:0;top:0;width:64px;pointer-events:none;z-index:6;transform:translate(-50%,-100%);font-family:var(--font-pixel,monospace);font-size:9px;letter-spacing:1px;color:#fff;text-align:center;text-shadow:0 0 3px #000}
  .md-m .bar{height:5px;background:#000;box-shadow:0 0 0 1px #fff8;position:relative;margin-top:2px}
  .md-m .bar b{position:absolute;left:0;top:0;bottom:0;background:#fff}
  .md-m .bar u{position:absolute;top:-2px;bottom:-2px;width:1px;background:#fff8}`;
  document.head.appendChild(css);
  const icons = new Map();
  function icon(W) { let e = icons.get(W); if (!e) { e = document.createElement('div'); e.className = 'md-ic'; e.style.display = 'none'; document.body.appendChild(e); icons.set(W, e); e.dataset.b = ''; } return e; }
  let oopT = 0, oopShown = false;   // Alley-oop: R1 held before the catch
  const meter = document.createElement('div'); meter.className = 'md-m'; meter.style.display = 'none';
  meter.innerHTML = '<span></span><div class="bar"><b></b><u></u></div>'; document.body.appendChild(meter);
  const mLabel = meter.querySelector('span'), mFill = meter.querySelector('b'), mMark = meter.querySelector('u');

  // ---------------------------------------------------------------- who gets which button
  function assign(holder) {
    const byBtn = {}, ofW = new Map(), rest = [];
    const mine = LAB.solidOf && LAB.get('ball.own') ? BTN_OF[LAB.solidOf(holder).name] : undefined;
    for (const W of game.ALL) {
      if (W === holder) continue;
      const S = LAB.solidOf && LAB.get('ball.own') ? LAB.solidOf(W) : null;
      let b = S ? BTN_OF[S.name] : undefined;
      if (S && b === undefined && mine !== undefined) b = mine;   // the dodecahedron takes the holder's button
      if (b === undefined || byBtn[b] !== undefined) { rest.push(W); continue; }
      byBtn[b] = W; ofW.set(W, b);
    }
    for (const W of rest) { const b = [0, 1, 3, 2].find(x => byBtn[x] === undefined); if (b === undefined) break; byBtn[b] = W; ofW.set(W, b); }
    return { byBtn, ofW };
  }

  // ---------------------------------------------------------------- the throw
  const runSpeed = () => 8.5 * (game.MOD.speed || 1);
  function kindOf(h) { const tap = get('tap', 0.15), full = get('bullet', 0.5); return Math.max(0, Math.min(1, (h - tap) / Math.max(0.05, full - tap))); }
  const lobV = (d) => get('lobSpeed', 9) + d * 0.12, bulV = (d) => get('bulletSpeed', 22) + d * 0.25;
  function aimAt(R, k) {   // where the pass is headed: where the receiver will be when it arrives, plus where you led it
    const st = game.stick, lead = get('lead', 4);
    let tx = R.pos.x, tz = R.pos.z;
    for (let i = 0; i < 3; i++) {
      const d = Math.max(0.5, Math.hypot(tx - o.p.x, tz - o.p.z)), Tt = d / (lobV(d) + (bulV(d) - lobV(d)) * k);
      tx = R.pos.x + R.vel.x * Tt * get('follow', 0.8) + st.x * lead; tz = R.pos.z + R.vel.z * Tt * get('follow', 0.8) + st.z * lead;
    }
    return [tx, tz];
  }
  function pass(Y, R, h, dartAt) {
    const k = dartAt ? get('dartKind', 0.5) : kindOf(h), g = game.G * game.solid.grav;
    let [tx, tz] = dartAt || aimAt(R, k), Tt = 1, d = 1, vh = 10;
    // accuracy: running, the demon close, and holding far too long all spread it
    const run = Math.min(1, Math.hypot(Y.vel.x, Y.vel.z) / runSpeed());
    let near = 99; if (game.demon.alive && !game.demon.dying) for (const q of game.demonParts()) near = Math.min(near, Math.hypot(q.x - Y.pos.x, q.z - Y.pos.z) - q.r);
    const pressure = near < 6 ? 1 - Math.max(0, near) / 6 : 0, over = Math.max(0, h - get('bullet', 0.5) - 0.6);
    const err = dartAt ? 0 : get('runErr', 1.25) * run + get('pressure', 1) * pressure + over * 2.5;   // a dart pass: its ring was the spread
    const a = Math.random() * Math.PI * 2, r = err * Math.sqrt(Math.random());
    tx += Math.cos(a) * r; tz += Math.sin(a) * r;
    d = Math.max(0.5, Math.hypot(tx - o.p.x, tz - o.p.z)); vh = lobV(d) + (bulV(d) - lobV(d)) * k; Tt = d / vh;
    const landY = (R.y || 0) + 1.0;
    let vy = (landY - o.p.y + 0.5 * g * Tt * Tt) / Tt;
    // Lob height: a pass never rises higher than this over where it's thrown from; a lob that would goes faster and flatter
    const top = get('lobTop', 0);
    if (top > 0) for (let i = 0; i < 30 && vy > 0 && vy * vy / (2 * g) > top; i++) { vh *= 1.06; Tt = d / vh; vy = (landY - o.p.y + 0.5 * g * Tt * Tt) / Tt; }
    game.throwOrb(Y, k, (tx - o.p.x) / d, (tz - o.p.z) / d, vh, vy, true);
    o.labTo = R; o.labMadden = true;
    FX.emit('pass', Y, R);
    if (get('control', 1) && R !== game.you) game.swapTo(R);
  }
  function shot(Y, h, aimPt, oop) {   // aimPt: where Shot aim's ring was when you let go (else the demon's nearest part)
    const p = Math.max(0.25, Math.min(1, h / Math.max(0.1, get('bullet', 0.5))));
    if (!game.demon.alive || game.demon.dying) return;
    Y.charge = p;
    // straight and fast at the demon: a flat line, only the little lift gravity needs to get there (the game's own shot
    // is slow, so it had to be lobbed)
    const t = aimPt || game.demonAim(Y).pos, dx = t.x - o.p.x, dz = t.z - o.p.z, d = Math.max(0.5, Math.hypot(dx, dz));
    const fv = get('shotSpeed', 30) * (0.75 + 0.25 * p) * (Y.stThrow || 1) * (oop ? get('oopSpeed', 1.25) : 1), T = d / fv, g = game.G * game.solid.grav;
    game.throwOrb(Y, p, dx / d, dz / d, fv, (t.y - o.p.y + 0.5 * g * T * T) / T, true);
    o.fast = true; o.labShotAt = true;   // a shot: it streaks, and the pass magnet leaves it alone
    o.labAimed = !!aimPt;   // aimed by hand: Homing leaves it alone, so it can miss
    if (oop) o.oop = true;
    if (LAB.superShot && LAB.get('ball.super') && (o.res || 0) >= (LAB.get('ball.superRes') ?? 4) && p >= (LAB.get('ball.superPower') ?? 0.75)) LAB.superShot(Y, true);
  }

  // ---------------------------------------------------------------- every frame
  let press = null, stale = null, wasHolding = false, map = null, lastNow = 0, winding = null;
  function release(Y, p) {
    if (p.to === 'shot') shot(Y, p.t, p.aim ? p.aim.pt : null, p.oop);
    else if (!(p.to.downT > 0)) {
      if (p.dart) { const D = p.dart, a = Math.random() * Math.PI * 2, r = D.r * 0.9 * Math.sqrt(Math.random()); pass(Y, p.to, p.t, [D.sx + Math.cos(a) * r, D.sz + Math.sin(a) * r]); }
      else pass(Y, p.to, p.t);
    }
  }
  // ---- Dart aim: holding a pass button, a ring on the ground collapses from wide to tight while it wobbles; the left
  // stick steers it, and where it is when you let go is where the pass lands (somewhere inside it). Held too long, it
  // opens back up.
  LAB.maddenPress = () => press;   // (for tests)
  function dartStart(p) {
    const [x, z] = aimAt(p.to, get('dartKind', 0.5));
    p.dart = { x, z, r: get('dartStart', 5), sx: x, sz: z, ph: Math.random() * 10 };
  }
  // which stick steers the ring: RIGHT (so you can keep running; the camera leaves the right stick alone meanwhile), or LEFT
  const fwd = new T.Vector3();
  function dartStick() {
    if (!get('dartRight', 1)) return game.stick;
    const gp = game.pad; if (!gp) return { x: 0, z: 0 };
    const dz = (a) => (Math.abs(a) < 0.15 ? 0 : (a - Math.sign(a) * 0.15) / 0.85), rx = dz(gp.axes[2] || 0), ry = dz(gp.axes[3] || 0);
    game.camera.getWorldDirection(fwd); fwd.y = 0; if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1); fwd.normalize();
    return { x: fwd.x * -ry - fwd.z * rx, z: fwd.z * -ry + fwd.x * rx };   // up is away from the camera, right is to its right
  }
  function dartStep(p, dt) {
    const D = p.dart, R = p.to, steer = get('dartSteer', 9), st = dartStick();
    D.x += (R.vel.x * get('follow', 0.8) + st.x * steer) * dt; D.z += (R.vel.z * get('follow', 0.8) + st.z * steer) * dt;   // it moves with the receiver, and you steer it
    // running while you aim makes it harder: shakier, and it never gets quite as tight
    const Y = game.you, run = Y ? Math.min(1, Math.hypot(Y.vel.x, Y.vel.z) / runSpeed()) : 0, hard = get('dartRun', 0.8) * run;
    const r0 = get('dartStart', 5), r1 = get('dartMin', 0.4) + hard * 0.6, T1 = Math.max(0.2, get('dartTime', 1)), t = p.t;
    const u = Math.min(1, t / T1), shrink = r0 + (r1 - r0) * (1 - Math.pow(1 - u, 2));
    const over = get('dartReopen', 1) ? Math.max(0, t - T1 - get('dartHold', 0.35)) : 0;
    D.r = Math.min(r0, shrink + over * (r0 - r1) / T1 * 0.8);
    // the wobble: a slow sway and a quicker tremble, scaled to the ring, steadier as it tightens
    const w = get('dartWobble', 1) * (1 + hard) * (0.25 * D.r + 0.25), ph = D.ph;
    D.sx = D.x + (Math.sin(t * 2.3 + ph) * 0.7 + Math.sin(t * 7.1 + ph * 3) * 0.3) * w;
    D.sz = D.z + (Math.cos(t * 1.7 + ph * 2) * 0.7 + Math.sin(t * 6.3 + ph) * 0.3) * w;
  }
  function clear() {
    press = null; stale = null; winding = null; pcAim = null; game.labStickBusy = false; if (aimG) aimG.visible = false; meter.style.display = 'none'; if (leadG) { leadG.visible = false; leadG.userData.line.visible = false; }
    for (const e of icons.values()) e.style.display = 'none';
    for (const W of game.ALL) W.labMadden = false;
    LAB.skip('madden', null);
  }
  // ---- Shot aim: holding R1, a target ring sits on the demon. The left stick points it (as with a pass); it
  // sways, more on the run and with the demon close, and the shot flies straight at wherever it is when you let go, so
  // off the body is a miss.
  const camR = new T.Vector3(), aimC = new T.Vector3(), side = new T.Vector3(), faceAt = new T.Vector3();
  function onBody(pt) { for (const q of game.demonParts()) if (Math.hypot(q.x - pt.x, (q.y ?? pt.y) - pt.y, q.z - pt.z) < q.r + 0.35) return true; return false; }
  function shotAimStep(p, dt) {
    if (!get('shotAim', 1) || !game.demon.alive || game.demon.dying) { p.aim = null; return; }
    const Y = game.you;
    if (!p.aim) p.aim = { sx: 0, sy: 0, ph: Math.random() * 20, pt: new T.Vector3(), on: true, t: 0 };
    const A = p.aim; A.t += dt;
    // the left stick points it, like a pass: centred is the middle of the demon, pushed is that far off to that side
    // (away from the camera is up), so running at it while you aim pulls the shot about
    game.camera.getWorldDirection(camR); const fx = camR.x, fz = camR.z, fl = Math.hypot(fx, fz) || 1;
    camR.set(-fz / fl, 0, fx / fl);   // the camera's right, flat
    const st = game.stick || { x: 0, z: 0 }, reach = get('shotReach', 3.5);
    // the right stick pushes it too, on top: hold it against your run to pull the ring back to the middle
    const gp = game.pad, dz = (v) => (Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85), rk = get('shotRight', 1) * reach;
    const rx = gp ? dz(gp.axes[2] || 0) * rk : 0, ry = gp ? -dz(gp.axes[3] || 0) * rk : 0;
    const tx = (st.x * camR.x + st.z * camR.z) * reach + rx, ty = (st.x * fx / fl + st.z * fz / fl) * reach * 0.7 + ry * 0.7, e = 1 - Math.exp(-12 * dt);
    A.sx += (tx - A.sx) * e; A.sy += (ty - A.sy) * e;
    // the sway: running and pressure make it wider
    const run = Math.min(1, Math.hypot(Y.vel.x, Y.vel.z) / runSpeed());
    let near = 99; for (const q of game.demonParts()) near = Math.min(near, Math.hypot(q.x - Y.pos.x, q.z - Y.pos.z) - q.r);
    const amp = get('shotSway', 1) * (0.12 + run * 1.3 + (near < 6 ? (1 - Math.max(0, near) / 6) * 0.5 : 0)), t = A.t * 1.6 + A.ph;
    const wx = (Math.sin(t * 1.3) + 0.6 * Math.sin(t * 2.9 + 1.7) + 0.3 * Math.sin(t * 6.1)) / 1.9 * amp, wy = (Math.sin(t * 1.7 + 0.4) + 0.6 * Math.sin(t * 3.3 + 2.2) + 0.3 * Math.sin(t * 5.3)) / 1.9 * amp * 0.7;
    aimC.copy(game.demonAim(Y).pos);
    // sideways is across the line from you to the demon (the right-hand side as the camera sees it), so the ring stays
    // square to you wherever you run
    let ux = aimC.x - Y.pos.x, uz = aimC.z - Y.pos.z; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
    side.set(-uz, 0, ux); if (side.dot(camR) < 0) side.negate();
    A.pt.copy(aimC).addScaledVector(side, A.sx + wx); A.pt.y = Math.max(0.2, aimC.y + A.sy + wy);
    A.on = onBody(A.pt);
  }
  let aimG = null;
  function aimRing(p, cam) {
    const A = p && p.aim;
    if (!A) { if (aimG) aimG.visible = false; return; }
    if (!aimG) {
      aimG = new T.Group(); aimG.renderOrder = 20; game.scene.add(aimG);
      const mat = () => new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false });
      const ring = new T.Mesh(new T.RingGeometry(0.6, 0.74, 40), mat()), dot = new T.Mesh(new T.CircleGeometry(0.1, 16), mat());
      aimG.add(ring, dot);
      for (let i = 0; i < 4; i++) { const tk = new T.Mesh(new T.PlaneGeometry(0.08, 0.3), mat()); const a = i * Math.PI / 2; tk.position.set(Math.cos(a) * 0.92, Math.sin(a) * 0.92, 0); tk.rotation.z = a + Math.PI / 2; aimG.add(tk); }
      aimG.traverse((c) => { c.renderOrder = 20; c.frustumCulled = false; });
    }
    aimG.visible = true; aimG.position.copy(A.pt);
    const Y = game.you; if (Y) aimG.lookAt(faceAt.set(Y.pos.x, Y.y + 1, Y.pos.z)); else aimG.quaternion.copy(cam.quaternion);   // turned to face you, the one shooting
    aimG.scale.setScalar(get('shotRing', 1) * (A.locked ? 0.85 : 1 + 0.06 * Math.sin(game.time * 9)));
    const col = A.on ? game.solid.color : MISS;
    aimG.traverse((c) => { if (c.material) c.material.color.copy(col).lerp(WHITE3, A.on ? 0.35 : 0.15); });
  }
  const MISS = new T.Color(0xff4a4a), WHITE3 = new T.Color(1, 1, 1);
  function tick() {
    const now = performance.now() / 1000, rdt = Math.min(0.1, now - (lastNow || now)); lastNow = now;   // real time: slow motion doesn't change the hold
    if (o.state !== 'air') o.labMadden = false;
    const Y = game.you, down = (b) => LAB.btn(Y, b === 5 ? 'shoot' : 'pass' + b, b) || game.keys.has(KEY[b]);   // with the Controls shelf, the passes and the shot can be on any button
    const holding = !!Y && o.state === 'held' && o.holder === Y && Y.downT <= 0 && !game.blockPad && !game.DUEL;
    for (const W of game.ALL) W.labMadden = holding && W === Y;
    // Alley-oop: R1 held while the Solid is on its way (in the air or loose, nobody holding it) builds the shot's power
    // before you have it; catch it still holding R1 and let go to shoot at once, no wind-up
    const r1 = !!Y && down(5) && !LAB.get('swords.on');
    if (!holding) {
      if (get('oop', 1) && r1 && o.state !== 'held' && Y.downT <= 0 && !game.DUEL && game.demon.alive && !game.demon.dying) oopT += rdt; else oopT = 0;
      if (wasHolding) clear(); wasHolding = false; return;
    }
    if (!wasHolding) {   // just got it: buttons already down (the catch) don't count until they're let go
      stale = new Set(); for (const b of [0, 1, 2, 3, 5]) if (down(b)) stale.add(b);
      press = null; Y.charging = false; Y.ctl.castHeld = false;
      if (oopT >= get('oopMin', 0.15) && r1) {   // caught with R1 still held: the shot is already charged
        stale.delete(5); press = { b: 5, t: oopT, to: 'shot', oop: true };
        game.popup('ALLEY-OOP', Y.pos, '#ffd23f', true); game.rumble(Y, 0.15, 0.6, 70);
      }
      oopT = 0;
    }
    wasHolding = true;
    LAB.skip('madden', [0, 1, 2, 3]);   // the game doesn't see the face buttons while you hold it
    map = assign(Y);
    for (const b of [0, 1, 2, 3, 5]) {
      const d = down(b);
      if (stale.has(b)) { if (!d) stale.delete(b); continue; }
      if (d && !press && !winding) {
        if (b === 5 && LAB.get('swords.on')) continue;   // with Swords, R1 swings the sword
        const to = b === 5 ? 'shot' : map.byBtn[b];
        if (to && (to === 'shot' || !(to.downT > 0))) { press = { b, t: 0, to }; if (to !== 'shot' && get('dart', 0)) dartStart(press); }
      }
    }
    game.labStickBusy = !!(press && ((press.dart && get('dartRight', 1)) || (press.to === 'shot' && get('shotAim', 1) && get('shotRight', 1))));   // the camera leaves the right stick alone
    pcAim = press;
    if (!pcHooked) { pcHooked = true; window.FEATURES.on('camera', passCam, 'lab'); }
    if (press) {
      press.t += rdt;
      if (press.dart) dartStep(press, rdt);
      if (press.to === 'shot') shotAimStep(press, rdt);
      if (!down(press.b)) {
        const p = press; press = null;
        if (p.aim) p.aim.locked = true;   // the shot goes where the ring was when you let go
        // Throw time: the further it goes, the longer it takes to get it away (a wind-up before it leaves your hands)
        const far = p.to === 'shot' ? (game.demon.alive ? hd(Y.pos, game.demon.pos) : 0) : hd(Y.pos, p.to.pos);
        const wt = p.oop ? 0 : get('throwTime', 0) * far / 10;   // an alley-oop goes at once
        if (wt > 0.02) winding = { p, t: 0, len: wt, Y }; else release(Y, p);
      }
    }
    if (winding) {
      winding.t += rdt;
      if (winding.Y !== Y) winding = null;
      else if (winding.t >= winding.len) { const w = winding; winding = null; release(Y, w.p); }
    }
  }
  // ---- Pass camera: while you aim a pass, the camera swings behind you to look at the receiver (or the dart ring),
  // and eases back after. Hooked on the first frame, so it comes after every other camera change (Camera shelf, lean).
  const pcPos = new T.Vector3(), pcLook = new T.Vector3(), pcOff = new T.Vector3();
  let pcW = 0, pcLast = 0, pcHooked = false, pcAim = null, pcY = null, shotCamOn = false, pcS = 0, pcSY = null, pcAng = null;
  const pcST = new T.Vector3();
  function passCam(cam, look) {
    const now = performance.now() / 1000, dt = Math.min(0.1, now - (pcLast || now)); pcLast = now;
    const mode = get('passCam', 1), p = pcAim;
    // Shot camera: holding R1 (and winding up) it looks at the demon, and after the shot it stays on it until the Solid
    // is down or caught
    const o = game.orb, sc = get('shotCam', 1) && game.demon.alive && !game.demon.dying;
    const aiming = (p && p.to === 'shot') || (winding && winding.p.to === 'shot');
    if (sc && aiming) shotCamOn = true; else if (!sc || (o.state !== 'air' && !aiming)) shotCamOn = false;
    // It doesn't take the camera over: it only asks the Camera shelf to turn round behind you toward the demon (smoothly,
    // and your controls turn with it, so you never run the wrong way); when the Solid is down it just stops asking, and
    // the camera, which never stopped following you, stays turned that way.
    const shotLook = shotCamOn && game.you;
    if (shotLook) {   // while you aim it follows the line from the demon through you; once the shot's away it holds that angle
      const t = game.demonAim(game.you).pos; pcSY = game.you; pcST.copy(t);
      if (aiming || pcAng == null) pcAng = Math.atan2(game.you.pos.x - t.x, game.you.pos.z - t.z);
      if (LAB.camSteer) LAB.camSteer(pcAng, get('shotCamSpeed', 3));
    } else pcAng = null;
    if (shotCamOn) return;   // the Camera shelf does the rest: nothing here moves or aims the camera itself
    const want = p && game.you && p.to !== 'shot' && (mode === 2 || (mode === 1 && p.dart)) ? 1 : 0;
    if (want) pcY = game.you; const Y = pcY;   // easing back, it stays on the thrower
    pcW += (want - pcW) * (1 - Math.exp(-get('passCamSpeed', 5) * dt));
    if (pcW < 0.002 || !Y) return;
    if (want) { const [ax, az] = p.dart ? [p.dart.sx, p.dart.sz] : aimAt(p.to, kindOf(p.t)); pcOff.set(ax, 1, az); pcLook.copy(pcOff); }   // where you're throwing
    else pcOff.copy(pcLook);
    const ax = pcOff.x, az = pcOff.z, dx = ax - Y.pos.x, dz = az - Y.pos.z, dist = Math.hypot(dx, dz) || 1, ux = dx / dist, uz = dz / dist;
    const off = cam.position.clone().sub(look), back = Math.hypot(off.x, off.z) + dist * 0.25, h = Math.max(2, off.y);
    pcPos.set(Y.pos.x - ux * back, h, Y.pos.z - uz * back);
    const L = new T.Vector3(Y.pos.x + dx * 0.5, 1, Y.pos.z + dz * 0.5), w = pcW * pcW * (3 - 2 * pcW);
    cam.position.lerp(pcPos, w); L.lerp(look, 1 - w); cam.lookAt(L);
    const n = Math.max(0.3, Math.min(cam.near, cam.position.distanceTo(L) * 0.4)); if (n < cam.near - 0.05) { cam.near = n; cam.updateProjectionMatrix(); }
  }
  // icons and the meter sit over the heads, placed after the camera has moved
  const at = new T.Vector3();
  function screen(cam, x, y, z) {
    at.set(x, y, z).project(cam);
    const [sx, sy] = LAB.onScreen ? LAB.onScreen((at.x + 1) / 2, (at.y + 1) / 2) : [(at.x + 1) / 2, (at.y + 1) / 2];
    return at.z > 1 || sx < 0 || sx > 1 || sy < 0 || sy > 1 ? null : [sx * innerWidth, (1 - sy) * innerHeight];
  }
  // the lead ring: where the pass you're holding will come down (before any spread), on the ground, like newer football games
  let leadG = null;
  function leadRing(p) {
    if (!p || !(get('leadRing', 1) || p.dart)) { if (leadG) { leadG.visible = false; leadG.userData.line.visible = false; } return; }
    if (!leadG) {
      leadG = new T.Group(); game.scene.add(leadG); leadG.renderOrder = 4;
      const mk = (r0, r1, op) => { const m = new T.Mesh(new T.RingGeometry(r0, r1, 40), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: op, depthWrite: false, blending: T.AdditiveBlending })); m.rotation.x = -Math.PI / 2; leadG.add(m); return m; };
      leadG.userData = { outer: mk(0.82, 1, 0.85), inner: mk(0.18, 0.3, 0.9), dart: mk(0.95, 1, 0.9), line: null };
      const lg = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3));
      leadG.userData.line = new T.Line(lg, new T.LineDashedMaterial({ color: 0xffffff, dashSize: 0.4, gapSize: 0.3, transparent: true, opacity: 0.6, depthWrite: false })); game.scene.add(leadG.userData.line);
    }
    const R = p.to, k = kindOf(p.t), [tx, tz] = p.dart ? [p.dart.sx, p.dart.sz] : aimAt(R, k), u = leadG.userData, t = game.time;
    leadG.visible = true; u.line.visible = true;
    leadG.position.set(tx, 0.06, tz); u.outer.visible = !p.dart; u.dart.visible = !!p.dart; u.outer.scale.setScalar(0.9 + 0.12 * Math.sin(t * 8)); u.inner.rotation.z = t * 2;
    if (p.dart) { const r = Math.max(0.3, p.dart.r); u.dart.scale.setScalar(r); u.dart.material.opacity = 0.55 + 0.4 * (1 - Math.min(1, r / get('dartStart', 5))); }
    const col = LAB.solidOf && LAB.get('ball.own') ? LAB.solidOf(R).color : game.solid.color;
    u.outer.material.color.copy(col).lerp(new T.Color(1, 1, 1), 0.4); u.inner.material.color.copy(u.outer.material.color); u.dart.material.color.copy(u.outer.material.color);
    const a = u.line.geometry.attributes.position; a.setXYZ(0, R.pos.x, 0.07, R.pos.z); a.setXYZ(1, tx, 0.07, tz); a.needsUpdate = true; u.line.computeLineDistances();
    u.line.material.color.copy(u.outer.material.color);
  }
  function place(cam) {
    if (!wasHolding || !map) {   // not holding it: only the alley-oop's meter, while R1 builds power on the way in
      const Y = game.you, s = oopT > 0 && Y ? screen(cam, Y.pos.x, Y.y + 1.9 * (Y.root.scale.y || 1), Y.pos.z) : null;
      if (!s) { if (oopShown) { meter.style.display = 'none'; oopShown = false; } return; }
      s[1] -= 4 + (barsOn() ? 10 : 0); const k = Math.min(1, oopT / get('bullet', 0.5));
      mLabel.textContent = 'ALLEY-OOP'; mFill.style.width = (k * 100).toFixed(0) + '%'; mMark.style.left = '100%';
      meter.style.display = ''; meter.style.transform = `translate(${s[0].toFixed(1)}px,${s[1].toFixed(1)}px) translate(-50%,-100%)`; oopShown = true;
      return;
    }
    cam.updateMatrixWorld();
    const show = get('icons', 1);
    for (const W of game.ALL) {
      const e = icon(W), slot = map.ofW.get(W);
      const b = slot === undefined ? null : LAB.buttonFor ? LAB.buttonFor('pass' + slot, slot, game.you) : slot;   // the Controls shelf can move the pass to another button
      if (!show || b == null || !W.root.visible) { e.style.display = 'none'; continue; }
      if (e.dataset.b !== String(b)) { e.dataset.b = String(b); e.innerHTML = GLYPH[b] || `<span style="font:9px var(--font-pixel,monospace);color:#fff">${NAME[b] || '?'}</span>`; }
      e.classList.toggle('down', W.downT > 0); e.classList.toggle('on', !!press && press.to === W);
      const s = screen(cam, W.pos.x, W.y + 1.9 * (W.root.scale.y || 1), W.pos.z);   // the same spot as the health bar, then just above it
      if (!s) { e.style.display = 'none'; continue; }
      e.style.display = 'flex'; e.style.transform = `translate(${s[0].toFixed(1)}px,${(s[1] - 4 - (barsOn() ? 10 : 0)).toFixed(1)}px) translate(-50%,-100%)`;
    }
    const Y = game.you;
    leadRing(press && press.to !== 'shot' ? press : winding && winding.p.to !== 'shot' ? winding.p : null);
    aimRing(press && press.to === 'shot' ? press : winding && winding.p.to === 'shot' ? winding.p : null, cam);
    if (winding && Y) {
      const s = screen(cam, Y.pos.x, Y.y + 1.9 * (Y.root.scale.y || 1), Y.pos.z);
      if (s) { s[1] -= 4 + (barsOn() ? 10 : 0); mLabel.textContent = 'THROWING'; mFill.style.width = (Math.min(1, winding.t / winding.len) * 100).toFixed(0) + '%'; mMark.style.left = '100%';
        meter.style.display = ''; meter.style.transform = `translate(${s[0].toFixed(1)}px,${s[1].toFixed(1)}px) translate(-50%,-100%)`; }
    } else if (press && Y) {
      const s = screen(cam, Y.pos.x, Y.y + 1.9 * (Y.root.scale.y || 1), Y.pos.z);
      if (s) {
        s[1] -= 4 + (barsOn() ? 10 : 0);
        const k = press.to === 'shot' ? Math.min(1, press.t / get('bullet', 0.5)) : kindOf(press.t), dt0 = press.dart, r0 = get('dartStart', 5), r1 = get('dartMin', 0.4);
        const fill = dt0 ? 1 - (dt0.r - r1) / Math.max(0.01, r0 - r1) : press.to === 'shot' ? k : Math.min(1, press.t / (get('bullet', 0.5) + 0.6));
        mLabel.textContent = dt0 ? (fill > 0.92 ? 'NOW' : press.t > get('dartTime', 1) ? 'OPENING' : 'AIM') : press.to === 'shot' ? (press.oop ? 'ALLEY-OOP' : k >= 1 ? 'FULL SHOT' : 'SHOT') : press.t > get('bullet', 0.5) + 0.6 ? 'TOO LONG' : k <= 0 ? 'LOB' : k >= 1 ? 'BULLET' : 'TOUCH';
        mFill.style.width = (fill * 100).toFixed(0) + '%';
        mMark.style.left = press.to === 'shot' ? '100%' : (get('bullet', 0.5) / (get('bullet', 0.5) + 0.6) * 100).toFixed(0) + '%';
        meter.style.display = ''; meter.style.transform = `translate(${s[0].toFixed(1)}px,${s[1].toFixed(1)}px) translate(-50%,-100%)`;
      } else meter.style.display = 'none';
    } else meter.style.display = 'none';
  }
  // placed after every camera move of the frame: hooked on the first frame, so it comes after the Camera and Feel shelves
  // (which hook the camera event when their files load) and the health bars, like they are
  let hooked = false;
  const hook = () => { if (hooked) return; hooked = true; FX.on('placed', (cam) => { if (LAB.get('madden.on')) place(cam); }, 'lab'); };
  const barsOn = () => !!LAB.get('health.on');
  FX.on('catch', () => { o.labMadden = false; }, 'lab');
  return [
    { id: 'on', label: 'Madden passing', help: 'Holding the Solid, each face button passes to one teammate (their button shows over them); R1 shoots', kind: 'onoff', value: 0, dice: false,
      frame: () => { hook(); tick(); }, apply: (v) => { if (!v) { clear(); wasHolding = false; o.labMadden = false; } } },
    { id: 'tap', label: 'Lob below', help: 'A press shorter than this is a lob: high and soft', min: 0.05, max: 0.5, step: 0.05, value: 0.15, dice: false, fmt: (x) => x.toFixed(2) + ' S' },
    { id: 'shotSpeed', label: 'Shot speed', help: 'How fast R1 shoots the Solid at the demon. Faster is flatter: it flies in a straight line', min: 12, max: 50, step: 1, value: 30, dice: false, fmt: (x) => x + ' M/S' },
    { id: 'oop', label: 'Alley-oop', help: 'Hold R1 while the Solid is on its way to you to build the shot before you catch it; catch it still holding R1 and let go to shoot at once, with no wind-up', kind: 'onoff', value: 1, dice: false },
    { id: 'oopMin', label: 'Alley-oop from', help: 'How long R1 has to be held before the catch for it to count', min: 0.05, max: 1, step: 0.05, value: 0.15, dice: false, fmt: (x) => x.toFixed(2) + ' S' },
    { id: 'oopSpeed', label: 'Alley-oop speed', help: 'How much faster an alley-oop shot flies than a plain one', min: 1, max: 2, step: 0.05, value: 1.25, dice: false, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'shotAim', label: 'Shot aim', help: 'Holding R1, a target ring sits on the demon: point it with the left stick, like a pass, and let go to shoot where it is. It sways, more on the run, so a shot can miss', kind: 'onoff', value: 1, dice: false },
    { id: 'shotRight', label: 'Right stick push', help: 'How far the right stick pushes the ring, on top of the left stick (hold it against your run to pull the ring back). OFF leaves the right stick to the camera', min: 0, max: 2, step: 0.1, value: 1, dice: false, fmt: (x) => (x ? Math.round(x * 100) + '%' : 'OFF') },
    { id: 'shotReach', label: 'Aim reach', help: 'How far off the middle of the demon the ring goes with the left stick pushed all the way', min: 0.5, max: 8, step: 0.25, value: 3.5, dice: false, fmt: (x) => x + ' M' },
    { id: 'shotSway', label: 'Aim sway', help: 'How much the ring sways (it sways most at a run and with the demon close)', min: 0, max: 3, step: 0.1, value: 1, dice: false, fmt: (x) => (x ? Math.round(x * 100) + '%' : 'OFF') },
    { id: 'shotRing', label: 'Aim ring size', help: 'How big the target ring looks', min: 0.4, max: 3, step: 0.1, value: 1, dice: false, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'bullet', label: 'Bullet at', help: 'Hold this long for a full bullet: fast and flat (in between is a touch pass)', min: 0.2, max: 1.5, step: 0.05, value: 0.5, dice: false, fmt: (x) => x.toFixed(2) + ' S' },
    { id: 'lobSpeed', label: 'Lob speed', help: 'How fast a lob travels (slower floats higher)', min: 5, max: 30, step: 0.5, value: 9, dice: false },
    { id: 'lobTop', label: 'Lob height', help: 'The highest a pass may rise over your hands: a lob that would go higher is thrown faster and flatter instead (OFF: no limit)', min: 0, max: 12, step: 0.5, value: 0, dice: false, fmt: (x) => (x ? x + ' M' : 'OFF') },
    { id: 'throwTime', label: 'Throw time', help: 'Longer passes and shots take longer to get away: a wind-up of this long for every 10 m (OFF: they leave at once)', min: 0, max: 0.5, step: 0.02, value: 0.1, dice: false, fmt: (x) => (x ? x.toFixed(2) + ' S / 10 M' : 'OFF') },
    { id: 'dart', label: 'Dart aim', help: 'Passes aim like darts: holding a pass button, a ring collapses from wide to tight while it wobbles; steer it with the left stick, and let go when it\'s tight. The pass lands somewhere inside it. (Hold time no longer picks lob or bullet: Dart pass sets that)', kind: 'onoff', value: 0, dice: false },
    { id: 'dartStart', label: 'Dart ring size', help: 'How wide the ring starts', min: 1, max: 12, step: 0.5, value: 5, dice: false, fmt: (x) => x + ' M' },
    { id: 'dartMin', label: 'Dart ring tight', help: 'How small it gets', min: 0, max: 3, step: 0.1, value: 0.4, dice: false, fmt: (x) => x.toFixed(1) + ' M' },
    { id: 'dartTime', label: 'Dart collapse', help: 'How long it takes to close', min: 0.3, max: 3, step: 0.05, value: 1, dice: false, fmt: (x) => x.toFixed(2) + ' S' },
    { id: 'dartWobble', label: 'Dart wobble', help: 'How much it sways and trembles (less as it tightens)', min: 0, max: 3, step: 0.1, value: 1, dice: false, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'dartSteer', label: 'Dart steering', help: 'How fast the left stick moves the ring', min: 2, max: 20, step: 0.5, value: 9, dice: false, fmt: (x) => x + ' M/S' },
    { id: 'dartRight', label: 'Dart stick', help: 'Which stick steers the ring: RIGHT, so you can keep running with the left (the camera doesn\'t turn while you aim), or LEFT', min: 0, max: 1, step: 1, value: 1, dice: false, fmt: (x) => (x ? 'RIGHT' : 'LEFT') },
    { id: 'dartRun', label: 'Dart on the run', help: 'How much harder running makes it: shakier, and it won\'t close as tight (at full speed)', min: 0, max: 3, step: 0.1, value: 0.8, dice: false, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'passCam', label: 'Pass camera', help: 'While you aim a pass, the camera swings behind you to look at who you\'re throwing to (and the ring), then eases back. DART: only with Dart aim. ALL: every pass', min: 0, max: 2, step: 1, value: 1, dice: false, fmt: (x) => ['OFF', 'DART', 'ALL'][x] },
    { id: 'shotCam', label: 'Shot camera', help: 'Holding R1 the camera turns round behind you toward the demon, and keeps on it until the Solid is down or caught; then it stays where it is', kind: 'onoff', value: 1, dice: false },
    { id: 'shotCamSpeed', label: 'Shot camera speed', help: 'How quickly the shot camera turns round behind you toward the demon', min: 0.5, max: 10, step: 0.5, value: 3, dice: false },
    { id: 'passCamSpeed', label: 'Pass camera speed', help: 'How quickly it swings round and back', min: 1, max: 15, step: 0.5, value: 5, dice: false },
    { id: 'dartReopen', label: 'Dart reopens', help: 'Hold too long and the ring opens back up', kind: 'onoff', value: 1, dice: false },
    { id: 'dartHold', label: 'Dart sweet spot', help: 'How long it stays tight before it opens again', min: 0, max: 2, step: 0.05, value: 0.35, dice: false, fmt: (x) => x.toFixed(2) + ' S' },
    { id: 'dartKind', label: 'Dart pass', help: 'How a dart pass flies: 0 a high lob, 1 a bullet', min: 0, max: 1, step: 0.05, value: 0.5, dice: false, fmt: (x) => (x <= 0.15 ? 'LOB' : x >= 0.85 ? 'BULLET' : 'TOUCH') },
    { id: 'leadRing', label: 'Lead ring', help: 'While you hold a pass button, a ring on the ground shows where the pass will come down, with a line from the receiver to it', kind: 'onoff', value: 1, dice: false },
    { id: 'bulletSpeed', label: 'Bullet speed', help: 'How fast a bullet travels', min: 12, max: 40, step: 1, value: 22, dice: false },
    { id: 'lead', label: 'Lead', help: 'How far ahead the left stick puts the pass', min: 0, max: 10, step: 0.5, value: 4, dice: false },
    { id: 'follow', label: 'Lead the run', help: 'How much a pass leads where the receiver is already running', min: 0, max: 1.5, step: 0.1, value: 0.8, dice: false },
    { id: 'runErr', label: 'Running spread', help: 'How far off a pass can go when you throw at full run', min: 0, max: 6, step: 0.25, value: 1.25, dice: false },
    { id: 'pressure', label: 'Pressure spread', help: 'How far off a pass can go with the demon right on you', min: 0, max: 6, step: 0.25, value: 1, dice: false },
    { id: 'control', label: 'Take over', help: 'After a pass you control the receiver, so you make the catch', kind: 'onoff', value: 1, dice: false },
    { id: 'icons', label: 'Button icons', help: 'Each teammate\'s button over their head while you hold the Solid', kind: 'onoff', value: 1, dice: false }
  ];
});
