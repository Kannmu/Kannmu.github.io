"""Verify first-load asset boundaries and on-demand publication refresh in Chromium."""

import argparse
import json
from pathlib import Path
import re
from urllib.parse import parse_qs, urlsplit

import yaml
from playwright.sync_api import expect, sync_playwright


CROSSREF = 'https://api.crossref.org/**'
ORCID = 'https://pub.orcid.org/**'
PUBLICATION_CACHE = 'kannmu:academic:v4'
CAMERA_CHART = '**/assets/vendor/chart/chart.umd.min.js'


def asset_boundaries(browser, base):
    context = browser.new_context(service_workers='block', reduced_motion='no-preference')
    context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
    page = context.new_page()
    for route, reader, directory in (
        ('/archive/', False, False), ('/zh/archive/', False, False),
        ('/portfolio/', False, True),
        ('/en/genplant/', True, False), ('/zh/2025/10/26/GenPlant/', True, False), ('/404.html', False, True),
    ):
        response = page.goto(base + route, wait_until='domcontentloaded')
        assert response and response.ok, route
        sheets = {urlsplit(url).path for url in page.locator('link[rel="stylesheet"]').evaluate_all('links => links.map(link => link.href)')}
        assert ('/assets/space/css/prose.css' in sheets) == reader, (route, sheets)
        expect(page.locator('head style#reading-fit')).to_have_count(int(reader))
        assert ('/assets/space/css/pages.css' in sheets) == directory, (route, sheets)
        archive_sheet = page.locator('link[rel="stylesheet"][href*="/css/catalog-directory.css"]')
        expect(archive_sheet).to_have_count(int(route.endswith('/archive/')))
        if route.endswith('/archive/'):
            assert archive_sheet.evaluate('link => link.parentElement === document.head && Boolean(link.sheet)')
            expect(archive_sheet).to_have_attribute('href', re.compile(r'catalog-directory\.css\?v=[0-9a-f]{12}$'))
        expect(page.locator('h1')).to_be_visible()
        if reader:
            expect(page.locator('script[src*="/js/article-reader.js"]')).to_have_count(1)
            expect(page.locator('#rd-heading-icon')).to_have_count(1)
            expect(page.locator('.rd-prose .rd-anchor').first).to_be_visible()
            if route == '/en/genplant/':
                assert page.locator('#rd-body p[lang], #rd-body li[lang], #rd-body blockquote[lang], #rd-body dd[lang]').count() == 0
        if route == '/zh/2025/10/26/GenPlant/':
            expect(page.locator('link[href*="post-contents.css"]')).to_have_attribute('href', re.compile(r'post-contents\.css\?v=[0-9a-f]{12}$'))
            expect(page.locator('#rd-toc[data-empty="0"] .rd-toc__a').first).to_be_visible()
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

    for route in ('/about/', '/zh/about/'):
        # A fresh visit should use the WebP directly, preserving the JPEG fallback.
        page.goto(base + route, wait_until='load')
        portrait = page.locator('.about-portrait img')
        expect(portrait).to_have_attribute('src', '/img/Kannmu-Avatar.jpg')
        expect(portrait).to_have_attribute('loading', 'eager')
        expect(portrait).to_have_attribute('fetchpriority', 'high')
        expect(portrait).to_have_attribute('width', '320')
        expect(portrait).to_have_attribute('height', '401')
        assert urlsplit(portrait.evaluate('img => img.currentSrc')).path == '/img/Kannmu-Avatar.webp'
        assert portrait.evaluate('img => img.naturalWidth === 320 && img.naturalHeight === 401')

    progress = page.locator('#readProgress')
    if page.evaluate("CSS.supports('animation-timeline', 'scroll(root block)')"):
        page.evaluate('window.scrollTo(0, document.documentElement.scrollHeight)')
        page.wait_for_function("new DOMMatrixReadOnly(getComputedStyle(document.getElementById('readProgress')).transform).a > 0.95")
        expect(progress).to_be_visible()
        assert progress.evaluate('el => !el.style.transform')
    page.emulate_media(reduced_motion='reduce')
    expect(progress).to_be_hidden()
    context.close()


