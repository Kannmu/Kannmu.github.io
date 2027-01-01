"""Check Infinite Castle sessions and diagnostics, with pixel assertions in live WebGPU mode."""

import argparse
import json
import re
from io import BytesIO
from itertools import combinations
from math import isfinite
from urllib.parse import parse_qs, urlencode, urlsplit
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright


MODES = ('lit clay zebra normals cells depth parts solids facing overlap atlas modules orientation '
         'variants sockets density degree steps ray-end albedo roughness emission occlusion direct '
         'indirect specular shadow reconstruct').split()
LIVE_TIMEOUT = 90000
COPY_HELPER = 'games/shared/game-runtime.mjs'
CURSOR_AND_CLIPBOARD_GUARD = """
globalThis.castleLockCalls = 0;
globalThis.castleCopyCalls = [];
const addListener = EventTarget.prototype.addEventListener;
EventTarget.prototype.addEventListener = function(type, callback, options) {
  if (type !== 'click' || this.id !== 'debug-copy') return addListener.call(this, type, callback, options);
  return addListener.call(this, type, function(event) {
    globalThis.castleCopyInClick = event.isTrusted;
    try { return callback.call(this, event); }
    finally { globalThis.castleCopyInClick = false; }
  }, options);
};
Object.defineProperty(Element.prototype, 'requestPointerLock', {value() {
  castleLockCalls++;
  return Promise.reject(new DOMException('Pointer lock blocked in test', 'NotAllowedError'));
}});
Object.defineProperty(navigator, 'clipboard', {value: {async writeText(text) {
  castleCopyCalls.push(Boolean(globalThis.castleCopyInClick));
  if (globalThis.castleDeferClipboard) await new Promise((resolve, reject) => {
    globalThis.castleRejectClipboard = reject;
  });
  if (globalThis.castleDenyClipboard) throw new DOMException('Clipboard blocked in test', 'NotAllowedError');
  globalThis.castleClipboard = text;
}}});
"""

# A sample can finish on a different submission from the visible canvas. Wait
# once per tested view for a new presentation, without changing the GPU work.
PRESENTATION_PROBE = """
globalThis.castlePresentation = null;
if (typeof GPUCanvasContext !== 'undefined') {
  let pending;
  const {getCurrentTexture} = GPUCanvasContext.prototype;
  GPUCanvasContext.prototype.getCurrentTexture = function() {
    const request = globalThis.castlePresentation;
    if (request?.state === 'armed' && new URLSearchParams(location.search).get('inspect') === request.view) {
      pending = request;
    }
    return getCurrentTexture.call(this);
  };
  const {submit} = GPUQueue.prototype;
  GPUQueue.prototype.submit = function(commands) {
    const request = pending;
    pending = undefined;
    const result = submit.call(this, commands);
    if (request) {
      request.state = 'pending';
      this.onSubmittedWorkDone().then(() => { request.state = 'ready'; }, () => { request.state = 'failed'; });
    }
    return result;
  };
}
"""


# The real app still runs. Delay only the engine factory so that cold Start,
# cancellation, and errors can be checked even on a runner without WebGPU.
CONTROLLED_ENGINE = 'const modes = ' + json.dumps(MODES) + ';\n' + """
const calls = globalThis.castleSmoke = [];
export function createGame(canvas, seed, options) {
  return new Promise((resolve, reject) => {
    const call = {
      seed, well: options.wellEntry, rejected: false, inspection: options.inspection,
      draws: 0, players: 0, stops: 0, disposals: 0, pauses: [],
    };
    calls.push(call);
    call.fail = () => {
      call.rejected = true;
      reject(new Error('Smoke: failed initialization'));
    };
    call.failDraw = () => { call.throwOnDraw = true; };
    call.lose = () => options.onError(new Error('Smoke: active engine error'));
    const spawn = {x: 0, y: 1, z: 0, yaw: 0, pitch: 0};
    function debugState() {
      const cells = Array(49).fill('unavailable');
      cells[24] = 'resident';
      return {
        world: {stream: {center: [0, 0, 0], resident: 1}, page: null, cell: null,
                slice: {origin: [-3, 0, -3], side: 7, cells}},
        render: {path: 'geometry', viewport: [640, 480], passes: ['primary', 'present']},
      };
    }
    call.ready = () => resolve({
      spawn,
      createPlayer(pose) {
        call.players++;
        return {
          ...pose, fly: false, look() {}, update() {},
          stop() { call.stops++; },
          setFly(value) { this.fly = value; },
        };
      },
      draw() {
        if (call.throwOnDraw) throw new Error('Smoke: failed draw');
        call.draws++;
        this.stats.frames++;
      },
      stats: {frames: 0, gpuMs: 1, cpuMs: 2, chunks: 1, bytes: 1048576, scale: 1,
              width: 640, height: 480, steps: 20, cascades: 2, atlasMiB: 1},
      dispose() { call.disposals++; },
      setPaused(value) { call.pauses.push(value); },
      setInspection(value) { call.inspection = value; },
      debugState,
      async captureFrames({modes: requested = modes, pose, width = 1, height = 1, signal}, onFrame, progress) {
        const frames = [];
        const data = atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aC7sAAAAASUVORK5CYII=');
        const blob = new Blob([Uint8Array.from(data, c => c.charCodeAt(0))], {type:'image/png'});
        progress?.({phase:'frames',done:0,total:requested.length});
        for (const mode of requested) {
          signal?.throwIfAborted();
          const entry = {mode,filename:`${mode}.png`,width,height};
          await onFrame(entry, blob);
          frames.push(entry);
        }
        return {pose,viewport:[width,height],frames};
      },
      async sampleDebug() {
        call.samples = (call.samples ?? 0) + 1;
        return {
          view: modes[call.inspection], pose: {...spawn},
          model: {termination: 'range', cell: [0, 0, 0], pixel: [320, 240], distance: null,
                  point: null, normal: null},
          ...debugState(),
        };
      },
    });
  });
}
"""


