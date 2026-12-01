#!/usr/bin/env python3
"""Exercise PhoLo imports and inline canvas interactions against a local site preview."""

import argparse
import base64
from contextlib import contextmanager

from playwright.sync_api import TimeoutError as PlaywrightTimeoutError, expect, sync_playwright


VIEWPORT = '.canvas-viewport'
FRAME = '.layout-frame'
PHOTO = '.layout-photo'
PHOTO_BUTTON = '[data-photo-id]'
MODE = '.layout-order .select-trigger'
FIT = '.canvas-zoom-fit'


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


def size(spec):
    return f'{spec[2]}x{spec[3]}'


ORDER_LABELS = {
    'auto': ('Auto', '自动'),
    'rows': ('Keep photo order', '按顺序排'),
    'column': ('Single column', '单列长图'),
    'row': ('Single row', '单行长图'),
    'manual': ('Manual layout', '手动排版'),
}


def order_label(page, value):
    return ORDER_LABELS[value][page.locator('html').get_attribute('lang') == 'zh-CN']


@contextmanager
def adjust_controls(page):
    mobile = page.locator('.mobile-toolbar')
    if not mobile.is_visible():
        yield
        return
    sheet = page.locator('.mobile-sheet')
    mobile.get_by_role('button', name='调整' if order_label(page, 'auto') == '自动' else 'Adjust').click()
    try:
        expect(sheet).to_be_visible()
        yield
    finally:
        sheet.locator('.sheet-surface > header button').click()
        expect(sheet).to_be_hidden()


def select_order(page, value):
    label = order_label(page, value)
    with adjust_controls(page):
        page.locator(MODE).click()
        page.locator('.select-listbox').get_by_role('option', name=label, exact=True).click()
        expect(page.locator(MODE)).to_have_text(label)


def check_order(page, value):
    with adjust_controls(page):
        expect(page.locator(MODE)).to_have_text(order_label(page, value))


def select_frame(page, label):
    with adjust_controls(page):
        page.locator('.layout-frame-size .select-trigger').click()
        page.locator('.select-listbox').get_by_role('option', name=label, exact=True).click()
        expect(page.locator('.layout-frame-size .select-trigger')).to_have_text(label)


def check_ratio(page, aspect, selector=FRAME):
    page.wait_for_function("""({ selector, aspect }) => {
      const frame = document.querySelector(selector)?.getBoundingClientRect();
      return frame && frame.height > 1 && Math.abs(frame.width / frame.height - aspect) < .002;
    }""", arg=dict(selector=selector, aspect=aspect))


def check_layout(page, specs):
    expect(page.locator(PHOTO)).to_have_count(len(specs))
    # Fixture dimensions identify photos independently of their alt labels or DOM order.
    page.wait_for_function("""expected => {
      const entries = [...document.querySelectorAll('.layout-photo')];
      const dimensions = entries.map(photo => `${photo.naturalWidth}x${photo.naturalHeight}`).sort();
      return JSON.stringify(dimensions) === JSON.stringify(expected);
    }""", arg=sorted(map(size, specs)))
    expect(page.locator('.layout-stage .search-state:not(.active)')).to_have_count(1)
    # Exclude the first frame before both the canvas and its photos are sized.
    page.wait_for_function("""() => {
      const frame = document.querySelector('.layout-frame');
      const rect = frame.getBoundingClientRect();
      const coverage = [...frame.querySelectorAll('.layout-photo')].reduce((area, photo) => {
        const box = photo.getBoundingClientRect();
        return area + box.width * box.height;
      }, 0) / (rect.width * rect.height);
      return Math.max(rect.width, rect.height) > 32 && coverage > 0.05 &&
        frame.getAnimations().every(animation => animation.playState === 'finished' || animation.playState === 'idle');
    }""")
    expect(page.locator('.layout-preview-dialog, .order-dialog')).to_have_count(0)


def check_strip(page, specs, axis):
    check_layout(page, specs)
    page.wait_for_function("""({axis, ordered}) => {
      const rects = [...document.querySelectorAll('.layout-photo')].map(photo => {
        const { x, y, width, height } = photo.getBoundingClientRect();
        return { photo: `${photo.naturalWidth}x${photo.naturalHeight}`,
          start: axis === 'x' ? x : y, end: axis === 'x' ? x + width : y + height,
          cross: axis === 'x' ? y : x, size: axis === 'x' ? height : width };
      }).sort((a, b) => a.start - b.start);
      const gaps = rects.slice(1).map((rect, i) => rect.start - rects[i].end);
      return rects.length === ordered.length && rects.every((rect, i) =>
        rect.photo === ordered[i] && Math.abs(rect.cross - rects[0].cross) < 1 &&
        Math.abs(rect.size - rects[0].size) < 1) &&
        gaps.every(gap => gap >= -0.5 && Math.abs(gap - gaps[0]) < 1);
    }""", arg=dict(axis=axis, ordered=list(map(size, specs))))


