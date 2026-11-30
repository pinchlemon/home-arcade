// Ingredient: Ink & palette. A screen stage after the Lab's screen effects (LAB.screen.add, see void-wizard/lab/look.js).
//   Colours: the picture in only 2 to 6 colours from one palette, chosen by how light each pixel is (dark to light),
//     with optional ordered dither between them.
//   Ink edges: lines where the light changes sharply (a Sobel filter), in the palette's darkest colour.
//   Boil: the lines and the dither jump a little 8 times a second, like redrawn frames in hand-drawn animation.
//   Paper: a fibre texture multiplied over everything.
(() => {
  const game = LAB.game, T = game.THREE;
  const v = (id, d) => LAB.get(id) ?? d;
  // dark to light; N colours take evenly spaced ones (2 = first and last)
  const PALS = [
    ['PAPER & INK', [0x17151d, 0x3b3247, 0x7a5f6e, 0xbf9a83, 0xe3cfa9, 0xf4ecd8]],
    ['RISO', [0x1d1a3a, 0x3255a4, 0xff48b0, 0xf6a4c8, 0xffe8a3, 0xfff8ec]],
    ['GAME BOY', [0x0f380f, 0x1f4f1f, 0x306230, 0x6f9a1f, 0x8bac0f, 0x9bbc0f]],
    ['BRUISE', [0x120b1a, 0x3a1f4a, 0x6b2f6b, 0xa8506d, 0xe0a07a, 0xf7e3c4]],
    ['SUNSET', [0x1a0f2e, 0x5a1f4f, 0xb3364a, 0xf07b3f, 0xffc860, 0xfff1c9]],
    ['MONO', [0x000000, 0x333333, 0x666666, 0x999999, 0xcccccc, 0xffffff]],
    ['BLUEPRINT', [0x0b2a5b, 0x123b7a, 0x2856a8, 0x6d93d6, 0xb7cdf2, 0xf2f6ff]]
  ];
  const FRAG = `
    uniform sampler2D tDiffuse; uniform vec2 res; uniform float n, dither, edge, boil, paper, time; uniform vec3 pal[6];
    varying vec2 vUv;
    float lum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float bayer2(vec2 a){ a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
    float bayer4(vec2 a){ return bayer2(0.5 * a) * 0.25 + bayer2(a); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
    void main(){
      float tick = floor(time * 8.0);
      vec2 uv = vUv;
      if (boil > 0.0) uv += (vec2(noise(vUv * 9.0 + tick * 3.1), noise(vUv * 9.0 - tick * 1.7)) - 0.5) * boil * 0.006;
      vec3 col = texture2D(tDiffuse, uv).rgb;
      if (n >= 2.0) {
        float d = dither > 0.0 ? (bayer4(gl_FragCoord.xy / 2.0 + tick * boil) - 0.5) * dither : 0.0;
        float k = clamp(floor(clamp(lum(col), 0.0, 1.0) * n + d * 1.0), 0.0, n - 1.0);
        float idx = n <= 1.0 ? 0.0 : floor(k * 5.0 / (n - 1.0) + 0.5);
        vec3 c = pal[0];
        for (int i = 1; i < 6; i++) if (float(i) == idx) c = pal[i];
        col = c;
      }
      if (edge > 0.0) {
        vec2 px = edge / res; float tl = lum(texture2D(tDiffuse, uv + px * vec2(-1.0, 1.0)).rgb), t = lum(texture2D(tDiffuse, uv + px * vec2(0.0, 1.0)).rgb),
          tr = lum(texture2D(tDiffuse, uv + px * vec2(1.0, 1.0)).rgb), l = lum(texture2D(tDiffuse, uv - vec2(px.x, 0.0)).rgb), r = lum(texture2D(tDiffuse, uv + vec2(px.x, 0.0)).rgb),
          bl = lum(texture2D(tDiffuse, uv + px * vec2(-1.0, -1.0)).rgb), b = lum(texture2D(tDiffuse, uv - vec2(0.0, px.y)).rgb), br = lum(texture2D(tDiffuse, uv + px * vec2(1.0, -1.0)).rgb);
        float gx = -tl - 2.0 * l - bl + tr + 2.0 * r + br, gy = -tl - 2.0 * t - tr + bl + 2.0 * b + br;
        float e = smoothstep(0.12, 0.3, sqrt(gx * gx + gy * gy));
        col = mix(col, pal[0], e);
      }
      if (paper > 0.0) { float f = noise(gl_FragCoord.xy * vec2(0.9, 0.12)) * 0.5 + noise(gl_FragCoord.xy * 0.35) * 0.5;
        col *= 1.0 - paper * 0.22 * f; }
      gl_FragColor = vec4(col, 1.0);
    }`;
  let quad = null;
  const on = () => v('ink.n', 0) >= 2 || v('ink.edge', 0) > 0 || v('ink.paper', 0) > 0;
  LAB.screen.add({
    active: on,
    render(r, from, to, now) {
      if (!quad) {
        const u = { tDiffuse: { value: null }, res: { value: new T.Vector2() }, n: { value: 0 }, dither: { value: 0 }, edge: { value: 0 }, boil: { value: 0 }, paper: { value: 0 }, time: { value: 0 },
          pal: { value: [0, 1, 2, 3, 4, 5].map(() => new T.Color()) } };
        const mat = new T.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false,
          vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: FRAG });
        const sc = new T.Scene(), mesh = new T.Mesh(new T.PlaneGeometry(2, 2), mat); mesh.frustumCulled = false; sc.add(mesh);
        const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad = { u, render: (rr) => rr.render(sc, cam) };
      }
      const u = quad.u, P = PALS[v('ink.pal', 0)][1];
      u.tDiffuse.value = from.texture; u.res.value.set(from.width, from.height); u.time.value = now;
      u.n.value = v('ink.n', 0); u.dither.value = v('ink.dither', 0); u.edge.value = v('ink.edge', 0); u.boil.value = v('ink.boil', 0); u.paper.value = v('ink.paper', 0);
      P.forEach((c, i) => u.pal.value[i].setHex(c));
      r.setRenderTarget(to); quad.render(r); return true;
    }
  });
  const sync = () => LAB.screen.sync();
  LAB.shelf('ink', 'Ink & palette', () => [
    { id: 'n', label: 'Colours', help: 'Only this many colours, dark to light', min: 0, max: 6, step: 1, value: 0, fmt: (x) => (x < 2 ? 'OFF' : String(x)), apply: sync },
    { id: 'pal', label: 'Palette', help: 'Which colours', min: 0, max: PALS.length - 1, step: 1, value: 0, fmt: (x) => PALS[x][0] },
    { id: 'dither', label: 'Dither', help: 'Dots between the colours', min: 0, max: 1, step: 0.05, value: 0 },
    { id: 'edge', label: 'Ink edges', help: 'Lines where the light changes sharply', min: 0, max: 3, step: 0.25, value: 0, apply: sync },
    { id: 'boil', label: 'Boil', help: 'Lines jump 8 times a second, like redrawn frames', min: 0, max: 2, step: 0.1, value: 0 },
    { id: 'paper', label: 'Paper', help: 'Fibre texture over everything', min: 0, max: 1, step: 0.05, value: 0, apply: sync }
  ]);
})();