def session(page, expected, timeout=10000):
    expect(page.locator('#castle')).to_have_attribute('data-session', expected, timeout=timeout)


def preview(page, timeout=10000):
    # Fail on a reported game error instead of waiting for the whole timeout.
    page.wait_for_function("""() => {
      const castle = document.querySelector('#castle');
      return castle.dataset.preview === 'true' || castle.dataset.session === 'error';
    }""", timeout=timeout)
    assert page.locator('#castle').get_attribute('data-session') != 'error', page.locator('#status').inner_text()
    expect(page.locator('#castle')).to_have_attribute('data-preview', 'true')


def open_entry(page, root, *, language='en', seed='lantern-court', well=False, debug=False, inspection=None):
    suffix = 'zh/' if language != 'en' else ''
    params = {'seed': seed, 'no-pointer-lock': '1'}
    if well:
        params['vista'] = 'well'
    if debug:
        params['debug'] = '1'
    if inspection is not None:
        params['inspect'] = inspection
    response = page.goto(root + suffix + '?' + urlencode(params), wait_until='domcontentloaded')
    assert response and response.ok, page.url
    expect(page.locator('html')).to_have_attribute('lang', language)
    expect(page.locator('#seed')).to_have_value(seed)
    expect(page.locator('#seed-form')).to_have_attribute('method', re.compile('^get$', re.I))
    check_guide_link(page, root + suffix + 'guide/', seed)
    entries = page.locator('script[src]').evaluate_all('(nodes) => nodes.map(n => [n.type, n.src])')
    entries = [(tag_type, url) for tag_type, url in entries if url.startswith(root)]
    assert len(entries) == 1, entries
    tag_type, entry = entries[0]
    assert tag_type == 'module' and urlsplit(entry).path == urlsplit(root + 'app.js').path, entries
    check_capture_imports(page, root, entry)


def check_capture_imports(page, root, entry):
    fingerprint = parse_qs(urlsplit(entry).query).get('v', [''])[0]
    assert re.fullmatch(r'[0-9a-f]{12}', fingerprint), entry
    paths = [root + 'sdf-game.js', root + 'capture-frame.js', root.removesuffix('infinite-castle/') + 'shared/frame-capture.mjs']
    runtime_paths = paths + [root + 'debug-ui.js', root.removesuffix('games/infinite-castle/') + 'js/browser-utils.mjs', root.removesuffix('games/infinite-castle/') + COPY_HELPER]
    import_map = page.locator('script[type="importmap"]')
    expect(import_map).to_have_count(1)
    assert json.loads(import_map.text_content())['imports'] == {urlsplit(path).path: f'{urlsplit(path).path}?v={fingerprint}' for path in runtime_paths}
    assert import_map.evaluate("map => Boolean(map.compareDocumentPosition(document.querySelector('script[type=module][src]')) & Node.DOCUMENT_POSITION_FOLLOWING)")
    return [f'{path}?v={fingerprint}' for path in paths]


def check_guide_link(page, url, seed):
    link = page.locator('#manual')
    # The translated document can appear before its deferred app module updates the link.
    expect(link).to_have_attribute('href', re.compile(r'[?&]seed='))
    actual = urlsplit(link.evaluate('(link) => link.href'))
    assert actual.path == urlsplit(url).path, actual
    assert parse_qs(actual.query).get('seed') == [seed], actual


def guard_requests(page, root):
    requests, failures = set(), []
    local = urlsplit(root).netloc
    capture_helper = urlsplit(root.removesuffix('infinite-castle/') + 'shared/frame-capture.mjs').path
    page.on('pageerror', lambda error: failures.append(f'pageerror: {error}'))
    page.on('response', lambda response: requests.add(response.url)
            if response.url.startswith(root) or (urlsplit(response.url).netloc == local and urlsplit(response.url).path == capture_helper) else None)
    page.on('response', lambda response: failures.append(f'HTTP {response.status}: {response.url}')
            if response.status >= 400 and urlsplit(response.url).netloc == local else None)
    page.on('requestfailed', lambda request: failures.append(f'{request.failure}: {request.url}')
            if request.url.startswith(root) else None)
    page.on('console', lambda message: failures.append(f'console: {message.text}')
            if message.type == 'error' and message.location.get('url', '').startswith(root) else None)
    return requests, failures


