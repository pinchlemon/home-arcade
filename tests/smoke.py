"""Quick check that nothing is broken: opens the app and every game, presses a few buttons, and lists
JavaScript errors and missing files. Saves a picture of each to tests/out/smoke/.

    python3 tests/smoke.py                  # everything
    python3 tests/smoke.py void-wizard app  # just these

Exit code 1 if any page has errors or missing files.
"""
import sys
from playwright.sync_api import sync_playwright
import kit

SKIP = {'engine', 'lib', 'tests'}


def pages():
    found = [d.name for d in sorted(kit.ROOT.iterdir()) if d.is_dir() and not d.name.startswith('.')
             and d.name not in SKIP and (d / 'index.html').exists()]
    games = kit.ROOT / 'games'
    if games.is_dir():
        found += [f'games/{d.name}' for d in sorted(games.iterdir()) if (d / 'index.html').exists()]
    return found


def main():
    names = [a.strip('/') for a in sys.argv[1:]] or pages()
    bad = 0
    with kit.serve() as url, sync_playwright() as p:
        browser = kit.launch(p)
        for name in names:
            page = kit.open_page(browser, f'{url}{name}/')
            kit.wait_launch(page)
            page.wait_for_timeout(2500)
            for b in ['a', 'down', 'up', 'b']:
                kit.press(page, b)
                page.wait_for_timeout(250)
            page.wait_for_timeout(500)
            kit.shot(page, name.replace('/', '-'), 'smoke')
            problems = page.errors + page.missing
            print(f'{"ok  " if not problems else "FAIL"} {name}')
            for e in problems:
                print('     ', e[:300])
            bad += bool(problems)
            page.context.close()
        browser.close()
    print(f'{len(names) - bad} of {len(names)} pages without errors; pictures in tests/out/smoke/')
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
