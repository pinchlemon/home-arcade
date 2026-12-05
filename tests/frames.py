"""Frame-for-frame check: does a game still draw exactly what it drew before your change?

    python3 tests/frames.py                         # Void Wizard, this checkout vs main
    python3 tests/frames.py void-wizard --against HEAD~1
    python3 tests/frames.py crab-platformer --frames 900
    python3 tests/frames.py --self                  # run this checkout twice (is the test itself steady?)

Both versions run on a stopped clock with the same seed, step the same frames and get the same controller
input; a screenshot is compared every --every frames. Runs twice: no input, then a scripted controller
workout (--inputs FILE replaces it). Differences are saved to tests/out/frames/ (before, after, diff).
Exit code 1 if any frame differs.

Input file: JSON list of [frame, action], actions "hold a", "release a", "stick 1 0", "rstick 0 -1",
"key down KeyW", "key up KeyW" (button names in kit.BUTTONS).
"""
import argparse, hashlib, io, json, subprocess, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
import kit

# the extra chips (phone pad, PS5) load late and aren't part of the game's look
BLOCK = ['**/engine/remotepad.js', '**/engine/dualsense.js']


def workout():
    """A controller workout: walk a square, press every face button, shoulder and trigger, aim the right stick."""
    ev, f = [], 20
    for x, y in [(1, 0), (0, 1), (-1, 0), (0.7, -0.7)]:
        ev += [[f, f'stick {x} {y}'], [f + 20, 'stick 0 0']]
        f += 26
    for b in ['a', 'x', 'b', 'y', 'rt', 'lt', 'rb', 'lb']:
        ev += [[f, f'hold {b}'], [f + (14 if b in ('rt', 'x') else 5), f'release {b}']]
        f += 16
    ev += [[f, 'stick 1 0'], [f + 4, 'hold a'], [f + 9, 'release a'], [f + 20, 'stick 0 0'], [f + 20, 'rstick 1 0'], [f + 34, 'rstick 0 0']]
    return ev   # ends near frame 300


def act(page, action):
    w = action.split()
    if w[0] == 'hold': kit.hold(page, w[1])
    elif w[0] == 'release': kit.release(page, w[1])
    elif w[0] in ('stick', 'rstick'): kit.stick(page, float(w[1]), float(w[2]), right=w[0] == 'rstick')
    elif w[0] == 'key': (page.keyboard.down if w[1] == 'down' else page.keyboard.up)(w[2])
    else: raise ValueError('unknown action ' + action)


def run(browser, url, frames, every, events, size, seed):
    page = kit.open_page(browser, url, size=size, scale=1, stepped=True, seed=seed, block=BLOCK)
    kit.wait_running(page)
    by_frame = {}
    for f, a in events:
        by_frame.setdefault(int(f), []).append(a)
    shots, f = [], 0
    stops = sorted({f for f in by_frame if f < frames} | set(range(every, frames + 1, every)))
    for stop in stops:   # step in runs between events and screenshots (one call per frame is slow)
        if stop > f:
            kit.step(page, stop - f)
            f = stop
        for a in by_frame.get(f, []):
            act(page, a)
        if f % every == 0:
            shots.append((f, page.screenshot()))
    errors = page.errors + page.missing
    page.context.close()
    return shots, errors


def diff_image(a, b, path):
    try:
        from PIL import Image, ImageChops
    except ImportError:
        return None
    ia, ib = Image.open(io.BytesIO(a)).convert('RGB'), Image.open(io.BytesIO(b)).convert('RGB')
    d = ImageChops.difference(ia, ib)
    box = d.getbbox()
    changed = sum(1 for px in d.getdata() if px != (0, 0, 0))
    d.point(lambda v: 255 if v else 0).save(path)
    return changed, ia.width * ia.height, box


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('game', nargs='?', default='void-wizard', help='folder of the game (default void-wizard)')
    ap.add_argument('--against', default='main', help='git ref to compare with (default main)')
    ap.add_argument('--self', action='store_true', help='compare this checkout with itself')
    ap.add_argument('--frames', type=int, default=300)
    ap.add_argument('--every', type=int, default=30)
    ap.add_argument('--seed', type=int, default=1)
    ap.add_argument('--inputs', help='JSON file of [frame, action] to use instead of the workout')
    ap.add_argument('--land', action='store_true', help='landscape (874x402) instead of portrait')
    args = ap.parse_args()

    size = kit.LANDSCAPE if args.land else kit.PORTRAIT
    runs = [('still', [])]
    runs.append(('inputs', json.loads(Path(args.inputs).read_text()) if args.inputs else workout()))
    out = kit.OUT / 'frames'
    out.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory() as tmp:
        if args.self:
            ref_dir, label = kit.ROOT, 'this checkout (again)'
        else:
            ref_dir = Path(tmp) / 'ref'
            subprocess.run(['git', '-C', str(kit.ROOT), 'worktree', 'add', '--detach', '-q', str(ref_dir), args.against], check=True)
            label = args.against
        try:
            bad = 0
            with kit.serve(ref_dir) as before_url, kit.serve(kit.ROOT) as after_url, sync_playwright() as p:
                browser = kit.launch(p)
                for name, events in runs:
                    a, ea = run(browser, before_url + args.game + '/', args.frames, args.every, events, size, args.seed)
                    b, eb = run(browser, after_url + args.game + '/', args.frames, args.every, events, size, args.seed)
                    for e in eb:
                        print(f'  [{name}] error now: {e}')
                    diffs = [(f, x, y) for (f, x), (_, y) in zip(a, b) if hashlib.sha1(x).digest() != hashlib.sha1(y).digest()]
                    if not diffs:
                        print(f'{name}: {len(b)} frames identical to {label}')
                        continue
                    bad += 1
                    f, x, y = diffs[0]
                    stem = out / f'{args.game}-{name}-{f}'
                    Path(f'{stem}-before.png').write_bytes(x)
                    Path(f'{stem}-after.png').write_bytes(y)
                    info = diff_image(x, y, f'{stem}-diff.png')
                    more = f' ({info[0]} of {info[1]} pixels, inside {info[2]})' if info else ''
                    print(f'{name}: {len(diffs)} of {len(b)} frames differ from {label}; first at frame {f}{more}')
                    print(f'  saved {stem.name}-before/after/diff.png in tests/out/frames/')
                browser.close()
        finally:
            if not args.self:
                subprocess.run(['git', '-C', str(kit.ROOT), 'worktree', 'remove', '--force', str(ref_dir)], check=False)
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