def check_requests(page, requests, failures):
    paths = {urlsplit(url).path for url in requests}
    assert any(path.endswith('/app.js') for path in paths), paths
    assert any(path.endswith('/sdf-game.js') for path in paths), paths
    assert not any('.min.js' in path or '/legacy/' in path or path.endswith('/cover.webp') for path in paths), paths
    assert not any(path.endswith(('/capture-frame.js', '/frame-capture.mjs')) for path in paths), paths
    assert not failures, '\n'.join(failures)
    assert page.evaluate('document.pointerLockElement === null && castleLockCalls === 0')


def check_controls(page):
    expect(page.locator('#title-screen')).to_be_hidden()
    page.locator('#toggle-mode').click()
    expect(page.locator('#castle')).to_have_attribute('data-mode', 'fly')
    expect(page.locator('#city')).to_be_focused()


def pause_for_view(page, *, touch=False):
    pause = page.locator('#pause')
    (pause.tap if touch else pause.click)()
    session(page, 'paused')
    dialog = page.locator('#pause-menu')
    expect(dialog).to_have_role('dialog')
    expect(dialog).to_have_attribute('open', '')
    assert dialog.evaluate("dialog => dialog.matches(':modal')")
    if not touch:
        expect(page.locator('#resume')).to_be_focused()
    return dialog.get_by_role('combobox')


def check_view(page, mode, *, paused=False):
    expect(page.locator('#inspect')).to_have_value(mode)
    view = parse_qs(urlsplit(page.url).query).get('inspect')
    assert view == (None if mode == 'lit' else [mode]), page.url
    label = page.locator('#inspect-legend-paused' if paused else '#inspect-legend')
    if mode == 'lit':
        expect(label).to_be_hidden()
        return ''
    expect(label).to_have_attribute('data-mode', mode)
    expect(label).to_be_visible()
    expect(label).to_contain_text(re.compile(r'\S'))
    return label.inner_text().strip()


def check_view_controls(page):
    inspect = pause_for_view(page)
    expect(inspect).to_have_accessible_name('Render view')
    check_view(page, 'lit', paused=True)
    modes = inspect.locator('option').evaluate_all('(options) => options.map(option => option.value)')
    assert modes == MODES, modes
    groups = inspect.locator('optgroup').evaluate_all('(groups) => groups.map(group => group.label.trim())')
    assert len(set(groups)) >= 3 and all(groups), groups
    inspect.press('ArrowDown')
    check_view(page, 'clay', paused=True)
    for mode in ['parts', 'orientation', 'steps', 'occlusion', 'lit']:
        inspect.select_option(mode)
        check_view(page, mode, paused=True)
    page.locator('#resume').press('Escape')
    session(page, 'playing')
    expect(page.locator('#pause-menu')).to_be_hidden()
    canvas = page.locator('#city')
    expect(canvas).to_be_focused()
    labels = {}
    for key, order in (('b', modes[1:] + modes[:1]), ('Shift+b', list(reversed(modes)))):
        for mode in order:
            canvas.press(key)
            labels[mode] = check_view(page, mode)
            assert page.evaluate('castleSmoke.at(-1).inspection') == modes.index(mode), mode
    assert len(set(labels.values())) == len(modes), labels
    params = parse_qs(urlsplit(page.url).query)
    assert params['seed'] == ['latest-seed'] and params['vista'] == ['well']
    session(page, 'playing')


def check_debug_open(page, opened):
    expect(page.locator('#debug-toggle')).to_have_attribute('aria-expanded', str(opened).lower())
    panel = expect(page.locator('#debug-panel'))
    (panel.to_be_visible if opened else panel.to_be_hidden)()


def check_panel_fit(page):
    bounds = page.locator('#debug-panel').evaluate('panel => { const r = panel.getBoundingClientRect(); '
        'return {left:r.left, top:r.top, right:r.right, bottom:r.bottom, width:innerWidth, height:innerHeight, '
        'content:panel.scrollWidth, client:panel.clientWidth}; }')
    assert bounds['left'] >= -1 and bounds['top'] >= -1, bounds
    assert bounds['right'] <= bounds['width'] + 1 and bounds['bottom'] <= bounds['height'] + 1, bounds
    assert bounds['content'] <= bounds['client'] + 1, bounds


def copy_debug(page, *, timeout=10000):
    page.evaluate('delete globalThis.castleClipboard')
    copy = page.locator('#debug-copy')
    expect(copy).to_be_enabled(timeout=timeout)
    copy.click(timeout=timeout)
    page.wait_for_function("typeof globalThis.castleClipboard === 'string'", timeout=timeout)
    assert page.evaluate('castleCopyCalls.at(-1) === true'), 'Copy did not reach the clipboard during the trusted click'
    return json.loads(page.evaluate('globalThis.castleClipboard'))


