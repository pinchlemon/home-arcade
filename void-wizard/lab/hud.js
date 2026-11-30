// Lab shelf: Screen. What's drawn over the game: the words in the corner, the centipede's health bar, and the solid's badge.
// Aura meter: the Solid's resonance (0 to 5) as the progress meter from Aura Clash UI (lib/aura-clash, MIT): a bar in
// three levels that flares at each, with ground cracks and ribbons at LV.2 and a full overdrive aura and lightning at
// LV.3 (resonance 5: the Pentacle and big abilities). It's loaded the first time it's switched on, and taken out (with
// its WebGL layers) when it's switched off.
// Hidden things come back as soon as the switch goes back on. Use the start mix (Saved shelf) to keep them hidden.
LAB.shelf('hud', 'Screen', (game) => {
  const css = document.createElement('style');
  css.textContent = 'body.lab-notext .hud{display:none!important} body.lab-nobadge .solid-name{display:none!important}';
  document.head.appendChild(css);
  const flag = (cls) => (v) => document.body.classList.toggle(cls, !v);
  // ---- the aura meter ----
  const ELS = ['arcane', 'thunder', 'solar'];
  let wrap = null, meter = null, loading = false, lastV = -1;
  const knob = (k, d) => { const v = LAB.get('hud.' + k); return v == null ? d : v; };
  function place() {
    if (!wrap) return;
    const sz = knob('auraSize', 0.5), pos = knob('auraPos', 0);
    wrap.style.transform = 'translateX(-50%) scale(' + sz + ')';
    wrap.style.top = pos === 1 ? '2px' : '';
    wrap.style.bottom = pos === 1 ? '' : (-30 * sz) + 'px';
    wrap.style.transformOrigin = pos === 1 ? '50% 0' : '50% 100%';
  }
  function showMeter(on) {
    if (!on) { if (wrap) { wrap.remove(); wrap = null; meter = null; lastV = -1; } return; }
    if (wrap || loading) return;
    loading = true;
    document.documentElement.dataset.auraTheme = 'dark';                 // read when its runtime starts
    document.documentElement.dataset.auraElement = ELS[knob('auraEl', 0)];
    import(new URL('../lib/aura-clash/meter.js', location.href).href).then(() => customElements.whenDefined('aura-meter')).then(() => {
      loading = false;
      if (!knob('aura', 0)) return;                                       // switched off while it loaded
      const R = window.AuraClash;
      R.sounds(new URL('../lib/aura-clash/sounds/', location.href).href);
      R.muted = !knob('auraSound', 1);
      R.setElement(ELS[knob('auraEl', 0)]);
      wrap = document.createElement('div');
      wrap.style.cssText = 'position:fixed;left:50%;width:420px;pointer-events:none;z-index:5';
      meter = document.createElement('aura-meter');
      meter.setAttribute('label', 'Resonance');
      wrap.appendChild(meter); document.body.appendChild(wrap);
      const st = document.createElement('style');   // just the bar: not its demo buttons and caption
      st.textContent = '.meter-chips,.line{display:none!important}';
      (meter.shadowRoot || meter).appendChild(st);
      place();
    }).catch((e) => { loading = false; console.error('aura meter', e); });
  }
  function meterFrame() {
    if (!meter) return;
    const o = game.orb, v = Math.round(Math.max(0, Math.min(5, (o && o.res) || 0)) / 5 * 100);
    if (v !== lastV) { lastV = v; meter.value = v; }
  }
  return [
    { id: 'text', label: 'Words', help: 'Title, score, buddy mode, controls, tips and the mode link', kind: 'onoff', value: 1, dice: false, apply: flag('lab-notext') },
    { id: 'bars', label: 'Classic demon bar', help: "The game's own health bar for the demon (Match has one with the capture point; the wizards' bars come with Health, on the Wizards shelf)", kind: 'onoff', value: 1, dice: false,
      frame: () => { game.hpBar.visible = false; } },
    { id: 'youRing', label: 'Your ring', help: 'The white ring under the wizard you play (and the gold one under who you would switch to)', kind: 'onoff', value: 1, dice: false,
      frame: () => { if (game.youRing) game.youRing.visible = false; if (game.nextRing) game.nextRing.visible = false; } },
    { id: 'aura', label: 'Aura meter', help: "The Solid's resonance as a power meter: it flares at each third, cracks the ground and throws ribbons at LV.2, and goes full overdrive with lightning at 5 (from Aura Clash UI)", kind: 'onoff', value: 0, dice: false,
      apply: showMeter, frame: meterFrame },
    { id: 'auraEl', label: 'Aura element', help: 'The aura meter\'s colours: ARCANE purple, THUNDER blue and gold, SOLAR fire', min: 0, max: 2, step: 1, value: 0, dice: false,
      fmt: (x) => ['ARCANE', 'THUNDER', 'SOLAR'][x], apply: (v) => { if (window.AuraClash) window.AuraClash.setElement(ELS[v]); } },
    { id: 'auraSize', label: 'Aura size', help: 'How big the aura meter is drawn', min: 0.3, max: 1, step: 0.05, value: 0.5, dice: false, fmt: (x) => Math.round(x * 100) + '%', apply: place },
    { id: 'auraPos', label: 'Aura place', help: 'Where the aura meter sits', min: 0, max: 1, step: 1, value: 0, dice: false, fmt: (x) => ['BOTTOM', 'TOP'][x], apply: place },
    { id: 'auraSound', label: 'Aura sound', help: 'The aura meter\'s own sounds when it reaches each level', kind: 'onoff', value: 1, dice: false, apply: (v) => { if (window.AuraClash) window.AuraClash.muted = !v; } },
    { id: 'badge', label: 'Solid badge', help: 'The big spinning solid and its name in the corner', kind: 'onoff', value: 1, dice: false, apply: (v) => { flag('lab-nobadge')(v); game.hudOff = !v; } }   // hidden, it isn't drawn either
  ];
});
