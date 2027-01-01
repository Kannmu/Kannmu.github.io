"""Exercise the integrated album, exhibition and existing dialog in a real browser."""
import argparse
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

from gallery_fixtures import CATALOG_URL, GalleryFixtures, gallery_browser_args


def check_layout(page):
    grid = page.locator('.pf-grid')
    count = int(page.locator('[data-pf-count]').inner_text())
    if count > 1:
        expect(grid).to_have_attribute('data-layout', 'pholo')
    result = grid.evaluate("""grid => {
        const box = grid.getBoundingClientRect();
        const images = [...grid.querySelectorAll('li:not([hidden]) img')];
        const rects = images.map(img => img.getBoundingClientRect());
        const failures = [];
        for (const [i, r] of rects.entries()) {
            const img = images[i];
            const ratio = img.getAttribute('width') / img.getAttribute('height');
            if (r.width <= 0 || r.height <= 0 || Math.abs(r.width - r.height * ratio) > 1 ||
                getComputedStyle(img).objectFit !== 'contain' || getComputedStyle(img).transform !== 'none' ||
                r.left < box.left - 1 || r.right > box.right + 1 || r.top < box.top - 1 || r.bottom > box.bottom + 1)
                failures.push(i);
        }
        rects.sort((a, b) => a.top - b.top);
        for (const [i, a] of rects.entries()) {
            for (let j = i + 1; j < rects.length && rects[j].top < a.bottom; j++) {
                if (a.left < rects[j].right && rects[j].left < a.right) failures.push([i, j]);
            }
        }
        return {count: images.length, failures, bottom: rects.reduce((y, r) => Math.max(y, r.bottom), box.top) - box.bottom};
    }""")
    assert result['count'] == count and not result['failures'] and abs(result['bottom']) < 1, result


def check(browser, base, zh, width):
    ctx = browser.new_context(viewport={'width': width, 'height': 860}, has_touch=True,
                              color_scheme='dark' if zh else 'light', reduced_motion='reduce',
                              service_workers='block')
    gallery = GalleryFixtures(ctx, base)
    ctx.add_init_script("try { sessionStorage.setItem('kannmu:detected-language','en') } catch {}")
    page = ctx.new_page()
    errors, requests = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: requests.append(r.url))
    route = '/zh/portfolio/' if zh else '/portfolio/'
    with page.expect_response(CATALOG_URL) as catalog_response:
        response = page.goto(base + route, wait_until='domcontentloaded')
    assert response and response.ok
    assert catalog_response.value.ok, CATALOG_URL
    canvas = page.locator('.pf-stage canvas')
    room = page.locator('[data-pf-room]')
    viewer = page.locator('#pf-lightbox')
    expect(canvas).to_have_attribute('data-ready', 'true', timeout=60000)
    expect(page.locator('.pf-page')).to_have_attribute('data-catalog-loaded', 'true')
    expect(page.locator('#siteNav a[href="' + route + '"]')).to_have_count(1)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert [url for url in requests if urlsplit(url).path == '/catalog.json'] == [CATALOG_URL]
    check_layout(page)
    years = page.locator('select[data-pf-year]')
    if years.locator('option').count() > 1:
        years.select_option(index=1)
        check_layout(page)
        years.select_option('all')
        check_layout(page)
    ids = page.locator('[data-pf-photo]').evaluate_all('list=>list.map(link=>link.dataset.pfId)')
    start = canvas.get_attribute('data-photo')
    assert start in ids
    room.locator('[data-next]').click()
    expect(canvas).to_have_attribute('data-photo', ids[(ids.index(start) + 1) % len(ids)])
    room.locator('[data-prev]').click()
    expect(canvas).to_have_attribute('data-photo', start)
    room.locator('[data-reset]').click()
    before = canvas.screenshot()
    rect = canvas.bounding_box()
    x,y = rect['x'] + rect['width']*.6, rect['y'] + rect['height']*.5
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x-rect['width']*.4,y+30,steps=5)
    page.mouse.up()
    page.wait_for_timeout(350)
    assert canvas.screenshot() != before
    room.locator('[data-reset]').click()
    frames = room.locator('select[data-frame]')
    codes = frames.locator('option').all_text_contents()
    assert codes == ['A01','A02','A03','B01','B02','B03','C01','C02']
    for code in codes:
        frames.select_option(code)
        expect(canvas).to_have_attribute('data-view',code)
        canvas.click()
        expect(viewer).to_be_visible()
        expect(viewer.locator('[data-pf-install]')).to_contain_text(code)
        page.keyboard.press('Escape')
        expect(canvas).to_be_focused()
    room.locator('button[data-view="zone"]').click()
    expect(canvas).to_have_attribute('data-view','zone')
    room.locator('button[data-view="archive"]').click()
    expect(canvas).to_have_attribute('data-album','full',timeout=180000)
    page.wait_for_timeout(350)
    # Centre of an occupied cell on the first sheet, independent of viewport dimensions.
    box = canvas.bounding_box()
    pixels = min(box['width']/4.35,box['height']/2.68)
    canvas.click(position={'x':box['width']/2-.735*pixels,'y':box['height']/2-.606*pixels})
    expect(viewer).to_be_visible()
    page.keyboard.press('ArrowRight')
    picked = viewer.locator('[data-pf-id-label]').inner_text()
    viewer.locator('[data-pf-install]').click()
    expect(canvas).to_have_attribute('data-view','C02')
    expect(canvas).to_have_attribute('data-photo',picked)
    room.locator('.pf-jump').click()
    expect(page.locator('#sp-pf-photography')).to_be_in_viewport()
    page.locator('[data-pf-tile] a').first.click()
    expect(viewer).to_be_visible()
    viewer.locator('[data-pf-install]').click()
    expect(canvas).to_have_attribute('data-photo', ids[0])
    expect(canvas).to_be_in_viewport()
    assert not errors,errors
    gallery.assert_clean()
    print('PASS', route, width, len(ids), 'photos, 8 frames, orbit, table and grid installation')
    ctx.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:4188')
    parser.add_argument('--channel',default='chrome')
    args=parser.parse_args()
    base=args.url.rstrip('/')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=args.channel,args=['--enable-unsafe-swiftshader', *gallery_browser_args(base)])
        for zh, width in [(False,1440),(True,390)]:
            check(browser,base,zh,width)
        context = browser.new_context(service_workers='block')
        gallery = GalleryFixtures(context, base)
        page = context.new_page()
        page.add_init_script("Object.defineProperty(window, 'WebGL2RenderingContext', {value:undefined})")
        page.goto(base+'/zh/portfolio/',wait_until='domcontentloaded')
        expect(page.locator('[data-room-status]')).not_to_be_empty(timeout=20000)
        expect(page.locator('.pf-poster')).to_be_visible()
        check_layout(page)
        page.locator('[data-pf-photo]').first.click()
        expect(page.locator('#pf-lightbox')).to_be_visible()
        gallery.assert_clean()
        print('PASS no-WebGL fallback')
        browser.close()
