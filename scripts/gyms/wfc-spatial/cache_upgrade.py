"""Verify WFC-Spatial's published import map against a genuinely warm HTTP cache.

CI: python -B scripts/gyms/wfc-spatial/cache_upgrade.py <built-site-directory>
Optional full local history: add --historical-ref 61f90b6 (archives the real old gym
into TEMP). The default fixture requires neither Git history nor a new Jekyll build.
Install Playwright and its Chromium before running either mode.
"""
from __future__ import annotations

import argparse
import base64
from contextlib import contextmanager
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
import json
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from threading import Thread
from urllib.parse import urlsplit
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[3]
GYM = '/gyms/wfc-spatial/'
EN, ZH, RUNNER = GYM, GYM + 'zh/', GYM + 'runner.html'
API, APP = GYM + 'gym/api.js', GYM + 'ui/app.js'
SHARED = '/tools/shared/runtime.js'
ERROR = 'reset.task is unknown'
IMPORT_MAP = re.compile(rb'<script\s+type=[\'"]importmap[\'"]\s*>(.*?)</script\s*>', re.S | re.I)
CACHE_CONTROL = 'public, max-age=31536000, immutable'
MODULE_SUFFIXES = ('.js', '.mjs')
TIMEOUT = 30000

# The real old runner warms this same url and its old dependency graph without
# warming ui/app.js. The observed failure needs a mixed generation, not all-old JS.
OLD_RUNNER = '''<!doctype html><meta charset="utf-8"><p id="status"></p>
<script type="module">
  import {installAPI} from './gym/api.js';
  installAPI();
  document.querySelector('#status').textContent = 'Ready';
</script>'''
OLD_API = '''export function installAPI() {
  const api = {
    subscribe() {},
    reset(options = {}) {
      for (const key of Object.keys(options)) {
        if (key !== 'seed' && key !== 'curriculum') throw new TypeError(`reset.${key} is unknown`);
      }
    },
  };
  window.WFCSpatialGym = api;
  return {api, env: {}};
}'''


def old_site(temp, historical_ref):
    if historical_ref is None:
        for url, text in ((RUNNER, OLD_RUNNER), (API, OLD_API)):
            path = temp / url.lstrip('/')
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text, encoding='utf-8')
        return temp
    archive = subprocess.check_output(
        ['git', 'archive', '--format=zip', historical_ref, 'docs/gyms/wfc-spatial'], cwd=ROOT,
    )
    with ZipFile(BytesIO(archive)) as files:
        files.extractall(temp)
    return temp / 'docs'


def module_path(path):
    return (path.startswith(GYM) and path.endswith(MODULE_SUFFIXES)) or path == SHARED


def published(site):
    modules = {'/' + p.relative_to(site).as_posix() for p in (site / GYM.lstrip('/')).rglob('*')
               if p.is_file() and p.suffix in MODULE_SUFFIXES}
    modules.add(SHARED)
    unversioned, versions = {}, set()
    for route in (EN, ZH, RUNNER):
        file = site / (route.lstrip('/') + ('index.html' if route.endswith('/') else ''))
        html = file.read_bytes()
        maps = list(IMPORT_MAP.finditer(html))
        assert len(maps) == 1, f'{route}: expected one inline import map in published HTML'
        imports = json.loads(maps[0][1])['imports']
        assert imports.keys() == modules, f'{route}: unexpected import map coverage: {imports.keys() ^ modules}'
        for path, target in imports.items():
            match = re.fullmatch(re.escape(path) + r'\?v=([0-9a-f]{12})', target)
            assert match, f'{route}: no valid fingerprint on mapping {path} -> {target}'
            versions.add(match[1])
        # The control and released HTML are byte-for-byte identical apart from
        # the import map. Module bodies always come straight from the release.
        unversioned[route] = IMPORT_MAP.sub(b'', html)
    assert len(versions) == 1, f'Release has mixed module fingerprints: {versions}'
    return modules, versions.pop(), unversioned


class CacheHandler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      '.js': 'text/javascript', '.mjs': 'text/javascript'}

    def __init__(self, request, client_address, server):
        super().__init__(request, client_address, server, directory=server.site)

    def log_message(self, *_):
        pass

    def do_GET(self):
        path = urlsplit(self.path).path
        phase = self.server.phase
        self.server.hits.append((phase, self.path))
        if phase == 'old' and path.startswith(GYM):
            self.directory = self.server.old_site
        if phase == 'unmapped' and path in self.server.unversioned:
            body = self.server.unversioned[path]
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        else:
            super().do_GET()

    def end_headers(self):
        self.send_header('Cache-Control', CACHE_CONTROL if module_path(urlsplit(self.path).path) else 'no-store')
        super().end_headers()


