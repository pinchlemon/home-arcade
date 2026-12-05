"""Refs (Lab › Refs and Shared refs): add a link and two files to Void Wizard's refs, a link to the shared refs, edit a
note, then push with Sync to a fake GitHub and check what would land in the repo. Screenshots in tests/out/refs/.

    python3 tests/refs.py
"""
import base64, io, json, re, sys
from playwright.sync_api import sync_playwright
import kit

OUT = kit.OUT / 'refs'


def sample_files():
    from PIL import Image
    OUT.mkdir(parents=True, exist_ok=True)
    png, gif = OUT / 'sky.png', OUT / 'spin.gif'
    Image.new('RGB', (64, 40), (90, 60, 200)).save(png)
    frames = [Image.new('RGB', (32, 32), c) for c in [(255, 79, 216), (125, 255, 106), (77, 124, 255)]]
    frames[0].save(gif, save_all=True, append_images=frames[1:], duration=200, loop=0)
    return png, gif


def row(page, title):
    return page.locator(f'.row:has(.title:text-is("{title}"))').first


def open_row(page, title):
    for _ in range(12):   # off this page: move down until it shows
        if row(page, title).count():
            break
        kit.press(page, 'down'); page.wait_for_timeout(200)
    r = row(page, title)
    if r.get_attribute('aria-pressed') != 'true':
        r.click(); page.wait_for_timeout(150)
    row(page, title).click(); page.wait_for_timeout(300)


def fill(page, sel, text):
    page.fill(sel, text); page.wait_for_timeout(50)


