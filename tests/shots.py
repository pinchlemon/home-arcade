"""Screenshots at the phone's size, with a fake controller.

    python3 tests/shots.py                          # the app: each of the five tabs, portrait
    python3 tests/shots.py app/ --both              # ...portrait and landscape
    python3 tests/shots.py void-wizard/ --wait 3 --press "a, 1, x"
    python3 tests/shots.py crab-platformer/ --land --name crab

--press is a list run in order: a button name (kit.BUTTONS) is pressed and let go, a number waits that
many seconds, "hold:a" / "release:a" hold and let go, "stick:1,0" moves the left stick ("stick:0,0" centres it).
Pictures go to tests/out/shots/. Real time, not a stopped clock: use frames.py to compare versions.
"""
import argparse
from playwright.sync_api import sync_playwright
import kit


def parse(steps):
    """'stick:1,0' contains a comma, so join it back before splitting."""
    out, parts = [], [x.strip() for x in (steps or '').split(',')]
    i = 0
    while i < len(parts):
        if parts[i].startswith('stick:') and i + 1 < len(parts):
            out.append(('stick', float(parts[i][6:]), float(parts[i + 1])))
            i += 2
        elif parts[i]:
            out.append(parts[i])
            i += 1
        else:
            i += 1
    return out


def do(page, steps):
    for s in parse(steps):
        if isinstance(s, tuple):
            kit.stick(page, s[1], s[2])
        elif s.replace('.', '', 1).isdigit():
            page.wait_for_timeout(float(s) * 1000)
        elif s.startswith('hold:'):
            kit.hold(page, s[5:])
        elif s.startswith('release:'):
            kit.release(page, s[8:])
        else:
            kit.press(page, s)
        page.wait_for_timeout(150)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('path', nargs='?', default='app/', help='page under the repo root (default app/)')
    ap.add_argument('--land', action='store_true', help='landscape only')
    ap.add_argument('--both', action='store_true', help='portrait and landscape')
    ap.add_argument('--tabs', action='store_true', help='one picture per tab (RB between them); on by default for app/')
    ap.add_argument('--wait', type=float, default=2, help='seconds to wait after loading (default 2)')
    ap.add_argument('--press', help='controller steps before the picture, e.g. "a, 1, rb"')
    ap.add_argument('--name', help='file name (default from the path)')
    ap.add_argument('--scale', type=float, default=2, help='device pixel ratio (default 2; the phone is 3)')
    ap.add_argument('--pad', default='on', choices=['on', 'hidden', 'off'],
                    help='controller connected from the start, on the first press (iOS), or none')
    args = ap.parse_args()

    path = args.path.strip('/') + '/' if args.path not in ('', '/') else ''
    tabs = args.tabs or path == 'app/'
    name = args.name or (path.strip('/').replace('/', '-') or 'root')
    sizes = [('land', kit.LANDSCAPE)] if args.land else [('port', kit.PORTRAIT)]
    if args.both:
        sizes = [('port', kit.PORTRAIT), ('land', kit.LANDSCAPE)]

    with kit.serve() as url, sync_playwright() as p:
        browser = kit.launch(p)
        for orient, size in sizes:
            page = kit.open_page(browser, url + path, size=size, scale=args.scale, pad=args.pad)
            kit.wait_launch(page)
            page.wait_for_timeout(args.wait * 1000)
            do(page, args.press)
            if tabs:
                for i in range(5):
                    print(kit.shot(page, f'{name}-{orient}-tab{i + 1}').relative_to(kit.ROOT))
                    if i < 4:
                        kit.press(page, 'rb')
                        page.wait_for_timeout(600)
            else:
                print(kit.shot(page, f'{name}-{orient}').relative_to(kit.ROOT))
            for e in page.errors + page.missing:
                print('  error:', e)
            page.context.close()
        browser.close()


if __name__ == '__main__':
    main()
