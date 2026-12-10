"""Browser regression for the shared site shell. Run against a built Jekyll site."""

import argparse
import re
from urllib.parse import parse_qs, urlencode, urlsplit

from playwright.sync_api import expect, sync_playwright


STYLE = '''el => {
  const style = getComputedStyle(el);
  return [style.fontFamily, style.fontSize, style.fontWeight, style.letterSpacing,
          style.borderRadius, el.getBoundingClientRect().height];
}'''
ROUTES = dict(zip(('/', '/tools/', '/games/', '/gyms/', '/archive/', '/portfolio/', '/about/'),
                  ('Home', 'Tools', 'Games', 'Gyms', 'Articles', 'Photography', 'About')))
ZH_LABELS = ('首页', '工具', '游戏', '训练场', '文章', '摄影', '关于')


def breakpoint_focus(page):
    wide = {'width': 1024, 'height': 780}
    narrow = {'width': 390, 'height': 780}
    nav = page.locator('#siteNav')
    burger = page.locator('#navBurger')
    links = nav.locator('a')
    page.set_viewport_size(wide)
    expect(burger).to_be_hidden()
    expect(nav).to_be_visible()
    assert page.evaluate('document.querySelector(".site-tools").getBoundingClientRect().right <= innerWidth')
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

    # Visiting a page (and even opening an empty search) should not load search data or helpers.
    visit('/')
    search_assets = ('/js/article-search.mjs', '/js/fetch-json.mjs', '/search.json')
    assert not any(asset in requests for asset in search_assets), requests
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
            expect(page.locator('#siteNav a[aria-current=page]')).to_have_text(active)
            locale = page.locator('.site-header [data-site-language]')
            expect(locale).to_have_text('English' if zh else '简体中文')
            assert locale.get_attribute('href') == ('' if zh else '/zh') + route
            pair = links.first.evaluate(STYLE), locale.evaluate(STYLE)
            previous = by_locale.setdefault(zh, pair)
            assert previous == pair, (route, previous, pair)
            assert page.locator('.site-footer a').count() >= 7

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

    page.set_viewport_size({'width': 1024, 'height': 780})
    visit('/tools/')
    assert page.locator('#siteNav').bounding_box()['x'] + page.locator('#siteNav').bounding_box()['width'] <= page.locator('.site-tools').bounding_box()['x'], 'Navigation overlaps actions near breakpoint'
    breakpoint_focus(page)
    visit('/zh/portfolio/')
    breakpoint_focus(page)
    assert not errors, errors
    context.close()

    fallback = browser.new_context(service_workers='block')
    fallback.add_init_script("delete HTMLElement.prototype.popover; sessionStorage.setItem('kannmu:detected-language', 'en')")
    fallback_page = fallback.new_page()
    fallback_page.goto(base + '/zh/about/', wait_until='domcontentloaded')
    breakpoint_focus(fallback_page)
    fallback.close()

    no_js = browser.new_context(java_script_enabled=False, viewport={'width': 320, 'height': 720})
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
        assert loaded.value.ok and loaded.value.headers.get('content-type', '').startswith('image/webp'), full_url
    no_js.close()

    # Navigation and locale switching must work without the deferred runtime.
    early = browser.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
    early.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
    early.route('**/js/{site-chrome,site-search,site-locale}.js*', lambda route: route.abort())
    first_paint = early.new_page()
    first_paint.goto(base + '/about/?ref=early#research', wait_until='commit')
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
    early.close()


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
            assert nav.bounding_box()['y'] >= header.bounding_box()['height'] - 1, (width, route)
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
    for route, width, touch in (('/about/', 1280, False), ('/zh/about/', 390, True)):
        context = browser.new_context(viewport={'width': width, 'height': 780},
                                      service_workers='block', has_touch=touch)
        context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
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
             ('Kannmu World', 'Tool', '/tools/kannmu-world/'),
             ('Photography', 'Photography', '/portfolio/'), ('LaTeX', 'Article', '/en/trae-latex-academic-writing/')],
        '/zh': [('CalcFlow', '工具', '/tools/calcflow/zh/'), ('无限城', '游戏', '/games/infinite-castle/zh/'),
                ('自然视听', '工具', '/tools/kannmu-world/zh/'),
                ('摄影', '摄影', '/zh/portfolio/'), ('LaTeX', '文章', '/zh/2025/08/16/Trae-Latex-Academic-Writing/')],
    }
    rows = context.request.get(base + '/search.json').json()
    tool_rows = {row['url']: row for row in rows if row.get('type') == 'tool'}
    photography_rows = [(row['url'], row['lang']) for row in rows if row.get('type') == 'portfolio']
    assert sorted(photography_rows) == [('/portfolio/', 'en'), ('/zh/portfolio/', 'zh-CN')], photography_rows
    legacy_rows = [row['url'] for row in rows if re.match(r'^(?:/zh)?/portfolio/#', row['url'])]
    assert not legacy_rows, f'Obsolete portfolio anchors are still indexed: {legacy_rows}'
    tool_catalog = context.request.get(base + '/tools/catalog.json').json()
    game_catalog = context.request.get(base + '/games/catalog.json').json()
    gym_catalog = context.request.get(base + '/gyms/catalog.json').json()
    feature_urls = {
        'tools': {urlsplit(url).path for entry in tool_catalog['tools'] for url in (entry['url'], *entry['localized_urls'].values())},
        'games': {urlsplit(url).path for entry in game_catalog['games'] for url in (entry['url'], *entry['localized_urls'].values())},
        'gyms': {urlsplit(url).path for entry in gym_catalog['gyms'] for url in (entry['url'], *entry['localized_urls'].values())},
    }
    for prefix, cases in terms.items():
        page.goto(base + prefix + '/')
        modules = page.locator('.home-console__module')
        expect(modules).to_have_count(4)
        expect(page.locator('.home-console__module-index')).to_have_text(['01', '02', '03', '04'])
        for module, path in zip(modules.all(), ('/tools/', '/games/', '/gyms/', '/archive/')):
            expect(module).to_have_attribute('href', prefix + path)
            expect(module.locator('.home-console__module-count')).to_have_text(re.compile(r'^\d+$'))
        expect(page.locator('.hero__media, .hero__actions')).to_have_count(0)
        recent = page.locator('#recent-posts .note-grid--index .note-card')
        expect(recent).to_have_count(4)
        for article in recent.all():
            expect(article.locator('time[datetime]')).to_have_count(1)
            expect(article.locator('h3')).to_be_visible()
            expect(article.locator('p')).to_have_count(0)
        for section, kind in (('#recent-tools', 'tools'), ('#home-games', 'games'), ('#home-gyms', 'gyms')):
            features = page.locator(section + ' .home-feature')
            assert features.count() > 0, (prefix, section)
            for feature in features.all():
                assert urlsplit(feature.get_attribute('href')).path.removeprefix('/zh') in {
                    urlsplit(candidate).path.removeprefix('/zh') for candidate in feature_urls[kind]
                }, (prefix, section, feature.get_attribute('href'))
                image = feature.locator('img')
                alt = image.get_attribute('alt')
                assert alt and alt.strip(), (prefix, section)
                assert image.get_attribute('width') and image.get_attribute('height'), (prefix, section)
                assert urlsplit(image.get_attribute('src')).path.endswith('.webp'), (prefix, section)
                assert image.evaluate('img => img.complete && img.naturalWidth > 0 && img.naturalHeight > 0'), (prefix, section)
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
        expect(page.locator('.rd-prose a[href^="https://kannmu.com/"]').first).to_have_attribute('href',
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
        page.locator('#search-input').fill('无限城' if zh else 'Infinite Castle')
        expect(page.locator('#search-status')).to_have_text('找到 1 条结果。' if zh else '1 result found.')
        expect(page.locator('[data-search-archive]')).to_have_attribute('href', base + ('/zh' if zh else '') + '/archive/')
        link = page.locator('#search-results > li > a')
        expect(link).to_have_attribute('hreflang', 'zh-CN' if zh else 'en')
        expect(link).to_be_visible()
        assert page.locator('#searchPage').evaluate('el => el.scrollWidth <= el.clientWidth'), page.url
        (link.tap if zh else link.click)()
        target = '/games/infinite-castle/zh/' if zh else '/games/infinite-castle/?lang=en'
        expect(page).to_have_url(base + target)
        expect(page.locator('html')).to_have_attribute('lang', 'zh-CN' if zh else 'en')
        context.close()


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
        page = context.new_page()
        url = base + locale + '/portfolio/#sp-pf-photography'
        response = page.goto(url, wait_until='domcontentloaded')
        assert response and response.ok, url
        page.wait_for_function("document.querySelector('.pf-page')?.dataset.catalogLoaded === 'true'")
        feature = page.locator('[data-pf-feature]')
        feature_year = feature.get_attribute('data-year')
        photos = page.locator('[data-pf-photo]')
        opener = feature.locator('[data-pf-photo]')
        expect(feature).to_be_visible()
        assert opener.evaluate("link => link.closest('[data-pf-feature]') !== null"), page.url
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
        known_years = {year for year in years if re.fullmatch(r'[0-9]{4}', year)}
        year_select = page.locator('select[data-pf-year]')
        if known_years:
            expect(year_select).to_be_visible()
            all_years = year_select.input_value()
            options = year_select.locator('option').evaluate_all('options => options.map(option => option.value)')
            assert all_years not in known_years and len(options) == len(known_years) + 1, options
            assert set(options) == known_years | {all_years}, options
            expect(visible_tiles).to_have_count(len(years))
            for year in sorted(known_years):
                year_select.select_option(year)
                count = years.count(year)
                expect(visible_tiles).to_have_count(count)
                assert visible_tiles.evaluate_all('tiles => tiles.map(tile => tile.dataset.year)') == [year] * count, year
                if feature_year == year:
                    expect(feature).to_be_visible()
                else:
                    expect(feature).to_be_hidden()
            year_select.select_option(all_years)
            expect(visible_tiles).to_have_count(len(years))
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
    second.goto(base + '/zh/tools/')
    check_theme(first, 'light', None)
    check_theme(second, 'light', None)
    first.locator('#themeToggle').press('Enter')
    check_theme(first, 'dark', 'dark')
    check_theme(second, 'dark', 'dark')
    expect(second.locator('.toolbox-card').first).to_have_css('background-color', 'rgb(29, 31, 33)')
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
    expect(first.locator('#themeToggle')).to_be_hidden()
    expect(first.locator('meta[name="color-scheme"]')).to_have_attribute('content', 'light')
    expect(first.locator('html')).to_have_css('color-scheme', 'light')
    context.close()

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
    expect(page.locator('body')).to_have_css('background-color', 'rgb(21, 22, 23)')
    expect(page.locator('#siteHeader')).to_have_css('background-color', 'rgb(29, 31, 33)')
    expect(page.locator('.toolbox-card').first).to_have_css('background-color', 'rgb(29, 31, 33)')
    plain.close()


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
        assert expected[-2:] == [44, 0], expected
        for route in ('/en/genplant/', '/games/strata-courts/zh/guide/',
                      '/tools/ai-prices/zh/', '/tools/spatial-soundfield/zh/',
                      '/tools/pholo/zh/', '/tools/seu-charging/zh/'):
            response = page.goto(base + route, wait_until='load')
            assert response and response.ok, route
            control = page.locator(':is(.site-header, .kt-header) .locale-control')
            expect(control).to_be_visible()
            assert control.evaluate(geometry)[-2] >= 44, route
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), route
        context.close()


