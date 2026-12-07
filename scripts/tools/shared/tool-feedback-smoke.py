#!/usr/bin/env python3
"""Exercise clipboard feedback on rendered pages without touching the system clipboard."""
import argparse
import re
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

CLIPBOARD = """() => {
  const clipboard = { writeText(text) {
    copyWrites.push(text);
    if (copyMode === 'delayed') return new Promise((resolve, reject) => {
      resolveCopy = resolve;
      rejectCopy = () => reject(new DOMException('Denied', 'NotAllowedError'));
    });
    return copyMode === 'denied'
      ? Promise.reject(new DOMException('Denied', 'NotAllowedError'))
      : Promise.resolve();
  }};
  Object.assign(window, { copyWrites: [], copyMode: 'ok', resolveCopy: null, rejectCopy: null });
  Object.defineProperty(navigator, 'clipboard', {
    get: () => copyMode === 'missing' ? undefined : clipboard,
  });
}"""


def open_tool(page, base, slug, lang, query=''):
    suffix = '' if lang == 'en' else 'zh/'
    response = page.goto(f'{base}/tools/{slug}/{suffix}{query}', wait_until='domcontentloaded')
    assert response and response.ok, page.url
    expect(page.locator('html')).to_have_attribute('lang', lang)


def check_copy(page, button, status, field, expected, success, fallback, mode, mobile):
    expect(button).to_be_visible()
    size = button.bounding_box()
    minimum = 44 if mobile else 24
    assert size['width'] >= minimum and size['height'] >= minimum, (page.url, size)
    assert status.get_attribute('role') == 'status'
    expect(status).to_have_attribute('aria-atomic', 'true')
    expect(field).to_be_hidden()
    button.press('Enter')
    expect(status).to_have_text(success)
    expect(button).to_be_focused()
    assert expected(page.evaluate('copyWrites.at(-1)')), (page.url, page.evaluate('copyWrites'))
    button.press('Space')
    page.wait_for_function('(selector) => document.querySelector(selector).textContent.endsWith("\\u00a0")',
                           arg='[data-copy-state="copied"]')
    assert page.evaluate('copyWrites.length') == 2
    page.evaluate('(mode) => { copyMode = mode; }', mode)
    button.press('Enter')
    expect(status).to_have_text(fallback)
    expect(field).to_be_focused()
    expect(field).to_have_accessible_name(re.compile(r'.+'))
    assert expected(field.input_value()), (page.url, field.input_value())
    assert field.evaluate('(input) => input.readOnly && input.selectionStart === 0 && input.selectionEnd === input.value.length')
    assert page.evaluate('document.documentElement.scrollWidth') <= page.viewport_size['width'], page.url
    page.evaluate('copyMode = "ok"')
    button.press('Enter')
    expect(field).to_be_hidden()
    expect(status).to_have_text(success)
    expect(button).to_be_focused()


def check_about(page, base, lang):
    page.add_init_script("""(() => {
      let trustedClick = false;
      addEventListener('click', event => { trustedClick = event.isTrusted; }, true);
      addEventListener('click', () => { trustedClick = false; });
      Object.assign(window, { bibCopyMode: 'success', bibCopies: [] });
      const clipboard = {
        writeText(text) {
          bibCopies.push(['native', text, trustedClick]);
          return bibCopyMode === 'denied'
            ? Promise.reject(new DOMException('Denied', 'NotAllowedError')) : Promise.resolve();
        },
      };
      Object.defineProperty(navigator, 'clipboard', {
        get: () => bibCopyMode.startsWith('legacy') ? undefined : clipboard,
      });
      document.execCommand = command => {
        const field = document.querySelector('textarea[readonly]');
        const text = field.value.slice(field.selectionStart, field.selectionEnd);
        field.focus(); // Exercise focus restoration across browsers with different select() behavior.
        bibCopies.push([command, text, trustedClick]);
        if (bibCopyMode === 'legacy-throws') throw new Error('Legacy copy blocked');
        return bibCopyMode === 'legacy-success';
      };
    })()""")
    runtime = []
    page.route('**/tools/shared/runtime.js*', lambda route: runtime.append(route))
    response = page.goto(base + ('/zh' if lang == 'zh-CN' else '') + '/about/#publications',
                         wait_until='domcontentloaded', timeout=10000)
    assert response and response.ok, page.url
    expect(page.locator('html')).to_have_attribute('lang', lang)
    button = page.locator('button[data-copy]').first
    expect(button).to_be_disabled()
    assert len(runtime) == 1, (page.url, len(runtime))
    runtime[0].continue_()
    page.unroute('**/tools/shared/runtime.js*')
    expect(button).to_be_enabled()
    payload = page.locator(button.get_attribute('data-copy')).text_content().strip()
    copied = button.get_attribute('data-copied')
    failed = '复制失败' if lang == 'zh-CN' else 'Could not copy'
    attempts = []
    for mode, method, message in (
        ('success', 'native', copied), ('denied', 'native', failed),
        ('legacy-success', 'copy', copied), ('legacy-false', 'copy', failed),
        ('legacy-success', 'copy', copied), ('legacy-throws', 'copy', failed),
    ):
        page.evaluate('mode => { bibCopyMode = mode; }', mode)
        button.press('Enter')
        expect(page.get_by_role('status').filter(has_text=message)).to_be_visible()
        expect(button).to_be_focused()
        expect(page.locator('textarea[readonly]')).to_have_count(0)
        attempts.append([method, payload, True])
        assert page.evaluate('bibCopies') == attempts, (page.url, mode)