def native_math_markup(browser, base):
    url = base + '/zh/2023/06/05/UnityShader-Edge-Glowing/'
    host = urlsplit(base).netloc
    # Disable typography requests to check the first document in isolation, not
    # a race between a DevTools evaluation and a fast local stylesheet fetch.
    for without_typography in (True, False):
        with browser.new_context(java_script_enabled=False, viewport={'width': 320, 'height': 700}) as context:
            def load_resource(route):
                request = urlsplit(route.request.url)
                typography = request.path == '/assets/space/css/prose.css'
                if request.netloc != host or (without_typography and typography):
                    route.abort()
                else:
                    route.continue_()

            context.route('**/*', load_resource)
            page = context.new_page()
            response = page.goto(url, wait_until='load')
            assert response and response.ok
            body = page.locator('#rd-body')
            expect(body.locator('math')).to_have_count(4)
            display = body.locator('.katex-display math[display="block"]')
            expect(display).to_have_count(2)
            for index, box in enumerate(display.all(), 1):
                expect(box).to_be_visible()
                expect(box.locator('mtext')).to_have_text(f'({index})')
                assert box.evaluate("math => math.namespaceURI === 'http://www.w3.org/1998/Math/MathML'")
            expect(body.locator('p math')).to_have_count(2)
            expect(body.locator('pre[data-language="glsl"]').first).to_be_visible()
            measure = body.evaluate('el => getComputedStyle(el).getPropertyValue("--rd-measure").trim()')
            assert bool(measure) != without_typography
            for scrollable, must_scroll in (
                (body.locator('.katex-display').last, True),
                (body.locator('.rd-tablewrap').first, not without_typography),
            ):
                assert scrollable.evaluate('el => getComputedStyle(el).overflowX === "auto"')
                if not must_scroll:
                    continue  # Without the table's layout styles, the cells wrap instead.
                assert scrollable.evaluate('el => el.clientWidth < el.scrollWidth')
                scrollable.focus()
                expect(scrollable).to_be_focused()
                scrollable.evaluate('el => el.scrollLeft = 40')
                assert scrollable.evaluate('el => el.scrollLeft > 0')
            for width in (320, 1280):
                page.set_viewport_size({'width': width, 'height': 700})
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), url
            expect(page.locator('script[src*="katex"], script[src*="mathjax"]')).to_have_count(0)


def single_entry_loads(browser, base):
    cases = (
        ('/about/', '/zh/about/', '/js/academic-sync.js'),
        ('/about/', '/zh/about/', '/js/site.js'),
        ('/feed/', '/zh/feed/', '/js/article-reader.js'),
        ('/tools/', '/zh/tools/', '/js/catalog-directory.mjs'),
        ('/games/', '/zh/games/', '/js/catalog-directory.mjs'),
        ('/gyms/', '/zh/gyms/', '/js/catalog-directory.mjs'),
        ('/archive/', '/zh/archive/', '/js/catalog-directory.mjs'),
        ('/games/infinite-castle/', '/games/infinite-castle/zh/', '/games/infinite-castle/app.js'),
        ('/tools/spatial-soundfield/', '/tools/spatial-soundfield/zh/', '/tools/spatial-soundfield/spatial-soundfield.js'),
        ('/en/non-euclidean-dimension/', '/zh/2026/12/01/non-euclidean-dimension/', '/assets/stories/reader.mjs'),
        ('/games/kannmu-world/', '/games/kannmu-world/zh/', '/games/kannmu-world/assets/index-'),
        ('/tools/calcflow/', '/tools/calcflow/zh/', '/tools/calcflow/assets/index-'),
        ('/tools/genplant/', '/tools/genplant/zh/', '/tools/genplant/assets/index-'),
        ('/tools/image-studio/', '/tools/image-studio/zh/', '/tools/image-studio/assets/index-'),
        ('/tools/pholo/', '/tools/pholo/zh/', '/tools/pholo/assets/index-'),
        ('/tools/umh-display/', '/tools/umh-display/zh/', '/tools/umh-display/assets/index-'),
        ('/tools/umh-demo/', None, '/tools/umh-demo/assets/index-'),
        ('/portfolio/dist/', '/portfolio/dist/?lang=zh-CN', '/portfolio/dist/assets/index-'),
    )
    for english, chinese, entry in cases:
        for lang, route in (('en', english), ('zh-CN', chinese)):
            if route is None:
                continue
            with browser.new_context(service_workers='block') as context:
                context.add_cookies([{'name': 'site_lang', 'value': lang, 'url': base + '/'}])
                context.route('**/pagead/js/**', lambda route: route.abort())
                loaded, requested = [], []
                page = context.new_page()

                def is_entry(url):
                    path = urlsplit(url).path
                    return path.startswith(entry) and path.endswith(('.js', '.mjs'))

                page.on('request', lambda request: requested.append(request.url) if is_entry(request.url) else None)
                page.on('response', lambda response: loaded.append(response.status) if is_entry(response.url) else None)
                response = page.goto(base + route, wait_until='load')
                assert response and response.ok, route
                assert page.locator('script[src]').evaluate_all('''(scripts, path) => scripts
                    .filter(script => new URL(script.src).pathname.startsWith(path))
                    .map(script => script.getAttribute('data-cfasync'))''', entry) == ['false'], route
                assert len(requested) == 1 and loaded == [200], (route, requested, loaded)


