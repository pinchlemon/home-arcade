// Ingredient: Screen canvas. A flat 2D picture for studies drawn with a canvas (Flow field, Life, Tiles): a plane that
// always fills the screen in front of the camera, so the screen effects (Ink, Tone, Screen, Look...) still reach it.
// KIT.screenCanvas(scene, { long, smooth }) -> { cv, g, w, h, size(long), onSize, draw() }:
//   long: pixels along the screen's longer side (the shorter follows the screen's shape); size(n) changes it.
//   smooth: false for crisp pixels. onSize(w, h) is called whenever the canvas is made again (the picture is cleared).
//   Call draw() after drawing each frame so the new picture is used.
// Also the palettes every Patch-like study shares: KIT.palette(i) -> ['#rrggbb', ...], KIT.PALETTE_NAMES.
(() => {
  const T = LAB.game.THREE;
  const css = (c) => '#' + c.toString(16).padStart(6, '0');
  KIT.palette = (i) => KIT.PATCH.PALS[Math.max(0, Math.min(KIT.PATCH.PALS.length - 1, i | 0))][1].map(css);
  KIT.PALETTE_NAMES = KIT.PATCH.PALS.map(p => p[0]);
  KIT.BACKS = [['DARK', '#060607'], ['PAPER', '#efe6d2'], ['INK', '#14122a']];
  KIT.screenCanvas = (scene, opts = {}) => {
    const cv = document.createElement('canvas'), g = cv.getContext('2d');
    const mat = new T.MeshBasicMaterial({ depthTest: false, depthWrite: false });
    const mesh = new T.Mesh(new T.PlaneGeometry(1, 1), mat);
    mesh.renderOrder = -10; mesh.frustumCulled = false; scene.add(mesh);
    const dir = new T.Vector3();
    const S = { cv, g, w: 0, h: 0, long: opts.long || 640, onSize: null, mesh, aspect: 0,
      size(n) { S.long = n; S.aspect = 0; S.fit(); },
      fit() {
        const a = innerWidth / innerHeight;
        if (Math.abs(a - S.aspect) < 1e-3 && cv.width) return;
        S.aspect = a;
        cv.width = S.w = Math.max(8, Math.round(a < 1 ? S.long * a : S.long)); cv.height = S.h = Math.max(8, Math.round(a < 1 ? S.long : S.long / a));
        if (mat.map) mat.map.dispose();
        const tex = new T.CanvasTexture(cv);
        tex.minFilter = tex.magFilter = opts.smooth === false ? T.NearestFilter : T.LinearFilter; tex.generateMipmaps = false;
        mat.map = tex; mat.needsUpdate = true;
        if (S.onSize) S.onSize(S.w, S.h);
      },
      draw() { if (mat.map) mat.map.needsUpdate = true; }
    };
    // placed just before it is drawn, with the camera that draws it: always exactly the whole screen
    mesh.onBeforeRender = (r, s, cam) => {
      cam.getWorldDirection(dir);
      mesh.position.copy(cam.position).addScaledVector(dir, 1);
      mesh.quaternion.copy(cam.quaternion);
      const h = 2 * Math.tan((cam.fov * Math.PI) / 360);
      mesh.scale.set(h * cam.aspect, h, 1);
      mesh.updateMatrixWorld();
    };
    S.fit();
    return S;
  };
})();
