"""Exercise the Foldlight FPS menus and controls in Chromium."""
from io import BytesIO
from importlib import import_module
from pathlib import Path
from urllib.parse import parse_qs, urljoin, urlsplit

from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import expect, sync_playwright

# Input is polled separately from the rendered HUD. Software WebGL can take
# longer than Playwright's default assertion timeout to publish a new frame.
HUD_TIMEOUT = 30000


def read_bearing(page):
    label = page.locator('#bearing-value')
    expect(label).to_contain_text('°', timeout=HUD_TIMEOUT)
    return label.inner_text()


def assert_turned(page, before):
    changed = page.locator('#bearing-value').filter(has_not_text=before)
    expect(changed).to_contain_text('°', timeout=HUD_TIMEOUT)


def assert_full_viewport(page):
    layout = page.evaluate('''() => {
      const city = document.querySelector('#city').getBoundingClientRect();
      const viewport = window.visualViewport;
      const bounds = [city.left, city.top, city.right - viewport.width, city.bottom - viewport.height];
      const pause = document.querySelector('#pause-menu');
      const box = pause.getBoundingClientRect();
      return { bounds, fits: document.documentElement.scrollWidth <= innerWidth,
        dialogFits: !pause.open || (box.left >= -1 && box.top >= -1 &&
          box.right <= viewport.width + 1 && box.bottom <= viewport.height + 1) };
    }''')
    assert layout['fits'] and layout['dialogFits'] and max(map(abs, layout['bounds'])) <= 1, layout


def assert_first_person_only(page):
    expect(page.locator('[data-mode], #toggle-view, #rise, #sink, #cover, .shortcut-bar, .shortcuts, '
                        '#pause-menu input[type=radio]')).to_have_count(0)


def assert_atlas(page, opened):
    button, atlas = page.locator('#toggle-map'), page.locator('#stage-atlas')
    expect(button).to_have_role('button')
    expect(button).to_have_attribute('aria-controls', 'stage-atlas')
    expect(button).to_have_attribute('aria-expanded', 'true' if opened else 'false')
    if opened:
        expect(atlas).to_be_visible()
    else:
        expect(atlas).to_be_hidden()


def assert_unlocked(page):
    expect(page.locator('#game')).to_have_attribute('data-locked', 'false')
    assert page.evaluate('document.pointerLockElement === null && !window.testPointerLockRequests'), (
        'Native Pointer Lock was attempted')


def scene_pixels(page):
    box = page.locator('#city').bounding_box()
    assert box and box['width'] > 0 and box['height'] > 0, 'City canvas has no layout box'
    image = Image.open(BytesIO(page.screenshot(clip=box))).convert('L')
    image = image.resize((80, 48))
    assert ImageStat.Stat(image).stddev[0] > 4, 'City canvas is blank'
    return image


