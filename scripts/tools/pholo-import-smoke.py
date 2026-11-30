#!/usr/bin/env python3
"""Exercise PhoLo batch imports and photo ordering against a local site preview."""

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


def check_layout(page, specs):
    images = page.locator('.layout-photo')
    expect(images).to_have_count(len(specs))
    expected = sorted(f'{width}x{height}' for _, _, width, height in specs)
    # Preview images are decorative, so use the fixtures' unique dimensions rather than their alt text.
    page.wait_for_function("""expected => {
      const photos = [...document.querySelectorAll('.layout-photo')];
      const dimensions = photos.map(photo => `${photo.naturalWidth}x${photo.naturalHeight}`).sort();
      return JSON.stringify(dimensions) === JSON.stringify(expected);
    }""", arg=expected)


def check_strip(page, specs, axis):
    check_layout(page, specs)
    expect(page.locator('.layout-stage .search-state:not(.active)')).to_be_visible()
    ordered = [f'{width}x{height}' for _, _, width, height in specs]
    page.wait_for_function("""({axis, ordered}) => {
      const rectangles = [...document.querySelectorAll('.layout-photo')].map(photo => {
        const { x, y, width, height } = photo.getBoundingClientRect();
        return { photo: `${photo.naturalWidth}x${photo.naturalHeight}`,
          start: axis === 'x' ? x : y, end: axis === 'x' ? x + width : y + height,
          cross: axis === 'x' ? y : x, size: axis === 'x' ? height : width };
      }).sort((a, b) => a.start - b.start);
      const first = rectangles[0];
      return rectangles.length === ordered.length && rectangles.every((rect, index) =>
        rect.photo === ordered[index] && Math.abs(rect.cross - first.cross) < 1 && Math.abs(rect.size - first.size) < 1
        && (index === 0 || rectangles[index - 1].end <= rect.start + 0.5));
    }""", arg=dict(axis=axis, ordered=ordered))


def check_preview(page, axis):
    trigger = page.locator('.preview-trigger')
    trigger.click()
    dialog = page.locator('.layout-preview-dialog')
    fit = 'Fit height' if axis == 'x' else 'Fit width'
    expect(dialog.get_by_role('button', name=fit, exact=True)).to_have_attribute('aria-pressed', 'true')
    viewport = dialog.locator('.preview-viewport')
    frame = dialog.locator('.preview-frame')
    expect(frame).to_be_visible()
    width = frame.bounding_box()['width']
    if axis == 'x':
        viewport.hover()
        page.mouse.wheel(0, 480)
        page.wait_for_function("document.querySelector('.preview-viewport').scrollLeft > 0")
    else:
        viewport.press('End')
        page.wait_for_function("document.querySelector('.preview-viewport').scrollTop > 0")
    dialog.get_by_role('button', name='Zoom in', exact=True).click()
    page.wait_for_function("width => document.querySelector('.preview-frame').offsetWidth > width * 1.2", arg=width)
    dialog.get_by_role('button', name='Full image', exact=True).click()
    page.wait_for_function("""() => {
      const v = document.querySelector('.preview-viewport');
      return v.scrollWidth <= v.clientWidth + 1 && v.scrollHeight <= v.clientHeight + 1;
    }""")
    page.keyboard.press('Escape')
    expect(dialog).to_be_hidden()
    expect(trigger).to_be_focused()


def test_desktop_order(page, specs):
    button = page.locator('.asset-dock .asset-order')
    button.click()
    dialog = page.locator('.order-dialog')
    expect(dialog.get_by_role('radio', name='Auto', exact=True)).to_be_checked()
    column = dialog.get_by_role('radio', name='Single column', exact=True)
    column.check()
    check_strip(page, specs, 'y')

    rows = dialog.locator('.order-row')
    source = rows.filter(has_text='z-first').locator('.order-grip').bounding_box()
    target = rows.filter(has_text='m-third').locator('.order-grip').bounding_box()
    assert source and target
    page.mouse.move(source['x'] + source['width'] / 2, source['y'] + source['height'] / 2)
    page.mouse.down()
    page.mouse.move(target['x'] + target['width'] / 2, target['y'] + target['height'] / 2, steps=12)
    page.mouse.up()
    expect(dialog.get_by_role('status')).to_have_text('z-first: position 3 of 3')
    expect(column).to_be_checked()
    check_strip(page, [specs[1], specs[2], specs[0]], 'y')

    up = dialog.get_by_role('button', name='Move up: z-first', exact=True)
    up.press('Enter')
    expect(up).to_be_focused()
    expect(dialog.get_by_role('status')).to_have_text('z-first: position 2 of 3')
    check_strip(page, [specs[1], specs[0], specs[2]], 'y')

    restore = dialog.get_by_role('button', name='Restore upload order', exact=True)
    restore.click()
    expect(restore).to_be_disabled()
    expect(column).to_be_checked()
    check_strip(page, specs, 'y')
    dialog.get_by_role('button', name='Done', exact=True).click()
    check_preview(page, 'y')

    button.click()
    dialog.get_by_role('radio', name='Single row', exact=True).check()
    check_strip(page, specs, 'x')
    dialog.get_by_role('button', name='Done', exact=True).click()
    check_preview(page, 'x')

    button.click()
    dialog.get_by_role('radio', name='Auto', exact=True).check()
    page.keyboard.press('Escape')
    expect(dialog).to_be_hidden()
    expect(button).to_be_focused()
    expect(button).to_have_attribute('aria-label', 'Photo order: Auto')
    expect(page.get_by_role('button', name='Find another arrangement')).to_be_visible()
    check_layout(page, specs)


