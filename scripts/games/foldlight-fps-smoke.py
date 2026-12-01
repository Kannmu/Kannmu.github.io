"""Exercise the Foldlight FPS menus and controls in Chromium."""
from io import BytesIO
from pathlib import Path
from urllib.parse import parse_qs, urljoin, urlsplit

from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import expect, sync_playwright


def assert_shortcut_bar(page, *, single_line):
    expect(page.locator('.shortcut-view kbd').first).to_have_text('V')
    expect(page.locator('.shortcuts li')).to_have_count(9)
    # Rotation can reflow the bar before ResizeObserver updates the dialog inset.
    page.wait_for_function('''() => {
      const stage = document.querySelector('#game');
      const bar = document.querySelector('.shortcut-bar');
      const measured = parseFloat(stage.style.getPropertyValue('--shortcut-height'));
      return Math.abs(measured - bar.getBoundingClientRect().height) < 0.5;
    }''', timeout=10000)
    layout = page.evaluate('''() => {
      const rect = selector => document.querySelector(selector).getBoundingClientRect();
      const bar = rect('.shortcut-bar'), scene = rect('#city');
      const popup = document.querySelector('#pause-menu');
      return { bottom: bar.bottom, height: innerHeight, separated: bar.top >= scene.bottom - 1,
        fits: document.documentElement.scrollWidth <= innerWidth,
        dialogFits: !popup.open || rect('#pause-menu').bottom <= bar.top,
        lines: new Set([...document.querySelectorAll('.shortcuts li')].map(li => li.offsetTop)).size };
    }''')
    assert layout['separated'] and layout['fits'] and layout['dialogFits'], layout
    assert abs(layout['bottom'] - layout['height']) <= 1, layout
    if single_line:
        assert layout['lines'] == 1, layout


