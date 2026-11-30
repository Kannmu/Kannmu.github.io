#!/usr/bin/env python3
"""Exercise PhoLo batch imports against a local site preview."""

import argparse
import base64

from playwright.sync_api import expect, sync_playwright


def photos(page, *specs):
    fixtures = page.evaluate("""specs => specs.map(([name, mime, width, height], i) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      context.fillStyle = `hsl(${i * 83}, 60%, 48%)`;
      context.fillRect(0, 0, width, height);
      const type = name.toLowerCase().endsWith('.jpg') ? 'image/jpeg' : 'image/png';
      return [name, mime, canvas.toDataURL(type).split(',')[1]];
    })""", specs)
    return [dict(name=name, mimeType=mime, buffer=base64.b64decode(data)) for name, mime, data in fixtures]


def select(page, picker, files, activate):
    expect(picker).to_be_visible()
    assert picker.evaluate("input => input.matches('input[type=file]:not([hidden]):not([capture])')")
    with page.expect_file_chooser() as selection:
        activate(picker)
    assert selection.value.is_multiple()
    selection.value.set_files(files)


def check_layout(page, names):
    images = page.locator('.layout-photo')
    expect(images).to_have_count(len(names))
    assert sorted(images.evaluate_all('photos => photos.map(photo => photo.alt)')) == sorted(names)
    page.wait_for_function("Array.from(document.querySelectorAll('.layout-photo')).every(photo => photo.naturalWidth > 0)")


def check_mobile(browser, base, device):
    page = browser.new_page(**device, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(base + '/tools/pholo/?lang=zh-CN', wait_until='domcontentloaded')
    tap = lambda picker: picker.tap()
    add_label = '\u6dfb\u52a0\u56fe\u7247'
    first_batch = photos(page, ('portrait.jpg', 'image/jpeg', 80, 120), ('wide.JPG', '', 120, 80), ('square.png', 'application/octet-stream', 90, 90))
    stage = page.locator('.layout-stage')
    select(page, stage.get_by_label(add_label, exact=True), first_batch, tap)
    check_layout(page, ['portrait', 'wide', 'square'])

    page.get_by_role('button', name='\u56fe\u7247', exact=True).tap()
    dialog = page.get_by_role('dialog')
    expect(dialog).to_be_visible()
    second_batch = photos(page, ('more-a.png', 'image/png', 81, 120), ('more-b.png', 'image/png', 96, 60))
    second_batch.append(dict(name='invalid.jpg', mimeType='image/jpeg', buffer=b'not a photo'))
    select(page, dialog.locator('.tool-actions').get_by_label(add_label, exact=True), second_batch, tap)
    expect(dialog).to_be_hidden()
    check_layout(page, ['portrait', 'wide', 'square', 'more-a', 'more-b'])

    page.reload(wait_until='domcontentloaded')
    select(page, stage.get_by_label(add_label, exact=True), first_batch[:1], tap)
    expect(stage.get_by_alt_text('portrait')).to_be_visible()
    select(page, stage.get_by_label('\u7ee7\u7eed\u6dfb\u52a0\u56fe\u7247'), first_batch[1:], tap)
    check_layout(page, ['portrait', 'wide', 'square'])
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    assert not errors, errors
    page.close()


def check_desktop(browser, base):
    page = browser.new_page(viewport={'width': 1280, 'height': 800})
    page.goto(base + '/tools/pholo/?lang=en', wait_until='domcontentloaded')
    files = photos(page, ('one.png', 'image/png', 80, 120), ('two.jpg', 'image/jpeg', 120, 80))
    picker = page.locator('.asset-dock .tool-actions').get_by_label('Add photos', exact=True)
    select(page, picker, files, lambda control: control.press('Enter'))
    check_layout(page, ['one', 'two'])
    assert picker.evaluate('input => input.files.length') == 0
    page.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base', nargs='?', default='http://127.0.0.1:4000')
    parser.add_argument('--chromium', help='Path to a locally installed Chromium-based browser')
    parser.add_argument('--webkit', action='store_true', help='Use Playwright WebKit instead of Chromium')
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.webkit.launch() if args.webkit else playwright.chromium.launch(executable_path=args.chromium)
        base = args.base.rstrip('/')
        check_mobile(browser, base, playwright.devices['iPhone 13'])
        check_desktop(browser, base)
        browser.close()
    print('PhoLo batch import passed: iPhone viewport, photo dialog, append, MIME fallback, corrupt file isolation and desktop keyboard selection.')


if __name__ == '__main__':
    main()
