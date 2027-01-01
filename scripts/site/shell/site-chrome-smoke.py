"""Browser regression for the shared site shell. Run against a built Astro site."""

import argparse
from pathlib import Path
import re
import sys
from urllib.parse import parse_qs, urlencode, urlsplit

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from portfolio.gallery_fixtures import CATALOG_URL, GalleryFixtures, assert_webp_response, gallery_browser_args, is_loopback


STYLE = '''el => {
  const style = getComputedStyle(el);
  return [style.fontFamily, style.fontSize, style.fontWeight, style.letterSpacing,
          style.borderRadius, el.getBoundingClientRect().height];
}'''
ROUTES = dict(zip(('/', '/tools/', '/games/', '/gyms/', '/archive/', '/portfolio/', '/about/'),
                  ('Home', 'Tools', 'Games', 'Gyms', 'Articles', 'Photography', 'About')))
ZH_LABELS = ('首页', '工具', '游戏', '训练场', '文章', '摄影', '关于')


def breakpoint_focus(page):
    wide = {'width': 961, 'height': 780}
    narrow = {'width': 390, 'height': 780}
    nav = page.locator('#siteNav')
    burger = page.locator('#navBurger')
    links = nav.locator('a')
    page.set_viewport_size(wide)
    expect(burger).to_be_hidden()
    expect(nav).to_be_visible()
    assert page.evaluate('document.querySelector(".site-tools").getBoundingClientRect().right <= innerWidth')
    assert nav.locator('a .ui-icon').evaluate_all('icons => icons.length >= 7 && icons.every(svg => svg.getBoundingClientRect().width > 0 && svg.getBBox().width > 0)')
    links.nth(3).focus()
    page.set_viewport_size(narrow)
    expect(nav).to_be_hidden()
    expect(burger).to_be_focused()
    page.set_viewport_size(wide)
    expect(burger).to_be_hidden()
    expect(links.first).to_be_focused()
    page.set_viewport_size(narrow)
    expect(burger).to_be_visible()
    burger.press('Enter')
    expect(links.first).to_be_focused()
    links.nth(3).focus()
    page.set_viewport_size(wide)
    expect(burger).to_be_hidden()
    expect(links.nth(3)).to_be_focused()


def check(base, browser):
    context = browser.new_context(viewport={'width': 1280, 'height': 850},
                                  color_scheme='light', service_workers='block')
    context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
    gallery = GalleryFixtures(context, base)
    # The shell does not depend on the availability of the bibliographic APIs.
    for pattern in ('https://pub.orcid.org/**', 'https://api.crossref.org/**'):
        context.route(pattern, lambda route: route.fulfill(json={}, headers={'access-control-allow-origin': '*'}))
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    requests = []
    page.on('request', lambda request: requests.append(urlsplit(request.url).path))

    def visit(route):
        response = page.goto(base + route, wait_until='domcontentloaded')
        assert response and response.ok, route
        expect(page.locator('#siteHeader')).to_have_class(re.compile(r'\bnav-ready\b'))
        expect(page.locator('#searchOpen')).to_be_visible()

    for width, path in ((1000, '/about/'), (390, '/zh/about/')):
        page.set_viewport_size({'width': width, 'height': 850})
        visit(path)
        keys = page.locator('.profile-keys a')
        expect(keys).to_have_count(8)
        expect(page.locator('.profile-panel:visible')).to_have_count(7)
        expect(page.locator('.research-keys a svg.research-art:visible')).to_have_count(4)
        page.emulate_media(reduced_motion='reduce')
        for key in keys.all():
            fragment = key.get_attribute('href')
            key.press('Enter')
            expect(page).to_have_url(base + path + fragment)
            expect(page.locator(fragment)).to_be_in_viewport()
            expect(key).to_have_attribute('aria-current', 'location')
            expect(page.locator('.profile-panel:visible')).to_have_count(7)
        page.goto(base + path + '#projects')
        expect(page.locator('#projects')).to_be_in_viewport()
        expect(keys.nth(1)).to_have_attribute('aria-current', 'location')
        page.locator('.research-keys a').nth(1).click()
        expect(page.locator('#research-gaze')).to_be_in_viewport()
        assert page.locator('#research-gaze').bounding_box()['y'] >= page.locator('.profile-keys').bounding_box()['height']
        page.emulate_media(reduced_motion='no-preference')
    page.set_viewport_size({'width': 1280, 'height': 850})

    # Visiting a page (and even opening an empty search) should not load search data or helpers.
    visit('/')
    search_assets = ('/js/article-search.mjs', '/js/fetch-json.mjs', '/search.json')
    assert '/js/site-search.js' not in requests, requests
    assert not any(asset in requests for asset in search_assets), requests
    with page.expect_request('**/js/site-search.js*'):
        page.locator('#searchOpen').click()
    expect(page.locator('#search-input')).to_be_focused()
    assert not any(asset in requests for asset in search_assets), requests
    page.route('**/search.json', lambda route: route.fulfill(status=503), times=1)
    page.locator('#search-input').fill('zzzz-no-article')
    status = page.locator('#search-status')
    expect(status).to_have_text('Search is temporarily unavailable.')
    archive = page.locator('[data-search-archive]')
    expect(archive).to_have_attribute('href', base + '/archive/?q=zzzz-no-article')
    page.locator('[data-search-retry]').click()
    expect(status).to_have_text('No results found.')
    expect(archive).to_have_attribute('href', base + '/archive/')
    expect(page.locator('#search-input')).to_be_focused()
    assert requests.count('/js/article-search.mjs') == 1, requests
    assert requests.count('/js/fetch-json.mjs') == 1, requests
    assert requests.count('/search.json') == 2, requests
    page.keyboard.press('Escape')
    search = page.locator('#searchPage')
    opener = page.locator('#searchOpen')
    expect(opener).to_be_focused()
    opener.press('Enter')
    assert requests.count('/js/site-search.js') == 1
    search.get_by_role('button', name='Close search').press('Space')
    expect(search).to_be_hidden()
    expect(opener).to_be_focused()

    by_locale = {}
    for zh, labels in ((False, tuple(ROUTES.values())), (True, ZH_LABELS)):
        for (route, _), active in zip(ROUTES.items(), labels):
            visit(('/zh' if zh else '') + route)
            assert page.locator('html').get_attribute('lang') == ('zh-CN' if zh else 'en')
            links = page.locator('#siteNav a')
            assert tuple(map(str.strip, links.all_text_contents())) == labels, route
            if route == '/':
                paths = 'links => links.map(link => link.pathname)'
                assert links.evaluate_all(paths)[1:] == page.locator('.station').evaluate_all(paths)
            expect(page.locator('#siteNav a[aria-current=page]')).to_have_text(active)
            locale = page.locator('.site-header [data-site-language]')
            expect(locale).to_have_text('English' if zh else '简体中文')
            assert locale.get_attribute('href') == ('' if zh else '/zh') + route
            pair = links.first.evaluate(STYLE), locale.evaluate(STYLE)
            previous = by_locale.setdefault(zh, pair)
            assert previous == pair, (route, previous, pair)
            assert page.locator('.site-footer a').count() >= 12
            footer_links = page.locator('.site-footer__links')
            assert footer_links.count() == 2
            for group in footer_links.all():
                assert group.evaluate('el => getComputedStyle(el).display') == 'flex'
                anchors = group.locator('a')
                boxes = [anchor.bounding_box() for anchor in anchors.all()]
                assert all(box['width'] >= 40 and box['height'] >= 40 for box in boxes), (route, boxes)
                assert group.evaluate('el => el.scrollWidth <= el.clientWidth'), route

    visit('/about/?ref=qa#research')
    page.locator('[data-site-language]').click()
    expect(page).to_have_url(base + '/zh/about/?ref=qa#research')
    page.locator('[data-site-language]').click()
    expect(page).to_have_url(base + '/about/?ref=qa#research')
    page.locator('#themeToggle').click()
    expect(page.locator('html')).to_have_attribute('data-theme', 'dark')
    visit('/tools/')
    expect(page.locator('#themeToggle')).to_have_attribute('aria-pressed', 'true')

    for width, route in ((320, '/zh/games/'), (390, '/about/'), (768, '/archive/'), (960, '/zh/portfolio/')):
        page.set_viewport_size({'width': width, 'height': 780})
        visit(route)
        nav = page.locator('#siteNav')
        burger = page.locator('#navBurger')
        expect(nav).to_be_hidden()
        expect(burger).to_be_visible()
        assert page.evaluate('''() => [...document.querySelectorAll('#siteHeader :is(.brand, .site-tools)')].every(el => {
          const rect = el.getBoundingClientRect(); return rect.left >= 0 && rect.right <= innerWidth;
        })'''), route
        burger.press('Enter')
        expect(nav).to_be_visible()
        expect(nav.locator('a').first).to_be_focused()
        page.keyboard.press('Escape')
        expect(nav).to_be_hidden()
        expect(burger).to_be_focused()
        burger.click()
        page.locator('#searchOpen').click()
        expect(nav).to_be_hidden()
        expect(page.locator('#search-input')).to_be_focused()
        page.locator('#search-input').fill('zzzz-no-article')
        expect(page.locator('#search-status')).to_have_text('没有找到结果。' if route.startswith('/zh/') else 'No results found.')
        page.keyboard.press('Escape')
        expect(page.locator('#searchPage')).to_be_hidden()
        expect(page.locator('#searchOpen')).to_be_focused()

    page.set_viewport_size({'width': 961, 'height': 780})
    visit('/tools/')
    assert page.locator('#siteNav').bounding_box()['x'] + page.locator('#siteNav').bounding_box()['width'] <= page.locator('.site-tools').bounding_box()['x'], 'Navigation overlaps actions near breakpoint'
    breakpoint_focus(page)
    visit('/zh/portfolio/')
    breakpoint_focus(page)
    assert not errors, errors
    gallery.assert_clean()
    context.close()

    fallback = browser.new_context(service_workers='block')
    fallback.add_init_script("delete HTMLElement.prototype.popover; sessionStorage.setItem('kannmu:detected-language', 'en')")
    fallback_page = fallback.new_page()
    fallback_page.goto(base + '/zh/about/', wait_until='domcontentloaded')
    breakpoint_focus(fallback_page)
    fallback.close()

    no_js = browser.new_context(java_script_enabled=False, viewport={'width': 320, 'height': 720},
                                service_workers='block')
    gallery = GalleryFixtures(no_js, base)
    plain = no_js.new_page()
    for route in ('/tools/', '/games/', '/zh/archive/'):
        plain.goto(base + route, wait_until='domcontentloaded')
        expect(plain.locator('#siteNav a').first).to_be_visible()
        expect(plain.locator('#navBurger')).to_be_hidden()
        expect(plain.locator('#searchOpen')).to_be_hidden()
        assert urlsplit(plain.locator('[data-site-language]').get_attribute('href')).path != route
    for locale in ('', '/zh'):
        url = base + locale + '/portfolio/#sp-pf-photography'
        response = plain.goto(url, wait_until='domcontentloaded')
        assert response and response.ok, url
        expect(plain.locator('#sp-pf-photography')).to_be_visible()
        expect(plain.locator('#pf-lightbox')).to_be_hidden()
        opener = plain.locator('[data-pf-photo]').first
        full_url = opener.evaluate('link => link.href')
        assert urlsplit(full_url).path.endswith('.webp'), full_url
        with plain.expect_response(lambda response: response.url == full_url) as loaded:
            opener.click()
        expect(plain).to_have_url(full_url)
        assert_webp_response(loaded.value, full_url)
    gallery.assert_clean()
    no_js.close()

    # Navigation and locale switching must work without the deferred runtime.
    early = browser.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
    early.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
    early.route('**/js/{site-chrome,site-search,site-locale}.js*', lambda route: route.abort())
    first_paint = early.new_page()
    first_paint.goto(base + '/about/?ref=early#research', wait_until='domcontentloaded')
    early_nav = first_paint.locator('#siteNav')
    early_burger = first_paint.locator('#navBurger')
    expect(early_nav).to_be_hidden()
    early_burger.press('Enter')
    expect(early_nav.locator('a').first).to_be_focused()
    first_paint.keyboard.press('Escape')
    expect(early_burger).to_be_focused()
    first_paint.locator('[data-site-language]').click()
    expect(first_paint).to_have_url(base + '/zh/about/?ref=early#research')
    first_paint.locator('[data-site-language]').click()
    expect(first_paint).to_have_url(base + '/about/?ref=early#research')
    assert first_paint.evaluate("localStorage.getItem('kannmu:language')") == 'en'

    # Keep first-use controls independent of Cloudflare Rocket Loader execution order.
    about_source = early.request.get(base + '/about/').text()
    assert '<script data-cfasync="false" data-locale-endpoint=' in about_source
    for path, assets in (
        ('/about/', ('/js/site-chrome.js', '/js/site-sound.mjs', '/js/site-prefetch.js')),
        ('/portfolio/', ('/js/site-portfolio.mjs',)),
        ('/games/strata-courts/', ('/js/site-locale.js',)),
    ):
        source = early.request.get(base + path).text()
        for asset in assets:
            assert re.search(r'<script data-cfasync="false"[^>]*\bsrc="' + re.escape(asset) + r'[?"]', source), asset
    early.close()