def games_and_tool_themes(base, browser):
    context = browser.new_context(viewport={'width': 390, 'height': 780}, color_scheme='dark',
                                  reduced_motion='reduce', service_workers='block')
    context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
    page = context.new_page()
    second = context.new_page()
    feature_urls = {
        'games': {urlsplit(url).path for entry in context.request.get(base + '/games/catalog.json').json()['games']
                  for url in (entry['url'], *entry['localized_urls'].values())},
        'gyms': {urlsplit(url).path for entry in context.request.get(base + '/gyms/catalog.json').json()['gyms']
                 for url in (entry['url'], *entry['localized_urls'].values())},
    }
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
        games = page.locator('#home-games')
        expect(games.locator('h2')).to_have_text('精选游戏' if prefix else 'Featured games')
        game_features = games.locator('.home-feature')
        assert game_features.count() > 0
        for feature in game_features.all():
            href = feature.get_attribute('href')
            assert urlsplit(href).path in feature_urls['games'], href
            expect(feature.locator('img')).to_have_attribute('alt', re.compile(r'\S'))
        gyms = page.locator('#home-gyms .home-feature')
        assert gyms.count() > 0
        for feature in gyms.all():
            assert urlsplit(feature.get_attribute('href')).path in feature_urls['gyms'], feature.get_attribute('href')
        expect(page.locator('.link-arrow').filter(has=page.get_by_text('全部游戏' if prefix else 'All games'))).to_have_attribute('href', prefix + '/games/')
        modules = page.locator('.home-console__module')
        expect(modules).to_have_count(4)
        expect(page.locator('.hero__media, .hero__actions')).to_have_count(0)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), page.url

    page.goto(base + '/tools/')
    page.locator('#themeToggle').click()  # Explicit light, against a dark OS.
    page.locator('.toolbox-open[href="/tools/ai-prices/"]').click()
    expect(page.locator('html')).to_have_css('color-scheme', 'light')
    expect(page.locator('body')).to_have_css('background-color', 'rgb(242, 240, 235)')
    expect(page.locator('.kt-language')).to_have_attribute('href', re.compile(r'/tools/ai-prices/zh/$'))
    page.locator('.kt-language').click()
    expect(page.locator('html')).to_have_attribute('data-theme', 'light')
    expect(page.locator('.ap')).to_have_css('--ap-strong', '#e05a2b')
    toggle = page.get_by_role('button', name='深色模式')
    expect(toggle).to_have_attribute('aria-pressed', 'false')
    expect(toggle.locator('.icon-moon')).to_be_visible()

    second.goto(base + '/zh/tools/')
    second.locator('#themeToggle').click()  # Follow the system again, including an already-open tool.
    expect(page.locator('html')).to_have_css('color-scheme', 'dark')
    expect(page.locator('body')).to_have_css('background-color', 'rgb(21, 22, 23)')
    expect(page.locator('.ap')).to_have_css('--ap-strong', '#ea683b')
    expect(page.locator('body')).to_have_css('--kt-error', '#ff9a8e')
    expect(toggle.locator('.icon-sun')).to_be_visible()
    toggle.press('Space')
    expect(toggle).to_have_attribute('aria-pressed', 'false')
    expect(second.locator('html')).to_have_css('color-scheme', 'light')
    page.locator('.kt-nav-link').click()
    expect(page).to_have_url(base + '/zh/tools/')
    expect(page.locator('#themeToggle')).to_have_attribute('aria-pressed', 'false')

    page.goto(base + '/tools/pholo/zh/')
    fixed_toggle = page.get_by_role('button', name='站点深色模式')
    expect(fixed_toggle).to_have_attribute('aria-pressed', 'false')
    fixed_toggle.press('Enter')
    expect(fixed_toggle).to_have_attribute('aria-pressed', 'true')
    expect(page.locator('.kt-header')).not_to_have_css('background-color', 'rgb(248, 247, 243)')
    expect(page.locator('meta[name="color-scheme"]')).to_have_attribute('content', 'normal')
    expect(second.locator('#themeToggle')).to_have_attribute('aria-pressed', 'true')

    page.route('**/js/site-chrome.js*', lambda route: route.abort())
    second.locator('#themeToggle').click()
    for tool in ('text-file-merger', 'calcflow', 'spatial-soundfield'):
        page.goto(f'{base}/tools/{tool}/zh/')
        expect(page.locator('html')).to_have_css('color-scheme', 'light')
        expect(page.locator('#themeToggle')).to_be_hidden()
        expect(page.locator('body')).to_have_css('background-color', 'rgb(242, 240, 235)')
    context.close()