def link_contains(**pairs):
    return lambda url: all(parse_qs(urlsplit(url).query).get(key) == [value] for key, value in pairs.items())


def check_tools(page, base, lang, mobile):
    zh = lang == 'zh-CN'
    success, fallback = ('已复制链接。', '请选择并复制此链接。') if zh else ('Link copied.', 'Select and copy this link.')
    mode = 'missing' if mobile else 'denied'
    locate = page.locator
    open_tool(page, base, 'conference-proceedings', lang, '?q=NeurIPS&keep=1')
    search = locate('[data-proceedings-form] [name="q"]')
    expect(search).to_have_value('NeurIPS')
    button, status, field = locate('[data-share]'), locate('[data-share-status]'), locate('[data-share-link]')
    check_copy(page, button, status, field, link_contains(q='NeurIPS', keep='1'), success, fallback, mode, mobile)

    # A filter change discards the pending feedback; merely tabbing away preserves focus.
    for changes_value in (True, False):
        page.evaluate('copyMode = "delayed"')
        button.press('Enter')
        if changes_value:
            search.fill('SIGCOMM')
        else:
            search.focus()
        page.evaluate('async () => { rejectCopy(); await Promise.resolve(); await Promise.resolve(); }')
        expect(search).to_be_focused()
        if changes_value:
            expect(status).to_be_empty()
            expect(field).to_be_hidden()
        else:
            expect(status).to_have_text(fallback)
            expect(field).to_be_visible()
            assert link_contains(q='SIGCOMM', keep='1')(field.input_value())

    open_tool(page, base, 'china-holiday-planner', lang)
    plan = locate('.chp-plan').first
    share = plan.locator('[data-chp-share]')
    status = plan.locator('[data-chp-copied]')
    field = plan.locator('[data-chp-share-url]')
    check_copy(page, share, status, field, link_contains(
        year=locate('[data-chp-year]').input_value(),
        leave=locate('[data-chp-controls] [name="leave"]:checked').input_value(),
        start=plan.locator('[data-chp-start]').get_attribute('datetime'),
        end=plan.locator('[data-chp-end]').get_attribute('datetime'),
    ), '已复制方案链接。' if zh else 'Plan link copied.', fallback, mode, mobile)

    page.evaluate('copyMode = "delayed"')
    share.press('Enter')
    year = locate('[data-chp-year]')
    year.focus()
    page.evaluate('async () => { rejectCopy(); await Promise.resolve(); await Promise.resolve(); }')
    expect(status).to_have_text(fallback)
    expect(field).to_be_visible()
    expect(year).to_be_focused()

    open_tool(page, base, 'china-photo-light', lang, '?city=urumqi&date=2026-06-17')
    check_copy(page, locate('[data-share]'), locate('[data-photo] [data-status]'), locate('[data-share-field]'),
               link_contains(city='urumqi', date='2026-06-17'), success, fallback, mode, mobile)

    open_tool(page, base, 'oa-journal-finder', lang, '?q=1932-6203')
    root = locate('[data-journal-finder]')
    button = root.get_by_role('button', name=('复制 ISSN ' if zh else 'Copy ISSN ') + '1932-6203', exact=True)
    check_copy(page, button, root.locator('[data-status] + [role="status"]'), root.locator('input[readonly]'),
               lambda value: value == '1932-6203', ('已复制 ' if zh else 'Copied ') + '1932-6203',
               '请选择并复制此 ISSN。' if zh else 'Select and copy this ISSN.', mode, mobile)
    expect(root.locator('[data-status]')).not_to_be_empty()

    open_tool(page, base, 'ai-modality-map', lang, '?q=text')
    search = locate('[data-radar-search]')
    expect(search).to_have_value('text')
    button, status, field = locate('[data-radar-share]'), locate('[data-radar-share-status]'), locate('[data-radar-share-url]')
    check_copy(page, button, status, field, link_contains(q='text'), success, fallback, mode, mobile)
    page.evaluate('copyMode = "denied"')
    button.press('Enter')
    expect(field).to_be_focused()
    search.fill('vision')
    expect(field).to_be_visible()
    assert link_contains(q='vision')(field.input_value())
    locate('[data-radar-reset]').press('Enter')
    expect(field).to_be_hidden()
    expect(status).to_be_empty()

    open_tool(page, base, 'rmb-trip-fx', lang, '?currency=JPY&mode=from-cny&amount=800&days=90&keep=1')
    button, status, field = locate('#fx-copy'), locate('#fx-copy-status'), locate('#fx-share-field')
    amount, share = locate('#fx-amount'), locate('#fx-share')
    expect(amount).to_have_value('800')
    check_copy(page, button, status, field,
               link_contains(currency='JPY', mode='from-cny', amount='800', days='90', keep='1'),
               success, fallback, mode, mobile)

    page.evaluate('copyMode = "delayed"')
    button.press('Enter')
    page.keyboard.press('Tab')
    expect(share).to_be_focused()
    page.evaluate('async () => { rejectCopy(); await Promise.resolve(); await Promise.resolve(); }')
    expect(status).to_have_text(fallback)
    expect(field).to_be_visible()
    expect(share).to_be_focused()

    button.press('Enter')
    amount.fill('950')
    page.evaluate('async () => { resolveCopy(); await Promise.resolve(); await Promise.resolve(); }')
    expect(amount).to_be_focused()
    expect(status).to_be_empty()
    expect(field).to_be_hidden()
    assert link_contains(amount='950', keep='1')(share.get_attribute('href'))

    with page.expect_response(re.compile(r'/tools/shared/copy-feedback\.mjs\?v=[0-9a-f]{12}$')) as module:
        open_tool(page, base, 'camera-prices', lang, '?market=us-sold&model=fujifilm-x100vi&keep=1')
    assert module.value.ok and module.value.headers['content-type'].startswith('text/javascript')
    button, status, field = locate('[data-copy]'), locate('[data-copy-status]'), locate('[data-copy-field]')
    check_copy(page, button, status, field, link_contains(model='fujifilm-x100vi', market='us-sold', keep='1'),
               '已复制机型链接。' if zh else 'Model link copied.', fallback, mode, mobile)
    expect(button).to_have_attribute('data-copied', '')
    assert button.locator('.kt-copy-icon-idle').evaluate('(node) => getComputedStyle(node).display') == 'none'
    assert button.locator('.kt-copy-icon-done').evaluate('(node) => getComputedStyle(node).display') != 'none'
    expect(status).to_be_empty(timeout=4000)
    assert button.get_attribute('data-copied') is None
    expect(button).to_be_focused()

    page.evaluate('copyMode = "delayed"')
    button.press('Enter')
    archive = locate('[data-market="cn-archive"]')
    archive.press('Enter')
    page.evaluate('async () => { rejectCopy(); await Promise.resolve(); await Promise.resolve(); }')
    expect(archive).to_be_focused()
    expect(field).to_be_hidden()
    expect(status).to_be_empty()
    page.evaluate('copyMode = "denied"')
    button.press('Enter')
    expect(field).to_be_visible()
    assert link_contains(model='fujifilm-x100vi', market='cn-archive', keep='1')(field.input_value())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base_url', help='URL of an existing Jekyll site preview')
    parser.add_argument('--channel', help='Browser channel, such as chrome or msedge; defaults to Playwright Chromium')
    parser.add_argument('--about-only', action='store_true', help='Check About without running the extended tool cases')
    args = parser.parse_args()
    base = args.base_url.rstrip('/')
    origin = urlsplit(base).netloc
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=args.channel)
        for lang in ('en', 'zh-CN'):
            with browser.new_context(service_workers='block') as about:
                about.route('**/*', lambda route: route.continue_() if urlsplit(route.request.url).netloc == origin else route.abort())
                check_about(about.new_page(), base, lang)
                print(f'{lang}: About clipboard passed')
            if args.about_only:
                continue
            for mobile in (False, True):
                context = browser.new_context(viewport={'width': 320 if mobile else 1440, 'height': 820},
                                              has_touch=mobile, is_mobile=mobile,
                                              color_scheme='dark' if mobile else 'light')
                context.route('**/*', lambda route: route.continue_() if urlsplit(route.request.url).netloc == origin else route.abort())
                context.add_init_script(script=f'({CLIPBOARD})()')
                check_tools(context.new_page(), base, lang, mobile)
                context.close()
                print(f'{lang} {"320px touch/dark" if mobile else "1440px keyboard/light"}: 7 tools passed')
        browser.close()


if __name__ == '__main__':
    main()