def dock_first_paint(base, browser):
    context = browser.new_context(viewport={'width': 320, 'height': 750}, service_workers='block', color_scheme='light')
    context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
    def intercept(route):
        if urlsplit(route.request.url).path in {
            '/js/site-chrome.js', '/js/site-search.js', '/js/site-sound.mjs', '/tools/shared/icons.svg',
        }:
            route.abort()
        else:
            route.continue_()
    context.route('**/*', intercept)
    gallery = GalleryFixtures(context, base)
    page = context.new_page()
    previous_boxes = None
    for path in ('/tools/', '/games/', '/gyms/', '/archive/', '/zh/portfolio/', '/zh/about/', '/zh/'):
        page.goto(base + path, wait_until='domcontentloaded')
        dock = page.locator('#siteHeader .site-header__inner')
        sound = dock.locator('[data-site-sound]')
        theme = dock.locator('#themeToggle')
        language = dock.locator('[data-site-language]')
        search = dock.locator('#searchOpen')
        buttons = [sound, theme, language, search]
        for button in buttons:
            expect(button).to_be_visible()
            assert button.locator('svg:visible').evaluate('svg => svg.getBBox().width > 0'), path
        box = dock.bounding_box()
        assert box['height'] < 60 and box['x'] >= 0 and box['x'] + box['width'] <= 320, (path, box)
        boxes = [button.bounding_box() for button in buttons]
        if previous_boxes:
            assert boxes == previous_boxes, (path, boxes, previous_boxes)
        previous_boxes = boxes
        value = sound.get_attribute('aria-pressed')
        sound.click()
        expect(sound).to_have_attribute('aria-pressed', 'false' if value == 'true' else 'true')
        current = theme.get_attribute('aria-pressed')
        theme.click()
        expect(theme).to_have_attribute('aria-pressed', 'false' if current == 'true' else 'true')
        search.click()
        expect(page.locator('#search-input')).to_be_focused()
        page.keyboard.press('Escape')
        expect(page.locator('#searchPage')).to_be_hidden()
        expect(search).to_be_focused()
        dock.locator('a[href="#page-bottom"]').click()
        page.wait_for_function("scrollY >= document.scrollingElement.scrollHeight - innerHeight - 2")
        assert page.locator('#page-bottom').bounding_box()['y'] < box['y'], path
        dock.locator('a[href="#top"]').click()
        page.wait_for_function('scrollY <= 1')
    gallery.assert_clean()
    context.close()


def narrow_header_controls(base, browser):
    for fallback in (False, True):
        context = browser.new_context(viewport={'width': 280, 'height': 780},
                                      service_workers='block', has_touch=True)
        context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
        if fallback:
            context.add_init_script('delete HTMLElement.prototype.popover')
        page = context.new_page()
        for width, route in ((280, '/about/'), (240, '/zh/about/')):
            page.set_viewport_size({'width': width, 'height': 780})
            response = page.goto(base + route)
            assert response and response.ok, route
            header = page.locator('#siteHeader')
            burger = header.locator('#navBurger')
            search = header.locator('#searchOpen')
            expect(search).to_be_visible()
            # Grid items can extend beyond their track without overflowing the viewport.
            assert header.evaluate('''header => {
                const controls = [...header.querySelectorAll('.brand, #navBurger, .site-tools > *')];
                const bounds = controls.map(control => control.getBoundingClientRect());
                return bounds.every((a, i) => a.left >= 0 && a.right <= innerWidth &&
                    bounds.slice(i + 1).every(b => a.right <= b.left || b.right <= a.left ||
                        a.bottom <= b.top || b.bottom <= a.top));
            }'''), (width, route)
            burger.tap()
            nav = header.locator('#siteNav')
            first = nav.locator('a').first
            expect(burger).to_have_attribute('aria-expanded', 'true')
            expect(first).to_be_focused()
            nav_box, header_box = nav.bounding_box(), header.bounding_box()
            assert nav_box['y'] >= header_box['height'] - 1, (width, route, nav_box, header_box)
            assert nav.evaluate('nav => nav.clientHeight === nav.scrollHeight'), (width, route)
            page.touchscreen.tap(8, 760)
            expect(nav).to_be_hidden()
            expect(burger).to_have_attribute('aria-expanded', 'false')
            burger.tap()
            page.keyboard.press('Escape')
            expect(burger).to_be_focused()
            first_href = first.get_attribute('href')
            burger.tap()
            first.tap()
            expect(page).to_have_url(base + first_href)
            expect(burger).to_have_attribute('aria-expanded', 'false')
        context.close()


