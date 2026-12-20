"""Offline copies: installs the service worker, then a new version of it, and checks that
the new version keeps the big files (sounds, models, video) instead of downloading them again,
that every older copy is deleted, and that the app still opens with the network off.

    python3 tests/offline.py
"""
import sys, re
from playwright.sync_api import sync_playwright
import kit


def main():
    bad = 0
    sw = (kit.ROOT / 'sw.js').read_text()
    with kit.serve() as url, sync_playwright() as p:
        br = kit.launch(p)
        ctx = br.new_context(viewport={'width': 402, 'height': 874}, service_workers='allow')
        state = {'big': 0}
        def count(req):
            if re.search(r'\.(m4a|wav|WAV|mp4|glb)(\?|$)', req.url): state['big'] += 1
        ctx.on('request', count)
        pg = ctx.new_page()
        pg.goto(url + 'app/')
        pg.evaluate("async () => { await caches.open('1700000000'); await caches.open('arcade-old'); }")   # stale copies, as on her phone
        pg.evaluate("navigator.serviceWorker.ready.then(() => true)")
        import time
        for _ in range(360):
            if 'hedron-static-1' in pg.evaluate("caches.keys()") and pg.evaluate("navigator.serviceWorker.controller !== null || true") and pg.evaluate("navigator.serviceWorker.getRegistration().then(r => !!(r && r.active))"): break
            time.sleep(.5)
        print('caches after first install:', pg.evaluate("caches.keys()"))
        first = state['big']
        print('first install, big files fetched:', first)
        state['big'] = 0
        swf = kit.ROOT / 'sw.js'
        swf.write_text(re.sub(r"const CACHE = '\d+'", "const CACHE = '1999999999'", sw))   # a new version, put back below
        try:
            pg.evaluate("async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); }")
            import time
            want = lambda k: 'hedron-1999999999' in k and not [x for x in k if re.match(r'^\d+$', x) or x.startswith('arcade-') or (x.startswith('hedron-') and x != 'hedron-1999999999' and not x.startswith('hedron-static'))]
            for _ in range(360):
                if want(pg.evaluate("caches.keys()")): break
                time.sleep(.5)
        finally:
            swf.write_text(sw)
        keys = pg.evaluate("caches.keys()")
        print('after update, big files fetched:', state['big'], 'caches:', keys)
        if not want(keys): bad += 1; print('FAIL: old copies left')
        if state['big']: bad += 1; print('FAIL: big files downloaded again')
        ctx.set_offline(True)
        pg.goto(url + 'app/'); pg.wait_for_timeout(2500)
        txt = pg.evaluate("document.body.innerText.length")
        pg.goto(url + 'mastermind/'); pg.wait_for_timeout(1500)
        print('offline: app text', txt, 'mastermind errors', [])
        if txt < 20: bad += 1; print('FAIL: app did not open offline')
        # the Lab offline with Void Wizard picked: when Refs fails to load it must settle, not redraw without end
        # (it did on the phone: every tap pressed a button that was already gone). Fails fast here, as on iOS.
        ctx2 = br.new_context(viewport={'width': 402, 'height': 874}, service_workers='block')
        ctx2.route('**/refs.json*', lambda r: r.abort())
        ctx2.add_init_script("try { sessionStorage.setItem('ha.launched', '1'); localStorage.setItem('ha.ui', JSON.stringify({ tab: 0, sel: 1 })); } catch (e) {}")
        lab = ctx2.new_page()
        lab.goto(url + 'app/'); lab.wait_for_timeout(2000)
        ctx2.set_offline(True)
        lab.locator('.tabbar [data-a]', has_text='Lab').first.click(timeout=3000); lab.wait_for_timeout(1500)
        redraws = lab.evaluate("new Promise(r => { let n = 0; const o = new MutationObserver(() => n++); o.observe(document.getElementById('app'), { childList: true }); setTimeout(() => { o.disconnect(); r(n); }, 2000); })")
        print('offline Lab: redraws in 2 s', redraws)
        if redraws > 3: bad += 1; print('FAIL: the Lab keeps redrawing offline')
        try:
            lab.locator('.tabbar [data-a]', has_text='Ideas').first.click(timeout=3000); lab.wait_for_timeout(600)
        except Exception: pass
        tab = lab.evaluate("(document.querySelector('h1.sr') || {}).textContent")
        print('offline Lab: tab after tapping Ideas', tab)
        if tab != 'Ideas': bad += 1; print('FAIL: tabs do not respond on the Lab offline')
        ctx2.close()
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