def main():
    png, gif = sample_files()
    gh = kit.FakeGitHub()
    storage = {'ha.settings': {'token': 'test-token', 'launchAnim': False, 'repo': 'pinchlemon/home-arcade', 'branch': 'main'},
               'ha.ui': {'tab': 1, 'sel': 1, 'setGroup': 'sync'}}
    problems = []
    check = lambda ok, what: ok or problems.append(what)
    with kit.serve() as url, sync_playwright() as p:
        browser = kit.launch(p)
        page = kit.open_page(browser, url + 'app/', storage=storage, routes=[gh.route])
        page.wait_for_timeout(1500)
        check(row(page, 'Refs').count() == 1 and 'tools 1–4 / 5' in page.inner_text('#app').lower(), 'Lab lists Refs (Shared refs on the next page)')
        kit.shot(page, 'lab', 'refs')

        open_row(page, 'Refs')
        check(row(page, 'General').count() == 1, 'a new board has a General folder')
        kit.shot(page, 'folders', 'refs')
        open_row(page, 'General')

        # a link
        page.click('button[aria-label="Add to General"]'); page.wait_for_timeout(300)
        kit.shot(page, 'add', 'refs')
        fill(page, '#rf-url', 'https://www.pinterest.com/pinchlemon/void-wizard/')
        fill(page, '#rf-note', 'Colours for the Astral Arena')
        page.get_by_role('button', name='Add link').click(); page.wait_for_timeout(400)
        # two files at once
        page.click('button[aria-label="Add to General"]'); page.wait_for_timeout(300)
        fill(page, '#rf-note', 'Sky and spin')
        page.set_input_files('#rf-file', [str(png), str(gif)]); page.wait_for_timeout(1200)
        titles = [t.lower() for t in page.locator('.group .row .title').all_inner_texts()]
        check(len(titles) == 3, f'3 refs in General (saw {titles})')
        check('sky' in titles and 'spin' in titles, 'files are named from their file names')
        kit.shot(page, 'items', 'refs')
        page.set_viewport_size({'width': kit.LANDSCAPE[0], 'height': kit.LANDSCAPE[1]}); page.wait_for_timeout(600)
        kit.shot(page, 'items-land', 'refs')
        page.set_viewport_size({'width': kit.PORTRAIT[0], 'height': kit.PORTRAIT[1]}); page.wait_for_timeout(600)

        # view the picture, then edit its note
        open_row(page, 'sky')
        check(page.locator('img.refbig').count() == 1, 'the viewer shows the picture')
        page.wait_for_timeout(300); kit.shot(page, 'viewer', 'refs')
        page.click('button[aria-label="Back to Refs"]'); page.wait_for_timeout(300)
        page.get_by_role('button', name='Edit').click(); page.wait_for_timeout(300)
        fill(page, '#rf-note', 'Night sky gradient')
        page.get_by_role('button', name='Save').click(); page.wait_for_timeout(300)
        check('Night sky gradient' in page.inner_text('#app'), 'the edited note shows')

        # a new folder
        page.click('button[aria-label="Folders"]'); page.wait_for_timeout(300)
        page.once('dialog', lambda d: d.accept('Moodboards'))
        page.click('button[aria-label="New folder"]'); page.wait_for_timeout(400)
        check(page.locator('.group .row-empty').count() == 1, 'the new folder opens, empty')
        check(page.locator('button.plate.btn').filter(has_text=re.compile('^Lab$', re.I)).count() == 0, 'no Lab button')
        # a throwaway link in it, then delete one ref (asks first: say no, then yes)
        page.click('button[aria-label="Add to Moodboards"]'); page.wait_for_timeout(300)
        fill(page, '#rf-url', 'example.com/one')
        page.get_by_role('button', name='Add link').click(); page.wait_for_timeout(400)
        page.click('button[aria-label="Add to Moodboards"]'); page.wait_for_timeout(300)
        fill(page, '#rf-url', 'example.com/two')
        page.get_by_role('button', name='Add link').click(); page.wait_for_timeout(400)
        asked = []
        page.once('dialog', lambda d: (asked.append(d.message), d.dismiss()))
        page.locator('button.plate.btn').filter(has_text=re.compile('^Delete$', re.I)).click(); page.wait_for_timeout(300)
        check(page.locator('.group .row').count() == 2 and asked, f'saying no keeps it (asked: {asked})')
        page.once('dialog', lambda d: d.accept())
        page.locator('button.plate.btn').filter(has_text=re.compile('^Delete$', re.I)).click(); page.wait_for_timeout(400)
        check(page.locator('.group .row').count() == 1, 'saying yes deletes the ref')
        # delete the whole folder with its last ref
        page.click('button[aria-label="Folders"]'); page.wait_for_timeout(300)
        check(row(page, 'Moodboards').get_attribute('aria-pressed') == 'true', 'the folder is selected')
        page.once('dialog', lambda d: (asked.append(d.message), d.accept()))
        page.locator('button.plate.btn').filter(has_text=re.compile('^Delete$', re.I)).click(); page.wait_for_timeout(400)
        check(row(page, 'Moodboards').count() == 0, 'the folder is gone')
        check(any('1 ref' in m for m in asked), f'the question counts its refs ({asked})')

        # the shared board: tap the Lab tab to get back to its list, open Shared refs
        page.locator('button.tab[aria-current="page"]').click(); page.wait_for_timeout(300)
        check('3 refs' in row(page, 'Refs').inner_text(), 'the Lab counts the refs')
        open_row(page, 'Shared refs'); open_row(page, 'General')
        page.click('button[aria-label="Add to General"]'); page.wait_for_timeout(300)
        fill(page, '#rf-url', 'github.com/mrdoob/three.js')
        page.get_by_role('button', name='Add link').click(); page.wait_for_timeout(400)
        check(row(page, 'github.com · three.js').count() == 1, 'a link is named from its address')

        # Sync: both boards wait to be pushed
        for _ in range(3):
            kit.press(page, 'rb'); page.wait_for_timeout(300)
        text = page.inner_text('#app').lower()
        check('refs · void wizard' in text and 'shared refs' in text, 'Sync lists both boards')
        kit.shot(page, 'sync', 'refs')
        page.locator('button:has-text("Push")').first.click()
        page.wait_for_timeout(2500)
        check(len(gh.trees) == 1, f'one commit (calls: {gh.calls[-6:]})')
        if gh.trees:
            paths = sorted(e['path'] for e in gh.trees[0])
            print('pushed:', *paths, sep='\n  ')
            files = [p for p in paths if '/files/' in p]
            check(len(files) == 2 and all(p.startswith('void-wizard/refs/files/') for p in files), 'two files under void-wizard/refs/files/')
            for need in ['void-wizard/refs/refs.json', 'void-wizard/refs/README.md', 'refs/refs.json', 'refs/README.md']:
                check(need in paths, need + ' pushed')
            doc = json.loads(next(e['content'] for e in gh.trees[0] if e['path'] == 'void-wizard/refs/refs.json'))
            check([f['name'] for f in doc['folders']] == ['General'], 'folders in refs.json')
            check(any(i.get('note') == 'Night sky gradient' for i in doc['items']), 'edited note in refs.json')
            readme = next(e['content'] for e in gh.trees[0] if e['path'] == 'void-wizard/refs/README.md')
            print('\n' + readme)
            for e in gh.trees[0]:
                if e['path'].endswith('.gif'):
                    check(base64.b64decode(gh.blobs[e['sha']])[:6] == b'GIF89a', 'the GIF arrives intact')
        page.wait_for_timeout(500)
        check('all pushed' in page.inner_text('#app').lower(), 'nothing left to push')
        # after the push the phone still shows the refs (the site takes a minute)
        for _ in range(3):
            kit.press(page, 'lb'); page.wait_for_timeout(300)
        kit.press(page, 'b'); page.wait_for_timeout(300); kit.press(page, 'b'); page.wait_for_timeout(300)   # folders, then the Lab's list
        page.locator('button[aria-label="Previous page"]').first.click(); page.wait_for_timeout(300)
        check('3 refs' in row(page, 'Refs').inner_text(), 'refs still counted after the push')
        errors = page.errors + [m for m in page.missing if not m.endswith('/refs.json')]
        for e in errors:
            problems.append('page: ' + e)
        browser.close()
    for pr in problems:
        print('FAIL', pr)
    print('ok' if not problems else f'{len(problems)} problems', '· pictures in tests/out/refs/')
    sys.exit(1 if problems else 0)


if __name__ == '__main__':
    main()
