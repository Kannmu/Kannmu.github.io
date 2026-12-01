"""Check the built Strata Courts experience in Chromium."""
import argparse
from io import BytesIO
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from PIL import Image, ImageStat, ImageChops
from playwright.sync_api import expect, sync_playwright


def ready(page):
    expect(page.locator('#game')).to_have_attribute('data-state', 'ready', timeout=45000)


def pixels(page):
    image = Image.open(BytesIO(page.locator('#city').screenshot())).convert('L')
    w, h = image.size
    middle = image.crop((w // 8, h // 6, w * 7 // 8, h * 4 // 5)).resize((100, 72))
    assert ImageStat.Stat(middle).stddev[0] > 9, 'The rendered city has too little contrast'
    return middle


def different(before, after, threshold=4):
    assert ImageStat.Stat(ImageChops.difference(before, after)).mean[0] > threshold, 'The camera did not visibly move'


def fits(page):
    assert page.evaluate('''() => {
      const bounds = selector => document.querySelector(selector).getBoundingClientRect();
      const dock = bounds('.dock'), atlas = bounds('.atlas'), bar = bounds('.topbar');
      return document.documentElement.scrollWidth === innerWidth && dock.right <= atlas.left + 1 &&
        atlas.bottom <= innerHeight && bar.bottom <= Math.min(dock.top, atlas.top);
    }'''), 'City controls overlap or extend outside the viewport'

def spatial_views(page, route, shot):
    # Instrument the live entry only in this test context. Production has no teleport API.
    def instrument(request):
        response = request.fetch()
        request.fulfill(response=response, body=response.text() + '''
          window.review = {
            place(x, y, z, yaw, pitch) {
              const point = land.landing(x, z, y * LEVEL + .1);
              if (!point || Math.abs(point.y - EYE - y * LEVEL) > .3) return false;
              explorer.place({ ...point, yaw, pitch, fly: false });
              mode(); canvas.focus({ preventScroll: true }); wake();
              return true;
            },
            loaded(x, z) { return land.at(x, z)?.detail === true; },
            x() { return explorer.x; },
            report() {
              return { districts: land.chunks.size,
                detail: [...land.chunks.values()].filter(c => c.detail).length,
                draws: view.renderer.info.render.calls, triangles: view.renderer.info.render.triangles };
            }
          };
        ''')

    page.route('**/games/foldlight/app.js', instrument)
    page.goto(route + '?seed=sun-court')
    ready(page)
    page.wait_for_function('review.loaded(-4, 12) && review.loaded(4, 12) && review.loaded(-36, 28)')

    assert page.evaluate('review.place(-36, -2, 27, Math.PI, .06)'), 'No standing surface in the vault'
    page.mouse.click(800, 450)
    expect(page.locator('#altitude')).to_have_text('Below street 2')
    expect(page.locator('#map-layer option').first).to_have_text('Auto (B2)')
    vault = pixels(page)
    shot(page, 'strata-vault')

    assert page.evaluate('review.place(-4, 2, 12, -Math.PI / 2, -.09)'), 'No standing surface on the high crossing'
    page.mouse.click(800, 450)
    expect(page.locator('#altitude')).to_have_text('Above street 2')
    skybridge = pixels(page)
    different(vault, skybridge, 6)
    shot(page, 'strata-skybridge')
    page.keyboard.down('w')
    try:
        page.wait_for_function('review.x() > 0.5', timeout=12000)
    finally:
        page.keyboard.up('w')
    expect(page.locator('#altitude')).to_have_text('Above street 2')
    shot(page, 'strata-crossing')
    report = page.evaluate('review.report()')
    assert report['districts'] <= 25 and report['detail'] <= 8
    print(f'Live geometry after elevated crossing: {report}')



def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('base')
    args.add_argument('--chromium')
    args.add_argument('--shots', type=Path)
    opts = args.parse_args()
    base = opts.base.rstrip('/')
    route = base + '/games/foldlight/'
    if opts.shots:
        opts.shots.mkdir(parents=True, exist_ok=True)

    def shot(page, name):
        if opts.shots:
            page.screenshot(path=opts.shots / f'{name}.png')

    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=opts.chromium,
                                    args=['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])

        def context(**kwargs):
            ctx = browser.new_context(service_workers='block', **kwargs)
            ctx.route('**/site-locale', lambda req: req.fulfill(json={'language': 'en'}))
            page = ctx.new_page()
            page.on('pageerror', lambda err: errors.append(str(err)))
            page.on('response', lambda r: errors.append(f'{r.status}: {r.url}')
                    if r.status >= 400 and '/games/foldlight/' in r.url else None)
            page.on('console', lambda m: errors.append(m.text)
                    if m.type == 'error' and 'Shader Error' in m.text else None)
            return ctx, page

        desk, page = context(viewport={'width': 1600, 'height': 900})
        page.goto(base + '/games/')
        page.locator('#game-foldlight a.toolbox-open').click()
        expect(page).to_have_url(route)
        ready(page)
        expect(page.locator('h1')).to_have_text('Strata Courts')
        expect(page.locator('#fly')).to_have_attribute('aria-pressed', 'true')
        fits(page)
        assert not page.evaluate("performance.getEntriesByType('resource').some(r => r.name.includes('cover.webp'))")
        assert page.evaluate("performance.getEntriesByType('resource').some(r => r.name.endsWith('/city-render.min.js'))")
        assert not page.evaluate("performance.getEntriesByType('resource').some(r => r.name.includes('/vendor/three/'))")
        page.wait_for_timeout(1200)
        aerial = pixels(page)
        shot(page, 'strata-aerial')
        home_height = page.locator('#altitude').inner_text()
        if opts.shots:
            page.locator('#city').screenshot(path=opts.shots / 'strata-clean.png',
                                             style='.topbar,.hud{visibility:hidden!important}')
        layer = page.locator('#map-layer')
        before_plan = page.locator('#map').screenshot()
        layer.select_option('2')
        expect(layer).to_have_value('2')
        different(Image.open(BytesIO(before_plan)).convert('L'),
                  Image.open(BytesIO(page.locator('#map').screenshot())).convert('L'), 4)
        layer.select_option('')
        page.locator('#walk').click()
        expect(page.locator('#altitude')).to_have_text('Street level')
        street = pixels(page)
        different(aerial, street, 12)
        shot(page, 'strata-street')
        page.keyboard.down('ArrowUp')
        page.wait_for_timeout(780)
        page.keyboard.up('ArrowUp')
        different(street, pixels(page), 1.5)
        heading = page.locator('#bearing-value').inner_text()
        page.mouse.move(840, 435)
        page.mouse.down()
        page.mouse.move(930, 455, steps=4)
        page.mouse.up()
        expect(page.locator('#bearing-value')).not_to_have_text(heading)
        different(street, pixels(page))
        page.locator('#capture').click()
        expect(page.locator('#game')).to_have_attribute('data-locked', 'true')
        page.keyboard.press('Escape')
        expect(page.locator('#game')).to_have_attribute('data-locked', 'false')
        page.keyboard.press('m')
        expect(page.locator('#game')).to_have_attribute('data-mode', 'fly')
        height = page.locator('#altitude').inner_text()
        page.keyboard.down('q')
        page.wait_for_timeout(650)
        page.keyboard.up('q')
        expect(page.locator('#altitude')).not_to_have_text(height)
        page.locator('#home').click()
        expect(page.locator('#altitude')).to_have_text(home_height)

        page.locator('#seed-options summary').click()
        page.locator('#seed').fill('stone bridge 214')
        page.locator('#seed-form button').click()
        page.wait_for_url('**/?seed=*')
        ready(page)
        page.wait_for_timeout(950)
        different(aerial, pixels(page), 7)
        page.locator('a[data-site-language]').click()
        expect(page.locator('html')).to_have_attribute('lang', 'zh-CN')
        assert parse_qs(urlsplit(page.url).query).get('seed') == ['stone bridge 214']
        ready(page)
        page.locator('#manual').click()
        expect(page.locator('#back-to-city')).to_be_visible()
        page.locator('#back-to-city').click()
        assert parse_qs(urlsplit(page.url).query).get('seed') == ['stone bridge 214']
        desk.close()

        controller, pad = context(viewport={'width': 880, 'height': 550})
        pad.add_init_script('''
          window.testPad = { index: 0, id: 'Standard test pad', connected: true,
            mapping: 'standard', axes: [.05, -.06, 0, 0],
            buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })) };
          Object.defineProperty(navigator, 'getGamepads', { value: () => testPad.connected ? [testPad] : [] });
        ''')
        pad.goto(route)
        ready(pad)
        pad.locator('#city').focus()
        bearing = pad.locator('#bearing-value').inner_text()
        pad.wait_for_timeout(300)
        expect(pad.locator('#bearing-value')).to_have_text(bearing)
        pad.evaluate('testPad.axes[2] = .86')
        expect(pad.locator('#bearing-value')).not_to_have_text(bearing)
        pad.evaluate('testPad.axes[2] = 0; testPad.buttons[3] = { value: 1, pressed: true }')
        expect(pad.locator('#game')).to_have_attribute('data-mode', 'walk')
        pad.wait_for_timeout(300)
        expect(pad.locator('#game')).to_have_attribute('data-mode', 'walk')
        pad.evaluate('testPad.connected = false')
        controller.close()

        mobile, phone = context(viewport={'width': 390, 'height': 820}, device_scale_factor=1.5,
                                is_mobile=True, has_touch=True)
        phone.goto(route + 'zh/')
        ready(phone)
        expect(phone.locator('h1')).to_have_text('\u53e0\u5ead\u4e4b\u57ce')
        expect(phone.locator('#capture')).to_be_hidden()
        expect(phone.locator('#rise')).to_be_visible()
        fits(phone)
        shot(phone, 'strata-mobile')
        phone.locator('#walk').tap()
        expect(phone.locator('#rise')).to_be_hidden()
        m1 = pixels(phone)
        old_heading = phone.locator('#bearing-value').inner_text()
        cdp = mobile.new_cdp_session(phone)

        def finger(kind, points):
            cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [
                {'id': i, 'x': x, 'y': y} for i, x, y in points]})

        finger('touchStart', [(1, 71, 525)])
        finger('touchStart', [(1, 71, 525), (2, 308, 291)])
        finger('touchMove', [(1, 71, 465), (2, 251, 306)])
        phone.wait_for_timeout(780)
        finger('touchEnd', [])
        expect(phone.locator('#bearing-value')).not_to_have_text(old_heading)
        different(m1, pixels(phone), 3)
        shot(phone, 'strata-mobile-walk')
        phone.set_viewport_size({'width': 640, 'height': 360})
        fits(phone)
        phone.set_viewport_size({'width': 320, 'height': 568})
        fits(phone)
        mobile.close()

        fallback, drag = context(viewport={'width': 760, 'height': 540})
        drag.add_init_script("Object.defineProperty(HTMLCanvasElement.prototype,'requestPointerLock',{value:undefined});window.Worker=class {constructor(){throw Error('unavailable')}};window.scheduler=undefined")
        drag.goto(route)
        ready(drag)
        expect(drag.locator('#capture')).to_be_hidden()
        initial = drag.locator('#bearing-value').inner_text()
        drag.mouse.move(310, 210)
        drag.mouse.down()
        drag.mouse.move(404, 231, steps=5)
        drag.mouse.up()
        expect(drag.locator('#bearing-value')).not_to_have_text(initial)
        fallback.close()

        unavailable, blocked = context()
        blocked.add_init_script("const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...a){return k==='webgl2'?null:g.call(this,k,...a)}")
        blocked.goto(route)
        expect(blocked.locator('#game')).to_have_attribute('data-state', 'error')
        expect(blocked.locator('#status')).to_contain_text('WebGL')
        expect(blocked.locator('#retry')).to_be_visible()
        expect(blocked.locator('#cover')).to_be_visible()
        assert blocked.locator('#cover').evaluate('img => img.decode().then(() => img.naturalWidth > 0)')
        unavailable.close()
        if opts.shots:
            views, review = context(viewport={'width': 1600, 'height': 900})
            spatial_views(review, route, shot)
            views.close()
        assert not errors, errors
        browser.close()

    print('Passed: Jekyll catalog, WebGL pixels, layered plan, keyboard, mouse lock/drag, virtual gamepad, multitouch, seeds, locale and guide, responsive HUD, and worker/WebGL fallbacks.')


if __name__ == '__main__':
    main()