def scene_pixels(page):
    image = Image.open(BytesIO(page.locator('#city').screenshot())).convert('L')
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
        browser = p.chromium.launch(executable_path=chromium, args=[
            "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"
        ])

        def context(**options):
            ctx = browser.new_context(service_workers="block", **options)
            ctx.route("**/site-locale", lambda req: req.fulfill(json={"language": "en"}))
            page = ctx.new_page()
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("response", lambda response: errors.append(f"{response.status}: {response.url}")
                    if response.status >= 400 and '/games/foldlight/' in response.url else None)
            return ctx, page

        route = urljoin(base.rstrip("/") + "/", "games/foldlight/")
        desk, page = context(viewport={"width": 1440, "height": 900})
        page.goto(route)
        expect(page.locator("#game")).to_have_attribute("data-state", "ready", timeout=45000)
        expect(page.locator("#game")).to_have_attribute("data-session", "title")
        expect(page.locator("#game-name")).to_have_text("Strata Courts")
        assert_shortcut_bar(page, single_line=True)
        shot(page, 'desktop-title')
        resources = page.evaluate("performance.getEntriesByType('resource').map(r => new URL(r.name).pathname)")
        assert any(path.endswith('/city-render.min.js') for path in resources)
        assert not any(path.endswith('/cover.webp') or '/vendor/three/' in path for path in resources)
        initial = page.locator("#bearing-value").inner_text()
        page.locator("#start-game").click()
        expect(page.locator("#game")).to_have_attribute("data-session", "playing")
        expect(page.locator("#game")).to_have_attribute("data-mode", "walk")
        expect(page.locator("#game")).to_have_attribute("data-locked", "true", timeout=5000)
        expect(page.locator('#toggle-view')).to_be_disabled()
        expect(page.locator('#toggle-view kbd')).to_be_visible()
        assert_shortcut_bar(page, single_line=True)
        page.keyboard.down("w")
        page.wait_for_timeout(650)
        page.keyboard.up("w")
        expect(page.locator("#bearing-value")).not_to_have_text(initial)
        page.keyboard.press("v")
        expect(page.locator("#game")).to_have_attribute("data-mode", "fly")
        page.keyboard.press("m")
        expect(page.locator("#game")).to_have_attribute("data-mode", "walk")
        # Headless Chromium does not send the browser-chrome Escape gesture through CDP.
        page.evaluate("document.exitPointerLock()")
        expect(page.locator("#pause-menu")).to_be_visible()
        expect(page.locator("#resume-game")).to_be_focused()
        assert page.locator("#map-layer option").count() >= 1
        expect(page.get_by_role('radio', name='First person')).to_be_checked()
        street = scene_pixels(page)
        page.get_by_text('Aerial view', exact=True).click()
        expect(page.get_by_role('radio', name='Aerial view')).to_be_checked()
        expect(page.locator('#game')).to_have_attribute('data-mode', 'fly')
        expect(page.locator('#game')).to_have_attribute('data-session', 'paused')
        expect(page.locator('#game')).to_have_attribute('data-locked', 'false')
        aerial = scene_pixels(page)
        assert ImageStat.Stat(ImageChops.difference(street, aerial)).mean[0] > 2, 'Paused view did not redraw'
        page.keyboard.press('ArrowLeft')
        expect(page.locator('#game')).to_have_attribute('data-mode', 'walk')
        page.get_by_text('Aerial view', exact=True).click()
        shot(page, 'desktop-pause')
        page.locator("#resume-game").click()
        expect(page.locator("#game")).to_have_attribute("data-locked", "true", timeout=5000)
        expect(page.locator('#game')).to_have_attribute('data-mode', 'fly')
        desk.close()

        fallback, drag = context(viewport={"width": 900, "height": 640})
        drag.add_init_script("Object.defineProperty(HTMLCanvasElement.prototype, 'requestPointerLock', {value: undefined})")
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
        expect(drag.locator("#game")).to_have_attribute("data-locked", "false")
        expect(drag.locator("#control-hint")).to_have_attribute("data-test-drag-hint", "seen")
        before = drag.locator("#bearing-value").inner_text()
        drag.mouse.move(420, 340)
        drag.mouse.down()
        drag.mouse.move(510, 360, steps=6)
        drag.mouse.up()
        expect(drag.locator("#bearing-value")).not_to_have_text(before)
        drag.keyboard.press("Escape")
        expect(drag.locator("#pause-menu")).to_be_visible()
        drag.get_by_text('Aerial view', exact=True).click()
        expect(drag.locator('#game')).to_have_attribute('data-mode', 'fly')
        expect(drag.locator('#pause-menu')).to_be_visible()
        fallback.close()

        phone_ctx, phone = context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                   is_mobile=True, has_touch=True)
        phone.goto(route + "zh/")
        expect(phone.locator("#game")).to_have_attribute("data-state", "ready", timeout=45000)
        expect(phone.locator("#game-name")).to_have_text("叠庭之城")
        expect(phone.locator("#game")).to_have_attribute("data-touch", "true")
        assert_shortcut_bar(phone, single_line=False)
        shot(phone, 'mobile-title-zh')
        phone.locator("#start-game").tap()
        expect(phone.locator("#game")).to_have_attribute("data-session", "playing")
        expect(phone.locator("#game")).to_have_attribute("data-locked", "false")
        for control in ["#jump", "#crouch", "#sprint", "#pause-game", "#toggle-view"]:
            expect(phone.locator(control)).to_be_visible()
        assert phone.locator("#jump").bounding_box()["height"] >= 44
        scene_pixels(phone)
        phone.locator("#crouch").tap()
        expect(phone.locator("#crouch")).to_have_attribute("aria-pressed", "true")
        phone.locator("#crouch").tap()
        phone.locator("#toggle-view").tap()
        expect(phone.locator("#game")).to_have_attribute("data-mode", "fly")
        expect(phone.locator("#rise")).to_be_visible()
        shot(phone, 'mobile-fly-zh')

        cdp = phone_ctx.new_cdp_session(phone)
        height = phone.evaluate("innerHeight")
        cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [
            {"id": 1, "x": 64, "y": int(height * .69)},
            {"id": 2, "x": 326, "y": int(height * .66)},
        ]})
        cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [
            {"id": 1, "x": 64, "y": int(height * .61)},
            {"id": 2, "x": 280, "y": int(height * .68)},
        ]})
        phone.wait_for_timeout(350)
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        expect(phone.locator("#game")).to_have_attribute("data-touch", "true")
        phone.set_viewport_size({"width": 320, "height": 568})
        assert_shortcut_bar(phone, single_line=False)
        assert phone.evaluate('''() => document.querySelector('#rise').getBoundingClientRect().bottom
          <= document.querySelector('.shortcut-bar').getBoundingClientRect().top''')
        shot(phone, 'mobile-320')
        phone.set_viewport_size({'width': 568, 'height': 240})
        assert_shortcut_bar(phone, single_line=False)
        phone.locator("#pause-game").tap()
        expect(phone.locator("#pause-menu")).to_be_visible()
        expect(phone.locator("#resume-game")).to_be_focused()
        phone.get_by_text('第一人称', exact=True).tap()
        expect(phone.locator('#game')).to_have_attribute('data-mode', 'walk')
        expect(phone.locator('#pause-menu')).to_be_visible()
        assert_shortcut_bar(phone, single_line=False)
        phone.set_viewport_size({'width': 320, 'height': 568})
        assert_shortcut_bar(phone, single_line=False)
        # Force a taller footer and measure before any ResizeObserver callback.
        assert phone.evaluate('''() => {
          const bar = document.querySelector('.shortcut-bar');
          const menu = document.querySelector('#pause-menu');
          bar.style.paddingBlockStart = '4.5rem';
          try { return menu.getBoundingClientRect().bottom <= bar.getBoundingClientRect().top; }
          finally { bar.style.removeProperty('padding-block-start'); }
        }'''), 'Pause menu did not resize with the wrapped shortcut bar'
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

        pad.goto(route)
        expect(pad.locator("#game")).to_have_attribute("data-state", "ready", timeout=45000)
        assert_shortcut_bar(pad, single_line=True)
        pad.wait_for_function('window.testPadPolls > 0')
        set_pad_button(0, True)
        expect(pad.locator("#game")).to_have_attribute("data-session", "playing")
        previous = pad.evaluate('window.testPadPolls')
        pad.wait_for_function('previous => window.testPadPolls >= previous + 2', arg=previous)
        expect(pad.locator("#game")).to_have_attribute("data-session", "playing")
        set_pad_button(0, False)
        set_pad_button(9, True)
        expect(pad.locator("#pause-menu")).to_be_visible()
        set_pad_button(9, False)
        set_pad_button(9, True)
        expect(pad.locator("#game")).to_have_attribute("data-session", "playing")
        pad_ctx.close()

        blocked_ctx, blocked = context()
        blocked.add_init_script('''
          const getContext = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function(kind, ...args) {
            return kind === 'webgl2' ? null : getContext.call(this, kind, ...args);
          };
        ''')
        blocked.goto(route)
        expect(blocked.locator('#game')).to_have_attribute('data-state', 'error')
        expect(blocked.locator('#start-game')).to_be_disabled()
        expect(blocked.locator('#status')).to_contain_text('WebGL')
        expect(blocked.locator('#retry')).to_be_visible()
        expect(blocked.locator('#cover')).to_be_visible()
        blocked.wait_for_function("document.querySelector('#cover').naturalWidth > 0")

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
        blocked.locator('#manual').click()
        blocked.locator('#back-to-city').click()
        assert parse_qs(urlsplit(blocked.url).query).get('seed') == [seed]
        blocked_ctx.close()
        browser.close()

    assert not errors, errors
    print('Passed: shortcuts, Pointer Lock, pause and resize, drag fallback, touch, gamepad, WebGL fallback, and seed links.')


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base", help="base URL, e.g. http://127.0.0.1:4273")
    parser.add_argument('--chromium', help='optional Chromium executable path')
    parser.add_argument('--shots', type=Path, help='optional screenshot output directory')
    args = parser.parse_args()
    main(args.base, args.chromium, args.shots)