def check_debug_controls(page, held):
    canvas, toggle = page.locator('#city'), page.locator('#debug-toggle')
    button, status = page.locator('#debug-copy'), page.locator('#debug-status')
    words = json.loads(page.locator('#words').text_content())['debug']['status']
    check_debug_open(page, False)
    expect(toggle).to_have_role('button')
    expect(toggle).to_have_attribute('aria-controls', 'debug-panel')
    canvas.press('g')
    check_debug_open(page, True)
    check_panel_fit(page)
    expect(button).to_be_disabled()
    canvas.press('o')
    expect(status).to_have_text(words['miss'])
    expect(button).to_be_disabled()
    assert len(held) == 1 and not page.evaluate('castleCopyCalls.length'), held
    held.pop().continue_()
    data = copy_debug(page)
    assert (data['version'], data['seed'], data['view']) == (1, 'latest-seed', 'lit'), data
    assert {'model', 'world', 'render'} <= data.keys(), data
    assert page.evaluate('castleSmoke.at(-1).samples') == 1, 'O did not request exactly one sample'
    expect(status).to_have_text(words['copied'])
    fallback = page.locator('#debug-report')
    expect(fallback).to_be_hidden()
    page.evaluate('globalThis.castleDenyClipboard = true')
    button.press('Enter')
    expect(fallback).to_be_visible()
    expect(fallback).to_be_focused()
    expect(status).to_have_text(words['copyFallback'])
    assert fallback.input_value() == page.evaluate('castleClipboard') and json.loads(fallback.input_value()) == data
    assert fallback.evaluate('field => field.selectionStart === 0 && field.selectionEnd === field.value.length')
    page.evaluate('globalThis.castleDenyClipboard = false')
    assert copy_debug(page) == data
    expect(fallback).to_be_visible()

    page.evaluate('globalThis.castleDeferClipboard = true')
    button.press('Enter')
    canvas.press('o')
    expect(status).to_have_text(words['miss'])
    expect(fallback).to_be_hidden()
    page.evaluate('async () => { castleRejectClipboard(new Error("Denied")); await Promise.resolve(); }')
    expect(fallback).to_be_hidden()
    expect(status).to_have_text(words['miss'])

    button.press('Enter')
    toggle.focus()
    page.evaluate('async () => { castleRejectClipboard(new Error("Denied")); await Promise.resolve(); }')
    expect(status).to_have_text(words['copyFallback'])
    expect(fallback).to_be_visible()
    expect(toggle).to_be_focused()
    fallback.focus()
    page.evaluate('document.querySelector("#debug-toggle").click()')
    check_debug_open(page, False)
    expect(toggle).to_be_focused()
    toggle.press('Enter')
    check_debug_open(page, True)
    expect(fallback).to_be_visible()
    toggle.press('Enter')
    check_debug_open(page, False)
    page.evaluate('globalThis.castleDeferClipboard = false')
    session(page, 'playing')




def check_browser_capture(page):
    # Run the real ZIP path in CI without opening a native file picker.
    page.evaluate("Object.defineProperty(window, 'showDirectoryPicker', {value:undefined,configurable:true})")
    page.locator('#debug-toggle').click()
    view_url = page.url
    expect(page.locator('#debug-capture')).to_have_role('button')
    with page.expect_download() as downloaded:
        page.locator('#debug-capture').click()
    with ZipFile(downloaded.value.path()) as archive:
        assert archive.testzip() is None
        assert archive.namelist() == [f'{mode}.png' for mode in MODES] + ['manifest.json']
        manifest = json.loads(archive.read('manifest.json'))
        assert manifest['game'] == 'infinite-castle' and manifest['version'] == 1
        assert manifest['seed'] == 'latest-seed' and manifest['viewport'] == [1, 1]
        assert [frame['mode'] for frame in manifest['frames']] == MODES
        assert all(archive.read(frame['filename']).startswith(b'\x89PNG\r\n\x1a\n') for frame in manifest['frames'])
    expect(page.locator('#capture-progress')).to_be_hidden()
    assert page.url == view_url and page.evaluate('typeof window.castleCapture') == 'undefined'
    page.locator('#debug-toggle').click()
def check_native_worker(page, root):
    result = page.evaluate("""async url => {
      const worker = new Worker(url, {type: 'module'});
      try {
        function request(id) {
          return new Promise((resolve, reject) => {
            worker.onmessage = ({data}) => data.error ? reject(Error(data.error)) : resolve(data);
            worker.onerror = event => reject(Error(event.message || 'Module worker failed'));
            worker.postMessage({id, seed: 417, p: [0, 0, 0]});
          });
        }
        const deadline = AbortSignal.timeout(15000);
        const timeout = new Promise((_, reject) => deadline.addEventListener('abort',
          () => reject(Error('Module worker timed out')), {once: true}));
        const first = await Promise.race([request('first'), timeout]);
        const second = await Promise.race([request('second'), timeout]);
        return {
          ids: [first.id, second.id],
          packet: first.chunk instanceof Uint32Array && second.chunk instanceof Uint32Array,
          size: first.chunk.byteLength,
          replay: first.chunk.length === second.chunk.length &&
            first.chunk.every((value, i) => value === second.chunk[i]),
        };
      } finally { worker.terminate(); }
    }""", root + 'sdf-sector.worker.js')
    assert result == {'ids': ['first', 'second'], 'packet': True, 'size': 2048, 'replay': True}, result


