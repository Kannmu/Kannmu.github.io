"""Exercise the shared DOAJ identity and pager through rendered tool pages."""

import argparse
import re
from urllib.parse import parse_qs, urlencode, urlsplit

from playwright.sync_api import expect, sync_playwright

IDENTITY = '/tools/shared/journal-identity.mjs'
PAGER = '/tools/shared/research-pager.mjs'
FULL_ISSN = '１９３２–６２０３'


def records():
    return [dict(id=f'journal-{i:02}', title=f'Série {i:02}' if i < 20 else 'Revue finale',
                 alternate_title='' if i < 20 else '唯一刊名', online_issn=f'{10000000 + i:04}',
                 print_issn='1932-6203' if i == 20 else '', publisher='Test Publisher', subjects=['Medicine'],
                 languages=['English'], apc_status='priced', apc_amounts=[{'currency': 'USD', 'amount': 140 + i}],
                 has_other_fees=None, has_waiver=True) for i in range(21)]


def check(browser, base, slug, lang):
    finder = slug == 'oa-journal-finder'
    zh = lang == 'zh-CN'
    width = 360 if zh else 1280
    path = f'/tools/{slug}/'
    localized = path + ('zh/' if zh else '')
    context = browser.new_context(viewport={'width': width, 'height': 850}, color_scheme='dark' if zh else 'light',
                                  has_touch=zh, service_workers='block')
    context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
    origin = urlsplit(base).netloc
    context.route('**/*', lambda route: route.continue_() if urlsplit(route.request.url).netloc == origin else route.abort())
    page = context.new_page()
    snapshot_requests = []
    module_responses = {}
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))

    def record_module(response):
        url = urlsplit(response.url)
        for asset in (path + 'app.mjs', IDENTITY, PAGER):
            if url.path == urlsplit(base).path + asset:
                module_responses[asset] = (url.query, response.status, response.headers['content-type'])

    def snapshot(route):
        snapshot_requests.append(route.request.url)
        if len(snapshot_requests) == 1:
            route.fulfill(status=503, content_type='application/json', json={})
        else:
            route.fulfill(status=200, content_type='application/json',
                          json={'schema_version': 1, 'tool_id': slug, 'records': records()})

    page.on('response', record_module)
    page.route(base + path + 'data.json', snapshot)
    view = page.goto(base + localized + '?keep=1', wait_until='load')
    assert view and view.ok, page.url
    expect(page.locator('html')).to_have_attribute('lang', lang)
    assert set(module_responses) == {path + 'app.mjs', IDENTITY, PAGER}, module_responses
    fingerprints = {version for version, _, _ in module_responses.values()}
    assert len(fingerprints) == 1, module_responses
    fingerprint = fingerprints.pop()
    assert re.fullmatch(r'v=[0-9a-f]{12}', fingerprint), fingerprint
    assert all(status == 200 and 'javascript' in mime for _, status, mime in module_responses.values()), module_responses
    root = page.locator('[data-journal-finder]' if finder else '[data-journal-apc]')
    search = root.locator('[name="q"]')
    launch, preview = root.locator('[data-open]'), root.locator('[data-preview]')
    pager, heading = root.locator('[data-pager]'), root.locator('#jf-heading' if finder else '#ja-heading')
    status = root.locator('[data-status]')
    current = root.locator('[data-rows] > tr')
    expect(launch).to_be_visible()
    expect(preview).to_be_visible()
    expect(search).to_be_hidden()
    expect(pager).to_be_hidden()
    assert not snapshot_requests, snapshot_requests

    launch.press('Enter')
    retry_message = {
        (True, 'en'): 'Could not load the full directory. Click Search all journals to try again.',
        (True, 'zh-CN'): '完整目录未能加载。请再点一次「搜索全部期刊」。',
        (False, 'en'): 'The full snapshot did not load. Try again.',
        (False, 'zh-CN'): '完整费用数据未能加载，请重试。',
    }[finder, lang]
    expect(status).to_have_text(re.compile(rf'^{re.escape(retry_message)}$'))
    expect(preview).to_be_visible()
    expect(launch).to_be_enabled()
    launch.press('Enter')
    expect(search if finder else root.locator('[name="currency"]')).to_be_focused()
    expect(preview).to_be_hidden()
    expect(current).to_have_count(20)
    expect(pager).to_have_accessible_name({(True, True): '期刊目录分页', (True, False): 'Journal results pages',
                                           (False, True): '期刊费用分页', (False, False): 'Charge results pages'}[finder, zh])
    previous, advance = pager.locator('[data-prev]'), pager.locator('[data-next]')
    expect(previous).to_have_accessible_name('上一页' if zh else 'Previous')
    expect(advance).to_have_accessible_name('下一页' if zh else 'Next')
    expect(previous).to_be_disabled()
    expect(pager.locator('[data-page]')).to_have_text('1 / 2')
    advance.press('Enter')
    expect(heading).to_be_focused()
    expect(current).to_have_count(1)
    expect(current.first).to_contain_text('Revue finale')
    expect(pager.locator('[data-page]')).to_have_text('2 / 2')
    expect(advance).to_be_disabled()
    previous.press('Space')
    expect(heading).to_be_focused()
    expect(current).to_have_count(20)

    search.fill('ＳＥＲＩＥ')
    expect(current).to_have_count(20)
    expect(pager).to_be_hidden()
    search.fill('唯一')
    expect(current).to_have_count(1)
    expect(current.first).to_contain_text('Revue finale')
    search.fill(FULL_ISSN)
    expect(current).to_have_count(1)
    expect(current.first).to_contain_text('Revue finale')
    if finder:
        language = root.locator('[name="language"]')
        language.select_option('English')
        expect(current).to_have_count(1)
        subject = root.locator('[name="subject"]')
        subject.select_option('Medicine')
        expect(current).to_have_count(1)
    else:
        current.first.locator('button[data-action-id]').press('Enter')
        expect(root.locator('[data-saved-rows] > tr')).to_contain_text('Revue finale')
        currency = root.locator('[name="currency"]')
        currency.select_option('USD')
        root.locator('[name="max"]').fill('159')
        expect(current).to_have_count(0)
        root.locator('[name="min"]').fill('161')
        expect(status).to_have_text(
            '请填写大于或等于 0 的金额。「最低 APC」不能高于「最高 APC」。' if zh
            else 'Enter amounts of zero or more. Min APC must be at or below Max APC.')
        root.locator('[name="min"]').fill('')
        root.locator('[name="max"]').fill('')
        expect(current).to_have_count(1)
    search.fill('no such journal')
    expect(current).to_have_count(0)
    expect(pager).to_be_hidden()
    expect(status).to_have_text(re.compile('No journals match|没有符合条件'))
    assert len(snapshot_requests) == 2, snapshot_requests
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), page.url

    deep = page.goto(base + localized + '?' + urlencode({'q': FULL_ISSN}), wait_until='load')
    assert deep and deep.ok, page.url
    expect(search).to_have_value(FULL_ISSN)
    expect(current).to_have_count(1)
    expect(current.first).to_contain_text('Revue finale')
    other = page.locator('[data-tool-language]')
    other.press('Enter')
    expect(page.locator('html')).to_have_attribute('lang', 'en' if zh else 'zh-CN')
    expect(current).to_have_count(1)
    assert parse_qs(urlsplit(page.url).query)['q'] == [FULL_ISSN], page.url
    if not finder:
        expect(root.locator('[data-saved-rows] > tr')).to_contain_text('Revue finale')
    assert not errors, errors
    context.close()
    return fingerprint


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base_url')
    parser.add_argument('--channel', default='chromium')
    args = parser.parse_args()
    with sync_playwright() as runtime:
        browser = runtime.chromium.launch(channel=args.channel)
        try:
            fingerprints = {check(browser, args.base_url.rstrip('/'), slug, lang)
                            for slug in ('oa-journal-finder', 'journal-apc-compare') for lang in ('en', 'zh-CN')}
            assert len(fingerprints) == 1, fingerprints
        finally:
            browser.close()
    print('Journal tools passed: both locales, lazy load/retry, 0/1/20/21 results, keyboard pagination, filters, saved rows and shared cache key.')


if __name__ == '__main__':
    main()
