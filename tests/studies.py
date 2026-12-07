"""Studio studies: open each, picture every look, then press A and B, and list JS errors.
    python3 tests/studies.py                  # every study
    python3 tests/studies.py flow life        # just these
    python3 tests/studies.py --land           # landscape too
Pictures go to tests/out/studies/ (<study>-<look>.png, <study>-a.png, <study>-b.png). Exit 1 on any error."""
import json, sys
from kit import ROOT, serve, launch, open_page, press, shot, PORTRAIT, LANDSCAPE
from playwright.sync_api import sync_playwright

args = [a for a in sys.argv[1:] if not a.startswith('--')]
sizes = [PORTRAIT] + ([LANDSCAPE] if '--land' in sys.argv else [])
ids = args or [s['id'] for s in json.loads((ROOT / 'sketchbook' / 'studies.json').read_text())['studies']]
bad = 0
with sync_playwright() as p, serve() as base:
    browser = launch(p)
    for size in sizes:
        tag = '' if size == PORTRAIT else '-land'
        for sid in ids:
            page = open_page(browser, base + f'sketchbook/?study={sid}', size=size)
            page.wait_for_timeout(5000)
            looks = page.evaluate("document.querySelector('.top .nm small').textContent.split(' of ')[1]")
            for i in range(int(looks)):
                shot(page, f'{sid}{tag}-{i + 1}', 'studies')
                press(page, 'rb'); page.wait_for_timeout(2500)
            press(page, 'a'); page.wait_for_timeout(2000); shot(page, f'{sid}{tag}-a', 'studies')
            press(page, 'b'); page.wait_for_timeout(2000); shot(page, f'{sid}{tag}-b', 'studies')
            errs = page.errors + page.missing
            bad += len(errs)
            print(('ok  ' if not errs else 'BAD ') + sid + tag + f' ({looks} looks)', *errs, sep='\n    ')
            page.close()
    browser.close()
sys.exit(1 if bad else 0)
