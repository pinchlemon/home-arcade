// Phosphor: Dream, ported line by line from phosphor_dream.p8 (the PICO-8 cart, kept next to this file).
// Runs on pico.js. Lua's 1-based tables stay 1-based here (a null at [0]); "_ENV" blocks became object fields.
// open water. something circles the boat.
// arrows: paddle / lean away · z: hold+release to cast, hook, yank · x: sonar, hold to reel
// catch your quota before the clock runs out

const rb = [null, 8, 9, 10, 11, 12, 14];
// per fish kind: 1 green 2 blue 3 pink 4 yellow 5 purple (electric)
const chc = [null, 11, 12, 14, 10, 2];
const rates = [null, 0.13, 0.068, 0.062, 0.12, 0.1];
const spins = [null, 1.6, 1.05, 1.2, 1.4, 2.4];
const pts = [null, 50, 250, 300, 150, 350];
// waves: which fish swim : which ones you must catch
const waves = [null, '1:11', '14:4', '14:44', '124:2', '124:24', '1234:3', '12345:5', '12345:345', '12345:2345'];
const hints = [null, '', '', '', 'blue teleports. tap z just|after it reappears.', '', 'pink splits in two|at half strength.', 'purple can charge a shock.|line crackling? let go.'];
const pc = [null, 11, 12, 8, 14, 9, 10];
const dt = 1 / 30;
// walkthrough steps (waves 1-2, first time): the game pauses on each until z or x
const tuts = [null, 'fish hide in the dark.|press x to ping sonar.', 'paddle toward a marker.|hold z to aim, release to cast.', 'a bite!|press z to hook it.',
  'lean away from the fish|and hold x to reel.', 'the line is too tight!|let go of x to ease it.', 'catch the colors shown top left|before the timer runs out.',
  'yellow thrashes in a rhythm.|watch for the ! above it.', 'the ! means a thrash is coming.|let go of x.', "it's thrashing!|press z now to yank."];

let k, fish, stars, parts, rings, echoes, ripples, pups, best, hz, tst, it, rod;
let lvl, gh, hn, busy, score, ot, shake, hs, bant, tt, state, cmb = 0;
let ws = '', need = '', hint = '', tut = false, seenSteps = {}, ct = null, ctm = 0, timer = 0, ban = '';
let f2 = null, sonar = null, zp = false, xp = false, zh = false, xh = false, camx = 0, camy = 0, hd = null;
let rl = false, heaved = null, rtx = 0, rty = 0, kx0 = 0, ky0 = 0, hx0 = 0, hy0 = 0, away = false, acc = 12, rg = false, hv = 0;
let e1, e2, g1, g2;

