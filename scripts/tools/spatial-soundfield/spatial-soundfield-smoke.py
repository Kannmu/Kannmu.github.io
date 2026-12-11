"""Exercise the spatial editor and check that recordings decode online and offline."""

import argparse
import re
from urllib.parse import urljoin

from playwright.sync_api import expect, sync_playwright


def set_range(control, value):
    control.evaluate("(input, v) => { input.value = v; input.dispatchEvent(new Event('input', {bubbles:true})); }", value)


def editor_checks(browser, tool):
    context = browser.new_context(locale="en-US", viewport={"width": 1280, "height": 860})
    context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.goto(tool, wait_until="domcontentloaded")
    action = lambda key: page.locator(f'[data-action="{key}"]:visible').first
    dialog = page.locator('.sf-dialog')
    master = page.locator('[data-master="volume"]')
    set_range(master, '0.28')
    action('settings').click()
    page.locator('[data-setting="spatialMode"]').select_option('stereo')
    action('master-mute').click()
    expect(dialog.locator('[data-master="shelter"]')).to_be_visible()
    action('close-panel').click()
    action('scenes').click()
    scene = page.locator('[data-scene]').first
    title = scene.locator('strong').inner_text()
    scene.click()
    expect(page.locator('#sf-name')).to_have_text(title)
    expect(page.locator('#sf-play')).to_have_attribute('aria-label', 'Pause sound field')
    expect(master).to_have_value('0.28')
    action('settings').click()
    expect(action('master-mute')).to_have_attribute('aria-pressed', 'false')
    expect(page.locator('[data-setting="spatialMode"]')).to_have_value('stereo')
    action('close-panel').click()
    action('play').click()
    action('library').click()
    add = dialog.locator('[data-add="ocean"]')
    add.click()
    expect(dialog).to_be_visible()
    expect(add).to_contain_text('1 in field')
    add.click()
    expect(add).to_contain_text('2 in field')
    expect(add).to_be_focused()
    action('close-panel').click()
    expect(page.locator('#sf-name')).to_have_text('My sound field')
    expect(page.locator('#sf-play')).to_have_attribute('aria-label', 'Pause sound field')
    action('scenes').click()
    expect(dialog.locator('[data-scene][aria-pressed="true"]')).to_have_count(0)
    action('close-panel').click()
    orb = page.locator('.source-orb:not(:disabled)').last
    orb.focus()
    orb.press('Enter')
    panel = page.locator('#sf-inspector')
    gain = panel.locator('[data-track="volume"]')
    set_range(gain, '0.46')
    gain.press('ArrowRight')
    expect(gain).to_have_attribute('aria-valuetext', '47%')
    expect(panel.locator('output').first).to_have_text('47%')
    panel.locator('[data-position] summary').click()
    set_range(panel.locator('[data-track="x"]'), '0.56')
    set_range(panel.locator('[data-track="y"]'), '-0.42')
    page.wait_for_function("""() => {
      const p = document.querySelector('#sf-inspector').getBoundingClientRect();
      const f = document.querySelector('.soundfield-field').getBoundingClientRect();
      return p.top >= f.top && p.bottom <= f.bottom;
    }""")
    panel.get_by_text('Tone and motion', exact=True).click()
    panel.locator('[data-track="motion"]').select_option('wander')
    expect(panel.locator('[data-track="motionSpeed"]')).to_be_visible()
    action('close-inspector').click()
    element = orb.element_handle()
    page.wait_for_function("orb => orb.classList.contains('is-roaming')", arg=element)
    start = orb.evaluate("orb => orb.style.getPropertyValue('--dx')")
    page.wait_for_function("([orb,x]) => orb.style.getPropertyValue('--dx') !== x", arg=[element, start])
    # Rendered offsets must not overwrite the listener's chosen anchor.
    orb.focus()
    orb.press('Enter')
    expect(panel.locator('[data-track="x"]')).to_have_value('0.56')
    expect(panel.locator('[data-track="y"]')).to_have_value('-0.42')
    action('close-inspector').click()
    box = orb.bounding_box()
    x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + 24, y - 16, steps=4)
    expect(orb).to_have_class(re.compile('is-dragging'))
    assert not orb.evaluate("el => el.classList.contains('is-roaming')")
    page.mouse.up()
    page.wait_for_function("orb => orb.classList.contains('is-roaming')", arg=element)
    available = page.locator('.source-orb:not(:disabled)')
    expect(available).to_have_count(5)
    orb.click()
    expect(panel).to_be_visible()
    gain.focus()
    page.keyboard.press('Delete')
    expect(panel).to_be_hidden()
    expect(available).to_have_count(4)
    expect(available.last).to_be_focused()
    page.keyboard.press('Delete')
    expect(available).to_have_count(4)
    action('clear-sources').click()
    expect(available).to_have_count(0)
    expect(page.locator('.field-empty')).to_be_visible()
    expect(action('clear-sources')).to_be_disabled()
    expect(action('library')).to_be_focused()
    page.wait_for_function("""() => JSON.parse(localStorage.getItem('kannmu-spatial-soundfield-v1')).tracks.length === 0""")
    page.reload(wait_until='domcontentloaded')
    expect(action('clear-sources')).to_be_disabled()
    expect(page.locator('.field-empty')).to_be_visible()
    action('play').click()
    action('random').click()
    expect(page.locator('#sf-play')).to_have_attribute('aria-label', 'Pause sound field')
    action('timer').click()
    page.locator('[data-setting="timerMode"]').select_option('pomodoro')
    expect(page.locator('[data-fade]')).to_be_hidden()
    expect(page.locator('[data-setting="timerFinish"] option')).to_have_count(2)
    assert not errors, errors
    context.close()
    print('Scene, device preferences, library, slider, position, drag, Delete, clear, persistence and timer checks passed.')


