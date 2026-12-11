#!/usr/bin/env python3
"""Smoke-test the static charging dashboard in Edge without contacting upstream."""
import argparse
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = '/tools/seu-charging/'
API = 'https://chargers.dpdns.org/api/get_status/'
NOW = datetime(2026, 6, 1, 4, tzinfo=timezone.utc)
LOCALES = {
    'en': ('', 'ltr', 'SEU E-bike Charging'),
    'zh-CN': ('zh/', 'ltr', '东南大学电瓶车充电查询'),
    'ru': ('ru/', 'ltr', 'Зарядка электровелосипедов в Юго-Восточном университете'),
    'ar': ('ar/', 'rtl', 'شحن الدراجات الكهربائية في جامعة جنوب شرق الصين'),
}
STATIONS = {
    # Both sites have two free sockets, but only East Gate has both in one box.
    'jiulonghu': {'橘园北侧': {'23#': [1, 2], '34#': [0, 0, 0, 0, 0, 0, 0, 1, 0, 2]},
                  '东门北侧': {'1#': [1, 0, 1]}},
    'sipailou': {'电子学院': {'1#': [1, 0]}},
    'dingjiaqiao': {'求恩1舍': {'1#': [1, 0]}},
}


def snapshot(campus, age):
    stations = [{'name': name, 'chargers': [{'name': box, 'sockets': sockets} for box, sockets in boxes.items()]}
                for name, boxes in STATIONS[campus].items()]
    return {'code': 200, 'last_update_time': int(NOW.timestamp() * 1000) - age, 'status': {'stations': stations}}


def no_overflow(page):
    assert page.evaluate('document.documentElement.scrollWidth === innerWidth'), 'Horizontal page overflow'


def check_static(page, path):
    alternates = {code: ROOT + route for code, (route, _, _) in LOCALES.items()}
    for code, (route, direction, title) in LOCALES.items():
        response = page.goto(path + route)
        assert response.ok, f'{response.status}: {response.url}'
        expect(page.locator('html')).to_have_attribute('lang', code)
        expect(page.locator('html')).to_have_attribute('dir', direction)
        expect(page.get_by_role('heading', name=title, level=1)).to_be_visible()
        links = page.locator('head link[rel="alternate"][hreflang]').evaluate_all(
            '(links) => links.map(a => [a.hreflang, new URL(a.href).pathname])')
        assert len(links) == 5 and dict(links) == {**alternates, 'x-default': ROOT}, (code, links)
        menu = page.locator('details[data-kt-languages]')
        menu.locator('summary').click()
        expect(menu.locator('[data-tool-locale]')).to_have_count(4)
        for locale, href in alternates.items():
            link = menu.locator(f'[data-tool-locale="{locale}"]')
            expect(link).to_be_visible()
            expect(link).to_have_attribute('href', href)
        expect(menu.locator('[aria-current="page"]')).to_have_attribute('data-tool-locale', code)
        expect(page.locator('[data-charge-board] img, [data-charge-board] picture')).to_have_count(0)
        assert 'seu-charging-source' not in page.content(), code