def article_titles_fit(browser, base):
    with browser.new_context(java_script_enabled=False) as context:
        page = context.new_page()
        for route in ('/archive/', '/zh/archive/'):
            assert page.goto(base + route).ok
            for width in (320, 390, 1280):
                page.set_viewport_size({'width': width, 'height': 750})
                titles = page.locator('[data-toolbox="articles"] .toolbox-card h3')
                assert titles.count() > 0
                assert titles.evaluate_all("""nodes => nodes.every(e =>
                    e.clientWidth && e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1)"""), (route, width)


def offline_tool_startup(browser, base):
    for tool in ('kannmu-skylight', 'kannmu-vector', 'kannmu-stash'):
        with browser.new_context(service_workers='block') as context:
            page = context.new_page()
            context.route('**/pagead/js/**', lambda route: route.abort())
            boot = '/tools/shared/boot.js'
            requests = []
            page.on('request', lambda request: requests.append(urlsplit(request.url).path))
            page.goto(f'{base}/tools/{tool}/', wait_until='domcontentloaded')
            expect(page.locator(f'script[src^="{boot}"]')).to_have_attribute('data-cfasync', 'false')
            page.wait_for_function('mark => performance.getEntriesByName(mark).length > 0', arg=f'kannmu:{tool}:ready')
            entry = urlsplit(page.locator('#tool-app').get_attribute('data-tool-entry')).path
            assert requests.count(boot) == requests.count(entry) == 1, (tool, requests)


def directory_assets(browser, base):
    context = browser.new_context(service_workers='block')
    context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
    page = context.new_page()
    directory_urls = set()
    catalog = context.request.get(base + '/tools/catalog.json').json()['tools']
    datasets = {entry['id']: entry for entry in catalog if entry.get('resources', {}).get('data')}
    requested = set()
    page.on('request', lambda request: requested.add(urlsplit(request.url).path))
    for locale in ('', '/zh'):
        for route in ('/', '/tools/', '/games/', '/tools/datasets/'):
            requested.clear()
            url = base + locale + route
            response = page.goto(url, wait_until='domcontentloaded')
            assert response and response.ok and page.url == url, url
            assert '/js/site.js' not in requested, (url, requested)
            expect(page.locator('script[src*="/js/site.js"]')).to_have_count(0)
            expect(page.locator('.site-footer a[target="_blank"][rel~="noreferrer"]')).to_have_count(3)
            if route == '/':
                expect(page.locator('.station svg')).to_have_count(6)
                assert not any('/img/Backgrounds/' in path for path in requested)
                continue
            sheet = page.locator('link[rel="stylesheet"][href*="/css/catalog-directory.css"]')
            expect(sheet).to_have_count(1)
            expect(sheet).to_have_attribute('href', re.compile(r'directory\.css\?v=[0-9a-f]{12}$'))
            directory_urls.add(sheet.get_attribute('href'))
            if route == '/tools/datasets/':
                download = page.locator('[data-dataset-id] a[download]').first
                download.locator('xpath=ancestor::details/summary').press('Enter')
                expect(download).to_be_visible()
                cards = page.locator('[data-dataset-id]').evaluate_all('''items => Object.fromEntries(items.map(
                    item => [item.dataset.datasetId, item.querySelector('p').textContent.trim()]))''')
                assert cards == {key: (entry['summary']['zh-CN'] if locale else entry['machine_summary'])
                                 for key, entry in datasets.items()}, url
                expect(page.locator('.toolbox svg:not(.ui-icon[aria-hidden="true"][focusable="false"])')).to_have_count(0)
            else:
                expect(page.locator('#toolbox-query')).to_be_visible()
    assert len(directory_urls) == 1, directory_urls
    context.close()


