# Sketchbook

A style sandbox inside Hedron, apart from the games: a place to try visual styles until one feels like hers. Opened from **Art › Sketchbook** (X on the controller). Its colour is Art's pink.

The idea: a look comes out of how a thing plays and out of making lots of small things fast, not out of a settings screen. So the Sketchbook is a book of small **playable studies**, a shared shelf of **ingredients** (knobs), **constraint cards** with a dice roll, and a **style journal**.

## Parts

- `index.html`, `sketchbook.css`, `sketchbook.js`: the frame. Renderer, input (controller, touch, keys), the top bar, the card chips and the panel (Study, Looks, Knobs, Cards, Journal). The panel's lists are paged to fit; the page never scrolls.
- `host.js`: a small stand-in for the Void Wizard Lab (`void-wizard/features/lab.js`). It gives `LAB.shelf`, `LAB.get`, `LAB.game` and `FEATURES.on`, so the Lab's own shelf files load here **unchanged**: `void-wizard/lab/look.js` (Look, Echo, Colour, Tone, Screen), `effects.js` (Glow, Print; Moments is hidden here) and `ps1.js` (PS1). A knob's value comes from three layers, strongest first: **card** (locked while the card is in play), **tweak** (turned by hand, kept per study and look), **look** (the study's recipe), then the knob's normal value.
- `kit/`: the Sketchbook's own ingredients, written as Lab shelves:
  - `stage.js`: Stage (Resolution, Shading TOON/UNLIT/SOFT, Toon bands, Lights THREE/ONE/NONE, Outline as an inverted hull, Animation steps, Sky) and Camera (Distance, Height, Lens). `KIT.mesh(geometry, colour, opts)` makes a thing these knobs reach; `KIT.adopt(model, colourOf)` hands a loaded model to them.
  - `ink.js`: Ink & palette, a screen stage (`LAB.screen.add`): 2 to 6 colours from a palette by lightness, dither, Sobel ink edges, Boil, Paper.
  - `spring.js`: Springs, second-order motion from t3ssel8r's "Giving Personality to Procedural Animations using Math". `new KIT.Spring(n, start).step(dt, target, f, z, r)` for any n numbers; three knobs per group: speed (f, Hz), settle (z, damping) and kick (r, response; below 0 winds up the wrong way first). Groups: Tassels, Hood, Turning, Camera, Plants (`KIT.spring('tassel')` gives `[f, z, r]`). Picking one of its knobs in the Knobs tab draws its step response (a toy's `graph(canvas)`).
  - `legs.js`: Legs, shared by Creature and Spider. `KIT.leg(scene)`: `L.plan(dt, o)` plants the foot and steps when it falls Step from where it wants to be and the caller's gait says `free` (an arc lasting stepT, landing `lead` ahead, which must stay under Step or it steps again at once; then it stays down 3/4 of stepT); a foot 1.8 Steps away or out of reach steps anyway. `loose` (0 to 1) gives each step its own trigger distance, length and rest; `settle` lets a foot a little off step back under a body standing still. `L.pose(o)` is two-bone IK towards `pole`, with an optional `tarsus` (the foot pointing down). Feet follow `ground(x, z)`.
  - `spider.js`: Spider, `KIT.spider(scene, { ground })`: 4, 6 or 8 legs; Gait ALTERNATE (two groups in turn), WAVE (no two neighbours) or FREE; Spread, Knee height, Tarsus, Step, Step time; the body rides Height over the ground under its feet and tilts to their slope on a spring (Bob speed, Bob settle). Each foot's resting spot is pulled in until it is well inside the leg's reach, and each foot leads the way its own resting spot moves (around the body when it turns). Looseness varies every step and keeps any two legs from lifting in the same instant, so a group ripples instead of moving in lockstep. `S.pounce()`, `S.rear()`, Skin, Eye glow.
  - `flop.js`: Flop, a floppy physics character (active ragdoll, like Gang Beasts). `KIT.flop(scene, { x, z, colour })`: 11 points joined by sticks, moved by Verlet steps at 120 a second; muscles pull each point toward a walking pose built round an invisible root that the input moves (Muscle; Balance for chest and head; Stretch below 1 makes limbs rubbery). Leaning past about 60 degrees, or hit hard (a dive counts triple), it goes limp for Get up seconds, then the muscles come back over 0.6 s with help. Feet plant where they come down and grip while the other swings; while it's on its feet each knee is placed by two-bone IK from the pelvis, bending forward and a little out (loose again when it falls); Stride 1 matches step length to speed. The root, heading and walk cycle move inside the fixed physics steps, and drawing is placed between the last two steps (`KIT.flopAlpha`), so motion is even at any frame rate; the face follows the heading; the camera follows the root. `KIT.flopStep(dt, flops, world)` moves them all together (they push each other, the ground, walls, boxes and balls); `KIT.flopDraw(flops, balls)` draws them (bean body, void face, glowing eyes, a floppy hat chain). `F.dive()`, `F.jump()`.
  - `paper.js`: Paper, `KIT.paper(scene, { y })`: a sheet of triangles moved by position-based dynamics in steps of at most 1/120 s, in flat typed arrays. **Paper type** (`KIT.PAPER_TYPES`: Tissue, Printer, Origami, Newsprint, Card, Foil) sets stiffness, memory, yield, air, weight and grain together; the Stiffness, Memory, Yield, Air and Weight knobs multiply it. Sticks on every edge (no stretch); signed hinges across every edge (bending, stiffer along the grain; thin triangles skipped, each round's turn capped, corrections balanced so a sheet can't spin itself); bending sticks along straight lines; memory (a hinge bent past Yield remembers its angle, signed, so a valley stays a valley; a remembered length is never longer than flat); air on the sheet's face; a table (Friction, per second); points kept a gap apart, except points within about two gaps on the paper itself (those are the hinges' job; pushing them apart fought every sharp crease forever); a speed limit; layers in contact lose their speed. **Detail** (`paper.detail`): PHONE 32 points across, LAPTOP 64 with real self-collision (every point against every nearby triangle, put back on the side it came from; a triangle stretched over more than 64 hash cells is skipped that step), ULTRA 96; AUTO measures the device after 60 frames, keeps the answer in `localStorage` `ha.paper.detail` and steps up if the sheet hasn't been touched (`P.onLevel(name)`). Crumpling never squeezes a ball smaller than the paper in it (about a gap of room per point): squeezing past that cost seconds a frame and buzzed for ever. `P.grab(point)` / `P.drag(target)` / `P.drop()`, `P.press(point, r, iron)`, `P.crumple(point, r, dt)`, `P.pick(raycaster)` (point and uv). Cutting splits every triangle a line crosses into new triangles each side (`P.cut(uvA, uvB)`; a point exactly on the line counts as one side, the same way every time). A stroke of scissors is `P.cutStart(uv, fromOutside)` / `P.cutTo(uv)` / `P.cutEnd(offEdge)`: each piece ends just past the far edge of the triangle under the scissors, overlaps the last by 0.4 of a triangle, keeps exactly straight through a hair-wide wobble, and a point left on the cut holding both sides is split; slivers of 24 triangles or fewer are dropped.
  - `reef.js`: Reef, made-up sea creatures after procedural coral renders. `KIT.reef(scene)`: a body (WORM, CORAL, FAN, BLOBS, STAR) made of tapered segments, dressed in up to three layers of parts (SPINE, BEAD, TUBE, CUP, PETAL, HAIR, STALK, FRILL), each layer in its own zone (ALL, ROOT, MIDDLE, TIPS, RIDGE, EDGES, ENDS as pom-poms at the free ends, PATCHES) and colour (RAMP, TIP, LIGHT, BODY), plus Fur: the body drawn again as stacked shells that keep fewer strands each (one InstancedMesh). Parts point out (Splay, Comb), are sized along the body (Taper, Variety); Detail multiplies every amount. Zones are what make it rich: different things in different places. Each part is dark at its base and light at its tip; materials get a waxy rim (Wax) and colour-tinted shadows (Glow through). All movement is in the vertex shader: the body bends (Bend: a worm undulates, rooted bodies sway more toward their tips), bands of parts close and open travelling along it (Wave), parts sway, breathe and drift in a current, lean away from the hand (Lean away) and shrink back near it (Shy), ripples from `R.pulse(point)` (Ripple, Breathe), and it grows in from the root (`R.regrow()`). `R.cast(ray)` finds the creature along a ray. Species is a knob, so a creature is kept in the journal like any look. A studio backdrop sphere (LIGHT, DARK, WARM, NONE).
  - `creature.js`: Creature, a chain creature after argonaut's "A simple procedural animation technique". `KIT.creature(scene)`: the head is steered; each joint behind only keeps its distance from the one in front (Spacing) and may not bend more than Bend from it. The body is a tube drawn round the joints each frame (Width, Shape SNAKE/SALAMANDER/EEL/CATERPILLAR, Skin, Pattern). Legs (0 to 3 pairs) plant their feet and step when a foot falls Step behind and its neighbours aren't stepping (a foot left far behind, or out of the leg's reach, steps anyway); each step is quicker the faster it goes, lands 0.6 of a Step ahead (inside the distance that would make it step again) and stays down a moment; a two-bone IK bends the knee. Wiggle swings the head side to side, which the chain turns into a slither. `C.grow()` adds a joint, `C.lunge()`, `C.rear()`, `C.block = (point, radius) => {}` keeps the head in the space.
  - `wizard.js`: `KIT.wizard(scene)`, the rigged `void-wizard/models/void_wizard.glb` (Idle, Run, Throw) as a walking character, with Robe, Speed, Snappiness, Swing limit, Hop, Bounce and Lean knobs. It turns on a spring (Turning), and its hanging pieces (every `dangle_` bone and the hood tip) chase their animated tips through the world on springs (Tassels, Hood), at most Swing limit from the pose. The camera's look point follows on a spring too (Camera).
- `studies/<id>.js`, listed in `studies.json`: one file per study.
- `cards.json`: the constraint cards.
- `journal.js`: the journal, in IndexedDB on the phone (database `hedron-sketchbook`). Settings kept in `localStorage` `ha.sketch`.

## Studies

- **Look swap** (`look-swap.js`): a courtyard and a ball to kick, in four looks (Toon + bloom, PS1 wobble, Grainy lens, 2-colour ink).
- **Spring wizard** (`spring-wizard.js`): a meadow of plants that lean away and spring back; A dashes. Its four looks are feels: Settled, Floaty, Snappy, Wind-up (kick below 0).

- **Chain creature** (`chain-creature.js`): a sandy pond with glowing bugs to eat (each one adds a joint); A lunges, B rears up. Looks: Snake, Salamander (legs), Noodle (60 joints), Ink centipede.

- **Spider walk** (`spider-walk.js`): bumpy ground with mounds and stone blocks; feet find their own footing and the body follows them up and down. A pounces, B rears. Looks: House spider, Daddy long legs (WAVE gait), Spider mech (4 legs), Night hunter (glowing eyes, bloom, fog).

- **Flop** (`flop.js`): a padded yard with crates, beach balls and other flops wandering (Others knob) who sometimes dive at you. A dives, B jumps. Looks: Jelly beans, Wet noodle, Moon, Wind-up toys.

- **Paper** (`paper.js`): a blank sheet on a cutting mat. Tools: GRAB (lift with triggers or the mouse wheel), PRESS (set creases), IRON (smooth them out), CUT (scissors), CRUMPLE. Touch and mouse work on the paper directly (`pointer: true`); controller: stick moves a hand, hold A, B or X change tool, L3 new sheet; keys 1-5 and N. Looks: Origami paper, Tissue, Card stock, Newsprint sketch.

- **Reef** (`reef.js`): a made-up sea creature on a studio backdrop. Touch it to brush it and send a ripple through it, drag beside it to spin it; **New** grows another of its kind, **Mutate** rolls a new species (the knobs it turns are kept as tweaks, through `SKETCH.tweak`). Controller: stick moves the hand, A pulse, B new, X mutate; keys WASD, Space, N, M. Looks: Velvet worm, Coral bloom, Lagoon blobs, Urchin worm, Anemone, Ink anemone.

A study can name its two buttons with `actName` and `hopName` (shown on the touch buttons and in the hint). It can also: take the canvas's touches and mouse itself (`pointer: true` and a `pointer(type, x, y, e)` method), read held buttons (`kit.held('a')`, `kit.pressed('x')`, `kit.padValue('rt')`), handle keys (`key(code)` returning true), show its own `hint`, `kit.say(text)`, relabel a touch button (`kit.label('act', text)`, or `actLabel()`); `act(src)` and `hop(src)` say where the press came from ('pad', 'touch' or 'key').

## A study

One character, one small space, one interaction, one idea. It only counts when it's playable.

```js
SKETCH.study({
  id: 'look-swap', name: 'Look swap', actName: 'Kick', idea: 'One line: the idea this study is about',
  looks: [{ name: 'Toon + bloom', how: 'What makes this look, in plain words', recipe: { 'stage.bands': 3, 'glow.bloom': 1.2 } }],
  build(kit) {   // kit: { THREE, scene, follow(object), shake(amount) }
    const W = KIT.wizard(kit.scene); kit.follow(W.root);
    return { frame(dt, input, camYaw) { W.update(dt, input, camYaw); }, act() { W.act(); }, hop() { W.hop(); } };
  }
});
```

Make things with `KIT.mesh` so Stage knobs reach them. A study's `how` lines are how she learns what makes each look; keep them true to the recipe.

## Ingredients

A new technique becomes a shelf in `kit/<id>.js` (the Lab's toy format: `{ id, label, help, min, max, step, value, fmt, apply, frame }`) once a **second** study wants it; until then it can live in the study. Add the file to `SHELF_FILES` and `SHELF_ORDER` in `sketchbook.js` and to `PRE` in `sw.js`. A screen effect is a stage: `LAB.screen.add({ active(), render(renderer, fromRT, toRT, now) })` returning true when it drew into `toRT`.

## Cards

`{ id, name, hint, set: { knob: value } }` is enforced (those knobs are locked while it's in play); without `set` it's a prompt, shown on screen as a challenge. Dice deals two cards that don't fight over the same knob.

## Journal

Select, P or the screen button keeps a snapshot: a JPEG (480 px wide), the look, the cards, the tweaks, and the recipe (every knob that isn't normal, with readable labels). Notes are added in the Journal tab; Load brings a snapshot's look back; the top line counts the knobs used most across the journal.

## Next

- Sync: push journal entries to `sketchbook/journal/` (screenshot, recipe and note) from Settings › Sync.
- Harvest: a study's recipe and the ingredients it uses saved as a style kit that a game (Void Wizard's Lab first) can load.
- More studies, from links and clips she sends.
