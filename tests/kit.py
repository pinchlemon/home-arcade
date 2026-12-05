"""Shared helpers for the test scripts: a local server, a browser, phone-sized pages, a fake controller
and a stopped clock. See tests/README.md."""
import contextlib, functools, http.server, json, shutil, socket, threading, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TESTS = ROOT / 'tests'
OUT = TESTS / 'out'
PORTRAIT = (402, 874)    # iPhone 16 Pro, CSS pixels
LANDSCAPE = (874, 402)
BUTTONS = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'view', 'menu', 'l3', 'r3', 'up', 'down', 'left', 'right', 'home']


class _Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


@contextlib.contextmanager
def serve(folder=ROOT):
    """Serve a folder (the repo root by default) on a free port. Yields the base URL."""
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        port = s.getsockname()[1]
    handler = functools.partial(_Quiet, directory=str(folder))
    httpd = http.server.ThreadingHTTPServer(('127.0.0.1', port), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    try:
        yield f'http://127.0.0.1:{port}/'
    finally:
        httpd.shutdown()


def launch(p, headless=True):
    """Playwright's own Chromium, or the system Chrome if that isn't installed."""
    try:
        return p.chromium.launch(headless=headless)
    except Exception:
        exe = shutil.which('google-chrome') or shutil.which('chromium') or shutil.which('chromium-browser')
        if not exe:
            raise
        return p.chromium.launch(headless=headless, executable_path=exe)


def open_page(browser, url, size=PORTRAIT, scale=2, pad='on', stepped=False, seed=1,
              offline=True, block=(), mobile=True, storage=None, routes=()):
    """Open a page the way the phone would. Returns the page; page.errors collects JS errors and
    page.missing lists local files that failed to load (404s).
    pad: 'on' (controller connected), 'hidden' (appears on first press, like iOS), 'off', or None (no fake).
    stepped: stop the clock and seed Math.random (move time with step(page, n)).
    offline: refuse every request that isn't to the local server (fonts, ntfy.sh, GitHub).
    block: extra URL patterns to refuse, e.g. '**/engine/remotepad.js'.
    storage: localStorage to start with, e.g. {'ha.settings': {...}} (set once, before the page's code runs).
    routes: (pattern, handler) pairs that answer requests themselves, e.g. a fake GitHub API (they win over offline)."""
    ctx = browser.new_context(viewport={'width': size[0], 'height': size[1]}, device_scale_factor=scale,
                              is_mobile=mobile, has_touch=mobile, service_workers='block')
    if stepped:
        ctx.add_init_script(script=f'window.__SEED={int(seed)};')
        ctx.add_init_script(path=str(TESTS / 'js' / 'clock.js'))
    if pad:
        ctx.add_init_script(script=f'window.__PAD_MODE={json.dumps(pad)};')
        ctx.add_init_script(path=str(TESTS / 'js' / 'fakepad.js'))
    if offline:
        ctx.route(lambda u: not u.startswith('http://127.0.0.1'), lambda r: r.abort())
    for pattern in block:
        ctx.route(pattern, lambda r: r.abort())
    for pattern, handler in routes:
        ctx.route(pattern, handler)
    if storage:
        ctx.add_init_script(script='if(!sessionStorage.getItem("__seeded")){sessionStorage.setItem("__seeded","1");'
                            + ''.join(f'localStorage.setItem({json.dumps(k)},{json.dumps(json.dumps(v))});' for k, v in storage.items()) + '}')
    page = ctx.new_page()
    page.errors, page.missing = [], []
    page.on('pageerror', lambda e: page.errors.append(str(e)))
    # "Failed to load resource" is left out: refused requests are on purpose and 404s are in page.missing
    page.on('console', lambda m: m.type == 'error' and not m.text.startswith('Failed to load resource')
            and page.errors.append(m.text))
    page.on('response', lambda r: r.status >= 400 and r.url.startswith('http://127.0.0.1')
            and page.missing.append(f'{r.status} {r.url}'))
    page.goto(url, wait_until='load')
    return page


def wait_running(page, timeout=20):
    """Stepped pages: wait until the game has asked for its first frame."""
    page.wait_for_load_state('networkidle')
    end = time.time() + timeout
    while time.time() < end:
        if page.evaluate('window.__rafWaiting || 0') > 0:
            page.wait_for_load_state('networkidle')
            return
        time.sleep(0.05)
    raise TimeoutError('the page never asked for a frame')


def step(page, n=1):
    return page.evaluate(f'__step({int(n)})')


def hold(page, button, pad=0):
    page.evaluate(f'__pads[{pad}].hold({json.dumps(button)})')


def release(page, button, pad=0):
    page.evaluate(f'__pads[{pad}].release({json.dumps(button)})')


def stick(page, x, y, pad=0, right=False):
    page.evaluate(f'__pads[{pad}].{"rstick" if right else "stick"}({x},{y})')


def press(page, button, pad=0, frames=6):
    """Hold a button for a moment and let go. Real time, or `frames` steps on a stepped page."""
    hold(page, button, pad)
    if page.evaluate('typeof __step === "function"'):
        step(page, frames)
    else:
        page.wait_for_timeout(frames * 1000 / 60 + 30)
    release(page, button, pad)


def shot(page, name, folder='shots'):
    path = OUT / folder / f'{name}.png'
    path.parent.mkdir(parents=True, exist_ok=True)
    page.screenshot(path=str(path))
    return path


def wait_launch(page, timeout=20):
    """The app plays its launch (the cutscene, or the pixel launch) over itself; wait until it has finished (no-op elsewhere)."""
    page.wait_for_function("!document.documentElement.classList.contains('launching') && !document.getElementById('cutscene')", timeout=timeout * 1000)


class FakeGitHub:
    """Answers the app's GitHub API calls (Sync's push) with an empty repo, and keeps what was sent.
    Use: gh = FakeGitHub(files={'void-wizard/game.json': '{...}'}); open_page(..., routes=[gh.route])
    then gh.trees[-1] is the last tree pushed (list of {path, content or sha}), gh.blobs the uploaded files (base64)."""

    def __init__(self, files=None):
        self.files, self.blobs, self.trees, self.commits, self.calls = dict(files or {}), {}, [], [], []
        self.route = ('https://api.github.com/**', self._handle)

    def _handle(self, route):
        import base64, re
        req, url = route.request, route.request.url
        path = url.split('/repos/', 1)[-1].split('/', 2)[-1]
        self.calls.append(f'{req.method} {path}')
        body = json.loads(req.post_data) if req.post_data else None
        reply = lambda obj, status=200: route.fulfill(status=status, content_type='application/json', body=json.dumps(obj))
        if path.startswith('git/ref/heads/'):
            return reply({'object': {'sha': 'head0'}})
        if path.startswith('git/commits/'):
            return reply({'sha': 'head0', 'tree': {'sha': 'tree0'}})
        if path.startswith('contents/'):
            p = re.sub(r'\?.*$', '', path[len('contents/'):])
            if p in self.files:
                return reply({'content': base64.b64encode(self.files[p].encode()).decode(), 'sha': 'f'})
            return reply({'message': 'Not Found'}, 404)
        if path == 'git/blobs':
            sha = f'blob{len(self.blobs)}'
            self.blobs[sha] = body['content']
            return reply({'sha': sha})
        if path.startswith('git/trees/'):
            return reply({'tree': [{'path': p, 'type': 'blob', 'mode': '100644'} for p in self.files]})
        if path == 'git/trees':
            self.trees.append(body['tree'])
            return reply({'sha': f'tree{len(self.trees)}'})
        if path == 'git/commits':
            self.commits.append(body['message'])
            return reply({'sha': f'commit{len(self.commits)}' + '0' * 30})
        if path.startswith('git/refs/heads/'):
            return reply({'ref': 'refs/heads/main'})
        if path.startswith('commits'):
            return reply([])
        return reply({'message': 'not faked: ' + path}, 404)
