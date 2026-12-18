// Lab shelf: Party. Up to three more wizards and the teammate brain that runs them (with sliders). Passing like a sports game: passes go to the teammate you face, control jumps to whoever the pass
// is for (or whoever gets the Solid), and catching can be automatic. The game does the work (game.js passTarget,
// swapTo, MOD.passCone/passSpeed/autoCatch); this shelf sets it and marks who you are.
LAB.shelf('party', 'Party', (game) => {
  const T = game.THREE, MOD = game.MOD;
  const CONES = [2, 0.8, 0.5, -1.01];   // off, about 37°, 60°, anywhere (still the one you face most)
  // switching: 1 when you pass, 2 also whenever a teammate gets the Solid
  // switching: 1 when you pass, 2 both (when you pass, and whenever a teammate gets the Solid), 3 only when a teammate gets it
  // (the options are in this order because saved mixes remember a choice by its place)
  const sw = () => LAB.get('party.switch') ?? 0;
  window.FEATURES.on('pass', (W, to) => { if ((sw() === 1 || sw() === 2) && W && W.human) game.swapTo(to); }, 'lab');
  window.FEATURES.on('catch', (W) => { if (sw() >= 2 && W && !W.human) game.swapTo(W); }, 'lab');
  // a ring over the wizard you control, while control can move between wizards
  // (made on first use: three.js gives every new object an id from Math.random, so making it early would change the demon's moves)
  let mark = null, pop = 0;
  function made() {
    if (!mark) { mark = new T.Mesh(new T.TorusGeometry(0.2, 0.035, 6, 24), new T.MeshBasicMaterial({ color: 0xffd23f })); mark.rotation.x = Math.PI / 2; game.scene.add(mark); }
    return mark;
  }
  window.FEATURES.on('swap', () => { pop = 1; }, 'lab');
  function marker(dt, v) {
    const W = game.you, mark = made(); pop = Math.max(0, pop - dt * 3);
    mark.visible = !!v; mark.position.set(W.pos.x, W.y + 1.75 * W.root.scale.y + Math.sin(performance.now() / 300) * 0.05, W.pos.z);
    mark.scale.setScalar(1 + pop * 1.2);
  }
  // ---- change player (Triangle, F or the buddy button, while you don't hold the Solid): the teammate the left stick
  // points at, or with the stick let go, the teammate nearest the Solid
  function changePlayer() {
    if (!LAB.get('party.pick')) return false;
    const o = game.orb, you = game.you;
    if (o.state === 'held' && o.holder === you) return false;
    const st = game.stick, sm = Math.hypot(st.x, st.z), mates = game.ALL.filter(W => W !== you && W.downT <= 0);
    if (!mates.length) return true;
    let best = null, bs = -1e9;
    if (sm > 0.3) for (const W of mates) { const dx = W.pos.x - you.pos.x, dz = W.pos.z - you.pos.z, d = Math.hypot(dx, dz) || 1, dot = (dx * st.x + dz * st.z) / (d * sm), sc = dot * 10 - d * 0.05; if (sc > bs) { bs = sc; best = W; } }
    else { game.solidSpot(spot); for (const W of mates) { const sc = -hd(W.pos, spot); if (sc > bs) { bs = sc; best = W; } } }
    game.swapTo(best);
    return true;
  }
  game.changeHook = changePlayer;

  // ---- team orders: the D-pad while playing (1 to 4 on a keyboard), when Team orders is on
  // up presses the attack, down falls back, left surrounds the demon, right groups up on you. With orders on, nobody
  // chases a loose Solid by themselves: up while it's loose sends the teammate nearest to it to pick it up.
  let order = null, grab = null;
  const ORDERS = { up: ['attack', 'ATTACK!'], down: ['hold', 'FALL BACK'], left: ['surround', 'SURROUND'], right: ['regroup', 'GROUP UP'] };
  const loose = () => { const o = game.orb; return o.state === 'ground' || (o.state === 'air' && (o.touched || !o.labTo)); };
  // Left: a tap surrounds in the Formation knob's shape (RING unless changed); held, it opens the formations menu on
  // the D-pad (up ARC, right PINCER, down WALL, left cancels), which stays up until you pick or cancel.
  let formPick = 0, leftAt = 0, menu = false;
  const FORMS = ['RING', 'ARC', 'PINCER', 'WALL'], MENU = { up: 1, right: 2, down: 3 };
  const nowS = () => performance.now() / 1000;
  function surround(f) {
    const same = order === 'surround' && formPick === f;
    formPick = f; order = same ? null : 'surround';   // the same again cancels
    game.popup(order ? FORMS[f] : 'AS YOU WERE', game.you.pos, '#ffd23f', true); game.rumble(game.you, 0.1, 0.4, 60);
    if (order && !game.brain) game.popup('TURN ON TEAM BRAIN', game.mate.pos, '#8f8d88', true);
  }
  function dpadFrame() {
    if (!LAB.dpad) { leftAt = 0; menu = false; return padMap(); }
    const gp = game.pad, held = !!(gp && gp.buttons[14] && gp.buttons[14].pressed);
    if (leftAt) {
      if (!held) { leftAt = 0; surround(get('formation', 0)); }   // a tap (or a key)
      else if (nowS() - leftAt > get('holdMenu', 0.3)) { leftAt = 0; menu = true; game.rumble(game.you, 0.05, 0.3, 40); }
    }
    padMap();
  }
  window.FEATURES.on('frame', dpadFrame, 'lab');
  function give(dir) {
    if (menu) {   // the formations menu is up
      menu = false;
      if (dir === 'left') { game.popup('CANCEL', game.you.pos, '#8f8d88', true); return; }
      return surround(MENU[dir]);
    }
    if (dir === 'left') { leftAt = nowS(); return; }   // tap or hold: decided in dpadFrame
    if (dir === 'up' && loose()) {
      game.solidSpot(spot);
      let b = null, bd = 1e9; for (const W of game.ALL) if (W !== game.you && W.downT <= 0) { const d = hd(W.pos, spot); if (d < bd) { bd = d; b = W; } }
      if (b) { grab = b; game.popup('GRAB IT!', b.pos, '#ffd23f', true); game.rumble(game.you, 0.1, 0.4, 60); if (!game.brain) game.popup('TURN ON TEAM BRAIN', game.mate.pos, '#8f8d88', true); return; }
    }
    const [o, say] = ORDERS[dir];
    order = order === o ? null : o;   // the same order again cancels it
    game.popup(order ? say : 'AS YOU WERE', game.you.pos, '#ffd23f', true); game.rumble(game.you, 0.1, 0.4, 60);
    if (order && !game.brain) game.popup('TURN ON TEAM BRAIN', game.mate.pos, '#8f8d88', true);
  }
  // ---- the D-pad map: centred in the bottom right corner where the Solid ring is in the bottom left, drawn like the
  // rest of the HUD (the ring's pixel font, outlined, on small dark tags), and IN GAME (HUD style) painted into the
  // picture under the screen effects through Archon's LAB.igJob
  let mapCv = null, mapCx = null, mapCells = null;
  function mapOn() { return !!LAB.dpad && !!get('padMap', 1) && !document.body.classList.contains('duel') && !!LAB.hudCorner; }
  function drawMap(c, now, b) {
    const k = b.width / 104; const fs = Math.round(get('padMapSize', 10) * k * 10) / 10, cx = (b.left + b.right) / 2, cy = (b.top + b.bottom) / 2, sp = fs * 0.08, pad = 3 * k, gap = 10 * k;
    const tw = (t) => { c.font = fs + 'px Silkscreen, ui-monospace, monospace'; let w = 0; for (const ch of t) w += c.measureText(ch).width + sp; return w - sp; };
    const tag = (cell, x, y, align) => {   // x: the tag's anchor (centre, right end or left end), y: its middle
      const [t, lit, dim] = cell, w = tw(t) + pad * 2, h = fs + pad * 2, x0 = align === 'c' ? x - w / 2 : align === 'r' ? x - w : x;
      c.globalAlpha = get('padMapOp', 0.85);
      c.fillStyle = lit ? '#f4e2b8' : 'rgba(0,0,0,0.55)'; c.fillRect(x0, y - h / 2, w, h);
      LAB.igText(c, t, x0 + pad, y - fs / 2, fs, lit ? '#1a1206' : dim ? 'rgba(242,230,204,0.5)' : '#f2e6cc', sp);
      c.globalAlpha = 1;
    };
    const m = mapCells, r = 7 * k, open = m.menu, g = gap * 0.6;
    // the whole thing (words and all) is centred where the ring is in the other corner, then kept on screen
    const W = (t) => tw(t) + pad * 2, wl = W(m.left[0]), wr = W(m.right[0]), wu = W(m.up[0]), wd = W(m.down[0]);
    const lo = Math.min(-r - g - wl, -wu / 2, -wd / 2), hi = Math.max(r + g + wr, wu / 2, wd / 2);
    let X = (b.left + b.right) / 2 - (lo + hi) / 2;
    const edge = innerWidth * (LAB.hudInGame() ? 0.975 : 1) - 8; if (X + hi > edge) X = edge - hi;
    // the middle: a D-pad, gold while the formations are up
    c.globalAlpha = get('padMapOp', 0.85);
    c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(X - r - 1, cy - r / 3 - 1, r * 2 + 2, r * 2 / 3 + 2); c.fillRect(X - r / 3 - 1, cy - r - 1, r * 2 / 3 + 2, r * 2 + 2);
    c.fillStyle = open ? '#ffd23f' : '#f2e6cc'; c.fillRect(X - r, cy - r / 3, r * 2, r * 2 / 3); c.fillRect(X - r / 3, cy - r, r * 2 / 3, r * 2);
    c.globalAlpha = 1;
    tag(m.up, X, cy - r - gap - fs / 2, 'c'); tag(m.down, X, cy + r + gap + fs / 2, 'c');
    tag(m.left, X - r - g, cy, 'r'); tag(m.right, X + r + g, cy, 'l');
  }
  let jobAdded = false;
  function padMap() {
    const on = mapOn();
    if (on) {
      const sur = order === 'surround';
      mapCells = menu
        ? { menu, up: ['ARC', sur && formPick === 1], left: ['CANCEL', false, true], right: ['PINCER', sur && formPick === 2], down: ['WALL', sur && formPick === 3] }
        : { menu, up: ['ATTACK', order === 'attack'], left: [sur ? FORMS[formPick] : FORMS[get('formation', 0)], sur], right: ['GROUP UP', order === 'regroup'], down: ['FALL BACK', order === 'hold'] };
    }
    if (LAB.igJob && !jobAdded) { jobAdded = true; LAB.igJob('padmap', () => (mapOn() && mapCells && LAB.hudInGame() ? [LAB.hudCorner(1), drawMap, 90 * LAB.hudScale()] : null)); }
    const dom = on && !(LAB.hudInGame && LAB.hudInGame());
    if (!dom) { if (mapCv) mapCv.style.display = 'none'; return; }
    if (!mapCv) { mapCv = document.createElement('canvas'); mapCv.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:6'; document.body.appendChild(mapCv); mapCx = mapCv.getContext('2d'); }
    const dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight;
    if (mapCv.width !== Math.round(W * dpr) || mapCv.height !== Math.round(H * dpr)) { mapCv.width = Math.round(W * dpr); mapCv.height = Math.round(H * dpr); }
    mapCv.style.display = '';
    mapCx.setTransform(1, 0, 0, 1, 0, 0); mapCx.clearRect(0, 0, mapCv.width, mapCv.height); mapCx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawMap(mapCx, performance.now() / 1000, LAB.hudCorner(1));
  }
  function orders(x) {
    LAB.dpad = x ? give : null;
    LAB.skip('orders', x ? [8, 12] : null);   // the game's own uses of Select (rumble test) and D-pad up (the duel link)
    if (!x) { order = null; grab = null; menu = false; leftAt = 0; }
  }

  // ---- more wizards, and the brain that runs every wizard you don't control (game.brain)
  const get = (id, n) => LAB.get('party.' + id) ?? n;
  const WIZ = [[0x2fb85a, 0xe8b64a, 0x40ff80], [0x8a4ad0, 0x6ff2e0, 0xb07aff], [0xe8a33a, 0x3d4fc4, 0xffd23f]];   // green, purple, gold: robe, trim, glow
  const extras = [];   // made the first time they're asked for (making them uses Math.random), then kept
  function crew(n) {
    const you = game.you;
    while (extras.length < n) { const c = WIZ[extras.length], W = game.makeWizard(c[0], c[1], c[2]); W.discBase = c[2]; W.root.visible = false; W.disc.visible = false; extras.push(W); stat(W, WHO[extras.length + 1][0]); }
    let joined = false;
    extras.forEach((W, i) => {
      if (i < n && !game.ALL.includes(W)) {
        const a = Math.random() * Math.PI * 2; W.pos.set(you.pos.x + Math.cos(a) * 4, 0, you.pos.z + Math.sin(a) * 4); W.vel.set(0, 0, 0); W.downT = 0;
        if (!W.labPainted) { W.labPainted = true; if (LAB.paintWizard) LAB.paintWizard(W, ['green', 'purple', 'gold'][i]); }   // its colours from the Colours shelf
        game.joinCrew(W); game.spawnPuffs(10, 2, W.pos); joined = true;
      } else if (i >= n) game.leaveCrew(W);
    });
    if (joined && LAB.ps1Refresh) LAB.ps1Refresh();   // and whatever PS1 looks are on
    sync();
  }
  // stats: each wizard's own speed, jump, catching reach, throwing power and strength (the game reads W.stSpeed and the rest)
  const STATS = [['speed', 'Speed', 'stSpeed', 'How fast they run'], ['jump', 'Jump', 'stJump', 'How high they jump'], ['catch', 'Catching', 'stCatch', 'How far they can reach for a catch'],
    ['throw', 'Throwing', 'stThrow', 'How fast their shots fly and how far they can lob'], ['strength', 'Strength', 'stStrength', 'Damage their hits do to the demon, and how hard they are to knock flying']];
  const WHO = [['blue', 'Blue', () => game.player], ['red', 'Red', () => game.buddy], ['green', 'Green', () => extras[0]], ['purple', 'Purple', () => extras[1]], ['gold', 'Gold', () => extras[2]]];
  const put = (W, f, x) => { W[f] = f === 'stJump' ? Math.sqrt(x) : x; };   // jump: x times as high, so the take-off speed grows by its square root
  const stat = (W, k) => { if (!W) return; for (const [id, , f] of STATS) { const v = LAB.get('stats.' + k + '.' + id); if (v !== undefined) put(W, f, v); } };
  const sync = () => { game.brain = extras.some(W => game.ALL.includes(W)) || get('team', 0) ? think : null; };
  const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const spot = new T.Vector3(), slot = new T.Vector3(), away = new T.Vector3();
  window.FEATURES.on('throw', () => { game.orb.labTo = null; game.orb.labAim = undefined; }, 'lab');
  window.FEATURES.on('pass', (W, to) => { game.orb.labTo = to; }, 'lab');
  // how open a teammate is: room from the demon, nearness, whether the demon sits in the way, and whether it's you
  function bestMate(W) {
    const D = game.demon, live = D.alive && !D.dying, reach = game.LOB_MAX * game.solid.range + 2;
    let best = null, bs = 1;
    for (const c of game.ALL) {
      if (c === W || c.downT > 0) continue;
      const d = hd(c.pos, W.pos); if (d > reach || d < 2.5) continue;
      let sc = (live ? Math.min(game.demonNearest(c.pos).d, 12) : 12) - d * 0.15 + (c === game.you ? get('toYou', 0.7) * (order === 'regroup' ? 16 : 8) : 0);
      if (live) {   // the demon close to the line between them: a risky pass
        const ux = (c.pos.x - W.pos.x) / d, uz = (c.pos.z - W.pos.z) / d, px = D.pos.x - W.pos.x, pz = D.pos.z - W.pos.z, t = Math.max(0, Math.min(d, px * ux + pz * uz));
        if (Math.hypot(px - ux * t, pz - uz * t) < 2) sc -= 8;
      }
      if (sc > bs) { bs = sc; best = c; }
    }
    return best;
  }
  // who goes for a loose Solid: the nearest, but once someone's going they keep going for a moment, unless another is clearly
  // closer (so two teammates don't twitch between going and not going)
  let chaser = null, chaserT = 0;
  function chaserFor(p) {
    const n = nearestTo(p), t = game.time;
    if (!chaser || chaser.downT > 0 || !game.ALL.includes(chaser) || !n) { chaser = n; chaserT = t; return chaser; }
    if (n !== chaser && t - chaserT > 0.7 && hd(n.pos, p) < hd(chaser.pos, p) - 1.5) { chaser = n; chaserT = t; }
    return chaser;
  }
  function nearestTo(p) { let b = null, bd = 1e9; for (const W of game.ALL) if (W.downT <= 0) { const d = hd(W.pos, p); if (d < bd) { bd = d; b = W; } } return b; }
  function pass(W, m) {
    const o = game.orb, sp = game.MOD.passSpeed, d0 = hd(m.pos, o.p), Tt = (0.6 + d0 * 0.036) * game.solid.hang / sp;
    const miss = (1 - get('accuracy', 0.7)) * 3 * Math.random(), a = Math.random() * Math.PI * 2;
    game.lobTo(W, W.charge, m.pos.x + m.vel.x * Tt + Math.cos(a) * miss, m.pos.z + m.vel.z * Tt + Math.sin(a) * miss, sp);
    o.labTo = m;
  }
  function shoot(W) {
    game.shootAt(W);
    const v = game.orb.v, r = (1 - get('accuracy', 0.7)) * 0.35 * (Math.random() * 2 - 1), c = Math.cos(r), s = Math.sin(r), x = v.x;
    v.x = x * c - v.z * s; v.z = x * s + v.z * c;
  }
  // Each teammate keeps its own place in the formation from the order on (the nearest free one), so a pass or a switch
  // of who you control doesn't send everyone running across to new places; and "your side" turns round slowly after you.
  let form = null;   // { order, ang, at: Map(W -> place), t }
  function formSpot(W, D, you) {
    const now = game.time || 0, want = Math.atan2(you.pos.z - D.pos.z, you.pos.x - D.pos.x);
    if (!form || form.order !== order || form.f !== formPick) form = { order, f: formPick, ang: want, at: new Map(), t: now };
    if (now > form.t) { let d = want - form.ang; d = Math.atan2(Math.sin(d), Math.cos(d)); form.ang += d * (1 - Math.exp(-1.2 * (now - form.t))); form.t = now; }
    const team = game.ALL.filter((w) => w !== you), n = team.length;
    for (const [w, k] of form.at) if (!team.includes(w) || k >= n) form.at.delete(w);
    if (!form.at.has(W)) {   // the nearest place nobody has
      const used = new Set(form.at.values()); let best = 0, bd = 1e9;
      for (let k = 0; k < n; k++) { if (used.has(k)) continue; const a = placeAng(k, n, form.ang), d = Math.hypot(D.pos.x + Math.cos(a) * 8 - W.pos.x, D.pos.z + Math.sin(a) * 8 - W.pos.z); if (d < bd) { bd = d; best = k; } }
      form.at.set(W, best);
    }
    return { k: form.at.get(W), n, yours: form.ang };
  }
  function placeAng(k, n, yours) {   // roughly where place k is, to hand out the nearest one
    const f = formPick, side = k % 2 ? -1 : 1, row = Math.floor(k / 2) + 1, half = Math.max(1, Math.ceil(n / 2));
    return f === 3 ? yours + side * Math.atan2(row * get('formGap', 2.6), 8) : f === 1 ? yours + side * row * (Math.PI / 2) / half : f === 2 ? yours + side * (Math.PI * 0.62 + (row - 1) * 0.32) : yours + (k + 1) * Math.PI * 2 / (n + 1);
  }
  // a place on the field: pulled in off the edge of the Practice Dome or the Astral Arena, so nobody runs to the rail
  function keepIn(p) {
    const R = LAB.arenaR ? LAB.arenaR() : 0; if (!R) return p;
    const lim = Math.max(3, R - 4), r = Math.hypot(p.x, p.z); if (r > lim) { p.x *= lim / r; p.z *= lim / r; }
    return p;
  }
  function think(W, dt) {
    const o = game.orb, D = game.demon, you = game.you, live = D.alive && !D.dying;
    const ai = W.labAI || (W.labAI = { hold: 0, decided: false, shoot: false, goal: 0.5, to: null });
    const inp = { ix: 0, iz: 0, run: false };
    if (W.downT > 0) { ai.hold = 0; ai.decided = false; return inp; }
    // team orders bend the sliders: spread out, regroup on you, attack (close in, shoot more), hold back
    const K = get('keepAway', 4) * (order === 'attack' ? 0.6 : order === 'hold' ? 1.5 : 1),
      S = order === 'spread' ? get('spacing', 9) * 1.7 : order === 'regroup' ? Math.max(2.5, get('spacing', 9) * 0.4) : get('spacing', 9), dn = live ? game.demonNearest(W.pos) : null;
    let target = null, arrive = 0.3, run = true, fetching = false;
    W.faceTarget = null;
    if (o.state === 'held') chaser = null;
    if (o.state === 'held' && o.holder === W) {
      ai.hold += dt;
      const threat = dn && dn.d < K;
      if (!ai.decided && (ai.hold > get('think', 0.6) || (threat && ai.hold > 0.15))) {
        ai.decided = true; ai.to = null;
        const dd = dn ? dn.d : 99, R = get('shotRange', 16) * (order === 'attack' ? 1.2 : 1), sh0 = get('shoot', 0.5);
        const sh = order === 'attack' ? Math.min(1, sh0 + 0.35) : order === 'hold' ? sh0 * 0.4 : order === 'regroup' ? sh0 * 0.5 : sh0;
        ai.shoot = live && dd < R && (Math.random() < sh || (o.res >= 3 && Math.random() < sh + 0.35));
        if (!ai.shoot) { ai.to = bestMate(W); if (!ai.to && live && dd < R * 1.3) ai.shoot = true; }
        ai.goal = ai.shoot ? 0.6 + Math.random() * 0.4 : 0.2 + Math.random() * 0.3;
        if (ai.shoot || ai.to) { W.charging = true; W.charge = 0; }
      }
      W.faceTarget = ai.shoot && live ? D.pos : ai.to ? ai.to.pos : you.pos;
      if (ai.decided && !ai.shoot && !ai.to) {   // nobody open: carry it toward you, then look again
        if (hd(W.pos, you.pos) > 8) { target = you.pos; arrive = 6; }
        if (ai.hold > get('think', 0.6) + 1.2) { ai.decided = false; ai.hold = 0; }
      }
      if (W.charging) {
        W.charge = Math.min(1, W.charge + dt / 1.1);
        if (W.charge >= ai.goal) { if (ai.shoot && live) shoot(W); else if (ai.to && ai.to.downT <= 0) pass(W, ai.to); else W.charging = false; ai.decided = false; ai.hold = 0; }
      }
    } else {
      ai.hold = 0; ai.decided = false; if (W.charging) W.charging = false;
      game.solidSpot(spot);
      const forMe = o.state === 'air' && o.labTo === W;
      const forOther = o.state === 'air' && o.labTo && o.labTo !== W && o.labTo.downT <= 0;
      if (o.state === 'held' || (grab && (grab.downT > 0 || !game.ALL.includes(grab)))) grab = null;
      const chase = LAB.dpad ? grab === W : chaserFor(spot) === W;   // with orders on, only the one told to (D-pad up)
      if (forMe || (o.state !== 'held' && !forOther && chase)) { target = spot; arrive = 0.1; fetching = true; }
      else {
        // get open: spread out to the sides of whoever has it (or you), so the team fans out around the demon,
        // and move up when the demon is out of shooting range
        const anchor = o.state === 'held' && order !== 'regroup' ? o.holder.pos : you.pos;
        const others = game.ALL.filter(w => w !== you && !(o.state === 'held' && o.holder === w));
        const i = Math.max(0, others.indexOf(W)), n = others.length;
        let cx = anchor.x, cz = anchor.z, base;
        if (!live && order === 'surround') {   // no demon to surround (waiting for Start, no dummy): the formation goes round you
          const team = game.ALL.filter((w) => w !== you), n = team.length, i2 = Math.max(0, team.indexOf(W)), r = 3 + get('formDist', 2.5);
          const a2 = (form && form.ang || 0) + (i2 + 1) * Math.PI * 2 / (n + 1);
          target = keepIn(slot.set(you.pos.x + Math.cos(a2) * r, 0, you.pos.z + Math.sin(a2) * r)); arrive = 0.5; run = hd(W.pos, slot) > 5;
          W.faceTarget = you.pos;
        } else if (!live) {   // no demon: follow you like the buddy does, walking up only once you've got away, and keep apart
          const d = hd(W.pos, you.pos);
          if (d > S * 1.3 || (ai.closing && d > S * 0.75)) { ai.closing = true; target = you.pos; arrive = S * 0.7; run = d > S * 2; }
          else ai.closing = false;
          for (const w of game.ALL) { if (w === W) continue; const dx = W.pos.x - w.pos.x, dz = W.pos.z - w.pos.z, dd = Math.hypot(dx, dz); if (dd < 2.2 && dd > 0.01) { target = away.set(W.pos.x + dx / dd * 1.5, 0, W.pos.z + dz / dd * 1.5); arrive = 0.2; run = false; break; } }
          W.faceTarget = you.pos;
        } else {
          const tx = D.pos.x - anchor.x, tz = D.pos.z - anchor.z, td = Math.hypot(tx, tz) || 1, R = get('shotRange', 16);
          base = Math.atan2(tz, tx);
          const up = order === 'attack' ? Math.max(0, td - R * 0.45) * 0.8 : order === 'hold' ? -4 : order === 'regroup' ? 0 : Math.max(0, td - R * 0.75) * 0.6; cx += tx / td * up; cz += tz / td * up;
          // left and right of the line to the demon, alternating, the later ones a little further back
          const side = i % 2 ? -1 : 1, row = Math.floor(i / 2), ang = base + side * (Math.PI / 2 + row * 0.55);
          slot.set(cx + Math.cos(ang) * S, 0, cz + Math.sin(ang) * S);
          if (order === 'surround') {   // Formation: where Surround puts everyone, measured from the demon and your side of it
            const { k: i, n, yours } = formSpot(W, D, you), ring = K + get('formDist', 2.5), f = formPick;
            const side = i % 2 ? -1 : 1, row = Math.floor(i / 2) + 1, half = Math.max(1, Math.ceil(n / 2));
            if (f === 3) {   // WALL: a line across between the demon and you, you in the middle
              const gap = get('formGap', 2.6), px = -Math.sin(yours), pz = Math.cos(yours);
              slot.set(D.pos.x + Math.cos(yours) * ring + px * side * row * gap, 0, D.pos.z + Math.sin(yours) * ring + pz * side * row * gap);
            } else {
              const a2 = f === 1 ? yours + side * row * (Math.PI / 2) / half   // ARC: a half circle on your side
                : f === 2 ? yours + side * (Math.PI * 0.62 + (row - 1) * 0.32)   // PINCER: two groups, either side of it
                : yours + (i + 1) * Math.PI * 2 / (n + 1);   // RING: all the way round, evenly
              slot.set(D.pos.x + Math.cos(a2) * ring, 0, D.pos.z + Math.sin(a2) * ring);
            }
          }
          const sd = game.demonNearest(slot); if (sd.d < K + 2) { const ax = slot.x - sd.x, az = slot.z - sd.z, ad = Math.hypot(ax, az) || 1; slot.x += ax / ad * (K + 2 - sd.d); slot.z += az / ad * (K + 2 - sd.d); }
          keepIn(slot);
          // the spot follows the swaying demon smoothly, and a teammate only sets off once it's clearly away from it and
          // settles once it's clearly there, so it doesn't shuffle on the spot
          if (!ai.slot) ai.slot = slot.clone(); else ai.slot.lerp(slot, 1 - Math.exp(-dt / 0.35));
          const sd2 = hd(W.pos, ai.slot); if (sd2 > 1.6) ai.moving = true; else if (sd2 < 0.6) ai.moving = false;
          if (ai.moving) { target = ai.slot; arrive = 0.5; run = sd2 > 5; }
          W.faceTarget = o.p;
        }
      }
    }
    return steer(W, ai, inp, target, arrive, run, fetching, live, K, dt);
  }

  // ---- moving: one blend of where it wants to go and what it keeps away from, smoothed, so it glides instead of
  // flipping between rules. Courage sets how close it lets danger come.
  function steer(W, ai, inp, target, arrive, run, fetching, live, K, dt) {
    let vx = 0, vz = 0, dist = 0, flee = 0;
    if (target) { const dx = target.x - W.pos.x, dz = target.z - W.pos.z; dist = Math.hypot(dx, dz);
      if (dist > arrive) { const k = Math.min(1, (dist - arrive) / 0.8); vx = dx / dist * k; vz = dz / dist * k; } }
    const sx = vx, sz = vz, brave = get('courage', 0.5), scare = 1.5 - brave;
    let px = 0, pz = 0;   // everything pushing it away
    if (live) {   // the centipede's body: a push that grows the closer it gets
      const reach = K * (1.3 - 0.6 * brave) + 1.5;
      for (const q of game.demonParts()) {
        const ax = W.pos.x - q.x, az = W.pos.z - q.z, c = Math.hypot(ax, az) || 1, d = c - q.r;
        if (d < reach) { const w = Math.pow(1 - Math.max(0, d) / reach, 2) * (fetching ? 0.7 : 2.4); px += ax / c * w; pz += az / c * w; }
      }
    }
    for (const V of game.venoms) {   // spit on its way down: get out from under where it lands
      if (V.alive) { const y0 = V.g.position.y, vy = V.v.y, t = (vy + Math.sqrt(Math.max(0, vy * vy + 36 * y0))) / 18;
        if (t < 1.2) { const lx = V.g.position.x + V.v.x * t, lz = V.g.position.z + V.v.z * t, ax = W.pos.x - lx, az = W.pos.z - lz, c = Math.hypot(ax, az) || 0.01, r = 2.6 * (V.r || 1);
          if (c < r) { const w = (1 - c / r) * 3 * scare; px += ax / c * w; pz += az / c * w; flee = Math.max(flee, w); } } }
      const P = V.puddle; if (P && P.visible && (V.labHot > 0 || P.material.opacity > 0.35)) {   // puddles: step out
        const ax = W.pos.x - P.position.x, az = W.pos.z - P.position.z, c = Math.hypot(ax, az) || 0.01, r = 0.45 * P.scale.x + 0.7;
        if (c < r + 0.8) { const w = Math.min(1, (r + 0.8 - c) / 0.8) * 2.2 * scare; px += ax / c * w; pz += az / c * w; flee = Math.max(flee, w); } }
    }
    const F = game.labFlame;   // the fire breath: out of the cone, sideways
    if (F) { const rx = W.pos.x - F.x, rz = W.pos.z - F.z, along = rx * F.fx + rz * F.fz, side = rx * F.fz - rz * F.fx;
      if (along > -0.5 && along < F.reach + 2) { const half = Math.max(0, along) * Math.tan(F.wide * 0.9 + 0.15) + 1.2;
        if (Math.abs(side) < half) { const s2 = side >= 0 ? 1 : -1, w = (1 - Math.abs(side) / half) * 3.5 * scare; px += F.fz * s2 * w; pz += -F.fx * s2 * w; flee = Math.max(flee, w); } } }
    for (const w2 of game.ALL) {   // and a little room from teammates
      if (w2 === W) continue; const ax = W.pos.x - w2.pos.x, az = W.pos.z - w2.pos.z, c = Math.hypot(ax, az);
      if (c < 2.4 && c > 0.01) { const w = (1 - c / 2.4) * 1.1; px += ax / c * w; pz += az / c * w; }
    }
    // if danger is straight in the way, slide around it rather than stopping dead in front of it
    const pm = Math.hypot(px, pz), sm = Math.hypot(sx, sz);
    if (pm > 0.2 && sm > 0.2 && (sx * px + sz * pz) / (pm * sm) < -0.5) {
      if (!ai.round) ai.round = (sx * pz - sz * px) > 0 ? 1 : -1;   // pick a side once and keep it
      vx += -sz * ai.round * 0.9; vz += sx * ai.round * 0.9;
    } else ai.round = 0;
    vx += px; vz += pz;
    // stuck: pushing but going nowhere for half a second, so step sideways for a moment
    const want = Math.hypot(vx, vz), speed = Math.hypot(W.vel.x, W.vel.z);
    if (want > 0.5 && speed < 0.6 && W.grounded && !W.charging) ai.stuckT = (ai.stuckT || 0) + dt; else ai.stuckT = Math.max(0, (ai.stuckT || 0) - dt * 2);
    if (ai.stuckT > 0.5) { ai.sideT = 0.7; ai.side = Math.random() < 0.5 ? 1 : -1; ai.stuckT = 0; }
    if (ai.sideT > 0) { ai.sideT -= dt; const m = want || 1, ox = vx, oz = vz; vx += -oz / m * ai.side * 1.2; vz += ox / m * ai.side * 1.2; }
    let m = Math.hypot(vx, vz); if (m > 1) { vx /= m; vz /= m; m = 1; }
    // smoothed: quick when it's going for the Solid, gentler otherwise
    const k = 1 - Math.exp(-dt * (fetching ? 22 : 9)); ai.vx = (ai.vx || 0) + (vx - (ai.vx || 0)) * k; ai.vz = (ai.vz || 0) + (vz - (ai.vz || 0)) * k;
    if (Math.hypot(ai.vx, ai.vz) > 0.08) { inp.ix = ai.vx; inp.iz = ai.vz; }
    inp.run = (run && dist > 3) || flee > 1;
    return inp;
  }

  // pass magnet: a pass (helped, a teammate's, or any throw aimed at a teammate) bends toward whoever it's for and arrives as it comes down.
  // Strength 5 locks on. Height also fixes how high it arrives (chest height). Any throw: a plain throw that comes
  // down near a teammate counts as a pass to them too.
  const mg = (k, d) => LAB.get('party.' + k) ?? d;
  // a throw aimed at a teammate is a pass to them, whatever button threw it: worked out once, from the way it was
  // thrown, the teammate nearest its line (within about 25 degrees), nearer ones first
  function aimedAt(o) {
    if (o.labAim !== undefined) return o.labAim;
    o.labAim = null;
    const W0 = o.last, sp = Math.hypot(o.v.x, o.v.z); if (!W0 || sp < 0.5) return null;
    const ux = o.v.x / sp, uz = o.v.z / sp; let bs = -1;
    for (const W of game.ALL) {
      if (W === W0 || W.team !== W0.team || W.downT > 0 || W.capT > 0) continue;
      const dx = W.pos.x - o.p.x, dz = W.pos.z - o.p.z, d = Math.hypot(dx, dz); if (d < 1.5 || d > 45) continue;
      const cos = (dx * ux + dz * uz) / d; if (cos < 0.9) continue;
      const sc = cos - d * 0.004; if (sc > bs) { bs = sc; o.labAim = W; }
    }
    return o.labAim;
  }
  function magnetTarget(o) {
    if (o.labTo) return o.labTo;
    const a = aimedAt(o); if (a) return a;
    if (!mg('magnetAll', 0) || !o.last || o.touched) return null;
    const g = 24 * game.solid.grav, vy = o.v.y, t = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * Math.max(0, o.p.y - 0.6)))) / g;
    const lx = o.p.x + o.v.x * t, lz = o.p.z + o.v.z * t, R = mg('magnetRange', 6);
    let best = null, bd = R;
    for (const W of game.ALL) if (W !== o.last && W.team === o.last.team && W.downT <= 0) { const d = Math.hypot(W.pos.x - lx, W.pos.z - lz); if (d < bd) { bd = d; best = W; } }
    return best;
  }
  function magnet(dt, v) {
    const o = game.orb;
    if (o.state !== 'air' || o.touched || o.labMadThrow) return;   // Madden passes too: the magnet finishes what the pass started (not a mad throw: Madness)
    if (o.labShotAt || o.labShot || o.labSuper) return;   // a shot at the centipede (R1, lock-on, straight or super shot) is never a pass
    const m = magnetTarget(o); if (!m || m.downT > 0 || !game.ALL.includes(m)) return;
    const g = 24 * game.solid.grav, h = o.p.y - (m.y + 0.6), vy = o.v.y;
    const t = Math.max(0.12, (vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * h))) / g);
    const wx = (m.pos.x + m.vel.x * t * 0.6 - o.p.x) / t, wz = (m.pos.z + m.vel.z * t * 0.6 - o.p.z) / t, k = v >= 5 ? 1 : Math.min(1, v * 5 * dt);
    if (!o.labCurve) { o.v.x += (wx - o.v.x) * k; o.v.z += (wz - o.v.z) * k; }   // a curve steers itself onto the catcher (Throws); the magnet only fixes its height
    if (mg('magnetUp', 0) && vy < 0) { const want = (0.5 * g * t * t - h) / t; o.v.y += (want - o.v.y) * k; }   // on the way down, arrive at chest height
  }

  return [
    { id: 'aim', label: 'Pass help', help: 'A standing throw goes to the teammate you face, leading them', min: 0, max: 3, step: 1, value: 0, dice: false,
      fmt: (x) => ['OFF', 'A LITTLE', 'LOTS', 'ANY WAY'][x], apply: (x) => { MOD.passCone = CONES[x]; } },
    { id: 'passSpeed', label: 'Pass speed', help: 'Helped passes fly flatter and faster', min: 0.5, max: 2.5, step: 0.1, value: 1, apply: (x) => { MOD.passSpeed = x; } },
    { id: 'magnet', label: 'Pass magnet', help: 'Passes bend toward whoever they are for, so they arrive. 5 locks on: it always reaches them', min: 0, max: 5, step: 0.1, value: 0, dice: false, frame: magnet,
      fmt: (x) => (!x ? 'OFF' : x >= 5 ? 'LOCK ON' : Math.round(x * 100) + '%') },
    { id: 'magnetUp', label: 'Magnet height', help: 'The magnet also fixes how high it comes in, so it arrives at chest height instead of over their head or at their feet', kind: 'onoff', value: 0, dice: false },
    { id: 'magnetAll', label: 'Magnet any throw', help: 'Not just passes: any throw that comes down near a teammate bends to them', kind: 'onoff', value: 0, dice: false },
    { id: 'magnetRange', label: 'Magnet reach', help: 'With Magnet any throw: how near a teammate it has to come down', min: 2, max: 20, step: 1, value: 6, dice: false, fmt: (x) => x + ' M' },
    { id: 'autoCatch', label: 'Auto catch', help: 'You catch the Solid without pressing anything', kind: 'onoff', value: 0, dice: false, apply: (x) => { MOD.autoCatch = x; } },
    { id: 'switch', label: 'Switch to', help: (x) => ['You always play the same wizard', 'You take over whoever you pass to, as soon as you pass (needs Pass help)',
      'Both: you take over whoever you pass to, and whoever gets the Solid', 'You take over a teammate only once they have the Solid'][x],
      min: 0, max: 3, step: 1, value: 0, dice: false, fmt: (x) => ['OFF', 'WHO YOU PASS TO', 'BOTH', 'WHOEVER HAS IT'][x],
      apply: (x) => { if (!x && mark) mark.visible = false; }, frame: marker },
    { id: 'pick', label: 'Change player', help: 'Triangle (when you are not holding the Solid) takes over the teammate your stick points at, or with the stick let go, the one nearest the Solid. Off: Triangle sets the buddy to follow, stay or wander',
      kind: 'onoff', value: 0, dice: false, frame: (dt) => { if (!LAB.get('party.switch')) marker(dt, 1); }, apply: (x) => { if (!x && mark && !LAB.get('party.switch')) mark.visible = false; } },
    { id: 'formation', label: 'Formation', help: 'The shape a tap of D-pad left (Surround) gives; hold left for the others. RING: all the way round the demon. ARC: a half circle on your side. PINCER: two groups, one either side. WALL: a line across between the demon and you', min: 0, max: 3, step: 1, value: 0, dice: false, fmt: (x) => ['RING', 'ARC', 'PINCER', 'WALL'][x] },
    { id: 'holdMenu', label: 'Hold for formations', help: 'How long you hold D-pad left before the formations come up on the D-pad (up ARC, right PINCER, down WALL, left cancels)', min: 0.15, max: 1, step: 0.05, value: 0.3, dice: false, fmt: (x) => x.toFixed(2) + ' S' },
    { id: 'padMap', label: 'D-pad map', help: 'Bottom right, where the Solid ring is on the left: what each D-pad direction gives right now', kind: 'onoff', value: 1, dice: false },
    { id: 'padMapSize', label: 'D-pad map size', help: 'How big the D-pad map\'s words are', min: 7, max: 16, step: 0.5, value: 10, dice: false, fmt: (x) => x + ' PX' },
    { id: 'padMapOp', label: 'D-pad map strength', help: 'How solid the D-pad map is', min: 0.2, max: 1, step: 0.05, value: 0.85, dice: false, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'formDist', label: 'Formation distance', help: 'How far from the demon they stand, past the Keep away distance', min: 0, max: 12, step: 0.5, value: 2.5, dice: false, fmt: (x) => x.toFixed(1) + ' M' },
    { id: 'formGap', label: 'Wall gap', help: 'How far apart they stand in a WALL', min: 1.2, max: 6, step: 0.2, value: 2.6, dice: false, fmt: (x) => x.toFixed(1) + ' M' },
    { id: 'orders', label: 'Team orders', help: 'D-pad while playing: up attack (or, with the Solid loose, the nearest teammate grabs it), down fall back, left surround, right group up (again: as you were). Nobody chases a loose Solid unless told. Start opens the Lab, Select + left or right flips presets',
      kind: 'onoff', value: 0, dice: false, setting: true, apply: orders },   // a setting: presets and Reset leave it alone
    { id: 'wizards', label: 'Extra wizards', help: 'Green, purple and gold join your team', min: 0, max: 3, step: 1, value: 0, dice: false, apply: crew },
    { id: 'team', label: 'Team brain', help: 'Your buddy plays like the extra wizards: spreads out, gets open, passes to whoever is free (always on with extra wizards)', kind: 'onoff', value: 0, dice: false, apply: sync },
    { id: 'spacing', label: 'Spacing', help: 'How far apart teammates spread', min: 4, max: 18, step: 1, value: 9 },
    { id: 'keepAway', label: 'Keep away', help: 'How close they let the demon come before backing off', min: 1, max: 10, step: 0.5, value: 4 },
    { id: 'courage', label: 'Courage', help: 'How close teammates let danger come: the centipede, its spit, puddles and fire breath', min: 0, max: 1, step: 0.1, value: 0.5, dice: true, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'shoot', label: 'Shoot or pass', help: '0 always passes, 1 shoots whenever the demon is in range', min: 0, max: 1, step: 0.05, value: 0.5 },
    { id: 'shotRange', label: 'Shot range', help: 'How near the demon has to be before they shoot', min: 6, max: 28, step: 1, value: 16 },
    { id: 'accuracy', label: 'Accuracy', help: 'How true their passes and shots fly', min: 0, max: 1, step: 0.05, value: 0.7 },
    { id: 'think', label: 'Think time', help: 'Seconds they hold the Solid before throwing', min: 0.1, max: 2.5, step: 0.1, value: 0.6 },
    { id: 'toYou', label: 'Pass to you', help: 'How much they prefer passing to the wizard you control', min: 0, max: 1, step: 0.1, value: 0.7 },
    ...WHO.flatMap(([k, name, W]) => STATS.map(([id, label, f, help]) => ({ id: 'stats.' + k + '.' + id, label, help: name + ' wizard: ' + help.toLowerCase(),
      min: 0.5, max: 2, step: 0.1, value: 1, fmt: (x) => '×' + x.toFixed(1), apply: (x) => { const w = W(); if (w) put(w, f, x); } })))
  ];
});
