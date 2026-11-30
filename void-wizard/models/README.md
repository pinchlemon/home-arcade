# Void Wizard models

`void_wizard.glb` is a low-poly rigged wizard: hooded robe, void face with two glowing eyes, bell sleeves and hands. About 1,300 triangles and 9 bones (`root`, `spine`, `head`, and `L_`/`R_` `arm_upper`, `arm_lower`, `hand`). Its three animations are `Idle` (2 s loop), `Run` (0.7 s loop) and `Throw` (0.8 s, right arm).

Materials: `M_Wizard_Robe` is white, so the game can tint it per wizard (set its colour). The others are `M_Wizard_Hem`, `M_Wizard_Void` (black), `M_Wizard_Eye` (emissive) and `M_Wizard_Hand`.

Made in Blender 5.2 through the Blender MCP, following the skill pack in `.claude/skills` (blender-director → character-artist, lowpoly-style, rigging, animation, export-pipeline). The Blender file is `source/void_wizard.blend`; the action clips are kept as muted NLA tracks and exported as glTF animations (NLA tracks mode, +Y up). It faces -Y in Blender, which is +Z in three.js, the way the game's wizards face.

Not used by the game yet. Load it with `lib/three-examples/GLTFLoader.js` (three r128).