def test_mobile_order(page, sheet, specs):
    order_button = sheet.locator('.asset-order')
    order_button.tap()
    dialog = page.locator('.order-dialog')
    expect(dialog.get_by_role('heading', name='\u7167\u7247\u987a\u5e8f')).to_be_visible()
    expect(dialog.get_by_role('radio', name='\u81ea\u52a8', exact=True)).to_be_checked()
    column = dialog.get_by_role('radio', name='\u5355\u5217\u957f\u56fe', exact=True)
    column.tap()
    expect(column).to_be_checked()
    check_strip(page, specs, 'y')
    dialog.get_by_role('button', name='\u4e0a\u79fb: wide', exact=True).tap()
    check_strip(page, [specs[1], specs[0], specs[2]], 'y')
    dialog.get_by_role('button', name='\u6062\u590d\u4e0a\u4f20\u987a\u5e8f', exact=True).tap()
    check_strip(page, specs, 'y')
    dialog.get_by_role('button', name='\u5b8c\u6210', exact=True).tap()
    expect(dialog).to_be_hidden()
    expect(sheet).to_be_visible()
    expect(order_button).to_have_attribute('aria-label', '\u7167\u7247\u987a\u5e8f: \u5355\u5217\u957f\u56fe')


def check_mobile(browser, base, device):
    page = browser.new_page(**device, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(base + '/tools/pholo/?lang=zh-CN', wait_until='domcontentloaded')
    tap = lambda picker: picker.tap()
    add_label = '\u6dfb\u52a0\u56fe\u7247'
    first_specs = [('portrait.jpg', 'image/jpeg', 80, 120), ('wide.JPG', '', 120, 80), ('square.png', 'application/octet-stream', 90, 90)]
    first_batch = photos(page, *first_specs)
    stage = page.locator('.layout-stage')
    select(page, stage.get_by_label(add_label, exact=True), first_batch, tap)
    check_layout(page, first_specs)

    page.get_by_role('button', name='\u56fe\u7247', exact=True).tap()
    dialog = page.locator('.mobile-sheet')
    expect(dialog).to_be_visible()
    test_mobile_order(page, dialog, first_specs)
    second_specs = [('more-a.png', 'image/png', 81, 120), ('more-b.png', 'image/png', 96, 60)]
    second_batch = photos(page, *second_specs)
    second_batch.append(dict(name='invalid.jpg', mimeType='image/jpeg', buffer=b'not a photo'))
    select(page, dialog.locator('.tool-actions').get_by_label(add_label, exact=True), second_batch, tap)
    expect(dialog).to_be_hidden()
    check_strip(page, first_specs + second_specs, 'y')

    page.reload(wait_until='domcontentloaded')
    select(page, stage.get_by_label(add_label, exact=True), first_batch[:1], tap)
    expect(stage.get_by_alt_text('portrait')).to_be_visible()
    select(page, stage.get_by_label('\u7ee7\u7eed\u6dfb\u52a0\u56fe\u7247'), first_batch[1:], tap)
    check_layout(page, first_specs)
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    assert not errors, errors
    page.close()


def check_desktop(browser, base):
    page = browser.new_page(viewport={'width': 1280, 'height': 800}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(base + '/tools/pholo/?lang=en', wait_until='domcontentloaded')
    specs = [('z-first.png', 'image/png', 80, 120), ('a-second.jpg', 'image/jpeg', 120, 80), ('m-third.png', 'image/png', 90, 90)]
    picker = page.locator('.asset-dock .tool-actions').get_by_label('Add photos', exact=True)
    select(page, picker, photos(page, *specs), lambda control: control.press('Enter'))
    check_layout(page, specs)
    assert picker.evaluate('input => input.files.length') == 0
    test_desktop_order(page, specs)
    assert not errors, errors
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
    print('PhoLo passed: batch import, MIME and corrupt-file handling, desktop strip ordering, and Chinese mobile ordering.')


if __name__ == '__main__':
    main()
