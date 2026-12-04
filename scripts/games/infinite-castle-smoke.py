"""Check the built Infinite Castle module entry and browser session, without pixel assertions."""

import argparse
import re
from urllib.parse import parse_qs, urlencode, urlsplit

from playwright.sync_api import expect, sync_playwright


# The real app still runs. Delay only the engine factory so that cold Start,<
# cancellation, and errors can be checked even on a runner without WebGPU.
CONTROLLED_ENGINE = """
const calls = globalThis.castleSmoke = [];
export function createGame(canvas, seed, options) {
  return new Promise((resolve, reject) => {
    const call = {
      seed, well: options.wellEntry, rejected: false,
      draws: 0, players: 0, stops: 0, disposals: 0, pauses: [],
    };
    calls.push(call);
    call.fail = () => {
      call.rejected = true;
      reject(new Error('Smoke: failed initialization'));
    };
    call.failDraw = () => { call.throwOnDraw = true; };
    call.lose = () => options.onError(new Error('Smoke: active engine error'));
    call.ready = () => resolve({
      spawn: {x: 0, y: 1, z: 0, yaw: 0, pitch: 0},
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


def open_entry(page, root, *, language='en', seed='lantern-court', well=False):
    suffix = 'zh/' if language != 'en' else ''
    params = {'seed': seed, 'no-pointer-lock': '1'}
    if well:
        params['vista'] = 'well'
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
    assert re.fullmatch(r'[0-9a-f]{12}', parse_qs(urlsplit(entry).query).get('v', [''])[0]), entries


def check_guide_link(page, url, seed):
    actual = urlsplit(page.locator('#manual').evaluate('(link) => link.href'))
    assert actual.path == urlsplit(url).path, actual
    assert parse_qs(actual.query).get('seed') == [seed], actual


def guard_requests(page, root):
    requests, failures = set(), []
    local = urlsplit(root).netloc
    page.on('pageerror', lambda error: failures.append(f'pageerror: {error}'))
    page.on('response', lambda response: requests.add(response.url) if response.url.startswith(root) else None)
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
    assert not failures, '\n'.join(failures)
    assert page.evaluate('document.pointerLockElement === null && castleLockCalls === 0')


def check_controls(page):
    expect(page.locator('#title-screen')).to_be_hidden()
    page.locator('#toggle-mode').click()
    expect(page.locator('#castle')).to_have_attribute('data-mode', 'fly')
    page.locator('#pause').click()
    session(page, 'paused')
    expect(page.locator('#pause-menu')).to_have_attribute('open', '')
    inspect = page.get_by_role('combobox', name='Render view')
    expect(inspect).to_have_value('lit')
    assert inspect.locator('option').evaluate_all('(options) => options.map(option => option.value)') == [
        'lit', 'clay', 'zebra', 'normals', 'cells', 'depth',
    ]
    inspect.press('ArrowDown')
    expect(inspect).to_have_value('clay')
    for mode in ['zebra', 'normals', 'cells', 'depth']:
        inspect.select_option(mode)
        assert parse_qs(urlsplit(page.url).query)['inspect'] == [mode]
    page.locator('#resume').click()
    session(page, 'playing')
    expect(page.locator('#pause-menu')).not_to_have_attribute('open', '')
    page.locator('#city').press('b')
    assert 'inspect' not in parse_qs(urlsplit(page.url).query)
    page.locator('#city').press('Shift+b')
    assert parse_qs(urlsplit(page.url).query)['inspect'] == ['depth']
    page.locator('#city').press('b')
    assert 'inspect' not in parse_qs(urlsplit(page.url).query)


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
    assert page.evaluate('castleSmoke.length === 2 && castleSmoke[1].players === 1')
    check_controls(page)
    page.locator('#performance summary').click()
    expect(page.locator('#performance code')).to_contain_text(re.compile(r'\bCPU\b'))
    page.locator('#pause').click()
    page.locator('#return-title').click()
    session(page, 'title')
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


def check_live_session(page, root):
    open_entry(page, root)
    assert page.evaluate('async () => !!(await navigator.gpu?.requestAdapter())'), 'WebGPU adapter unavailable'
    preview(page, timeout=90000)
    page.locator('#enter').click()
    session(page, 'playing', timeout=90000)
    check_controls(page)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base', help='base URL of a built site (include baseurl if set)')
    parser.add_argument('--channel', default='chromium', choices=['chromium', 'chrome', 'msedge'])
    parser.add_argument('--live', action='store_true', help='require real WebGPU instead of controlling engine timing')
    args = parser.parse_args()
    root = args.base.rstrip('/') + '/games/infinite-castle/'
    flags = ['--enable-unsafe-webgpu'] if args.live else []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=args.channel, headless=True, args=flags)
        context = browser.new_context(service_workers='block', reduced_motion='reduce')
        context.route('**/site-locale', lambda route: route.fulfill(json={'language': 'en'}))
        context.add_init_script("""globalThis.castleLockCalls = 0;
          Object.defineProperty(Element.prototype, 'requestPointerLock', {value() {
            castleLockCalls++;
            return Promise.reject(new DOMException('Pointer lock blocked in test', 'NotAllowedError'));
          }});
        """)
        if not args.live:
            context.route(re.compile(re.escape(root + 'sdf-game.js') + r'$'), lambda route: route.fulfill(
                body=CONTROLLED_ENGINE, content_type='text/javascript'))
        page = context.new_page()
        diagnostics = []
        page.on('console', lambda message: diagnostics.append(message.text)
                if message.type in {'warning', 'error'} else None)
        requests, failures = guard_requests(page, root)
        try:
            (check_live_session if args.live else check_controlled_session)(page, root)
            check_requests(page, requests, failures)
        except Exception as error:
            if diagnostics:
                error.add_note('Browser diagnostics:\n' + '\n'.join(diagnostics))
            raise
        print(f'Infinite Castle {"real WebGPU" if args.live else "controlled session + native module"} '
              f'smoke passed ({args.channel} {browser.version})')


if __name__ == '__main__':
    main()
