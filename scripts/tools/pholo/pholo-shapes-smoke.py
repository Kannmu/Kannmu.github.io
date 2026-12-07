#!/usr/bin/env python3
"""Verify PhoLo's text and polygon canvases against the published build."""

import argparse
import re
import struct
import xml.etree.ElementTree as ET

from playwright.sync_api import expect, sync_playwright


STAGE = '.shape-viewport'
PHOTOS = '.shape-photo'
NS = '{http://www.w3.org/2000/svg}'
SLOTS = """() => Array.from(document.querySelectorAll('.layout-frame [data-photo-slot]'),
    photo => [photo.dataset.photoSlot, photo.style.left, photo.style.top, photo.style.width, photo.style.height]).sort()"""


def mode(page, key, *, touch=False):
    label = page.locator('.mode-option').filter(has=page.locator(f'input[value={key}]')).locator('label')
    label.tap() if touch else label.click()
    expect(page.locator(f'.mode-option input[value={key}]')).to_be_checked()


def wait_shape(page, originals=4):
    expect(page.locator(STAGE)).to_have_attribute('aria-busy', 'false', timeout=15000)
    page.wait_for_function("""(n) => {
        const photos = [...document.querySelectorAll('.shape-photo')];
        return new Set(photos.map(photo => photo.dataset.source)).size === n &&
          photos.every(photo => photo.complete && photo.naturalWidth > 0);
    }""", arg=originals, timeout=15000)
    assert page.locator(PHOTOS).evaluate_all("""photos => photos.every(photo => {
        const {width, height} = photo.parentElement.style;
        return Math.abs((parseFloat(width) / parseFloat(height)) /
          (photo.naturalWidth / photo.naturalHeight) - 1) < 0.002 && getComputedStyle(photo).objectFit === 'contain';
      })""")


def assert_inside_polygon(page):
    outside = page.evaluate("""() => {
        const world = document.querySelector('.polygon-plane').getBoundingClientRect();
        const svg = document.querySelector('.polygon-outline');
        const points = svg.querySelector('polygon').points;
        const canvas = document.createElement('canvas').getContext('2d');
        const { width, height } = svg.viewBox.baseVal;
        canvas.beginPath();
        for (let i = 0; i < points.length; i++) {
          const {x, y} = points.getItem(i);
          if (i === 0) canvas.moveTo(x, y); else canvas.lineTo(x, y);
        }
        canvas.closePath();
        return [...document.querySelectorAll('.shape-photo')].flatMap(photo => {
          const box = photo.getBoundingClientRect();
          const xs = [box.left + .04, box.right - .04];
          const ys = [box.top + .04, box.bottom - .04];
          return xs.flatMap(x => ys.flatMap(y => canvas.isPointInPath(
             (x - world.left) * width / world.width, (y - world.top) * height / world.height, 'evenodd') ? [] :
              [[x, y, photo.parentElement.style.cssText]]));
        }).slice(0, 3);
    }""")
    assert not outside, outside


def download(page):
    with page.expect_download(timeout=45000) as event:
        page.locator('.download-action:visible').click()
    return event.value.path().read_bytes()


def png_size(data):
    assert data[:8] == b'\x89PNG\r\n\x1a\n' and data[12:16] == b'IHDR'
    return struct.unpack('>II', data[16:24])


def resolution(page, label=None):
    trigger = page.locator('.export-resolution .select-trigger:visible')
    if label:
        trigger.click()
        page.get_by_role('option', name=re.compile(r'^' + re.escape(label) + ':')).click()
    return tuple(map(int, re.search(r'(\d+) × (\d+)', trigger.inner_text()).groups()))


def set_frame(page, width, height, chinese=False):
    page.locator('.shape-frame-choice label').filter(has_text='自定义' if chinese else 'Custom').click()
    fields = page.locator('.custom-frame:visible')
    fields.locator('[name="width"]').fill(str(width))
    fields.locator('[name="height"]').fill(str(height))
    fields.locator('.frame-apply').click()
    if max(width, height) <= min(width, height) * 12:
        page.wait_for_function("""({ width, height }) => {
          const frame = document.querySelector('.shape-world')?.getBoundingClientRect();
          return frame && frame.width > 0 && Math.abs(frame.width / frame.height - width / height) < .01;
        }""", arg={'width': width, 'height': height})