def search_backdrop(base, browser):
    for route, width, touch, block_results in (('/about/', 1280, False, False), ('/zh/about/', 390, True, False),
                                              ('/about/', 1280, False, True)):
        context = browser.new_context(viewport={'width': width, 'height': 780},
                                      service_workers='block', has_touch=touch)
        context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
        if block_results:
            context.route('**/js/site-search.js*', lambda route: route.abort())
        page = context.new_page()
        response = page.goto(base + route)
        assert response and response.ok, route
        search = page.locator('#searchOpen')
        dialog = page.locator('#searchPage')
        tap = page.touchscreen.tap if touch else page.mouse.click
        if touch:
            search.tap()
        else:
            search.press('Enter')
        expect(page.locator('#search-input')).to_be_focused()
        if block_results and not dialog.evaluate("dialog => 'closedBy' in dialog"):
            context.close()
            continue
        box = dialog.bounding_box()
        inside = (box['x'] + 4, box['y'] + box['height'] / 2)
        outside = (8, 8)
        # The dialog itself is the event target both in its padding and on its backdrop.
        for point in (inside, outside):
            assert dialog.evaluate('''(dialog, [x, y]) => document.elementFromPoint(x, y) === dialog''', point), point
        tap(*inside)
        expect(dialog).to_be_visible()
        if not touch:
            for start, end in ((inside, outside), (outside, inside)):
                page.mouse.move(*start)
                page.mouse.down()
                page.mouse.move(*end)
                page.mouse.up()
                expect(dialog).to_be_visible()
        tap(*outside)
        expect(dialog).to_be_hidden()
        expect(search).to_be_focused()
        expect(page.locator('body')).not_to_have_class(re.compile(r'\bno-scroll\b'))
        context.close()


def expanded_search_and_feeds(base, browser):
    context = browser.new_context(service_workers='block')
    context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
    page = context.new_page()
    terms = {
        '': [('CalcFlow', 'Tool', '/tools/calcflow/'), ('Infinite Castle', 'Game', '/games/infinite-castle/'),
             ('Kannmu World', 'Game', '/games/kannmu-world/'),
             ('Photography', 'Photography', '/portfolio/'), ('LaTeX', 'Article', '/en/trae-latex-academic-writing/')],
        '/zh': [('CalcFlow', '工具', '/tools/calcflow/zh/'), ('无限城', '游戏', '/games/infinite-castle/zh/'),
                ('自然世界', '游戏', '/games/kannmu-world/zh/'),
                ('摄影', '摄影', '/zh/portfolio/'), ('LaTeX', '文章', '/zh/2025/08/16/Trae-Latex-Academic-Writing/')],
    }
    rows = context.request.get(base + '/search.json').json()
    tool_rows = {row['url']: row for row in rows if row.get('type') == 'tool'}
    photography_rows = [(row['url'], row['lang']) for row in rows if row.get('type') == 'portfolio']
    assert sorted(photography_rows) == [('/portfolio/', 'en'), ('/zh/portfolio/', 'zh-CN')], photography_rows
    legacy_rows = [row['url'] for row in rows if re.match(r'^(?:/zh)?/portfolio/#', row['url'])]
    assert not legacy_rows, f'Obsolete portfolio anchors are still indexed: {legacy_rows}'
    for prefix, cases in terms.items():
        page.goto(base + prefix + '/')
        expect(page.locator('.station')).to_have_count(6)
        expect(page.locator(f'.station[href="{prefix}/tools/"]')).to_be_visible()
        page.locator('#searchOpen').click()
        for query, label, href in cases:
            page.locator('#search-input').fill(query)
            path, separator, fragment = href.partition('#')
            target = href if prefix or label == 'Article' else f'{base}{path}?lang=en{separator}{fragment}'
            result = page.locator('#search-results > li').filter(has=page.locator(f'a[href="{target}"]'))
            expect(result.locator('.search-result__meta .note-card__tag').first).to_have_text(label)
            if label in ('Photography', '摄影'):
                page.locator('#search-input').fill('CAUPA')
                expect(result).to_have_count(0)
            if label in ('Article', '文章'):
                expect(page.locator('[data-search-archive]')).to_have_attribute('href', base + prefix + '/archive/?q=LaTeX')
        page.keyboard.press('Escape')
        page.locator('.site-footer').get_by_role('link', name='RSS', exact=True).click()
        expect(page).to_have_url(base + prefix + '/feed/')
        expect(page.locator('.rd-prose li')).to_have_count(10)
        expect(page.locator('.rd-prose a').first).to_have_attribute('href',
            'https://kannmu.com/feed.xml' if prefix else 'https://kannmu.com/en/feed.xml')
    context.close()


def game_search_language(base, browser):
    for zh, width in ((False, 1280), (True, 390)):
        context = browser.new_context(viewport={'width': width, 'height': 820}, service_workers='block',
                                      is_mobile=zh, has_touch=zh)
        context.add_init_script('''
            localStorage.setItem('kannmu:language', 'zh-CN');
            Object.defineProperty(navigator, 'gpu', {value: undefined});
            Object.defineProperty(Element.prototype, 'requestPointerLock', {value() {
                throw new Error('Pointer lock is disabled during QA');
            }});
        ''')
        page = context.new_page()
        page.goto(base + ('/zh/games/' if zh else '/games/?lang=en'))
        opener = page.locator('#searchOpen')
        (opener.tap if zh else opener.click)()
        query = '无限城' if zh else 'Infinite Castle'
        page.locator('#search-input').fill(query)
        expect(page.locator('#search-status')).to_have_text('找到 2 条结果。' if zh else '2 results found.')
        archive = base + ('/zh' if zh else '') + '/archive/?' + urlencode({'q': query})
        expect(page.locator('[data-search-archive]')).to_have_attribute('href', archive)
        # The playable result ranks ahead of its companion article in either language.
        results = page.locator('#search-results > li > a')
        expect(results).to_have_count(2)
        link, article = results.first, results.nth(1)
        expect(link).to_have_attribute('hreflang', 'zh-CN' if zh else 'en')
        expect(article).to_have_attribute('hreflang', 'zh-CN' if zh else 'en')
        assert urlsplit(article.get_attribute('href')).path == ('/zh/2026/12/31/infinite-castle/' if zh else '/en/infinite-castle/')
        expect(link).to_be_visible()
        assert page.locator('#searchPage').evaluate('el => el.scrollWidth <= el.clientWidth'), page.url
        (link.tap if zh else link.click)()
        target = '/games/infinite-castle/zh/' if zh else '/games/infinite-castle/?lang=en'
        expect(page).to_have_url(base + target)
        expect(page.locator('html')).to_have_attribute('lang', 'zh-CN' if zh else 'en')
        context.close()


def search_module_retry(base, browser):
    for module in ('site-search.js', 'article-search.mjs', 'fetch-json.mjs'):
        with browser.new_context(service_workers='block') as context:
            context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
            page = context.new_page()
            requests = []
            page.on('request', lambda req: requests.append(urlsplit(req.url).path))
            page.route(f'**/js/{module}*', lambda route: route.abort(), times=1)
            page.goto(base + '/zh/about/')
            page.keyboard.press('Control+k')
            field = page.locator('#search-input')
            field.fill('无限城')
            expect(page.locator('#search-status')).to_have_text('暂时无法搜索。')
            page.locator('[data-search-retry]').click()
            expect(page.locator('#search-results a')).to_have_count(2)
            expect(page.locator('#search-results a').first).to_have_attribute('href', '/games/infinite-castle/zh/')
            assert requests.count('/search.json') == 1, requests
            assert requests.count('/js/' + module) == 2, requests
            expect(field).to_be_focused()
            page.keyboard.press('Escape')
            expect(page.locator('#searchPage')).to_be_hidden()


def search_timeout(base, browser):
    for legacy in (False, True):
        context = browser.new_context(service_workers='block')
        context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
        page = context.new_page()
        page.goto(base + ('/zh/' if legacy else '/'))
        # Accelerate the eight-second deadline and stall the first response body.
        page.evaluate('''legacy => {
          let stalled = false;
          const firstDeadline = delay => !stalled && delay === 8000 ? 50 : delay;
          if (legacy) {
            delete AbortSignal.timeout;
            const timer = window.setTimeout.bind(window);
            window.setTimeout = (fn, delay, ...args) => timer(fn, firstDeadline(delay), ...args);
          } else {
            const deadline = AbortSignal.timeout.bind(AbortSignal);
            AbortSignal.timeout = delay => deadline(firstDeadline(delay));
          }
          const fetch = window.fetch.bind(window);
          window.fetch = (input, options) => {
            if (stalled || new URL(input, location.href).pathname !== '/search.json') {
              return fetch(input, options);
            }
            stalled = true;
            const signal = options?.signal;
            return Promise.resolve({ok: true, json: () => new Promise((_, reject) => {
              if (signal?.aborted) reject(signal.reason);
              else signal?.addEventListener('abort', () => reject(signal.reason), {once: true});
            })});
          };
        }''', legacy)
        page.locator('#searchOpen').click()
        page.locator('#search-input').fill('zzzz-no-article')
        status = page.locator('#search-status')
        expect(status).to_have_text('暂时无法搜索。' if legacy else 'Search is temporarily unavailable.')
        results = page.locator('#search-results')
        assert results.get_attribute('aria-busy') is None
        page.locator('[data-search-retry]').click()
        expect(status).to_have_text('没有找到结果。' if legacy else 'No results found.')
        expect(page.locator('#search-input')).to_be_focused()
        context.close()