def check_dashboard(page, path, hits, screenshots):
    d = page.locator
    badge = d('[data-freshness]')
    search = d('[data-search]')
    sites = d('[data-sites] button')
    name = d('[data-site-name]')
    original = d('[data-site-original]')
    need = d('[data-need="2"]')
    auto = d('[data-auto]')
    refresh = d('[data-refresh]')
    page.goto(path)
    expect(badge).to_have_text('Latest report')
    expect(d('[data-count="total"]')).to_have_text('15')
    expect(d('[data-count="free"]')).to_have_text('4')
    expect(auto).not_to_be_checked()
    expect(refresh).to_be_disabled()
    expect(d('[data-cooldown]')).to_be_visible()
    assert hits == ['jiulonghu'], hits

    need.click()
    expect(need).to_have_attribute('aria-pressed', 'true')
    d('[data-view="matching"]').click()
    expect(sites).to_have_count(1)
    expect(d('.seu-section-head [data-match]')).to_have_text('\u20681\u2069 / \u20682\u2069')
    expect(sites.first).to_contain_text('North of East Gate')
    d('[data-pick-action]').click()
    expect(name).to_be_focused()
    expect(name).to_have_text('North of East Gate')
    expect(original).to_have_text('东门北侧')
    expect(original).to_be_visible()
    expect(d('[data-free-numbers]')).to_have_text('1 · 3')

    search.fill('橘园')
    expect(sites).to_have_count(0)
    expect(d('[data-empty]')).to_have_text('No matching sites')
    expect(d('[data-pick-action]')).to_be_hidden()
    d('[data-view="all"]').click()
    for query in ('橘园', 'north of juyuan', 'Цзюйюаня', 'شمال جُويوان'):
        search.fill(query)
        expect(sites).to_have_count(1)
        expect(name).to_have_text('North of Juyuan')
        expect(original).to_have_text('橘园北侧')
    search.fill('صندوق ٣٤')
    expect(sites).to_have_count(1)
    box = d('[data-box-index="1"]')
    expect(box).to_have_attribute('aria-pressed', 'true')
    expect(d('[data-outlets] li')).to_have_count(10)
    expect(d('[data-outlets] [data-tone="free"]')).to_have_count(1)
    expect(d('[data-free-numbers]')).to_have_text('8')
    expect(d('[data-box-qr]')).to_be_visible()
    expect(d('[data-box-qr]')).to_have_attribute('href', 'https://wx.jwnzn.com/njjwn/parseck.action?ck=3c4930da5b00&pid=27')

    search.fill('')
    d('[data-view="saved"]').click()
    expect(d('[data-empty]')).to_have_text('No saved sites on this campus')
    d('[data-view="all"]').click()
    sites.filter(has_text='North of Juyuan').click()
    box.click()
    expect(box).to_have_attribute('aria-pressed', 'true')
    d('[data-save]').click()
    expect(d('[data-save]')).to_have_attribute('aria-pressed', 'true')
    d('[data-view="saved"]').click()
    expect(sites).to_have_count(1)
    expect(name).to_have_text('North of Juyuan')
    d('[data-share]').click()
    expect(d('[data-share][data-copied] .kt-copy-icon-done')).to_be_visible()
    shared = urlsplit(page.evaluate('window.smokeCopied'))
    assert shared.path == ROOT and parse_qs(shared.query) == {
        'campus': ['jiulonghu'], 'station': ['橘园北侧'], 'box': ['34#'], 'need': ['2'],
    }, shared.geturl()
    no_overflow(page)
    if screenshots:
        page.screenshot(path=screenshots / 'desktop.png', full_page=True)

    requests = []
    # Edge may independently recheck the favicon when history changes the pathname.
    page.on('request', lambda request: requests.append(request.url)
            if request.is_navigation_request() and urlsplit(request.url).path != '/img/favicon_K.ico' else None)
    menu = d('details[data-kt-languages]')
    menu.locator('summary').click()
    menu.locator('[data-tool-locale="ar"]').click()
    expect(d('html')).to_have_attribute('lang', 'ar')
    expect(d('html')).to_have_attribute('dir', 'rtl')
    expect(d('#siteNav')).to_have_attribute('aria-label', 'Primary navigation')
    expect(d('.site-header .brand__name')).to_have_text('Kannmu')
    expect(d('[data-kt-copy=footer]')).to_have_text('أدوات Kannmu')
    expect(d('#searchOpen')).to_have_attribute('aria-label', 'Search site')
    expect(d('h1')).to_have_text(LOCALES['ar'][2])
    expect(name).to_have_text('شمال جُويوان')
    expect(original).to_have_text('橘园北侧')
    expect(box).to_have_attribute('aria-pressed', 'true')
    expect(need).to_have_text('٢')
    expect(d('[data-free-numbers]')).to_have_text('٨')
    expect(menu.locator('summary')).to_be_focused()
    assert urlsplit(page.url).path == ROOT + 'ar/' and parse_qs(urlsplit(page.url).query) == parse_qs(shared.query)
    menu.locator('summary').click()
    menu.locator('[data-tool-locale="en"]').click()
    expect(name).to_have_text('North of Juyuan')
    expect(d('[data-kt-copy=footer]')).to_have_text('Kannmu Tools')
    expect(d('#siteNav')).to_have_attribute('aria-label', 'Primary navigation')
    expect(box).to_have_attribute('aria-pressed', 'true')
    assert hits == ['jiulonghu'] and not requests, (hits, requests)
    d('[data-view="all"]').click()
    return shared.query