SLOTS = """() => {
  const frame = document.querySelector('.layout-frame').getBoundingClientRect();
  return Object.fromEntries([...document.querySelectorAll('.layout-photo')].map(photo => {
    const { x, y, width, height } = photo.getBoundingClientRect();
    return [`${photo.naturalWidth}x${photo.naturalHeight}`,
      [(x - frame.x) / frame.width, (y - frame.y) / frame.height,
       width / frame.width, height / frame.height]];
  }));
}"""


def check_slots(page, expected):
    # Compare in scene coordinates, independent of the viewport's zoom and pan.
    try:
        page.wait_for_function(f"""expected => {{
          const actual = ({SLOTS})();
          return Object.keys(actual).length === Object.keys(expected).length &&
            Object.entries(expected).every(([key, box]) => actual[key]?.every(
              (value, i) => Math.abs(value - box[i]) < 0.003));
        }}""", arg=expected, timeout=5000)
    except PlaywrightTimeoutError as error:
        raise AssertionError((expected, page.evaluate(SLOTS))) from error


def position(page, selector):
    box = page.locator(selector).bounding_box()
    assert box is not None, selector
    return box


def canvas_point(page, x_ratio=0.55, y_ratio=0.53):
    viewport = position(page, VIEWPORT)
    frame = position(page, FRAME)
    area = dict(left=max(viewport['x'], frame['x']), top=max(viewport['y'], frame['y']),
                right=min(viewport['x'] + viewport['width'], frame['x'] + frame['width']),
                bottom=min(viewport['y'] + viewport['height'], frame['y'] + frame['height']))
    assert area['left'] < area['right'] and area['top'] < area['bottom'], (viewport, frame)
    return (area['left'] + (area['right'] - area['left']) * x_ratio,
            area['top'] + (area['bottom'] - area['top']) * y_ratio)


def check_pointer_zoom_and_pan(page, original):
    page.wait_for_function("""() => {
      const f = document.querySelector('.layout-frame')?.getBoundingClientRect();
      const v = document.querySelector('.canvas-viewport');
      return !!f && !!v && v.clientWidth > 100 && v.clientHeight > 100 && f.width > 100 && f.height > 100;
    }""")
    x, y = canvas_point(page)
    frame = position(page, FRAME)
    anchor_x = (x - frame['x']) / frame['width']
    anchor_y = (y - frame['y']) / frame['height']
    page.mouse.move(x, y)
    page.keyboard.down('Control')
    try:
        page.mouse.wheel(0, -460)
    finally:
        page.keyboard.up('Control')
    page.wait_for_function("""width => document.querySelector('.layout-frame')
      .getBoundingClientRect().width > width * 1.2""", arg=frame['width'])
    page.wait_for_function("""({x, y, anchorX, anchorY}) => {
      const f = document.querySelector('.layout-frame').getBoundingClientRect();
      return Math.abs(f.x + anchorX * f.width - x) < 3 && Math.abs(f.y + anchorY * f.height - y) < 3;
    }""", arg=dict(x=x, y=y, anchorX=anchor_x, anchorY=anchor_y))
    check_slots(page, original)

    zoomed = position(page, FRAME)
    page.locator(VIEWPORT).focus()
    page.mouse.move(x, y)
    page.keyboard.down('Space')
    try:
        page.mouse.down()
        page.mouse.move(x - 40, y - 48, steps=10)
        page.mouse.up()
    finally:
        page.keyboard.up('Space')
    page.wait_for_function("""before => {
      const f = document.querySelector('.layout-frame').getBoundingClientRect();
      return f.x < before.x - 20 && f.y < before.y - 20 && Math.abs(f.width - before.width) < 1;
    }""", arg=zoomed)
    expect(page.locator(MODE)).to_contain_text('Auto')
    check_slots(page, original)
    page.locator(FIT).click()
    page.wait_for_function("""width => Math.abs(document.querySelector('.layout-frame')
      .getBoundingClientRect().width - width) < 1""", arg=frame['width'])
    check_slots(page, original)


