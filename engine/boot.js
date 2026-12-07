// Starts a Studio game: reads the game's settings (game.json, next to the page), then runs the engine
// modules and the game's own scripts in the order the settings list them. Everything shares one scope,
// so a game script can use the engine's helpers and the engine can call the game's update and render.
// Settings changed in the Studio on this phone are applied on top of game.json (only the ones you changed).
(function () {
  const here = document.currentScript.src.replace(/boot\.js(\?.*)?$/, '');   // the engine folder
  const folder = location.pathname.replace(/\/(index\.html)?$/, '').split('/').pop();
  function phoneEdits() {
    // games made with New game live in games/<folder>, and their edits are kept under that path
    const key = /\/games\/[^/]+\/?(index\.html)?$/.test(location.pathname) ? 'games/' + folder : folder;
    try { const e = JSON.parse(localStorage.getItem('ha.game.' + key) || 'null'); return (e && e.overrides) || {}; } catch (err) { return {}; }
  }
  function apply(game, overrides) {
    for (const path in overrides) {
      const ks = path.split('.'); let o = game;
      try { for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]]; if (o && ks[ks.length - 1] in o) o[ks[ks.length - 1]] = overrides[path]; } catch (err) {}
    }
    return game;
  }
  const json = (u) => fetch(u + (u.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-cache' }).then(r => r.json());
  // the shared behavior library and symbols come with the engine; a game that doesn't use them simply ignores them
  Promise.all([json('game.json'), json(here + 'behaviors.json').catch(() => ({ behaviors: {} })), json(here + 'symbols.json').catch(() => ({})), json(here + 'logic.json').catch(() => ({}))]).then(([game, behaviors, symbols, logic]) => {
    window.BEHAVIORS = behaviors; window.SYMBOLS = symbols; window.LOGIC_NODES = logic;
    // tile games (New game) run visual logic; games made before it existed get it too
    // games with visual logic always have a list of graphs, so the phone's graphs have a place to go
    if ((game.template || (game.load || []).includes('engine/logic')) && !Array.isArray(game.logic)) game.logic = [];
    if (game.template) {
      const at = game.load.indexOf('engine/tiles');
      if (at >= 0 && !game.load.includes('engine/logic')) game.load.splice(at + 1, 0, 'engine/logic');
    }
    window.GAME = apply(game, phoneEdits());
    const srcs = game.load.map(name => (name.startsWith('engine/') ? here + name.slice(7) + '.js' : 'scripts/' + name + '.js'));
    // features that are switched on (engine/features.js): features/<id>.js, after the game's own scripts
    const F = game.features || {};
    for (const id in F) if (F[id] && F[id].on) srcs.push('features/' + id + '.js');
    // each load asks for the files with a fresh mark on the end, so the site's file servers (which keep copies for about
    // ten minutes) can't hand back an older copy of one file next to a newer copy of another just after an update;
    // offline, the service worker still finds them under their plain address
    const stamp = 't=' + Date.now();
    window.LOAD_STAMP = stamp;
    for (const src of srcs) {
      const s = document.createElement('script');
      s.src = src + (src.includes('?') ? '&' : '?') + stamp;
      s.async = false;   // keep the listed order
      document.body.appendChild(s);
    }
  });
})();
