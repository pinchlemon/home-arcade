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
              offline=True, block=(), mobile=True):
    """Open a page the way the phone would. Returns the page; page.errors collects JS errors and
    page.missing lists local files that failed to load (404s).
    pad: 'on' (controller connected), 'hidden' (appears on first press, like iOS), 'off', or None (no fake).
    stepped: stop the clock and seed Math.random (move time with step(page, n)).
    offline: refuse every request that isn't to the local server (fonts, ntfy.sh, GitHub).
    block: extra URL patterns to refuse, e.g. '**/engine/remotepad.js'."""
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