def workbench_and_intent(base, browser):
    with browser.new_context(service_workers='block', reduced_motion='reduce') as context:
        context.add_init_script("""
          sessionStorage.setItem('kannmu:detected-language', 'en');
          Object.defineProperty(navigator, 'connection', {value: {effectiveType: '4g', saveData: false}});
        """)
        page = context.new_page()
        for width, height, route in [(320, 568, '/'), (667, 320, '/zh/'), (1366, 768, '/')]:
            page.set_viewport_size({'width': width, 'height': height})
            page.goto(base + route)
            expect(page.locator('.station .mechanism')).to_have_count(6)
            assert page.evaluate("""() => {
              const dock = document.querySelector('#siteHeader').getBoundingClientRect();
              return [...document.querySelectorAll('.station')].every(item => {
                const box = item.getBoundingClientRect();
                return box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom < dock.top;
              });
            }""")
        links = page.locator('.station')
        prefetch = page.locator('link[rel=prefetch]')
        links.first.evaluate("""a => {
          a.dispatchEvent(new PointerEvent('pointerover', {bubbles:true, pointerType:'mouse'}));
          a.dispatchEvent(new PointerEvent('pointerout', {bubbles:true, pointerType:'mouse'}));
        }""")
        page.wait_for_timeout(180)
        expect(prefetch).to_have_count(0)
        page.evaluate('navigator.connection.saveData = true')
        links.first.hover()
        page.wait_for_timeout(180)
        expect(prefetch).to_have_count(0)
        page.evaluate('navigator.connection.saveData = false')
        for i in range(1, 4):
            links.nth(i).hover()
            expect(prefetch).to_have_count(i)
            expect(links.nth(i).locator('.mechanism')).to_have_css('transform', 'none')
        links.nth(4).hover()
        page.wait_for_timeout(180)
        expect(prefetch).to_have_count(3)
        page.keyboard.press('/')
        field = page.locator('#search-input')
        expect(field).to_be_focused()
        start = field.bounding_box()['y']
        field.fill('AI')
        hits = page.locator('#search-results a')
        expect(hits.nth(1)).to_be_visible()
        assert abs(field.bounding_box()['y'] - start) < 1
        for key, target in [('ArrowDown', hits.first), ('ArrowDown', hits.nth(1)),
                            ('ArrowUp', hits.first), ('ArrowUp', field)]:
            page.keyboard.press(key)
            expect(target).to_be_focused()
        page.keyboard.press('Escape')
        expect(page.locator('#searchPage')).to_be_hidden()


def search_input_updates(base, browser):
    context = browser.new_context(service_workers='block')
    context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
    page = context.new_page()
    page.route('**/search.json', lambda route: route.fulfill(json=[
        {'title': 'Unity fixture', 'url': '/en/genplant/', 'lang': 'en'},
        {'title': '眼动 fixture', 'url': '/zh/about/', 'lang': 'zh-CN'},
    ]))
    page.goto(base + '/zh/', wait_until='domcontentloaded')
    page.locator('#searchOpen').click()
    field = page.locator('#search-input')
    results = page.locator('#search-results')
    field.fill('Unity')
    expect(results.locator('h2')).to_have_text('Unity fixture')
    results.evaluate('''results => {
      window.searchMutations = 0;
      new MutationObserver(records => window.searchMutations += records.length).observe(results, {childList: true});
    }''')
    field.evaluate('''input => {
      input.value = 'queued before composing';
      input.dispatchEvent(new InputEvent('input'));
      input.dispatchEvent(new CompositionEvent('compositionstart'));
      input.value = 'yan';
      input.dispatchEvent(new InputEvent('input', {isComposing: true}));
    }''')
    frame = '() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))'
    page.evaluate(frame)
    expect(results.locator('h2')).to_have_text('Unity fixture')
    assert page.evaluate('window.searchMutations') == 0
    field.evaluate('''input => {
      input.value = '眼';
      input.dispatchEvent(new CompositionEvent('compositionend'));
      for (const value of ['missing', '眼动']) {
        input.value = value;
        input.dispatchEvent(new InputEvent('input'));
      }
    }''')
    expect(results.locator('h2')).to_have_text('眼动 fixture')
    assert page.evaluate('window.searchMutations') == 1, 'Expected one DOM update for same-frame input'
    field.fill(' 眼动 ')
    page.evaluate(frame)
    assert page.evaluate('window.searchMutations') == 1, 'Unchanged query should not replace results'
    context.close()