def check_strip_wheel(page, axis):
    x, y = canvas_point(page)
    viewport, frame = position(page, VIEWPORT), position(page, FRAME)
    length = 'width' if axis == 'x' else 'height'
    # Accept full-image strip defaults too, then enlarge enough for the ordinary wheel assertion.
    if frame[length] <= viewport[length] + 60:
        page.mouse.move(x, y)
        page.keyboard.down('Control')
        try:
            page.mouse.wheel(0, -540)
        finally:
            page.keyboard.up('Control')
        page.wait_for_function("""length => {
          const canvas = document.querySelector('.layout-frame').getBoundingClientRect();
          const viewport = document.querySelector('.canvas-viewport').getBoundingClientRect();
          return canvas[length] > viewport[length] + 60;
        }""", arg=length)
        x, y = canvas_point(page)
        frame = position(page, FRAME)
    page.mouse.move(x, y)
    page.mouse.wheel(0 if axis == 'y' else 300, 300 if axis == 'y' else 0)
    page.wait_for_function("""({axis, length, frame}) => {
      const current = document.querySelector('.layout-frame').getBoundingClientRect();
      return current[axis] < frame[axis] - 12 && Math.abs(current[length] - frame[length]) < 1;
    }""", arg=dict(axis=axis, length=length, frame=frame))


def photo_button(page, spec):
    # Select the image button by fixture pixels, not by render/DOM order.
    photo_id = page.locator(PHOTO_BUTTON).evaluate_all("""(buttons, key) => {
      return buttons.find(button => {
        const img = button.matches('img.layout-photo') ? button : button.querySelector('img.layout-photo');
        return img && `${img.naturalWidth}x${img.naturalHeight}` === key;
      })?.dataset.photoId;
    }""", size(spec))
    assert photo_id, spec
    return page.locator(f'[data-photo-id="{photo_id}"]')


TILING = """() => {
  const frame = document.querySelector('.layout-frame').getBoundingClientRect();
  const boxes = [...document.querySelectorAll('.layout-photo')].map(photo => photo.getBoundingClientRect());
  const epsilon = 0.75;
  const valid = boxes.every(box => box.width > 0 && box.height > 0 &&
    box.left >= frame.left - epsilon && box.right <= frame.right + epsilon &&
    box.top >= frame.top - epsilon && box.bottom <= frame.bottom + epsilon);
  const gaps = [];
  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i];
    for (let j = i + 1; j < boxes.length; j++) {
      const b = boxes[j];
      const x = Math.max(a.left, b.left) - Math.min(a.right, b.right);
      const y = Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom);
      if (x < -epsilon && y < -epsilon) return {valid: false};
      if (x < -epsilon) gaps.push(y);
      if (y < -epsilon) gaps.push(x);
    }
  }
  return {valid, gap: Math.min(...gaps) / frame.width};
}"""


def check_tiling(page, gap):
    page.wait_for_function(f"""expected => {{
      const result = ({TILING})();
      return result.valid && Number.isFinite(result.gap) && Math.abs(result.gap - expected) < 0.003;
    }}""", arg=gap)


