// What each project on the Shelf has, and so what its Lab tab lists. A project's own tools live with it:
// Hedron has no game editor of its own any more. To give a project a Lab or tools later, add them here.
//   lab       the game's in-game Lab: its saved prototypes and ideas (game.json lab; Void Wizard)
//   features  its add-ons, each with an on/off switch (engine/features.md)
//   settings  its numbers (studio.json groups)
//   scene     its level editor, objects and logic graph (Crab Platformer's own editor)
//   objects, logic   parts of that editor, listed as their own rows
//   art       its pictures and the sprite editor
//   sound     its sound effects and music, played by its own code
//   refs      its references (pictures, videos, links) for Claude, in <folder>/refs/ (refs.js); every project has them
//   shared    the references every project shares, in refs/ at the root; every project lists them too
export const TOOLS = {
  'crab-platformer': ['scene', 'objects', 'logic', 'art', 'sound', 'settings'],
  'void-wizard': ['lab', 'features', 'settings'],
  'phosphor': [],
  'phosphor-dream': [],
  'purgatory-bowl': [],
  'circuit-crush': [],
  'night-rack': [],
  'mastermind': [],
  'mastermind-fpga': []
};
// games made with the old New game (none are on GitHub) keep their tile editor
const MADE = ['scene', 'objects', 'logic', 'art', 'settings'];
const REFS = ['refs', 'shared'];
export const toolsOf = (g) => (g ? [...(TOOLS[g.file] || (g.made ? MADE : [])), ...REFS] : []);
// tools that need the game's settings loaded (refs don't)
export const needsGame = (g) => toolsOf(g).some(t => !REFS.includes(t));
export const hasLab = (g) => toolsOf(g).length > 0;