def portfolio_dialog(base, browser):
    def isolate_dialog(context):
        # The standalone gallery smoke covers WebGL. Keep dialog timing
        # independent of the exhibition's software rendering on loopback.
        if is_loopback(base):
            context.add_init_script("Object.defineProperty(window, 'WebGL2RenderingContext', {value: undefined})")

    def backdrop_point(dialog):
        # A native dialog backdrop hit-tests as the dialog, unlike its controls and photo.
        point = dialog.evaluate('''dialog => {
          const {clientWidth: w, clientHeight: h} = document.documentElement;
          for (const x of [8, w - 8, w / 2]) {
            for (const y of [8, h - 8, h / 2]) {
              if (document.elementFromPoint(x, y) === dialog) return [x, y];
            }
          }
          return null;
        }''')
        assert point, f'No unobstructed lightbox backdrop at {dialog.bounding_box()}'
        return point

    for locale, width, label in (('', 1280, 'Close photo'), ('/zh', 390, '关闭照片')):
        context = browser.new_context(viewport={'width': width, 'height': 850},
                                      service_workers='block', reduced_motion='reduce',
                                      permissions=['clipboard-read', 'clipboard-write'])
        context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
        gallery = GalleryFixtures(context, base)
        isolate_dialog(context)
        page = context.new_page()
        url = base + locale + '/portfolio/#sp-pf-photography'
        response = page.goto(url, wait_until='domcontentloaded')
        assert response and response.ok, url
        page.wait_for_function("document.querySelector('.pf-page')?.dataset.catalogLoaded === 'true'")
        # All works, including the former hero, are ordinary, ordered tiles.
        photos = page.locator('[data-pf-photo]')
        opener = page.locator('[data-pf-id="bg-12"]')
        if not opener.count():
            opener = photos.first
        feature_year = opener.get_attribute('data-pf-year')
        expect(opener).to_be_visible()
        alt = opener.locator('img').get_attribute('alt')
        assert alt and alt.strip(), page.url
        expect(opener).to_have_accessible_name(alt)
        photo_id = opener.get_attribute('data-pf-id')
        assert photo_id and photo_id.startswith(('bg-', 'photo-')), page.url
        expect(page.locator('[data-pf-tile] .pf-tile__number').first).to_be_visible()

        collection = page.locator('#sp-pf-photography')
        tiles = collection.locator('[data-pf-tile]')
        visible_tiles = collection.locator('[data-pf-tile]:visible')
        years = tiles.evaluate_all('tiles => tiles.map(tile => tile.dataset.year || "")')
        known_years = {year for year in years if year and re.fullmatch(r'[0-9]{4}', year)}
        year_select = page.locator('select[data-pf-year]')
        count_label = collection.locator('[data-pf-count]')
        if known_years:
            expect(year_select).to_be_visible()
            all_years = year_select.input_value()
            options = year_select.locator('option').evaluate_all('options => options.map(option => option.value)')
            assert all_years not in known_years and len(options) == len(known_years) + 1, options
            assert set(options) == known_years | {all_years}, options
            expect(visible_tiles).to_have_count(len(years))
            expect(count_label).to_have_text(str(len(years)))
            for year in sorted(known_years):
                year_select.select_option(year)
                count = years.count(year)
                expect(visible_tiles).to_have_count(count)
                expect(count_label).to_have_text(str(count))
                assert visible_tiles.evaluate_all('tiles => tiles.map(tile => tile.dataset.year)') == [year] * count, year
                in_grid = visible_tiles.locator(f'[data-pf-id="{photo_id}"]')
                expect(in_grid).to_have_count(int(feature_year == year))
                if feature_year == year:
                    in_grid.press('Enter')
                    viewer = page.locator('#pf-lightbox')
                    expect(viewer.locator('[data-pf-id-label]')).to_have_text(photo_id)
                    expect(viewer.locator('[data-pf-strip-index]')).to_have_count(count)
                    if count == 1:
                        expect(viewer.locator('[data-pf-next]')).to_be_disabled()
                    page.keyboard.press('Escape')
                    expect(in_grid).to_be_focused()
            year_select.select_option(all_years)
            expect(opener).to_be_visible()
            expect(visible_tiles).to_have_count(len(years))
            expect(count_label).to_have_text(str(len(years)))
        else:
            expect(year_select).to_be_hidden()

        full_url = opener.evaluate('link => link.href')
        ordered_photos = photos.evaluate_all('''links => links
          .slice().sort((a, b) => Number(a.dataset.pfIndex) - Number(b.dataset.pfIndex))
          .map(link => ({id: link.dataset.pfId, href: link.href}))''')
        selected_index = next(i for i, photo in enumerate(ordered_photos) if photo['id'] == photo_id)
        next_url = ordered_photos[(selected_index + 1) % len(ordered_photos)]['href']
        previous_url = ordered_photos[(selected_index - 1) % len(ordered_photos)]['href']
        assert next_url, f'Gallery has no distinct photo after the feature: {page.url}'
        dialog = page.locator('#pf-lightbox')
        expect(dialog).to_have_class(re.compile(r'\bsite-dialog\b'))
        expect(dialog).to_have_attribute('data-surface-dismiss', re.compile(r'.*'))
        close = dialog.get_by_role('button', name=label)
        image = dialog.locator('#pf-lightbox-image')
        prev = dialog.locator('[data-pf-prev]')
        next_button = dialog.locator('[data-pf-next]')
        assert page.evaluate('document.scrollingElement.scrollHeight > innerHeight'), 'Gallery must be scrollable for the scroll-lock check'
        opener.press('Enter')
        expect(close).to_be_focused()
        expect(image).to_have_js_property('src', full_url)
        expect(dialog.locator('[data-pf-media]')).to_have_attribute('data-photo-state', 'ready', timeout=10000)
        image.evaluate('img => img.decode()')
        bounds = image.bounding_box()
        assert bounds, f'Viewer image has no rendered box: {full_url}'
        center = [bounds['x'] + bounds['width'] / 2, bounds['y'] + bounds['height'] / 2]
        assert image.evaluate('''(img, [x, y]) => {
          const dialog = img.closest('dialog'), hit = document.elementFromPoint(x, y);
          return dialog.contains(hit) && hit !== dialog;
        }''', center), bounds
        point = backdrop_point(dialog)
        page.mouse.move(*center)
        page.mouse.down()
        page.mouse.move(*point, steps=8)
        page.mouse.up()
        expect(dialog).to_be_visible()
        offset = page.evaluate('scrollY')
        page.mouse.wheel(0, -300 if offset > 0 else 300)
        page.evaluate('''() => new Promise(resolve => {
          let frames = 5;
          function wait() { if (--frames) requestAnimationFrame(wait); else resolve(); }
          requestAnimationFrame(wait);
        })''')
        assert page.evaluate('scrollY') == offset, 'Scrolling the viewer moved the page behind it'
        page.keyboard.press('ArrowRight')
        expect(image).to_have_js_property('src', next_url)
        page.keyboard.press('ArrowLeft')
        expect(image).to_have_js_property('src', full_url)
        prev.click()
        expect(image).to_have_js_property('src', previous_url)
        next_button.click()
        expect(image).to_have_js_property('src', full_url)
        expect(dialog.locator('[data-pf-id-label]')).to_have_text(photo_id)
        copy_button = dialog.get_by_role('button', name=re.compile(r'Copy ID|复制编号'))
        copy_button.click()
        expect(dialog.locator('[data-pf-copy-status]')).to_have_text('Photo ID copied.' if locale == '' else '编号已复制。')
        assert page.evaluate('navigator.clipboard.readText()') == photo_id
        strip = dialog.locator('[data-pf-filmstrip]')
        expect(strip.get_by_role('button')).to_have_count(len(ordered_photos))
        expect(strip.locator('button[tabindex="0"]')).to_have_count(1)
        expect(strip.locator('button[tabindex="-1"]')).to_have_count(len(ordered_photos) - 1)
        assert strip.locator('[aria-current="true"]').get_attribute('aria-label').endswith(photo_id)
        expect(strip.locator('[aria-current="true"] img')).to_be_visible()
        strip_images = strip.locator('button img')
        assert 0 < strip_images.count() <= 32, f'Filmstrip should load nearby thumbnails only: {strip_images.count()}'
        strip.evaluate('element => { element.scrollLeft = element.scrollWidth; element.dispatchEvent(new Event("scroll")); }')
        expect(strip.locator('button').last.locator('img')).to_be_visible()
        assert strip_images.count() <= 32, f'Scrolling the filmstrip should keep image requests bounded: {strip_images.count()}'
        strip.get_by_role('button').first.click()
        expect(image).to_have_js_property('src', ordered_photos[0]['href'])
        page.mouse.click(*backdrop_point(dialog))
        expect(dialog).to_be_hidden()
        expect(opener).to_be_focused()
        opener.press('Enter')
        close.press('Space')
        expect(dialog).to_be_hidden()
        expect(opener).to_be_focused()
        if width < 500:
            opener.press('Enter')
            image.dispatch_event('pointerdown', {'pointerType': 'touch', 'clientX': 300, 'clientY': 300})
            image.dispatch_event('pointerup', {'pointerType': 'touch', 'clientX': 210, 'clientY': 305})
            expect(image).to_have_js_property('src', next_url)
            close.press('Escape')
            expect(opener).to_be_focused()
        gallery.assert_clean()
        context.close()

    # Use an unopened image so decoding cannot reuse a full-size image from the navigation checks.
    context = browser.new_context(viewport={'width': 390, 'height': 850}, service_workers='block')
    context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
    gallery = GalleryFixtures(context, base)
    isolate_dialog(context)
    # Keep the saved tiles for the preview and retry scenario.
    context.route(CATALOG_URL, lambda route: route.abort())
    if not is_loopback(base):
        fixture = context.request.get(base + '/img/Kannmu-Avatar.webp')
        assert fixture.ok
        context.route('**/photos/*.webp', lambda route: route.fulfill(response=fixture))
    page = context.new_page()
    page.goto(base + '/portfolio/', wait_until='domcontentloaded')
    opener = page.locator('[data-pf-tile] [data-pf-photo]').last
    full_url, preview_url = opener.evaluate('link => [link.href, link.querySelector("img").src]')
    assert preview_url != full_url
    page.route(full_url, lambda route: route.abort())
    opener.press('Enter')
    dialog = page.locator('#pf-lightbox')
    media = dialog.locator('[data-pf-media]')
    image = dialog.locator('#pf-lightbox-image')
    retry = dialog.locator('[data-pf-retry]')
    close = dialog.get_by_role('button', name='Close photo')
    expect(media).to_have_attribute('data-photo-state', 'preview')
    expect(image).to_have_js_property('src', preview_url)
    page.unroute(full_url)
    retry.press('Enter')
    expect(media).to_have_attribute('data-photo-state', 'ready')
    expect(image).to_have_js_property('src', full_url)
    expect(close).to_be_focused()
    close.press('Escape')
    expect(opener).to_be_focused()
    gallery.assert_clean()
    context.close()


def theme_preferences(base, browser):
    context = browser.new_context(color_scheme='light', reduced_motion='reduce', service_workers='block')
    context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
    first, second = context.new_page(), context.new_page()

    def check_theme(page, theme, preference):
        root = page.locator('html')
        expect(root).to_have_attribute('data-theme', theme)
        expect(root).to_have_css('color-scheme', preference or ('dark' if theme == 'dark' else 'light dark'))
        expect(page.locator('meta[name="color-scheme"]')).to_have_attribute('content', preference or 'light dark')
        expect(page.locator('#themeToggle')).to_have_attribute('aria-pressed', str(theme == 'dark').lower())
        assert page.evaluate("localStorage.getItem('theme')") == preference

    first.goto(base + '/')
    second.goto(base + '/zh/tools/datasets/')
    check_theme(first, 'light', None)
    check_theme(second, 'light', None)
    first.locator('#themeToggle').press('Enter')
    check_theme(first, 'dark', 'dark')
    check_theme(second, 'dark', 'dark')
    expect(second.locator('.toolbox-card').first).to_have_css('background-color', 'rgb(48, 51, 48)')
    first.emulate_media(color_scheme='dark')
    check_theme(first, 'dark', 'dark')
    first.emulate_media(color_scheme='light')
    check_theme(first, 'dark', 'dark')
    second.locator('#themeToggle').click()
    check_theme(second, 'light', None)
    check_theme(first, 'light', None)
    first.emulate_media(color_scheme='dark')
    check_theme(first, 'dark', None)
    check_theme(second, 'light', None)
    first.locator('#themeToggle').click()
    check_theme(first, 'light', 'light')
    check_theme(second, 'light', 'light')

    first.route('**/js/site-chrome.js*', lambda route: route.abort())
    first.reload(wait_until='domcontentloaded')
    expect(first.locator('#themeToggle')).to_be_visible()
    expect(first.locator('meta[name="color-scheme"]')).to_have_attribute('content', 'light')
    expect(first.locator('html')).to_have_css('color-scheme', 'light')

    # Cloudflare Rocket Loader must not defer the parser-blocking color bootstrap or primary navigation.
    response = context.request.get(base + '/')
    assert response.ok
    assert response.text().count('<script data-cfasync="false">') >= 2
    assert '<meta name="color-scheme"' in response.text()
    context.close()

    # An explicit daylight preference must survive dark system settings and full-page navigation.
    paint_context = browser.new_context(color_scheme='dark', service_workers='block')
    paint_context.add_init_script("""
        localStorage.setItem('theme', 'light');
        window.__paintThemes = [];
        requestAnimationFrame(function sample() {
          if (document.documentElement.dataset.theme) window.__paintThemes.push(document.documentElement.dataset.theme);
          if (window.__paintThemes.length < 12) requestAnimationFrame(sample);
        });
    """)
    paint = paint_context.new_page()
    for route in ('/games/', '/'):
        response = paint.goto(base + route, wait_until='domcontentloaded')
        assert response and response.ok
        expect(paint.locator('html')).to_have_attribute('data-theme', 'light')
        assert paint.evaluate("window.__paintThemes.length && window.__paintThemes.every(theme => theme === 'light')"), route
    paint_context.close()

    blocked = browser.new_context(color_scheme='light', service_workers='block')
    blocked.add_init_script('''
        sessionStorage.setItem('kannmu:detected-language', 'en');
        Object.defineProperty(window, 'localStorage', { get() { throw new Error('Storage disabled'); } });
    ''')
    page = blocked.new_page()
    page.goto(base + '/tools/')
    page.locator('#themeToggle').click()
    expect(page.locator('html')).to_have_attribute('data-theme', 'dark')
    expect(page.locator('meta[name="color-scheme"]')).to_have_attribute('content', 'dark')
    blocked.close()

    plain = browser.new_context(java_script_enabled=False, color_scheme='dark', service_workers='block')
    page = plain.new_page()
    page.goto(base + '/zh/tools/')
    expect(page.locator('#themeToggle')).to_be_hidden()
    expect(page.locator('html')).to_have_css('color-scheme', 'dark')
    expect(page.locator('body')).to_have_css('background-color', 'rgb(35, 38, 37)')
    expect(page.locator('#siteHeader .site-header__inner')).to_have_css('background-color', 'rgb(48, 51, 48)')
    expect(page.locator('.toolbox-card').first).not_to_have_css('background-color', 'rgba(0, 0, 0, 0)')
    expect(page.locator('.toolbox-card').first).to_have_css('border-top-width', '1px')
    expect(page.locator('.toolbox-card .catalog-illustration').first).to_be_visible()
    assert page.locator('.toolbox-card .catalog-illustration').first.bounding_box()['width'] >= 64
    plain.close()


