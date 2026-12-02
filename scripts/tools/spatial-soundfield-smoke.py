"""Exercise the spatial editor and check that recordings decode online and offline."""

import argparse
import re
from urllib.parse import urljoin

from playwright.sync_api import expect, sync_playwright


def set_range(control, value):
    control.evaluate("(input, v) => { input.value = v; input.dispatchEvent(new Event('input', {bubbles:true})); }", value)


def editor_checks(browser, tool):
    context = browser.new_context(locale="en-US", viewport={"width": 1280, "height": 860})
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
    expect(dialog.locator('[data-master="shelter"]')).to_have_count(0)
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
    panel.locator('summary').click()
    set_range(panel.locator('[data-track="x"]'), '0.56')
    set_range(panel.locator('[data-track="y"]'), '-0.42')
    page.wait_for_function("""() => {
      const p = document.querySelector('#sf-inspector').getBoundingClientRect();
      const f = document.querySelector('.soundfield-field').getBoundingClientRect();
      return p.top >= f.top && p.bottom <= f.bottom;
    }""")
    panel.locator('[data-track="motion"]').select_option('orbit')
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
    action('play').click()
    action('random').click()
    expect(page.locator('#sf-play')).to_have_attribute('aria-label', 'Pause sound field')
    action('timer').click()
    page.locator('[data-setting="timerMode"]').select_option('pomodoro')
    expect(page.locator('[data-fade]')).to_be_hidden()
    expect(page.locator('[data-setting="timerFinish"] option')).to_have_count(2)
    assert not errors, errors
    context.close()
    print('Scene, device preferences, library, slider, position, roaming, drag and timer checks passed.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("origin", help="Origin serving the built Jekyll site")
    parser.add_argument("--channel", help="Installed Chromium channel, such as msedge")
    args = parser.parse_args()
    tool = urljoin(args.origin, "/tools/spatial-soundfield/")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=args.channel)
        context = browser.new_context(locale="en-US")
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
        errors, audio_requests = [], []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("request", lambda req: audio_requests.append(req.url) if req.url.endswith(".opus") else None)
        page.goto(tool, wait_until="domcontentloaded")
        expect(page.get_by_role("button", name="Rain on glass", exact=True)).to_be_visible(timeout=15000)
        page.wait_for_function("!!navigator.serviceWorker.controller")
        assert not audio_requests, "Downloading recordings before Play"
        page.get_by_role("button", name="Play sound field", exact=True).click()
        page.wait_for_function("window.decodedRecordings.some(duration => duration > 1)")
        stored = page.evaluate("async () => (await Promise.all((await caches.keys()).map(async key => "
                               "(await (await caches.open(key)).keys()).map(req => req.url)))).flat()")
        assert any(url.endswith("loop-window-rain.opus") for url in stored), "Recording was not cached"

        context.set_offline(True)
        page.goto(tool + "zh/", wait_until="domcontentloaded")
        expect(page.get_by_role("heading", name="空间声场", exact=True)).to_be_visible()
        page.get_by_role("button", name="恢复你的专注声场").click()
        page.wait_for_function("window.decodedRecordings.some(duration => duration > 1)")
        rain = page.get_by_role("button", name="雨打玻璃窗", exact=True)
        page.wait_for_function("orb => Number(orb.dataset.energy) > 0", arg=rain.element_handle())
        assert not errors, errors
        print("Recording stayed off the network before Play and decoded with audible track energy offline.")
        context.close()
        editor_checks(browser, tool)
        browser.close()


if __name__ == "__main__":
    main()