const numify = v => (v !== '' && !isNaN(+v) ? +v : v);
function rbow(i) { return rb[M(flr(i), 6) + 1]; }
function dist(dx, dy) { const a = dx / 32, b = dy / 32; return sqrt(a * a + b * b) * 32; }
// distance and heading from b to a
function dd(a, b) { const x = a.x - b.x, y = a.y - b.y; return [dist(x, y), atan2(x, y)]; }
function bl(n) { return M(flr(tt * n), 2) === 0; }
// world to screen, lifted by z
function I(x, y, z) { return [x - y - camx, (x + y) / 2 - camy - (z || 0)]; }
function P(c, x, y, z) { color(c); const p = I(x, y, z); pset(p[0], p[1]); }
// a point on a flat ring around x,y on the screen
function E(x, y, a, r, c) { pset(x + cos(a) * r, y + sin(a) * r / 2, c); }
// r along heading a from x,y
function pol(x, y, a, r) { return [x + cos(a) * r, y + sin(a) * r]; }
function far(x, y) { return Math.max(abs(x - 64), abs(y - 64)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function wrapa(a) { return M(a + 0.5, 1) - 0.5; }
// "k=v,k=v" into table t
function T(s, t) { for (const p of s.split(',')) { const [a, b] = p.split('='); t[a] = numify(b); } return t; }
function stick() {
  const b = btn();
  const sx = ((b >> 1) & 1) - (b & 1), sy = ((b >> 3) & 1) - ((b >> 2) & 1);
  let ax = sy + sx / 2, ay = sy - sx / 2;
  const l = dist(ax, ay);
  if (l > 0) { ax /= l; ay /= l; }
  return [ax, ay, l];
}
function S(z, wx, wy) { return [kx0 + wx - wy, ky0 + (wx + wy) / 2 - z]; }

function _init() {
  // kayak hull: 32 headings drawn into the sprite sheet once
  for (let q = 0; q <= 31; q++) {
    const ca = cos(q / 32), sa = sin(q / 32), ox = q % 5 * 24, oy = flr(q / 5) * 16;
    for (let v = -7; v <= 7; v++) for (let u = -11; u <= 11; u++) {
      const wx = v + u / 2, wy = v - u / 2;
      const lx = abs(wx * ca + wy * sa), ly = abs(wy * ca - wx * sa);
      const t = lx / 7;
      if (ly <= 1.25 * (1 - t * t) + 0.4) sset(ox + 12 + u, oy + 8 + v, lx < 0.9 && ly < 0.6 ? 5 : 6);
    }
  }
  k = T('x=0,y=0,vx=0,vy=0,a=0.1,stroke=0,st=0', { ez: [null, 9, 9] });
  fish = []; stars = []; parts = []; rings = []; echoes = []; ripples = []; pups = [];
  cartdata('phosphor_dream_3'); best = dget(0); hz = dget(1);
  menuitem(1, 'replay hints', () => { hz = 0; dset(1, 0); });
  tst = dget(2) > 0; testmenu();
  // item timers 2-5, sonar cooldown 6, stun 7, shock flash 8
  it = [null, 0, 0, 0, 0, 0, 0, 0, 0];
  rod = T('s=idle,tm=0,yt=0,x=0,y=0,ra=0,up=0', {});
  lvl = 1; gh = 0; hn = 0; busy = 0; score = 0; ot = 0; shake = 0; hs = 0; bant = 0; tt = 0; state = 'title';
  maintain();
  music(4, 0, 7);
}

// test mode: every fish swims in every wave
function testmenu() {
  menuitem(2, 'test mode: ' + (tst ? 'on' : 'off'), () => {
    tst = !tst; dset(2, tst ? 1 : 0); testmenu();
    if (tst) { ws = '12345'; need = '12345'; }
    return true;
  });
}

function start_level() {
  [ws, need] = waves[Math.min(lvl, 9)].split(':');
  hint = hints[lvl] || ''; hn = lvl > hz ? 6 : 0; tut = lvl < 3 && lvl > hz; seenSteps = {}; ct = null;
  hz = Math.max(hz, lvl); dset(1, hz);
  if (lvl > 9) { need = ''; for (let i = 1; i <= Math.min(lvl - 6, 7); i++) need += rnd([2, 3, 4, 5]); }
  if (tst) { ws = '12345'; need = '12345'; }
  timer = 75; state = 'play'; bant = 2.5; ban = tst ? 'test mode' : 'wave ' + lvl;
  fish = []; pups = []; echoes = []; rod.s = 'idle'; rod.f = null; f2 = null;
  for (let i = 1; i <= 5 + Math.min(lvl, 4); i++) add(fish, newfish({}));
  coach(1);
}

// freeze on a walkthrough step: steps 1-6 belong to wave 1, 7-9 to wave 2
function coach(n) {
  if (tut && !seenSteps[n] && (n < 7) === (lvl < 2)) { seenSteps[n] = 1; ct = tuts[n].split('|'); ctm = 0.6; }
}

function newfish(f) {
  for (let i = 1; i <= 12; i++) {
    [f.x, f.y] = pol(k.x, k.y, rnd(), 35 + rnd(75));
    let ok = true;
    for (const g of fish) if (g !== f && dd(g, f)[0] < 36) ok = false;
    if (ok) break;
  }
  f.tx = f.x; f.ty = f.y;
  // lean toward what the wave still needs
  f.kind = rnd(digits(need.length > 0 && rnd() < 0.5 ? need : ws));
  // always one green about (it's the only way to win back time), and from wave 6 only that one
  let g = false;
  for (const o of fish) if (o !== f && o.s !== 'gone' && o.kind === 1) g = true;
  if (!g) f.kind = 1; else if (f.kind === 1 && lvl > 5) f.kind = rnd(digits(ws.substring(1)));
  f.s = 'wander'; f.seen = 0; f.seed = rnd(6); f.d = null;
  return f;
}

function maintain() {
  for (const f of fish) if (f.s === 'wander' && dd(f, k)[0] > 170) newfish(f);
  for (const s of stars.slice()) if (Math.max(abs(s.x - k.x), abs(s.y - k.y)) > 110) del(stars, s);
  while (stars.length < 46) add(stars, { x: k.x + rnd(200) - 100, y: k.y + rnd(200) - 100, ph: rnd(), sp: 0.3 + rnd() });
  // keep numbers small: slide the whole world back around the boat
  if (Math.max(abs(k.x), abs(k.y)) > 900) {
    const sx = k.x, sy = k.y;
    for (const l of [fish, stars, parts, rings, echoes, ripples, pups, [k, rod, sonar]]) for (const o of l) if (o) { o.x -= sx; o.y -= sy; }
    for (const f of fish) { f.tx -= sx; f.ty -= sy; }
  }
}

function ripple(m, x, y) { if (ripples.length < 24) add(ripples, { x, y, r: 1, m }); }
function wake(r, m) { ripple(m, ...pol(k.x, k.y, k.a, -r)); }
function part(x, y, z, vx, vy, vz, life, c, red) { add(parts, { x, y, z, vx, vy, vz, life, c, red }); }

function burst(o, big) {
  const x = o.x, y = o.y;
  add(rings, { x, y, age: 0, big });
  const n = big ? 20 : 10, v = big ? 30 : 18;
  for (let i = 1; i <= n; i++) {
    const a = i / n + rnd(0.04), s = v * (0.55 + rnd(0.6));
    part(x, y, 2, cos(a) * s, sin(a) * s, v * (0.4 + rnd()), big ? 1 : 0.7, i);
  }
}

function spark(x, y, n, red) { for (let i = 1; i <= n; i++) part(x, y, 3, rnd(40) - 20, rnd(40) - 20, 10 + rnd(20), 0.6, i, red); }

// ------------------------------------------------------------------ update

function _update() {
  if (hs > 0) { hs -= 1; return; }
  tt = M(tt + dt, 960);
  zp = btn(4) && !zh; xp = btn(5) && !xh; zh = btn(4); xh = btn(5);
  busy = max(busy - dt); bant = max(bant - dt); hn = max(hn - dt);
  // a walkthrough step holds everything until its button
  if (ct) {
    ctm -= dt;
    if (ctm <= 0 && (zp || xp)) ct = null;
    return;
  }
  if (state !== 'play') {
    ot -= dt;
    if (ot <= 0) {
      if (state === 'clear') { lvl += 1; start_level(); }
      else if (zp) { lvl = 1; score = 0; cmb = 0; gh = 0; sfx(15); start_level(); }
    }
    return;
  }
  timer -= dt;
  if (timer < 10 && flr(timer) < flr(timer + dt)) sfx(18);
  if (timer <= 0 && rod.s !== 'hooked') {
    state = 'over'; ot = 1.5; timer = 0; sfx(19); music(4, 500, 7);
    best = Math.max(best, score); dset(0, best);
    return;
  }
  // power-ups drift on the water
  const s0 = it[7];
  if (zp || xp) it[7] -= 0.1;
  for (let i = 2; i <= 8; i++) it[i] = max(it[i] - dt);
  if (s0 > 0 && it[7] <= 0 && rod.s === 'hooked' && !tut) music(0, 0, 7);
  for (const p of pups.slice()) {
    p.life -= dt;
    if (dd(p, k)[0] < 9) {
      del(pups, p); burst(p); fx(17, 1); bant = 1.5;
      ban = [null, '+20 sec', 'steel line', 'power reel', 'lure', 'glow', 'golden hook'][p.pk];
      if (p.pk === 1) timer += 20; else if (p.pk === 6) gh = 2; else it[p.pk] = 15;
    } else if (p.life <= 0) del(pups, p);
  }
  {
    // rod in hand: he can only lean and brace
    const [ax, ay, l] = stick();
    k.pad = l > 0 && rod.s === 'idle';
    const p = k.pad ? 50 : 22;
    k.vx += ax * p * dt; k.vy += ay * p * dt;
    if (k.pad) { k.stroke += 0.03; k.st += dt; if (k.st > 0.55) { k.st = 0; sfx(12); } }
    k.vx *= 0.963; k.vy *= 0.963;
    const sp = dist(k.vx, k.vy);
    if (sp > 32) { k.vx *= 32 / sp; k.vy *= 32 / sp; }
    k.x += k.vx * dt; k.y += k.vy * dt;
    // heading: toward a hooked thing while it tows you, else the way you're going
    if (rod.s === 'hooked') { const h = dd(rod.f, k)[1]; k.a += wrapa(h - k.a) * 0.1; }
    else if (sp > 2) k.a += wrapa(atan2(k.vx, k.vy) - k.a) / 6;
    k.a = M(k.a, 1);
    if (sp > 9 && rnd(6) < 1) wake(7, 6);
  }

  // sonar
  if (xp && it[6] <= 0 && rod.s !== 'hooked') { sonar = { x: k.x, y: k.y, r: 0 }; it[6] = 1.6; sfx(0); }
  if (sonar) {
    sonar.r += 3.333;
    for (const f of fish) {
      if (f.s !== 'gone' && f.sh !== sonar && dd(f, sonar)[0] <= sonar.r) {
        f.sh = sonar; f.seen = 0.7;
        del(echoes, f.e); f.e = add(echoes, { x: f.x, y: f.y, life: 4.5, seed: rnd(6), c: chc[f.kind] });
        sfx(1);
      }
    }
    if (sonar.r > 115) { sonar = null; coach(2); }
  }

  for (const f of fish.slice()) upd_fish(f);
  upd_rod();

  for (const e of echoes.slice()) { e.life -= dt; if (e.life <= 0) del(echoes, e); }
  for (const r of ripples.slice()) { r.r += 0.2333; if (r.r > r.m) del(ripples, r); }
  for (const r of rings.slice()) { r.age += dt; if (r.age > (r.big ? 1.4 : 0.9)) del(rings, r); }
  for (const p of parts.slice()) {
    p.life -= dt;
    if (p.life <= 0) del(parts, p);
    else {
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= 3.667;
      p.vx *= 0.97; p.vy *= 0.97;
      if (p.z < 0) { p.z = 0; p.vz *= -0.3; }
    }
  }
  shake = max(shake - dt);
  maintain();
  // the wave only ends once nothing is left on the line
  if (need.length === 0 && rod.s !== 'hooked') {
    score += flr(timer) * 10;
    state = 'clear'; ot = 3; ban = 'wave clear'; bant = 3;
  }
}

function upd_fish(f) {
  f.seen = Math.max(f.seen - dt, it[5] > 0 ? 0.5 : 0);
  if (f.s === 'gone') { f.rs -= dt; if (f.rs <= 0) newfish(f); }
  else if (f.s === 'wander') { if (seek(f, f.tx, f.ty, 5, 2) < 2) [f.tx, f.ty] = pol(f.x, f.y, rnd(), 8 + rnd(20)); }
  else if (f.s === 'approach') seek(f, rod.x, rod.y, it[4] > 0 ? 40 : 7, 1);
  else if (f.s === 'flee') { f.x += f.vx * dt; f.y += f.vy * dt; f.ft -= dt; if (f.ft <= 0) { f.s = 'wander'; f.tx = f.x; f.ty = f.y; } }
  else if (f.d) orbit(f);
}

// swim toward x,y at speed s unless within m
function seek(f, x, y, s, m) {
  const dx = x - f.x, dy = y - f.y;
  const d = dist(dx, dy);
  if (d >= m) { s = Math.min(d, s * dt); f.x += dx / d * s; f.y += dy / d * s; }
  return d;
}

function flee(f) {
  const a = dd(f, k)[1];
  f.s = 'flee'; f.ft = 1.2; [f.vx, f.vy] = pol(0, 0, a + rnd(0.2) - 0.1, 35);
}

function upd_rod() {
  const r = rod;
  r.tm += dt; r.yt = max(r.yt - dt);
  if (r.s !== 'idle') { r.up = Math.min(1, r.up + 0.15); const h = dd(r, k)[1]; r.ra += wrapa(h - r.ra) * 0.25; }
  else r.up = 0;
  if (r.s === 'idle') {
    if (zp) r.ch = 0;
    if (r.ch != null && btn(4)) r.ch = Math.min(1, r.ch + 0.0367);
    else if (r.ch != null) {
      const rr = 12 + r.ch * 30; r.ch = null;
      r.tm = 0; r.s = 'cast'; sfx(2);
      [r.x, r.y] = pol(k.x, k.y, k.a, rr);
    }
  } else if (r.s === 'cast') {
    if (r.tm >= 0.5) {
      ripple(9, r.x, r.y);
      // the nearest fish comes to it
      let bd = 99; const rad = it[4] > 0 ? 80 : 36;
      r.f = null;
      for (const g of fish) {
        const u = g.x - r.x, v = g.y - r.y;
        const d = dist(u - v, (u + v) / 2);
        const m = d - (g.e && g.e.life > 0 ? 30 : 0);
        if (g.s === 'wander' && d < rad && m < bd) { r.f = g; bd = m; }
      }
      if (r.f) {
        r.s = 'wait'; r.tm = 0; r.nib = -1; r.f.s = 'approach';
        r.bite = it[4] > 0 ? 0.2 : 1 + rnd(3.5); r.nibs = [];
        for (let i = 1; i <= flr(rnd(3.2)); i++) add(r.nibs, 0.6 + rnd(r.bite - 0.6));
      } else { r.s = 'empty'; r.tm = 0; }
    }
  } else if (r.s === 'empty') {
    if (r.tm > 1.2) { r.s = 'idle'; sfx(14); }
  } else if (r.s === 'wait') {
    if (zp || dd(r, k)[0] > 60) { flee(r.f); r.s = 'idle'; sfx(14); }
    else {
      for (const n of r.nibs.slice()) if (r.tm >= n) { del(r.nibs, n); r.nib = r.tm; sfx(3); ripple(4, r.x, r.y); }
      if (r.tm >= r.bite && dd(r.f, r)[0] < 4) { r.s = 'bite'; r.tm = 0; sfx(4); ripple(12, r.x, r.y); ripple(7, r.x, r.y); coach(3); }
    }
  } else if (r.s === 'bite') {
    if (zp) hook(r.f);
    else if (r.tm > (tut ? 2 : 0.6)) { flee(r.f); r.s = 'idle'; sfx(14); }
  } else if (r.s === 'hooked') {
    fight(r.f);
    if (f2) fight(f2);
  }
}

function hook(f, two) {
  rod.s = 'hooked'; sonar = null; f.s = 'hooked';
  const [r, a] = dd(f, k);
  f.d = T('hp=1,ten=0,surge=0,warn=0,segs=12,rt=30,chg=1.2,yf=0,yb=0,ft=0,al=0,yw=0,tb=2.5,trl=0', { st: (f.kind > 3 ? 1.4 : 2.6) + rnd(1.5), a, r, v: rnd([-1, 1]) * 0.13 });
  burst(f);
  if (!two) {
    coach(f.kind === 4 ? 7 : 4);
    ban = 'hooked!'; bant = 1.2; shake = 0.3; fx(5, 1); if (!tut) music(0, 0, 7);
  }
}

// it circles you, changing its mind
function orbit(f) {
  const d = f.d, b = f.kind;
  d.chg -= dt;
  if (d.chg <= 0) {
    d.chg = 0.9 + rnd(1.6);
    d.v = rnd([-1, 1]) * (0.09 + rnd(0.14)) * spins[b];
    d.rt = 20 + rnd(22);
  }
  // blue blinks to the other side of the boat
  if (b === 2) {
    d.tb -= dt;
    if (!d.bw) {
      if (d.surge + d.warn > 0) d.tb = Math.max(d.tb, 1.6);
      // a short tell first, then the blink, then the window
      if (d.tb < 0.4) { d.bw = 1; d.warn = 0.4; d.st = Math.max(d.st, 3); fx(7, 1); }
    }
    if (d.tb <= 0) {
      d.tb = 2.8 + rnd(2); spark(f.x, f.y, 6); d.a += 0.5; d.bw = null;
      [f.x, f.y] = pol(k.x, k.y, d.a, d.r); fx(39, 1); spark(f.x, f.y, 6); d.yw = 0.4; d.yk = null;
    }
  }
  // pink spirals in and out, faster as it weakens
  if (b === 3) d.rt = 24 + sin(tt * 0.6) * 14;
  if (d.trl > 0) { d.trl -= dt; part(f.x + rnd(4) - 2, f.y + rnd(4) - 2, 3, 0, 0, 8, 0.35, 1, 2); }
  d.a += d.v * (d.surge > 0 ? 2.3 : 1) * (b === 3 ? 1.8 - d.hp : 1) * dt;
  d.r += (d.rt - d.r) / 15;
  const [tx, ty] = pol(k.x, k.y, d.a, d.r);
  f.x += (tx - f.x) * 0.2; f.y += (ty - f.y) * 0.2;
  if (f === rod.f) { rod.x = f.x; rod.y = f.y; }
}

// lean away and hold x together to drain it
function fight(f) {
  const d = f.d; if (!d) return;
  const e = mid(0, lvl - 2, 7), yel = f.kind > 3, b = f.kind;
  // a shock that lands while you hold x or press z stuns you
  if (d.zap && d.surge > 0 && it[7] <= 0 && (btn(5) || zp)) {
    it[7] = 5; shake = 0.6; fx(41, 1); spark(k.x, k.y, 16, true); ban = 'stunned!'; bant = 1.2;
    if (!tut) music(4, 0, 7);
  }
  const stn = it[7] > 0;
  let [ax, ay] = stick();
  if (stn) { ax = 0; ay = 0; }
  const dx = k.x - f.x, dy = k.y - f.y;
  const dl = Math.max(dist(dx, dy), 0.01);
  const awx = dx / dl, awy = dy / dl;
  const pull = ax * awx + ay * awy;
  const reel = btn(5) && !stn;
  const good = pull > 0.35;
  const reeling = good && reel;
  if (f === rod.f) rl = reeling;
  // warning, then the surge
  d.st -= dt;
  if (b > 1 && d.surge <= 0) {
    if (d.st <= 0) {
      d.surge = d.zap ? 0.5 : yel ? 0.8 : 0.85 + rnd(0.5);
      d.st = d.surge + (yel ? Math.max(0.9, (b === 5 ? 2.1 : 1.2) + (rnd(2) - 1) * e * 0.07) : 2 + rnd(2.4));
      d.warn = 0; d.yk = null; d.yw = (b === 2 || d.zap) ? 0 : 0.5;
      fx(d.zap ? 41 : 8, 1); shake = 0.4;
      if (b < 5) burst(f); else d.trl = 0.5;
      if (d.zap) { shake = 0.8; hs = 4; busy = 0.45; it[8] = 0.3; }
      // a thrash you leave alone pulls as hard as a good yank would;
      // with a yank window it lands when the window shuts, unless you yanked
      if (d.yw > 0) d.pend = 1; else d.ten += b === 3 ? 0.25 : 0.15;
    } else if (d.warn <= 0 && d.st <= 0.6) {
      // purple: about a third of build-ups are shocks, never two in a row
      if (b === 5) d.zap = !d.zap && rnd() < 0.8 + (lvl - 7) * 0.03;
      d.warn = 0.6; fx(d.zap ? 40 : 7, 1); if (d.zap) busy = 0.55; if (b === 4) coach(8);
    }
  }
  d.warn = max(d.warn - dt);
  d.surge = max(d.surge - dt);
  // pink splits in two at half strength
  if (b === 3 && d.hp < 0.5 && !d.sp) {
    for (const g of fish) {
      if (g !== f && g.s !== 'hooked') {
        d.sp = 1; f2 = g; g.kind = 3; g.x = f.x; g.y = f.y; hook(g, 1);
        const n = g.d; n.hp = d.hp; n.sp = 1; n.a = d.a + 0.5; fx(39, 1);
        break;
      }
    }
  }
  // yank in the narrow window just after it starts thrashing: rips a chunk off
  // and the line goes red. yank any other time and it fights back
  d.yw -= dt;
  // yellow's window starts wide and tightens wave by wave
  d.win = d.yw > (yel ? 0.05 + e * 0.017 : 0.05) && d.yw < (yel ? 0.45 - e * 0.014 : 0.35) && !d.yk;
  if (d.win && yel) coach(9);
  if (d.pend && d.yw <= 0.05) { d.pend = null; if (!d.yk) d.ten += b === 3 ? 0.25 : 0.15; }
  if (zp && !stn) {
    rod.yt = 0.35; d.yk = 1; shake = 0.45;
    if (d.win) {
      d.hp -= (yel ? 0.22 : 0.2) * (it[3] > 0 ? 1.5 : 1); d.ten += b === 3 ? 0.25 : 0.15; d.yf = 0.5; hs = 5;
      if (b < 5) { burst(f); spark(f.x, f.y, 14); } else d.trl = 0.5;
      fx(5, 1);
      d.win = false;
    } else {
      if (b === 4 && lvl > 3) { snap(f); return; }
      d.ten += 0.6; d.yb = 0.4; d.hp = Math.min(1, d.hp + 0.06); spark(f.x, f.y, 10, true); fx(14, 1);
    }
  }
  d.hp = mid(0, d.hp - (reeling ? rates[b] * 1.5 * pull * (d.surge > 0 ? 1.4 : 1) * (it[3] > 0 ? 2 : 1) : -0.025) * dt, 1);
  d.ft += dt;
  // a long fight wears the line: from 40s (snapping by 70s) on early waves,
  // tightening each wave to 26s (snapping by 42s) from wave 9
  const fl = (d.ft - 40 + e * 2) / (30 - e * 2);
  d.fz = fl > 0;
  d.ten = mid(Math.max(0, fl), d.ten + (reel ? (d.surge > 0 ? 1.25 : 0.24) * (it[2] > 0 ? 0.4 : 1) * (f2 ? 0.5 : 1) : -0.5) * dt, 1);
  if (reeling && rnd() < 0.4) fx(6);
  if (b === 5 && rnd() < 0.1) fx(42);
  // an alarm when the line is about to go
  if (d.ten > 0.7) { coach(5); d.al -= dt; if (d.al <= 0) { d.al = 0.3; fx(16, 1); } }
  // it tows the boat; leaning away holds you steadier
  const tug = (d.surge > 0 ? (yel ? 75 : 55) : 20) * (good ? 0.4 : 1);
  k.vx -= awx * tug * dt; k.vy -= awy * tug * dt;
  if (rnd(5) < 1) wake(8, 5);
  // every heave of the rod lands
  if (reel) {
    const h = sin(tt * 1.43);
    if (h > 0.97 && !heaved) { heaved = 1; shake = Math.max(shake, 0.06); fx(13); ripple(7, f.x, f.y); }
    else if (h < 0.5) heaved = null;
  }
  // the ring breaks off a piece at a time
  const n = ceil(d.hp * 12);
  if (n < d.segs) {
    d.segs = n; fx(9, 1, max(11 - n)); shake = Math.max(shake, 0.08);
    const [u, v] = pol(f.x, f.y, n / 12, 8); spark(u, v, 6);
  }
  if (d.ten >= 1) snap(f); else if (d.hp <= 0) land(f);
}

function fx(n, imp, o) {
  if (imp || busy <= 0) {
    if (o != null) sfx(n, 3, o, 1); else sfx(n, 3);
    if (imp) busy = 0.3;
  }
}

function endfight(f) {
  const g = f2; f2 = null;
  if (f !== g) {
    if (g) rod.f = g;
    else { if (!tut) music(4, 500, 7); rod.s = 'idle'; rod.f = null; it[7] = 0; }
  }
}

function snap(f) {
  const [tx, ty] = pol(k.x, k.y, rod.ra, 6);
  for (let i = 0; i <= 10; i++) spark(lerp(tx, f.x, i / 10), lerp(ty, f.y, i / 10), 2, true);
  shake = 0.5; cmb = 0; fx(10, 1);
  f.d = null; flee(f);
  endfight(f);
}

function land(f) {
  if (f.kind > 1) cmb = Math.min(cmb + 1, 8);
  const p = pts[f.kind] * lvl * Math.max(cmb, 1) * (gh > 0 ? 2 : 1);
  gh = max(gh - 1);
  score += p; timer += 12;
  const dg = digits(need);
  for (let j = 0; j < dg.length; j++) if (dg[j] === f.kind) { need = need.substring(0, j) + need.substring(j + 1); break; }
  burst(f, true);
  shake = 0.3; fx(11, 1);
  ban = '+' + p + (cmb > 1 ? ' x' + cmb : ''); bant = 2;
  f.s = 'gone'; f.rs = 4; f.d = null; coach(6);
  // it leaves something behind, better from the hard ones
  add(pups, { x: f.x, y: f.y, pk: rnd(digits([null, '111', '454', '666', '232', '323'][f.kind])), life: 30 });
  endfight(f);
}

// ------------------------------------------------------------------ draw

function _draw() {
  cls(it[8] > 0 ? 1 : 0);
  hd = rod.f ? rod.f.d : null;
  camx = k.x - k.y - 64; camy = (k.x + k.y) / 2 - 72;
  if (shake > 0) camera(rnd(3) - 1.5, rnd(3) - 1.5); else camera();
  if (state === 'title') {
    camera();
    bigtxt('phosphor', 30);
    print('d r e a m', 46, 48, rbow(tt * 4));
    const b = 'best ' + best;
    print(b, 64 - b.length * 2, 66, 6);
    print('arrows paddle / lean away\nz  hold+release to cast\nz  hook / yank when it thrashes\nx  hold to reel / sonar', 8, 84, 13);
    if (bl(2)) print('press z', 50, 120, 7);
    return;
  }
  // faint wave marks, fixed to the water
  const cx = flr(k.x / 12), cy = flr(k.y / 12);
  for (let gx = cx - 9; gx <= cx + 9; gx++) for (let gy = cy - 9; gy <= cy + 9; gy++) {
    const h = M(gx * 37 + gy * 91, 97) / 97;
    if (h < 0.32) {
      const [x, y] = I(gx * 12 + M(h * 40, 12), gy * 12 + M(h * 71, 12));
      if (far(x, y) < 68) line(x, y, x + 2, y, M(tt * 0.35 + h * 3, 1) < 0.12 ? 13 : 1);
    }
  }
  // stars on the black water
  for (const s of stars) { const b = sin(tt * s.sp + s.ph); if (b > 0) P(b > 0.5 ? 6 : 13, s.x, s.y); }
  for (const r of ripples) {
    const n = Math.max(8, flr(r.r * 4));
    for (let i = 0; i <= n - 1; i += 2) P(r.r < r.m * 0.5 ? 12 : 1, ...pol(r.x, r.y, i / n, r.r));
  }
  if (sonar) {
    const n = mid(24, flr(sonar.r * 1.6), 64);
    for (let i = 0; i <= n - 1; i += 2) P(rbow(i / 4 + tt * 20), ...pol(sonar.x, sonar.y, i / n, sonar.r));
  }
  for (const e of echoes) {
    const [x, y] = I(e.x, e.y);
    if (far(x, y) <= 60 && (e.life >= 1.2 || !bl(8))) rip(x, y, e.c, e.seed);
  }
  rings.forEach(draw_ring);
  for (const p of pups) {
    let [x, y] = I(p.x, p.y, 5);
    y += sin(tt * 0.8 + p.x / 50) * 1.5;
    if (p.life > 3 || bl(8)) {
      const c = pc[p.pk];
      for (let i = -3; i <= 3; i++) { const w = 3 - abs(i); pset(x + w, y + i, c); pset(x - w, y + i, c); }
      print([null, 't', 's', 'p', 'l', 'g', 'h'][p.pk], x - 1, y - 2, 7);
      pset(x, y + 6, 1);
    }
  }
  // fish behind the boat, the boat, then fish in front of it
  for (let p = 0; p <= 1; p++) {
    if (p > 0) draw_kayak();
    for (const f of fish) if (f.s !== 'gone' && ((f.x + f.y < k.x + k.y) === (p < 1))) draw_fish(f);
  }
  for (const p of parts) P(p.red === 2 ? rnd([7, 12, 13]) : p.red ? (bl(20) ? 8 : 7) : (p.life > 0.7 ? 7 : rbow(p.c + tt * 24)), p.x, p.y, p.z);
  camera();
  // hud
  print(tst ? 'wave' : 'wave ' + lvl, 2, 2, 6);
  if (tst) { circ(24, 4, 2, 6); circ(28, 4, 2, 6); }
  const nd = digits(need);
  for (let i = 1; i <= nd.length; i++) circfill(i * 6 - 2, 11, 2, chc[nd[i - 1]]);
  if (hn > 0) hint.split('|').forEach((l, i) => print(l, 64 - l.length * 2, 38 + (i + 1) * 7, 7));
  const ts = '' + flr(Math.max(timer, 0));
  print(ts, 126 - ts.length * 4, 2, timer < 10 && bl(4) ? 8 : 7);
  const sc = '' + score;
  print(sc, 64 - sc.length * 2, 2, 10);
  if (cmb > 1) print('x' + cmb, 62, 9, 9);
  let yy = 110;
  if (gh > 0) { print('gold x' + gh, 2, yy, 10); yy -= 7; }
  for (let i = 2; i <= 5; i++) {
    const v = it[i];
    if (v > 0) { print([null, 'x', 'steel', 'power', 'lure', 'glow'][i], 2, yy, pc[i]); rectfill(23, yy + 1, 23 + v * 1.5, yy + 3, pc[i]); yy -= 7; }
  }
  if (state === 'over') {
    rectfill(14, 30, 113, 92, 0); rect(14, 30, 113, 92, rbow(tt * 6));
    bigtxt('game over', 36);
    print('score ' + score, 40, 58, 10); print('best  ' + best, 40, 66, 7);
    if (ot <= 0 && bl(2)) print('z: again', 48, 80, 6);
  }
  // echoes you can't see: arrows on the edge
  for (const e of echoes) {
    const [x, y] = I(e.x, e.y);
    const dx = x - 64, dy = y - 64, m = far(x, y);
    if (m > 60) {
      const s = 58 / m;
      const ex = 64 + dx * s, ey = 64 + dy * s, a = atan2(dx, dy);
      color(e.c); line(ex, ey, ...pol(ex, ey, a, -3)); pset(ex, ey, 7);
    }
  }
  // tension: the tighter of the two lines
  if (hd) {
    const t = Math.max(hd.ten, f2 && f2.d ? f2.d.ten : 0), fz = hd.fz || (f2 && f2.d && f2.d.fz);
    rectfill(33, 119, 94, 124, 0);
    rect(33, 119, 94, 124, (t > 0.7 || fz) && bl(10) ? 8 : 5);
    for (let i = 0; i <= 19; i++) rectfill(35 + i * 3, 121, 36 + i * 3, 122, i <= t * 20 - 1 ? (t > 0.7 ? 8 : rbow(i - tt * 10)) : 1);
  }
  if (bant > 0) bigtxt(ban, 28);
  if (ct) {
    rectfill(0, 93, 127, 117, 0); rect(0, 93, 127, 117, 6);
    for (let i = 1; i <= 2; i++) print(ct[i - 1], 64 - ct[i - 1].length * 2, 88 + i * 8, 7);
    // blinking marker: press a button to carry on
    if (ctm <= 0 && bl(2)) { line(62, 111, 66, 111, 7); line(63, 112, 65, 112, 7); pset(64, 113, 7); }
  }
}

// a little fish: a chain of blobs and a forked tail, facing where it swims,
// the swimming wave running down to the tail (w: how fast it beats)
function body(f, c, w) {
  let h = f.h ?? 0;
  const dx = f.x - (f.ox ?? f.x), dy = f.y - (f.oy ?? f.y);
  if (abs(dx) + abs(dy) > 0.05) h += wrapa(atan2(dx, dy) - h) * 0.3;
  f.h = h; f.ox = f.x; f.oy = f.y;
  let x = f.x, y = f.y;
  let [u, v] = I(x, y, 1);
  for (let i = 1; i <= 5; i++) {
    const a = h + sin(tt * w - i * 0.12) * i * 0.03;
    [x, y] = pol(x, y, a, -1.6);
    const [p, q] = I(x, y, 1);
    line(u, v, p, q, c); if (i < 4) line(u, v + 1, p, q + 1, c);
    u = p; v = q;
    if (i > 4) for (let s = -1; s <= 1; s += 2) { const [m, n] = I(...pol(x, y, a + s * 0.12, -2.5)); line(u, v, m, n - 1, c); }
  }
}

function rip(x, y, c, s) {
  for (let j = 0; j <= 1; j++) {
    const p = M(tt * 1.1 + s + j / 2, 1);
    for (let i = 0; i <= 13; i += 2) E(x, y, i / 14, 1 + p * 6, p < 0.6 ? c : 1);
  }
}

function draw_fish(f) {
  const [x, y] = I(f.x, f.y, 3);
  const d = f.d;
  if (d) {
    body(f, d.win ? 7 : d.yb > 0 && bl(20) ? 8 : d.surge > 0 && bl(16) ? 7 : 1, d.surge > 0 ? 4 : 1.5);
    // purple: static crawling over its body, thicker while a shock is live
    if (f.kind === 5) {
      const s = d.zap && (d.surge > 0 || d.warn > 0) ? (d.surge > 0 ? 10 : 8) : 6;
      if (d.zap && d.surge > 0) { circfill(x, y, 2, 7); circ(x, y, (0.5 - d.surge) * 36, bl(20) ? 7 : 12); }
      for (let i = 1; i <= s; i++) pset(x + rnd(s) - s / 2, y + rnd(s / 2) - s / 4, rnd([7, 12, 13]));
    }
    if (d.bw) { const [u, v] = I(2 * k.x - f.x, 2 * k.y - f.y, 3); circ(u, v, d.tb * 20, bl(16) ? 7 : 12); }
    if (d.warn > 0) for (let i = 0; i <= 27; i += 2) E(x, y, i / 28, 4 + d.warn / 0.6 * 14, 7);
    if (d.yf > 0) {
      d.yf -= dt;
      for (let i = 0; i <= 31; i++) E(x, y, i / 32, (0.5 - d.yf) * 70, f.kind === 5 ? rnd([7, 12, 13]) : rbow(i + tt * 30));
      circfill(x, y, d.yf * 16, 7);
    }
    d.yb -= dt;
    if (d.win) print('z', x - 1, y - 16, 7);
    else if (d.warn + d.surge > 0 && bl(10)) print('!', x - 1, y - 16, d.surge > 0 ? 8 : 7);
  } else if (f.seen > 0) rip(x, y + 3, f.seen > 0.3 ? chc[f.kind] : 1, f.seed);
}

function draw_kayak() {
  const [X, Y] = I(k.x, k.y);
  const q = M(flr(k.a * 32 + 0.5), 32);
  if (it[7] > 0 && bl(8)) { pal(6, 7); pal(5, 7); }
  sspr(q % 5 * 24, flr(q / 5) * 16, 24, 16, X - 12, Y - 8);
  pal();
  const ca = cos(k.a), sa = sin(k.a);
  const fwd = (ca + sa) / 2;
  away = fwd < -0.05;
  acc = rod.f ? chc[rod.f.kind] : 12;
  // he leans back into each heave
  rg = !!(hd && btn(5) && it[7] <= 0) || rod.yt > 0;
  hv = rg ? Math.max(sin(tt * 1.43), rod.yt * 6) : 0;
  kx0 = flr(X) + flr(-(ca - sa) * hv * 1.3 + 0.5); ky0 = flr(Y) + flr(-fwd * hv * 1.3 - hv * 0.5 + 0.5);
  hx0 = kx0; hy0 = ky0 - 2;
  let tool = draw_rod;
  if (rod.s === 'idle') {
    tool = draw_paddle;
    if (state === 'play') {
      const r = 12 + (rod.ch ?? 0.5) * 30;
      const [x, y] = S(0, ...pol(0, 0, k.a, r));
      const c = rod.ch != null ? 7 : 5;
      line(x - 1, y, x + 1, y, c - 4); pset(x, y, c);
    }
    const yaw = k.a + 0.25 - (k.pad ? sin(k.stroke) * 0.05 : -0.016);
    const roll = k.pad ? cos(k.stroke) : 0.1;
    const dx = cos(yaw), dy = sin(yaw);
    e1 = [null, dx * 3.6, dy * 3.6, 1 - roll * 2]; e2 = [null, -dx * 3.6, -dy * 3.6, 1 + roll * 2];
    g1 = [1 - roll * 0.4, dx * 1.4, dy * 1.4]; g2 = [1 + roll * 0.4, -dx * 1.4, -dy * 1.4];
  }
  if (away) { tool(); draw_guy(); } else { draw_guy(); tool(); }
  if (tool === draw_rod) {
    draw_line();
    if (f2) draw_line(f2);
  } else if (k.pad) {
    // splash when a blade goes in
    [e1, e2].forEach((e, i0) => {
      const i = i0 + 1;
      if (e[3] < 0 && k.ez[i] >= 0) {
        const t = 1 / (1 - e[3]);
        const x = k.x + e[1] * t, y = k.y + e[2] * t;
        ripple(4, x, y);
        for (let j = 1; j <= 3; j++) part(x, y, 0.5, rnd(10) - 5, rnd(10) - 5, 12 + rnd(12), 0.4, j);
      }
      k.ez[i] = e[3];
    });
  }
}

function draw_guy() {
  // stunned: he blinks white with the boat, static crawls on him
  const c = it[7] > 0 && bl(8) ? 7 : 5;
  line(kx0, ky0, kx0, ky0 - 3, c); pset(kx0 + 1, ky0 - 1, c);
  if (it[7] > 0) {
    for (let i = 1; i <= 3; i++) pset(kx0 + rnd(7) - 3, ky0 - rnd(6), rnd([7, 12]));
    if (bl(4)) print('mash z', kx0 - 11, ky0 - 14, 7);
  }
  // sweat flies off him while he's reeling well
  if (hd && rl) {
    const t = M(tt * 2.5, 1);
    const h = ky0 - 5 - t * 4 + t * t * 8;
    for (const u of [-1 - t * 4, 1 + t * 3]) { pset(kx0 + u, h, 7); pset(kx0 + u, h + 1, 12); }
  }
}

function draw_paddle() {
  const seg = (g, e) => {
    const [x0, y0] = S(...g);
    const [x1, y1] = S(Math.max(e[3], 0), e[1], e[2]);
    line(x0, y0, x1, y1, acc);
    line(x1, y1, x1 + 1, y1, e[3] < 0 ? 1 : acc);
    if (e[3] < 0) { color(7); pset(...S(0, e[1] * 0.8, e[2] * 0.8)); }
    return [x0, y0];
  };
  const [ax, ay] = seg(g1, e1), [bx, by] = seg(g2, e2);
  line(ax, ay, bx, by, acc);
  line(hx0, hy0, ax, ay, 5); line(hx0, hy0, bx, by, 5);
}

function draw_rod() {
  const r = rod;
  const side = sin(r.ra - k.a) > 0 ? -1 : 1;
  const da = r.ra + (rg ? 0.75 + hv * 0.45 : 0) * side * 0.3;
  const fa = k.a + wrapa(r.ra - k.a) * 0.4;
  const bw = 1.4 - (rg ? 1 + hv * 1.2 : 0) * 0.4;
  const [bxw, byw] = pol(0, 0, fa, bw);
  const [hx, hy] = S(1, bxw, byw);
  const len = (2.5 + 7 * r.up) * (rg ? 0.9 : 1);
  const [mx, my] = S(1 + (7 + (rg ? 4 + hv * 2 : 0)) * r.up, ...pol(bxw, byw, da, len * 0.5));
  const yb = len * (1 - r.yt * 2.6);
  [rtx, rty] = S(1 + (8 + (rg ? 3 + hv * 2 : 0) - (hd ? mid(0, 0.35 + hd.ten * 0.5 + (hd.surge > 0 ? 0.4 : 0), 1) : 0) * 4) * r.up, ...pol(bxw, byw, r.ra, yb));
  let px = hx, py = hy;
  for (let i = 1; i <= 8; i++) {
    const t = i / 8;
    const x = lerp(lerp(hx, mx, t), lerp(mx, rtx, t), t);
    const y = lerp(lerp(hy, my, t), lerp(my, rty, t), t);
    line(px, py, x, y, t < 0.85 ? acc : 7);
    px = x; py = y;
  }
  if (!away) { line(hx0, hy0, hx, hy, 5); line(hx0, hy0, lerp(hx, mx, 0.25), lerp(hy, my, 0.25), 5); }
}

function draw_line(f0) {
  const r = rod, f = f0 || rod;
  const d = f.d || hd;
  let [bx, by] = I(f.x, f.y);
  if (r.s === 'cast') {
    const t = Math.min(r.tm / 0.5, 1);
    bx = lerp(rtx, bx, t); by = lerp(rty, by, t) - abs(sin(t * 0.5)) * 14;
  }
  const n = Math.max(6, flr(dist(bx - rtx, by - rty) / 2));
  const sag = d ? 2 : r.s === 'cast' ? 0 : 4;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const arc = abs(sin(t * 0.5));
    let w = 0, c = 6;
    if (d) {
      const z = d.zap && d.warn + d.surge > 0;
      w = sin(i * 0.27 + tt * 7) * (d.ten * 2 + (d.surge > 0 ? 1 : 0)) * arc + (z ? (rnd(3) - 1.5) * (d.surge > 0 ? 2.5 : 1) : 0);
      c = z ? rnd([7, 12]) : d.yf > 0 ? 7 : d.yb > 0 ? 8 : d.ten > 0.7 ? (M(i + flr(tt * 30), 2) === 0 ? 8 : 7) : rbow(i / 2 - tt * 24);
    }
    pset(lerp(rtx, bx, t), lerp(rty, by, t) + arc * sag + w, c);
  }
  if (d && d.zap && d.surge > 0) {
    for (let q = 0; q <= 1; q++) {
      let px = bx, py = by;
      for (let j = 1; j <= 6; j++) {
        let qx = lerp(bx, rtx, j / 6) + rnd(6) - 3, qy = lerp(by, rty, j / 6) + rnd(6) - 3;
        if (j > 5) { qx = rtx; qy = rty; }
        line(px, py, qx, qy, q > 0 ? 12 : 7); px = qx; py = qy;
      }
    }
  }
  // sparks run up the line while you're reeling well
  if (d && rl) for (let j = 0; j <= 2; j++) { const t = M(tt * 1.6 + j / 3, 1); circfill(lerp(bx, rtx, t), lerp(by, rty, t) + abs(sin(t * 0.5)) * sag, 0, 7); }
  if (!d) {
    let dip = r.s === 'wait' && r.tm - r.nib < 0.15 ? 1 : 0;
    if (r.s === 'bite') { dip = 2; print('!', bx - 1, by - 12, bl(12) ? 8 : 10); }
    pset(bx, by - 1 + dip, 14); pset(bx, by + dip, 7);
  }
}

function draw_ring(r) {
  const [u, v] = I(r.x, r.y);
  const span = (r.big ? 1.4 : 0.9) * 0.85;
  for (let q = 0; q <= (r.big ? 3 : 1); q++) {
    const e = r.age - q * 0.13;
    if (e > 0 && e < span) {
      const kk = e / span;
      const rad = (r.big ? 48 : 28) * (1 - Math.pow(1 - kk, 3)) + 2;
      const n = mid(20, flr(rad * 2.2), 72);
      for (let j = 0; j <= n - 1; j++) if (kk <= 0.45 || M(j + q, 2) < 1) P(rbow(j / 2 + tt * 26 + q * 2), ...pol(r.x, r.y, j / n + q * 0.06, rad));
    }
  }
  // starburst at the centre
  if (r.age < 0.35) {
    const s = (r.big ? 7 : 4) * (1 - r.age / 0.35);
    for (let q = 0; q <= s; q++) {
      const c = q < s * 0.4 ? 7 : rbow(q + tt * 26);
      for (let i = -1; i <= 1; i += 2) { pset(u + i * q * 1.6, v - 2, c); pset(u, v - 2 + i * q * 0.8, c); }
    }
  }
  // the tall catch beam
  if (r.big && r.age < 0.7) {
    const kk = r.age / 0.7;
    for (let z = 0; z <= flr(40 * (1 - kk * kk)); z++) if (kk <= 0.5 || M(z, 2) < 1) pset(u, v - z, rbow(z / 4 + tt * 26));
  }
}

// double-size text, centred, each letter its own colour
function bigtxt(s, y) {
  s = String(s);
  for (let i = 1; i <= s.length; i++) print('\x06w\x06t' + s[i - 1], 56 + i * 8 - s.length * 4, y, rbow(i + tt * 12));
}

// ------------------------------------------------------------------ feel (not in the cart)
// Each sound has a matching rumble on a controller that can rumble (Hedron's Settings › Controller › Vibration
// turns it off). iPhone Safari can't rumble controllers; Chrome and Edge on a computer can, and with a PS5
// controller connected through its PS5 PAD chip (engine/dualsense.js) R2 reels with a trigger that pushes back
// harder as the line tightens and buzzes before a thrash or a shock, and the light bar shows the hooked fish.
const FEEL = {   // sfx: [strong, weak, ms]
  0: [0, 0.2, 40], 2: [0.1, 0.25, 60], 3: [0, 0.3, 35], 4: [0.5, 0.8, 120], 5: [0.8, 0.6, 150], 6: [0.08, 0.12, 40],
  7: [0, 0.35, 60], 8: [0.75, 0.4, 450], 9: [0.25, 0.5, 50], 10: [1, 0.7, 260], 11: [0.6, 1, 220], 12: [0.06, 0, 40],
  13: [0.3, 0.1, 70], 14: [0.15, 0, 80], 15: [0.3, 0.5, 120], 16: [0.2, 0.5, 50], 17: [0.3, 0.7, 120], 18: [0, 0.2, 30],
  19: [0.8, 0.3, 400], 39: [0, 0.6, 90], 40: [0, 0.5, 80], 41: [1, 1, 350], 42: [0, 0.25, 30]
};
let feelOn = true;
try { feelOn = JSON.parse(localStorage.getItem('ha.settings') || '{}').rumble !== false; } catch (e) {}
// (like Void Wizard: the controller you're pressing, its live object, 40 ms at least)
function feel(strong, weak, ms) {
  if (!feelOn) return;
  const gp = picoPad(); if (!gp) return;
  const dur = Math.max(40, ms);
  try {
    const a = gp.vibrationActuator;
    if (a && a.playEffect) { const pr = a.playEffect(a.type || 'dual-rumble', { startDelay: 0, duration: dur, strongMagnitude: strong, weakMagnitude: weak }); if (pr && pr.catch) pr.catch(() => {}); }
    else if (gp.hapticActuators && gp.hapticActuators[0] && gp.hapticActuators[0].pulse) gp.hapticActuators[0].pulse(Math.max(strong, weak), dur);
  } catch (e) {}
}
const playSfx = window.sfx;
window.sfx = (n, ...a) => { const f = FEEL[n]; if (f && state !== 'title') feel(...f); playSfx(n, ...a); };
window.PS5_GAME = {
  // the light bar: the hooked fish's colour, the sonar's blue, else the dark water
  light() { const c = rod && rod.f ? chc[rod.f.kind] : sonar ? 12 : 1; return PICO_PAL[c]; },
  // R2 (reel): firmer the tighter the line; a slow buzz before a thrash, a hard one while a shock is live
  triggers() {
    if (state !== 'play' || !hd) return null;
    const d = hd;
    let r;
    if (d.zap && (d.warn > 0 || d.surge > 0)) r = { type: 'buzz', freq: 40, amp: d.surge > 0 ? 255 : 140 };
    else if (d.warn > 0) r = { type: 'buzz', freq: 12, amp: 100 };
    else r = { type: 'rigid', start: 60, force: Math.round(30 + Math.min(1, d.ten) * 200) };
    return { r, l: null };
  }
};
