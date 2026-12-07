// Study: Tank. An aquarium or terrarium to set up with reef creatures (kit/reef.js, kept from the Reef study or rolled
// here) and rocks, wood and pebbles (kit/tank.js). Each creature is STATIC (sways in place), ANCHORED (its root held,
// its arms springy: pull one and let go, it keeps its new shape) or FREE (loose: it sinks or falls, rolls, rests on the floor).
// Tanks are kept on the phone (localStorage ha.tanks), several of them.
// Touch: tap a thing to pick it; drag with the tool (HAND pulls arms, MOVE slides it, TURN, SIZE); drag empty space to
// turn the camera, pinch to zoom. Controller: stick moves the cursor, hold A to use the tool, B next tool, X adds a new
// creature, L3 deletes, LT/RT lower and raise the hand.
SKETCH.study({
  id: 'tank',
  shelves: ['tank', 'reef'],
  name: 'Tank',
  pointer: true,
  actName: 'Add',
  hopName: 'Tool',
  idea: 'An aquarium or terrarium of reef creatures and stones. Pull their arms; set some loose.',
  hint: '<b>Touch</b> tap to pick · drag to use the tool · drag empty space to turn · pinch to zoom<br><b>Controller</b> stick cursor · hold A tool · B next tool · X add · L3 delete · LT/RT hand height · <b>Camera</b> right stick',
  looks: [
    { name: 'Clear', how: 'Soft light, a waxy glow on the creatures, light water haze.', recipe: { 'stage.shade': 2, 'tank.haze': 0.35, 'view.dist': 15, 'view.pitch': 24, 'view.fov': 40 } },
    { name: 'Deep', how: 'Heavy blue haze, bright caustics, film grain and a dark vignette.', recipe: { 'stage.shade': 2, 'tank.haze': 0.75, 'tank.caustics': 0.6, 'screen.vignette': 0.45, 'screen.grain': 0.15, 'view.dist': 15, 'view.pitch': 20, 'view.fov': 40 } },
    { name: 'Toon', how: 'Toon light in three bands and black outlines.', recipe: { 'stage.shade': 0, 'stage.bands': 3, 'stage.outline': 0.012, 'tank.haze': 0.2, 'view.dist': 15, 'view.pitch': 26, 'view.fov': 40 } }
  ],
  build(kit) {
    const T = kit.THREE, scene = kit.scene, cam = kit.camera, v = (id) => LAB.get(id);
    const TOOLS = ['HAND', 'MOVE', 'TURN', 'SIZE'], MODES = ['STATIC', 'ANCHORED', 'FREE'];
    // ---- starter creatures (Reef looks), as overrides of the Reef knobs
    const P = (o) => Object.fromEntries(Object.entries(o).map(([k, x]) => ['reef.' + k, x]));
    const STARTERS = {
      coral: P({ body: 1, palette: 0, part: 1, density: 3000, len: 0.06, col: 3, fur: 0.4, l2part: 1, l2where: 6, l2density: 1800, l2len: 0.32, l2width: 0.12, l2col: 0, tips: 0.55, l3part: 7, l3where: 7, l3density: 250, l3len: 0.16, l3col: 1, bend: 0.5, wave: 0.2, wax: 0.35, sss: 0.5, seed: 3 }),
      lagoon: P({ body: 3, palette: 2, fur: 1.2, part: 1, where: 7, density: 1800, len: 0.1, col: 2, l2part: 7, l2where: 0, l2density: 220, l2len: 0.3, l2col: 2, bend: 0.3, wave: 0, breathe: 4, shy: 0.8, wax: 0.45, sss: 0.5, seed: 5 }),
      anemone: P({ body: 4, palette: 9, part: 1, where: 1, density: 2600, len: 0.07, col: 2, fur: 0.5, l2part: 3, l2where: 3, l2density: 1800, l2len: 0.5, l2width: 0.2, l2col: 0, taper: 0, bend: 0.6, wave: 0.5, waveCount: 1, sss: 0.5, wax: 0.35, seed: 9 }),
      worm: P({ body: 0, palette: 8, thick: 1.2, curl: 0.6, part: 5, density: 2500, len: 0.16, width: 0.3, fur: 1, l2part: 8, l2where: 5, l2density: 1100, l2len: 0.2, l2width: 0.3, l2col: 0, bend: 0.7, wave: 0.25, sss: 0.6, wax: 0.35, seed: 4 })
    };
    const defaults = KIT.REEF.snapshot();   // in this study the Reef shelf is untouched: its defaults
    const full = (over) => ({ ...defaults, ...over });
    const FIRST = () => ({ name: 'Tank 1', kind: 0, items: [
      { type: 'reef', name: 'Coral', spec: full(STARTERS.coral), x: -3, z: -1.5, yaw: 0.3, scale: 1.3, mode: 1 },
      { type: 'reef', name: 'Lagoon', spec: full(STARTERS.lagoon), x: 2.8, z: -1.8, yaw: 0, scale: 1, mode: 0 },
      { type: 'reef', name: 'Anemone', spec: full(STARTERS.anemone), x: 0.5, z: 1.4, yaw: 0, scale: 0.9, mode: 1 },
      { type: 'reef', name: 'Worm', spec: full(STARTERS.worm), x: -1, z: 0.8, yaw: 1, scale: 0.8, mode: 2 },
      { type: 'rock', seed: 2, x: 4, z: 1.5, yaw: 0, scale: 1, mode: 0 }, { type: 'rock', seed: 7, x: -4.6, z: 2, yaw: 1, scale: 0.7, mode: 0 },
      { type: 'wood', seed: 3, x: 1, z: -2.4, yaw: 0.6, scale: 1, mode: 0 }, { type: 'pebbles', seed: 5, x: -2, z: 2.3, yaw: 0, scale: 1, mode: 0 }] });
    // ---- the tanks kept on the phone
    let store = null; try { store = JSON.parse(localStorage.getItem('ha.tanks') || 'null'); } catch (e) {}
    const save = () => { try { localStorage.setItem('ha.tanks', JSON.stringify(store)); } catch (e) { kit.say('Not saved: phone storage full'); } };
    if (!store || !store.list || !store.list.length) { store = { at: 0, list: [FIRST()] }; save(); }
    let tank = store.list[store.at] || store.list[0];

    const K = KIT.tank(scene, tank.kind);
    const look = new T.Object3D(); look.position.set(0, (2.2 - 0.8) * 2, 0); scene.add(look); kit.follow(look);   // the frame looks at y * 0.5 + 0.8

    // ---- things in the tank
    let things = [];   // { item, R (creature) or obj (decor) }
    const ROCKC = [0x8a8378, 0x6e6a63, 0x9a8f80], tmp = new T.Vector3(), tmp2 = new T.Vector3();
    function decor(item) {
      let s = item.seed * 9301 + 49297; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      const g = new T.Group();
      if (item.type === 'rock') for (let i = 0; i < 3; i++) { const r = 0.35 + rnd() * 0.45, m = KIT.mesh(new T.DodecahedronGeometry(r, 0), ROCKC[i % 3]); m.position.set((rnd() - 0.5) * 0.9, r * 0.55, (rnd() - 0.5) * 0.7); m.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); m.scale.y = 0.75; g.add(m); }
      else if (item.type === 'wood') { const main = KIT.mesh(new T.CylinderGeometry(0.1, 0.18, 3.2, 7), 0x6b4a2e); main.rotation.z = 1.25; main.position.y = 0.5; g.add(main);
        for (let i = 0; i < 3; i++) { const b = KIT.mesh(new T.CylinderGeometry(0.04, 0.09, 1 + rnd(), 6), 0x6b4a2e); b.position.set(-1 + i * 0.9, 0.9 + rnd() * 0.3, (rnd() - 0.5) * 0.3); b.rotation.set((rnd() - 0.5) * 0.8, 0, (rnd() - 0.5) * 1.4); g.add(b); } }
      else for (let i = 0; i < 14; i++) { const r = 0.06 + rnd() * 0.1, m = KIT.mesh(new T.DodecahedronGeometry(r, 0), [0xd8d0c0, 0x8a8378, 0x5a5650, 0xc0a080][i % 4], { outline: false }); const a = rnd() * 6.28, d = rnd() * 0.8; m.position.set(Math.sin(a) * d, r * 0.5, Math.cos(a) * d); g.add(m); }
      scene.add(g); return g;
    }
    function spawn(item) {
      const th = { item };
      if (item.type === 'reef') {
        const spec = { ...item.spec, 'reef.detail': (item.spec['reef.detail'] || 1) * v('tank.detail') };
        th.R = KIT.reef(scene, { spec, backdrop: false, physics: true, float: false }); th.spec = spec;
        th.R.group.renderOrder = 1; if (item.pose) th.R.setPose(item.pose);
      } else th.obj = decor(item);
      place(th); return th;
    }
    function place(th) {
      const it = th.item, y = K.floor(it.x, it.z);
      if (th.R) { const s = (1.4 / Math.max(0.3, th.R.radius)) * it.scale; th.s = s; th.R.group.scale.setScalar(s); th.R.group.rotation.set(0, it.yaw, 0); th.R.group.position.set(it.x, y - th.R.minY * s, it.z); th.R.bendOff = it.mode > 0; }
      else { th.obj.scale.setScalar(it.scale); th.obj.rotation.set(0, it.yaw, 0); th.obj.position.set(it.x, y, it.z); }
    }
    function clearAll() { for (const th of things) { if (th.R) { scene.remove(th.R.group); th.R.group.traverse(o => { o.geometry && o.geometry.dispose(); }); } else scene.remove(th.obj); } things = []; }
    function load() { clearAll(); K.setKind(tank.kind); things = tank.items.map(spawn); sel = things.length ? 0 : -1; drawBar(); }

    // ---- picking, cursor, selection ring and hand dot
    let sel = -1, tool = 0;
    const ring = new T.Mesh(new T.RingGeometry(0.9, 1, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x4d7cff, transparent: true, opacity: 0.85, depthTest: false })); ring.renderOrder = 9; scene.add(ring);
    const dot = new T.Mesh(new T.SphereGeometry(0.08, 12, 8), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthTest: false })); dot.renderOrder = 10; scene.add(dot);
    const cursor = { x: 0, z: 2, h: 1.2, on: false, idle: 9 };
    const ray = new T.Raycaster(), ndc = new T.Vector2(), plane = new T.Plane();
    const screenRay = (x, y) => { ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, cam); return ray; };
    function pick(rc) {   // the thing the ray meets first: { i, point (world) }
      let best = null, bd = 1e9;
      things.forEach((th, i) => {
        if (th.R) { th.R.group.updateMatrixWorld(); const h = th.R.cast(rc.ray); if (h) { const w = th.R.group.localToWorld(h.clone()), d = w.distanceTo(rc.ray.origin); if (d < bd) { bd = d; best = { i, point: w }; } } }
        else { const hit = rc.intersectObject(th.obj, true)[0]; if (hit && hit.distance < bd) { bd = hit.distance; best = { i, point: hit.point.clone() }; } }
      });
      return best;
    }
    const nearestTo = (x, z) => { let b = -1, bd = 2.2; things.forEach((th, i) => { const d = Math.hypot(th.item.x - x, th.item.z - z); if (d < bd) { bd = d; b = i; } }); return b; };

    // ---- grabbing an arm (a joint of a creature's skeleton), from a world point
    let grab = null;   // { th, j }
    function grabAt(th, wp) {
      if (!th || !th.R || !th.R.joints) return false;
      if (th.item.mode === 0) { th.R.pulse(th.R.group.worldToLocal(wp.clone())); return false; }   // a static one just flinches
      const lp = th.R.group.worldToLocal(wp.clone()), j = th.R.nearestJoint(lp); if (j < 0) return false;
      grab = { th, j }; th.R.grab(j, lp); return true;
    }
    function dragTo(wp) { if (!grab) return; grab.th.R.grab(grab.j, grab.th.R.group.worldToLocal(wp.clone())); }
    function letGo() {   // the arm stays where it was left: its shape becomes the one it springs back to
      if (grab) { const th = grab.th; th.R.release(); th.R.keepPose(); th.item.pose = th.R.getPose(); changed(); }
      grab = null;
    }

    // ---- touch
    let drag = null;   // { mode: 'tool' | 'camera', x, y, plane point }
    const changed = () => { save(); drawBar(); };
    function pointer(type, x, y) {
      if (kit.panelOpen() || sheetOpen) return;
      if (type === 'pointerdown') {
        const rc = screenRay(x, y), hit = pick(rc);
        drag = { x, y, x0: x, y0: y, moved: false, started: false };
        if (hit) {
          if (hit.i !== sel) { sel = hit.i; drawBar(); }   // a tap picks it; the tool only starts if the finger then drags
          drag.mode = 'tool'; drag.point = hit.point;
        } else drag.mode = 'camera';
      } else if (type === 'pointermove' && drag) {
        const dx = x - drag.x, dy = y - drag.y; drag.x = x; drag.y = y;
        if (!drag.started) { if (Math.hypot(x - drag.x0, y - drag.y0) < 8) return; drag.started = true; startTool(); }   // a small wobble is still a tap
        drag.moved = true;
        if (drag.mode === 'camera') { kit.turnCamera(dx, dy); return; }
        if (drag.mode !== 'tool') return;
        const th = things[sel]; if (!th) return;
        const rc = screenRay(x, y);
        if (tool === 0 && grab) { if (rc.ray.intersectPlane(plane, tmp)) dragTo(tmp); }
        else if (tool === 1) { if (rc.ray.intersectPlane(plane, tmp)) { th.item.x = Math.max(-K.W / 2 + 0.5, Math.min(K.W / 2 - 0.5, tmp.x + drag.off.x)); th.item.z = Math.max(-K.D / 2 + 0.5, Math.min(K.D / 2 - 0.5, tmp.z + drag.off.z)); place(th); if (th.R) th.R.resetPose(); } }
        else if (tool === 2) { th.item.yaw += dx * 0.012; place(th); }
        else if (tool === 3) { th.item.scale = Math.max(0.3, Math.min(3, th.item.scale * Math.exp(-dy * 0.006))); place(th); if (th.R) th.R.resetPose(); }
      } else if (type === 'pointerup' || type === 'pointercancel') {
        if (drag && drag.mode === 'tool' && tool > 0 && drag.moved) changed();
        letGo(); drag = null;
      }
    }

    // the tool starts once a drag is clearly a drag: Hand takes the arm under the finger, Move keeps where on it you held it
    function startTool() {
      if (drag.mode !== 'tool') return;
      const th = things[sel]; if (!th) return;
      if (tool === 0) { grabAt(th, drag.point); cam.getWorldDirection(tmp); plane.setFromNormalAndCoplanarPoint(tmp, drag.point); }
      if (tool === 1) { const y = K.floor(th.item.x, th.item.z); plane.set(new T.Vector3(0, 1, 0), -y); drag.off = new T.Vector3(); const rc = screenRay(drag.x0, drag.y0); if (rc.ray.intersectPlane(plane, tmp)) drag.off.set(th.item.x - tmp.x, 0, th.item.z - tmp.z); }
    }
    // ---- the bars: what's picked and the tank
    const bar = document.createElement('div'); bar.className = 'tank-bar';
    Object.assign(bar.style, { position: 'fixed', left: '50%', transform: 'translateX(-50%)', top: '64px', zIndex: 6, display: 'flex', flexWrap: 'wrap', gap: '6px', justifyContent: 'center', maxWidth: '96vw' });
    document.body.appendChild(bar);
    const btn = (label, fn, lit) => { const b = document.createElement('button'); b.className = 'k' + (lit ? ' acc' : ''); b.textContent = label; b.addEventListener('click', (e) => { e.stopPropagation(); fn(); }); return b; };
    function drawBar() {
      bar.innerHTML = '';
      const th = things[sel];
      bar.append(btn(TOOLS[tool], nextTool, true));
      if (th) {
        if (th.R) bar.append(btn(MODES[th.item.mode], () => { th.item.mode = (th.item.mode + 1) % 3; th.R.resetPose(); place(th); changed(); }));
        if (th.R && th.R.bent()) bar.append(btn('Unbend', () => { th.R.unbend(); delete th.item.pose; changed(); }));
        bar.append(btn('Copy', () => { const it = JSON.parse(JSON.stringify(th.item)); it.x = Math.min(K.W / 2 - 0.5, it.x + 1.2); tank.items.push(it); things.push(spawn(it)); sel = things.length - 1; changed(); }));
        bar.append(btn('Del', removeSel));
      }
      bar.append(btn(['Aqua', 'Terra'][tank.kind], () => { tank.kind = 1 - tank.kind; K.setKind(tank.kind); for (const t of things) if (t.R) t.R.resetPose(); changed(); }));
      bar.append(btn(`${store.at + 1} / ${store.list.length}`, () => { store.at = (store.at + 1) % store.list.length; tank = store.list[store.at]; save(); load(); }));
      bar.append(btn('+ Tank', () => { store.list.push({ name: 'Tank ' + (store.list.length + 1), kind: tank.kind, items: [] }); store.at = store.list.length - 1; tank = store.list[store.at]; save(); load(); }));
      if (!tank.items.length && store.list.length > 1) bar.append(btn('- Tank', () => { store.list.splice(store.at, 1); store.at = Math.max(0, store.at - 1); tank = store.list[store.at]; save(); load(); }));
    }
    function nextTool() { tool = (tool + 1) % TOOLS.length; letGo(); drawBar(); kit.say(TOOLS[tool]); }
    function removeSel() { const th = things[sel]; if (!th) return; if (th.R) { scene.remove(th.R.group); th.R.group.traverse(o => o.geometry && o.geometry.dispose()); } else scene.remove(th.obj);
      things.splice(sel, 1); tank.items.splice(tank.items.indexOf(th.item), 1); sel = Math.min(sel, things.length - 1); changed(); }

    // ---- adding: a sheet of what to add (new creature, kept ones, stones)
    let sheetOpen = false, page = 0;
    const sheet = document.createElement('div'); sheet.className = 'plate tank-sheet';
    Object.assign(sheet.style, { position: 'fixed', left: '50%', top: '50%', transform: 'translate(-50%,-50%)', zIndex: 8, display: 'none', flexWrap: 'wrap', gap: '8px', justifyContent: 'center', padding: '14px', width: 'min(92vw, 520px)', background: 'rgba(14,14,18,0.94)', borderRadius: '10px' });
    document.body.appendChild(sheet);
    const kept = () => { try { return JSON.parse(localStorage.getItem('ha.reef.kept') || '[]'); } catch (e) { return []; } };
    function add(item) {
      const at = cursor.on ? cursor : { x: (Math.random() - 0.5) * (K.W - 3), z: (Math.random() - 0.5) * (K.D - 2) };
      Object.assign(item, { x: at.x, z: at.z, yaw: Math.random() * 6.28, scale: item.scale || 1, mode: item.mode ?? (item.type === 'reef' ? 1 : 0) });
      tank.items.push(item); const th = spawn(item); things.push(th); sel = things.length - 1; if (th.R) th.R.regrow(); changed(); closeSheet();
    }
    function openSheet() {
      sheetOpen = true; sheet.style.display = 'flex'; sheet.innerHTML = '';
      const k = kept(), per = 6, pages = Math.max(1, Math.ceil(k.length / per)); page = Math.min(page, pages - 1);
      sheet.append(btn('New creature', () => add({ type: 'reef', name: 'New', spec: full({ ...KIT.REEF.random(), 'reef.density': 2000 }) }), true));
      for (const t of ['rock', 'wood', 'pebbles']) sheet.append(btn(t[0].toUpperCase() + t.slice(1), () => add({ type: t, seed: 1 + Math.floor(Math.random() * 99) })));
      const row = document.createElement('div'); row.style.cssText = 'flex-basis:100%;height:0'; sheet.append(row);
      if (!k.length) { const n = document.createElement('div'); n.textContent = 'No kept creatures'; n.style.cssText = 'opacity:.6;font-size:11px;padding:6px'; sheet.append(n); }
      k.slice(page * per, page * per + per).forEach((c) => sheet.append(btn(c.name, () => add({ type: 'reef', name: c.name, spec: full(c.spec) }))));
      if (pages > 1) sheet.append(btn(`${page + 1} / ${pages}`, () => { page = (page + 1) % pages; openSheet(); }));
      sheet.append(btn('Close', closeSheet));
    }
    function closeSheet() { sheetOpen = false; sheet.style.display = 'none'; }

    load();
    KIT.tankNow = { pick: (x, y) => pick(screenRay(x, y)), things: () => things, grab: () => grab };   // for tests
    let detailAt = v('tank.detail');
    return {
      pointer,
      camScale: () => Math.max(1, 1.15 / cam.aspect),   // portrait: further back so the whole tank shows
      frame(dt, input, camYaw) {
        // the tank's Detail changed: every creature rebuilds at the new amount
        if (v('tank.detail') !== detailAt) { detailAt = v('tank.detail'); for (const th of things) if (th.R) { th.spec['reef.detail'] = (th.item.spec['reef.detail'] || 1) * detailAt; th.R.spec = th.spec; } }
        K.update(dt, cam.position.distanceTo(look.position.clone().setY(2.2)));
        // controller: the cursor on the floor, turned with the camera
        const c = Math.cos(camYaw), s = Math.sin(camYaw), ix = input.x * c + input.z * s, iz = -input.x * s + input.z * c, mag = Math.hypot(ix, iz);
        const holding = kit.held('a') && !kit.panelOpen() && !sheetOpen, th = things[sel];
        if (mag > 0.05 && !(holding && (tool === 2 || tool === 3))) {
          cursor.on = true; cursor.idle = 0; cursor.x = Math.max(-K.W / 2 + 0.3, Math.min(K.W / 2 - 0.3, cursor.x + ix * dt * 4)); cursor.z = Math.max(-K.D / 2 + 0.3, Math.min(K.D / 2 - 0.3, cursor.z + iz * dt * 4));
        }
        cursor.h = Math.max(0.1, Math.min(K.H - 0.3, cursor.h + (kit.padValue('rt') - kit.padValue('lt')) * dt * 3));
        if (cursor.on) cursor.idle += mag > 0.05 ? 0 : dt;
        if (cursor.on && !holding && !grab) { const n = nearestTo(cursor.x, cursor.z); if (n >= 0 && n !== sel) { sel = n; drawBar(); } }
        const cp = tmp2.set(cursor.x, K.floor(cursor.x, cursor.z) + (tool === 0 ? cursor.h : 0.05), cursor.z);
        if (holding && th && !drag) {
          if (tool === 0) { if (!grab) grabAt(th, cp); else dragTo(cp); }
          else if (tool === 1) { if (!th.off) th.off = { x: th.item.x - cursor.x, z: th.item.z - cursor.z }; th.item.x = cursor.x + th.off.x; th.item.z = cursor.z + th.off.z; place(th); th.moved = true; }
          else if (tool === 2) { th.item.yaw += input.x * dt * 2.5; place(th); th.moved = true; }
          else if (tool === 3) { th.item.scale = Math.max(0.3, Math.min(3, th.item.scale * Math.exp(-input.z * dt * 1.5))); place(th); th.moved = true; }
        } else if (!drag) { if (grab) letGo(); if (th) th.off = null; if (th && th.moved) { th.moved = false; if (th.R) th.R.resetPose(); changed(); } }
        if (kit.pressed('x') && !sheetOpen) add({ type: 'reef', name: 'New', spec: full({ ...KIT.REEF.random(), 'reef.density': 2000 }) });
        if (kit.pressed('l3')) removeSel();
        // creatures: their own motion, and the loose and anchored ones' skeletons
        const E = K.env();
        for (const t of things) {
          if (!t.R) continue;
          const R = t.R; R.group.updateMatrixWorld();
          const handLocal = cursor.on && cursor.idle < 2 ? R.group.worldToLocal(cp.clone()) : null;
          R.update(dt, handLocal);
          if (t.item.mode > 0) {
            const sc = t.s, yaw = t.item.yaw, cw = E.current * (0.7 + 0.3 * Math.sin(K.time * 0.5));
            const cur = new T.Vector3(cw, 0, cw * 0.35).applyAxisAngle(new T.Vector3(0, 1, 0), -yaw).divideScalar(sc);
            R.physStep(dt, { mode: t.item.mode, gravity: new T.Vector3(0, E.gravity / sc, 0), drag: E.drag, current: cur, stiff: t.item.mode === 2 ? E.stiff * 1.6 : E.stiff,
              collide: (p, r) => { R.group.localToWorld(p); K.inside(p, r * sc); R.group.worldToLocal(p); } });
          }
        }
        // selection ring and cursor dot
        const st = things[sel]; ring.visible = !!st;
        if (st) { const r = st.R ? 1.5 * st.item.scale : 1.1 * st.item.scale; ring.scale.setScalar(r); ring.position.set(st.item.x, K.floor(st.item.x, st.item.z) + 0.05, st.item.z); }
        dot.visible = cursor.on && cursor.idle < 4; if (dot.visible) dot.position.copy(cp);
      },
      act(src) { if (src === 'touch') { if (sheetOpen) closeSheet(); else openSheet(); } },
      hop() { nextTool(); },
      key(k) { if (k === 'KeyX') { if (sheetOpen) closeSheet(); else openSheet(); return true; } if (k === 'Delete' || k === 'Backspace') { removeSel(); return true; } if (k === 'KeyM') { const th = things[sel]; if (th && th.R) { th.item.mode = (th.item.mode + 1) % 3; th.R.resetPose(); place(th); changed(); } return true; } return false; }
    };
  }
});