def check_swap(page, specs, gesture, *, pair=(0, 1), mode='auto'):
    page.locator(FIT).click()
    original = page.evaluate(SLOTS)
    initial = page.evaluate(TILING)
    assert initial['valid'] and initial['gap'] > 0, initial
    first, second = (size(specs[index]) for index in pair)
    expected = list(specs)
    a, b = pair
    expected[a], expected[b] = expected[b], expected[a]
    source, target = (photo_button(page, specs[index]) for index in pair)
    if gesture == 'touch':
        source.tap()
        target.tap()
    elif gesture == 'keyboard':
        source.press('ArrowDown' if mode == 'column' else 'ArrowRight')
    else:
        source_box, target_box = source.bounding_box(), target.bounding_box()
        assert source_box and target_box
        page.mouse.move(source_box['x'] + source_box['width'] / 2, source_box['y'] + source_box['height'] / 2)
        page.mouse.down()
        x, y = target_box['x'] + target_box['width'] / 2, target_box['y'] + target_box['height'] / 2
        page.mouse.move(x, y, steps=12)
        ghost = page.locator('.pholo-drag-ghost')
        expect(ghost).to_be_visible()
        expect(source.locator('img')).to_have_css('visibility', 'hidden')
        expect(target.locator('..')).to_have_class(r'canvas-photo-tile layout-photo-slot is-drop-target')
        page.wait_for_function("""id => {
          const slot = document.querySelector(`[data-photo-slot="${CSS.escape(id)}"]`);
          return slot && Number(getComputedStyle(slot, '::after').opacity) >= .99;
        }""", arg=target.get_attribute('data-photo-id'), timeout=3000)
        page.wait_for_function("""([x, y]) => {
          const box = document.querySelector('.pholo-drag-ghost')?.getBoundingClientRect();
          return box && Math.abs(box.x + box.width / 2 - x) < 2 && Math.abs(box.y + box.height / 2 - y) < 2;
        }""", arg=[x, y])
        check_slots(page, original)
        page.mouse.up()
        expect(ghost).to_have_count(0)
    check_order(page, 'manual' if mode == 'auto' else mode)
    check_layout(page, specs)
    check_tiling(page, initial['gap'])
    left, right = specs[a], specs[b]
    if left[2] * right[3] == left[3] * right[2]:
        check_slots(page, {**original, first: original[second], second: original[first]})
    else:
        # Different proportions may alter both slot sizes. The split separating
        # the two leaves must still put each photo on the other's former side.
        current = page.evaluate(SLOTS)
        def before(slots, a, b, axis):
            return slots[a][axis] + slots[a][axis + 2] <= slots[b][axis] + 0.003
        assert any(before(original, a, b, axis) and before(current, b, a, axis)
                   for axis in (0, 1) for a, b in ((first, second), (second, first))), (original, current)
    if mode == 'auto':
        select_order(page, 'auto')
        check_layout(page, specs)
        check_slots(page, original)
    else:
        check_strip(page, expected, 'y' if mode == 'column' else 'x')
    return expected


def check_no_overflow(page):
    assert page.evaluate("""() => {
      const root = document.documentElement;
      return root.scrollWidth <= root.clientWidth + 1;
    }""")
    for selector in (VIEWPORT, FIT):
        box = position(page, selector)
        width = page.evaluate('document.documentElement.clientWidth')
        assert box['x'] >= -1 and box['x'] + box['width'] <= width + 1, (width, selector, box)


def check_photo_tools(page, specs):
    source = photo_button(page, specs[0])
    slot = source.locator('..')
    trigger = slot.locator('.photo-options-trigger')
    page.mouse.move(1, 1)
    expect(trigger).to_have_css('opacity', '0')
    slot.hover()
    expect(trigger).to_have_css('opacity', '1')

    original = page.evaluate(SLOTS)
    grip = slot.locator('[data-photo-grip]')
    grip.hover()
    page.mouse.down()
    start = grip.bounding_box()
    page.mouse.move(start['x'] - 35, start['y'] + 24)
    expect(page.locator('.pholo-drag-ghost')).to_be_visible()
    page.keyboard.press('Escape')
    expect(page.locator('.pholo-drag-ghost')).to_have_count(0)
    page.mouse.up()
    check_slots(page, original)

    trigger.press('Enter')
    menu = page.locator('.pholo-photo-options')
    expect(menu).to_be_visible()
    expect(menu.get_by_role('button', name='Default', exact=True)).to_be_focused()
    page.keyboard.press('Escape')
    expect(menu).to_have_count(0)
    expect(trigger).to_be_focused()
    trigger.press('Enter')
    menu.get_by_role('button', name='Bigger', exact=True).click()
    check_layout(page, specs)
    trigger.press('Enter')
    expect(menu.get_by_role('button', name='Bigger', exact=True)).to_have_attribute('aria-pressed', 'true')
    menu.get_by_role('button', name='Remove photo', exact=True).click()
    check_layout(page, specs[1:])
    expect(page.locator('.asset-dock .asset-tile')).to_have_count(len(specs) - 1)
    expect(page.locator('.asset-dock').get_by_alt_text(specs[0][0].split('.')[0])).to_have_count(0)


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
    select_frame(page, '16 : 9')
    check_ratio(page, 16 / 9)
    check_order(page, 'auto')
    select_frame(page, '自动')
    check_no_overflow(page)

    page.get_by_role('button', name='\u56fe\u7247', exact=True).tap()
    sheet = page.locator('.mobile-sheet')
    expect(sheet).to_be_visible()
    second_specs = [('more-a.png', 'image/png', 60, 90), ('more-b.png', 'image/png', 96, 60)]
    second_batch = photos(page, *second_specs)
    second_batch.append(dict(name='invalid.jpg', mimeType='image/jpeg', buffer=b'not a photo'))
    select(page, sheet.locator('.tool-actions').get_by_label(add_label, exact=True), second_batch, tap)
    expect(sheet).to_be_hidden()
    uploaded = first_specs + second_specs
    check_layout(page, uploaded)
    # Swap the two portrait fixtures. Returning to Auto restores the arrangement,
    # but the ordered modes must still use the new photo order.
    manual = check_swap(page, uploaded, 'touch', pair=(0, 3))
    manual = check_swap(page, manual, 'touch', pair=(1, 2))
    select_order(page, 'column')
    check_strip(page, manual, 'y')
    check_no_overflow(page)
    select_order(page, 'row')
    check_strip(page, manual, 'x')
    check_no_overflow(page)

    select_order(page, 'auto')
    check_layout(page, uploaded)
    tile = photo_button(page, uploaded[0])
    trigger = tile.locator('..').locator('.photo-options-trigger')
    expect(trigger).to_have_css('opacity', '0')
    tile.tap()
    expect(trigger).to_have_css('opacity', '1')
    trigger.tap()
    expect(page.locator('.pholo-photo-options')).to_be_visible()
    page.locator('.pholo-photo-options').get_by_role('button', name='\u5927\u4e00\u70b9', exact=True).tap()
    expect(page.locator('.pholo-photo-options')).to_have_count(0)

    page.reload(wait_until='domcontentloaded')
    select(page, stage.get_by_label(add_label, exact=True), first_batch[:1], tap)
    expect(stage.get_by_alt_text('portrait')).to_be_visible()
    select_frame(page, '16 : 9')
    check_ratio(page, 16 / 9, '.single-photo-tile')
    select_frame(page, '自动')
    select(page, stage.get_by_label('\u7ee7\u7eed\u6dfb\u52a0\u56fe\u7247', exact=True), first_batch[1:], tap)
    check_layout(page, first_specs)
    check_no_overflow(page)
    assert not errors, errors
    page.close()


