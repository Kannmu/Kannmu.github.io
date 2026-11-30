"""Verify first-load asset boundaries and on-demand publication refresh in Chromium."""

import argparse
import re
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright


CROSSREF = 'https://api.crossref.org/**'
ORCID = 'https://pub.orcid.org/**'


def asset_boundaries(browser, base):
    context = browser.new_context(service_workers='block', reduced_motion='no-preference')
    context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
    page = context.new_page()
    for route, reader, directory in (
        ('/archive/', False, True), ('/Portfolio/', False, True),
        ('/en/genplant/', True, False), ('/404.html', False, True),
    ):
        response = page.goto(base + route, wait_until='domcontentloaded')
        assert response and response.ok, route
        sheets = {urlsplit(url).path for url in page.locator('link[rel="stylesheet"]').evaluate_all('links => links.map(link => link.href)')}
        assert ('/assets/space/css/prose.css' in sheets) == reader, (route, sheets)
        assert ('/assets/space/css/pages.css' in sheets) == directory, (route, sheets)
        expect(page.locator('h1')).to_be_visible()
        if route == '/en/genplant/':
            illustrations = page.locator('.rd-prose img')
            expect(illustrations).to_have_count(3)
            for image in illustrations.all():
                assert urlsplit(image.get_attribute('src')).path.endswith('.webp')
                for name in ('width', 'height'):
                    assert int(image.get_attribute(name)) > 0
                assert image.get_attribute('loading') == 'lazy'
                image.scroll_into_view_if_needed()
                expect(image).to_have_js_property('complete', True)
                assert image.evaluate('image => image.naturalWidth') > 0

    page.goto(base + '/about/')
    progress = page.locator('#readProgress')
    if page.evaluate("CSS.supports('animation-timeline', 'scroll(root block)')"):
        page.evaluate('window.scrollTo(0, document.documentElement.scrollHeight)')
        page.wait_for_function("new DOMMatrixReadOnly(getComputedStyle(document.getElementById('readProgress')).transform).a > 0.95")
        expect(progress).to_be_visible()
        assert progress.evaluate('el => !el.style.transform')
    page.emulate_media(reduced_motion='reduce')
    expect(progress).to_be_hidden()
    context.close()


def directory_assets(browser, base):
    context = browser.new_context(service_workers='block')
    context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
    page = context.new_page()
    directory_urls = set()
    requested = set()
    page.on('request', lambda request: requested.add(urlsplit(request.url).path))
    for locale in ('', '/zh'):
        for route in ('/tools/', '/games/', '/tools/datasets/'):
            requested.clear()
            url = base + locale + route
            response = page.goto(url, wait_until='domcontentloaded')
            assert response and response.ok and page.url == url, url
            sheet = page.locator('link[rel="stylesheet"][href*="/tools/shared/directory.css"]')
            expect(sheet).to_have_count(1)
            expect(sheet).to_have_attribute('href', re.compile(r'directory\.css\?v=[0-9a-f]{12}$'))
            directory_urls.add(sheet.get_attribute('href'))
            if route == '/tools/datasets/':
                assert '/js/site.js' not in requested, requested
                expect(page.locator('script[src*="/js/site.js"]')).to_have_count(0)
                expect(page.locator('.site-footer a[target="_blank"][rel~="noreferrer"]')).to_have_count(3)
                expect(page.locator('[data-dataset-id] a[download]').first).to_be_visible()
    assert len(directory_urls) == 1, directory_urls
    context.close()


