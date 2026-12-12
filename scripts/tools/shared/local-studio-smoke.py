"""Verify a built site's two local-first tools with Playwright/Chromium.
Usage: python -X utf8 -B scripts/tools/shared/local-studio-smoke.py <astro-output>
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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('site', type=Path)
    parser.add_argument('--tools', nargs='+', choices=['skylight','vector'], default=['skylight','vector'])
    opts = parser.parse_args()
    root = opts.site.resolve(strict=True)
    for ext in ('.js', '.mjs'):
        mimetypes.add_type('text/javascript', ext)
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
                # Avoid unrelated AdSense traffic; reject any other external dependency.
                ctx.route('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js*', lambda route: route.fulfill(body=''))
                page = ctx.new_page(); errors = []; external = []; failed = []
                page.on('requestfailed', lambda req: failed.append((req.url, req.failure)) if req.url.startswith(origin + '/') and req.failure != 'net::ERR_ABORTED' else None)
                page.on('pageerror', lambda e: errors.append(str(e)))
                def request(req):
                    if req.url.startswith(('http:', 'https:')) and not req.url.startswith((origin + '/', 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?')):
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
                worker_files = {base + 'sw.js', '/js/offline-document.js'}
                total = sum(gz(p) for p in set(files) | worker_files)
                assert total < {'skylight': 80_000, 'vector': 300_000}[app], (app, total)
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
                    assert page.locator('#siteNav').is_visible()
                    assert page.evaluate("document.fonts.status === 'loaded'")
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
                assert not errors and not external and not failed, (app, errors, external, failed)
                ctx.close()
                ctx = browser.new_context(locale='zh-CN'); page = ctx.new_page(); page.goto(origin + base)
                page.wait_for_url(origin + base + 'zh/'); ctx.close()
                print(json.dumps({'tool': app, 'offline_languages': 2, 'private_app_gzip_bytes': budget,
                                  'bilingual_offline_pack_gzip_bytes': total, 'cold_canvas_attached_ms': boot, 'cold_mounted_ms': ready}))
            browser.close()
    finally:
        server.shutdown(); server.server_close()


if __name__ == '__main__':
    main()
