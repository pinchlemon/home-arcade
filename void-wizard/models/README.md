# Void Wizard models

`void_wizard.glb` is a low-poly rigged wizard: hooded robe, void face with two glowing eyes, ram horns (their flat roots run into the head), bell sleeves and hands, a twisted two-strand rope belt with a knot, and on it a medallion (rim, amber eye, bail ring, on a belt loop), a drawstring pouch, a stoppered flask with a glowing drop, a caged crystal at the back and two cord ends (one with a tassel). A fringe of 16 tassels hangs off the hem's bottom edge, and a tassel hangs off the hood's tip. About 8,300 triangles and 33 bones: `root`, `spine`, `head`, `hood_tip`, `L_`/`R_` `arm_upper`, `arm_lower`, `hand`, and 23 `dangle_` bones: `dangle_fringe00`-`15` (on `root`), `dangle_tip` (on `hood_tip`), and `dangle_cord`, `dangle_cord2`, `dangle_medallion`, `dangle_pouch`, `dangle_flask`, `dangle_crystal` (on `spine`). Each dangle bone points down its piece, from where it hangs. In the game each is a pendulum of its own with gravity, momentum and the robe to rest on (the Models shelf's Swing and Air drag); the animations only hold them at rest. The horns' roots sit in the hood's wall, so they can't be seen from inside the hood. The hood droops into the game's tip at the back, weighted to `hood_tip`: it flops in the Run, sways in the Idle and whips in the Throw. Its three animations are `Idle` (2 s loop), `Run` (0.7 s loop) and `Throw` (0.8 s, right arm).

Materials: `M_Wizard_Robe` is white, so the game can tint it per wizard. The others are `M_Wizard_Hem`, `M_Wizard_Void` (black), `M_Wizard_Eye` (emissive), `M_Wizard_Hand`, `M_Wizard_Horn`, `M_Wizard_Rope`, `M_Wizard_Tassel`, `M_Wizard_Charm`, `M_Wizard_Gem` (glows), `M_Wizard_Leather` and `M_Wizard_Glass` (see-through).

Made in Blender 5.2 through the Blender MCP, following the skill pack in `.claude/skills` (blender-director → character-artist, lowpoly-style, rigging, animation, export-pipeline). The Blender file is `source/void_wizard.blend`; the action clips are kept as muted NLA tracks and exported as glTF animations (NLA tracks mode, +Y up). It faces -Y in Blender, which is +Z in three.js, the way the game's wizards face.

Used by the Models shelf (`lab/models.js`), loaded with `lib/three-examples/GLTFLoader.js` (three r128).

## void_wizard_tripo.glb (HORNED)

An AI-made model from Tripo (horns, floating gloves, big boots, fringed poncho, hood tip with a tassel), made game-ready in Blender:
- Its 64 pieces were cut from about 2 million triangles to 12,800, each by how big it is.
- Its 192 texture images were baked into vertex colours (`COLOR_0`), so no textures load.
- The robe and hood's blue became grey (`M_Tripo_Robe`) so the game can tint them. Everything else is `M_Tripo_Color`, in its own colours.
- Stood up to face +Z (three.js) at 1.36 m tall.
- Rigged with 8 bones: `root`, `spine`, `head` (with the horns and face), `hood_tip`, the floating `L_hand`/`R_hand` (moved, not swung), and `L_foot`/`R_foot` (they step in the Run). Same `Idle`, `Run` and `Throw` animations as the simple wizard.
- Its scene in `source/void_wizard.blend` is `Tripo`.
