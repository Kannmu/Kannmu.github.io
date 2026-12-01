#!/usr/bin/env python3
"""Verify PhoLo's text and polygon canvases against the published build."""

import argparse
import xml.etree.ElementTree as ET

from playwright.sync_api import expect, sync_playwright


STAGE = '.shape-viewport'
PHOTOS = '.shape-photo'
NS = '{http://www.w3.org/2000/svg}'
SLOTS = """() => Array.from(document.querySelectorAll('.layout-frame [data-photo-slot]'),
    photo => [photo.dataset.photoSlot, photo.style.left, photo.style.top, photo.style.width, photo.style.height]).sort()"""


def mode(page, key):
    label = page.locator('.mode-option').filter(has=page.locator(f'input[value={key}]')).locator('label')
    label.click()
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
    assert page.evaluate("""() => {
        const world = document.querySelector('.shape-world').getBoundingClientRect();
        const svg = document.querySelector('.polygon-outline');
        const points = svg.querySelector('polygon').points;
        const canvas = document.createElement('canvas').getContext('2d');
        const edge = svg.viewBox.baseVal.width;
        canvas.beginPath();
        for (let i = 0; i < points.length; i++) {
          const {x, y} = points.getItem(i);
          if (i === 0) canvas.moveTo(x, y); else canvas.lineTo(x, y);
        }
        canvas.closePath();
        return [...document.querySelectorAll('.shape-photo')].every(photo => {
          const box = photo.getBoundingClientRect();
          const xs = [box.left + .04, box.right - .04];
          const ys = [box.top + .04, box.bottom - .04];
          return xs.every(x => ys.every(y => canvas.isPointInPath(
            (x - world.left) * edge / world.width, (y - world.top) * edge / world.height, 'evenodd')));
        });
    }""")


def download(page):
    with page.expect_download() as event:
        page.locator('.download-action:visible').click()
    return event.value.path().read_bytes()


def desktop(browser, base):
    page = browser.new_page(viewport={'width': 1360, 'height': 860}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(base + '/tools/pholo/?lang=en', wait_until='domcontentloaded')
    page.locator('.topbar').get_by_role('button', name='Try demo', exact=True).click()
    expect(page.locator('.download-action')).to_be_enabled(timeout=15000)
    slots = page.evaluate(SLOTS)
    assert len(slots) == 4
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

    mode(page, 'polygon')
    wait_shape(page)
    handles = page.locator('.vertex-handle')
    expect(handles).to_have_count(6)
    assert_inside_polygon(page)
    page.get_by_role('button', name='Add vertex', exact=True).click()
    expect(handles).to_have_count(7)
    page.get_by_role('button', name='Remove vertex', exact=True).click()
    expect(handles).to_have_count(6)
    world = page.locator('.shape-world').bounding_box()
    handle = handles.first.bounding_box()
    page.mouse.move(handle['x'] + handle['width']/2, handle['y'] + handle['height']/2)
    page.mouse.down()
    page.mouse.move(world['x'] + world['width'] * .56, world['y'] + world['height'] * .43, steps=8)
    page.mouse.up()
    wait_shape(page)
    assert_inside_polygon(page)
    before = handles.first.evaluate('el => parseFloat(el.style.top)')
    handles.first.press('ArrowUp')
    assert handles.first.evaluate('el => parseFloat(el.style.top)') < before
    wait_shape(page)
    page.get_by_role('button', name='Edit vertices').click()
    expect(handles).to_have_count(0)
    assert download(page).startswith(b'\x89PNG\r\n\x1a\n')
    page.locator('.format-control label').filter(has_text='SVG').click()
    svg = ET.fromstring(download(page))
    assert len(svg.findall(f'.//{NS}image')) == 4
    assert svg.findall(f'{NS}use') and not svg.findall(f'.//{NS}clipPath')
    mode(page, 'rectangle')
    expect(page.locator('.download-action')).to_be_enabled(timeout=15000)
    assert page.evaluate(SLOTS) == slots

    # A repeated tile edits the original, not just that copy of it.
    mode(page, 'text')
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
    svg = ET.fromstring(download(page))
    assert len(svg.findall(f'.//{NS}image')) == 3
    assert not errors, errors
    page.close()


def mobile(browser, device, base):
    page = browser.new_page(**device, reduced_motion='reduce')
    page.goto(base + '/tools/pholo/?lang=zh-CN', wait_until='domcontentloaded')
    mode(page, 'polygon')
    page.get_by_role('button', name='\u8bd5\u7528\u793a\u4f8b', exact=True).tap()
    wait_shape(page)
    point = page.locator('.vertex-handle').first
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
    print('PhoLo passed: text, polygon, whole photos, shape export, touch and rectangle restoration.')


if __name__ == '__main__':
    main()