def sound_feedback(base, browser):
    context = browser.new_context(service_workers='block')
    context.add_init_script("""
        if (sessionStorage.getItem('sound-fixture') !== 'ready') { localStorage.removeItem('kannmu-ui-sound-muted'); sessionStorage.setItem('sound-fixture', 'ready'); }
        window.__uiSounds = 0;
        document.addEventListener('load', event => {
          if (event.target.src?.includes('/js/site-sound.mjs?')) window.__soundReady = true;
        }, true);
        const start = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function (...args) {
          window.__uiSounds++;
          return start.apply(this, args);
        };
    """)
    page = context.new_page()
    # A slow deferred locale script must not serialize the first gesture behind it.
    held = []
    page.route('**/js/site-locale.js*', lambda route: held.append(route))
    requests = []
    page.on('request', lambda request: requests.append(urlsplit(request.url).path))
    response = page.goto(base + '/tools/kannmu-stash/', wait_until='commit')
    assert response and response.ok
    page.wait_for_function('window.__soundReady')
    assert held and page.evaluate('performance.getEntriesByType("navigation")[0].domContentLoadedEventEnd') == 0
    for path in ('/js/site-sound.mjs', '/js/ui-sound.mjs', '/js/tactile-voices.mjs'):
        assert requests.count(path) == 1, (path, requests)
    page.locator('#themeToggle').click()
    page.wait_for_function('window.__uiSounds === 1')
    held.pop().continue_()
    page.unroute('**/js/site-locale.js*')
    page.wait_for_load_state('domcontentloaded')
    page.goto(base + '/')
    toggle = page.locator('[data-site-sound]')
    expect(toggle).to_be_visible()
    expect(toggle).to_have_attribute('aria-pressed', 'true')
    page.locator('#themeToggle').click()
    page.wait_for_function('window.__uiSounds > 0')
    sounds = page.evaluate('window.__uiSounds')
    toggle.click()
    expect(toggle).to_have_attribute('aria-pressed', 'false')
    page.locator('#themeToggle').click()
    page.wait_for_timeout(120)
    assert page.evaluate('window.__uiSounds') == sounds, 'Muted controls still synthesize sound'
    page.goto(base + '/tools/')
    expect(page.locator('[data-site-sound]')).to_have_attribute('aria-pressed', 'false')
    assert page.evaluate("localStorage.getItem('kannmu-ui-sound-muted')") == 'true'
    context.close()


def shared_locale_control(base, browser):
    geometry = '''el => {
      const s = getComputedStyle(el);
      return [s.fontSize, s.fontWeight, s.lineHeight, s.borderStyle, s.borderRadius, s.gap,
              el.getBoundingClientRect().height, el.querySelector('svg').getBoundingClientRect().width];
    }'''
    for theme in ('light', 'dark'):
        context = browser.new_context(viewport={'width': 390, 'height': 820}, color_scheme=theme,
                                      java_script_enabled=False, service_workers='block')
        page = context.new_page()
        page.goto(base + '/zh/', wait_until='load')
        control = page.locator('.site-header .locale-control')
        expect(control).to_have_accessible_name('English')
        expected = control.evaluate(geometry)
        assert expected[-2:] == [44, 18], expected
        for route in ('/en/genplant/', '/games/strata-courts/zh/guide/',
                      '/tools/ai-prices/zh/', '/tools/spatial-soundfield/zh/',
                      '/tools/pholo/zh/', '/tools/seu-charging/zh/', '/gyms/wfc-spatial/zh/'):
            response = page.goto(base + route, wait_until='load')
            assert response and response.ok, route
            control = page.locator(':is(.site-header, .kt-header) .locale-control')
            expect(control).to_be_visible()
            actual = control.evaluate(geometry)
            if page.locator('.site-header .locale-control').count():
                assert actual == expected, (route, actual)
            else:
                assert actual[-2] >= 34 and actual[-1] >= 16, (route, actual)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), route
        context.close()


def games_and_tool_themes(base, browser):
    context = browser.new_context(viewport={'width': 390, 'height': 780}, color_scheme='dark',
                                  reduced_motion='reduce', service_workers='block')
    context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
    page = context.new_page()
    second = context.new_page()
    for prefix, suffix in (('', ''), ('/zh', 'zh/')):
        for game in ('infinite-castle', 'strata-courts'):
            route = f'/games/{game}/{suffix}guide/'
            response = page.goto(base + route, wait_until='domcontentloaded')
            assert response and response.ok, route
            link = page.locator(f'#siteNav a[href="{prefix}/games/"]')
            expect(link).to_have_attribute('aria-current', 'location')
            page.locator('#navBurger').click()
            link.click()
            expect(page).to_have_url(base + prefix + '/games/')
        page.goto(base + prefix + '/')
        games = page.locator(f'.station[href="{prefix}/games/"]')
        expect(games).to_have_accessible_name('游戏' if prefix else 'Games')
        games.click()
        expect(page).to_have_url(base + prefix + '/games/')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), page.url

    page.goto(base + '/tools/')
    page.locator('#themeToggle').click()  # Explicit light, against a dark OS.
    page.locator('#toolbox-query').fill('AI Subscription Prices')
    page.locator('.toolbox-open[href="/tools/ai-prices/"]').click()
    expect(page.locator('html')).to_have_css('color-scheme', 'light')
    expect(page.locator('body')).to_have_css('background-color', 'rgb(234, 230, 220)')
    expect(page.locator('.site-header .locale-control')).to_have_attribute('href', re.compile(r'/tools/ai-prices/zh/$'))
    page.locator('.site-header .locale-control').click()
    expect(page.locator('html')).to_have_attribute('data-theme', 'light')
    expect(page.locator('.ap')).to_have_css('--ap-strong', '#114e38')
    toggle = page.get_by_role('button', name='深色模式')
    expect(toggle).to_have_attribute('aria-pressed', 'false')
    expect(toggle.locator('.icon-moon')).to_be_visible()

    second.goto(base + '/zh/tools/')
    second.locator('#themeToggle').click()  # Follow the system again, including an already-open tool.
    expect(page.locator('html')).to_have_css('color-scheme', 'dark')
    expect(page.locator('body')).to_have_css('background-color', 'rgb(35, 38, 37)')
    expect(page.locator('.ap')).to_have_css('--ap-strong', '#a1efd0')
    expect(page.locator('body')).to_have_css('--kt-error', '#f09a91')
    expect(toggle.locator('.icon-sun')).to_be_visible()
    toggle.press('Space')
    expect(toggle).to_have_attribute('aria-pressed', 'false')
    expect(second.locator('html')).to_have_css('color-scheme', 'light')
    page.locator('#navBurger').click()
    page.locator('#siteNav a[href="/zh/tools/"]').click()
    expect(page).to_have_url(base + '/zh/tools/')
    expect(page.locator('#themeToggle')).to_have_attribute('aria-pressed', 'false')
    page.locator('#themeToggle').click()  # Carry an explicit dark preference into the Gym.
    page.evaluate("localStorage.setItem('kannmu:language', 'en')")

    spatial = f'{base}/gyms/wfc-spatial/?seed=4242&complexity=1&task=find'
    response = page.goto(spatial, wait_until='domcontentloaded')
    assert response and response.ok
    expect(page.locator('#siteHeader')).to_be_visible()
    expect(page.locator('#themeToggle')).to_be_visible()
    expect(page.locator('[data-site-sound]')).to_be_visible()
    expect(page.locator('#language')).to_be_visible()
    expect(page.locator('html')).to_have_attribute('data-theme', 'dark')
    expect(page.locator('body')).to_have_css('background-color', 'rgb(35, 38, 37)')
    page.wait_for_function("document.querySelector('#language').href.includes('seed=4242')")
    dock = page.locator('#siteHeader .site-header__inner')
    assert dock.evaluate("el => Math.abs(el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2 - innerWidth / 2) < 1")
    assert dock.evaluate("el => Math.abs(innerHeight - el.getBoundingClientRect().bottom - 12) < 2")
    page.locator('#language').click()
    expect(page).to_have_url(re.compile(r'/gyms/wfc-spatial/zh/\?seed=4242&complexity=1&task=find$'))
    expect(page.locator('html')).to_have_attribute('lang', 'zh-CN')
    expect(page.locator('html')).to_have_attribute('data-theme', 'dark')
    expect(page.locator('body')).to_have_css('background-color', 'rgb(35, 38, 37)')

    page.goto(base + '/tools/pholo/zh/')
    fixed_toggle = page.locator('#themeToggle')
    expect(fixed_toggle).to_have_attribute('aria-pressed', 'true')
    expect(page.locator('html')).to_have_attribute('data-theme', 'dark')
    expect(page.locator('#siteHeader .site-header__inner')).to_have_css('background-color', 'rgb(48, 51, 48)')
    expect(page.locator('meta[name="color-scheme"]')).to_have_attribute('content', 'normal')
    expect(second.locator('#themeToggle')).to_have_attribute('aria-pressed', 'true')

    page.route('**/js/site-chrome.js*', lambda route: route.abort())
    second.locator('#themeToggle').click()
    for tool in ('text-file-merger', 'calcflow', 'spatial-soundfield'):
        page.goto(f'{base}/tools/{tool}/zh/')
        expect(page.locator('html')).to_have_css('color-scheme', 'light')
        expect(page.locator('#themeToggle')).to_be_visible()
        expect(page.locator('body')).to_have_css('background-color', 'rgb(234, 230, 220)')
    context.close()