def check_copy_feedback(page, path, hits):
    page.clock.install(time=NOW)
    d = page.locator
    button = d('[data-share]')
    message = d('[data-share-message]')
    panel = d('[data-share-panel]')
    field = d('[data-share-link]')
    search = d('[data-search]')
    menu = d('[data-kt-languages]')
    modules = {}
    shared_path = '/tools/shared/copy-feedback.mjs'
    entry = ROOT + 'app.mjs'

    def loaded(response):
        url = urlsplit(response.url)
        if url.path in (entry, shared_path):
            modules.setdefault(url.path, []).append((url.query, response.status, response.headers['content-type']))

    page.on('response', loaded)
    page.goto(path + '?campaign=check#seu-detail')
    expect(d('[data-detail]')).to_be_visible()
    assert modules.keys() == {entry, shared_path}, modules
    for hits_for_module in modules.values():
        (query, code, mime), = hits_for_module
        assert code == 200 and 'javascript' in mime and re.fullmatch(r'v=[a-f0-9]{12}', query), modules
    assert modules[entry][0][0] == modules[shared_path][0][0], modules
    words = json.loads(d('[data-copy]').text_content())

    def switch(lang):
        menu.locator('summary').click()
        menu.locator(f'[data-tool-locale="{lang}"]').click()
        expect(d('html')).to_have_attribute('lang', lang)
        expect(d('html')).to_have_attribute('dir', LOCALES[lang][1])
        expect(menu.locator('summary')).to_be_focused()

    def result(locale):
        t = words[locale]
        expect(message).to_have_text(t['copied'])
        expect(button).to_have_attribute('title', t['copied'])
        expect(button).to_have_attribute('aria-label', t['share'])
        expect(button.locator('.kt-copy-icon-done')).to_be_visible()
        expect(button.locator('.kt-copy-icon-idle')).to_be_hidden()
        shared = urlsplit(page.evaluate('window.smokeCopied'))
        assert shared.path == ROOT + LOCALES[locale][0] and shared.fragment == 'seu-detail', shared
        params = parse_qs(shared.query)
        assert params.get('campus') == ['jiulonghu'] and params.get('campaign') == ['check'], params
        assert params.get('station') and params.get('box'), params

    for locale in LOCALES:
        if locale != 'en':
            switch(locale)
        button.press('Enter')
        result(locale)
        expect(button).to_be_focused()
        page.clock.fast_forward(1200)
        button.press('Enter')
        page.clock.fast_forward(1250)
        result(locale)  # The first click's timeout must not clear the second click.
        page.clock.fast_forward(1200)
        expect(button).not_to_have_attribute('data-copied', re.compile('.*'))
        expect(button.locator('.kt-copy-icon-idle')).to_be_visible()
        expect(button).to_have_attribute('title', words[locale]['share'])
        expect(message).to_be_empty()

    page.evaluate('window.smokeCopyMode = "denied"')
    button.press('Enter')
    expect(panel).to_be_visible()
    expect(field).to_be_focused()
    expect(message).to_have_text(words['ar']['copy_manual'])
    previous = field.input_value()
    assert previous == page.evaluate('window.smokeCopied')
    assert field.evaluate('(input) => input.selectionStart === 0 && input.selectionEnd === input.value.length')
    d('[data-need="2"]').click()
    expect(panel).to_be_visible()
    assert parse_qs(urlsplit(field.input_value()).query)['need'] == ['2']

    page.evaluate('window.smokeCopyMode = "deferred"')
    button.press('Enter')
    switch('ru')
    expect(panel).to_be_visible()
    new_url = field.input_value()
    assert urlsplit(new_url).path == ROOT + 'ru/' and new_url != previous
    page.evaluate('async () => { rejectCopy(); await Promise.resolve(); }')
    expect(menu.locator('summary')).to_be_focused()
    expect(field).to_have_value(new_url)
    expect(message).to_be_empty()

    button.press('Enter')
    search.focus()
    page.evaluate('async () => { rejectCopy(); await Promise.resolve(); }')
    expect(message).to_have_text(words['ru']['copy_manual'])
    expect(search).to_be_focused()
    button.press('Enter')
    d('[data-box-index]').last.click()
    page.evaluate('async () => { rejectCopy(); await Promise.resolve(); }')
    expect(panel).to_be_hidden()
    expect(message).to_be_empty()
    assert hits == ['jiulonghu'], hits


