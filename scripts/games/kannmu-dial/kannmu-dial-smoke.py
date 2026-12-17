"""Exercise Kannmu Dial's localized Astro Game routes, interactions and narrow layouts."""
from argparse import ArgumentParser
from contextlib import contextmanager, nullcontext
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright


@contextmanager
def serve(root):
    class Handler(SimpleHTTPRequestHandler):
        extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.mjs': 'text/javascript'}
        def log_message(self, *_):
            pass
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=str(root))) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f'http://127.0.0.1:{server.server_port}'
        finally:
            server.shutdown()
            thread.join()


def exercise(browser, base):
    context = browser.new_context(viewport={'width': 1280, 'height': 850}, reduced_motion='reduce',
                                  permissions=['clipboard-read', 'clipboard-write'])
    context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en');")
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    response = page.goto(base + '/games/kannmu-dial/', wait_until='domcontentloaded')
    assert response and response.ok
    page.locator('#kd-grip').wait_for()
    assert page.locator('#kd-list li').count() == 8
    assert page.locator('#kd-scene option').count() == 18
    assert page.locator('canvas').count() == 1
    initial = page.locator('#kd-list li>span:nth-child(2)').all_text_contents()
    page.locator('#kd-draw').click()
    fresh = page.locator('#kd-list li>span:nth-child(2)').all_text_contents()
    assert len(fresh) == 8 and set(fresh) != set(initial)
    page.locator('#kd-grip').focus()
    page.keyboard.press('ArrowRight')
    page.wait_for_function("document.querySelector('.kd-stage').dataset.phase==='picked'")
    assert page.locator('#kd-result').inner_text() in fresh
    page.locator('#kd-settings').click()
    page.locator('#kd-skin').select_option('graphite')
    page.locator('#kd-mode').select_option('knock')
    page.keyboard.press('Escape')
    before = page.locator('#kd-mute').get_attribute('aria-pressed')
    page.locator('#kd-mute').click()
    assert page.locator('#kd-mute').get_attribute('aria-pressed') != before
    language = page.locator('.site-tools [data-site-language]')
    assert language.count() == 1 and '/zh/' in language.get_attribute('href')
    language.click()
    page.wait_for_url('**/games/kannmu-dial/zh/')
    assert page.locator('html').get_attribute('lang') == 'zh-CN'
    expect(page.locator('#kd-list li')).to_have_count(8)
    for width in (320, 390, 680, 900, 1280):
        page.set_viewport_size({'width': width, 'height': 800})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), width
    page.locator('#kd-editor').click()
    page.locator('#kd-paste').fill('山间散步')
    expect(page.locator('#kd-apply')).to_be_disabled()
    page.locator('#kd-paste').fill('山间散步\n图书馆\n摄影')
    page.locator('#kd-apply').click()
    choices = ['山间散步', '图书馆', '摄影']
    expect(page.locator('#kd-list li > span:nth-child(2)')).to_have_text(choices)
    page.locator('#kd-settings').click()
    odds = page.locator('#kd-list .kd-odds').first
    original_odds = odds.inner_text()
    page.locator('#kd-weights').click()
    page.locator('#kd-list button[data-step="1"]').first.click()
    expect(odds).not_to_have_text(original_odds)
    page.locator('#kd-weights').click()

    page.locator('#kd-save').click()
    page.locator('#kd-name').fill('周末计划')
    page.locator('#kd-store').click()
    expect(page.locator('#kd-store-msg')).to_contain_text('周末计划')
    page.locator('#kd-shelf [data-load]').click()
    expect(page.locator('#kd-archive')).not_to_be_visible()
    expect(page.locator('#kd-list li > span:nth-child(2)')).to_have_text(choices)
    page.locator('#kd-settings').click()
    page.locator('#kd-share').click()
    expect(page.locator('#kd-copy-status')).to_have_attribute('data-copy-state', 'copied')
    shared = page.evaluate('navigator.clipboard.readText()')
    assert urlsplit(shared).fragment.startswith('dial=')

    page.wait_for_function("navigator.serviceWorker.controller?.scriptURL.endsWith('/games/kannmu-dial/sw.js')")
    cdp = context.new_cdp_session(page)
    cdp.send('Network.clearBrowserCache')
    page.close()
    context.set_offline(True)
    failures = []
    page = context.new_page()
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('requestfailed', lambda request: failures.append((request.url, request.failure)))
    response = page.goto(shared, wait_until='load')
    assert response and response.ok and response.from_service_worker
    page.locator('h1 img.catalog-illustration').evaluate('image => image.decode()')
    expect(page.locator('#kd-list li > span:nth-child(2)')).to_have_text(choices)
    page.locator('#kd-grip').press('ArrowRight')
    expect(page.locator('.kd-stage')).to_have_attribute('data-phase', 'picked')
    assert page.locator('#kd-result').inner_text() in choices

    page.locator('.site-tools [data-site-language]').click()
    page.wait_for_url(lambda url: urlsplit(url).path == '/games/kannmu-dial/')
    assert urlsplit(page.url).fragment == urlsplit(shared).fragment
    expect(page.locator('html')).to_have_attribute('lang', 'en')
    expect(page.locator('#kd-list li > span:nth-child(2)')).to_have_text(choices)
    page.locator('#searchOpen').click()
    page.locator('#search-input').fill('CalcFlow')
    expect(page.locator('#search-results a[href*="/tools/calcflow/"]').first).to_be_visible()
    page.keyboard.press('Escape')
    expect(page.locator('#searchPage')).not_to_be_visible()
    assert not [(url, why) for url, why in failures if why != 'net::ERR_ABORTED'], failures
    assert not errors, errors
    context.close()
    print('Kannmu Dial: bilingual layout (320–1280 px), keyboard spin, edit, weights, save, share, offline reopen, language switch and search passed.')


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('site', help='Astro build output directory or the base URL of a deployed site')
    parser.add_argument('--chromium', help='Optional Chromium executable path')
    args = parser.parse_args()
    if args.site.startswith(('http://', 'https://')):
        server = nullcontext(args.site.rstrip('/'))
    else:
        root = Path(args.site).resolve(strict=True)
        for route in ('games/kannmu-dial/index.html', 'games/kannmu-dial/zh/index.html'):
            if not (root / route).is_file():
                parser.error(f'Expected both rendered Game routes; missing {route}')
        server = serve(root)
    with sync_playwright() as pw, server as base:
        browser = pw.chromium.launch(headless=True, executable_path=args.chromium)
        try:
            exercise(browser, base)
        finally:
            browser.close()


if __name__ == '__main__':
    main()