def check_whitespace(page):
    text = page.get_by_label('Canvas text', exact=True)
    text.fill('A  A')
    text.press('End')
    text.press('Enter')
    text.press('Enter')
    text.type('  A')
    expect(text).to_have_value('A  A\n\n  A')
    page.wait_for_function("""() => {
      if (document.querySelector('.shape-viewport').getAttribute('aria-busy') !== 'false') return false;
      const guide = document.querySelector('.text-guide');
      if (!guide || guide.height <= guide.width) return false;
      const { width, height } = guide;
      const { data } = guide.getContext('2d').getImageData(0, 0, width, height);
      const alphas = (y, from, to) => {
        let count = 0;
        for (let x = from; x < to; ++x) count += data[(y * width + x) * 4 + 3] > 0;
        return count;
      };
      const left = Math.floor(width / 10);
      const right = Math.floor(width * .9);
      const first = Array.from({ length: height }, (_, y) => y < height / 3 && alphas(y, 0, left) > 0).some(Boolean);
      const last = Array.from({ length: height }, (_, y) => y > height * 2 / 3 && alphas(y, left, right) > 0).some(Boolean);
      return first && last && alphas(Math.floor(height / 2), 0, width) === 0;
    }""")


def desktop(browser, base):
    page = browser.new_page(viewport={'width': 1360, 'height': 860}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(base + '/tools/pholo/?lang=en', wait_until='domcontentloaded')
    mode(page, 'text')
    check_whitespace(page)
    mode(page, 'rectangle')
    page.locator('.topbar').get_by_role('button', name='Try demo', exact=True).click()
    expect(page.locator('.download-action')).to_be_enabled(timeout=15000)
    slots = page.evaluate(SLOTS)
    assert len(slots) == 4
    original = resolution(page)
    assert resolution(page, '75%') == tuple((3 * edge + 2) // 4 for edge in original)
    assert png_size(download(page)) == resolution(page)
    rectangle = page.get_by_role('radio', name='Rectangle', exact=True)
    rectangle.focus()
    rectangle.press('ArrowRight')
    expect(page.get_by_role('radio', name='Text', exact=True)).to_be_checked()
    text = page.get_by_label('Canvas text', exact=True)
    for word in ('LOVE', '2026', '\u7167\u7247'):
        text.fill(word)
        wait_shape(page)
        expect(page.get_by_role('group', name=f'Photo collage: {word}', exact=True)).to_be_visible()
    pixel_font_loaded = "() => [...(globalThis.fonts || globalThis.document?.fonts || [])].some(face => face.family === 'PholoPixel' && face.status === 'loaded')"
    assert page.evaluate(pixel_font_loaded) or any(worker.evaluate(pixel_font_loaded) for worker in page.workers if 'shapeLayout.worker' in worker.url)
    reuse = page.get_by_label('Reuse photos')
    reuse.uncheck()
    wait_shape(page)
    expect(page.locator(PHOTOS)).to_have_count(4)
    reuse.check()
    wait_shape(page)
    set_frame(page, 2000, 1000)
    assert resolution(page) == (2000, 1000)
    font = page.get_by_role('slider', name='Font size')
    art = page.locator('.shape-art')
    full = art.bounding_box()
    font.fill('50')
    page.wait_for_function('w => Math.abs(document.querySelector(".shape-art").getBoundingClientRect().width / w - .5) < .02', arg=full['width'])
    assert resolution(page, '25%') == (500, 250)
    assert png_size(download(page)) == (500, 250)
    set_frame(page, 72_000, 256)
    assert png_size(download(page)) == (72_000, 256)

    mode(page, 'polygon')
    wait_shape(page)
    handles = page.locator('.vertex-handle')
    expect(handles).to_have_count(6)
    assert_inside_polygon(page)
    page.get_by_role('button', name='Add vertex', exact=True).click()
    expect(handles).to_have_count(7)
    page.get_by_role('button', name='Remove vertex', exact=True).click()
    expect(handles).to_have_count(6)
    world = page.locator('.polygon-plane').bounding_box()
    point = handles.first
    point.click()
    expect(point).to_have_attribute('aria-pressed', 'true')
    original_point = point.get_attribute('style')
    page.mouse.click(world['x'] + 6, world['y'] + 6)
    assert point.get_attribute('style') == original_point
    handle = handles.first.bounding_box()
    page.mouse.move(handle['x'] + handle['width']/2, handle['y'] + handle['height']/2)
    page.mouse.down()
    page.mouse.move(world['x'] + world['width'] * .70, world['y'] + world['height'] * .45, steps=4)
    expect(handles.first).to_have_class(re.compile(r'\bdragging\b'))
    assert page.locator(PHOTOS).count() > 0
    assert_inside_polygon(page)
    before_live = page.locator(PHOTOS).evaluate_all('photos => photos.map(p => p.parentElement.style.cssText)')
    page.mouse.move(world['x'] + world['width'] * .56, world['y'] + world['height'] * .43, steps=8)
    assert page.locator(PHOTOS).count() > 0
    assert_inside_polygon(page)
    assert page.locator(PHOTOS).evaluate_all('photos => photos.map(p => p.parentElement.style.cssText)') != before_live
    page.mouse.up()
    wait_shape(page)
    assert_inside_polygon(page)
    before = handles.first.evaluate('el => parseFloat(el.style.top)')
    handles.first.press('ArrowUp')
    assert handles.first.evaluate('el => parseFloat(el.style.top)') < before
    wait_shape(page)
    page.get_by_role('button', name='Edit vertices').click()
    expect(handles).to_have_count(0)
    set_frame(page, 80_000, 320)
    wait_shape(page)
    assert png_size(download(page)) == (80_000, 320)
    page.locator('.format-control label').filter(has_text='SVG').click()
    svg = ET.fromstring(download(page))
    assert (svg.get('width'), svg.get('height')) == ('80000', '320')
    assert len(svg.findall(f'.//{NS}image')) == 4
    assert svg.findall(f'{NS}use') and not svg.findall(f'.//{NS}clipPath')
    mode(page, 'rectangle')
    expect(page.locator('.download-action')).to_be_enabled(timeout=15000)
    assert page.evaluate(SLOTS) == slots

    # A repeated tile edits the original, not just that copy of it.
    mode(page, 'text')
    page.locator('.shape-frame-choice label').filter(has_text='Auto').click()
    text.fill('LOVE')
    wait_shape(page)
    aurora = page.locator('.shape-photo[data-source="sample-aurora"]')
    assert aurora.count() > 1
    aurora.nth(1).locator('..').locator('.photo-options-trigger').click()
    menu = page.locator('.pholo-photo-options')
    menu.get_by_role('button', name='Bigger', exact=True).click()
    wait_shape(page)
    aurora.first.locator('..').locator('.photo-options-trigger').click()
    expect(menu.get_by_role('button', name='Bigger', exact=True)).to_have_attribute('aria-pressed', 'true')
    menu.get_by_role('button', name='Remove photo', exact=True).click()
    wait_shape(page, originals=3)
    expect(aurora).to_have_count(0)
    expect(page.locator('.asset-dock').get_by_alt_text('Aurora', exact=True)).to_have_count(0)
    page.locator('.format-control label').filter(has_text='SVG').click()
    svg = ET.fromstring(download(page))
    assert len(svg.findall(f'.//{NS}image')) == 3
    assert not errors, errors
    page.close()


def mobile(browser, device, base):
    page = browser.new_page(**device, reduced_motion='reduce')
    page.goto(base + '/tools/pholo/?lang=zh-CN', wait_until='domcontentloaded')
    mode(page, 'polygon', touch=True)
    page.get_by_role('button', name='\u8bd5\u7528\u793a\u4f8b', exact=True).tap()
    wait_shape(page)
    page.locator('.mobile-toolbar').get_by_role('button', name='调整', exact=True).tap()
    sheet = page.locator('.mobile-sheet')
    expect(sheet.locator('.shape-frame-choice')).to_be_visible()
    set_frame(page, 1200, 800, chinese=True)
    sheet.get_by_role('button', name='关闭', exact=True).click()
    expect(sheet).to_be_hidden()
    # The preview expands after the sheet releases its height constraint.
    page.wait_for_function("document.querySelector('.shape-world')?.style.top === '0px'")
    wait_shape(page)
    assert_inside_polygon(page)
    point = page.locator('.vertex-handle').first
    point.tap(trial=True)
    handle = point.bounding_box()
    start = {'x': handle['x'] + handle['width'] / 2, 'y': handle['y'] + handle['height'] / 2}
    cdp = page.context.new_cdp_session(page)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [start]})
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': start['x'] - 60, 'y': start['y'] - 25}]})
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    wait_shape(page)
    assert handle['x'] - point.bounding_box()['x'] > 40
    assert_inside_polygon(page)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base', nargs='?', default='http://127.0.0.1:4000')
    parser.add_argument('--chromium', help='Path to a locally installed Chromium-based browser')
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=args.chromium)
        desktop(browser, args.base.rstrip('/'))
        mobile(browser, playwright.devices['Pixel 7'], args.base.rstrip('/'))
        browser.close()
    print('PhoLo passed: multiline spacing, font size, percentage and large exports, polygon dragging, touch, and mode restoration.')


if __name__ == '__main__':
    main()