def main(base, chromium, shots):
    if shots:
        shots.mkdir(parents=True, exist_ok=True)

    def shot(page, name):
        if shots:
            page.screenshot(path=shots / f'{name}.png')

    errors = []
    with sync_playwright() as p:
        browser = import_module('foldlight-smoke').launch_chromium(p, chromium)

        def context(**options):
            # The scene suite tests the animated cover; keep controls on a still cover.
            ctx = browser.new_context(service_workers="block", reduced_motion="reduce", **options)
            # Block the native API before navigation, even if the build under test regresses.
            ctx.add_init_script('''
              Object.defineProperty(Element.prototype, 'requestPointerLock', { value() {
                window.testPointerLockRequests = (window.testPointerLockRequests ?? 0) + 1;
                return Promise.reject(new DOMException('Blocked by smoke test', 'NotAllowedError'));
              }});
            ''')
            ctx.route("**/site-locale", lambda req: req.fulfill(json={"language": "en"}))
            page = ctx.new_page()
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on('console', lambda message: errors.append(message.text)
                    if message.type == 'error' and 'Shader Error' in message.text else None)
            page.on("response", lambda response: errors.append(f"{response.status}: {response.url}")
                    if response.status >= 400 and '/games/foldlight/' in response.url else None)
            return ctx, page

        catalog = urljoin(base.rstrip("/") + "/", "games/")
        route = urljoin(catalog, "foldlight/")
        desk, page = context(viewport={"width": 1024, "height": 640})
        # WFC chooses its own spawn deck. Independently read the original worker
        # packet, not the HUD text we're testing or a fixed street-level fixture.
        page.add_init_script('''
          window.Worker = class extends Worker {
            constructor(...args) {
              super(...args);
              this.addEventListener('message', ({data}) => {
                if (data.id === 0 && data.chunk?.spawn) window.originDeck = data.chunk.spawn.y;
              });
            }
          };
        ''')
        page.goto(catalog)
        page.locator('#game-foldlight a.toolbox-open').click()
        expect(page).to_have_url(route)
        expect(page.locator("#game")).to_have_attribute("data-state", "ready", timeout=45000)
        expect(page.locator("#game")).to_have_attribute("data-session", "title")
        expect(page.locator('#game-name')).to_have_text('Strata Courts')
        expect(page.locator('html')).to_have_attribute('lang', 'en')
        assert_first_person_only(page)
        assert_full_viewport(page)
        shot(page, 'desktop-title')
        resources = page.evaluate("performance.getEntriesByType('resource').map(r => new URL(r.name).pathname)")
        for module in ('app.min.js', 'city-render.min.js', 'assets/architecture-preview.fkm'):
            assert any(path.endswith('/' + module) for path in resources), (module, resources)
        assert not any(path.endswith('/cover.webp') or '/vendor/three/' in path for path in resources)
        default_city = scene_pixels(page)
        page.locator('#start-game').click()
        expect(page.locator('#game')).to_have_attribute('data-session', 'playing')
        assert_unlocked(page)
        expect(page.locator('#city')).to_be_focused()
        assert_atlas(page, False)
        assert_full_viewport(page)
        altitude = page.locator('#altitude')
        floor = page.evaluate('Math.round(window.originDeck / 4)')
        assert isinstance(floor, int), 'Origin worker did not report a real spawn deck'
        height_label = ('Street level' if floor == 0 else ('Below street' if floor < 0 else 'Above street') +
                        (f' {abs(floor)}' if abs(floor) > 1 else ''))
        page.keyboard.press('m')
        assert_atlas(page, True)
        expect(altitude).to_have_text(height_label)
        street_plan = page.locator('#map').evaluate('canvas => canvas.toDataURL()')
        shot(page, 'desktop-atlas')
        page.keyboard.press('m')
        assert_atlas(page, False)
        page.keyboard.press('v')
        assert_first_person_only(page)
        assert_atlas(page, False)
        expect(altitude).to_have_text(height_label)
        page.keyboard.press('Escape')
        expect(page.locator('#pause-menu')).to_be_visible()
        expect(page.locator('#resume-game')).to_be_focused()
        expect(page.locator('#game')).to_have_attribute('data-session', 'paused')
        assert_unlocked(page)
        assert_full_viewport(page)
        assert_first_person_only(page)
        inspect = page.get_by_role('checkbox', name='Mesh inspection')
        expect(inspect).not_to_be_checked()
        inspect.check()
        expect(inspect).to_be_checked()
        layer = page.locator('#map-layer')
        mark = 'G' if floor == 0 else (f'B{-floor}' if floor < 0 else f'L{floor}')
        expect(layer.locator('option').first).to_have_text(f'Auto ({mark})')
        levels = layer.locator('option').evaluate_all('(options,floor) => options.map(o => o.value).filter(v => v && +v !== floor)', floor)
        assert levels, 'No second walkable floor on the generated plan'
        layer.select_option(levels[0])
        expect(layer).to_have_value(levels[0])
        shot(page, 'desktop-pause')
        page.locator('#resume-game').click()
        expect(page.locator('#game')).to_have_attribute('data-session', 'playing')
        assert_unlocked(page)
        expect(page.locator('#city')).to_be_focused()
        assert_atlas(page, True)
        expect(layer).to_have_value(levels[0])
        page.wait_for_function("before => document.querySelector('#map').toDataURL() !== before", arg=street_plan)
        shot(page, 'mesh-inspection')
        page.keyboard.press('Escape')
        inspect.uncheck()
        page.locator('#reset-position').click()
        expect(altitude).to_have_text(height_label)
        expect(layer).to_have_value('')
        expect(page.locator('#game')).to_have_attribute('data-session', 'playing')
        assert_unlocked(page)
        page.keyboard.press('Escape')
        page.locator('#return-menu').click()
        page.locator('#seed-options summary').click()
        page.locator('#seed').fill('stone bridge 214')
        # Wait for the seed navigation explicitly; software rendering can delay the click's auto-wait.
        page.locator('#seed-form button').click(no_wait_after=True)
        page.wait_for_url('**/?seed=*', wait_until='commit', timeout=60000)
        expect(page.locator('#game')).to_have_attribute('data-state', 'ready', timeout=45000)
        assert parse_qs(urlsplit(page.url).query).get('seed') == ['stone bridge 214']
        page.wait_for_timeout(500)
        changed_city = scene_pixels(page)
        assert ImageStat.Stat(ImageChops.difference(default_city, changed_city)).mean[0] > 3, 'A different seed did not change the view'
        desk.close()

        fallback, drag = context(viewport={"width": 900, "height": 640})
        drag.goto(route)
        expect(drag.locator("#game")).to_have_attribute("data-state", "ready", timeout=45000)
        # The hint can expire while a slow software renderer is processing the click.
        drag.evaluate('''() => {
          const hint = document.getElementById('control-hint');
          const observer = new MutationObserver(() => {
            if (!hint.textContent.includes('Drag')) return;
            hint.dataset.testDragHint = 'seen';
            observer.disconnect();
          });
          observer.observe(hint, { childList: true });
        }''')
        drag.locator("#start-game").click()
        expect(drag.locator("#game")).to_have_attribute("data-session", "playing")
        assert_unlocked(drag)
        expect(drag.locator("#control-hint")).to_have_attribute("data-test-drag-hint", "seen")
        drag.keyboard.press('m')
        assert_atlas(drag, True)
        before = read_bearing(drag)
        drag.mouse.move(420, 340)
        drag.mouse.down()
        drag.mouse.move(510, 360, steps=6)
        drag.mouse.up()
        assert_turned(drag, before)
        drag.keyboard.press('m')
        assert_atlas(drag, False)
        drag.locator('#toggle-map').focus()
        drag.keyboard.press('Space')
        assert_atlas(drag, True)
        drag.keyboard.press('Enter')
        assert_atlas(drag, False)
        drag.locator('#city').focus()
        drag.keyboard.press('Escape')
        expect(drag.locator('#pause-menu')).to_be_visible()
        expect(drag.locator('#resume-game')).to_be_focused()
        assert_first_person_only(drag)
        fallback.close()

        phone_ctx, phone = context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                   is_mobile=True, has_touch=True)
        phone.goto(route + "zh/")
        expect(phone.locator("#game")).to_have_attribute("data-state", "ready", timeout=45000)
        expect(phone.locator('#game-name')).to_have_text('叠庭之城')
        expect(phone.locator('html')).to_have_attribute('lang', 'zh-CN')
        expect(phone.locator('#game')).to_have_attribute('data-touch', 'true')
        assert_first_person_only(phone)
        assert_full_viewport(phone)
        shot(phone, 'mobile-title-zh')
        phone.locator('#start-game').tap()
        expect(phone.locator('#game')).to_have_attribute('data-session', 'playing')
        assert_unlocked(phone)
        assert_atlas(phone, False)
        for control in ['#jump', '#crouch', '#sprint', '#pause-game', '#toggle-map']:
            expect(phone.locator(control)).to_be_visible()
        assert phone.locator('#jump').bounding_box()['height'] >= 44
        scene_pixels(phone)
        phone.locator('#crouch').tap()
        expect(phone.locator('#crouch')).to_have_attribute('aria-pressed', 'true')
        phone.locator('#crouch').tap()
        expect(phone.locator('#crouch')).to_have_attribute('aria-pressed', 'false')
        phone.locator('#sprint').tap()
        expect(phone.locator('#sprint')).to_have_attribute('aria-pressed', 'true')
        phone.locator('#sprint').tap()
        expect(phone.locator('#sprint')).to_have_attribute('aria-pressed', 'false')
        phone.locator('#jump').tap()
        phone.locator('#toggle-map').tap()
        assert_atlas(phone, True)
        shot(phone, 'mobile-atlas-zh')
        assert_first_person_only(phone)

        cdp = phone_ctx.new_cdp_session(phone)
        height = phone.evaluate('innerHeight')
        bearing = read_bearing(phone)
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [
            {'id': 1, 'x': 64, 'y': int(height * .69)},
            {'id': 2, 'x': 326, 'y': int(height * .66)},
        ]})
        try:
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [
                {'id': 1, 'x': 64, 'y': int(height * .61)},
                {'id': 2, 'x': 280, 'y': int(height * .68)},
            ]})
            expect(phone.locator('#stick.drag')).to_be_visible()
            assert_turned(phone, bearing)
        finally:
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        expect(phone.locator('#stick.drag')).to_have_count(0)
        phone.locator('#toggle-map').tap()
        assert_atlas(phone, False)
        phone.set_viewport_size({'width': 320, 'height': 568})
        assert_full_viewport(phone)
        shot(phone, 'mobile-320')
        phone.set_viewport_size({'width': 568, 'height': 240})
        expect(phone.locator('#pause-game')).to_be_visible()
        assert_full_viewport(phone)
        phone.locator('#pause-game').tap()
        expect(phone.locator('#pause-menu')).to_be_visible()
        expect(phone.locator('#resume-game')).to_be_focused()
        assert_first_person_only(phone)
        assert_full_viewport(phone)
        phone.set_viewport_size({'width': 320, 'height': 568})
        assert_full_viewport(phone)
        shot(phone, 'mobile-pause-320')
        phone_ctx.close()

        pad_ctx, pad = context(viewport={"width": 1024, "height": 720})
        pad.add_init_script("""
          window.testPad = { index: 0, id: 'Foldlight test pad', connected: true, mapping: 'standard',
            axes: [0, 0, 0, 0], buttons: Array.from({length: 17}, () => ({value: 0, pressed: false})) };
          window.testPadPolls = 0;
          Object.defineProperty(navigator, 'getGamepads', { value: () => {
            window.testPadPolls++;
            return [window.testPad];
          }});
        """)

        def set_pad_button(index, pressed):
            previous = pad.evaluate('''([index, pressed]) => {
              window.testPad.buttons[index].pressed = pressed;
              return window.testPadPolls;
            }''', [index, pressed])
            pad.wait_for_function('previous => window.testPadPolls > previous', arg=previous)

        def set_turn(value, samples=1):
            previous = pad.evaluate('''value => {
              testPad.axes[2] = value;
              return testPadPolls;
            }''', value)
            pad.wait_for_function('target => testPadPolls >= target', arg=previous + samples)

        pad.goto(route)
        expect(pad.locator("#game")).to_have_attribute("data-state", "ready", timeout=45000)
        assert_full_viewport(pad)
        pad.wait_for_function('window.testPadPolls > 0')
        set_pad_button(0, True)
        expect(pad.locator("#game")).to_have_attribute("data-session", "playing")
        previous = pad.evaluate('window.testPadPolls')
        pad.wait_for_function('previous => window.testPadPolls >= previous + 2', arg=previous)
        expect(pad.locator("#game")).to_have_attribute("data-session", "playing")
        set_pad_button(0, False)
        assert_atlas(pad, False)
        set_pad_button(3, True)
        assert_atlas(pad, True)
        set_pad_button(3, False)
        bearing = read_bearing(pad)
        set_turn(.05, samples=2)
        expect(pad.locator('#bearing-value')).to_have_text(bearing)
        set_turn(.86)
        assert_turned(pad, bearing)
        set_turn(0)
        set_pad_button(3, True)
        assert_atlas(pad, False)
        set_pad_button(3, False)
        set_pad_button(9, True)
        expect(pad.locator("#pause-menu")).to_be_visible()
        set_pad_button(9, False)
        set_pad_button(9, True)
        expect(pad.locator("#game")).to_have_attribute("data-session", "playing")
        pad_ctx.close()

        blocked_ctx, blocked = context()
        blocked.add_init_script('''
          Object.defineProperty(navigator, 'gpu', {value: undefined});
        ''')
        blocked.goto(route)
        expect(blocked.locator('#game')).to_have_attribute('data-state', 'error')
        expect(blocked.locator('#start-game')).to_be_disabled()
        expect(blocked.locator('#status')).to_contain_text('WebGPU')
        expect(blocked.locator('#retry')).to_be_visible()
        assert_first_person_only(blocked)
        assert not blocked.evaluate("performance.getEntriesByType('resource').some(r => new URL(r.name).pathname.endsWith('/cover.webp'))")

        # Language and guide links still carry the seed when graphics are unavailable.
        seed = 'stone bridge 214'
        blocked.locator('#seed-options summary').click()
        blocked.locator('#seed').fill(seed)
        blocked.locator('#seed-form button').click()
        blocked.wait_for_url('**/?seed=*')
        expect(blocked.locator('#game')).to_have_attribute('data-state', 'error')
        blocked.locator('a[data-site-language]').click()
        expect(blocked.locator('html')).to_have_attribute('lang', 'zh-CN')
        expect(blocked.locator('#game')).to_have_attribute('data-state', 'error')
        expect(blocked.locator('#status')).to_contain_text('无法使用 WebGPU')
        blocked.locator('#manual').click()
        blocked.locator('#back-to-city').click()
        assert parse_qs(urlsplit(blocked.url).query).get('seed') == [seed]
        blocked_ctx.close()
        browser.close()

    assert not errors, errors
    print('Passed: bilingual first-person UI, full-viewport canvas, zero native Pointer Lock requests, '
          'pause and resize, atlas, touch, gamepad, WebGPU error, drag fallback, and seeds.')


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base", help="base URL, e.g. http://127.0.0.1:4273")
    parser.add_argument('--chromium', help='optional Chromium executable path')
    parser.add_argument('--shots', type=Path, help='optional screenshot output directory')
    args = parser.parse_args()
    main(args.base, args.chromium, args.shots)
