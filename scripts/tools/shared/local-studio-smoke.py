"""Verify a built site's three local-first tools with Playwright/Chromium.
Usage: python -X utf8 -B scripts/tools/shared/local-studio-smoke.py <jekyll-output>
No live server, account, or public network is needed.
"""
import argparse
import gzip
import json
import mimetypes
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from math import cos, sin, tau
from pathlib import Path
from urllib.parse import unquote
from playwright.sync_api import sync_playwright


class Static(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.server.offline:
            self.send_error(503)
        else:
            try:
                super().do_GET()
            except (ConnectionAbortedError, ConnectionResetError, BrokenPipeError):
                pass  # The browser may cancel a request during an automatic locale change.

    def log_message(self, *_):
        pass


def observe_dial(page):
    page.evaluate('''() => {
        const stage = document.querySelector('.kd-stage'), wheel = document.querySelector('#kd-wheel');
        const phases = [stage.dataset.phase];
        new MutationObserver(records => records.forEach((_, i) => {
            const phase = records[i + 1]?.oldValue ?? stage.dataset.phase;
            if (phase !== phases.at(-1)) phases.push(phase);
        })).observe(stage, {attributeFilter: ['data-phase'], attributeOldValue: true});
        window.dialSample = () => ({angle: parseFloat(wheel.style.transform.slice(7)), phases: [...phases]});
    }''')
    return page.evaluate('dialSample()')


def assert_dial_still(page, expected):
    # Let animation run; an immediate comparison alone would miss delayed movement.
    actual = page.evaluate('''() => new Promise(resolve => {
        let frames = 4;
        function check() { if (--frames) requestAnimationFrame(check); else resolve(dialSample()); }
        requestAnimationFrame(check);
    })''')
    assert actual == expected, (expected, actual)


def rim_arc(box, start, travel):
    x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
    for step in range(9):
        angle = start + travel * step / 8
        yield x + box['width'] * .4 * sin(angle), y - box['height'] * .4 * cos(angle)


def assert_dial_motion(page, start, direction):
    page.wait_for_function('''([start, direction]) => {
        const {angle, phases} = dialSample();
        return phases.at(-1) === 'turn' && (angle - start) * direction > .04;
    }''', arg=[start, direction], timeout=1_500)


def dial_offline(page, lang):
    names = ['Tea', 'Café', '米饭']
    roster = page.locator('#kd-list li > span:nth-child(2)')
    state, result, remove = (page.locator(f'#kd-{key}') for key in ('state', 'result', 'remove'))
    moving, picked, removed = ('转动中', '本次选中', '已移除') if lang == 'zh-CN' else ('In motion', 'Selected', 'Removed')
    grip = page.locator('#kd-grip'); grip.scroll_into_view_if_needed()
    box = grip.bounding_box(); assert box
    arc = list(rim_arc(box, -.8, 1.6))
    page.evaluate('''() => {
        const data = new DataTransfer(); data.setData('text/plain', 'Tea、Café,米饭');
        document.querySelector('#kd-grip').dispatchEvent(new ClipboardEvent('paste', {
            clipboardData: data, bubbles: true, cancelable: true
        }));
    }''')
    assert roster.all_text_contents() == names
    initial = observe_dial(page)
    assert initial['angle'] is not None and initial['phases'] == ['idle']

    page.mouse.click(*arc[0])  # A stationary click on the rim is not a flick.
    assert_dial_still(page, initial)
    page.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
    page.mouse.down()  # A drag starting on the hub must not acquire the rim mid-gesture.
    for point in arc:
        page.mouse.move(*point)
    page.mouse.up()
    assert_dial_still(page, initial)
    assert result.inner_text() == '—' and remove.is_hidden()

    def flick(points):
        page.mouse.move(*points[0]); page.mouse.down()
        for point in points[1:]:
            page.mouse.move(*point)
        page.mouse.up()

    flick(arc)
    assert state.inner_text() == moving and remove.is_hidden()
    assert_dial_motion(page, page.evaluate('dialSample().angle'), 1)
    flick(arc[::-1])  # Grab and reverse the same turn while it is still coasting.
    assert_dial_motion(page, page.evaluate('dialSample().angle'), -1)
    page.wait_for_selector('.kd-stage[data-phase=picked]', timeout=6_000)
    landed, stationary = result.inner_text(), page.evaluate('dialSample()')
    assert stationary['phases'] == ['idle', 'turn', 'picked'], stationary
    assert landed in names and state.inner_text() == picked
    assert roster.all_text_contents() == names

    remove.click()
    assert roster.all_text_contents() == [name for name in names if name != landed]
    assert result.inner_text() == landed and state.inner_text() == removed and remove.is_hidden()
    assert_dial_still(page, {'angle': stationary['angle'], 'phases': ['idle', 'turn', 'picked', 'idle']})


def dial_touch_and_feedback(browser, url):
    # Chromium supplies the touch input; these APIs do not exercise physical hardware.
    with browser.new_context(locale='en-US', has_touch=True, is_mobile=True,
                             viewport={'width': 390, 'height': 844}) as ctx:
        ctx.add_init_script('''(() => {
            const phone = [], rumble = [], strikes = [];
            // Approximate WebKit's stricter gesture gate even though this is Chromium.
            let inTouchEnd = false;
            document.addEventListener('touchend', event => { inTouchEnd = event.isTrusted; }, true);
            window.addEventListener('touchend', () => { inTouchEnd = false; });
            const Context = window.AudioContext;
            window.AudioContext = class extends Context {
                unlocked = false;
                get state() { return this.unlocked ? super.state : 'suspended'; }
                resume() {
                    if (!inTouchEnd) return Promise.reject(new Error('Requires native touchend'));
                    return super.resume().then(() => { this.unlocked = true; });
                }
                createBufferSource() {
                    const source = super.createBufferSource(), start = source.start.bind(source);
                    source.start = (...args) => { strikes.push(this.state); return start(...args); };
                    return source;
                }
            };
            const pad = {index: 0, connected: false, axes: [0], vibrationActuator: {
                playEffect(type, options) { rumble.push([type, options]); return Promise.resolve('complete'); }
            }};
            Object.defineProperties(navigator, {
                getGamepads: {value: () => [pad.connected ? pad : null]},
                vibrate: {value: pattern => { phone.push(pattern); return true; }}
            });
            window.dialFeedback = {phone, rumble, pad, strikes};
        })();''')
        page = ctx.new_page(); errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url); page.bring_to_front()
        grip = page.locator('#kd-grip'); grip.scroll_into_view_if_needed()
        box = grip.bounding_box(); assert box
        observe_dial(page)
        cdp = ctx.new_cdp_session(page)
        for i, (x, y) in enumerate(rim_arc(box, -.8, 1.6)):
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove' if i else 'touchStart',
                                                  'touchPoints': [{'x': x, 'y': y}]})
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        released = page.evaluate('dialSample().angle')
        assert_dial_motion(page, released, 1)
        page.wait_for_function("dialFeedback.strikes.includes('running')", timeout=1_000)
        page.wait_for_selector('.kd-stage[data-phase=picked]', timeout=7_000)
        assert page.evaluate('dialSample().angle') - released > tau, 'the first flick should coast for more than a turn'
        assert page.evaluate('dialFeedback.phone.some(pattern => Array.isArray(pattern) && pattern[0] > 0)')

        page.wait_for_function('document.hasFocus()', timeout=1_500)
        start = page.evaluate('''() => {
            const {pad} = dialFeedback;
            pad.connected = true; pad.axes[0] = -.12;
            window.dispatchEvent(new Event('gamepadconnected'));
            return dialSample();
        }''')
        assert_dial_still(page, start)  # Stick noise near neutral must not start a turn.
        page.evaluate('dialFeedback.pad.axes[0] = -.9')
        assert_dial_motion(page, start['angle'], -1)
        page.evaluate('dialFeedback.pad.axes[0] = 0')
        page.wait_for_selector('.kd-stage[data-phase=picked]', timeout=6_000)
        assert page.evaluate('''dialFeedback.rumble.some(([type, options]) =>
            type === 'dual-rumble' && options.strongMagnitude > 0 && options.duration > 0)''')
        assert not errors, errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('site', type=Path)
    parser.add_argument('--tools', nargs='+', choices=['dial','skylight','vector'], default=['dial','skylight','vector'])
    opts = parser.parse_args()
    root = opts.site.resolve(strict=True)
    mimetypes.add_type('text/javascript', '.mjs')
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Static, directory=str(root)))
    server.offline = False
    threading.Thread(target=server.serve_forever, daemon=True).start()
    origin = f'http://127.0.0.1:{server.server_port}'
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
            for app in opts.tools:
                base = f'/tools/kannmu-{app}/'
                ctx = browser.new_context(locale='en-US', viewport={'width': 1280, 'height': 820})
                page = ctx.new_page(); errors = []; external = []
                page.on('pageerror', lambda e: errors.append(str(e)))
                def request(req):
                    if req.url.startswith(('http:', 'https:')) and not req.url.startswith(origin + '/'):
                        external.append(req.url)
                page.on('request', request)
                page.add_init_script('''new MutationObserver((_, obs) => {
                    if (document.querySelector('#tool-app canvas')) {
                      performance.mark('studio-canvas-attached'); obs.disconnect();
                    }
                }).observe(document, {subtree:true, childList:true})''')
                page.goto(origin + base); page.wait_for_selector('#tool-app canvas')
                page.wait_for_function('!!navigator.serviceWorker.controller')
                assert page.locator('#tool-status').get_attribute('data-tone') != 'error'
                ready = page.evaluate('(id) => performance.getEntriesByName(`kannmu:kannmu-${id}:ready`)[0].startTime', app)
                boot = page.evaluate("performance.getEntriesByName('studio-canvas-attached')[0].startTime")
                files = page.evaluate('''async () => {
                    const [key] = (await caches.keys()).filter(k => k.startsWith('kannmu-offline:'));
                    return (await (await caches.open(key)).keys()).map(r => new URL(r.url).pathname);
                }''')
                def gz(url):
                    p = root / unquote(url).lstrip('/')
                    if p.is_dir(): p /= 'index.html'
                    return len(gzip.compress(p.read_bytes(), compresslevel=9, mtime=0))
                budget = sum(gz(p) for p in set(files) if '/app/' in p)
                total = sum(gz(p) for p in set(files) | {base + 'sw.js'})
                assert total < {'dial': 60_000, 'skylight': 80_000, 'vector': 300_000}[app], (app, total)
                # Drop the HTTP cache and block the server as well as the browser's network.
                cdp = ctx.new_cdp_session(page); cdp.send('Network.clearBrowserCache')
                ctx.set_offline(True); server.offline = True
                for suffix, lang in [('zh/', 'zh-CN'), ('', 'en')]:
                    response = page.goto(origin + base + suffix)
                    assert response and response.from_service_worker, (suffix, response)
                    page.wait_for_selector('#tool-app canvas'); assert page.locator('html').get_attribute('lang') == lang
                    assert page.locator('#tool-status').get_attribute('data-tone') != 'error'
                    page.wait_for_function("(id) => performance.getEntriesByName(`kannmu:kannmu-${id}:ready`).length > 0", arg=app)
                    assert page.locator('link[rel=manifest]').count() == 1
                    if app == 'dial':
                        dial_offline(page, lang)
                    if app == 'vector':
                        if suffix:
                            page.locator('[data-cmd="tool:rect"]').click()
                            cv = page.locator('.kv-overlay'); cv.scroll_into_view_if_needed(); rect = cv.bounding_box()
                            x, y = rect['x'] + rect['width']*.52, rect['y'] + rect['height']*.52
                            page.mouse.move(x, y); page.mouse.down(); page.mouse.move(x+72, y+54, steps=5); page.mouse.up()
                            page.wait_for_function("document.querySelector('.kv-save')?.textContent.includes('已存本机')")
                            assert page.evaluate('''async () => {const r = indexedDB.open('kannmu-vector-studio',1);
                                const db = await new Promise(resolve=>r.onsuccess=()=>resolve(r.result));
                                const q=db.transaction('documents').objectStore('documents').get('current');
                                const doc=await new Promise(resolve=>q.onsuccess=()=>resolve(q.result));db.close();
                                return doc?.layers?.some(l=>l.objects.some(o=>o.type==='rect'));}''')
                        else:
                            page.wait_for_function("document.querySelector('.kv-tree')?.textContent.includes('矩形')")
                server.offline = False
                assert not errors and not external, (app, errors, external)
                ctx.close()
                if app == 'dial':
                    dial_touch_and_feedback(browser, origin + base)
                ctx = browser.new_context(locale='zh-CN'); page = ctx.new_page(); page.goto(origin + base)
                page.wait_for_url(origin + base + 'zh/'); ctx.close()
                print(json.dumps({'tool': app, 'offline_languages': 2, 'private_app_gzip_bytes': budget,
                                  'bilingual_offline_pack_gzip_bytes': total, 'cold_canvas_attached_ms': boot, 'cold_mounted_ms': ready}))
            browser.close()
    finally:
        server.shutdown(); server.server_close()


if __name__ == '__main__':
    main()
