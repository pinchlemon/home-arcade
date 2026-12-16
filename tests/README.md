# Tests

Playwright scripts (Python) for checking changes before a pull request. They serve the repo themselves,
open pages at the iPhone 16 Pro's size and fake the controller. Run them from the repo root.
Pictures and diffs go to `tests/out/` (not committed).

| Script | What it does |
| --- | --- |
| `python3 tests/smoke.py` | Opens the app and every game, presses a few buttons, lists JS errors and missing files. Exit 1 on any. |
| `python3 tests/shots.py` | Screenshots of the app's five tabs (`--both` adds landscape). `shots.py void-wizard/ --press "a, 1, x"` for a game. |
| `python3 tests/refs.py` | Lab › Refs: adds links and files, edits a note, pushes to a fake GitHub and checks what would land in the repo. |
| `python3 tests/frames.py` | Void Wizard frame for frame against `main`: stopped clock, same seed, same controller input. Exit 1 if a frame differs. |
| `python3 tests/journal.py` | Studio journal: Reef's Keep button, two snapshots and a note, pushed by Sync to a fake GitHub; a deleted one comes off. |
| `python3 tests/studies.py` | Studio studies: every look pictured, then A and B pressed; lists JS errors. `studies.py flow life` for some, `--land` adds landscape. |
| `python3 tests/ideas.py` | Ideas tab: sections, ideas from a fake GitHub's issues, New / Delete through the API. Pictures in `tests/out/ideas/`. |
| `python3 tests/offline.py` | Offline copies: installs the service worker, then a new version; checks the big files aren't downloaded again, old copies are deleted, and the app opens offline. |
| `python3 tests/mastermind.py` | Mastermind: plays every mode to the end with random guesses; checks the pins (the liar's lie, the shifting code). Pictures in `tests/out/mastermind/`. |
| `python3 tests/launch.py` | The launch cutscene: plays through and hands over to the app, once a session; tap and pad skip it; the Motion setting's PIXELS / NO LAUNCH / REDUCED. Pictures in `tests/out/launch/`. |

## frames.py

```
python3 tests/frames.py                              # void-wizard vs main
python3 tests/frames.py crab-platformer --against HEAD~1
python3 tests/frames.py --self                       # this checkout twice: is the check itself steady?
python3 tests/frames.py --frames 150 --every 30      # shorter
```

It checks out the other version in a temporary git worktree and runs both twice: standing still, then a
controller workout (stick in four directions, every face button, shoulder and trigger, the right stick).
Uncommitted changes count as "now". When frames differ it saves before, after and a diff picture.

Slow in a cloud sandbox: software WebGL draws about four frames a second, so the default 300 frames
takes about 5 minutes. On a computer with a graphics card it's much quicker.

## Pieces

- `kit.py`: `serve()`, `launch()`, `open_page()` (phone size, fake controller, offline, errors in
  `page.errors` and 404s in `page.missing`), `press()`, `hold()`, `release()`, `stick()`, `step()`, `shot()`,
  `wait_launch()` (the app's launch: the cutscene or the pixel launch), `FakeGitHub` (answers Sync's API calls and keeps what was pushed).
  `open_page(storage=...)` starts with saved settings, `routes=[...]` answers requests (e.g. `FakeGitHub().route`).
- `js/fakepad.js`: the fake controller (standard mapping). In the page: `__pad.hold('a')`,
  `__pad.release('a')`, `__pad.stick(x, y)`, `__pad.rstick(x, y)`, `__pads[1]` for a second controller,
  `__rumbles` lists every rumble asked for. `pad='hidden'` in `open_page` makes it appear on the first
  press, like iOS Safari.
- `js/clock.js`: the stopped clock. Time only moves with `__step(n)` (1/60 s a step); timers and
  `requestAnimationFrame` follow it; `Math.random` is seeded.

Pages are offline: every request that isn't to the local server is refused (Google Fonts, ntfy.sh,
GitHub), so fonts fall back, the same as the phone with no signal. Service workers are off.

What these can't tell you: how it feels with the GameSir, iOS Safari quirks (the black band, Low Power
Mode's 30 fps), touch, rumble on a real pad. Those still need the phone.

Needs `pip install playwright` and `python3 -m playwright install chromium` (or a system Chrome), and
Pillow for diff pictures.