def check_controlled_session(page, root):
    copy_requests, held = [], []
    page.on('request', lambda request: copy_requests.append(request.url) if COPY_HELPER in request.url else None)
    page.route(re.compile(r'/' + re.escape(COPY_HELPER) + r'(?:\?|$)'), lambda route: held.append(route))
    open_entry(page, root, well=True, seed='cold-start')
    page.wait_for_function('globalThis.castleSmoke?.length === 1')
    # Request and evaluate the unmodified graph as well as running the app with
    # the controlled factory. A missing child or invalid native module fails CI.
    assert page.evaluate("async url => typeof (await import(url)).createGame", root + 'sdf-game.js?native-probe') == 'function'
    check_native_worker(page, root)
    assert page.evaluate('castleSmoke.map(({seed, well}) => [seed, well])') == [['cold-start', True]]
    page.locator('#enter').click()
    session(page, 'loading')
    expect(page.locator('#enter')).to_be_disabled()
    page.keyboard.press('Escape')
    session(page, 'title')
    expect(page.locator('#enter')).to_be_enabled()
    page.locator('#seed').fill('latest-seed')
    page.locator('#seed').dispatch_event('change')
    assert page.evaluate('castleSmoke.length') == 1, 'overlapping engine initialization on one canvas'
    page.locator('#enter').click()
    session(page, 'loading')
    page.evaluate('castleSmoke[0].ready()')
    page.wait_for_function('castleSmoke.length === 2')
    assert page.evaluate('castleSmoke[0].disposals === 1 && castleSmoke[0].players === 0')
    assert page.evaluate('castleSmoke[1].seed') == 'latest-seed'
    page.evaluate('castleSmoke[1].ready()')
    session(page, 'playing')
    preview(page)
    expect(page.locator('[data-project-notes="infinite-castle"]')).to_be_hidden()
    assert page.evaluate('castleSmoke.length === 2 && castleSmoke[1].players === 1')
    check_controls(page)
    check_view_controls(page)
    assert not copy_requests, 'ordinary title/gameplay must not fetch clipboard feedback'
    check_debug_controls(page, held)
    runtime = urlsplit(page.locator('script[type=module][src*="/infinite-castle/app.js"]').get_attribute('src')).query
    assert len(copy_requests) == 1 and urlsplit(copy_requests[0]).query == runtime, copy_requests
    check_browser_capture(page)
    page.locator('#performance summary').click()
    expect(page.locator('#performance code')).to_contain_text(re.compile(r'\bCPU\b'))
    page.locator('#pause').click()
    page.locator('#return-title').click()
    session(page, 'title')
    expect(page.locator('[data-project-notes="infinite-castle"]')).to_be_visible()
    assert page.evaluate('castleSmoke[1].stops > 0 && castleSmoke[1].pauses.includes(true)')
    assert page.evaluate('document.pointerLockElement === null && castleLockCalls === 0')

    page.locator('[data-site-language]').click()
    expect(page.locator('html')).to_have_attribute('lang', 'zh-CN')
    assert parse_qs(urlsplit(page.url).query)['seed'] == ['latest-seed'], page.url
    check_guide_link(page, root + 'zh/guide/', 'latest-seed')
    page.wait_for_function('globalThis.castleSmoke?.length === 1')
    page.locator('#enter').click()
    session(page, 'loading')
    page.evaluate('castleSmoke[0].fail()')
    session(page, 'error')
    expect(page.locator('#status')).to_be_visible()
    expect(page.locator('#enter')).to_be_enabled()
    page.locator('#enter').click()
    page.wait_for_function('castleSmoke.length === 2')
    page.evaluate('castleSmoke[1].ready()')
    session(page, 'playing')
    preview(page)
    page.evaluate('castleSmoke[1].lose()')
    session(page, 'error')
    assert page.evaluate('castleSmoke[1].disposals === 1')
    page.locator('#enter').click()
    page.wait_for_function('castleSmoke.length === 3')
    page.evaluate('castleSmoke[2].failDraw(); castleSmoke[2].ready()')
    session(page, 'error')
    assert page.evaluate('castleSmoke[2].disposals === 1 && castleSmoke[2].draws === 0')
    expect(page.locator('#castle')).not_to_have_attribute('data-preview', 'true')


