// Study: Paper. A blank sheet on a cutting mat, with paper physics (kit/paper.js). Five tools:
//   GRAB: pick it up by a point and drag (lift with the triggers or the mouse wheel); fold it over, let go, press.
//   PRESS: flatten under your hand and set the creases there.   IRON: flatten and smooth creases out.
//   CUT: drag across the paper and it splits along the line.    CRUMPLE: hold to crush it into a ball.
// Touch and mouse work on the paper directly. Controller: stick moves the hand, hold A to use the tool, B or X change
// tool, triggers lift a grabbed point, L3 a new sheet. Keys: WASD hand, Space use, 1-5 tools, N new sheet.
SKETCH.study({
  id: 'paper',
  name: 'Paper',
  pointer: true,
  actName: 'Tool',
  hopName: 'New',
  idea: 'A blank sheet that behaves like paper: grab it, fold it, press creases, cut it, crumple it.',
  hint: '<b>Touch / mouse</b> use the tool on the paper · <b>Tool</b> button or B, X, 1-5 · <b>New</b> sheet: button, L3 or N<br><b>Controller</b> stick moves the hand, hold A · triggers lift · <b>Look</b> L1/R1 · <b>Snap</b> Select · <b>Panel</b> Start',
  looks: [
    { name: 'Origami paper', how: 'Red on one side, cream on the other. Medium stiffness, good memory: folds stay folded, pressed creases go sharp. Faceted toon light.',
      recipe: { 'stage.sky': 1, 'stage.bands': 4, 'view.dist': 3, 'view.pitch': 55, 'view.fov': 28 } },
    { name: 'Tissue', how: 'Barely any stiffness, lots of air: it drapes, floats down slowly and flutters, and creases only a little.',
      recipe: { 'stage.sky': 5, 'stage.bands': 4, 'paper.colours': 6, 'paper.stiff': 0.08, 'paper.memory': 0.3, 'paper.yield': 0.1, 'paper.air': 0.9, 'paper.weight': 0.5, 'view.dist': 3, 'view.pitch': 55, 'view.fov': 28 } },
    { name: 'Card stock', how: 'Very stiff kraft card that springs back unless you really press it: it bends in big curves, not wrinkles.',
      recipe: { 'stage.sky': 1, 'stage.bands': 3, 'paper.colours': 2, 'paper.stiff': 0.95, 'paper.memory': 0.35, 'paper.yield': 0.12, 'paper.air': 0.3, 'view.dist': 3, 'view.pitch': 55, 'view.fov': 28 } },
    { name: 'Newsprint sketch', how: 'Soft newsprint that creases at once (high memory, low yield), drawn as a pencil sketch: three tones, ink edges, paper grain.',
      recipe: { 'stage.sky': 2, 'stage.lights': 1, 'paper.colours': 3, 'paper.stiff': 0.4, 'paper.memory': 0.85, 'paper.yield': 0.02, 'ink.n': 3, 'ink.pal': 0, 'ink.edge': 1, 'ink.paper': 0.6,
        'view.dist': 3, 'view.pitch': 55, 'view.fov': 28 } }
  ],
  build(kit) {
    const T = kit.THREE, scene = kit.scene, M = KIT.mesh;
    // ---- the table and a cutting mat with a grid
    const table = M(new T.BoxGeometry(2.6, 0.06, 1.8), 0x8a5a36, { outline: false }); table.position.y = -0.031; scene.add(table);
    const mat = M(new T.PlaneGeometry(1.5, 1.1), 0x2f6b4e, { outline: false }); mat.rotation.x = -Math.PI / 2; mat.position.y = 0.0005; scene.add(mat);
    const gl = []; for (let x = -0.75; x <= 0.751; x += 0.05) gl.push(x, 0.001, -0.55, x, 0.001, 0.55); for (let z = -0.55; z <= 0.551; z += 0.05) gl.push(-0.75, 0.001, z, 0.75, 0.001, z);
    const grid = new T.LineSegments(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(gl, 3)), new T.LineBasicMaterial({ color: 0x5fa07e, transparent: true, opacity: 0.5 })); scene.add(grid);
    const P = KIT.paper(scene, { y: 0 });
    const look = new T.Object3D(); look.position.set(0, 0, 0); kit.follow(look);
    // ---- tools and the hand
    const TOOLS = [['GRAB', 0xffd23f], ['PRESS', 0x7dff6a], ['IRON', 0x4d9cff], ['CUT', 0xff4fd8], ['CRUMPLE', 0xff5a1f]];
    let tool = 0;
    const ring = new T.Mesh(new T.RingGeometry(0.035, 0.045, 24), new T.MeshBasicMaterial({ color: 0xffd23f, depthTest: false, transparent: true }));
    ring.rotation.x = -Math.PI / 2; ring.renderOrder = 10; scene.add(ring);
    const cutLine = new T.Line(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3)), new T.LineBasicMaterial({ color: 0xff4fd8, depthTest: false }));
    cutLine.renderOrder = 10; cutLine.visible = false; scene.add(cutLine);
    const R = { press: 0.06, crumple: 0.2 };
    const setTool = (i) => { tool = (i + TOOLS.length) % TOOLS.length; ring.material.color.setHex(TOOLS[tool][1]); const r = tool === 4 ? R.crumple : tool === 1 || tool === 2 ? R.press : 0.04;
      ring.scale.setScalar(r / 0.04); kit.say(TOOLS[tool][0]); kit.label('act', TOOLS[tool][0]); end(); };
    const hand = { on: false, src: null, point: new T.Vector3(), uv: null, lastUV: null, lift: 0.06, sx: 0, sy: 0 };
    const cursor = new T.Vector3(0, 0, 0.25);   // the controller's hand, on the table
    const ray = new T.Raycaster(), ndc = new T.Vector2(), down = new T.Vector3(0, -1, 0), tablePlane = new T.Plane(new T.Vector3(0, 1, 0), 0), tmp = new T.Vector3();
    const castScreen = (x, y) => { ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, kit.camera); return cast(); };
    const castDown = (p) => { ray.set(tmp.set(p.x, 3, p.z), down); return cast(); };
    function cast() { const h = P.pick(ray); if (h) return h; const pt = new T.Vector3(); return ray.ray.intersectPlane(tablePlane, pt) ? { point: pt, uv: null } : null; }
    function begin(h) {
      if (!h) return; hand.on = true; hand.point.copy(h.point); hand.uv = h.uv; hand.lastUV = h.uv; hand.wasOff = !h.uv; hand.cutting = false; hand.onPaper = h.uv ? h.point.clone() : null;
      if (tool === 3 && h.uv) { P.cutStart(h.uv, false); hand.cutting = true; }
      if (tool === 0) { if (h.uv && P.grab(h.point)) hand.lift = 0.06; else hand.on = false; }
      if (tool === 1 || tool === 2) P.tool = () => P.press(hand.point, R.press, tool === 2);
      if (tool === 4) P.tool = (step) => P.crumple(hand.point, R.crumple, step);
    }
    function during(h, liftPlane) {
      if (!hand.on) return;
      if (tool === 0) {   // dragging at the lifted height
        const t = new T.Vector3();
        if (liftPlane) { if (!ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -(hand.point.y + hand.lift)), t)) return; }
        else t.set(cursor.x, hand.point.y + hand.lift, cursor.z);
        P.drag(t); return;
      }
      if (!h) return;
      hand.point.copy(h.point);
      if (tool === 3) {   // scissors (kit/paper.js joins the pieces of the stroke)
        if (h.uv) { if (!hand.cutting) { P.cutStart(h.uv, hand.wasOff); hand.cutting = true; } else P.cutTo(h.uv); hand.wasOff = false; hand.onPaper = h.point.clone(); }
        // missed the paper: only off it once clearly away from where it last touched (looking down through the slit
        // just cut doesn't count, or the stroke would stop and start again crooked)
        else if (!hand.onPaper || h.point.distanceTo(hand.onPaper) > P.sp * 2.5) { if (hand.cutting) P.cutEnd(true); hand.cutting = false; hand.wasOff = true; }
      }
    }
    function end() { if (!hand.on) return; hand.on = false; P.drop(); P.tool = null; cutLine.visible = false; if (hand.cutting) P.cutEnd(false); hand.cutting = false; }
    const v = (id) => LAB.get(id);
    let sheet = [v('paper.size'), v('paper.grain')];
    const fresh = () => { end(); P.reset(); kit.say('New sheet'); };
    kit.canvas.addEventListener('wheel', (e) => { if (hand.on && tool === 0) { hand.lift = Math.max(0, Math.min(0.6, hand.lift - e.deltaY * 0.0006)); e.preventDefault(); } }, { passive: false });
    setTool(0);
    return {
      pointer(type, x, y) {
        if (kit.panelOpen()) return;
        hand.src = 'pointer';
        if (type === 'pointerdown') { const h = castScreen(x, y); begin(h); if (h) ring.position.copy(h.point); }
        else if (type === 'pointermove') { const h = castScreen(x, y); if (h) ring.position.copy(h.point).y += 0.003; during(h, true); }
        else end();
      },
      frame(dt, input, camYaw) {
        // the controller's hand
        if (Math.hypot(input.x, input.z) > 0.05 && !kit.panelOpen()) {
          const c = Math.cos(camYaw), s = Math.sin(camYaw); cursor.x += (input.x * c + input.z * s) * 0.7 * dt; cursor.z += (-input.x * s + input.z * c) * 0.7 * dt;
          cursor.x = Math.max(-1.2, Math.min(1.2, cursor.x)); cursor.z = Math.max(-0.85, Math.min(0.85, cursor.z)); hand.src = 'pad';
        }
        const A = kit.held('a') && !kit.panelOpen();
        if (A && !hand.on) { hand.src = 'pad'; begin(castDown(cursor)); }
        if (!A && hand.on && hand.src === 'pad') end();
        if (hand.on && hand.src === 'pad') { if (tool === 0) hand.lift = Math.max(0, Math.min(0.6, hand.lift + (kit.padValue('rt') - kit.padValue('lt') + (kit.held('rt') ? 1 : 0) - (kit.held('lt') ? 1 : 0)) * 0.3 * dt)); during(castDown(cursor), false); }
        if (hand.src === 'pad') { const h = castDown(cursor); if (h) ring.position.copy(h.point).y += 0.003; }
        if (kit.pressed('x')) setTool(tool - 1);
        if (kit.pressed('l3')) fresh();
        if (v('paper.size') !== sheet[0] || v('paper.grain') !== sheet[1]) { sheet = [v('paper.size'), v('paper.grain')]; fresh(); }
        P.step(dt);
        if (hand.on && tool === 0 && P.grabbed) ring.position.copy(P.grabbed.target);
      },
      actLabel: () => TOOLS[tool][0],
      act(src) { if (src === 'touch') setTool(tool + 1); },
      hop(src) { if (src === 'touch') fresh(); else setTool(tool + 1); },
      key(k) { if (/^Digit[1-5]$/.test(k)) { setTool(+k.slice(5) - 1); return true; } if (k === 'KeyN') { fresh(); return true; } return false; }
    };
  }
});