def gallery_asset_boundaries(browser, base):
    def asset_key(url):
        match = re.fullmatch(r'/photos/([0-9a-f]{64}\.webp)', urlsplit(url).path)
        return match[1] if match else url

    def check_webp(response, url):
        assert response, f'No image response for {url}'
        content_type = response.headers.get('content-type', '').split(';')[0]
        assert response.ok and content_type == 'image/webp', (url, response.status, content_type)

    origin = urlsplit(base)[:2]
    repo = Path(__file__).resolve().parents[3]
    config = yaml.safe_load((repo / 'src/data/site.yml').read_text(encoding='utf-8'))
    media_base = config['photography_media_origin'].rstrip('/')
    media_origin = urlsplit(media_base)[:2]
    catalog_url = f'{media_base}/catalog.json'
    # Model a remote addition against the exact build snapshot. In the default
    # smoke run, image requests still verify real CDN WebP responses.
    snapshot = json.loads((repo / 'src/data/site/portfolio_photos.json').read_text(encoding='utf-8'))
    updated = [*snapshot, {**snapshot[0], 'id': 'live-test-addition'}]

    def route_gallery(route):
        request = route.request
        request_origin = urlsplit(request.url)[:2]
        photo = request_origin == media_origin and request.resource_type == 'image' and asset_key(request.url) != request.url
        if request.url == catalog_url:
            route.fulfill(json=updated, headers={'Access-Control-Allow-Origin': '*'})
        elif request.method == 'GET' and (request_origin == origin or photo):
            route.continue_()
        else:
            route.abort()

    for locale, width in (('', 1280), ('/zh', 390)):
        context = browser.new_context(viewport={'width': width, 'height': 844}, service_workers='block')
        context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
        context.route('**/*', route_gallery)
        context.add_init_script('''
            const fetch = window.fetch;
            window.fetch = function(input, ...args) {
              if (new URL(input, location.href).pathname === '/catalog.json') {
                window.initialPhotos = [...document.querySelectorAll('[data-pf-photo] img')];
              }
              return fetch.call(this, input, ...args);
            };
        ''')
        page = context.new_page()
        requested = set()
        responses = {}
        page.on('request', lambda request: requested.add(request.url))
        page.on('response', lambda response: responses.update({response.url: response}))
        url = base + locale + '/portfolio/'
        with page.expect_response(lambda item: item.url == catalog_url) as catalog_response:
            response = page.goto(url, wait_until='domcontentloaded')
        assert response and response.ok, url
        catalog = catalog_response.value.json()
        assert len(catalog) == len(snapshot) + 1, (url, len(catalog))
        expect(page.locator('[data-pf-photo]')).to_have_count(len(catalog))
        expect(page.locator('[data-pf-id="live-test-addition"]')).to_have_count(1)
        assert page.evaluate('n => initialPhotos.length === n && initialPhotos.every(img => img.isConnected)', len(snapshot))
        # Appending the last tile starts a new PhoLo search. Scrolling before it finishes
        # can leave the lazy image outside the viewport when the album changes height.
        expect(page.locator('.pf-grid')).to_have_attribute('data-layout', 'pholo', timeout=15000)

        # The eager exhibit poster contains no artwork. All photos start at thumbnail resolution.
        poster = page.locator('.pf-poster')
        expect(poster).to_have_attribute('fetchpriority', 'high')
        poster.evaluate('img => img.decode()')
        poster_url = poster.evaluate('img => img.currentSrc')
        assert urlsplit(poster_url).path == '/portfolio/gallery/poster.webp'
        assert poster_url in requested
        check_webp(responses.get(poster_url), poster_url)

        tiles = page.locator('#sp-pf-photography [data-pf-tile]')
        grid = tiles.evaluate_all('''tiles => tiles.map(tile => {
          const img = tile.matches('img') ? tile : tile.querySelector('img');
          const link = img?.closest('[data-pf-photo]');
          return img && link ? {
            full: link.href, src: img.src, alt: img.alt, loading: img.loading,
            width: Number(img.getAttribute('width')), height: Number(img.getAttribute('height')),
          } : null;
        })''')
        assert grid, f'No collection thumbnails in {url}'
        for tile in grid:
            assert tile and tile['alt'].strip() and tile['loading'] == 'lazy', (url, tile)
            assert tile['width'] > 0 and tile['height'] > 0, (url, tile)
        assert len(grid) == len(catalog)
        paths = {tile[key] for tile in grid for key in ('src', 'full')}
        invalid = sorted(path for path in paths if urlsplit(path)[:2] != media_origin or asset_key(path) == path)
        assert not invalid, f'Unexpected gallery URLs in {url}: {invalid[:5]}'

        display = {tile['src'] for tile in grid}
        full_only = {tile['full'] for tile in grid} - display
        # Exercise real lazy decoding at both ends without loading every image in large albums.
        thumbnails = page.locator('#sp-pf-photography :is(img[data-pf-tile], [data-pf-tile] img)')
        expect(thumbnails).to_have_count(len(grid))
        target = next((i for i, tile in enumerate(grid)
                       if tile['full'] in full_only and asset_key(tile['full']) != asset_key(tile['src'])), None)
        for index in sorted({0, len(grid) - 1, target or 0}):
            image = thumbnails.nth(index)
            image.scroll_into_view_if_needed()
            expect(image).to_be_in_viewport()
            thumbnail_url = grid[index]['src']
            expect(image).to_have_js_property('complete', True, timeout=15000)
            check_webp(responses.get(thumbnail_url), thumbnail_url)
            assert image.evaluate('img => img.currentSrc') == thumbnail_url, (url, grid[index])
            image.evaluate('img => img.decode()')
        unexpected = sorted(full_only & requested)
        assert not unexpected, f'Full-resolution photos requested before opening the viewer in {url}: {unexpected[:5]}'

        originals = page.locator('#sp-pf-photography [data-pf-photo]')
        expect(originals).to_have_count(len(grid))
        original = originals.nth(target or 0)
        full_url = grid[target or 0]['full']
        expect(original).to_have_js_property('href', full_url)
        expect(original).to_have_accessible_name(grid[target or 0]['alt'])
        if target is not None:
            with page.expect_response(lambda response: response.url == full_url) as loaded:
                original.click()
            check_webp(loaded.value, full_url)
        else:
            original.click()
        viewer = page.locator('#pf-lightbox-image')
        expect(viewer).to_have_js_property('src', full_url)
        viewer.evaluate('img => img.decode()')
        context.close()