def gallery_asset_boundaries(browser, base):
    context = browser.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
    context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
    page = context.new_page()
    requested = []
    page.on('request', lambda request: requested.append(urlsplit(request.url).path))
    page.goto(base + '/Portfolio/#sp-pf-photography')
    thumbnails = page.locator('[data-pf-photo] img')
    assert thumbnails.count() > 0
    for image in thumbnails.all():
        assert image.get_attribute('loading') == 'lazy'
        assert int(image.get_attribute('width')) > 0
        assert int(image.get_attribute('height')) > 0
        image.scroll_into_view_if_needed()
        expect(image).to_have_js_property('complete', True)
        assert image.evaluate('img => img.naturalWidth') > 0
        assert urlsplit(image.evaluate('img => img.currentSrc')).path.startswith('/img/Backgrounds/thumbs/')
    assert not [path for path in requested if path.startswith('/img/Backgrounds/') and path.endswith('.jpg')], requested
    original = page.locator('[data-pf-photo]').first
    original_path = urlsplit(original.evaluate('link => link.href')).path
    with page.expect_response(lambda response: urlsplit(response.url).path == original_path) as response:
        original.click()
    assert response.value.ok and response.value.headers['content-type'].startswith('image/jpeg')
    context.close()


def publication_refresh(browser, base):
    context = browser.new_context(service_workers='block')
    context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
    headers = {'access-control-allow-origin': '*'}
    context.route(ORCID, lambda route: route.fulfill(json={'group': []}, headers=headers))
    requested = []

    def citation_batch(route):
        url = urlsplit(route.request.url)
        args = parse_qs(url.query)
        assert url.path == '/works' and args['select'] == ['DOI,is-referenced-by-count']
        dois = [part.removeprefix('doi:') for part in args['filter'][0].split(',')]
        assert len(dois) == int(args['rows'][0])
        requested.extend(dois)
        items = [{'DOI': doi, 'is-referenced-by-count': 13} for doi in dois]
        route.fulfill(json={'message': {'items': items}}, headers=headers)

    context.route(CROSSREF, citation_batch)
    page = context.new_page()
    bibliographic = []
    page.on('request', lambda request: bibliographic.append(request.url)
            if urlsplit(request.url).hostname in {'pub.orcid.org', 'api.crossref.org'} else None)
    page.goto(base + '/about/#publications', wait_until='networkidle')
    assert not bibliographic, bibliographic
    rows = page.locator('[data-publist] article[data-doi]')
    count = rows.count()
    assert 0 < count <= 25
    refresh = page.get_by_role('button', name='Check for updates')
    status = page.locator('[data-sync-state]')
    expect(refresh).to_be_visible()
    refresh.press('Enter')
    expect(status).to_have_text('Checked for updates.')
    expect(refresh).to_be_focused()
    assert set(requested) == set(rows.evaluate_all('rows => rows.map(row => row.dataset.doi.toLowerCase())'))
    assert len(bibliographic) == 2, bibliographic
    expect(page.locator('[data-metric="citations"]:visible').last).to_have_text(str(count * 13))

    page.goto(base + '/zh/about/#publications')
    page.get_by_role('button', name='检查更新').click()
    expect(status).to_have_text('已检查最新数据。')
    assert len(bibliographic) == 2, bibliographic

    page.evaluate("localStorage.removeItem('kannmu:academic:v3')")
    page.reload()
    before = page.locator('[data-metric="citations"]:visible').last.text_content()
    for pattern in (ORCID, CROSSREF):
        page.route(pattern, lambda route: route.fulfill(status=503, headers=headers))
    page.get_by_role('button', name='检查更新').click()
    expect(status).to_have_text('暂时无法检查更新，请重试。')
    expect(page.locator('[data-metric="citations"]:visible').last).to_have_text(before)
    assert len(bibliographic) == 4, bibliographic
    assert page.evaluate("localStorage.getItem('kannmu:academic:v3')") is None
    assert not page.locator('[data-publist]').get_attribute('aria-busy')
    context.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:4188')
    parser.add_argument('--channel', default='chrome')
    args = parser.parse_args()
    base = args.url.rstrip('/')
    with sync_playwright() as runtime:
        browser = runtime.chromium.launch(channel=args.channel)
        try:
            asset_boundaries(browser, base)
            directory_assets(browser, base)
            gallery_asset_boundaries(browser, base)
            publication_refresh(browser, base)
        finally:
            browser.close()
    print('Performance checks passed: scoped CSS and scripts, gallery thumbnails, and on-demand publication refresh.')


if __name__ == '__main__':
    main()
