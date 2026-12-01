"""Smoke-test Infinite Castle rendering, input handoff and compact layouts."""
import argparse
from io import BytesIO
from statistics import pstdev

from PIL import Image
from playwright.sync_api import expect, sync_playwright


def frame_stats(page):
    image = Image.open(BytesIO(page.locator('#city').screenshot())).convert('RGB')
    w, h = image.size
    crop = image.crop((w // 8, h // 5, w * 7 // 8, h * 4 // 5)).convert('L')
    values = list(crop.getdata())
    return image.size, round(pstdev(values), 2)


def new_context(browser, **options):
    context = browser.new_context(service_workers='block', **options)
    context.route('**/site-locale', lambda route: route.fulfill(json={'language': 'en'}))
    context.add_init_script('''
      Object.defineProperty(Element.prototype, 'requestPointerLock', {value() {
        window.testPointerLockRequests = (window.testPointerLockRequests ?? 0) + 1;
        return Promise.reject(new DOMException('Blocked by smoke test', 'NotAllowedError'));
      }});
    ''')
    return context


def check_page(page, errors):
    page.on('pageerror', lambda error: errors.append(f'pageerror: {error}'))
    page.on('response', lambda response: errors.append(f'http {response.status}: {response.url}')
            if response.status >= 400 else None)
    page.on('console', lambda message: errors.append(f'console: {message.text}')
            if message.type == 'error' else None)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base', help='base URL of a built site')
    args = parser.parse_args()
    base = args.base.rstrip('/')
    errors, workers = [], []

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        desktop = new_context(browser, viewport={'width': 1100, 'height': 700}, device_scale_factor=1)
        page = desktop.new_page()
        check_page(page, errors)
        page.on('worker', lambda worker: workers.append(worker.url))
        page.goto(f'{base}/games/infinite-castle/?seed=lantern-court', wait_until='domcontentloaded')
        expect(page.locator('#castle')).to_have_attribute('data-preview', 'true', timeout=60000)
        expect(page.locator('#enter')).to_be_enabled()
        title_size, title_contrast = frame_stats(page)
        assert title_contrast > 6, (title_size, title_contrast)
        assert page.evaluate('document.pointerLockElement === null && !window.testPointerLockRequests')

        page.locator('#enter').click()
        expect(page.locator('#castle')).to_have_attribute('data-session', 'playing', timeout=60000)
        playing_size, playing_contrast = frame_stats(page)
        assert playing_contrast > 6, (playing_size, playing_contrast)
        assert page.evaluate('document.pointerLockElement === null && !window.testPointerLockRequests')
        page.locator('#pause').click()
        expect(page.locator('#pause-menu')).to_have_attribute('open', '', timeout=5000)
        page.locator('#resume').click()
        expect(page.locator('#castle')).to_have_attribute('data-session', 'playing', timeout=5000)

        page.set_viewport_size({'width': 900, 'height': 600})
        page.wait_for_function('''([w, h]) => {
          const canvas = document.querySelector('#city');
          return canvas.width > 0 && canvas.height > 0 && canvas.clientWidth === w && canvas.clientHeight === h;
        }''', arg=[900, 600], timeout=10000)
        resized_size, resized_contrast = frame_stats(page)
        assert resized_contrast > 6, (resized_size, resized_contrast)
        assert any('/games/infinite-castle/district.worker.min.js' in url for url in workers), workers
        desktop.close()

        mobile = new_context(browser, viewport={'width': 430, 'height': 900}, is_mobile=True,
                             has_touch=True, device_scale_factor=2, reduced_motion='reduce')
        page = mobile.new_page()
        check_page(page, errors)
        page.goto(f'{base}/games/infinite-castle/zh/?seed=ember-well', wait_until='domcontentloaded')
        expect(page.locator('#castle')).to_have_attribute('data-preview', 'true', timeout=60000)
        page.locator('#enter').tap()
        expect(page.locator('#castle')).to_have_attribute('data-session', 'playing', timeout=60000)
        mobile_size, mobile_contrast = frame_stats(page)
        assert mobile_contrast > 5, (mobile_size, mobile_contrast)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        mobile.close()
        browser.close()

    assert not errors, errors
    print('Infinite Castle browser smoke passed')
    print({'desktop_title': (title_size, title_contrast), 'desktop_playing': (playing_size, playing_contrast),
           'desktop_resized': (resized_size, resized_contrast), 'mobile': (mobile_size, mobile_contrast)})


if __name__ == '__main__':
    main()
