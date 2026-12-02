// Ingredient: Stage. How the world itself is drawn, before any screen effect.
//   Resolution (draw fewer pixels: 240p and so on), Shading (TOON bands, UNLIT flat colour, SOFT light),
//   Toon bands, Lights (THREE: key, fill, rim and sky; ONE: a single key light; NONE: flat ambient only),
//   Outline (an inverted hull: a black copy of each thing pushed out along its normals, drawn inside out),
//   Animation steps (ON TWOS holds each pose for 1/12 s, like hand-drawn animation), Sky colour.
// And Camera: distance, height, field of view (low is flat and model-like).
// Everything a study makes should go through KIT.mesh(geometry, colour, opts), so these knobs reach it.
(() => {
  const game = LAB.game, T = game.THREE;
  const v = (id, d) => LAB.get(id) ?? d;
  const SKIES = [['NIGHT', 0x0d0b16], ['DUSK', 0x2b1a33], ['PAPER', 0xefe6d2], ['VOID', 0x000000], ['SKY', 0x8fc3e8], ['MINT', 0xbfe8d0]];
  const RES = [0, 480, 360, 240, 160, 120];
  const SHADES = ['TOON', 'UNLIT', 'SOFT'];

  // ---- toon gradient (shared by every toon material)
  let grad = null;
  function gradient(n) {
    const data = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { const g = Math.round(55 + (175 * i) / (n - 1)); data.set([g, g, g, 255], i * 4); }
    const tex = new T.DataTexture(data, n, 1, T.RGBAFormat); tex.minFilter = tex.magFilter = T.NearestFilter; tex.needsUpdate = true; tex.generateMipmaps = false;
    return tex;
  }
  // ---- the outline: one shared uniform for its thickness
  const OUT = { value: 0 };
  function hullMat(skinned) {
    const m = new T.MeshBasicMaterial({ color: 0x0a0a0e, side: T.BackSide, skinning: skinned });
    m.onBeforeCompile = (s) => { s.uniforms.uOut = OUT;
      s.vertexShader = 'uniform float uOut;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normal * uOut;'); };
    m.customProgramCacheKey = () => 'hull';
    return m;
  }
  const HULL = { plain: null, skin: null };

  // a material for a thing, in the current shading (userData: col, glow, skinned, flat)
  function material(u) {
    const sh = v('stage.shade', 0), base = { color: u.col.clone(), skinning: !!u.skinned, vertexColors: !!u.vc, transparent: !!u.opacity, opacity: u.opacity || 1, side: u.side ?? T.FrontSide };
    if (u.glow) return new T.MeshBasicMaterial({ ...base, color: u.col.clone().multiplyScalar(u.glow) });
    if (sh === 1) return new T.MeshBasicMaterial(base);
    if (sh === 2) return new T.MeshLambertMaterial(base);
    grad = grad || gradient(v('stage.bands', 3));
    return new T.MeshToonMaterial({ ...base, gradientMap: grad });
  }
  function restyle() {
    game.scene && game.scene.traverse(o => {
      if (!o.isMesh || !o.userData.kit) return;
      const old = o.material; o.material = material(o.userData); if (old && old !== o.material) old.dispose();
    });
  }
  // the outline copies: made once per thing, shown while Outline is on
  function hulls() {
    const on = v('stage.outline', 0) > 0;
    OUT.value = v('stage.outline', 0);
    game.scene && game.scene.traverse(o => {
      if (!o.isMesh || !o.userData.kit || o.userData.outline === false) return;
      if (!o.userData.hull && on) {
        let h;
        if (o.isSkinnedMesh) { h = new T.SkinnedMesh(o.geometry, HULL.skin || (HULL.skin = hullMat(true))); h.bind(o.skeleton, o.bindMatrix); }
        else h = new T.Mesh(o.geometry, HULL.plain || (HULL.plain = hullMat(false)));
        h.userData.isHull = true; h.frustumCulled = false; h.position.copy(o.position); h.quaternion.copy(o.quaternion); h.scale.copy(o.scale);
        h.renderOrder = -1;
        o.parent.add(h); o.userData.hull = h; h.userData.of = o;
      }
      if (o.userData.hull) o.userData.hull.visible = on && o.visible;
    });
  }
  // hulls of things that move follow them (studies move things by position/rotation)
  FEATURES.on('frame', () => {
    if (!v('stage.outline', 0) || !game.scene) return;
    game.scene.traverse(o => { const h = o.userData.hull; if (h) { h.position.copy(o.position); h.quaternion.copy(o.quaternion); h.scale.copy(o.scale); h.visible = o.visible; } });
  });

  // ---- lights: made here so the Lights knob can switch them
  const L = {
    key: new T.DirectionalLight(0xfff1dc, 0.8), fill: new T.DirectionalLight(0x8aa0ff, 0.22),
    rim: new T.DirectionalLight(0xffffff, 0.3), sky: new T.HemisphereLight(0xbcd0ff, 0x3a2c30, 0.3), flat: new T.AmbientLight(0xffffff, 1)
  };
  L.key.position.set(4, 8, 5); L.fill.position.set(-6, 3, -2); L.rim.position.set(-2, 4, -7);
  function lights() {
    const n = v('stage.lights', 0);
    L.key.visible = n !== 2; L.fill.visible = n === 0; L.rim.visible = n === 0; L.sky.visible = n === 0; L.flat.visible = n === 2;
    L.key.intensity = n === 1 ? 1.15 : 0.8;
  }
  function sky() { if (game.scene) game.scene.background = new T.Color(SKIES[v('stage.sky', 0)][1]); }

  window.KIT = {
    SKIES, lights: L,
    // a thing in the world that follows the Stage knobs. opts: { glow: brightness for things that give light, outline: false, flat, vc }
    mesh(geo, col, opts = {}) {
      const u = { kit: true, col: new T.Color(col), glow: opts.glow || 0, outline: opts.outline, vc: opts.vc, opacity: opts.opacity, side: opts.side };
      if (opts.flat && geo.index) geo = geo.toNonIndexed();
      const m = new T.Mesh(geo, null); Object.assign(m.userData, u); m.material = material(m.userData);
      return m;
    },
    // a loaded model's meshes, taken over by the Stage (their colours given by colourOf(material name))
    adopt(root, colourOf) {
      root.traverse(o => {
        if (!o.isMesh) return;
        const c = colourOf(o.material && o.material.name, o.material);
        Object.assign(o.userData, { kit: true, col: new T.Color(c.col), glow: c.glow || 0, skinned: !!o.isSkinnedMesh, outline: c.outline, opacity: c.opacity });
        o.material = material(o.userData); o.frustumCulled = false;
      });
    },
    restyle, refreshHulls: hulls,
    // how long animation waits between poses (0: every frame)
    step: () => { const f = v('stage.twos', 0); return f ? 1 / f : 0; },
    setup(scene) { for (const k in L) scene.add(L[k]); lights(); sky(); }
  };

  LAB.shelf('stage', 'Stage', () => [
    { id: 'res', label: 'Resolution', help: 'Draw fewer pixels, then blow them up', min: 0, max: RES.length - 1, step: 1, value: 0, fmt: (x) => (x ? RES[x] + 'p' : 'FULL'), apply: () => SKETCH.resize() },
    { id: 'shade', label: 'Shading', help: 'TOON bands, UNLIT flat colour, or SOFT light', min: 0, max: 2, step: 1, value: 0, fmt: (x) => SHADES[x], apply: () => { restyle(); hulls(); } },
    { id: 'bands', label: 'Toon bands', help: 'How many steps of light and shadow', min: 2, max: 5, step: 1, value: 3, apply: (n) => { grad = gradient(n); restyle(); } },
    { id: 'lights', label: 'Lights', help: 'THREE (key, fill, rim, sky), ONE key light, or NONE', min: 0, max: 2, step: 1, value: 0, fmt: (x) => ['THREE', 'ONE', 'NONE'][x], apply: lights },
    { id: 'outline', label: 'Outline', help: 'Black edge around everything (inverted hull)', min: 0, max: 0.08, step: 0.005, value: 0, fmt: (x) => (x ? Math.round(x * 1000) + ' mm' : 'OFF'), apply: hulls },
    { id: 'twos', label: 'Animation steps', help: 'Hold each pose, like hand-drawn animation', min: 0, max: 12, step: 4, value: 0, fmt: (x) => (!x ? 'SMOOTH' : x === 12 ? 'ON TWOS' : x === 8 ? 'ON THREES' : x + ' FPS') },
    { id: 'sky', label: 'Sky', help: 'The colour behind everything', min: 0, max: SKIES.length - 1, step: 1, value: 0, fmt: (x) => SKIES[x][0], apply: sky }
  ]);
  LAB.shelf('view', 'Camera', () => [
    { id: 'dist', label: 'Distance', help: 'How far the camera sits', min: 3, max: 30, step: 0.5, value: 8 },
    { id: 'pitch', label: 'Height', help: 'Looking down at 90, from the side at 5', min: 5, max: 85, step: 5, value: 35 },
    { id: 'fov', label: 'Lens', help: 'Low is flat like a toy photo; high is wide and warped', min: 8, max: 100, step: 2, value: 45, fmt: (x) => x + '°' }
  ]);
})();