CONTRAST = '''el => {
      const lane = el.closest('.rd-lane, .band--paper, body');
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      const rgb = color => {
        context.clearRect(0, 0, 1, 1);
        context.fillStyle = color;
        context.fillRect(0, 0, 1, 1);
        return Array.from(context.getImageData(0, 0, 1, 1).data).slice(0, 3);
      };
      const luminance = color => rgb(color).map(x => x / 255)
        .map(x => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
        .reduce((l, x, i) => l + x * [0.2126, 0.7152, 0.0722][i], 0);
      const style = getComputedStyle(el);
      const background = el.matches('kbd') ? style.backgroundColor : getComputedStyle(lane).backgroundColor;
      const a = luminance(style.color), b = luminance(background);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    }'''


def readable_profile(base, browser):
    for scheme, width in [('light', 390), ('dark', 1280)]:
        with browser.new_context(viewport={'width': width, 'height': 800}, color_scheme=scheme,
                                 service_workers='block', reduced_motion='reduce') as context:
            context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
            page = context.new_page()
            for path, role in [('/about/', 'Ph.D. Student in Design'), ('/zh/about/', '东南大学设计学博士研究生')]:
                page.goto(base + path + '#overview', wait_until='domcontentloaded')
                expect(page.locator('html')).to_have_attribute('data-theme', scheme)
                line = page.locator('#overview .profile-role')
                expect(line).to_be_visible()
                expect(line).to_contain_text(role)
                expect(line).to_have_css('color', page.locator('.statement p').last.evaluate('p => getComputedStyle(p).color'))
                for node in [line, line.locator('a')]:
                    ratio = node.evaluate(CONTRAST)
                    assert ratio >= 4.5, (scheme, path, ratio)
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')


def readable_game_guides(base, browser):
    prefix = urlsplit(base).path
    for theme, js in (('dark', True), ('light', True), ('dark', False)):
        context = browser.new_context(viewport={'width': 390, 'height': 780}, color_scheme=theme,
                                      java_script_enabled=js, service_workers='block')
        context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
        page = context.new_page()
        for game, link_id, names in (
            ('strata-courts', 'back-to-city', ('Back to Strata Courts', '返回 Strata Courts')),
            ('infinite-castle', 'back-to-castle', ('Back to the castle', '返回无限城')),
        ):
            for locale, name in zip(('', 'zh/'), names):
                root = f'/games/{game}/{locale}'
                params = [('seed', '庭+7='), ('seed', 'ignore'), ('inspect', 'steps'), ('no-pointer-lock', ''),
                          ('debug', '0' if theme == 'dark' else '1'),
                          ('vista', 'elsewhere' if theme == 'dark' else 'well'), ('unrelated', 'leave')]
                source = dict(params)
                source['seed'] = params[0][1]  # The first seed wins.
                if game == 'strata-courts':
                    rules = ['seed', 'no-pointer-lock']
                else:
                    rules = ['seed', 'inspect', 'no-pointer-lock']
                    if source['debug'] == '1':
                        rules.append('debug')
                    if source['vista'] == 'well':
                        rules.append('vista')
                expected = {key: source[key] for key in rules}
                route = root + 'guide/?' + urlencode(params) + '#guide-test'
                response = page.goto(base + route, wait_until='load')
                assert response and response.ok, route
                back = page.get_by_role('link', name=name, exact=True)
                expect(back).to_have_attribute('id', link_id)
                expect(back).to_have_attribute('href', prefix + root if not js else base + root + '?' + urlencode(expected))
                for selector in ('.rd-title', '.rd-prose h2', '.rd-prose p:nth-of-type(2)',
                                 '.rd-game-back', '.rd-prose kbd'):
                    ratio = page.locator(selector).first.evaluate(CONTRAST)
                    assert ratio >= 4.5, (route, theme, js, selector, ratio)
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), route
                if js:
                    other = '' if locale else 'zh/'
                    link = page.locator('[data-site-language]')
                    other_guide = f'{base}/games/{game}/{other}guide/'
                    expect(link).to_have_attribute('href', other_guide + '?' + urlencode(expected))
                    link.press('Enter')
                    landed = urlsplit(page.url)
                    assert landed.path == urlsplit(other_guide).path, page.url
                    assert landed.fragment == 'guide-test', page.url
                    assert parse_qs(landed.query, keep_blank_values=True) == {key: [value] for key, value in source.items()}, page.url
                else:
                    # No script or WebGPU is needed for the browser to follow this real link.
                    href = base + root
                    page.route(href, lambda route: route.fulfill(status=200, body='game destination'))
                    back.press('Enter')
                    expect(page).to_have_url(href)
                    page.unroute(href)
        context.close()


def strata_courts_entry(base, browser):
    root = base + '/games/strata-courts/'

    for width, height, scripted in ((1440, 900, True), (320, 720, False)):
        context = browser.new_context(viewport={'width': width, 'height': height},
                                      java_script_enabled=scripted, service_workers='block')
        context.add_init_script("""sessionStorage.setItem('kannmu:detected-language', 'en');
            Object.defineProperty(navigator, 'gpu', {value: undefined});""")
        for suffix, games in (('', '/games/'), ('zh/', '/zh/games/')):
            page = context.new_page()
            query = '?seed=bridge-7' if scripted else ''
            page.goto(root + suffix + query, wait_until='load')
            if scripted:
                expect(page.locator('#game')).to_have_attribute('data-state', 'error')
                expect(page.locator('#failure a')).to_be_visible()
                expect(page.locator('#failure a')).to_have_attribute('href', games)
            else:
                expect(page.locator('noscript a')).to_be_visible()
                expect(page.locator('noscript a')).to_have_attribute('href', games)
            expect(page.locator('#siteHeader, #siteNav, .site-header, .dock')).to_have_count(0)
            assert page.locator('#city').bounding_box() == dict(x=0, y=0, width=width, height=height)
            guide = urlsplit(page.locator('#manual').get_attribute('href'))
            assert guide.path == urlsplit(root + suffix + 'guide/').path
            assert parse_qs(guide.query) == parse_qs(query.lstrip('?'))
            page.close()
        context.close()


def world_fallback_navigation(base, browser):
    root = base + '/games/kannmu-world/'
    for width, height, touch in ((1280, 850, False), (320, 568, True)):
        context = browser.new_context(viewport={'width': width, 'height': height},
                                      is_mobile=touch, has_touch=touch, service_workers='block')
        context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en'); Object.defineProperty(navigator, 'gpu', {value: undefined});")
        for suffix, other, lang, prefix in (('', 'zh/', 'en', ''), ('zh/', '', 'zh-CN', '/zh')):
            page = context.new_page()
            page.goto(root + suffix, wait_until='load')
            expect(page.locator('html')).to_have_attribute('lang', lang)
            expect(page.locator('#start-card')).to_be_hidden()
            expect(page.locator('#themeToggle')).to_have_count(1)
            expect(page.locator('.site-tools [data-site-language]')).to_have_count(1)
            fallback = page.locator('#unsupported')
            expect(fallback).to_be_visible()
            expect(fallback.locator('h2')).to_contain_text('WebGPU')
            expect(page.locator('#controls')).to_be_hidden()
            if not touch:
                page.keyboard.press('Tab')
                skip = page.get_by_role('link', name='Skip to content' if not suffix else '跳到正文')
                expect(skip).to_be_focused()
                skip.press('Enter')
                expect(page.locator('#app')).to_be_focused()
                page.evaluate("history.replaceState(null, '', location.pathname)")

            header = page.locator('#siteHeader')
            expect(header).to_be_visible()
            dock_box = header.locator('.site-header__inner').bounding_box()
            assert dock_box and abs((dock_box['x'] + dock_box['width'] / 2) - width / 2) <= 2
            assert dock_box['y'] + dock_box['height'] <= height

            language = header.locator('.site-tools [data-site-language]')
            if touch:
                language.tap()
            else:
                language.press('Enter')
            expect(page).to_have_url(root + other)
            expect(fallback).to_be_visible()
            language = page.locator('#siteHeader .site-tools [data-site-language]')
            if touch:
                language.tap()
            else:
                language.press('Enter')
            expect(page).to_have_url(root + suffix)

            nav = page.locator('#siteNav')
            burger = page.locator('#navBurger')
            if touch:
                expect(burger).to_be_visible()
                burger.tap()
            else:
                expect(nav).to_be_visible()
            expect(nav).to_be_visible()
            games_href = prefix + '/games/'
            games_link = nav.locator('a[href="' + games_href + '"]')
            expect(games_link).to_be_visible()
            box = games_link.bounding_box()
            assert box and 0 <= box['x'] and box['x'] + box['width'] <= width and box['height'] >= 40, (page.url, box)
            expect(header.locator('a.brand')).to_have_attribute('href', prefix + '/')
            if touch:
                games_link.tap()
            else:
                games_link.press('Enter')
            expect(page).to_have_url(base + games_href)
            page.close()
        context.close()

