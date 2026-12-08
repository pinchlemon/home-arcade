"""Studio journal and Sync: in the Reef study, Keep sits in the round buttons (not under the top bar), two snapshots go
into the journal, one gets a note, then Sync pushes them to a fake GitHub (pictures, journal.json, README.md). Deleting
one and pushing again takes it off. Screenshots in tests/out/journal/.

    python3 tests/journal.py
"""
import json, sys
from playwright.sync_api import sync_playwright
import kit


def boxes_overlap(a, b):
    return not (a['x'] + a['width'] <= b['x'] or b['x'] + b['width'] <= a['x'] or a['y'] + a['height'] <= b['y'] or b['y'] + b['height'] <= a['y'])


def main():
    gh = kit.FakeGitHub()
    storage = {'ha.settings': {'token': 'test-token', 'launchAnim': False, 'repo': 'pinchlemon/home-arcade', 'branch': 'main'},
               'ha.ui': {'tab': 4, 'setGroup': 'sync'}}
    problems = []
    check = lambda ok, what: ok or problems.append(what)
    with kit.serve() as url, sync_playwright() as p:
        browser = kit.launch(p)
        page = kit.open_page(browser, url + 'sketchbook/?study=reef', storage=storage, routes=[gh.route])
        page.wait_for_timeout(6000)

        # Keep: a round button by Mutate and New, clear of the top bar
        keep = page.locator('.acts button:has-text("Keep")')
        check(keep.count() == 1, 'Keep is in the round buttons')
        if keep.count():
            check(not boxes_overlap(keep.bounding_box(), page.locator('.top').bounding_box()), 'Keep is clear of the top bar')
            keep.click(); page.wait_for_timeout(300)
            check(len(json.loads(page.evaluate("localStorage.getItem('ha.reef.kept')") or '[]')) == 1, 'Keep keeps the creature')
        kit.shot(page, 'reef', 'journal')

        # two snapshots, a note on the newest
        for n in (1, 2):   # a snapshot is taken after the next frame is drawn: slow with software WebGL
            page.keyboard.press('KeyP')
            for _ in range(40):
                page.wait_for_timeout(500)
                if json.loads(page.evaluate("localStorage.getItem('ha.journal')") or '{}').get('pending') == n:
                    break
        w = json.loads(page.evaluate("localStorage.getItem('ha.journal')") or '{}')
        check(w.get('pending') == 2, f'two snapshots wait to be pushed (got {w})')
        page.evaluate("""async () => { const j = await import('./journal.js'); const l = await j.all(); l[0].note = 'love the fur'; await j.put(l[0]); }""")

        # Sync pushes them
        page.goto(url + 'app/'); page.wait_for_timeout(2500)
        check('studio journal' in page.inner_text('#app').lower(), 'Sync lists the Studio journal')
        kit.shot(page, 'sync', 'journal')
        page.locator('button:has-text("Push")').first.click(); page.wait_for_timeout(3000)
        paths = [t['path'] for t in gh.trees[-1]] if gh.trees else []
        print('pushed:', *paths, sep='\n  ')
        check(sum(x.endswith('.jpg') for x in paths) == 2, 'both pictures pushed')
        jj = next((t for t in (gh.trees[-1] if gh.trees else []) if t['path'] == 'sketchbook/journal/journal.json'), None)
        doc = json.loads(jj['content']) if jj else {'entries': []}
        check(len(doc['entries']) == 2 and doc['entries'][0]['note'] == 'love the fur', 'journal.json has both, newest with its note')
        check(all('reef.' in ' '.join(e['recipe']) or e['tweaks'] for e in doc['entries']), 'entries carry their recipe')
        check(any(x == 'sketchbook/journal/README.md' for x in paths), 'README.md pushed')
        check(gh.commits and gh.commits[-1].startswith('Hedron: update Studio journal'), 'commit message')
        check('studio journal' not in page.inner_text('#app').lower(), 'nothing left to push')

        # delete one, push again: it comes off
        gone = doc['entries'][1]['id'] if len(doc['entries']) > 1 else None
        gh.files['sketchbook/journal/journal.json'] = jj['content'] if jj else ''
        gh.files[f'sketchbook/journal/{gone}.jpg'] = ''
        page.goto(url + 'sketchbook/?study=reef'); page.wait_for_timeout(4000)
        page.evaluate(f"async () => {{ const j = await import('./journal.js'); await j.del('{gone}'); }}")
        page.goto(url + 'app/'); page.wait_for_timeout(2500)
        page.locator('button:has-text("Push")').first.click(); page.wait_for_timeout(3000)
        tree = gh.trees[-1]
        check(any(t['path'] == f'sketchbook/journal/{gone}.jpg' and t.get('sha', 1) is None for t in tree), 'deleted picture comes off')
        doc2 = json.loads(next(t for t in tree if t['path'] == 'sketchbook/journal/journal.json')['content'])
        check([e['id'] for e in doc2['entries']] == [doc['entries'][0]['id']], 'journal.json keeps only the other one')
        check(not any(t['path'].endswith('.jpg') and t.get('sha') for t in tree), 'pushed pictures are not sent again')

        # an older snapshot whose stored picture Safari won't read from the app (NotFoundError): the push still goes
        page.evaluate("""async () => {
          const j = await import('/sketchbook/journal.js');
          const d = await new Promise(ok => { const r = indexedDB.open('hedron-sketchbook', 1); r.onsuccess = () => ok(r.result); });
          await new Promise(ok => { const t = d.transaction('journal', 'readwrite'); t.objectStore('journal').put({ id: 'jold', t: 1, study: 'reef', look: 0, recipe: {}, labels: [], note: 'old', shot: new Blob(['x'], { type: 'image/jpeg' }), pushed: false }); t.oncomplete = ok; });
          Blob.prototype.arrayBuffer = () => Promise.reject(new DOMException('The object can not be found here.', 'NotFoundError'));
          await j.recount(true);
        }""")
        page.goto(url + 'app/'); page.wait_for_timeout(2500)
        page.evaluate("() => { Blob.prototype.arrayBuffer = () => Promise.reject(new DOMException('The object can not be found here.', 'NotFoundError')); }")
        n = len(gh.trees)
        page.locator('button:has-text("Push")').first.click(); page.wait_for_timeout(3000)
        check(len(gh.trees) == n + 1, 'push goes even when a picture cannot be read')
        if len(gh.trees) == n + 1:
            doc3 = json.loads(next(t for t in gh.trees[-1] if t['path'] == 'sketchbook/journal/journal.json')['content'])
            old = [e for e in doc3['entries'] if e['id'] == 'jold']
            check(old and old[0]['shot'] is None and old[0]['note'] == 'old', 'that entry goes up without its picture')
            check(not any(t['path'] == 'sketchbook/journal/jold.jpg' for t in gh.trees[-1]), 'no picture file for it')

        errs = page.errors + page.missing
        check(not errs, 'no errors: ' + '; '.join(errs))
        browser.close()
    print('ok' if not problems else 'BAD\n  ' + '\n  '.join(problems))
    sys.exit(1 if problems else 0)


if __name__ == '__main__':
    main()
