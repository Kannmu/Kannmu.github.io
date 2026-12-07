"""Check real snapshot requests and localized fallback UI on rendered tool routes."""

import argparse
import re
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

SHARED = '/js/fetch-json.mjs'
# Entry, snapshot, ready UI, failure UI, static fallback that must survive.
TOOLS = {
    'conference-proceedings': ('app.mjs', 'data.json', '[data-proceedings-form]', '[data-proceedings-status]', '[data-proceedings-rows] tr'),
    'journal-output-trends': ('app.mjs', 'data.json', '[data-jt-controls]', '[data-jt-fallback]', '[data-jt-table] tbody tr'),
    'ai-oss': ('reality.js', 'data.json', '[data-export]', '[data-load-error]', '[data-rows] tr'),
    'web-slop-index': ('index.mjs', 'data.json', '#trends [data-controls]:not([inert])', '[data-chart-status]', '#ws-readings tbody tr'),
    'undercover-pair-lab': ('app.mjs', 'pairs.json', '#upl-play button[type=submit]', '[data-upl-error]', None),
    'ai-model-scout': ('scout.mjs', 'data.json', '[data-export]', '[data-load-error]', '[data-results] tr'),
}


def start(page, slug):
    if slug == 'conference-proceedings':
        first = page.locator('[data-proceedings-form] select[name=series] option').nth(1)
        selection = first.get_attribute('value')
        page.locator('[data-proceedings-form] select[name=series]').select_option(selection)
        expect(page.locator('[data-preview-caption]')).to_be_hidden()
        return page.locator('[data-proceedings-rows] tr').all_text_contents()
    if slug == 'journal-output-trends':
        expect(page.locator('[data-jt-chart] svg').first).to_be_visible()
        page.locator('#jt-range').select_option(index=0)
        return page.locator('[data-jt-table] tr').all_text_contents()
    if slug == 'ai-oss':
        option = page.locator('[data-topic="rag"]')
        option.click()
        expect(option).to_have_attribute('aria-pressed', 'true')
        return page.locator('[data-rows] tr').all_text_contents()
    if slug == 'web-slop-index':
        expect(page.locator('[data-chart] canvas').first).to_be_visible()
        page.locator('[data-metric="unseen_rate"]').click()
        expect(page.locator('[data-baseline]')).to_be_hidden()
        return page.locator('[data-unit]').text_content(), page.locator('#ws-readings tbody tr').all_text_contents()
    if slug == 'undercover-pair-lab':
        page.locator('label[for="upl-mode-deck"]').click()
        page.locator('#upl-deck-category').select_option('food')
        page.locator('#upl-deck-difficulty').select_option('easy')
        page.locator('#upl-rounds').fill('3')
        page.locator('#upl-seed').fill('json-smoke')
        page.locator('#upl-deck button[type=submit]').click()
        expect(page.locator('#upl-pairs > li')).to_have_count(3)
        return page.locator('#upl-pairs > li').all_text_contents()
    page.locator('[data-mode="value"]').click()
    expect(page.locator('[data-mode="value"]')).to_have_attribute('aria-pressed', 'true')
    return page.locator('[data-results] tr').all_text_contents()


def check(browser, base, slug, lang, fault=None, legacy=False):
    zh = lang == 'zh-CN'
    entry, data, ready, failure, fallback = TOOLS[slug]
    path = f'/tools/{slug}/'
    snapshot_path = path + data
    netloc = urlsplit(base).netloc
    with browser.new_context(viewport={'width': 390 if zh else 1440, 'height': 850}, color_scheme='dark' if zh else 'light',
                             service_workers='block', reduced_motion='reduce') as context:
        context.add_init_script('''
          sessionStorage.setItem('kannmu:detected-language', 'en');
          const originalFetch = window.fetch;
          window.snapshotRequests = [];
          window.fetch = function(input, init) {
            const request = new Request(input, init);
            snapshotRequests.push([new URL(request.url).pathname, request.method, request.cache, request.credentials, !!init?.signal]);
            return originalFetch.call(this, input, init);
          };
        ''')
        calls = []
        def route_asset(route):
            url = urlsplit(route.request.url)
            if url.netloc != netloc:
                route.abort()
            elif url.path == snapshot_path:
                calls.append(url.path)
                if fault and len(calls) == 1:
                    route.fulfill(status=503 if fault == 'http' else 200, content_type='application/json', body='{broken-json')
                else:
                    route.continue_()
            else:
                route.continue_()
        context.route('**/*', route_asset)
        page = context.new_page()
        failures, responses = [], {}
        page.on('pageerror', lambda error: failures.append(str(error)))
        def loaded(response):
            url = urlsplit(response.url)
            if url.path in (path + entry, SHARED) and url.netloc == netloc:
                responses.setdefault(url.path, []).append((url.query, response.status, response.headers['content-type']))
        page.on('response', loaded)
        response = page.goto(base + path + ('zh/' if zh else ''), wait_until='load')
        assert response and response.ok and urlsplit(page.url).path == path + ('zh/' if zh else ''), page.url
        expect(page.locator('html')).to_have_attribute('lang', lang)
        ready_ui, error_ui = page.locator(ready), page.locator(failure)
        if fault:
            expect(error_ui).to_be_visible()
            message = error_ui.inner_text()
            assert bool(re.search(r'[\u3400-\u9fff]', message)) == zh, message
            if fallback:
                assert page.locator(fallback).count() > 0
                if slug == 'web-slop-index':
                    page.locator('[data-readings-link]').click()
                expect(page.locator(fallback).first).to_be_visible()
            if slug == 'undercover-pair-lab':
                expect(ready_ui).to_be_disabled()
                error_ui.get_by_role('button', name='重试' if zh else 'Try again').press('Enter')
                expect(ready_ui).to_be_enabled()
                expect(error_ui).to_be_hidden()
            else:
                expect(ready_ui).to_be_hidden()
            result = message
        else:
            expect(ready_ui).to_be_visible()
            if slug != 'conference-proceedings':
                expect(error_ui).to_be_hidden()
            result = start(page, slug)
            assert result, slug
        count = 2 if fault and slug == 'undercover-pair-lab' else 1
        assert len(calls) == count, (slug, calls)
        special = slug == 'ai-model-scout'
        sent = page.evaluate('path => snapshotRequests.filter(row => row[0] === path)', snapshot_path)
        assert sent == [[snapshot_path, 'GET', 'no-cache' if special else 'default', 'same-origin', special]] * count, sent
        if not legacy:
            owner, = responses[path + entry]
            shared, = responses[SHARED]
            assert owner[0] == shared[0] and re.fullmatch(r'v=[0-9a-f]{12}', shared[0]), responses
            assert shared[1] == 200 and 'javascript' in shared[2], responses
        assert not failures, failures
        return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base_url')
    parser.add_argument('--compare-baseline', help='Optional built site with the same data and the old app scripts')
    parser.add_argument('--channel', default='chromium')
    args = parser.parse_args()
    base = args.base_url.rstrip('/')
    with sync_playwright() as runtime:
        browser = runtime.chromium.launch(channel=args.channel)
        for slug in TOOLS:
            for lang, failure in (('en', 'http'), ('zh-CN', 'invalid-json')):
                for fault in (None, failure):
                    after = check(browser, base, slug, lang, fault)
                    if args.compare_baseline:
                        before = check(browser, args.compare_baseline.rstrip('/'), slug, lang, fault, legacy=True)
                        assert before == after, (slug, lang, fault, before, after)
            print(f'{slug}: success, localized fallback and request policy passed in both locales', flush=True)
        browser.close()


if __name__ == '__main__':
    main()