def scrollable_tool_tables(base, browser):
    narrow = {'width': 320, 'height': 820}
    wide = {'width': 1280, 'height': 820}
    context = browser.new_context(viewport=narrow, java_script_enabled=False, color_scheme='dark',
                                  reduced_motion='reduce', service_workers='block')
    page = context.new_page()
    for locale, lang in (('', 'en'), ('zh/', 'zh-CN')):
        for slug in ('ai-model-scout', 'camera-prices', 'ai-prices', 'ai-oss'):
            page.set_viewport_size(narrow)
            # With scripts disabled, DOMContentLoaded can precede the tool-specific CSS.
            response = page.goto(f'{base}/tools/{slug}/{locale}', wait_until='load')
            assert response and response.ok, page.url
            expect(page.locator('html')).to_have_attribute('lang', lang)
            region = page.locator('.kt-table-scroll:visible')
            expect(region).to_have_role('region')
            expect(region).to_have_accessible_name(re.compile(r'\S+'))
            expect(region).to_have_attribute('tabindex', '0')
            expect(region).to_have_css('overflow-x', 'auto')
            scroll_width, viewport_width = page.evaluate('[document.documentElement.scrollWidth, innerWidth]')
            assert scroll_width <= viewport_width, (page.url, scroll_width, viewport_width)
            if slug == 'ai-prices':
                expect(page.locator('link[href*="/tools/ai-prices/style.css"]')).to_have_attribute(
                    'href', re.compile(r'/style\.css\?v=[0-9a-f]{12}$'))
                expect(page.locator('script[src*="/tools/ai-prices/app.js"]')).to_have_attribute(
                    'src', re.compile(r'/app\.js\?v=[0-9a-f]{12}$'))
                stamp = page.locator('.ap-date')
                expect(stamp.locator('time')).to_have_attribute('datetime', re.compile(r'Z$'))
                # A larger system font may make the label and UTC timestamp too wide for one line.
                stamp_fits, page_fits = stamp.evaluate('''stamp => {
                  const original = stamp.style.fontSize;
                  stamp.style.fontSize = '25px';
                  try {
                    return [stamp.scrollWidth <= stamp.clientWidth + 1,
                            document.documentElement.scrollWidth <= innerWidth];
                  } finally { stamp.style.fontSize = original; }
                }''')
                assert stamp_fits and page_fits, (page.url, stamp_fits, page_fits)
            table = region.get_by_role('table')
            expect(table).to_be_visible()
            headers = table.get_by_role('columnheader')
            assert headers.count() >= 4, page.url
            assert headers.evaluate_all("cells => cells.every(cell => cell.scope === 'col')"), page.url
            if slug == 'ai-model-scout':
                assert headers.evaluate_all('cells => cells.every(cell => cell.scrollWidth <= cell.clientWidth + 1)'), page.url
            if slug == 'ai-oss':
                expect(headers.first).to_have_css('position', 'sticky')
            overflow = region.evaluate('el => el.scrollWidth - el.clientWidth')
            if slug in ('ai-model-scout', 'ai-oss') or (slug == 'camera-prices' and lang == 'en'):
                assert overflow > 1, (page.url, overflow)
            if overflow > 1:
                region.focus()
                expect(region).to_be_focused()
                expect(region).to_have_css('outline-offset', '-2px')
                # Check the scroll range without depending on Chromium's keyboard animation.
                reached, max_scroll = region.evaluate('''el => {
                  const max = el.scrollWidth - el.clientWidth;
                  el.scrollTo({left: max, behavior: 'instant'});
                  return [el.scrollLeft, max];
                }''')
                assert reached > 0 and abs(reached - max_scroll) <= 1, (page.url, reached, max_scroll)
                assert page.evaluate('scrollX') == 0, page.url
            if slug in ('ai-model-scout', 'camera-prices'):
                page.set_viewport_size(wide)
                assert region.evaluate('el => el.scrollWidth <= el.clientWidth + 1'), page.url
    context.close()


def about_profile_links(base, browser):
    page = browser.new_page(viewport={'width': 360, 'height': 844}, service_workers='block')
    response = page.goto(base + '/about/', wait_until='domcontentloaded')
    assert response and response.ok
    links = page.locator('.about-profile-link')
    expect(links).to_have_count(7)
    assert links.evaluate_all("items => items.every(link => link.querySelector('svg path, svg circle, svg rect, svg line'))"), 'Every profile destination needs a visible vector mark'
    rows = links.evaluate_all("items => { const rows = new Map(); for (const item of items) { const box=item.getBoundingClientRect(); const key=Math.round(box.top); rows.set(key,[...(rows.get(key)||[]),box]); } return [...rows.values()]; }")
    assert [len(row) for row in rows] == [4, 3], [len(row) for row in rows]
    center = lambda row: (min(item['left'] for item in row) + max(item['right'] for item in row)) / 2
    assert abs(center(rows[0]) - center(rows[1])) <= 1, rows
    assert all(abs(item['width'] - 44) <= 1 and abs(item['height'] - 44) <= 1 for row in rows for item in row), rows
    page.set_viewport_size({'width': 390, 'height': 844})
    assert links.evaluate_all('items => items.every(link => link.offsetTop === items[0].offsetTop && link.offsetWidth === 44)')
    assert page.evaluate('document.documentElement.scrollWidth === innerWidth')
    page.close()


def model_scout_dialog(base, browser):
    context = browser.new_context(viewport={'width': 390, 'height': 560}, service_workers='block')
    context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
    page = context.new_page()
    for locale, close_label in (('', 'Close details'), ('zh/', '\u5173\u95ed\u8be6\u60c5')):
        response = page.goto(f'{base}/tools/ai-model-scout/{locale}')
        assert response and response.ok, page.url
        trigger = page.locator('button.ab-model-link').first
        dialog = page.locator('dialog[data-detail]')
        close = dialog.get_by_role('button', name=close_label, exact=True)
        trigger.press('Enter')
        expect(dialog).to_be_visible()
        expect(dialog).to_have_accessible_name(re.compile(r'\S+'))
        expect(dialog).to_have_css('overscroll-behavior', 'contain')
        expect(close).to_be_focused()
        close.press('Space')
        expect(dialog).to_be_hidden()
        expect(trigger).to_be_focused()
        trigger.press('Enter')
        close.press('Escape')
        expect(dialog).to_be_hidden()
        expect(trigger).to_be_focused()
    context.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:4188')
    parser.add_argument('--channel', default='chrome')
    parser.add_argument('--game-guides-only', action='store_true', help='Check only guides; supports a nonempty base URL prefix')
    args = parser.parse_args()
    base = args.url.rstrip('/')
    with sync_playwright() as runtime:
        browser = runtime.chromium.launch(channel=args.channel, args=gallery_browser_args(base))
        try:
            if args.game_guides_only:
                readable_game_guides(base, browser)
                print('Game guides passed: both languages, replay URLs, keyboard, themes, and no-script return links.')
                return
            check(base, browser)
            dock_first_paint(base, browser)
            narrow_header_controls(base, browser)
            search_backdrop(base, browser)
            expanded_search_and_feeds(args.url.rstrip('/'), browser)
            game_search_language(args.url.rstrip('/'), browser)
            search_module_retry(base, browser)
            search_timeout(args.url.rstrip('/'), browser)
            workbench_and_intent(base, browser)
            search_input_updates(base, browser)
            portfolio_dialog(args.url.rstrip('/'), browser)
            readable_profile(base, browser)
            about_profile_links(args.url.rstrip('/'), browser)
            theme_preferences(args.url.rstrip('/'), browser)
            sound_feedback(args.url.rstrip('/'), browser)
            shared_locale_control(args.url.rstrip('/'), browser)
            games_and_tool_themes(args.url.rstrip('/'), browser)
            readable_game_guides(args.url.rstrip('/'), browser)
            strata_courts_entry(args.url.rstrip('/'), browser)
            world_fallback_navigation(args.url.rstrip('/'), browser)
            scrollable_tool_tables(args.url.rstrip('/'), browser)
            model_scout_dialog(args.url.rstrip('/'), browser)
        finally:
            browser.close()
    print('Shared chrome passed: bilingual routes, themes, responsive focus, search, photo viewer, tool tables, and model scout dialog.')


if __name__ == '__main__':
    main()
