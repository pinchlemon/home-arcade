"""The app's launch: the cutscene (app/js/cutscene.js) plays once per app session and ends on the app; a tap or a
controller button skips it; Settings › Display › Motion picks the pixel launch instead, or none.

    python3 tests/launch.py

Saves pictures of the cutscene (portrait and landscape) to tests/out/launch/. Exit code 1 on any failure.
"""
import sys, time
from playwright.sync_api import sync_playwright
import kit

CLIP = 6.5 + 0.45   # cutscene.js: LEN + FADE


def main():
    fails = []
    def check(ok, what):
        print(f'{"ok  " if ok else "FAIL"} {what}')
        if not ok: fails.append(what)

    with kit.serve() as url, sync_playwright() as p:
        browser = kit.launch(p)
        app = url + 'app/'

        # plays to the end and hands over to the app; not again in the same session
        page = kit.open_page(browser, app)
        page.wait_for_selector('#cutscene img', timeout=5000); t0 = time.time()
        for at in (1.0, 3.5, 5.6):
            page.wait_for_timeout(int(max(0, at - (time.time() - t0)) * 1000))
            kit.shot(page, f'portrait-{at:.1f}s', 'launch')
        page.wait_for_selector('#cutscene', state='detached', timeout=int((CLIP + 3) * 1000))
        took = time.time() - t0
        check(CLIP - 0.5 < took < CLIP + 1.5, f'cutscene plays through and ends ({took:.1f} s)')
        kit.shot(page, 'portrait-after', 'launch')
        check(page.evaluate("!!document.querySelector('[data-solid=\"tab0\"]')"), 'the app is there after it')
        page.reload(); page.wait_for_timeout(800)
        check(page.query_selector('#cutscene') is None, 'not shown again in the same session')
        check(not page.errors and not page.missing, 'no errors or missing files ' + repr(page.errors + page.missing))
        page.context.close()

        # landscape, and a tap skips it
        page = kit.open_page(browser, app, size=kit.LANDSCAPE)
        page.wait_for_selector('#cutscene img', timeout=5000); page.wait_for_timeout(1500)
        kit.shot(page, 'landscape-1.5s', 'launch')
        page.mouse.click(437, 200); page.wait_for_timeout(200)
        check(page.query_selector('#cutscene') is None, 'a tap skips it')
        page.context.close()

        # a controller button skips it, and doesn't also press anything in the app
        page = kit.open_page(browser, app)
        page.wait_for_selector('#cutscene img', timeout=5000); page.wait_for_timeout(500)
        tab = page.evaluate('window.__app.ui.tab')
        kit.press(page, 'a'); page.wait_for_timeout(200)
        check(page.query_selector('#cutscene') is None, 'A on the controller skips it')
        check(page.evaluate('window.__app.ui.tab') == tab and not page.evaluate('!!window.__app.overlay'), 'the skip press does nothing else')
        page.context.close()

        # Settings › Display › Motion
        for settings, cut, pix, what in (({'launchStyle': 'PIXELS'}, False, True, 'PIXELS plays the pixel launch'),
                                         ({'launchAnim': False}, False, False, 'NO LAUNCH plays nothing'),
                                         ({'reduceMotion': True}, False, False, 'REDUCED plays nothing')):
            page = kit.open_page(browser, app, storage={'ha.settings': settings})
            page.wait_for_timeout(1000)
            check((page.query_selector('#cutscene') is not None) == cut and (page.query_selector('#launch') is not None) == pix, what)
            page.context.close()
        browser.close()
    print(f'{"all passed" if not fails else str(len(fails)) + " failed"}; pictures in tests/out/launch/')
    sys.exit(1 if fails else 0)


if __name__ == '__main__':
    main()
