// Lab shelf: Camera. Where you watch from. Moving stays the same, so a turned camera makes the controls feel turned
// (except the right stick: it turns the camera and your controls with it). Dice leaves the camera alone.
LAB.shelf('camera', 'Camera', (game) => {
  const T = game.THREE, off = new T.Vector3(), UP = new T.Vector3(0, 1, 0), fov = game.camera.fov;
  let spin = 0, spinAt = 0;
  // right stick: left and right swing the camera around you (your controls turn with it), up and down zoom (or tilt,
  // with Stick up / down on TILT: raise the camera over you or bring it down low).
  // Clicking the stick (R3) swings the camera round behind where you're facing (R3: BEHIND, smooth) or puts it back (RESET). Not in the duel, where the right stick sets the team's shape.
  let yaw = 0, zoom = 1, pitch = 0, last = 0, r3Was = false, swing = false /* or the angle it's swinging to */, baseAng = null;   // baseAng: which way the game's own camera looks from, before the turn   // pitch: Free tilt's raise or lower of the camera, in radians
  window.FEATURES.on('frame', () => {
    const now = performance.now() / 1000, dt = Math.min(0.1, now - (last || now)); last = now;
    if (!(LAB.get('camera.stick') ?? 1) || game.DUEL) { if (yaw || zoom !== 1 || pitch) { yaw = 0; zoom = 1; pitch = 0; game.MOD.turn = game.labLockTurn || 0; } game.labCamYaw = 0; return; }
    const gp = game.pad; if (!gp) return;
    const dz = (a) => (Math.abs(a) < 0.2 ? 0 : (a - Math.sign(a) * 0.2) / 0.8);
    const busy = game.labStickBusy;   // something else has the right stick (Passing's dart aim)
    const rx = busy ? 0 : dz(gp.axes[2] || 0) * (LAB.get('camera.invertX') ? -1 : 1), ry = busy ? 0 : dz(gp.axes[3] || 0) * (LAB.get('camera.invertY') ? -1 : 1);   // Invert left/right, Invert up/down
    if (rx && !(game.you && game.you.labLocked)) yaw -= rx * dt * 2.4 * (LAB.get('camera.stickSpeed') ?? 1);   // locked on, it picks targets instead
    const aimY = game.you && game.you.labAiming && game.you.labAimStick;
    if (ry && !aimY) {
      if (LAB.get('camera.stickY')) pitch = Math.max(-1.1, Math.min(1.2, pitch - ry * dt * 1.6 * (LAB.get('camera.stickSpeed') ?? 1)));   // TILT: up raises the camera over you, down brings it toward the ground
      else zoom = Math.min(2.2, Math.max(0.5, zoom * Math.exp(-ry * dt * 1.4)));
    }
    const r3 = LAB.btn(game.you || { gp }, 'camReset', 11);
    if (r3 && !r3Was) {
      if (LAB.get('camera.r3') ?? 1) { if (game.you && baseAng != null) swing = game.you.yaw + Math.PI - baseAng; }   // BEHIND: swing round behind where you were facing when you pressed it
      else { yaw = 0; zoom = 1; pitch = 0; }
    }
    r3Was = r3;
    if (rx) swing = false;   // the stick takes over
    // Passing's shot camera steers it round behind you toward the demon, smoothly, for as long as it keeps asking; your
    // controls turn with it the whole way (so up is always away from the camera), and the right stick takes over
    if (steer) {
      if (now - steer.at > 0.25) steer = null;
      else if (rx) steer.off = true;
      else if (!steer.off && baseAng != null) {   // a critically damped spring: it eases in as well as out, no kick at the start
        let d = steer.ang - baseAng - yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
        const w = steer.rate, h = Math.min(dt, 0.05); steer.v += (w * w * d - 2 * w * steer.v) * h; yaw += steer.v * h;
      }
    }
    if (swing !== false) {   // a fixed angle, picked at the press: it doesn't follow you after, and the stick takes over at once
      let d = swing - yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      const sp = LAB.get('camera.r3Speed') ?? 14; yaw += sp >= 40 ? d : d * (1 - Math.exp(-sp * dt));
      if (Math.abs(d) < 0.01) { yaw += d; swing = false; }
    }
    game.labCamYaw = yaw; game.MOD.turn = yaw + (game.labLockTurn || 0);   // lock-on adds its own turn
  }, 'lab');
  // Ball lean: after everything else, slide the view toward the Solid and back off to keep you both in it.
  // It only moves the camera, never turns it, so tilt, orbit and the right stick all stay as they are.
  let lx = 0, lz = 0, lp = 0, lt = 0, leanBack = 1;
  const fw = new T.Vector3();
  // last of all: Ball play's lock-on view, when it's on (it sets game.labLockView)
  function finish(cam, look) { lean(cam, look); if (game.labLockView) game.labLockView(cam, look); fitNear(cam, look); }
  function lean(cam, look) {
    const v = LAB.get('camera.lean') || 0, now = performance.now() / 1000;
    if (!v || game.DUEL) { lx = lz = lp = 0; lt = 0; return; }
    const dt = lt ? Math.min(0.1, now - lt) : 0; lt = now;
    const p = game.orb.p, dx = p.x - look.x, dz = p.z - look.z, dist = Math.hypot(dx, dz);
    // while Passing's shot camera has it turned toward the demon, the lean lets go (eased), so the view stays behind you
    // instead of sliding after the shot; it comes back gently once the Solid is down
    const held = !!(steer && !steer.off); if (held) leanBack = 0; else leanBack = Math.min(1, leanBack + dt * 0.8);
    const lv = v * leanBack * leanBack * (3 - 2 * leanBack);
    let ox = dx * 0.5 * lv, oz = dz * 0.5 * lv; const m = Math.hypot(ox, oz); if (m > 7) { ox *= 7 / m; oz *= 7 / m; }
    const pull = Math.min(8, Math.max(0, dist - 5) * 0.4 * lv), k = 1 - Math.exp(-3 * dt);
    lx += (ox - lx) * k; lz += (oz - lz) * k; lp += (pull - lp) * k;
    cam.getWorldDirection(fw); cam.position.x += lx; cam.position.z += lz; cam.position.addScaledVector(fw, -lp);
  }
  const near0 = game.camera.near, aim = new T.Vector3();
  function fitNear(cam, look) {   // a close camera needs a near plane closer than the game's 12, or it cuts into you
    const d = cam.position.distanceTo(look), n = Math.max(0.3, Math.min(near0, d * 0.4));
    if (Math.abs(cam.near - n) > 0.05) { cam.near = n; cam.updateProjectionMatrix(); }
  }
  // another shelf hands the camera a direction to keep (Passing's shot camera, as the Solid lands): the angle of the
  // camera round you, as atan2(x, z) of camera minus look; from there the right stick turns it as usual
  let steer = null;
  LAB.camSteer = (ang, rate) => { const now = performance.now() / 1000; if (steer) { steer.ang = ang; steer.rate = rate; steer.at = now; } else steer = { ang, rate, at: now, off: false, v: 0 }; };
  LAB.camFace = (ang) => { if (baseAng == null) return; let y = ang - baseAng; yaw = Math.atan2(Math.sin(y), Math.cos(y)); swing = false; };
  window.FEATURES.on('camera', (cam, look) => {
    baseAng = Math.atan2(cam.position.x - look.x, cam.position.z - look.z);
    if (!yaw && zoom === 1 && !pitch) return finish(cam, look);
    off.subVectors(cam.position, look).applyAxisAngle(UP, yaw).divideScalar(zoom);
    let lookUp = 0;
    if (pitch) {
      const L = off.length(), h = Math.hypot(off.x, off.z) || 1e-6, e0 = Math.atan2(off.y, h), want = Math.min(1.45, e0 + pitch);
      // tilting below where it starts, the camera also comes in toward you (Close when low); past the ground it stays
      // low and looks up at you instead of going under
      const GROUND = 0.03, u = want < e0 ? Math.min(1, (e0 - want) / (e0 + 0.45)) : 0, f = 1 - (LAB.get('camera.lowClose') ?? 0.65) * u * (2 - u);
      const e = Math.max(GROUND, want);
      lookUp = Math.min(0.18, Math.max(0, GROUND - want));   // how far past the ground you've pushed (capped so you stay in the picture)
      off.set(off.x / h * Math.cos(e) * L * f, Math.sin(e) * L * f, off.z / h * Math.cos(e) * L * f);
    }
    cam.position.copy(look).add(off);
    if (cam.position.y < 0.45) cam.position.y = 0.45;   // never under the floor
    aim.copy(look); if (lookUp) aim.y += lookUp * off.length() * 0.9;   // a copy: the game's own look point stays put
    cam.lookAt(aim);
    cam.rotateZ((LAB.get('camera.tilt') || 0) * Math.PI / 180 + (LAB.get('camera.spin') ? spin : 0));   // Tilt and Spin (applied before) again
    finish(cam, look);
  }, 'lab');
  return [
    { id: 'stick', label: 'Right stick', help: 'Turns the camera (and your controls); up and down zoom or tilt; click it (R3) to swing behind you or reset', kind: 'onoff', value: 1, dice: false },
    { id: 'stickY', label: 'Stick up / down', help: 'ZOOM moves the camera in and out; TILT raises it over you or brings it down low, for full control around you', min: 0, max: 1, step: 1, value: 0, dice: false, fmt: (v) => (v ? 'TILT' : 'ZOOM'),
      apply: (v) => { if (!v) pitch = 0; } },
    { id: 'r3', label: 'R3', help: 'Clicking the right stick: BEHIND swings the camera round behind where you\'re facing; RESET puts it back as it started', min: 0, max: 1, step: 1, value: 1, dice: false, fmt: (v) => (v ? 'BEHIND' : 'RESET') },
    { id: 'r3Speed', label: 'R3 swing speed', help: 'How fast the camera swings round behind you (MAX: at once)', min: 2, max: 40, step: 1, value: 14, dice: false, fmt: (x) => (x >= 40 ? 'MAX' : x) },
    { id: 'invertX', label: 'Invert left / right', help: 'Swap which way the right stick turns the camera', kind: 'onoff', value: 0, dice: false },
    { id: 'invertY', label: 'Invert up / down', help: 'Swap which way the right stick tilts (or zooms) the camera', kind: 'onoff', value: 0, dice: false },
    { id: 'lowClose', label: 'Close when low', help: 'Tilting the camera down toward the ground also brings it in toward you (0 keeps the distance)', min: 0, max: 0.9, step: 0.05, value: 0.65, dice: false, fmt: (x) => Math.round(x * 100) + '%' },
    { id: 'stickSpeed', label: 'Stick speed', help: 'How fast the right stick turns the camera', min: 0.2, max: 3, step: 0.1, value: 1, dice: false },
    { id: 'height', label: 'Height', help: 'Lower brings the camera down toward the ground', min: 0.2, max: 1.8, step: 0.05, value: 1, dice: false,
      fmt: (v) => Math.round(v * 100) + '%',
      camera: (cam, look, v) => { off.subVectors(cam.position, look); const L = off.length(), h = Math.hypot(off.x, off.z) || 1e-6, e = Math.min(1.5, Math.atan2(off.y, h) * v);
        off.set(off.x / h * Math.cos(e) * L, Math.sin(e) * L, off.z / h * Math.cos(e) * L); cam.position.copy(look).add(off); cam.lookAt(look); } },
    { id: 'lean', label: 'Ball lean', help: 'Leans toward the Solid when it is away from you, and pulls back to keep you both in view', min: 0, max: 1, step: 0.1, value: 0, dice: false,
      fmt: (v) => Math.round(v * 100) + '%' },
    { id: 'zoom', label: 'Zoom', help: 'Closer or farther', min: 0.4, max: 2.5, step: 0.1, value: 1, dice: false,
      camera: (cam, look, v) => { off.subVectors(cam.position, look).divideScalar(v); cam.position.copy(look).add(off); cam.lookAt(look); } },
    { id: 'fov', label: 'Lens', help: 'Narrow is flat, wide bends the edges', min: 10, max: 120, step: 5, value: fov, dice: false, fmt: (v) => v + '°',
      apply: (v) => { game.camera.fov = v; game.camera.updateProjectionMatrix(); } },
    { id: 'tilt', label: 'Roll', help: 'Turns the picture on its side; 180 is upside down', min: -180, max: 180, step: 15, value: 0, dice: false, fmt: (v) => v + '°',
      camera: (cam, look, v) => cam.rotateZ(v * Math.PI / 180) },
    { id: 'spin', label: 'Spin', help: 'Keeps turning slowly', min: 0, max: 2, step: 0.1, value: 0, dice: false,
      camera: (cam, look, v, now) => { if (spinAt) spin += (now - spinAt) * v; spinAt = now; cam.rotateZ(spin); },
      apply: (v) => { if (!v) { spin = 0; spinAt = 0; } } }
  ];
});
