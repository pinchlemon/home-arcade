# vfx.lab: the effect engine and starter effects

`engine.js` and `presets.js` are `js/engine.js` and `js/presets.js` from [spellbound-labs/vfx.lab](https://github.com/spellbound-labs/vfx.lab) (commit 336b3a5549a134b23398609193f88bff3646bca9), © 2026 Spellbound Labs, MIT licence (`LICENSE`). Its editor (`js/editor.js`, `index.html`) isn't copied.

Changed in `engine.js`, so its effects can be placed anywhere in another scene (moved, turned, scaled by the object they're in) instead of only around the editor's centre:
- particles and ribbons are drawn through `modelViewMatrix` instead of `viewMatrix` (their sprites grow with the object's scale, and ribbons face the camera seen from the object's own space);
- `VFX.PathData` is exported.
`presets.js` is unchanged.

Used by Void Wizard's Lab, Spells shelf (`void-wizard/lab/spells.js`): each wizard's abilities and some shared moments play these effects inside the game's own scene, without vfx.lab's renderer, bloom or screen looks.