def real_sound_checks(browser, tool):
    context = browser.new_context(locale="en-US", viewport={"width": 1280, "height": 860}, color_scheme="dark")
    context.add_init_script("""(() => {
      window.cafeDecoded = [];
      const decode = BaseAudioContext.prototype.decodeAudioData;
      BaseAudioContext.prototype.decodeAudioData = function (...args) {
        const result = decode.apply(this, args);
        result.then(buffer => window.cafeDecoded.push(buffer.duration), () => {});
        return result;
      };
    })()""")
    context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
    page = context.new_page()
    errors, voice_requests = [], set()
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.on('request', lambda req: voice_requests.add(req.url.split('?', 1)[0].rsplit('/', 1)[-1])
            if '/loop-cafe' in req.url else None)
    page.goto(tool, wait_until='domcontentloaded')
    page.locator('[data-action="scenes"]').click()
    page.locator('[data-scene="cafe"]').click()
    first = page.get_by_role('button', name='Café Murmur', exact=True)
    expect(first).to_be_visible()
    expect(page.get_by_role('button', name='Café Conversation', exact=True)).to_be_visible()
    page.wait_for_function("""() => [31, 29.3].every(expected =>
      window.cafeDecoded.some(duration => Math.abs(duration - expected) < 3)) &&
      window.cafeDecoded.filter(duration => duration > 26).length >= 2""")
    page.wait_for_function("""() => {
      const canvas = document.querySelector('#sf-live-map');
      return canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
        .some((a, i) => i % 4 === 3 && a > 20);
    }""")
    assert voice_requests == {'loop-cafe.opus', 'loop-cafe-conversation.opus'}, voice_requests
    first.click()
    spread = page.locator('[data-track="spread"]')
    expect(spread).to_be_visible()
    set_range(spread, '1')
    expect(spread).to_have_attribute('aria-valuetext', '100%')
    page.locator('[data-track="outside"]').check()
    page.locator('[data-action="solo"]').click()
    page.locator('[data-action="close-inspector"]').click()
    page.wait_for_function("""() => {
      const c = document.querySelector('#sf-live-map');
      return c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((a,i) => i % 4 === 3 && a > 20);
    }""")
    first.hover()
    page.mouse.wheel(0, 84)
    page.wait_for_function("""() => Array.from(document.querySelectorAll('.source-orb')).some(
      el => el.getAttribute('aria-label') === 'Café Murmur' && +el.style.getPropertyValue('--spread') < 1)""")
    first.dblclick()
    expect(page.get_by_role('button', name='Café Murmur (muted)', exact=True)).to_be_visible()
    page.wait_for_function("""() => {
      const c = document.querySelector('#sf-live-map');
      return !c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((a,i) => i % 4 === 3 && a > 5);
    }""")
    controls = page.locator('[data-action="field-visual"]')
    controls.click()
    expect(page.locator('#sf-live-map')).to_be_hidden()
    controls.click()
    expect(page.locator('#sf-live-map')).to_be_visible()
    page.emulate_media(reduced_motion='reduce')
    expect(page.locator('#sf-live-map')).to_be_hidden()
    page.emulate_media(reduced_motion='no-preference')
    expect(page.locator('#sf-live-map')).to_be_visible()
    listener = page.locator('.listener')
    assert listener.evaluate("el => el.tabIndex === -1 && getComputedStyle(el).pointerEvents === 'none'")
    page.locator('[data-action="settings"]').click()
    page.locator('[data-setting="room"]').select_option('hall')
    page.get_by_text('Headphone comfort', exact=True).click()
    expect(page.locator('[data-listener="turn"], [data-action="device-turn"]')).to_have_count(0)
    page.locator('[data-action="calibration"]').click()
    page.locator('[data-action="start-calibration"]').click()
    expect(page.get_by_role('button', name='Stop test')).to_be_visible()
    expect(page.locator('.sf-calibration-status')).to_have_text(re.compile('Front|Behind|Left|Right'), timeout=12000)
    page.keyboard.press('Escape')
    expect(page.locator('.sf-dialog')).to_be_hidden()
    page.locator('[data-action="timer"]').click()
    page.get_by_text('Slow scene change', exact=True).click()
    page.locator('[data-setting="weatherScene"]').select_option('forest-mist')
    expect(page.locator('[data-setting="weatherMinutes"]')).to_be_visible()
    assert not errors, errors
    context.close()
    print('Café recordings, live canvas, spread, mute, reduced motion, fixed listener and calibration checks passed.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("origin", help="Origin serving the built Astro site")
    parser.add_argument("--channel", help="Installed Chromium channel, such as msedge")
    args = parser.parse_args()
    tool = urljoin(args.origin, "/tools/spatial-soundfield/")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=args.channel)
        context = browser.new_context(locale="en-US")
        context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
        # A visible orb alone is not evidence that the cached recording decoded.
        context.add_init_script("""(() => {
          window.decodedRecordings = [];
          const decode = BaseAudioContext.prototype.decodeAudioData;
          BaseAudioContext.prototype.decodeAudioData = function (...args) {
            const result = decode.apply(this, args);
            result.then(buffer => window.decodedRecordings.push(buffer.duration), () => {});
            return result;
          };
        })()""")
        page = context.new_page()
        errors, audio_requests, failed_requests = [], [], []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("console", lambda message: failed_requests.append(message.text) if message.type == 'error' else None)
        page.on("requestfailed", lambda req: failed_requests.append(f'{req.url}: {req.failure}'))
        page.on("request", lambda req: audio_requests.append(req.url) if req.url.split("?", 1)[0].endswith(".opus") else None)
        page.goto(tool, wait_until="domcontentloaded")
        try:
            expect(page.get_by_role("button", name="Rain on glass", exact=True)).to_be_visible(timeout=15000)
        except AssertionError as error:
            raise AssertionError(f'Editor failed to initialize: {errors}, {failed_requests}') from error
        page.wait_for_function("!!navigator.serviceWorker.controller")
        assert not audio_requests, "Downloading recordings before Play"
        page.get_by_role("button", name="Play sound field", exact=True).click()
        page.wait_for_function("window.decodedRecordings.some(duration => duration > 1)")
        stored = page.evaluate("async () => (await Promise.all((await caches.keys()).map(async key => "
                               "(await (await caches.open(key)).keys()).map(req => req.url)))).flat()")
        assert any(url.endswith("loop-window-rain.opus") for url in stored), "Recording was not cached"

        context.new_cdp_session(page).send('Network.clearBrowserCache')
        offline_start = len(failed_requests)
        context.set_offline(True)
        response = page.goto(tool + "zh/", wait_until="load")
        assert response.from_service_worker
        expect(page.get_by_role("heading", name="空间声场", exact=True)).to_be_visible()
        page.get_by_role("button", name="继续播放声场", exact=True).click()
        page.wait_for_function("window.decodedRecordings.some(duration => duration > 1)")
        expect(page.get_by_role("button", name="雨打玻璃窗", exact=True)).to_be_visible()
        page.wait_for_function("""() => {
          const c = document.querySelector('#sf-live-map');
          return c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((a,i) => i % 4 === 3 && a > 15);
        }""")
        credits = page.get_by_role('link', name='录音来源', exact=True)
        credits.click()
        expect(page.get_by_role('heading', name='Recording credits 录音来源')).to_be_visible()
        assert not errors, errors
        assert not failed_requests[offline_start:], failed_requests[offline_start:]
        print("Recording stayed off the network before Play and decoded with audible track energy offline.")
        context.close()
        editor_checks(browser, tool)
        real_sound_checks(browser, tool)
        browser.close()


if __name__ == "__main__":
    main()