def camera_chart_loading(browser, base):
    camera = base + '/tools/camera-prices/'
    viewport = {'width': 390, 'height': 560}
    for locale in ('', 'zh/'):
        context = browser.new_context(viewport=viewport, service_workers='block', accept_downloads=True)
        context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
        page = context.new_page()
        delayed = []
        page.route(CAMERA_CHART, lambda route: delayed.append(route))
        with page.expect_response('**/camera-prices/market.json') as response:
            page.goto(camera + locale + '?market=cn-archive&model=canon-m50', wait_until='domcontentloaded')
        series = response.value.json()['archive']['series']['canon-rp']
        assert series
        search = page.locator('#cp-search')
        wrap = page.locator('[data-chart-wrap]')
        canvas = page.locator('[data-chart]')
        expect(search).to_be_visible()
        expect(wrap).to_be_visible()
        assert wrap.bounding_box()['y'] > viewport['height'] + 200, page.url
        expect(canvas).to_be_hidden()
        assert not delayed, 'Chart.js requested before the chart approached the viewport'

        with page.expect_request(CAMERA_CHART):
            wrap.scroll_into_view_if_needed()
        # A pending chart must not block switching models, viewing data, or downloading it.
        search.fill('canon-rp')
        selected = page.locator('[data-model="canon-rp"]')
        selected.click()
        expect(selected).to_have_attribute('aria-selected', 'true')
        page.locator('[data-history-table] summary').click()
        expect(page.locator('[data-history-table] tbody tr')).to_have_count(len(series))
        with page.expect_download() as download:
            page.locator('[data-csv]').click()
        assert download.value.suggested_filename == 'canon-rp-cn-archive.csv'
        expect(canvas).to_be_hidden()
        assert len(delayed) == 1, 'Expected one lazy Chart.js request'
        delayed[0].continue_()
        expect(canvas).to_be_visible()
        page.wait_for_function('''expected => {
          const points = window.Chart?.getChart(document.querySelector('[data-chart]'))?.data.datasets[0].data;
          return points?.length === expected.length && points.every((point, index) => point.y === expected[index]);
        }''', arg=series)
        assert len(delayed) == 1
        context.close()

    # Missing optional browser APIs or a failed chart download must not hide the price data.
    fallback = browser.new_context(viewport=viewport, service_workers='block')
    fallback.add_init_script("""sessionStorage.setItem('kannmu:detected-language', 'en');
      delete window.IntersectionObserver;
      delete AbortSignal.timeout;""")
    page = fallback.new_page()
    errors = []
    requested = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('request', lambda request: requested.append(urlsplit(request.url).path))
    page.route(CAMERA_CHART, lambda route: route.abort())
    page.goto(camera + '?market=cn-archive&model=fujifilm-x100vi', wait_until='domcontentloaded')
    expect(page.locator('#cp-search')).to_be_visible()
    expect(page.locator('[data-chart-empty]')).to_be_visible()
    assert not any(path.endswith('/chart.umd.min.js') for path in requested), requested
    page.locator('#cp-search').fill('canon-m50')
    with page.expect_request(CAMERA_CHART):
        page.locator('[data-model="canon-m50"]').click()
    expect(page.locator('[data-chart-wrap]')).to_be_hidden()
    page.locator('[data-history-table] summary').click()
    expect(page.locator('[data-history-table] tbody tr').first).to_be_visible()
    expect(page.locator('[data-csv]')).to_be_visible()
    assert not errors, errors
    fallback.close()


