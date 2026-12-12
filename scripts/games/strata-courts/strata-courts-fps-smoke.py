"""Verify the published Strata Courts entry point, layouts, and controls in Chromium."""
import argparse
from importlib import import_module
from io import BytesIO
from pathlib import Path
from re import fullmatch
from urllib.parse import urljoin, urlsplit

from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import expect, sync_playwright


MODULES = {'app.min.js', 'city-render.min.js', 'district.worker.min.js'}


def verify_runtime(route, requests):
    runtime = []
    for url in requests:
        if not url.startswith(route):
            continue
        parts = urlsplit(url[len(route):])
        name = parts.path
        assert not name.startswith('assets/') and name != 'cover.webp', url
        if name.endswith(('.js', '.mjs', '.wgsl')):
            assert name in MODULES, url
            runtime.append(parts)
    assert {parts.path for parts in runtime} & MODULES == MODULES, runtime
    versions = {parts.query for parts in runtime}
    assert len(versions) == 1 and fullmatch(r'v=[0-9a-f]{12}', next(iter(versions))), runtime


def scene(page):
    box = page.locator('#city').bounding_box()
    assert box and box['width'] > 0 and box['height'] > 0
    image = Image.open(BytesIO(page.screenshot(clip=box, style='#siteHeader,.hud { visibility: hidden !important; }'))).convert('RGB')
    assert ImageStat.Stat(image.convert('L')).stddev[0] > 3, 'The scene is blank'
    return image


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base')
    parser.add_argument('--chromium')
    parser.add_argument('--shots', type=Path)
    args = parser.parse_args()
    smoke = import_module('strata-courts-smoke')
    route = urljoin(args.base.rstrip('/') + '/', 'games/strata-courts/')
    errors = []
    with sync_playwright() as pw:
        browser = smoke.launch_chromium(pw, args.chromium)
        desktop = smoke.guarded_context(browser, viewport={'width': 1000, 'height': 650}, reduced_motion='reduce')
        mobile = smoke.guarded_context(browser, viewport={'width': 393, 'height': 852}, is_mobile=True,
                                       has_touch=True, device_scale_factor=3, reduced_motion='reduce')
        for context, touch in ((desktop, False), (mobile, True)):
            context.route('**/site-locale', lambda req: req.fulfill(json={'language': 'en'}))
            page = context.new_page()
            smoke.watch_errors(page, errors)
            requests = []
            context.on('request', lambda request: requests.append(request.url))
            page.on('worker', lambda worker: requests.append(worker.url))
            entry = smoke.safe_url(route, seed='sun-court')
            if not touch:
                page.goto(smoke.safe_url(urljoin(route, '../')))
                game_link = page.locator('#game-strata-courts a.toolbox-open')
                assert game_link.evaluate('a => a.href') == route
                game_link.evaluate('(a, safe) => { a.href = safe; }', entry)
                smoke.assert_guards(page)
                game_link.click()
                expect(page).to_have_url(entry)
            else:
                page.goto(entry)
            stage = page.locator('#game')
            expect(stage).to_have_attribute('data-state', 'ready', timeout=60000)
            expect(stage).to_have_attribute('data-session', 'title')
            expect(page.locator('#game-name')).to_have_text('Strata Courts')
            page.wait_for_function("performance.getEntriesByName('strata-courts-first-gpu-frame').length > 0")
            button = page.locator('#start-game')
            (button.tap if touch else button.click)()
            expect(stage).to_have_attribute('data-session', 'playing')
            expect(page.locator('#city')).to_be_focused()
            expect(page.locator('#render-perf')).to_be_hidden()
            expect(page.locator('#render-modules')).to_have_count(1)
            expect(page.locator('#stage-atlas')).to_be_hidden()
            expect(page.locator('.reticle, #reset-position, #return-menu')).to_have_count(0)
            image = scene(page)
            # The gameplay canvas is neutral. Only diagnostic palettes use hue.
            r, g, b = image.split()
            assert not ImageChops.difference(r, g).getbbox() and not ImageChops.difference(b, g).getbbox(), image.getextrema()
            dims = page.locator('#city').evaluate('c => [c.width, c.height, c.clientWidth, c.clientHeight]')
            if touch:
                assert max(dims[:2]) <= 1024 and dims[0] / dims[2] <= 1.25, dims
                expect(page.locator('#pause-game')).to_have_css('opacity', '1')
                page.locator('#pause-game').tap()
            else:
                page.keyboard.press('m')
                expect(page.locator('#stage-atlas')).to_be_hidden()
                page.keyboard.press('Escape')
            expect(page.locator('#pause-menu')).to_be_visible()
            expect(page.locator('#inspect-sdf')).to_have_role('combobox')
            expect(page.locator('#inspect-sdf')).to_have_value('lit')
            smoke.check_modes(page)
            expect(page.locator('#resume-game')).to_be_focused()
            expect(stage).to_have_attribute('data-session', 'paused')
            assert urlsplit(page.locator('#manual').evaluate('a=>a.href')) == urlsplit(
                smoke.safe_url(urljoin(route, 'guide/'), seed='sun-court'))
            page.locator('#resume-game').click()
            expect(stage).to_have_attribute('data-session', 'playing')
            path = ('mobile' if touch else 'desktop') + '.png'
            if args.shots:
                args.shots.mkdir(parents=True, exist_ok=True)
                page.screenshot(path=args.shots / path)
            verify_runtime(route, requests)
            smoke.assert_guards(page)
            print(f'{path[:-4]} canvas {dims[0]}×{dims[1]}, title-to-play, pause and versioned runtime verified', flush=True)
            page.close()
        browser.close()
    assert not errors, errors


if __name__ == '__main__':
    main()