def check_refresh(page, path, hits, mock):
    d = page.locator
    badge = d('[data-freshness]')
    other = page.context.new_page()
    other.clock.install(time=NOW)
    other.goto(path)
    expect(other.locator('[data-cooldown]')).to_be_visible()
    expect(other.locator('[data-refresh]')).to_be_disabled()
    assert hits == ['jiulonghu'], hits
    other.close()
    page.bring_to_front()

    d('[data-campus="sipailou"]').click()
    expect(badge).to_have_text('Waiting for data')
    assert hits == ['jiulonghu'], hits
    page.clock.fast_forward(13_000)
    expect(d('[data-site-name]')).to_have_text('School of Electronics')
    d('[data-campus="dingjiaqiao"]').click()
    page.clock.fast_forward(13_000)
    expect(d('[data-site-name]')).to_have_text("Qiu'en Dorm 1")
    assert hits == ['jiulonghu', 'sipailou', 'dingjiaqiao'], hits

    auto = d('[data-auto]')
    auto.check()
    page.evaluate("Object.defineProperty(document, 'hidden', {value:true, configurable:true})")
    page.clock.fast_forward(121_000)
    assert len(hits) == 3, hits
    mock['status'] = 503
    page.evaluate("delete document.hidden; document.dispatchEvent(new Event('visibilitychange'))")
    expect(badge).to_have_text('Showing last report')
    expect(d('[data-count="total"]')).to_have_text('2')
    expect(auto).not_to_be_checked()
    assert hits[3:] == ['dingjiaqiao'], hits

    mock['status'] = 429
    page.clock.fast_forward(121_000)
    auto.check()
    expect(badge).to_have_text('Source rate limit')
    expect(d('[data-count="total"]')).to_have_text('2')
    expect(auto).not_to_be_checked()
    d('[data-campus="jiulonghu"]').click()
    page.clock.fast_forward(1_000_000)  # Past the built-in pause, but not Retry-After.
    expect(d('[data-refresh]')).to_be_disabled()
    assert hits[3:] == ['dingjiaqiao', 'dingjiaqiao'], hits


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base', nargs='?', default='http://127.0.0.1:4181')
    parser.add_argument('--channel', default='msedge', help='Installed Chromium channel (default: msedge)')
    parser.add_argument('--screenshots', type=Path, help='Optional directory for preview screenshots')
    args = parser.parse_args()
    base = args.base.rstrip('/')
    path = base + ROOT
    local = urlsplit(base).netloc
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    hits, errors = [], []
    mock = {'status': 200, 'age': 0}

    def route_request(route):
        request = route.request
        if request.url.startswith(API):
            campus = urlsplit(request.url).path.rsplit('/', 1)[-1]
            hits.append(campus)
            headers = {'Access-Control-Allow-Origin': '*'}
            assert request.method == 'GET' and campus in STATIONS, request.url
            assert not set(request.all_headers()) & {'cookie', 'authorization', 'referer'}, request.url
            if mock['status'] == 200:
                route.fulfill(json=snapshot(campus, mock['age']), headers=headers)
            else:
                route.fulfill(status=mock['status'], headers={**headers, 'Retry-After': '1200',
                              'Access-Control-Expose-Headers': 'Retry-After'} if mock['status'] == 429 else headers)
        elif urlsplit(request.url).netloc == local:
            route.continue_()
        else:
            route.abort()

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=args.channel)

        def context(**options):
            ctx = browser.new_context(service_workers='block', **options)
            ctx.route('**/*', route_request)
            ctx.on('page', lambda page: page.on('pageerror', lambda error: errors.append(str(error))))
            return ctx

        static = context(java_script_enabled=False)
        check_static(static.new_page(), path)
        catalog = static.request.get(f'{base}/tools/catalog.json', max_redirects=0).json()
        assert any(tool['id'] == 'seu-charging' for tool in catalog['tools'])
        directory = static.request.get(path + 'data.json', max_redirects=0).json()
        assert directory['kind'] == 'source-directory' and len(directory['campuses']) == 3
        assert directory['locales'] == {code: route for code, (route, _, _) in LOCALES.items()}
        assert 'seu-charging-source' not in str(directory)
        static.close()
        assert not hits, hits

        desktop = context(viewport={'width': 1280, 'height': 840})
        desktop.add_init_script("Object.defineProperty(navigator, 'clipboard', {value: {"
                                "writeText: async (text) => { window.smokeCopied = text; }}})")
        page = desktop.new_page()
        page.clock.install(time=NOW)
        selection = check_dashboard(page, path, hits, args.screenshots)
        check_refresh(page, path, hits, mock)
        desktop.close()

        hits.clear()
        mock.update(status=200, age=0)
        feedback = context(viewport={'width': 1280, 'height': 840})
        feedback.add_init_script('''
            window.smokeCopyMode = 'success';
            Object.defineProperty(navigator, 'clipboard', { value: {
                writeText(text) {
                    window.smokeCopied = text;
                    if (smokeCopyMode === 'denied') return Promise.reject(new Error('Denied'));
                    if (smokeCopyMode === 'deferred') return new Promise((resolve, reject) => {
                        window.rejectCopy = () => reject(new Error('Denied'));
                    });
                    return Promise.resolve();
                }
            }});
        ''')
        check_copy_feedback(feedback.new_page(), path, hits)
        feedback.close()

        hits.clear()
        mock.update(status=200, age=650_000)
        mobile = context(viewport={'width': 360, 'height': 800}, is_mobile=True, has_touch=True, color_scheme='dark')
        page = mobile.new_page()
        page.clock.install(time=NOW)
        page.goto(path + 'ar/?' + selection)
        expect(page.locator('html')).to_have_attribute('dir', 'rtl')
        expect(page.locator('[data-freshness]')).to_have_text('بيانات قديمة')
        expect(page.locator('[data-site-name]')).to_have_text('شمال جُويوان')
        expect(page.locator('[data-box-index="1"]')).to_have_attribute('aria-pressed', 'true')
        expect(page.locator('[data-box-qr]')).to_be_visible()
        expect(page.locator('[data-free-numbers]')).to_have_text('٨')
        no_overflow(page)
        if args.screenshots:
            page.screenshot(path=args.screenshots / 'mobile-ar.png', full_page=True)
        assert hits == ['jiulonghu'], hits
        mobile.close()

        hits.clear()
        mock['status'] = 503
        offline = context()
        page = offline.new_page()
        page.goto(path + '?' + urlencode({'campus': 'sipailou'}))
        expect(page.locator('[data-freshness]')).to_have_text('Source unavailable')
        expect(page.locator('[data-count="free"]')).to_have_text('–')
        page.locator('.seu-sources summary').click()
        expect(page.get_by_role('link', name='Community charging map')).to_be_visible()
        assert hits == ['sipailou'], hits
        offline.close()
        assert not errors, errors
        print('Charging smoke passed: SSR locales, group match, search, favorites, share, RTL, and mocked refresh/error states.')


if __name__ == '__main__':
    main()