def tool_style_layers(browser, base):
    def check_styles(route, paths):
        response = page.goto(base + route)
        assert response and response.ok, page.url
        layers = page.evaluate('''paths => Array.from(document.querySelectorAll('head link[rel="stylesheet"]'))
          .filter(link => paths.includes(new URL(link.href).pathname)).map(link => ({
            path: new URL(link.href).pathname,
            direct: performance.getEntriesByName(link.href)[0]?.initiatorType === 'link',
            ready: Boolean(link.sheet) && !Array.from(link.sheet.cssRules).some(rule => rule instanceof CSSImportRule),
          }))''', paths)
        assert [layer['path'] for layer in layers] == paths, (page.url, layers)
        assert all(layer['direct'] and layer['ready'] for layer in layers), (page.url, layers)

    context = browser.new_context(service_workers='block')
    context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
    page = context.new_page()
    shared = '/tools/shared/life-data.css'
    for slug, file in (
        ('china-holiday-planner', 'style.css'), ('china-photo-light', 'style.css'),
        ('china-trip-weather', 'weather.css'), ('met-chinese-art', 'style.css'),
        ('rmb-trip-fx', 'style.css'),
    ):
        for suffix in ('', 'zh/'):
            check_styles(f'/tools/{slug}/{suffix}', [shared, f'/tools/{slug}/{file}'])
    for slug in ('calcflow', 'image-studio', 'pholo'):
        check_styles(f'/tools/{slug}/', ['/tools/shared/editorial.css'])
    for slug in ('genplant', 'umh-display'):
        check_styles(f'/tools/{slug}/', ['/tools/shared/tool-guide.css'])
    check_styles('/games/t-sim/', ['/games/shared/game-guide.css'])
    for suffix in ('', 'zh/'):
        check_styles(f'/tools/zenmux-balance/{suffix}', [
            '/tools/zenmux-balance/assets/index-nbi4Qka9.css',
            '/tools/zenmux-balance/dashboard.css',
        ])
    page.goto(base + '/tools/camera-prices/')
    expect(page.locator(f'link[href="{shared}"]')).to_have_count(0)
    context.close()


def flight_planner_assets(browser, base):
    root = '/tools/flight-planner/'
    atlas = root + 'earth.webp'
    globe = root + 'globe.mjs'
    three = '/assets/vendor/three/three.module.js'
    sprite = '/tools/shared/icons.svg'
    for suffix, width, fallback in (('', 1280, False), ('zh/', 390, False), ('zh/', 390, True)):
        context = browser.new_context(viewport={'width': width, 'height': 850}, service_workers='block')
        context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
        page = context.new_page()
        requests = []
        page.on('request', lambda request: requests.append(urlsplit(request.url).path))
        if fallback:
            page.route(re.compile(r'/flight-planner/globe\.mjs(?:\?|$)'), lambda route: route.abort())
        response = page.goto(base + root + suffix)
        assert response and response.ok, page.url
        poster = page.locator('[data-fp-poster]')
        expect(poster).to_have_attribute('alt', '')
        expect(poster).to_have_attribute('fetchpriority', 'high')
        assert poster.evaluate('image => image.complete && image.naturalWidth === 2048')
        submit = page.locator('[data-fp-form] button[type="submit"]')
        expect(submit).to_be_enabled()
        map_button = page.locator('[data-fp-load-map]')
        if width < 761:
            expect(map_button).to_be_visible()
            expect(poster).to_be_visible()
            expect(page.locator('[data-fp-stage] canvas')).to_have_count(0)
            result = page.locator('.fp-route-row a').first
            expect(result).to_have_attribute('href', re.compile(r'adultsv2=1'))
            page.locator('[data-fp-form] select[name="adults"]').select_option('2')
            expect(page.locator('[data-fp-stale]')).to_be_visible()
            expect(result).to_have_attribute('href', re.compile(r'adultsv2=1'))
            submit.click()
            expect(page.locator('[data-fp-stale]')).to_be_hidden()
            expect(result).to_have_attribute('href', re.compile(r'adultsv2=2'))
            assert globe not in requests and three not in requests, requests
            map_button.press('Enter')
        if fallback:
            expect(map_button).to_be_hidden()
            expect(page.locator('[data-fp-map-status]')).to_be_focused()
            expect(page.locator('[data-fp-map-status]')).not_to_be_empty()
            expect(poster).to_be_visible()
            expect(submit).to_be_enabled()
            assert three not in requests, requests
        else:
            expect(page.locator('[data-fp-zoom="1"]')).to_be_visible()
            expect(page.locator('[data-fp-stage] canvas')).to_be_visible()
            expect(poster).to_be_hidden()
            assert three in requests, requests
        assert requests.count(globe) == 1, requests
        icon = page.locator('.fp-route-row svg use').first
        expect(icon).to_have_attribute('href', page.locator('[data-flight-planner]').get_attribute('data-icon-url') + '#plane')
        # The atlas is fetched once; each independent SVG fragment reference may
        # trigger a request even though the browser cache reuses its response.
        assert requests.count(atlas) == 1 and requests.count(sprite) >= 1, (suffix, requests)
        context.close()


