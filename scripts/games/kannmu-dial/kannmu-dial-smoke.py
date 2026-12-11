"""Exercise Kannmu Dial's localized Astro Game routes, interactions and narrow layouts."""
from argparse import ArgumentParser
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright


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
    context = browser.new_context(viewport={'width': 1280, 'height': 850}, reduced_motion='reduce')
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    response = page.goto(base + '/games/kannmu-dial/', wait_until='load')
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
    assert page.locator('#kd-list li').count() == 8
    for width in (320, 390, 680, 900, 1280):
        page.set_viewport_size({'width': width, 'height': 800})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), width
    assert not errors, errors
    context.close()
    return {'routes': ['/games/kannmu-dial/', '/games/kannmu-dial/zh/'], 'choices': 8, 'widths': [320, 390, 680, 900, 1280], 'errors': errors}


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path, help='Astro build output directory')
    parser.add_argument('--chromium', help='Optional Chromium executable path')
    args = parser.parse_args()
    root = args.directory.resolve(strict=True)
    for route in ('games/kannmu-dial/index.html', 'games/kannmu-dial/zh/index.html'):
        if not (root / route).is_file():
            parser.error(f'Expected both rendered Game routes; missing {route}')
    with sync_playwright() as pw, serve(root) as base:
        browser = pw.chromium.launch(headless=True, executable_path=args.chromium)
        try:
            print(exercise(browser, base))
        finally:
            browser.close()


if __name__ == '__main__':
    main()
