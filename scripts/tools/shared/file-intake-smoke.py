"""Check native photo pickers and local drop surfaces in the built tools."""

import argparse
import base64
import io
import re
import zipfile
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

SHARED = '/tools/shared/file-intake.mjs'
TOOL = {
    'livecrop': ('#lc-app', '.lc-drop h2', '#lc-choose', '#lc-input', '#lc-list > button', ''),
    'kannmu-culling': ('[data-cull-drop]', '[data-cull-drop] h2', '[data-cull-pick]', '[data-cull-files]', '.cull-card[data-score]', 'active'),
}


def drag(page, selector, event, kind='file', files=()):
    return page.locator(selector).evaluate('''(target, {event, kind, files}) => {
      let dataTransfer = null;
      if (kind !== 'none') {
        dataTransfer = new DataTransfer();
        if (kind === 'text') dataTransfer.setData('text/plain', 'not a file');
        for (const [name, type, encoded] of files) {
          dataTransfer.items.add(new File([Uint8Array.from(atob(encoded), c => c.charCodeAt(0))], name, { type }));
        }
        if (kind === 'empty') Object.defineProperty(dataTransfer, 'types', { value: ['Files'] });
        if (kind === 'no-types') Object.defineProperty(dataTransfer, 'types', { value: [] });
        let effect = 'none';
        Object.defineProperty(dataTransfer, 'dropEffect', { get: () => effect, set: value => { effect = value; } });
      }
      const message = new DragEvent(event, { bubbles: true, cancelable: true, dataTransfer });
      target.dispatchEvent(message);
      return { prevented: message.defaultPrevented, effect: dataTransfer?.dropEffect };
    }''', dict(event=event, kind=kind, files=files))


def open_picker(page, button, payload, tap=False):
    with page.expect_file_chooser() as picker:
        if tap:
            button.tap()
        else:
            button.press('Enter')
    picker.value.set_files(payload)


def check(browser, base, slug, lang, photo):
    zh = lang == 'zh-CN'
    is_crop = slug == 'livecrop'
    root, child, initial_button, input_selector, result_selector, active = TOOL[slug]
    path = f'/tools/{slug}/'
    width = 360 if zh else 1440
    context = browser.new_context(viewport={'width': width, 'height': 850}, color_scheme='dark' if zh else 'light',
                                  has_touch=zh, service_workers='block', accept_downloads=True)
    context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
    origin = urlsplit(base).netloc
    context.route('**/*', lambda route: route.continue_() if urlsplit(route.request.url).netloc == origin else route.abort())
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    with page.expect_response(re.compile(re.escape(SHARED) + r'\?v=[0-9a-f]{12}$')) as module:
        response = page.goto(base + path + ('zh/' if zh else ''), wait_until='load')
    assert response and response.ok and module.value.ok, page.url
    assert 'javascript' in module.value.headers['content-type']
    fingerprint = urlsplit(module.value.url).query
    expect(page.locator(f'script[src="{path}app.mjs?{fingerprint}"]')).to_have_count(1)
    expect(page.locator('html')).to_have_attribute('lang', lang)
    zone = page.locator(root)
    expect(page.locator(initial_button)).to_be_visible()
    assert not drag(page, child, 'dragover', 'text')['prevented']
    assert not drag(page, child, 'drop', 'text')['prevented']
    assert not drag(page, child, 'dragenter', 'none')['prevented']
    assert zone.get_attribute('data-drag') is None
    encoded = base64.b64encode(photo).decode('ascii')
    file = [('stream.webp', 'image/webp', encoded)]
    assert drag(page, root, 'dragenter', files=file)['prevented']
    assert drag(page, child, 'dragenter', files=file)['prevented']
    expect(zone).to_have_attribute('data-drag', active)
    drag(page, child, 'dragleave', 'none')
    expect(zone).to_have_attribute('data-drag', active)
    assert drag(page, child, 'dragover', files=file) == {'prevented': True, 'effect': 'none' if is_crop else 'copy'}
    drag(page, root, 'dragleave', 'none')
    assert zone.get_attribute('data-drag') is None
    drag(page, child, 'dragenter', files=file)
    assert drag(page, child, 'drop', 'empty')['prevented']
    assert zone.get_attribute('data-drag') is None
    expect(page.locator(result_selector)).to_have_count(0)

    payload = {'name': 'stream.webp', 'mimeType': 'image/webp', 'buffer': photo}
    input_field = page.locator(input_selector)
    open_picker(page, page.locator(initial_button), payload, tap=zh)
    expect(input_field).to_have_value('')
    results = page.locator(result_selector)
    expect(results).to_have_count(1, timeout=25000)
    more = page.locator('#lc-add' if is_crop else initial_button)
    expect(more).to_be_enabled()
    open_picker(page, more, payload, tap=zh)
    expect(input_field).to_have_value('')
    expect(results).to_have_count(2, timeout=25000)
    if is_crop:
        expect(more).to_be_enabled()
        child = '.lc-work-heading h2'
    else:
        assert not drag(page, '[data-cull-results-title]', 'dragover', files=file)['prevented']
    drag(page, child, 'dragenter', files=file)
    expect(zone).to_have_attribute('data-drag', active)
    assert drag(page, child, 'drop', 'no-types', [('other.webp', 'image/webp', encoded)])['prevented']
    assert zone.get_attribute('data-drag') is None
    expect(results).to_have_count(3, timeout=25000)

    broken = [('unsupported.txt', 'text/plain', 'dGV4dA==')]
    assert drag(page, child, 'drop', files=broken)['prevented']
    if is_crop:
        expect(page.locator('#lc-errors')).to_contain_text('unsupported.txt')
        expect(page.locator('#lc-choices button')).to_have_count(3)
        with page.expect_download() as downloaded:
            page.locator('#lc-zip').press('Enter')
        assert downloaded.value.suggested_filename == 'livecrop.zip'
        with zipfile.ZipFile(io.BytesIO(downloaded.value.path().read_bytes())) as archive:
            assert set(archive.namelist()) == {'001-stream-crop.png', '002-stream-crop.png', '003-other-crop.png', 'livecrop.json'}
    else:
        expect(page.locator('[data-cull-issues] li')).to_contain_text('unsupported.txt')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), page.url
    clear = page.locator('#lc-clear' if is_crop else '[data-cull-clear]')
    expect(clear).to_be_enabled()
    clear.press('Enter')
    expect(results).to_have_count(0)
    expect(page.locator(initial_button)).to_be_focused()
    assert not errors, errors
    context.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base_url')
    parser.add_argument('--channel', default='chromium')
    args = parser.parse_args()
    base = args.base_url.rstrip('/')
    with sync_playwright() as runtime:
        browser = runtime.chromium.launch(channel=args.channel)
        try:
            request = runtime.request.new_context()
            photo = request.get(base + '/tools/livecrop/stream.webp').body()
            request.dispose()
            for slug in TOOL:
                for lang in ('en', 'zh-CN'):
                    check(browser, base, slug, lang, photo)
                print(f'{slug}: picker, repeat selection, nested drag, files and exports passed in both locales')
        finally:
            browser.close()


if __name__ == '__main__':
    main()
