#!/usr/bin/env python3
"""Exercise PhoLo's file-picker fallback in a mobile browser viewport."""

import argparse
import base64

from playwright.sync_api import expect, sync_playwright


def fixtures(page, *names):
    png = page.evaluate("""() => {
      const canvas = document.createElement('canvas');
      canvas.width = 80;
      canvas.height = 64;
      canvas.getContext('2d').fillRect(0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/png').split(',')[1];
    }""")
    return [dict(name=name, mimeType='application/octet-stream', buffer=base64.b64decode(png)) for name in names]


def choose_from_files(page, picker, files):
    expect(picker).to_be_visible()
    expect(picker).to_be_enabled()
    assert picker.bounding_box()['height'] >= 48
    with page.expect_file_chooser() as event:
        picker.tap()
    chooser = event.value
    assert chooser.is_multiple()
    assert chooser.element.get_attribute('accept') is None
    assert chooser.element.get_attribute('capture') is None
    chooser.set_files(files)


def check_mobile(page, base, *, chinese):
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    route = base.rstrip('/') + '/tools/pholo/?lang=' + ('zh-CN' if chinese else 'en')
    browse = '\u4ece\u6587\u4ef6\u591a\u9009' if chinese else 'Select from files'
    gallery = '\u6dfb\u52a0\u56fe\u7247' if chinese else 'Add photos'
    photos = '\u56fe\u7247' if chinese else 'Photos'
    skipped = '\u90e8\u5206\u6587\u4ef6\u65e0\u6cd5\u8bfb\u53d6' if chinese else 'Some files could not be read'

    stage = page.locator('.layout-stage')
    stage_picker = stage.get_by_label(browse, exact=True)
    sheet = page.locator('.mobile-sheet')
    open_photos = page.get_by_role('button', name=photos, exact=True)
    tiles = sheet.locator('.asset-tile > span')

    page.goto(route, wait_until='domcontentloaded')
    expect(stage.get_by_label(gallery, exact=True)).to_have_attribute('accept', 'image/*')
    non_photo = dict(name='notes.txt', mimeType='text/plain', buffer=b'not an image')
    choose_from_files(page, stage_picker, [*fixtures(page, 'first.png', 'second.PNG'), non_photo])
    expect(page.get_by_text(skipped, exact=True)).to_be_visible()
    open_photos.tap()
    expect(tiles).to_have_text(['first', 'second'])

    choose_from_files(page, sheet.get_by_label(browse, exact=True), fixtures(page, 'third.png', 'fourth.png'))
    expect(stage.locator('.decode-overlay')).to_be_hidden()
    if not sheet.is_visible():
        open_photos.tap()
    expect(tiles).to_have_text(['first', 'second', 'third', 'fourth'])

    page.reload(wait_until='domcontentloaded')
    with page.expect_file_chooser() as event:
        stage.get_by_label(gallery, exact=True).tap()
    assert event.value.is_multiple()
    event.value.set_files(fixtures(page, 'one.png'))
    expect(stage.get_by_alt_text('one', exact=True)).to_be_visible()
    choose_from_files(page, stage_picker, fixtures(page, 'two.png', 'three.png'))
    open_photos.tap()
    expect(tiles).to_have_text(['one', 'two', 'three'])
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    assert not errors, errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base', nargs='?', default='http://127.0.0.1:4000')
    parser.add_argument('--chromium', help='Path to a locally installed Chromium-based browser')
    parser.add_argument('--webkit', action='store_true', help='Use Playwright WebKit with an iPhone viewport')
    args = parser.parse_args()
    with sync_playwright() as playwright:
        if args.webkit:
            browser = playwright.webkit.launch()
            device = playwright.devices['iPhone 13']
        else:
            browser = playwright.chromium.launch(executable_path=args.chromium)
            device = playwright.devices['Pixel 7']
        page = browser.new_page(**device, reduced_motion='reduce')
        check_mobile(page, args.base, chinese=not args.webkit)
        browser.close()
    print('PhoLo passed: native multi-select from files, mixed file types, and appending from the photo panel and single-photo stage.')


if __name__ == '__main__':
    main()
