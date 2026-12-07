"""Check real client date flows and the versioned module graph in both tool locales."""

import argparse
import re
from urllib.parse import parse_qs, urlencode, urlsplit

from playwright.sync_api import expect, sync_playwright

SHARED = '/tools/shared/civil-date.mjs'
PHOTO = 'china-photo-light'
HOLIDAY = 'china-holiday-planner'
PLAN = dict(year=2027, leave=3, start='2027-02-02', end='2027-02-13')
PHOTOS = ['2000-02-29', '2027-02-29', '1991-12-31', '2099-12-31']


def holiday(page, valid):
    expect(page.locator('[data-chp-controls]')).to_be_visible()
    plan = page.locator('.chp-plan').first
    status = page.locator('[data-chp-status]')
    pinned = plan.locator('[data-chp-shared]')
    if valid:
        expect(status).to_be_hidden()
        expect(pinned).to_be_visible()
        for name in ('start', 'end'):
            expect(plan.locator(f'[data-chp-{name}]')).to_have_attribute('datetime', PLAN[name])
    else:
        expect(status).to_be_visible()
        expect(pinned).to_be_hidden()
    return [status.text_content(), plan.inner_text()]


def photo(page, requested):
    active = requested if requested in ('2000-02-29', '2099-12-31') else '2027-01-01'
    expect(page.locator('[data-photo] [data-form]')).to_be_visible()
    expect(page.locator('#photo-date')).to_have_value(active)
    expect(page.locator('#photo-city')).to_have_value('urumqi')
    expect(page.locator('[data-val="plan-date"]')).to_have_attribute('datetime', active)
    local = [page.locator(f'[data-val="{name}"]').get_attribute('datetime') for name in ('sunrise', 'sunset')]
    assert all(re.fullmatch(rf'{active}T\d\d:\d\d:00\+08:00', item) for item in local), local
    link = parse_qs(urlsplit(page.locator('[data-tool-language]').get_attribute('href')).query)
    assert link.get('date') == [active] and link.get('city') == ['urumqi'], link
    return active, local


def check(browser, base, slug, lang, legacy=False):
    zh = lang == 'zh-CN'
    baseurl = urlsplit(base).path.rstrip('/')
    path = f'/tools/{slug}/'
    core = 'light.mjs' if slug == PHOTO else 'core.mjs'
    entry = path + 'app.mjs'
    scripts = [baseurl + name for name in (entry, path + core, SHARED)]
    with browser.new_context(timezone_id='Pacific/Kiritimati' if zh else 'America/Los_Angeles',
                             viewport={'width': 390 if zh else 1440, 'height': 850}, color_scheme='dark' if zh else 'light',
                             service_workers='block') as context:
        context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
        same = urlsplit(base).netloc
        context.route('**/*', lambda route: route.continue_() if urlsplit(route.request.url).netloc == same else route.abort())
        page = context.new_page()
        page.clock.set_fixed_time('2026-12-31T16:01:00Z')  # Already Jan 1 in Shanghai.
        responses, errors = {}, []
        page.on('pageerror', lambda error: errors.append(str(error)))

        def loaded(response):
            url = urlsplit(response.url)
            if url.path in scripts:
                responses.setdefault(url.path, []).append((url.query, response.status, response.headers['content-type']))

        page.on('response', loaded)
        queries = [dict(city='urumqi', date=value) for value in PHOTOS] if slug == PHOTO else [PLAN, {**PLAN, 'start': '2027-02-29'}]
        results = []
        for params in queries:
            responses.clear()
            route = path + ('zh/' if zh else '')
            response = page.goto(base + route + '?' + urlencode(params), wait_until='load')
            assert response and response.ok and urlsplit(page.url).path == baseurl + route, page.url
            expect(page.locator('html')).to_have_attribute('lang', lang)
            results.append(photo(page, params['date']) if slug == PHOTO else holiday(page, params is PLAN))
            if not legacy:
                assert set(responses) == set(scripts), (scripts, responses)
                versions = set()
                for hits in responses.values():
                    (version, code, mime), = hits
                    assert code == 200 and 'javascript' in mime and re.fullmatch(r'v=[a-f0-9]{12}', version), responses
                    versions.add(version)
                assert len(versions) == 1, responses
        assert not errors, errors
        return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base_url')
    parser.add_argument('--compare-baseline', help='Optional built site with the original date validation')
    parser.add_argument('--browser', choices=('chromium', 'firefox', 'webkit'), default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        engine = getattr(pw, args.browser)
        browser = engine.launch(**({'channel': 'chromium'} if args.browser == 'chromium' else {}))
        for slug in (HOLIDAY, PHOTO):
            observed = []
            for lang in ('en', 'zh-CN'):
                current = check(browser, args.base_url.rstrip('/'), slug, lang)
                if args.compare_baseline:
                    before = check(browser, args.compare_baseline.rstrip('/'), slug, lang, legacy=True)
                    assert before == current, (slug, lang, before, current)
                observed.append(current)
            if slug == PHOTO:
                assert observed[0] == observed[1], 'Solar results must not vary with host locale or time zone'
            print(f'{args.browser} {slug}: both locales, date fallback and versioned dependencies passed', flush=True)
        browser.close()


if __name__ == '__main__':
    main()