def check_mobile(page, root):
    open_entry(page, root, language='zh-CN', well=True, debug=True, inspection='1')
    expected = {'seed': ['lantern-court'], 'vista': ['well'], 'inspect': ['clay'],
                'debug': ['1'], 'no-pointer-lock': ['1']}
    for link in page.locator('[data-guide-link]').all():
        assert parse_qs(urlsplit(link.get_attribute('href')).query) == expected
    page.locator('#manual').tap()
    expect(page.locator('#back-to-castle')).to_be_visible()
    for link in page.locator('#back-to-castle, a[data-site-language]').all():
        assert parse_qs(urlsplit(link.get_attribute('href')).query) == expected
    page.locator('#back-to-castle').tap()
    assert parse_qs(urlsplit(page.url).query) == expected, page.url
    page.wait_for_function('globalThis.castleSmoke?.length === 1')
    expect(page.locator('#debug-panel')).to_be_hidden()
    assert page.evaluate('castleSmoke[0].inspection') == MODES.index('clay')
    page.evaluate('castleSmoke[0].ready()')
    preview(page)
    page.locator('#enter').tap()
    session(page, 'playing')
    expect(page.locator('[data-project-notes="infinite-castle"]')).to_be_hidden()
    check_debug_open(page, True)
    check_panel_fit(page)
    expect(page.locator('#inspect-legend')).to_have_attribute('data-mode', 'clay')
    expect(page.locator('#inspect-legend')).to_be_visible()
    page.locator('#debug-sample').tap()
    data = copy_debug(page)
    assert (data['seed'], data['view']) == ('lantern-court', 'clay'), data
    assert page.evaluate('castleSmoke[0].samples') == 1, 'a tap should not double-sample'
    page.evaluate('globalThis.castleDenyClipboard = true')
    page.locator('#debug-copy').tap()
    expect(page.locator('#debug-status')).to_have_text(json.loads(page.locator('#words').text_content())['debug']['status']['copyFallback'])
    assert json.loads(page.locator('#debug-report').input_value()) == data
    check_panel_fit(page)
    page.locator('#debug-world summary').tap()
    expect(page.locator('#debug-world table td[data-state]')).to_have_count(49)
    expect(page.locator('#debug-world table [data-focus]')).to_have_count(1)
    check_panel_fit(page)
    page.locator('#debug-world summary').tap()
    page.locator('#debug-render summary').tap()
    expect(page.locator('#debug-render')).to_contain_text('640 \u00d7 480')
    toggle = page.locator('#debug-toggle')
    toggle.tap()
    check_debug_open(page, False)
    inspect = pause_for_view(page, touch=True)
    expect(inspect).to_have_value('clay')
    inspect.select_option('sockets')
    page.locator('#resume').tap()
    session(page, 'playing')
    check_view(page, 'sockets')