class CacheServer(ThreadingHTTPServer):
    def __init__(self, site, old_site, unversioned):
        self.site = str(site)
        self.old_site = str(old_site)
        self.unversioned = unversioned
        self.phase = 'old'
        self.hits = []
        super().__init__(('127.0.0.1', 0), CacheHandler)
        self.origin = f'http://127.0.0.1:{self.server_port}'

    def origin_requests(self, phase):
        return {url for stage, url in self.hits if stage == phase}


@contextmanager
def running_server(*args):
    with CacheServer(*args) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield server
        finally:
            server.shutdown()
            thread.join()


def assert_modules(requests, expected, version, route):
    urls = {f'{path}?v={version}' for path in expected}
    assert requests == urls, f'{route}: missing modules {urls - requests}; unexpected URLs {requests - urls}'


# Sample the browser/compositor's canvas screenshot, not a second API-rendered
# camera. WebGL's default drawing buffer is not retained for a late readPixels.
PIXEL_VARIETY = '''async (png) => {
  const data = Uint8Array.from(atob(png), c => c.charCodeAt(0));
  const bitmap = await createImageBitmap(new Blob([data], {type:'image/png'}));
  const canvas = new OffscreenCanvas(48, 30);
  const context = canvas.getContext('2d');
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const {data: pixels} = context.getImageData(0, 0, canvas.width, canvas.height);
  return new Set(Array.from({length:pixels.length / 4}, (_, i) =>
    pixels[4*i] << 16 | pixels[4*i+1] << 8 | pixels[4*i+2])).size;
}'''


def studio(page, language, initial, switch_to):
    expect(page.locator('html')).to_have_attribute('lang', language, timeout=TIMEOUT)
    expect(page.locator('#welcome')).to_be_visible(timeout=TIMEOUT)
    expect(page.locator('.tasks [data-text="find"]')).to_have_text('寻碑' if language == 'zh-CN' else 'Find')
    before = page.locator('#first-goal').inner_text()
    assert page.evaluate('WFCSpatialGym.exportTrace().config.task') == initial
    settings = page.locator('.world-tools-wrap > summary')
    settings.click()
    expect(page.locator('.tasks')).to_be_visible()
    page.locator(f'.tasks label:has(input[value="{switch_to}"])').click()
    settings.click()
    expect(page.locator('.tasks')).to_be_hidden()
    assert page.evaluate('WFCSpatialGym.exportTrace().config.task') == switch_to
    assert page.locator('#first-goal').inner_text() not in ('', before), f'{language}: task prompt did not change'
    canvas = page.locator('canvas#view')
    expect(canvas).to_be_visible()
    # The renderer resizes the backing store as part of drawing the first frame.
    page.wait_for_function("document.querySelector('#view').width >= 640", timeout=TIMEOUT)
    png = canvas.screenshot(style='#atelier > :not(canvas) { visibility: hidden !important; }')
    colors = page.evaluate(PIXEL_VARIETY, base64.b64encode(png).decode('ascii'))
    assert colors > 16, f'{language}: blank canvas screenshot ({colors} sampled colors)'
    expect(page.locator('#problem')).to_be_hidden()
    print(f'{language}: WebGL canvas ({colors} sampled colors), {initial} -> {switch_to}', flush=True)


def runner(page):
    expect(page.locator('#status')).to_have_text('Ready', timeout=TIMEOUT)
    expect(page.locator('#error')).to_be_empty()
    result = page.evaluate('''() => {
      const gym = window.WFCSpatialGym;
      const first = gym.reset({seed:'42', task:'return', sensors:['rgb'], res:[64,36]});
      const last = gym.step({type:'STOP'});
      return {rgb:first.observation.rgb, start:first.observation.step_index,
        end:last.observation.step_index, terminated:last.terminated, config:gym.exportTrace().config};
    }''')
    frame = result['rgb']
    pixels = base64.b64decode(frame['data'], validate=True)
    assert (frame['width'], frame['height'], len(pixels)) == (64, 36, 64 * 36 * 3)
    assert len({pixels[i:i + 3] for i in range(0, len(pixels), 3)}) > 16, 'Runner produced a blank frame'
    assert (result['start'], result['end'], result['terminated'], result['config']['task']) == (0, 1, True, 'return')
    print('Runner: reset and STOP work, RGB is nonblank', flush=True)