def publication_refresh(browser, base):
    context = browser.new_context(service_workers='block')
    context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
    headers = {'access-control-allow-origin': '*'}
    extra = '10.1234/browser-refresh-fixture'
    work = {
        'external-ids': {'external-id': [{'external-id-type': 'doi', 'external-id-value': extra}]},
        'title': {'title': {'value': 'Browser refresh test paper'}},
        'type': 'journal-article',
    }
    context.route(ORCID, lambda route: route.fulfill(json={'group': [{'work-summary': [work]}]}, headers=headers))
    requested = []
    crossref_available = False

    def citation_batch(route):
        url = urlsplit(route.request.url)
        args = parse_qs(url.query)
        assert url.path == '/works' and args['select'] == ['DOI,is-referenced-by-count']
        dois = [part.removeprefix('doi:') for part in args['filter'][0].split(',')]
        assert len(set(dois)) == len(dois) == int(args['rows'][0]) <= 25
        requested.extend(dois)
        if not crossref_available:
            route.fulfill(status=503, headers=headers)
            return
        items = [{'DOI': doi, 'is-referenced-by-count': 13} for doi in dois]
        route.fulfill(json={'message': {'items': items}}, headers=headers)

    context.route(CROSSREF, citation_batch)
    page = context.new_page()
    bibliographic = []
    modules = []

    def observe(request):
        url = urlsplit(request.url)
        if url.hostname in {'pub.orcid.org', 'api.crossref.org'}:
            bibliographic.append(request.url)
        if url.path == '/js/fetch-json.mjs':
            modules.append(url.query)

    page.on('request', observe)
    page.goto(base + '/about/#publications', wait_until='networkidle')
    assert not bibliographic and not modules, (bibliographic, modules)
    rows = page.locator('[data-publist] article[data-doi]')
    count = rows.count()
    assert count > 0
    refresh = page.get_by_role('button', name='Check for updates')
    status = page.locator('[data-sync-state]')
    extra_row = page.locator(f'[data-doi="{extra}"]')
    expect(refresh).to_be_visible()
    refresh.press('Enter')
    expect(status).to_have_text('Some results were updated.')
    expect(extra_row).to_have_count(1)
    assert page.evaluate('key => localStorage.getItem(key)', PUBLICATION_CACHE) is None

    requested.clear()
    crossref_available = True
    refresh.press('Enter')
    expect(status).to_have_text('Checked for updates.')
    expect(refresh).to_be_focused()
    expect(extra_row).to_have_count(1)
    expected_dois = rows.evaluate_all('rows => rows.map(row => row.dataset.doi.toLowerCase())')
    assert sorted(requested) == sorted(expected_dois), requested
    assert len(modules) == 1 and re.fullmatch(r'v=[0-9a-f]{12}', modules[0]), modules
    expect(page.locator('[data-metric="citations"]:visible').last).to_have_text(str((count + 1) * 13))
    requests_after_retry = list(bibliographic)

    page.goto(base + '/zh/about/#publications')
    page.get_by_role('button', name='检查更新').click()
    expect(status).to_have_text('已检查最新数据。')
    expect(extra_row).to_have_count(1)
    expect(extra_row.locator('[data-citation-value]:visible')).to_have_text('13')
    expect(page.locator('[data-metric="citations"]:visible').last).to_have_text(str((count + 1) * 13))
    assert bibliographic == requests_after_retry, bibliographic
    assert len(modules) == 1, modules

    page.evaluate('key => localStorage.removeItem(key)', PUBLICATION_CACHE)
    page.reload()
    before = page.locator('[data-metric="citations"]:visible').last.text_content()
    for pattern in (ORCID, CROSSREF):
        page.route(pattern, lambda route: route.fulfill(status=503, headers=headers))
    page.get_by_role('button', name='检查更新').click()
    expect(status).to_have_text('暂时无法检查更新，请重试。')
    expect(page.locator('[data-metric="citations"]:visible').last).to_have_text(before)
    assert len(bibliographic) > len(requests_after_retry), bibliographic
    assert page.evaluate('key => localStorage.getItem(key)', PUBLICATION_CACHE) is None
    assert not page.locator('[data-publist]').get_attribute('aria-busy')
    context.close()