def check_live_sample(page, data, mode):
    assert (data['version'], data['seed'], data['view']) == (1, 'lantern-court', mode), data
    pose, model, world, render = (data[key] for key in ('pose', 'model', 'world', 'render'))
    assert all(isfinite(pose[key]) for key in ('x', 'y', 'z', 'yaw', 'pitch')), pose
    viewport = page.locator('#city').evaluate('c => [c.width, c.height]')
    assert render['viewport'] == viewport and render['frame'] > 0, render
    uses_light = mode == 'direct'
    assert render['path'] == ('lighting' if uses_light else 'geometry'), render
    assert render['passes'] == (['primary', 'lighting', 'resolve', 'present'] if uses_light
                                else ['primary', 'present']), render
    assert render['halfLight'] == ([(size + 1) // 2 for size in viewport] if uses_light else None), render
    assert not any(render[key] for key in ('jitter', 'bloom', 'adaptive', 'history')), render
    assert model['pixel'] == [size // 2 for size in viewport], model
    assert model['termination'] in {'hit', 'unloaded', 'range', 'budget'}, model
    assert 0 < model['steps'] <= render['budget'] and 0 <= model['travel'] <= render['range'], model
    stream, grid = world['stream'], world['slice']
    assert stream['resident'] > 0 and stream['failed'] == 0, stream
    assert grid['side'] == 7 and len(grid['cells']) == 49, grid
    assert grid['cells'][24] == 'resident', grid
    if model['termination'] == 'hit':
        assert isfinite(model['distance']) and model['distance'] > 0, model
        assert len(model['point']) == 3 and all(isfinite(value) for value in model['point']), model
        radius_squared = sum((point - pose[axis]) ** 2 for point, axis in zip(model['point'], 'xyz'))
        assert abs(radius_squared ** .5 - model['distance']) < .005, model
        normal = model['normal']
        assert len(normal) == 3 and abs(sum(value ** 2 for value in normal) - 1) < .02, model
        assert 0 <= model['part']['slot'] < model['module']['partCount'], model
        assert model['part']['kind'] in {'box', 'cylinder', 'repeat', 'chamfer', 'frame', 'flight', 'handrail', 'gable',
                                         'roof', 'turned', 'difference', 'blend'}, model
        assert all(isfinite(value) for value in model['samples']['albedo']), model
        assert world['page']['state'] == 'resident' and world['cell']['position'] == model['cell'], world
        assert len(world['cell']['neighbors']) == 6, world['cell']
        if world['matchesSample']:
            assert world['cell']['word'] == model['module']['word'], world['cell']
    else:
        assert all(model[key] is None for key in ('part', 'module', 'samples', 'point', 'normal', 'distance')), model
        if model['termination'] == 'unloaded':
            assert world['cell']['position'] == model['cell'], world
            if world['matchesSample']:
                assert world['cell']['word'] is None, world['cell']
        else:
            assert world['cell'] is None and world['page']['position'] == stream['center'], world


def canvas_patch(page):
    from PIL import Image

    box = page.locator('#city').bounding_box()
    assert box and min(box['width'], box['height']) >= 96, box
    clip = {'x': int(box['x'] + box['width'] / 2) - 36, 'y': int(box['y'] + box['height'] / 2) - 36,
            'width': 72, 'height': 72}
    # Exclude UI pixels (including the reticle) from the render-path comparison.
    png = page.screenshot(clip=clip, style='#state-hud { opacity: 0 !important }', timeout=LIVE_TIMEOUT)
    with Image.open(BytesIO(png)) as image:
        return image.convert('RGB')


def check_live_session(page, root):
    from PIL import ImageChops, ImageStat

    open_entry(page, root, debug=True)
    assert page.evaluate('async () => !!(await navigator.gpu?.requestAdapter())'), 'WebGPU adapter unavailable'
    preview(page, timeout=LIVE_TIMEOUT)
    page.locator('#enter').click()
    session(page, 'playing', timeout=LIVE_TIMEOUT)
    check_controls(page)
    check_debug_open(page, True)
    check_panel_fit(page)

    # Aim down at the entrance bridge, without moving the observer or using native lock.
    canvas = page.locator('#city')
    canvas.press('g')
    check_debug_open(page, False)
    box = canvas.bounding_box()
    x, y = box['x'] + box['width'] * .45, box['y']
    page.mouse.move(x, y + box['height'] * .35)
    page.mouse.down()
    try:
        page.mouse.move(x, y + box['height'] * .92)
    finally:
        page.mouse.up()
    canvas.press('g')
    check_debug_open(page, True)

    pose = None
    hits, patches = [], {}
    for mode in ('normals', 'parts', 'density', 'steps', 'ray-end', 'direct'):
        page.evaluate("view => { globalThis.castlePresentation = {view, state:'armed'}; }", mode)
        pause_for_view(page).select_option(mode)
        page.locator('#resume').click()
        session(page, 'playing')
        check_view(page, mode)
        page.wait_for_function("() => ['ready', 'failed'].includes(castlePresentation.state)", timeout=LIVE_TIMEOUT)
        assert page.evaluate('castlePresentation.state') == 'ready', f'{mode} presentation failed'
        if page.locator('#debug-panel').is_hidden():
            canvas.press('g')
        page.locator('#debug-sample').click()
        data = copy_debug(page, timeout=LIVE_TIMEOUT)
        check_live_sample(page, data, mode)
        if pose is None:
            pose = data['pose']
            assert pose['pitch'] < -.5, pose
        else:
            assert data['pose'] == pose, f'{mode} moved the camera: {pose} -> {data["pose"]}'
        patches[mode] = canvas_patch(page)
        if data['model']['termination'] == 'hit':
            hits.append(mode)

    # Miss-only pixels can be the same background in model/world/light views;
    # stepping work and termination explicitly visualize misses as well as hits.
    miss_views = ('normals', 'steps', 'ray-end')
    distinct = (*miss_views, *(mode for mode in hits if mode not in miss_views))
    differences = {f'{a}/{b}': round(max(ImageStat.Stat(ImageChops.difference(patches[a], patches[b])).mean), 1)
                   for a, b in combinations(distinct, 2)}
    assert min(differences.values()) > 4, differences
    print(f'WebGPU crosshair hits: {", ".join(hits) or "none"}; minimum pairwise patch difference: '
          f'{min(differences.values())} / 255 ({len(differences)} pairs)', flush=True)


def check_short_landscape(page, root):
    for language in ('en', 'zh-CN'):
        open_entry(page, root, language=language)
        page.wait_for_function('() => castleSmoke.length === 1')
        page.evaluate('castleSmoke[0].ready()')
        preview(page)
        title = page.locator('#title-screen')
        notes = page.locator('[data-project-notes="infinite-castle"]')
        companion = notes.locator('[data-companion-article]')
        assert title.bounding_box()['height'] > page.viewport_size['height'], language
        expect(companion).to_be_visible()
        companion.scroll_into_view_if_needed()
        assert page.evaluate('scrollY > 0'), language
        page.locator('#enter').tap()
        session(page, 'playing')
        expect(title).to_be_hidden()
        assert page.evaluate('document.documentElement.scrollHeight === innerHeight && scrollY === 0'), language
        expect(notes).to_be_hidden()
        jump = page.locator('#jump')
        expect(jump).to_be_in_viewport(ratio=1)
        jump.tap()
        pause_for_view(page, touch=True)
        assert page.evaluate('document.documentElement.scrollHeight === innerHeight && scrollY === 0'), language
        expect(notes).to_be_hidden()
        page.locator('#return-title').tap()
        session(page, 'title')
        expect(title).to_be_visible()
        assert title.bounding_box()['height'] > page.viewport_size['height'], language
        expect(page.locator('#enter')).to_be_focused()
        companion.focus()
        expect(companion).to_be_focused()
        expect(companion).to_be_in_viewport()


def check_copy_unavailable(page, root):
    blocked = []

    def block(route):
        blocked.append(route.request.url)
        route.abort()

    page.route(re.compile(r'/' + re.escape(COPY_HELPER) + r'\?v='), block)
    open_entry(page, root, debug=True)
    page.wait_for_function('globalThis.castleSmoke?.length === 1')
    page.evaluate('castleSmoke[0].ready()')
    preview(page)
    page.locator('#enter').click()
    session(page, 'playing')
    page.locator('#debug-sample').press('Enter')
    copy = page.locator('#debug-copy')
    expect(copy).to_be_enabled()
    copy.press('Enter')
    field = page.locator('#debug-report')
    expect(field).to_be_visible()
    expect(field).to_be_focused()
    assert json.loads(field.input_value())['seed'] == 'lantern-court'
    assert len(blocked) == 1 and not page.evaluate('castleCopyCalls.length'), blocked
    session(page, 'playing')


def run_page(browser, root, check, *, live=False, **settings):
    context = browser.new_context(service_workers='block', reduced_motion='reduce', **settings)
    context.add_init_script(CURSOR_AND_CLIPBOARD_GUARD + (PRESENTATION_PROBE if live else ''))
    context.route('**/site-locale', lambda route: route.fulfill(json={'language': 'en'}))
    if not live:
        context.route(re.compile(re.escape(root + 'sdf-game.js') + r'\?v=[0-9a-f]{12}$'), lambda route: route.fulfill(
            body=CONTROLLED_ENGINE, content_type='text/javascript'))
    page = context.new_page()
    diagnostics = []
    page.on('console', lambda message: diagnostics.append(message.text)
            if message.type in {'warning', 'error'} else None)
    requests, failures = guard_requests(page, root)
    try:
        check(page, root)
        check_requests(page, requests, failures)
    except Exception as error:
        error.add_note(f'{check.__name__} ({page.url})')
        if diagnostics:
            error.add_note('Browser diagnostics:\n' + '\n'.join(diagnostics))
        raise
    finally:
        context.close()


def check_capture_cache(browser, root):
    with browser.new_context(service_workers='block', viewport={'width': 560, 'height': 420}) as context:
        context.add_init_script(CURSOR_AND_CLIPBOARD_GUARD)
        context.route('**/site-locale', lambda route: route.fulfill(json={'language': 'en'}))
        page = context.new_page()
        requests = []
        page.on('request', lambda request: requests.append(request.url))
        # Unversioned URLs may have unrelated old bytes in an HTTP cache. The
        # page must bypass all three, even when it opens capture later.
        for path in (root + 'sdf-game.js', root + 'capture-frame.js',
                     root.removesuffix('infinite-castle/') + 'shared/frame-capture.mjs'):
            context.route(re.compile(re.escape(path) + '$'), lambda route: route.fulfill(
                body="throw Error('Stale unversioned capture module');", content_type='application/javascript'))
        page.goto(root + 'zh/?seed=lantern-court&no-pointer-lock=1&capture=1', wait_until='domcontentloaded')
        expect(page.locator('html')).to_have_attribute('lang', 'zh-CN')
        entry = page.locator('script[type=module][src*="/infinite-castle/app.js"]').evaluate('script => script.src')
        engine, capture, shared = check_capture_imports(page, root, entry)
        page.wait_for_function('Boolean(window.castleCapture)', timeout=LIVE_TIMEOUT)
        page.evaluate('castleCapture.ready()')
        assert engine in requests and capture not in requests and shared not in requests, requests
        result = page.evaluate('''async () => {
          const frames = [];
          const manifest = await castleCapture.capture({width: 65, height: 37, modes: ['clay']}, async (frame, png) => {
            frames.push([frame.filename, png.type, Array.from(new Uint8Array(await png.slice(0, 8).arrayBuffer()))]);
          });
          return {manifest, frames};
        }''')
        assert result['manifest']['viewport'] == [65, 37] and result['manifest']['runtime'] == urlsplit(entry).query.removeprefix('v=')
        assert result['frames'] == [['clay.png', 'image/png', [137, 80, 78, 71, 13, 10, 26, 10]]]
        for url in (engine, capture, shared):
            assert requests.count(url) == 1 and url.split('?')[0] not in requests, requests
        assert not any(COPY_HELPER in url for url in requests), requests
        assert page.evaluate('document.pointerLockElement === null && castleLockCalls === 0')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base', help='base URL of a built site (include baseurl if set)')
    parser.add_argument('--channel', default='chromium', choices=['chromium', 'chrome', 'msedge'])
    parser.add_argument('--live', action='store_true', help='check WebGPU diagnostics and canvas pixels (requires Pillow)')
    args = parser.parse_args()
    root = args.base.rstrip('/') + '/games/infinite-castle/'
    flags = ['--enable-unsafe-webgpu'] if args.live else []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=args.channel, headless=True, args=flags)
        if args.live:
            # A small backing buffer keeps this smoke practical on software adapters.
            run_page(browser, root, check_live_session, live=True, viewport={'width': 560, 'height': 420})
            check_capture_cache(browser, root)
        else:
            run_page(browser, root, check_controlled_session, viewport={'width': 1000, 'height': 720})
            run_page(browser, root, check_copy_unavailable, viewport={'width': 1000, 'height': 720})
            run_page(browser, root, check_mobile, viewport={'width': 390, 'height': 844},
                     is_mobile=True, has_touch=True, device_scale_factor=3)
            run_page(browser, root, check_short_landscape, viewport={'width': 568, 'height': 320},
                     is_mobile=True, has_touch=True, device_scale_factor=2)
        print(f'Infinite Castle {"real WebGPU + pixels" if args.live else "controlled desktop + touch + native module"} '
              f'smoke passed ({args.channel} {browser.version})')
        browser.close()


if __name__ == '__main__':
    main()