def exercise(browser, server, modules, version):
    # Keep one page and one BrowserContext across deployments. No Playwright
    # routing, extra cache-control request headers, cache clearing, or reloads.
    context = browser.new_context(viewport={'width': 640, 'height': 400}, locale='zh-CN', service_workers='block')
    try:
        page = context.new_page()
        requests, errors = set(), []

        def observe_request(request):
            url = urlsplit(request.url)
            if request.url.startswith(server.origin + '/') and module_path(url.path):
                requests.add(url.path + ('?' + url.query if url.query else ''))

        page.on('request', observe_request)
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('response', lambda response: errors.append(f'{response.status} {response.url}')
                if response.status >= 400 and module_path(urlsplit(response.url).path) else None)
        with page.expect_response(server.origin + API) as old_api:
            page.goto(server.origin + RUNNER, wait_until='domcontentloaded')
        expect(page.locator('#status')).to_have_text('Ready', timeout=TIMEOUT)
        assert old_api.value.headers['cache-control'] == CACHE_CONTROL
        old_requests = server.origin_requests('old')
        warm = {url for url in old_requests if module_path(urlsplit(url).path)}
        assert API in warm and APP not in warm, f'Expected old runner to warm the API, not the Studio: {warm}'
        assert not errors, errors
        print(f'Primed {len(warm)} old module(s) over HTTP, Cache-Control: {CACHE_CONTROL}', flush=True)

        server.phase = 'unmapped'
        requests.clear()
        page.goto(server.origin + ZH, wait_until='domcontentloaded')
        problem = page.locator('#problem')
        expect(problem).to_be_visible(timeout=TIMEOUT)
        expect(problem).to_have_text('无法打开此环境。 ' + ERROR)
        origin = server.origin_requests('unmapped')
        assert ZH in origin and APP in origin and API in requests, 'Expected a new Chinese HTML and Studio with an unversioned API import'
        assert not (warm & origin), f'Old modules contacted the origin instead of reusing HTTP cache: {warm & origin}'
        assert not errors, errors
        print(f'Before (zh-CN): {ERROR} (unversioned API requested by Chromium, no HTTP request at origin)', flush=True)

        server.phase = 'published'
        requests.clear()
        page.goto(server.origin + EN + '?lang=en', wait_until='domcontentloaded')
        studio(page, 'en', 'find', 'return')
        assert_modules(requests, modules, version, EN)
        origin = server.origin_requests('published')
        assert EN + '?lang=en' in origin
        assert_modules({url for url in origin if module_path(urlsplit(url).path)}, modules, version, 'HTTP origin')

        requests.clear()
        page.locator('#language').click()
        page.wait_for_url(re.compile(re.escape(server.origin + ZH) + r'(?:\?|$)'))
        studio(page, 'zh-CN', 'return', 'relocalize')
        assert_modules(requests, modules, version, ZH)
        for control in ('#siteSoundToggle', '#themeToggle'):
            expect(page.locator(control)).to_have_count(1)
            expect(page.locator('.utilities ' + control)).to_be_visible()
        page.locator('#language').click()
        page.wait_for_function("document.documentElement.lang === 'en' && window.WFCSpatialGym?.exportTrace().config.task === 'relocalize'")
        assert page.evaluate("localStorage.getItem('kannmu:language')") == 'en'

        requests.clear()
        page.goto(server.origin + RUNNER, wait_until='domcontentloaded')
        runner(page)
        runner_modules = {p for p in modules if p.startswith((GYM + 'core/', GYM + 'gym/'))}
        assert_modules(requests, runner_modules, version, RUNNER)
        assert not errors, errors
        print(f'After: all {len(modules)} Studio and {len(runner_modules)} runner module URLs use ?v={version}', flush=True)
    finally:
        context.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('site_dir', type=Path, help='Published site root containing gyms/wfc-spatial/')
    parser.add_argument('--historical-ref', help='Optional local Git ref to warm instead of the CI fixture')
    args = parser.parse_args()
    site = args.site_dir.resolve()
    modules, version, unmapped = published(site)
    print(f'Old deployment: {args.historical_ref or "minimal CI fixture"}', flush=True)
    with TemporaryDirectory(prefix='wfc-cache-upgrade-') as name:
        old = old_site(Path(name), args.historical_ref)
        with running_server(site, old, unmapped) as server, sync_playwright() as pw:
            # Keep this localhost-only without intercepting request handling or
            # disabling Chromium's HTTP cache, even if a published page has ads.
            browser = pw.chromium.launch(args=[
                '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
                '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
            ])
            try:
                exercise(browser, server, modules, version)
            finally:
                browser.close()


if __name__ == '__main__':
    main()
