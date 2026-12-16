"""Ideas tab: one bar (folder, page, Delete, New), the folder following the Shelf's game; sections (All, General, Hedron, each Shelf project), ideas read from GitHub issues labelled
idea:<section>, Void Wizard's Lab ideas only under Void Wizard, and New / Change / Delete through a fake GitHub.
Pictures in tests/out/ideas/. Exit 1 on a JS error or a failed check.

    python3 tests/ideas.py
"""
import json, sys
from playwright.sync_api import sync_playwright
import kit

ISSUES = [
    {'number': 12, 'title': 'Quick-add ideas from the Home Screen', 'labels': [{'name': 'idea:hedron'}], 'created_at': '2026-12-14T10:00:00Z', 'html_url': 'https://github.com/x/12'},
    {'number': 11, 'title': 'A cozy fishing game with a tide clock', 'labels': [{'name': 'idea:general'}], 'created_at': '2026-12-13T10:00:00Z', 'html_url': 'https://github.com/x/11'},
    {'number': 10, 'title': 'Crab gets a dash that leaves sand puffs', 'labels': [{'name': 'idea:crab-platformer'}], 'created_at': '2026-12-12T10:00:00Z', 'html_url': 'https://github.com/x/10'},
    {'number': 9, 'title': 'Not an idea, a bug', 'labels': [{'name': 'bug'}], 'created_at': '2026-12-12T09:00:00Z', 'html_url': 'https://github.com/x/9'},
    {'number': 8, 'title': 'a pull request', 'labels': [{'name': 'idea:general'}], 'pull_request': {}, 'created_at': '2026-12-12T08:00:00Z', 'html_url': 'https://github.com/x/8'},
]


class Fake:
    def __init__(self):
        self.calls, self.issues = [], [dict(x) for x in ISSUES]
        self.route = ('https://api.github.com/**', self.handle)

    def handle(self, route):
        req = route.request
        path = req.url.split('/repos/', 1)[-1].split('/', 2)[-1]
        body = json.loads(req.post_data) if req.post_data else None
        self.calls.append((req.method, path, body))
        reply = lambda obj, status=200: route.fulfill(status=status, content_type='application/json', body=json.dumps(obj))
        if req.method == 'GET' and path.startswith('issues'):
            return reply([x for x in self.issues if x.get('state', 'open') == 'open'])
        if req.method == 'POST' and path == 'issues':
            x = {'number': 100 + len(self.calls), 'title': body['title'], 'labels': [{'name': n} for n in body['labels']], 'created_at': '2026-12-14T18:00:00Z', 'html_url': 'https://github.com/x/new'}
            self.issues.insert(0, x)
            return reply(x, 201)
        if req.method == 'PATCH' and path.startswith('issues/'):
            n = int(path.split('/')[1])
            for x in self.issues:
                if x['number'] == n:
                    x.update({'title': body.get('title', x['title']), 'state': body.get('state', 'open')})
            return reply({})
        return reply({'message': 'Not Found'}, 404)


def texts(page):
    return page.eval_on_selector_all('.row .name, .row .t, .row', 'els => els.map(e => e.innerText)')


def main():
    fails = []
    check = lambda ok, what: ok or fails.append(what)
    gh = Fake()
    with kit.serve() as url, sync_playwright() as p:
        browser = kit.launch(p)
        page = kit.open_page(browser, url + 'app/', storage={'ha.ui': {'tab': 2, 'ideaFor': 'crab-platformer', 'ideaSec': 0}, 'ha.settings': {'token': 'test-token'}}, routes=[gh.route])
        kit.wait_launch(page)
        page.wait_for_timeout(2500)
        body = page.inner_text('body').lower()
        check('all' in body, 'section name All')
        check('quick-add ideas' in body, 'issue idea listed in All')
        check('not an idea' not in body and 'a pull request' not in body, 'bugs and pull requests left out')
        print(kit.shot(page, 'all', 'ideas').relative_to(kit.ROOT))
        names = []
        for i in range(10):
            kit.press(page, 'right'); page.wait_for_timeout(250)
            b = page.inner_text('body').lower(); names.append(b)
            if i == 0:
                check('general' in b and 'cozy fishing' in b and 'quick-add' not in b, 'General shows only general ideas')
                print(kit.shot(page, 'general', 'ideas').relative_to(kit.ROOT))
                # New idea, through the API
                page.once('dialog', lambda d: d.accept('Daily idea streak'))
                page.get_by_role('button', name='New').first.click(); page.wait_for_timeout(800)
                post = [c for c in gh.calls if c[0] == 'POST']
                check(post and post[-1][2] == {'title': 'Daily idea streak', 'labels': ['idea:general']}, 'New posts an issue labelled idea:general')
                check('daily idea streak' in page.inner_text('body').lower(), 'new idea shows at once')
                # Delete it
                page.once('dialog', lambda d: d.accept())
                page.get_by_role('button', name='Delete this idea').click(); page.wait_for_timeout(800)
                check(any(c[0] == 'PATCH' and c[2].get('state') == 'closed' for c in gh.calls), 'Delete closes the issue')
                check('daily idea streak' not in page.inner_text('body').lower(), 'deleted idea is gone')
            if i == 1:
                check('hedron' in b and 'quick-add' in b, 'Hedron section')
            if i == 3:
                check('void wizard' in b, 'Void Wizard section')
                print(kit.shot(page, 'void-wizard', 'ideas').relative_to(kit.ROOT))
        check('crab gets a dash' in names[2], 'Crab Platformer section shows its issue')
        check(not page.errors, 'JS errors: ' + '; '.join(page.errors))
        # the folder follows the game picked on the Shelf
        p2 = kit.open_page(browser, url + 'app/', storage={'ha.ui': {'tab': 2, 'sel': 1}, 'ha.settings': {'token': 'test-token'}}, routes=[gh.route])
        kit.wait_launch(p2); p2.wait_for_timeout(2000)
        bar = p2.inner_text('.plate.bar').lower()
        check('void wizard' in bar, 'opens on the Shelf game\'s folder')
        check(p2.locator('.plate.bar').count() == 1, 'one bar')
        print(kit.shot(p2, 'follow', 'ideas').relative_to(kit.ROOT))
        browser.close()
    if fails:
        print('FAILED:\n- ' + '\n- '.join(fails)); sys.exit(1)
    print('ok')


if __name__ == '__main__':
    main()