def check_desktop(browser, base):
    page = browser.new_page(viewport={'width': 1280, 'height': 800}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(base + '/tools/pholo/?lang=en', wait_until='domcontentloaded')
    specs = [('z-first.png', 'image/png', 80, 80), ('a-second.jpg', 'image/jpeg', 100, 100),
             ('m-third.png', 'image/png', 120, 120), ('b-fourth.png', 'image/png', 140, 140)]
    picker = page.locator('.asset-dock .tool-actions').get_by_label('Add photos', exact=True)
    select(page, picker, photos(page, *specs), lambda control: control.press('Enter'))
    check_layout(page, specs)
    assert picker.evaluate('input => input.files.length') == 0
    expect(page.locator(MODE)).to_contain_text('Auto')
    expect(page.locator('.canvas-toolbar select')).to_have_count(0)
    auto = page.evaluate(SLOTS)
    select_frame(page, '16 : 9')
    check_ratio(page, 16 / 9)
    check_order(page, 'auto')
    select_order(page, 'rows')
    check_ratio(page, 16 / 9)
    select_order(page, 'auto')
    check_ratio(page, 16 / 9)
    select_frame(page, 'Auto')
    check_layout(page, specs)
    check_slots(page, auto)
    check_pointer_zoom_and_pan(page, auto)
    for order, axis in (('column', 'y'), ('row', 'x')):
        select_order(page, order)
        check_strip(page, specs, axis)
        check_strip_wheel(page, axis)
        check_strip(page, specs, axis)
    select_order(page, 'auto')
    check_layout(page, specs)
    check_slots(page, auto)
    manual = check_swap(page, specs, 'mouse')
    select_order(page, 'column')
    check_strip(page, manual, 'y')
    check_swap(page, manual, 'keyboard', mode='column')
    select_order(page, 'auto')
    check_layout(page, specs)
    check_photo_tools(page, specs)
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
        check_desktop(browser, base)
        device = playwright.devices['iPhone 13']
        check_mobile(browser, base, device)
        check_mobile(browser, base, {**device, 'viewport': {'width': 320, 'height': 700}})
        browser.close()
    print('PhoLo passed: imports, zoom and pan, strips, swaps, drag preview and photo controls at desktop, 390px and 320px.')


if __name__ == '__main__':
    main()