def reader_and_table_interactions(browser, base):
    with browser.new_context(service_workers='block', reduced_motion='reduce') as context:
        context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
        page = context.new_page()
        page.goto(base + '/zh/2023/12/15/OpenGL-Learning/')
        expect(page.locator('#rd-toc-list a').first).to_be_attached()
        # Compare the optimized lookup to a full scan after jumps in both directions,
        # including a hidden heading in the middle of the search range.
        page.evaluate("""async () => {
          const headings = [...document.querySelectorAll('#rd-body h2, #rd-body h3')];
          const links = [...document.querySelectorAll('#rd-toc-list a')];
          const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
          for (const hidden of [false, true]) {
            headings[Math.floor(headings.length / 2)].hidden = hidden;
            for (const part of [0, 0.4, 1, 0.65, 0.1]) {
              scrollTo({ top: document.documentElement.scrollHeight * part, behavior: 'instant' });
              await frame(); await frame();
              const expected = headings.findLastIndex(el => el.getClientRects()[0]?.top <= innerHeight * 0.28);
              const actual = links.findIndex(el => el.getAttribute('aria-current') === 'location');
              if (actual !== expected) throw Error(`Expected section ${expected}, got ${actual}`);
            }
          }
        }""")
        for suffix in ('', 'zh/'):
            page.goto(base + '/tools/ai-modality-map/' + suffix)
            select = page.locator('[data-radar-filter="input_modalities"]')
            expect(select).to_be_visible()
            rows = page.locator('[data-radar-row]')
            snapshot = page.request.get(base + '/tools/ai-modality-map/data.json').json()
            expected = sum('image' in row['cells']['input_modalities'].split('|') for row in snapshot['rows'])
            expect(rows).to_have_count(len(snapshot['rows']))
            expect(select.locator('option[value="image"]')).to_have_text('图像' if suffix else 'Image')
            assert 0 < expected < rows.count()
            select.select_option('image')
            visible = page.locator('[data-radar-row]:not([hidden])')
            expect(visible).to_have_count(expected)
            page.locator('[data-radar-key="context_tokens"] button').click()
            expect(visible).to_have_count(expected)
            page.reload()
            expect(select).to_have_value('image')
            expect(visible).to_have_count(expected)
            page.locator('[data-radar-search]').fill('no-such-model-fixture')
            expect(page.locator('[data-radar-empty]')).to_be_visible()
            page.locator('[data-radar-reset]').click()
            expect(visible).to_have_count(rows.count())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:4188')
    parser.add_argument('--channel', default='chrome')
    args = parser.parse_args()
    base = args.url.rstrip('/')
    with sync_playwright() as runtime:
        browser = runtime.chromium.launch(channel=args.channel, args=['--enable-unsafe-swiftshader'])
        try:
            reader_and_table_interactions(browser, base)
            asset_boundaries(browser, base)
            native_math_markup(browser, base)
            article_titles_fit(browser, base)
            single_entry_loads(browser, base)
            directory_assets(browser, base)
            offline_tool_startup(browser, base)
            gallery_asset_boundaries(browser, base)
            tool_style_layers(browser, base)
            camera_chart_loading(browser, base)
            flight_planner_assets(browser, base)
            publication_refresh(browser, base)
        finally:
            browser.close()
    print('Performance checks passed: scoped assets, static MathML, single entry loads, offline tool startup, gallery thumbnails, lazy camera chart, shared flight map assets, and on-demand publication refresh.')


if __name__ == '__main__':
    main()
