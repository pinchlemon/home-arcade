// The Lab: a toy box that opens over the game (and pauses it). Knobs change the game; Dice scrambles some of them;
// presets are whole mixes to flip between while playing; Save keeps a mix as a prototype (game.json lab.prototypes).
// The knobs are made by shelf files, one each in lab/<shelf>.js, listed in game.json lab.shelves. The panel then
// shows them in the groups of LAYOUT below (any knob not in LAYOUT lands on a More shelf). See engine/features.md.
// Controller: D-pad down opens it. Touch: the LAB button.
feature('lab', ({ game, on }) => {
  const GAME = window.GAME, data = GAME.lab || (GAME.lab = {});
  const toys = [], byId = {}, values = {};
  const folder = location.pathname.replace(/\/(index\.html)?$/, '').split('/').pop();

  // ---------------------------------------------------------------- how the panel groups the knobs
  // [shelf id, name, [[heading, 'toy ids'], ...]]. Knob ids never change (saved mixes use them), so moving a knob
  // to another shelf is only a change here.
  // The order follows how you'd think about a match: the fight, the place, the people, the ball, the enemy, then how it
  // looks, feels and sounds. A heading can be a function (worked out each time the shelf is drawn).
  const SOLID_NAMES = ['Tetrahedron', 'Cube', 'Octahedron', 'Dodecahedron', 'Icosahedron'];
  const WIZ = { you: ['Blue', 'ownYou', 4, 'you'], red: ['Red', 'ownMate', 0, 'teammate'], green: ['Green', 'ownGreen', 1, 'extra'], purple: ['Purple', 'ownPurple', 3, 'extra'], gold: ['Gold', 'ownGold', 2, 'extra'] };
  // a wizard's name as you see them: with Own solids on, by their solid (their cloak is its colour); otherwise by cloak
  const wizName = (k) => { const [col, key, d, role] = WIZ[k]; const own = get('ball.own'); return (own ? SOLID_NAMES[(get('ball.' + key) ?? d) % 5] : col) + ' wizard' + (role === 'you' ? ' (you start as)' : role === 'teammate' ? ' (your first teammate)' : ''); };
  const LAYOUT = [
    ['match', 'Match', [['Match', 'match.on match.lives match.capture'], ['Pentacle', 'match.reach match.dice']]],
    ['map', 'Map', [['Map', 'map.pick'], ['Practice Dome', 'map.size map.grass map.sway map.bloom'], ['Astral Arena', 'astral.size astral.glow astral.sky astral.skyHue astral.skySat astral.skyCon astral.skyTint astral.skyTintHue astral.far astral.rocks astral.drift'], ['The Void', 'stars.bright stars.amount stars.size stars.colours stars.twinkle']]],
    ['team', 'Team', [['Team', 'party.wizards party.team party.orders'], ['Formation', 'party.formation party.holdMenu party.formDist party.formGap party.padMap party.padMapSize party.padMapOp'], ['Who you control', 'party.switch party.pick ball.switch madden.control'],
      ['Teammate brains', 'party.spacing party.keepAway party.courage party.shoot party.shotRange party.accuracy party.think party.toYou']]],
    ['madness', 'Madness', [['Madness', 'madness.on madness.limit madness.recover madness.controls madness.wrong madness.throwOff madness.vision madness.meter']]],
    ['wizards', 'Wizards', [['Moving', 'world.speed world.jump world.gravity world.endless'], ['Health', 'health.on health.you health.buddy health.knock world.safe'],
      ['Own solids', 'ball.own ball.ownYou ball.ownMate ball.ownGreen ball.ownPurple ball.ownGold'], ['Size', 'bodies.wizard bodies.buddy'],
      ['Look', 'colours.youCloak colours.youTrim colours.buddyCloak colours.buddyTrim colours.greenCloak colours.greenTrim colours.purpleCloak colours.purpleTrim colours.goldCloak colours.goldTrim colours.trimH']]],
    ['stats', 'Wizard stats', ['you', 'red', 'green', 'purple', 'gold'].map(k => [() => wizName(k), ['speed', 'jump', 'catch', 'throw', 'strength'].map(s => 'stats.' + (k === 'you' ? 'blue' : k) + '.' + s).join(' ')])],
    ['throwing', 'Throwing', [['Buttons', 'ball.buttons ball.jump ball.cancel'], ['Throw', 'ball.slider ball.arcBy ball.power ball.windup ball.tap ball.full ball.arc ball.high ball.low ball.aim ball.aimMove'],
      ['Shooting', 'madden.shotSpeed throws.homing throws.cone'], ['Shot aim', 'madden.shotAim madden.shotReach madden.shotRight madden.shotCam madden.shotSway madden.shotRing'], ['Straight shots', 'ball.shoot ball.shootTap ball.shootTime ball.shootSlow ball.shootFast'],
      ['Super shot', 'ball.super ball.superHow ball.superPower ball.superDmg']]],
    ['passing', 'Passing', [['Pass help', 'ball.path party.aim party.passSpeed'], ['Pass magnet', 'party.magnet party.magnetUp party.magnetAll party.magnetRange'],
      ['Madden passing', 'madden.on madden.tap madden.bullet madden.lobSpeed madden.lobTop madden.bulletSpeed madden.throwTime madden.lead madden.leadRing madden.follow madden.runErr madden.pressure'], ['Dart aim', 'madden.dart madden.dartStart madden.dartMin madden.dartTime madden.dartWobble madden.dartRight madden.dartSteer madden.dartRun madden.passCam madden.passCamSpeed madden.dartReopen madden.dartHold madden.dartKind']]],
    ['catching', 'Catching', [['Catching', 'party.autoCatch'], ['Catch ring', 'ball.ring ball.ringTime ball.ringSize ball.ringThick ball.ringBright ball.ringColour ball.ringFill ball.ringBeam ball.ringTicks']]],
    ['resonance', 'Resonance', [['Building it', 'ball.perfect ball.window ball.bonus ball.oop'], ['Holding it', 'ball.resHold ball.resFade ball.resAim'],
      ['What needs it', 'ball.superRes match.res'], ['Look', 'ball.fire']]],
    ['solid', 'Solid', [['Flight', 'world.solidGravity world.bounce'],
      ['Extra solids', 'spawn.count spawn.size spawn.bounce spawn.kick spawn.pickup spawn.power spawn.damage']]],
    ['solidLook', 'Solid look', [['Colours', 'colours.solid0 colours.solid1 colours.solid2 colours.solid3 colours.solid4'],
      ['Shape', 'bodies.solid solid.size0 solid.size1 solid.size2 solid.size3 solid.size4 solid.core solid.coreBright solid.shell'], ['Frame', 'solid.edges solid.thick solid.frameGlow'],
      ['Glow', 'solid.glow solid.light'], ['Ground ring', 'solid.ring solid.ringSize solid.ringHeld solid.ringLine'], ['Orbiting sparks', 'solid.sparks solid.sparkSize solid.sparkSpeed solid.sparkDist'], ['Motion', 'throws.spiral solid.spin solid.trail solid.trailLen'], ['Shape change', 'solid.change solid.changeOut solid.changeTime']]],
    ['abilities', 'Abilities', [['Abilities', 'abilities.on abilities.by abilities.bigOn abilities.dice abilities.small abilities.big abilities.hold'], ['Tetrahedron', 'abilities.burn abilities.blast'], ['Cube', 'abilities.blockTime abilities.wallLen abilities.wallTime abilities.opacity abilities.maxBlocks'], ['Icosahedron', 'abilities.freeze abilities.expose abilities.confused abilities.slam']]],
    ['spells', 'Spells', [['Effects', 'spells.fx spells.moments spells.size spells.lite spells.bright spells.flash'], ['Blue · Red', 'spells.meteor spells.ember'], ['Green', 'spells.mend spells.mendR spells.ward spells.wardR'], ['Purple', 'spells.menace spells.hole spells.holeR'], ['Gold', 'spells.stun spells.smite spells.smitePer']]],
    ['swords', 'Swords', [['Swords', 'swords.on swords.length swords.damage swords.maxHits swords.cooldown'], ['Fire', 'swords.fireBoost swords.perLevel swords.maxLevel']]],
    ['controls', 'Controls', [['Controls', 'controls.on'], ['Holding the Solid', 'controls.w0 controls.w1 controls.w2 controls.w3 controls.w4 controls.w5 controls.w6 controls.w7 controls.w10 controls.w11'], ['Without the Solid', 'controls.f0 controls.f1 controls.f2 controls.f3 controls.f4 controls.f5 controls.f6 controls.f7 controls.f10 controls.f11']]],
    ['demon', 'Demon', [['How it acts', 'demon.aggression demon.health'], ['Hurting you', 'health.contact health.contactDmg'],
      ['Spit', 'attacks.attack attacks.spitCount attacks.spitSpread attacks.spitSize attacks.puddles'],
      ['Fire breath', 'attacks.breathLen attacks.breathReach attacks.breathWidth attacks.breathSweep attacks.breathCol'],
      ['When hit', 'demon.flash demon.flashLen demon.flashRate'], ['When beaten', 'demon.absorb demon.absorbLen demon.burst demon.dissolve demon.dissolveLen demon.dissolveCol'],
      ['Look', 'bodies.demon demon.poly colours.shell colours.rim colours.bone colours.legs colours.spots colours.eyes']]],
    ['archon', 'Archon', [['Archon', 'archon.on archon.summon archon.dummy archon.dummyTurn archon.size archon.attacks archon.rings archon.hover archon.flyTravel archon.alwaysKnock archon.superCatch archon.superHold archon.superFar archon.superBlast'], ['Boss bar', 'archon.bossBar archon.stages archon.outside archon.hudScale archon.hudStyle archon.hudBright'], ['Floor warnings', 'floor.mode floor.pattern floor.share floor.time floor.tile floor.lane floor.circle floor.area floor.solidDmg'], ['Light bursts', 'floor.burst floor.hard'], ['Light orbs', 'archon.pattern archon.orbs archon.orbSpeed archon.reach'],
      ['Beam', 'archon.sweep archon.sweepTime'], ['Rhythm', 'archon.windup archon.opening archon.rest archon.dodge'],
      ['Defenders', 'archon.guards archon.guardSpeed archon.guardReach archon.guardRing archon.guardHp archon.guardBack archon.shotKill archon.shield archon.intercept archon.deflectNear archon.interceptFar archon.interceptMax archon.pickSwitch archon.tackle archon.tackleReach archon.tackledFor archon.tackleHurt archon.loose archon.looseMax archon.looseSpeed'],
      ['Rush the passer', 'archon.rush archon.rushAfter archon.rushMax archon.rushNear archon.rushFar archon.rushSpeed'],
      ['Solid life', 'archon.solidLife archon.lifeStyle archon.solidHp archon.stealDmg archon.stealTime archon.pulseFling archon.regrab archon.heal']]],
    ['surfaces', 'Surfaces', [['Made of', 'surfaces.solid surfaces.archon surfaces.guards'], ['Ferrofluid', 'surfaces.ferroCore surfaces.ferroGuards surfaces.spikes'], ['Look', 'surfaces.scale surfaces.bright'],
      ['Weird', 'surfaces.warp surfaces.swirl surfaces.flow surfaces.hue surfaces.rim surfaces.glow surfaces.bands'], ['Veins', 'surfaces.mixWith surfaces.mix surfaces.mixScale'], ['Alive', 'surfaces.resReact']]],
    ['models', 'Models', [['Wizard model', 'models.wizard models.speed models.windup models.swing models.drag']]],
    ['rules', 'Rules', [1, 2, 3, 4].map(n => ['Rule ' + n, `rules.when${n} rules.then${n} rules.for${n}`])],
    ['camera', 'Camera', [['Camera', 'camera.height camera.zoom camera.fov camera.lean camera.tilt camera.spin'],
      ['Right stick', 'camera.stick camera.stickY camera.invertX camera.invertY camera.lowClose camera.stickSpeed camera.r3 camera.r3Speed'], ['Lock-on (R1)', 'ball.lock ball.holdTime ball.lockSide']]],
    ['screen', 'On screen', [['Words', 'hud.text hud.badge'], ['Health bars', 'hud.bars match.bar'], ['Guides', 'madden.icons hud.youRing hud.youMark hud.youCol'], ['Aura meter', 'hud.aura hud.auraStyle hud.auraEl hud.auraMotion hud.auraPix hud.auraLevels hud.auraBright hud.auraSize hud.auraPos hud.auraWords hud.auraSound']]],
    ['feel', 'Feel & time', [['Time', 'time.speed time.wobble time.freeze'], ['Shake', 'feel.strength feel.style feel.length'], ['Hits', 'feel.freeze feel.punch'],
      ['Final blow', 'feel.slow feel.slowLen'], ['Wizards', 'feel.squash']]],
    ['moments', 'Moments', [['Impact frames', 'moments.impact moments.impactLook moments.impactLen moments.impactMin'], ['Transitions', 'moments.transition moments.transLen moments.onDown']]],
    ['distort', 'Distort', [['Bend', 'look.warp look.warpSpeed look.swirl look.bulge look.mirror look.kaleido look.pixelate'],
      ['Echo', 'look.trails echo.zoom echo.spin echo.hue look.split echo.glitch echo.pulse']]],
    ['grade', 'Colour grade', [['Colour', 'colour.levels colour.dither colour.ditherSize colour.tint colour.hue colour.invert'],
      ['Tone', 'tone.palette tone.sat tone.con tone.bri tone.glow tone.outline']]],
    ['film', 'Film', [['Screen', 'colour.scan screen.crt screen.vignette screen.grain screen.halftone screen.dotSize'],
      ['Glow', 'glow.bloom glow.radius glow.threshold glow.tilt glow.focus glow.glitch'],
      ['Print', 'print.techni print.bleach print.dots print.halftone print.radius print.shape']]],
    ['ps1', 'PS1', [['Models', 'ps1.snap ps1.wobble ps1.lowpoly ps1.gouraud'], ['Picture', 'ps1.depth ps1.fog']]],
    ['ps2', 'PS2', [['Console', 'ps2.res ps2.c16 ps2.bloom ps2.wash ps2.rays ps2.blur'], ['TV', 'ps2.inter ps2.comp']]],
    ['sound', 'Sound', [['Sound', 'sound.on sound.music sound.volume'], ['Mix', 'sound.ball sound.wind sound.magic sound.hits sound.demon sound.wiz'], ['Character', 'sound.room sound.crunch'],
      ['Throw', 'sound.throwStyle sound.throwPitch sound.throwLen sound.throwVol'], ['Catch', 'sound.catchStyle sound.catchPitch sound.catchLen sound.catchVol'], ['Perfect catch', 'sound.perfectStyle sound.perfectPitch sound.perfectLen sound.perfectVol'], ['Wind-up', 'sound.tickStyle sound.tickPitch sound.tickLen sound.tickVol'], ['Cancel', 'sound.cancelStyle sound.cancelPitch sound.cancelLen sound.cancelVol'], ['Fizzle', 'sound.fizzleStyle sound.fizzlePitch sound.fizzleLen sound.fizzleVol'], ['Shape change', 'sound.morphStyle sound.morphPitch sound.morphLen sound.morphVol'], ['Hit', 'sound.hitStyle sound.hitPitch sound.hitLen sound.hitVol'], ['Super shot', 'sound.superStyle sound.superPitch sound.superLen sound.superVol'], ['Spit', 'sound.spitStyle sound.spitPitch sound.spitLen sound.spitVol'], ['Splat', 'sound.splatStyle sound.splatPitch sound.splatLen sound.splatVol'], ['Fire breath', 'sound.roarStyle sound.roarPitch sound.roarLen sound.roarVol'], ['Centipede falls', 'sound.downStyle sound.downPitch sound.downLen sound.downVol'], ['Capture', 'sound.burstStyle sound.burstPitch sound.burstLen sound.burstVol'], ['Dive', 'sound.diveStyle sound.divePitch sound.diveLen sound.diveVol'], ['Tackle', 'sound.tackleStyle sound.tacklePitch sound.tackleLen sound.tackleVol'], ['Jump', 'sound.jumpStyle sound.jumpPitch sound.jumpLen sound.jumpVol'], ['Land', 'sound.landStyle sound.landPitch sound.landLen sound.landVol'], ['Knocked down', 'sound.knockStyle sound.knockPitch sound.knockLen sound.knockVol']]]
  ];

  // ---------------------------------------------------------------- toys and their values
  const decimals = (step) => (String(step).split('.')[1] || '').length;
  // boosts: a rule's short change on top of a knob (LAB.boost). The panel and saved mixes show the knob itself.
  const boosts = {};
  const eff = (id) => (boosts[id] ? boosts[id].v : values[id]);
  const isDefault = (t) => eff(t.id) === t.value;
  const run = (t, v) => { try { if (t.apply) t.apply(v); } catch (e) { console.error('Lab toy ' + t.id, e); } };
  function snap(t, v) {
    if (t.kind === 'onoff') return v ? 1 : 0;
    if (v === t.value) return v;   // the normal value always stays itself, even off the step grid
    const n = Math.round((v - t.min) / t.step) * t.step + t.min;
    return +Math.min(t.max, Math.max(t.min, n)).toFixed(decimals(t.step) + 2);
  }
  // toys marked setting (Dice, pausing) belong to the Lab, not to a mix: loading, saving and Reset leave them alone,
  // and they are remembered on this phone
  function settings() { try { return JSON.parse(localStorage.getItem('ha.lab.settings') || '{}') || {}; } catch (e) { return {}; } }
  function set(id, v, quiet) {
    const t = byId[id]; if (!t) return;
    const n = snap(t, v); if (n === values[id]) return;
    values[id] = n;
    if (t.setting) try { localStorage.setItem('ha.lab.settings', JSON.stringify({ ...settings(), [id]: n })); } catch (e) {}
    if (!boosts[id]) run(t, n);
    if (!quiet) draw();
  }
  const get = (id) => (id in values ? eff(id) : undefined);
  function boost(id, v, seconds) {
    const t = byId[id]; if (!t) return;
    const n = snap(t, v), had = boosts[id];
    boosts[id] = { v: n, until: performance.now() / 1000 + seconds };
    if (!had || had.v !== n) run(t, n);
  }
  function unboost(id) { if (!boosts[id]) return; delete boosts[id]; run(byId[id], values[id]); }
  function setAll(vals) {
    for (const id in boosts) unboost(id); for (const t of toys) if (!t.setting) set(t.id, vals && t.id in vals ? vals[t.id] : t.value, true); draw(); }
  const changed = () => { const o = {}; for (const t of toys) if (!t.setting && !isDefault(t)) o[t.id] = values[t.id]; return o; };
  const fmt = (t, v) => (t.fmt ? t.fmt(v) : t.kind === 'onoff' ? (v ? 'ON' : 'OFF') : v.toFixed(decimals(t.step)));
  const labelsOf = (vals) => { const l = {}; for (const id in vals) l[id] = byId[id].shelf + ' · ' + byId[id].label + ' ' + fmt(byId[id], vals[id]); return l; };

  // a shelf file calls LAB.shelf('time', 'Time', (game) => [ toy, toy, ... ]). A toy:
  //   { id, label, help, min, max, step, value (the normal value), kind: 'onoff' for a switch,
  //     apply(v) when it changes, frame(dt, v, now) every frame while it isn't normal,
  //     camera(camera, lookAt, v, now) after the game places the camera, while it isn't normal,
  //     dice: false to leave it out of Dice, fmt(v) to show the value its own way, help(v) for help that follows the value }
  const skips = {};
  const made = [];   // the shelves the files made, in order (the panel regroups them)
  window.LAB = {
    // btn(W, action, button): is this job's button down for wizard W? Without the Controls shelf it's just the button
    btn: (W, act, i) => { const gp = W && W.gp; return !!(gp && i != null && gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.3)); },
    tops: {},
    // btnName(job, button, W): the name of the button that job is on now ('L1', '✕'), for hints; null when it's on none
    btnName: (act, i) => ({ 0: '✕', 1: '○', 2: '□', 3: '△', 4: 'L1', 5: 'R1', 6: 'L2', 7: 'R2', 10: 'L3', 11: 'R3' })[i] || null,   // tops[shelfId](selectedRow): html shown above that shelf's rows
    game, get, set, boost, hitstop: 1, base: (id) => values[id],   // base: the knob itself, without a rule's boost
    // skip(owner, buttons): controller buttons a shelf takes from the game (null gives them back); every shelf's together
    skip(owner, list) { if (list && list.length) skips[owner] = list; else delete skips[owner];
      const all = new Set(); for (const k in skips) for (const b of skips[k]) all.add(b); game.padSkip = all.size ? all : null; },
    shelf(id, name, make) {
      let list = [];
      try { list = make(game) || []; } catch (e) { console.error('Lab shelf ' + id, e); }
      const sh = { id, name, toys: [] };
      for (const raw of list) {
        const t = { kind: 'num', step: 1, min: 0, max: 1, value: 0, ...raw, id: raw.id.includes('.') ? raw.id : id + '.' + raw.id, shelf: name };   // an id with a dot keeps its old name after moving shelf
        if (t.kind === 'onoff') { t.min = 0; t.max = 1; t.step = 1; }
        sh.toys.push(t); toys.push(t); byId[t.id] = t; values[t.id] = t.value;
        if (t.setting) { const v = settings()[t.id]; if (typeof v === 'number') values[t.id] = snap(t, v); }
      }
      made.push(sh);
    }
  };
  LAB.skip('lab', [8, 9]);   // Start (the Lab, which pauses) and Select (the pixel filter) are the Lab's, not the game's

  on('frame', (dt) => {
    const now = performance.now() / 1000;
    pollPad(now);
    for (const id in boosts) if (now >= boosts[id].until) unboost(id);
    for (const t of toys) if (t.frame && !isDefault(t)) { try { t.frame(dt, eff(t.id), now); } catch (e) { console.error('Lab toy ' + t.id, e); } }
  });
  on('camera', (cam, look) => {
    const now = performance.now() / 1000;
    for (const t of toys) if (t.camera && !isDefault(t)) { try { t.camera(cam, look, eff(t.id), now); } catch (e) { console.error('Lab toy ' + t.id, e); } }
  });

  // ---------------------------------------------------------------- pausing: the game's clock reads 0 while the Lab is open
  // (MOD.time keeps what the knobs set; only what the game reads changes, and only while paused)
  let realTime = game.MOD.time, paused = false, open = false;
  // the game's clock: paused while the Lab is open; LAB.hitstop (1 normally) slows it on top of whatever speed is set
  Object.defineProperty(game.MOD, 'time', { get: () => (paused ? 0 : realTime * LAB.hitstop), set: (v) => { realTime = v; }, enumerable: true, configurable: true });
  function syncPause() { paused = open && (values['lab.pause'] ?? 1) === 1; }

  // ---------------------------------------------------------------- saved things, kept as phone edits of game.json lab.*
  function keep(path, list) {
    try {
      const k = 'ha.game.' + folder, e = JSON.parse(localStorage.getItem(k) || 'null') || {};
      e.overrides = e.overrides || {}; e.overrides[path] = list; e.dirty = true; e.edited = Date.now();
      localStorage.setItem(k, JSON.stringify(e)); return true;
    } catch (err) { say('Could not save on this phone'); return false; }
  }
  // prototypes: they show in the Studio's Lab tab
  const protos = () => (Array.isArray(data.prototypes) ? data.prototypes : []);
  function keepProtos(list) { data.prototypes = list; keep('lab.prototypes', list); }
  // ideas: jotted down here, they show in the Studio's Lab tab (ones Claude has built are listed in lab.done)
  function idea() {
    const t = prompt('Your idea:', ''); if (!t || !t.trim()) return;
    const done = new Set(data.done || []), list = (Array.isArray(data.ideas) ? data.ideas : []).filter(x => !done.has(x.id));
    list.unshift({ id: 'i' + Date.now().toString(36), text: t.trim().slice(0, 600), made: Date.now() });
    data.ideas = list; if (keep('lab.ideas', list)) say('Idea kept: it is in the Studio, under Lab');
  }
  const ideasNow = () => { const done = new Set(data.done || []); return (Array.isArray(data.ideas) ? data.ideas : []).filter(x => !done.has(x.id)); };
  // the start mix: knobs the game starts with (and Reset goes back to)
  const startVals = () => (data.start && data.start.values) || null;
  function setStart() {
    const vals = changed();
    data.start = Object.keys(vals).length ? { values: vals, labels: labelsOf(vals), made: Date.now() } : {};
    if (keep('lab.start', data.start)) say(Object.keys(vals).length ? 'The game now starts like this' : 'The game now starts plain');
  }
  function clearStart() { data.start = {}; if (keep('lab.start', {})) say('The game now starts plain'); }
  let playing = null;   // the prototype or preset loaded last
  function load(p) { push(); setAll(p.values || {}); playing = p.name; presetAt = -1; say('Playing ' + p.name); }
  function save() {
    const vals = changed();
    if (!Object.keys(vals).length) { say('Turn some knobs first'); return; }
    const name = prompt('Name this prototype', playing ? playing + ' 2' : 'Prototype ' + (protos().length + 1));
    if (name === null || !name.trim()) return;
    keepProtos([...protos(), { id: 'p' + Date.now().toString(36), name: name.trim().slice(0, 40), note: '', made: Date.now(), values: vals, labels: labelsOf(vals) }]);
    playing = name.trim().slice(0, 40); say('Saved ' + playing);
  }

  // presets: whole mixes to flip between while playing. Each stands alone: loading one puts every other knob back
  // to normal (not to the start mix). They are not prototypes and don't show in the Studio.
  // They live in their own file on GitHub (<game>/presets.json) and travel between devices by themselves: opening the
  // Lab fetches the latest, and saving, updating or deleting one sends that change straight to GitHub with the token
  // from Settings > GitHub (same site, so the game can read it). Without a token, changes wait on this device and go up
  // the next time the Lab opens with one. The last list seen is kept on the device for playing offline.
  const CK = 'ha.lab.presets.' + folder, PK = 'ha.lab.presetsPending.' + folder, MK = 'ha.lab.presetsMine.' + folder;
  const readLS = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  const writeLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  let cloud = readLS(CK, null);
  if (!Array.isArray(cloud)) cloud = Array.isArray(data.presets) ? data.presets : [];   // before the first fetch (an old game.json may still carry some)
  for (const p of cloud) if (!p.id) p.id = 's' + Math.random().toString(36).slice(2, 10);
  const presets = () => cloud;
  const ghSettings = () => { const st = readLS('ha.settings', {}); return { token: st.token || '', repo: st.repo || 'pinchlemon/home-arcade', branch: st.branch || 'main' }; };
  const enc = (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o, null, 2) + '\n')));
  const dec = (b) => JSON.parse(decodeURIComponent(escape(atob(b.replace(/\s/g, '')))));
  async function siteList() {   // the copy that came with the site (and is kept for offline)
    try { const r = await fetch('presets.json', { cache: 'no-store' }); if (r.ok) { const d = await r.json(); return Array.isArray(d.presets) ? d.presets : null; } } catch (e) {}
    return null;
  }
  async function ghFile() {   // the presets file on GitHub: { list, sha } (sha null when there is none yet)
    const g = ghSettings(), h = { Accept: 'application/vnd.github+json' }; if (g.token) h.Authorization = 'Bearer ' + g.token;
    const r = await fetch('https://api.github.com/repos/' + g.repo + '/contents/' + folder + '/presets.json?ref=' + g.branch + '&t=' + Date.now(), { headers: h, cache: 'no-store' });
    if (r.status === 404) return { list: null, sha: null };
    if (!r.ok) throw new Error('GitHub ' + r.status);
    const j = await r.json(), d = dec(j.content); return { list: Array.isArray(d.presets) ? d.presets : [], sha: j.sha };
  }
  const applyOp = (list, op) => {   // one change to a list: add or replace a preset (by id), or delete one
    if (op.del) return list.filter((x) => x.id !== op.del);
    const i = list.findIndex((x) => x.id === op.p.id); const out = list.slice(); if (i >= 0) out[i] = op.p; else out.push(op.p); return out;
  };
  // changes made on this device stay on top of any list from GitHub until a list from GitHub shows them: an answer
  // that set off before the change (the sync when the Lab opens, GitHub a moment behind) can't take it away again
  let mine = readLS(MK, []);
  const shows = (list, op) => (op.del ? !list.some((x) => x.id === op.del) : list.some((x) => x.id === op.p.id && (x.made || 0) >= (op.p.made || 0)));
  function fromGitHub(list) { mine = mine.filter((op) => !shows(list, op)); writeLS(MK, mine); return mine.reduce(applyOp, list); }
  let status = '';   // how the last sync went, under New preset
  const clock = () => new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function sendOps(ops) {   // apply the changes to the newest file on GitHub and write it back (again if someone wrote in between)
    const g = ghSettings(); if (!g.token) throw new Error('no token');
    for (let tries = 0; tries < 6; tries++) {
      if (tries) await sleep(700 * tries);   // GitHub can be a moment behind its own last write: give it time
      const f = await ghFile(); let list = f.list || (await siteList()) || (Array.isArray(data.presets) ? data.presets : []);
      for (const op of ops) list = applyOp(list, op);
      const body = { message: 'Lab presets (' + folder + '): ' + ops.map((o) => (o.del ? 'delete ' + (o.name || o.del) : (o.update ? 'update ' : 'save ') + o.p.name)).join(', '),
        content: enc({ presets: list }), branch: g.branch }; if (f.sha) body.sha = f.sha;
      const r = await fetch('https://api.github.com/repos/' + g.repo + '/contents/' + folder + '/presets.json', { method: 'PUT', cache: 'no-store',
        headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + g.token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (r.ok) return list;
      if (r.status !== 409 && r.status !== 422) throw new Error(r.status === 401 ? 'GitHub did not accept the token' : 'GitHub ' + r.status);
    }
    throw new Error('GitHub was busy, try again');
  }
  let syncing = false;
  async function syncPresets(quiet) {   // send anything waiting, then take GitHub's list as the one to show
    if (syncing) return; syncing = true;
    try {
      // presets kept the old way (a phone edit of game.json lab.presets, not pushed yet) join the shared file once
      const old = readLS('ha.game.' + folder, null), oldList = old && old.overrides && Array.isArray(old.overrides['lab.presets']) ? old.overrides['lab.presets'] : null;
      let pending = readLS(PK, []);
      if (oldList) pending = [...oldList.map((p) => ({ p })), ...pending];
      if (pending.length && ghSettings().token) {
        cloud = fromGitHub(await sendOps(pending)); writeLS(PK, []);
        if (oldList) { delete old.overrides['lab.presets']; writeLS('ha.game.' + folder, old); }
        if (!quiet) say('Presets sent to GitHub');
      } else {
        let list = null;
        try { list = (await ghFile()).list || (await siteList()); }
        catch (e) { list = await siteList(); if (!list) throw e; }   // offline: the copy the site came with
        if (Array.isArray(list)) cloud = pending.reduce(applyOp, fromGitHub(list));
      }
      writeLS(CK, cloud); status = (ghSettings().token ? 'Shared through GitHub' : 'No GitHub token on this device: presets stay here') + ' · checked ' + clock(); draw();
    } catch (e) { status = 'Could not reach GitHub (' + e.message + ') · ' + clock(); draw(); if (!quiet) say(e.message === 'no token' ? 'Kept on this device: add a GitHub token in Settings to share presets' : 'Presets: ' + e.message); }
    finally { syncing = false; }
  }
  function keepPresetOp(op) {   // change the list here at once, then send it
    mine = [...mine, op]; writeLS(MK, mine); cloud = applyOp(cloud, op); writeLS(CK, cloud); draw();
    const what = op.del ? (op.name || 'Preset') + ' deleted' : op.p.name + (op.update ? ' updated' : ' saved');
    if (!ghSettings().token) { writeLS(PK, [...readLS(PK, []), op]); status = what + ' on this device only: add a GitHub token in Settings to share it'; draw(); return; }
    status = 'Sending ' + (op.del ? op.name || 'the change' : op.p.name) + ' to GitHub…'; draw();
    sendOps([op]).then((list) => { cloud = fromGitHub(list); writeLS(CK, cloud); status = what + ' · on GitHub ' + clock(); say(what + ' · on all your devices'); draw(); })
      .catch((e) => { writeLS(PK, [...readLS(PK, []), op]); status = what + ' here, but GitHub said: ' + e.message + '. It goes up next time the Lab opens'; say('Could not reach GitHub (' + e.message + ')'); draw(); });
  }
  setTimeout(() => syncPresets(true), 1500);   // after the game has started
  LAB.presetsApi = { list: () => cloud, add: () => newPreset(), update: (i) => updatePreset(i), drop: (i) => dropPreset(i), sync: () => syncPresets(false) };   // for tests and other tools
  let presetAt = -1;   // the preset loaded last
  function newPreset() {
    const vals = changed();
    if (!Object.keys(vals).length) { say('Turn some knobs first'); return; }
    const name = prompt('Name this preset', 'Preset ' + (presets().length + 1));
    if (name === null || !name.trim()) return;
    const p = { id: 's' + Date.now().toString(36), name: name.trim().slice(0, 40), values: vals, labels: labelsOf(vals), made: Date.now() };
    keepPresetOp({ p }); presetAt = presets().length - 1; playing = p.name; say('Preset ' + p.name + ' kept');
  }
  function updatePreset(i) {
    const p = presets()[i], vals = changed(); if (!p) return;
    if (!confirm('Replace ' + p.name + ' with the knobs as they are now?')) return;
    keepPresetOp({ p: { ...p, values: vals, labels: labelsOf(vals), made: Date.now() }, update: true }); presetAt = i; playing = p.name; say(p.name + ' updated');
  }
  function dropPreset(i) {
    const p = presets()[i]; if (!p || !confirm('Delete the preset ' + p.name + '?')) return;
    keepPresetOp({ del: p.id, name: p.name }); if (presetAt === i) presetAt = -1; else if (presetAt > i) presetAt--;
    say(p.name + ' deleted');
  }
  function loadPreset(i) {
    const p = presets()[i]; if (!p) return;
    push(); setAll(p.values || {}); presetAt = i; playing = p.name; say('Preset ' + p.name); toast(p.name, i);
  }
  // D-pad left and right while playing (the game doesn't use them), or [ and ] on a keyboard
  function stepPreset(dir) {
    const n = presets().length; if (!n) { toast('No presets yet', -1); return; }
    loadPreset(presetAt < 0 ? (dir > 0 ? 0 : n - 1) : (presetAt + dir + n) % n);
  }

  // pinned knobs: the ones you reach for, on the first shelf (kept on this phone)
  const pins = () => { try { const l = JSON.parse(localStorage.getItem('ha.lab.pins') || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
  function pin(t) {
    if (!t || t.setting) return;
    const l = pins(), i = l.indexOf(t.id);
    if (i >= 0) l.splice(i, 1); else l.push(t.id);
    try { localStorage.setItem('ha.lab.pins', JSON.stringify(l)); } catch (e) {}
    say(i >= 0 ? t.label + ' unpinned' : t.label + ' pinned');
  }

  // ---------------------------------------------------------------- Dice, Undo, Reset, back to normal
  const DICE_ALL = 11;
  const undo = [];
  function push() { undo.push({ ...values }); if (undo.length > 30) undo.shift(); }
  function dice() {
    push(); let n = 0;
    const sh = shelf(), only = (values['dice.from'] ?? 0) === 1 && sh.kind === 'toys';
    const pool = toys.filter(t => !t.setting && t.dice !== false && !(t.kind === 'onoff' && t.dice !== true) && (!only || sh.toys.includes(t)));
    const want = values['dice.count'] ?? 3;
    if (want >= DICE_ALL) {   // the old way: each knob has a fair chance
      for (const t of pool) if (Math.random() < 0.45) { set(t.id, t.min + Math.random() * (t.max - t.min), true); n++; }
    } else {
      for (let k = 0; k < want && pool.length; k++) {
        const t = pool.splice(Math.floor(Math.random() * pool.length), 1)[0], was = values[t.id];
        for (let tries = 0; tries < 6 && values[t.id] === was; tries++) set(t.id, t.min + Math.random() * (t.max - t.min), true);   // make it really move
        n++;
      }
    }
    draw(); say('Rolled ' + n + ' knob' + (n === 1 ? '' : 's') + (only ? ' on ' + sh.name : ''));
  }
  function back() { const v = undo.pop(); if (!v) { say('Nothing to undo'); return; } setAll(v); say('Undone'); }
  function reset() { push(); const s = startVals(); setAll(s); playing = null; presetAt = -1; say(s ? 'Back to your start mix' : 'Back to normal'); }
  function normal(t) { if (!t || values[t.id] === t.value) return; push(); set(t.id, t.value); say(t.label + ' back to normal'); }

  // ---------------------------------------------------------------- the shelves the panel shows
  // kind: toys (knobs, maybe with headings), pinned, now (knobs not at normal), presets, saved, ideas
  let shelves = [];
  function build() {
    const placed = new Set(), out = [{ id: 'pinned', name: 'Pinned', kind: 'pinned' }, { id: 'presets', name: 'Presets', kind: 'presets' }, { id: 'now', name: 'On now', kind: 'now' }];
    for (const [id, name, groups] of LAYOUT) {
      const sh = { id, name, kind: 'toys', toys: [], heads: {} };
      for (const [head, ids] of groups) {
        const list = ids.split(' ').map(x => byId[x]).filter(t => t && !placed.has(t.id));   // a setting can sit on a shelf too
        if (!list.length) continue;
        sh.heads[sh.toys.length] = head;
        for (const t of list) { placed.add(t.id); t.shelf = name; sh.toys.push(t); }
      }
      if (sh.toys.length) out.push(sh);
    }
    // knobs LAYOUT doesn't place (from a new shelf file, say), under the name of the shelf that made them
    const more = { id: 'more', name: 'More', kind: 'toys', toys: [], heads: {} };
    for (const m of made) {
      const list = m.toys.filter(t => !t.setting && !placed.has(t.id));
      if (!list.length) continue;
      more.heads[more.toys.length] = m.name; more.toys.push(...list);
    }
    if (more.toys.length) out.push(more);
    out.push({ id: 'saved', name: 'Saved', kind: 'saved' }, { id: 'ideas', name: 'Ideas', kind: 'ideas' });
    const lab = { id: 'lab', name: 'Lab settings', kind: 'toys', toys: toys.filter(t => t.setting && !placed.has(t.id)), heads: { 0: 'Dice', 2: 'Lab', 3: 'Speed' } };
    if (lab.toys.length) out.push(lab);
    shelves = out;
  }
  const shelf = () => shelves[Math.min(shelfAt, shelves.length - 1)] || { kind: 'none', name: '' };
  function rowsOf(sh) {
    if (sh.kind === 'toys') return sh.toys;
    if (sh.kind === 'pinned') return pins().map(id => byId[id]).filter(Boolean);
    if (sh.kind === 'now') return shelves.flatMap(s => (s.kind === 'toys' ? s.toys : [])).filter(t => !t.setting && values[t.id] !== t.value);
    if (sh.kind === 'presets') return [{ add: true }, ...presets()];
    if (sh.kind === 'saved') return [{ start: true }, { add: true }, ...protos()];
    if (sh.kind === 'ideas') return [{ add: true }, ...ideasNow()];
    return [];
  }
  const knobShelf = (sh) => sh.kind === 'toys' || sh.kind === 'pinned' || sh.kind === 'now';
  function turn(t, dir, big) {
    if (t.kind === 'onoff') { set(t.id, values[t.id] ? 0 : 1); return; }
    if (big === 'end') { set(t.id, dir < 0 ? t.min : t.max); return; }
    set(t.id, values[t.id] + dir * t.step * (big ? 5 : 1));
  }

  // ---------------------------------------------------------------- the panel
  // the look follows the app (app/app.css): dark plates, black wells and readouts, Hedron Sans, a ring for what's picked
  if (!document.getElementById('chakra-petch')) {
    const f = document.createElement('style'); f.id = 'chakra-petch';
    f.textContent = "@font-face{font-family:'Hedron Sans';font-weight:400;font-display:swap;src:url(../app/fonts/HedronSans-Regular.woff2) format('woff2')}@font-face{font-family:'Hedron Sans';font-weight:500;font-display:swap;src:url(../app/fonts/HedronSans-Medium.woff2) format('woff2')}@font-face{font-family:'Hedron Sans';font-weight:600;font-display:swap;src:url(../app/fonts/HedronSans-SemiBold.woff2) format('woff2')}@font-face{font-family:'Hedron Sans';font-weight:700;font-display:swap;src:url(../app/fonts/HedronSans-Bold.woff2) format('woff2')}"; document.head.appendChild(f);
  }
  const css = document.createElement('style');
  css.textContent = `
  .lab-btn{position:fixed;top:calc(52px + env(safe-area-inset-top,0px));right:max(16px, env(safe-area-inset-right,0px));font:inherit;font-size:10px;letter-spacing:.08em;color:#ffd36a;background:var(--panel);border:1px solid var(--line);padding:7px 10px;cursor:pointer;z-index:20;max-width:40vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  body.duel .lab-btn{top:calc(12px + env(safe-area-inset-top,0px));right:auto;left:50%;transform:translateX(-50%)}
  .lab{--acc:#ffd23f;--t:#e4e2dc;--mu:#b8b6b0;--di:#8f8d88;--edge:rgba(255,255,255,.10);
    position:fixed;z-index:30;top:calc(8px + env(safe-area-inset-top,0px));bottom:calc(8px + env(safe-area-inset-bottom,0px));right:max(8px, env(safe-area-inset-right,0px));width:min(330px,82vw);
    display:flex;flex-direction:column;border-radius:10px;overflow:hidden;color:var(--t);font-family:Hedron Sans,system-ui,sans-serif;font-size:12px;letter-spacing:0;touch-action:manipulation;
    background:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,.015) 40%,rgba(0,0,0,.15)),#0f0f12;border:1px solid var(--edge);box-shadow:inset 0 1px 0 rgba(255,255,255,.14),0 8px 24px rgba(0,0,0,.55)}
  .lab[hidden]{display:none}
  .lab button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer;letter-spacing:inherit;-webkit-tap-highlight-color:transparent}
  .lab svg{display:block;flex:none}
  .lab .k{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:5px;height:30px;min-width:30px;padding:0 8px;border-radius:6px;font-size:10px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;white-space:nowrap;flex:none;
    background:linear-gradient(180deg,rgba(255,255,255,.09),rgba(255,255,255,.02)),#16161a;border:1px solid var(--edge);box-shadow:inset 0 1px 0 rgba(255,255,255,.12)}
  .lab .k:active,.lab .k.lit{box-shadow:inset 0 0 0 1.5px var(--acc)}
  .lab .k.ic{padding:0;width:30px}
  .lab .k.acc{color:var(--acc)}
  .lab-top{display:flex;align-items:center;gap:5px;padding:8px 8px 7px;border-bottom:1px solid var(--edge)}
  .lab-top .nm{flex:1;min-width:0;height:30px;border-radius:6px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#000;box-shadow:inset 0 4px 6px #000;border:1px solid;border-color:rgba(255,255,255,.3) rgba(255,255,255,.08) rgba(0,0,0,.6) rgba(255,255,255,.18)}
  .lab-top .nm b{font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--acc);line-height:1.1;white-space:nowrap}
  .lab-top .nm small{font-size:8px;letter-spacing:.14em;color:var(--di);line-height:1.2;white-space:nowrap}
  .lab-rows{flex:1;overflow-y:auto;padding:4px 6px}
  .lab-head{padding:9px 6px 3px;font-size:9px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:var(--di)}
  .lab-row{position:relative;display:flex;align-items:center;gap:5px;min-height:38px;padding:3px 6px;border-radius:6px}
  .lab-row.on{background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1.5px var(--acc)}
  .lab-row .lb{flex:1;min-width:0;text-align:left;min-height:38px;display:flex;flex-direction:column;justify-content:center}
  .lab-row .lb b{display:block;font-size:12px;font-weight:600;color:var(--t);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .lab-row.moved .lb b{color:var(--acc)}
  .lab-row{flex-wrap:wrap}
  .lab-row i.help{flex:1 0 100%;font-style:normal;color:var(--mu);font-size:10px;line-height:1.35;padding:0 0 3px}
  .lab-row .lb i{display:block;font-style:normal;color:var(--mu);font-size:10px;line-height:1.35;margin-top:1px}
  .lab-row .lb i.clip{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .lab-row .bar{display:block;height:3px;border-radius:2px;background:rgba(255,255,255,.1);margin-top:4px;position:relative}
  .lab-row .bar span{position:absolute;left:0;top:0;bottom:0;border-radius:2px;background:var(--acc)}
  .lab-row .bar em{position:absolute;top:-2px;width:1px;height:7px;background:var(--t)}
  .lab-row .pin{position:absolute;left:1px;top:50%;margin-top:-5px;width:2px;height:10px;background:var(--acc);border-radius:1px}
  .lab .vl{display:inline-flex;align-items:center;justify-content:center;flex:none;height:30px;width:72px;padding:0 4px;border-radius:5px;background:#000;box-shadow:inset 0 4px 6px #000;border:1px solid;border-color:rgba(255,255,255,.3) rgba(255,255,255,.08) rgba(0,0,0,.6) rgba(255,255,255,.18);
    font-size:11px;font-weight:700;letter-spacing:.06em;color:var(--acc);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .lab .sw{width:136px}
  .lab-empty{padding:14px 8px;color:var(--mu);line-height:1.5;font-size:11px}
  .lab-act{display:grid;grid-template-columns:repeat(5,1fr);gap:5px;padding:7px 8px;border-top:1px solid var(--edge)}
  .lab-act .k{height:32px;padding:0 3px;gap:4px;font-size:9px;letter-spacing:.06em}
  .lab-say{padding:0 10px 5px;min-height:15px;color:#7dff6a;font-size:10px;letter-spacing:.04em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .lab-hint{padding:0 10px 8px;color:var(--di);font-size:9px;line-height:1.45}
  body:not(.pad) .lab-hint{display:none}
  .lab-grid{position:absolute;top:46px;left:0;right:0;bottom:0;z-index:2;background:#0b0b0e;padding:8px;display:grid;grid-template-columns:1fr 1fr;gap:6px;align-content:start;overflow-y:auto}
  .lab-grid .k{height:34px;justify-content:flex-start;padding:0 10px;font-size:10px}
  .lab-grid .k.here{color:var(--acc)}
  .lab-grid .k small{margin-left:auto;color:var(--acc);font-weight:700}
  .lab.mini{top:auto;left:50%;right:auto;transform:translateX(-50%);bottom:calc(10px + env(safe-area-inset-bottom,0px));width:min(560px,94vw)}
  .lab-mini{display:flex;align-items:center;gap:5px;padding:7px 8px}
  .lab-mini .lb{flex:1;min-width:0;padding-left:4px}
  .lab-mini .lb small{display:block;font-size:8px;letter-spacing:.14em;text-transform:uppercase;color:var(--di);white-space:nowrap}
  .lab-mini .lb b{display:block;font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .lab-mini.moved .lb b{color:var(--acc)}
  .lab-toast{position:fixed;z-index:25;left:50%;bottom:calc(18px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);border-radius:8px;font-family:Hedron Sans,system-ui,sans-serif;font-size:12px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;padding:8px 14px;white-space:nowrap;pointer-events:none;color:#ffd23f;
    background:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,.015) 40%,rgba(0,0,0,.15)),#0f0f12;border:1px solid rgba(255,255,255,.10);box-shadow:inset 0 1px 0 rgba(255,255,255,.14),0 8px 24px rgba(0,0,0,.55)}
  .lab-toast[hidden]{display:none}`;
  document.head.appendChild(css);
  const btn = document.createElement('button');
  btn.className = 'lab-btn'; btn.type = 'button'; btn.textContent = 'LAB';
  // the PHONE PAD and PS5 PAD chips go in a row to the left of this button, whatever its width (it shows the preset's name)
  let chipKey = '';
  setInterval(() => {
    const b = btn.getBoundingClientRect(), pp = document.querySelector('.pp-chip'), ps = document.querySelector('.ps-chip');
    const key = [b.left, b.top, b.height, !!pp, !!ps, pp && pp.offsetWidth, getComputedStyle(btn).display].join();
    if (key === chipKey) return; chipKey = key;
    const hide = !b.width;   // the button is away (the duel): back where the chips were made to sit
    let right = innerWidth - b.left + 8;
    for (const c of [pp, ps]) {
      if (!c) continue;
      if (hide) { c.style.right = c.style.top = ''; continue; }
      c.style.right = right + 'px'; c.style.top = (b.top + (b.height - c.offsetHeight) / 2) + 'px';
      right += c.offsetWidth + 8;
    }
  }, 300);
  const panel = document.createElement('div');
  panel.className = 'lab'; panel.hidden = true; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Lab');
  const tip = document.createElement('div'); tip.className = 'lab-toast'; tip.hidden = true; let tipT = 0;
  function toast(text, i) {
    tip.textContent = i >= 0 ? text + '  ·  ' + (i + 1) + '/' + presets().length : text; tip.hidden = false;
    clearTimeout(tipT); tipT = setTimeout(() => { tip.hidden = true; }, 1400);
  }
  document.body.append(btn, panel, tip);
  btn.addEventListener('click', () => toggle());
  ['pointerdown', 'pointermove', 'pointerup'].forEach(ev => panel.addEventListener(ev, e => e.stopPropagation()));

  // the app's pixel icons (app/js/pixel.js), with words until they load
  let PX = null;
  import(new URL('../app/js/pixel.js', location.href).href).then(m => { PX = m; draw(); }).catch(() => {});
  const OWN = {
    pin: ['0011100', '0111110', '0011100', '0011100', '1111111', '0001000', '0001000'],
    dice: ['1111111', '1000001', '1010101', '1000001', '1010101', '1000001', '1111111'],
    small: ['0000000', '0000000', '0000000', '0000000', '1111111', '1000001', '1111111'],
    big: ['1111111', '1000001', '1000001', '1000001', '1000001', '1000001', '1111111'],
    x: ['1000001', '0100010', '0010100', '0001000', '0010100', '0100010', '1000001']
  };
  const ic = (name, color = '#e4e2dc', word = '') => {
    if (!PX) return word;
    if (OWN[name]) return PX.svgRows(OWN[name], color);
    return PX.G && PX.G[name] ? PX.icon(name, color) : word;
  };

  let mini = false, shelfAt = 3, sel = 0, sayText = '', sayT = 0, unblockWhenUp = false, grid = false, gridAt = 0;
  function toggle(want) {
    open = want === undefined ? !open : want; panel.hidden = !open; grid = false; if (!open) helpOpen.clear(); if (open) syncPresets(true);   // the newest presets from your other devices
    if (open) { game.blockPad = true; unblockWhenUp = false; draw(); } else unblockWhenUp = true;   // the game gets the controller back once you let go
    syncPause();
  }
  function say(t) { sayText = t; sayT = performance.now(); draw(); }
  function goShelf(i) { shelfAt = (i + shelves.length) % shelves.length; sel = 0; grid = false; helpOpen.clear(); draw(); }
  // help opened by a click or tap stays open, so rows above never shrink and nothing moves under the pointer; the
  // knob you're on always shows its help (the controller's way), and moving with the controller closes the others
  const helpOpen = new Set();

  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const control = (t) => (t.kind === 'onoff' ? `<button class="k sw acc" data-flip="${t.id}">${esc(fmt(t, values[t.id]))}</button>`
    : `<button class="k ic" data-dec="${t.id}" aria-label="Less ${esc(t.label)}">${ic('minus', '#e4e2dc', '-')}</button><span class="vl">${esc(fmt(t, values[t.id]))}</span><button class="k ic" data-inc="${t.id}" aria-label="More ${esc(t.label)}">${ic('plus', '#e4e2dc', '+')}</button>`);
  function knobRow(t, i, lit) {
    const v = values[t.id], moved = v !== t.value, pinned = pins().includes(t.id);
    const k = (x) => ((x - t.min) / (t.max - t.min) * 100).toFixed(1) + '%';
    const bar = t.kind === 'onoff' ? '' : `<span class="bar"><span style="width:${k(v)}"></span><em style="left:${k(t.value)}"></em></span>`;
    // the knob you're on shows its help, its pin, and (when it isn't normal) a button to put it back
    const help = (lit || helpOpen.has(t.id)) && t.help ? `<i class="help">${esc(typeof t.help === 'function' ? t.help(v) : t.help)}</i>` : '';
    const open1 = lit || helpOpen.has(t.id), extra = open1 ? (t.setting ? '' : `<button class="k ic${pinned ? ' lit' : ''}" data-pin="${t.id}" aria-label="${pinned ? 'Unpin' : 'Pin'} ${esc(t.label)}">${ic('pin', pinned ? '#ffd23f' : '#8f8d88', 'P')}</button>`)
      + (moved ? `<button class="k ic" data-normal="${t.id}" aria-label="Put ${esc(t.label)} back to normal">${ic('reset', '#e4e2dc', 'N')}</button>` : '') : '';
    return `<div class="lab-row${lit ? ' on' : ''}${moved ? ' moved' : ''}" data-i="${i}">${pinned ? '<span class="pin"></span>' : ''}<span class="lb"><b>${esc(t.label)}</b>${bar}</span>${extra}${control(t)}${help}</div>`;
  }

  function draw() {
    btn.textContent = playing ? 'LAB · ' + playing : 'LAB';
    if (!open || !shelves.length) return;
    const sh = shelf(), list = rowsOf(sh); sel = Math.min(sel, Math.max(0, list.length - 1));
    const lit = (i) => (i === sel ? ' on' : '');
    panel.classList.toggle('mini', mini);
    if (mini) {   // one slim bar: the knob you're on
      const t = knobShelf(sh) ? list[sel] : null;
      panel.innerHTML = `<div class="lab-mini${t && values[t.id] !== t.value ? ' moved' : ''}">
        <button class="k ic" data-row="-1" aria-label="Previous knob">${ic('up', '#e4e2dc', '^')}</button><button class="k ic" data-row="1" aria-label="Next knob">${ic('down', '#e4e2dc', 'v')}</button>
        <span class="lb"><small>${esc(sh.name)}${list.length ? ' · ' + (sel + 1) + '/' + list.length : ''}</small><b>${t ? esc(t.label) : 'Pick a shelf of knobs'}</b></span>
        ${t ? control(t) : ''}<button class="k ic" data-mini aria-label="Full panel">${ic('big', '#e4e2dc', '[]')}</button><button class="k ic" data-close aria-label="Close the Lab">${ic('x', '#e4e2dc', 'X')}</button></div>`;
      return;
    }
    let rows;
    if (sh.kind === 'saved') {
      const st = startVals();
      rows = `<div class="lab-row${lit(0)}" data-i="0"><span class="lb"><b>Start mix</b><i class="clip">${esc(st ? Object.values(data.start.labels || {}).join(' · ') : 'The game starts plain. SET makes it start with the knobs as they are now.')}</i></span><button class="k" data-start="set">SET</button>${st ? '<button class="k" data-start="clear">CLEAR</button>' : ''}</div>`
        + `<div class="lab-row${lit(1)}" data-i="1"><span class="lb"><b>New prototype</b><i>Keeps the knobs as they are now. Prototypes also show in the Studio, under Lab.</i></span><button class="k acc" data-do="save">SAVE</button></div>`
        + (list.length > 2 ? '<div class="lab-head">Prototypes</div>' + list.slice(2).map((p, k) => `<div class="lab-row${lit(k + 2)}" data-i="${k + 2}"><button class="lb" data-load="${k}"><b>${esc(p.name)}</b><i class="clip">${esc(p.note || Object.values(p.labels || {}).join(' · ') || '')}</i></button><button class="k acc" data-load="${k}">${ic('play', '#ffd23f', '')}PLAY</button></div>`).join('') : '');
    } else if (sh.kind === 'presets') {
      rows = `<div class="lab-row${lit(0)}" data-i="0"><span class="lb"><b>New preset</b><i>${esc(status || 'Keeps the knobs as they are now. While playing, D-pad left and right flip between presets.')}</i></span><button class="k acc" data-preset="new">SAVE</button></div>`
        + (list.length > 1 ? list.slice(1).map((p, k) => `<div class="lab-row${lit(k + 1)}" data-i="${k + 1}"><button class="lb" data-preset="${k}"><b${k === presetAt ? ' style="color:#7dff6a"' : ''}>${esc(p.name)}</b><i class="clip">${esc(Object.keys(p.values || {}).length + ' knobs: ' + Object.values(p.labels || {}).map(x => x.split(' · ').pop()).join(' · '))}</i></button><button class="k" data-pkeep="${k}" aria-label="Replace ${esc(p.name)} with the knobs as they are now">SET</button><button class="k ic" data-pdrop="${k}" aria-label="Delete ${esc(p.name)}">${ic('trash', '#e4e2dc', 'X')}</button><button class="k acc" data-preset="${k}">LOAD</button></div>`).join('')
          : '<div class="lab-empty">No presets yet. Turn some knobs, then SAVE here. Each preset is the whole mix: loading one puts every other knob back to normal.</div>');
    } else if (sh.kind === 'ideas') {
      rows = `<div class="lab-row${lit(0)}" data-i="0"><span class="lb"><b>New idea</b><i>A mechanic or look to try. Ideas also show in the Studio, under Lab.</i></span><button class="k acc" data-do="idea">ADD</button></div>`
        + list.slice(1).map((it, k) => `<div class="lab-row${lit(k + 1)}" data-i="${k + 1}"><span class="lb"><b>Idea ${list.length - 1 - k}</b><i style="color:var(--t)">${esc(it.text)}</i></span></div>`).join('');
    } else if (!list.length) {
      rows = `<div class="lab-empty">${sh.kind === 'pinned' ? 'Nothing pinned yet. Pick a knob on any shelf and press its pin (L3 on the controller): it shows up here.' : 'Everything is normal. Knobs you turn show up here, so you can see what is on and put things back.'}</div>`;
    } else {
      rows = (LAB.tops[sh.id] ? LAB.tops[sh.id](sel) : '') + list.map((t, i) => (sh.heads && sh.heads[i] ? `<div class="lab-head">${esc(typeof sh.heads[i] === 'function' ? sh.heads[i]() : sh.heads[i])}</div>` : '') + knobRow(t, i, i === sel)).join('');
    }
    const fresh = performance.now() - sayT < 2500 ? sayText : (playing ? 'Playing ' + playing : '');
    const oldRows = panel.querySelector('.lab-rows'), keepTop = oldRows && panel.dataset.shelf === sh.id ? oldRows.scrollTop : 0;
    panel.dataset.shelf = sh.id;
    const count = (s) => (s.kind === 'now' ? rowsOf(s).length : s.kind === 'pinned' ? pins().length : s.kind === 'presets' ? presets().length : 0);
    const gridHtml = grid ? `<div class="lab-grid">${shelves.map((s, i) => `<button class="k${i === shelfAt ? ' here' : ''}${i === gridAt ? ' lit' : ''}" data-go="${i}">${esc(s.name)}${count(s) ? `<small>${count(s)}</small>` : ''}</button>`).join('')}</div>` : '';
    panel.innerHTML = `<div class="lab-top"><button class="k ic" data-sh="-1" aria-label="Previous shelf">${ic('left', '#e4e2dc', '<')}</button><button class="nm" data-grid aria-label="All shelves"><b>${esc(sh.name)}</b><small>${shelfAt + 1} / ${shelves.length} · ALL SHELVES</small></button><button class="k ic" data-sh="1" aria-label="Next shelf">${ic('right', '#e4e2dc', '>')}</button><button class="k ic" data-mini aria-label="Small panel">${ic('small', '#e4e2dc', '_')}</button><button class="k ic" data-close aria-label="Close the Lab">${ic('x', '#e4e2dc', 'X')}</button></div>
      <div class="lab-rows">${rows}</div>${gridHtml}
      <div class="lab-say">${esc(fresh)}</div>
      <div class="lab-act"><button class="k" data-do="dice">${ic('dice', '#ffd23f', '')}DICE</button><button class="k" data-do="back">${ic('undo', '#e4e2dc', '')}UNDO</button><button class="k" data-do="reset">${ic('reset', '#e4e2dc', '')}RESET</button><button class="k" data-do="save">SAVE</button><button class="k" data-do="idea">IDEA</button></div>
      <div class="lab-hint">Up down pick · Left right turn (hold R2: ×5, L2: to the end) · L1 R1 shelf, hold for all · Cross switch, play · Square back to normal · L3 pin · R3 small · Triangle dice · Select undo · Start or Circle close</div>`;
    panel.querySelector('.lab-rows').scrollTop = keepTop;   // a change further down keeps the list where it was
    if (anchor && performance.now() - anchor.t > 500) anchor = null;
    if (anchor) {   // clicked or tapped: keep what was pressed under the pointer, though the rows above it changed height
      const el = anchor.sel && panel.querySelector(anchor.sel), rowsEl = panel.querySelector('.lab-rows');
      if (el && rowsEl.contains(el)) rowsEl.scrollTop += el.getBoundingClientRect().top - anchor.top;
      return;   // (kept a moment: one press can redraw more than once)
    }
    const onRow = panel.querySelector('.lab-row.on'); if (onRow) onRow.scrollIntoView({ block: 'nearest' });
    const onTile = panel.querySelector('.lab-grid .k.lit'); if (onTile) onTile.scrollIntoView({ block: 'nearest' });
  }
  let anchor = null;
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('button,.lab-row'); if (!b) return;
    const d = b.dataset, r = e.target.closest('.lab-row');
    // what was pressed, to find again after the redraw: its own data attribute, or its row
    const attr = Object.keys(d)[0], q = attr ? '[data-' + attr.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()) + '="' + CSS.escape(d[attr]) + '"]' : null;
    anchor = { sel: r ? '.lab-row[data-i="' + r.dataset.i + '"]' + (q && b !== r ? ' ' + q : '') : q, top: b.getBoundingClientRect().top, t: performance.now() };
    if (r) { const was = rowsOf(shelf())[sel]; if (was && was.id) helpOpen.add(was.id); sel = +r.dataset.i; const t0 = rowsOf(shelf())[sel]; if (t0 && t0.id) helpOpen.add(t0.id); }   // its help opens below it and stays open (see helpOpen)
    if (d.sh) { goShelf(shelfAt + +d.sh); return; }
    if ('grid' in d) { grid = !grid; gridAt = shelfAt; draw(); return; }
    if (d.go !== undefined) { goShelf(+d.go); return; }
    if ('close' in d) { toggle(false); return; }
    if ('mini' in d) { mini = !mini; draw(); return; }
    if (d.row) { const n = rowsOf(shelf()).length; if (n) sel = (sel + +d.row + n) % n; }
    else if (d.dec) turn(byId[d.dec], -1);
    else if (d.inc) turn(byId[d.inc], 1);
    else if (d.flip) turn(byId[d.flip], 1);
    else if (d.pin) pin(byId[d.pin]);
    else if (d.normal) normal(byId[d.normal]);
    else if (d.load !== undefined) load(protos()[+d.load]);
    else if (d.preset !== undefined) (d.preset === 'new' ? newPreset() : loadPreset(+d.preset));
    else if (d.pkeep !== undefined) updatePreset(+d.pkeep);
    else if (d.pdrop !== undefined) dropPreset(+d.pdrop);
    else if (d.start) (d.start === 'set' ? setStart : clearStart)();
    else if (d.do) ({ dice, back, reset, save, idea })[d.do]();
    draw();
  });

  // ---------------------------------------------------------------- controller
  const prev = [], heldT = [], downAt = [];
  let stickT = 0, gridByHold = false, selUsed = false, startAt = 0;
  addEventListener('keydown', (e) => {   // a keyboard on the desktop
    if (e.repeat) return;
    if (e.code === 'Enter' && !open && LAB.startWants && LAB.startWants()) { LAB.startPress(); return; }   // Enter is Start on a keyboard
    if (e.code === 'KeyL') toggle(); else if (e.code === 'BracketLeft') stepPreset(-1); else if (e.code === 'BracketRight') stepPreset(1);
    else if (LAB.dpad && !open && /^Digit[1-4]$/.test(e.code)) LAB.dpad(['up', 'down', 'left', 'right'][+e.code[5] - 1]);   // team orders on 1 to 4
  });
  function pollPad(now) {
    const pads = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(g => g && g.connected);
    const gp = game.pad || pads[0];
    if (!gp) { if (unblockWhenUp) { game.blockPad = false; unblockWhenUp = false; } return; }
    const b = (i) => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5));
    const down = (i) => b(i) && !prev[i];
    const up = (i) => !b(i) && prev[i];
    const rep = (i) => { if (!b(i)) { heldT[i] = 0; return false; } if (!prev[i]) { heldT[i] = now + 0.35; return true; } if (now >= heldT[i]) { heldT[i] = now + 0.08; return true; } return false; };
    for (const i of [4, 5]) if (down(i)) downAt[i] = now;
    if (!open) {
      if (unblockWhenUp && ![0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].some(b)) { game.blockPad = false; unblockWhenUp = false; }
      // Start opens the Lab (and pauses); a tap of Select changes the pixel filter; Select + left/right flips presets
      // Start opens the Lab, except while a game waits for Start (LAB.startWants(): the Archon's Summon): then a tap is
      // that game's (LAB.startPress()), and holding Start a moment still opens the Lab
      if (LAB.startWants && LAB.startWants()) {
        if (down(9)) startAt = now;
        if (b(9) && startAt && now - startAt > 0.45) { startAt = 0; toggle(true); }
        if (up(9) && startAt) { startAt = 0; LAB.startPress(); }
      } else { if (down(9)) toggle(true); startAt = 0; }
      if (down(8)) selUsed = false;
      if (b(8)) { if (down(14)) { stepPreset(-1); selUsed = true; } if (down(15)) { stepPreset(1); selUsed = true; } }
      if (up(8) && !selUsed) { const px = document.getElementById('pxBtn'); if (px) px.click(); }
      if (LAB.dpad) {   // the D-pad gives orders (the Party shelf's Team orders)
        if (!b(8)) for (const [i, d] of [[12, 'up'], [13, 'down'], [14, 'left'], [15, 'right']]) if (down(i)) LAB.dpad(d);
      } else if (!b(8)) {
        if (down(13)) toggle(true);
        if (down(14)) stepPreset(-1);
        if (down(15)) stepPreset(1);
      }
    } else if (grid) {   // every shelf: the D-pad moves, Cross (or letting go of the held shoulder) goes there
      const n = shelves.length, cols = 2;
      if (rep(12)) { gridAt = (gridAt - cols + n) % n; draw(); }
      if (rep(13)) { gridAt = (gridAt + cols) % n; draw(); }
      if (rep(14)) { gridAt = (gridAt - 1 + n) % n; draw(); }
      if (rep(15)) { gridAt = (gridAt + 1) % n; draw(); }
      if (down(0) || (gridByHold && (up(4) || up(5)))) { gridByHold = false; goShelf(gridAt); }
      else if (down(1)) { grid = false; gridByHold = false; draw(); }
    } else {
      const sh = shelf(), list = rowsOf(sh), t = knobShelf(sh) ? list[sel] : null;
      if (down(1)) toggle(false);
      else {
        if (rep(12) && list.length) { sel = (sel + list.length - 1) % list.length; helpOpen.clear(); draw(); }
        if (rep(13) && list.length) { sel = (sel + 1) % list.length; helpOpen.clear(); draw(); }
        // L2 held: left and right go to the end; R2 held: five steps at a time
        if (t && t.kind !== 'onoff') {
          if (b(6)) { if (down(14)) turn(t, -1, 'end'); if (down(15)) turn(t, 1, 'end'); }
          else { if (rep(14)) turn(t, -1, b(7)); if (rep(15)) turn(t, 1, b(7)); }
        }
        // the left stick turns a knob too, faster the further you push
        const x = gp.axes[0] || 0;
        if (t && t.kind !== 'onoff' && Math.abs(x) > 0.4) { if (now >= stickT) { turn(t, Math.sign(x), b(7)); stickT = now + 0.16 - Math.min(0.13, (Math.abs(x) - 0.4) * 0.22); } } else stickT = 0;
        if (down(0)) {
          if (sh.kind === 'saved') { if (sel === 0) setStart(); else if (sel === 1) save(); else if (list[sel]) load(list[sel]); }
          else if (sh.kind === 'presets') { if (sel === 0) newPreset(); else loadPreset(sel - 1); }
          else if (sh.kind === 'ideas') { if (sel === 0) idea(); }
          else if (t && t.kind === 'onoff') turn(t, 1);
        }
        // shoulders: a tap changes shelf, holding shows every shelf
        for (const [i, dir] of [[4, -1], [5, 1]]) {
          if (b(i) && downAt[i] && now - downAt[i] > 0.3) { downAt[i] = 0; grid = true; gridByHold = true; gridAt = shelfAt; draw(); }
          else if (up(i) && downAt[i]) { downAt[i] = 0; goShelf(shelfAt + dir); }
        }
        if (down(2) && t) normal(t);
        if (down(10) && t) { pin(t); draw(); }
        if (down(11)) { mini = !mini; draw(); }
        if (down(3)) dice();
        if (down(8)) back();
        if (down(9)) toggle(false);
      }
    }
    for (let i = 0; i < 17; i++) prev[i] = b(i);
  }

  // ---------------------------------------------------------------- speed readout: frames a second, counted over half a second
  let fpsEl = null, fpsN = 0, fpsT = 0, fpsWorst = 0, fpsLast = 0;
  function showFps(x) {
    if (!x) { if (fpsEl) fpsEl.style.display = 'none'; return; }
    if (!fpsEl) { fpsEl = document.createElement('div'); fpsEl.style.cssText = 'position:fixed;top:max(6px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:30;font:700 11px/1 Hedron Sans,system-ui,sans-serif;letter-spacing:.06em;color:#ffd23f;background:rgba(0,0,0,.6);padding:4px 8px;border-radius:6px;pointer-events:none'; document.body.appendChild(fpsEl); }
    fpsEl.style.display = ''; fpsEl.textContent = '… FPS'; fpsN = 0; fpsT = 0; fpsWorst = 0; fpsLast = 0;
  }
  on('frame', () => {
    if (!fpsEl || fpsEl.style.display === 'none') return;
    const now = performance.now();
    if (fpsLast) { const d = now - fpsLast; fpsN++; fpsT += d; fpsWorst = Math.max(fpsWorst, d); }
    fpsLast = now;
    if (fpsT >= 500) { fpsEl.textContent = Math.round(fpsN * 1000 / fpsT) + ' FPS · SLOWEST ' + Math.round(fpsWorst) + ' MS'; fpsN = 0; fpsT = 0; fpsWorst = 0; }
  });

  // ---------------------------------------------------------------- the shelves, then a prototype the Studio asked to play
  const names = Array.isArray(data.shelves) ? data.shelves : [];
  let left = names.length;
  const ready = () => {
    LAB.shelf('dice', 'Lab settings', () => [
      { id: 'count', label: 'Knobs per roll', help: 'How many knobs one press of Dice turns. ALL is the old way: about half of them', min: 1, max: DICE_ALL, step: 1, value: 3, dice: false, setting: true, fmt: (x) => (x >= DICE_ALL ? 'ALL' : String(x)) },
      { id: 'from', label: 'Roll from', help: 'Every shelf, or only the shelf you are on', kind: 'onoff', value: 0, dice: false, setting: true, fmt: (x) => (x ? 'THIS SHELF' : 'ALL SHELVES') },
      { id: 'lab.pause', label: 'Pause while open', help: 'The game holds still while the Lab is open', kind: 'onoff', value: 1, dice: false, setting: true, apply: syncPause },
      { id: 'lab.sharp', label: 'Sharpness', help: 'Fewer pixels runs faster: every screen effect costs less. 100% is normal', min: 0.5, max: 1, step: 0.05, value: 1, dice: false, setting: true,
        fmt: (x) => Math.round(x * 100) + '%', apply: (x) => { game.resScale = x; } },
      { id: 'lab.fps', label: 'Show speed', help: 'Frames a second in the top corner (60 is smooth; 30 in Low Power Mode)', kind: 'onoff', value: 0, dice: false, setting: true, apply: showFps }
    ]);
    build(); shelfAt = Math.min(shelfAt, shelves.length - 1);
    for (const t of toys) if (t.setting && values[t.id] !== t.value) run(t, values[t.id]);   // settings remembered on this phone take effect
    let want = null; try { want = sessionStorage.getItem('ha.lab.play'); sessionStorage.removeItem('ha.lab.play'); } catch (e) {}
    const p = want && protos().find(x => x.id === want);
    if (p) { setAll(p.values || {}); playing = p.name; }
    else if (startVals()) setAll(startVals());   // your start mix
    draw();
  };
  if (!left) ready();
  for (const n of names) {
    const s = document.createElement('script');
    s.src = 'lab/' + n + '.js'; s.async = false;
    s.onload = s.onerror = () => { if (--left === 0) ready(); };
    document.body.appendChild(s);
  }
});