def readable_game_guides(base, browser):
    contrast = '''el => {
      const lane = el.closest('.rd-lane');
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
                    rules = ['seed', 'debug', 'inspect', 'no-pointer-lock']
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
                    ratio = page.locator(selector).first.evaluate(contrast)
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
        page = context.new_page()
        for suffix, other, games in (('', 'zh/', '/games/'), ('zh/', '', '/zh/games/')):
            query = '?seed=bridge-7' if scripted else ''
            page.goto(root + suffix + query, wait_until='load')
            if scripted:
                expect(page.locator('#game')).to_have_attribute('data-state', 'error')
            nav = page.locator('.site-links[aria-label="Strata Courts"]')
            for link in nav.get_by_role('link').all():
                box = link.bounding_box()
                assert box and 0 <= box['x'] and box['x'] + box['width'] <= width + 1 and box['height'] >= 44, box
            expect(nav.locator('a[href="' + games + '"]')).to_be_visible()
            if width > 500:
                nav.locator('[data-guide-link]').click()
                expect(page).to_have_url(root + suffix + 'guide/' + query)
                page.go_back()
            nav.locator('[data-site-language]').click()
            expect(page).to_have_url(root + other + query)
            expect(nav.get_by_role('link')).to_have_count(3 if width > 500 else 2)
        context.close()


def world_fallback_navigation(base, browser):
    root = base + '/tools/kannmu-world/'
    for width, height, touch in ((1280, 850, False), (320, 568, True)):
        context = browser.new_context(viewport={'width': width, 'height': height},
                                      is_mobile=touch, has_touch=touch, service_workers='block')
        context.add_init_script("""sessionStorage.setItem('kannmu:detected-language', 'en');
            Object.defineProperty(navigator, 'gpu', {value: undefined});""")
        page = context.new_page()
        for suffix, other, lang, prefix in (('', 'zh/', 'en', ''), ('zh/', '', 'zh-CN', '/zh')):
            page.goto(root + suffix, wait_until='load')
            expect(page.locator('html')).to_have_attribute('lang', lang)
            expect(page.locator('#start-card')).to_be_hidden()
            expect(page.locator('#themeToggle')).to_have_count(1)
            expect(page.locator('[data-tool-language]')).to_have_count(1)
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
                # Clear the skip fragment before checking the locale links themselves.
                page.evaluate("history.replaceState(null, '', location.pathname)")
            nav = page.locator('.world-site-chrome').get_by_role('navigation')
            expect(nav.get_by_role('link')).to_have_count(3)
            message_box = fallback.locator('.message-card__copy').bounding_box()
            assert message_box and 0 < message_box['x'] and message_box['x'] + message_box['width'] < width, (page.url, message_box)
            assert message_box['y'] >= 0 and message_box['y'] + message_box['height'] <= height, (page.url, message_box)
            for link in nav.get_by_role('link').all():
                box = link.bounding_box()
                assert box and 0 <= box['x'] and box['x'] + box['width'] <= width and box['height'] >= 44, (page.url, box)
            expect(nav.locator('a.kt-brand')).to_have_attribute('href', prefix + '/')
            language = nav.locator('[data-tool-language]')
            if touch:
                language.tap()
            else:
                language.press('Enter')
            expect(page).to_have_url(root + other)
            expect(fallback).to_be_visible()
            nav.locator('[data-tool-language]').click()
            expect(page).to_have_url(root + suffix)
            back = nav.locator('a.kt-nav-link')
            if touch:
                back.tap()
            else:
                back.press('Enter')
            expect(page).to_have_url(base + prefix + '/tools/')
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
        browser = runtime.chromium.launch(channel=args.channel)
        try:
            if args.game_guides_only:
                readable_game_guides(base, browser)
                print('Game guides passed: both languages, replay URLs, keyboard, themes, and no-script return links.')
                return
            check(base, browser)
            narrow_header_controls(base, browser)
            search_backdrop(base, browser)
            expanded_search_and_feeds(args.url.rstrip('/'), browser)
            game_search_language(args.url.rstrip('/'), browser)
            search_timeout(args.url.rstrip('/'), browser)
            search_input_updates(args.url.rstrip('/'), browser)
            portfolio_dialog(args.url.rstrip('/'), browser)
            theme_preferences(args.url.rstrip('/'), browser)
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
