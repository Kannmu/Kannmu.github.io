"""Check real CSV downloads and the shared module graph on rendered tool pages."""

import argparse
import csv
import io
import re
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

BOM = b'\xef\xbb\xbf'
SHARED = '/tools/shared/csv-export.mjs'
TOOL = {
    'ai-model-scout': ('scout.mjs', '[data-export]', r'ai-model-scout-writing\.csv', True, False, csv.QUOTE_ALL, 6),
    'ai-oss': ('reality.js', '[data-export]', r'ai-oss-\d{4}-\d{2}-\d{2}\.csv', False, True, csv.QUOTE_MINIMAL, 17),
    'ai-prices': ('app.js', '#ap-download', r'gemini-pro-[\w-]+\.csv', True, False, csv.QUOTE_ALL, 12),
    'camera-prices': ('app.js', '[data-csv]', r'fujifilm-x100vi-us-sold\.csv', False, True, csv.QUOTE_ALL, 13),
    'undercover-pair-lab': ('app.mjs', '#upl-csv', r'undercover-csv-smoke\.csv', True, True, csv.QUOTE_MINIMAL, 7),
}


def inspect_bytes(data, bom, final, quoting, width):
    assert data.startswith(BOM) == bom
    assert data.endswith(b'\r\n') == final
    contents = data.removeprefix(BOM).decode('utf-8') if bom else data.decode('utf-8')
    rows = list(csv.reader(io.StringIO(contents, newline=''), strict=True))
    assert len(rows) >= 2 and all(len(row) == width for row in rows), rows[:3]
    rebuilt = io.StringIO(newline='')
    csv.writer(rebuilt, quoting=quoting, lineterminator='\r\n').writerows(rows)
    expected = rebuilt.getvalue() if final else rebuilt.getvalue().removesuffix('\r\n')
    assert contents == expected, 'CSV quoting or record separator changed'
    return rows


def check(browser, base, slug, lang):
    zh = lang == 'zh-CN'
    width = 390 if zh else 1440
    entry, trigger, filename, bom, final, quoting, columns = TOOL[slug]
    tool = f'/tools/{slug}/'
    query = '?market=us-sold&model=fujifilm-x100vi' if slug == 'camera-prices' else ''
    context = browser.new_context(viewport={'width': width, 'height': 850}, color_scheme='dark' if zh else 'light',
                                  has_touch=zh, service_workers='block', accept_downloads=True)
    context.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
    origin = urlsplit(base).netloc
    context.route('**/*', lambda route: route.continue_() if urlsplit(route.request.url).netloc == origin else route.abort())
    page = context.new_page()
    errors = []
    modules = {}
    page.on('pageerror', lambda error: errors.append(str(error)))

    def loaded(response):
        url = urlsplit(response.url)
        if url.path in (tool + entry, SHARED):
            modules.setdefault(url.path, []).append((url.query, response.status, response.headers['content-type']))

    page.on('response', loaded)
    response = page.goto(base + tool + ('zh/' if zh else '') + query, wait_until='load')
    assert response and response.ok, page.url
    expect(page.locator('html')).to_have_attribute('lang', lang)
    if slug == 'undercover-pair-lab':
        expect(page.locator('#upl-play button[type=submit]')).to_be_enabled()
        page.locator('label[for="upl-mode-deck"]').click()
        page.locator('#upl-deck-category').select_option('food')
        page.locator('#upl-deck-difficulty').select_option('easy')
        page.locator('#upl-rounds').fill('3')
        page.locator('#upl-seed').fill('csv-smoke')
        page.locator('#upl-deck button[type=submit]').click()
    button = page.locator(trigger)
    expect(button).to_be_visible()
    assert sorted(modules) == sorted((tool + entry, SHARED)), modules
    assert len(modules[tool + entry]) == len(modules[SHARED]) == 1, modules
    fingerprint, status, mime = modules[SHARED][0]
    assert re.fullmatch(r'v=[0-9a-f]{12}', fingerprint), modules
    assert status == 200 and 'javascript' in mime, modules
    assert modules[tool + entry][0][0] == fingerprint, modules
    with page.expect_download() as downloaded:
        button.press('Enter')
    assert re.fullmatch(filename, downloaded.value.suggested_filename), downloaded.value.suggested_filename
    data = downloaded.value.path().read_bytes()
    rows = inspect_bytes(data, bom, final, quoting, columns)
    if slug == 'camera-prices':
        assert rows[0][:4] == ['model', 'market', 'currency', 'snapshot_date']
        assert all(row[:3] == ['fujifilm-x100vi', 'us-sold', 'USD'] for row in rows[1:])
    elif slug == 'ai-prices':
        assert rows[0][:4] == ['plan', 'platform', 'period', 'market']
        assert all(row[0] == 'gemini-pro' for row in rows[1:])
    elif slug == 'ai-oss':
        assert rows[0][:3] == ['observed_on', 'repository', 'category']
        assert all(row[1] for row in rows[1:])
    elif slug == 'undercover-pair-lab':
        assert rows[0][-2:] == ['word_zh_a', 'word_zh_b'] and len(rows) == 4
        assert all(row[1:3] == ['food', 'easy'] for row in rows[1:])
    else:
        assert rows[1][0] == '1' and rows[1][1] and rows[1][2]
    assert not errors, errors
    context.close()
    return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base_url')
    parser.add_argument('--channel', default='chromium')
    args = parser.parse_args()
    with sync_playwright() as runtime:
        browser = runtime.chromium.launch(channel=args.channel)
        try:
            for slug in TOOL:
                en, zh = (check(browser, args.base_url.rstrip('/'), slug, lang) for lang in ('en', 'zh-CN'))
                if slug in ('ai-oss', 'undercover-pair-lab'):
                    assert en == zh, slug
                print(f'{slug}: both locale CSV downloads passed')
        finally:
            browser.close()


if __name__ == '__main__':
    main()
