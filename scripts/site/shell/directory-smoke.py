#!/usr/bin/env python3
"""Exercise the built Tools and Games directories with Playwright."""

import argparse
import json
import re
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def check_directory_illustrations(page, minimum_width=64):
    directory = page.locator('[data-toolbox]')
    cards = directory.locator('[data-tool-card]')
    if cards.count() > 1:
        assert directory.get_attribute('data-solo') is None
    art = directory.locator('.catalog-illustration')
    assert art.count() == cards.count(), (art.count(), cards.count())
    assert art.evaluate_all("""items => items.every(item => item.dataset.motif && item.getAttribute('aria-hidden') === 'true' &&
      (item.matches('svg') ? item.getAttribute('viewBox') === '0 0 160 96' :
      item.matches('img[alt=""][width="400"][height="240"][srcset]') && item.src.startsWith(location.origin + '/_astro/')))""")
    assert art.evaluate_all("""items => items.every((item, index) => item.matches('svg') ||
      item.loading === (index < 3 ? 'eager' : 'lazy'))""")
    assert cards.evaluate_all("""cards => cards.every(card => {
      const edge = getComputedStyle(card);
      const extras = card.querySelector('p, img:not(.catalog-illustration), .toolbox-card-foot, .toolbox-note, .toolbox-access, .toolbox-cover, .toolbox-updated');
      return card.querySelectorAll('.catalog-illustration').length === 1 && card.querySelectorAll('h3').length === 1 &&
        !extras && parseFloat(edge.borderTopWidth) >= 1 && edge.borderTopStyle === 'solid' && edge.backgroundColor !== 'rgba(0, 0, 0, 0)';
    })""")
    directory.locator('img.catalog-illustration').evaluate_all("""images => Promise.all(images.map(async image => {
      const probe = new Image(); probe.src = image.src;
      await probe.decode();
      if (probe.naturalWidth !== 400 || probe.naturalHeight !== 240) throw Error(image.src);
      const candidates = image.srcset.split(', ').map(item => item.split(' '));
      const expected = image.closest('[data-toolbox="articles"]') ? '200w,400w' : '200w,280w,400w';
      if (candidates.map(([, w]) => w).join() !== expected) throw Error(image.srcset);
      for (const [src, width] of candidates.slice(0, -1)) {
        probe.src = src;
        await probe.decode();
        if (probe.naturalWidth !== parseInt(width) || probe.naturalHeight * 5 !== probe.naturalWidth * 3) throw Error(src);
      }
    }))""")
    visible = directory.locator('.toolbox-card:visible .catalog-illustration').first
    expect(visible).to_be_visible()
    box = visible.bounding_box()
    assert box['width'] >= minimum_width and abs(box['width'] / box['height'] - 5 / 3) < .03, box
    titles = directory.locator('.toolbox-card:visible h3')
    if directory.get_attribute('data-toolbox') == 'articles':
        assert titles.evaluate_all("""items => items.every(item =>
            getComputedStyle(item).whiteSpace === 'normal' && item.scrollWidth <= item.clientWidth + 1 &&
            item.scrollHeight <= item.clientHeight + 1)"""), 'Article titles must remain fully readable'
    else:
        assert titles.evaluate_all("""items => items.every(item => getComputedStyle(item).whiteSpace === 'nowrap' &&
            Math.abs(item.getBoundingClientRect().height - items[0].getBoundingClientRect().height) < 0.5)""")
    print(f"Checked {cards.count()} one-title catalog objects with a tactile border.")


def check_shared_icons(page):
    directory = page.locator('[data-toolbox]')
    expect(directory.locator('svg:not([aria-hidden="true"][focusable="false"])')).to_have_count(0)
    card_icon = directory.locator('.toolbox-card:visible .toolbox-favorite svg').first
    expect(card_icon).to_be_visible()
    expect(card_icon.locator('use')).to_have_count(0)
    expect(card_icon.locator('path')).to_have_count(1)
    assert card_icon.evaluate("svg => svg.getBBox().width > 0")
    check_directory_illustrations(page)


def check_footer(page, names):
    footer = page.get_by_role("contentinfo")
    menus = [footer.get_by_role("navigation", name=name) for name in names]
    for menu, link_count in zip(menus, (10, 4)):
        links = menu.get_by_role("link")
        expect(links).to_have_count(link_count)
        assert menu.locator("ul").evaluate("list => getComputedStyle(list).display") == "flex"
        assert links.evaluate_all("links => links.every(a => a.offsetHeight >= 40 && a.offsetWidth >= 40 && a.scrollWidth <= a.clientWidth)")
        assert menu.locator("ul").evaluate("list => list.scrollWidth <= list.clientWidth")
    assert menus[0].bounding_box()["y"] == menus[1].bounding_box()["y"], "Footer navigation groups are not aligned"


def check_footer_content_not_clipped(page):
    state = page.locator(".site-footer").evaluate("""footer => {
      const frame = footer.getBoundingClientRect();
      const content = [...footer.querySelectorAll('.site-footer__identity, .site-footer__title, .site-footer__links a, #page-bottom')];
      const clipped = content.filter(item => {
        const box = item.getBoundingClientRect();
        return box.top < frame.top - 1 || box.bottom > frame.bottom + 1;
      });
      const dock = document.querySelector('#siteHeader .site-header__inner')?.getBoundingClientRect();
      const obscured = dock && content.filter(item => {
        const box = item.getBoundingClientRect();
        return box.bottom > dock.top + 1 && box.top < dock.bottom - 1 && box.right > dock.left && box.left < dock.right;
      });
      return { scrollTop: footer.scrollTop, clipped: clipped.map(item => item.textContent.trim()),
        obscured: obscured?.map(item => item.textContent.trim()) ?? [] };
    }""")
    assert not state["scrollTop"] and not state["clipped"] and not state["obscured"], f"The footer clipped or hid its own content under the shared dock: {state}"


def check_jumps(page, names, activate):
    dock = page.locator(".page-jumps")
    top, bottom = [dock.get_by_role("link", name=name, exact=True) for name in names]
    icons = dock.locator("svg path")
    expect(icons).to_have_count(2)
    assert icons.evaluate_all("nodes => nodes.every(path => path.getBBox().height > 0)")
    expect(page.locator("body#top")).to_have_count(1)
    assert dock.evaluate("""nav => {
      const dock = nav.closest('#siteHeader');
      const before = nav.getBoundingClientRect().top;
      window.scrollTo({top: 200, behavior: 'instant'});
      const after = nav.getBoundingClientRect();
      return dock && getComputedStyle(dock).position === 'fixed' && before === after.top &&
        after.left >= 0 && after.right <= innerWidth && after.top >= 0 && after.bottom <= innerHeight;
    }"""), "The shortcuts must be in the shared fixed Dock"
    query = urlsplit(page.url).query
    expect(top).to_be_in_viewport()
    expect(bottom).to_be_in_viewport()
    activate(top)
    page.wait_for_function("window.scrollY <= 1")
    activate(bottom)
    page.wait_for_function("""() => {
      const root = document.scrollingElement;
      return Math.abs(root.scrollHeight - root.clientHeight - root.scrollTop) <= 1;
    }""")
    assert urlsplit(page.url).fragment == "page-bottom"
    check_footer_content_not_clipped(page)
    activate(top)
    page.wait_for_function("window.scrollY <= 1")
    assert urlsplit(page.url).query == query


def check_delayed_module(browser, base, path, width):
    page = browser.new_page(viewport={"width": width, "height": 900}, reduced_motion="reduce", service_workers="block")
    paused = []
    page.route("**/js/catalog-directory.mjs*", lambda route: paused.append(route))
    page.goto(f"{base}{path}", wait_until="commit")
    card = page.locator("[data-tool-card]").first
    expect(card).to_be_visible()
    page.wait_for_function("document.fonts.status === 'loaded' && document.documentElement.classList.contains('site-nav-ready')")
    expect(page.locator("#toolbox-query")).to_be_visible()
    expect(page.locator('[data-directory-favorites] > summary')).to_be_visible()
    expect(page.locator('[data-directory-favorite]').first).to_be_disabled()
    original = card.bounding_box()
    assert paused, "Directory module wasn’t intercepted"
    paused[0].continue_()
    expect(page.locator("[data-toolbox]")).to_have_attribute("data-ready", "")
    enhanced = card.bounding_box()
    assert abs(original["x"] - enhanced["x"]) < 1 and abs(original["y"] - enhanced["y"]) < 1, (path, original, enhanced)
    page.close()


def check_early_input(browser, base):
    page = browser.new_page(service_workers='block')
    for path, pattern, field, query in (
        ('/tools/', '**/js/catalog-directory.mjs*', '#toolbox-query', 'pholo'),
        ('/archive/', '**/js/catalog-directory.mjs*', '#toolbox-query', 'genplant'),
    ):
        paused = []
        page.route(pattern, lambda route: paused.append(route))
        page.goto(base + path, wait_until='commit')
        search = page.locator(field)
        expect(search).to_be_visible()
        search.fill(query)
        assert paused, pattern
        for request in paused:
            request.continue_()
        page.wait_for_function("new URL(location.href).searchParams.has('q')")
        expect(search).to_have_value(query)
        page.unroute(pattern)
    page.close()


def check_search_history(page, base):
    page.goto(f"{base}/tools/?source=smoke#sp-tools-index", wait_until="domcontentloaded")
    search = page.get_by_role("searchbox", name="Search all tools")
    clear = page.get_by_role("button", name="Clear search")
    search.fill("PH")
    expect(clear).to_be_visible()
    search.fill("pholo")
    expect(page.get_by_role("status")).to_have_text("1 matching tool")
    expect(page).to_have_url(f"{base}/tools/?source=smoke&q=pholo#sp-tools-index")
    page.go_back()
    expect(page).to_have_url(f"{base}/tools/?source=smoke#sp-tools-index")
    expect(search).to_have_value("")
    page.go_forward()
    expect(search).to_have_value("pholo")
    expect(page.locator("#tool-pholo")).to_be_visible()
    page.locator("#tool-pholo .toolbox-open").focus()
    page.go_back()
    expect(search).to_have_value("")
    page.goto(f"{base}/tools/?q=pholo#%74ool-pholo", wait_until="domcontentloaded")
    expect(page.locator("#tool-pholo")).to_be_in_viewport()
    expect(page.locator(".toolbox-toc [aria-current]")).to_have_attribute("href", "#sp-tools-generative--photo-layout")
    page.goto(f"{base}/tools/?q=pholo#not-a-catalog-anchor", wait_until="domcontentloaded")
    expect(page).to_have_url(f"{base}/tools/?q=pholo#not-a-catalog-anchor")
    expect(page.locator("#tool-pholo")).to_be_visible()


def check_games(base, desktop, mobile, static):
    desktop.goto(f"{base}/games/?q=replay#sp-games-index", wait_until="domcontentloaded")
    expect(desktop.get_by_role("heading", name="Browser Games")).to_be_visible()
    search = desktop.get_by_role("searchbox", name="Search all games")
    expect(search).to_have_value("replay")
    expect(desktop.locator("#game-t-sim").get_by_role("link", name="T-Sim Market Replay")).to_have_attribute("href", "/games/t-sim/")
    expect(desktop.get_by_role("status")).to_have_text("1 matching game")
    search.fill("no-such-game-987654321")
    expect(desktop.get_by_role("status")).to_have_text("No matching games")
    desktop.get_by_role("button", name="Show all games").click()
    expect(search).to_have_value("")
    expect(search).to_be_focused()
    desktop.locator(".toolbox-sidebar > summary").click()
    expect(desktop.get_by_role("navigation", name="Categories").get_by_role("link", name="All games")).to_be_visible()
    check_shared_icons(desktop)
    search.fill("T-Sim")
    desktop.locator("[data-site-language]").click()
    expect(desktop).to_have_url(f"{base}/zh/games/?q=T-Sim#sp-games-index")
    expect(desktop.get_by_role("searchbox", name="搜索全部游戏")).to_have_value("T-Sim")

    mobile.goto(f"{base}/zh/games/", wait_until="domcontentloaded")
    expect(mobile.get_by_role("heading", name="浏览器小游戏")).to_be_visible()
    check_directory_illustrations(mobile)
    toc_toggle = mobile.locator(".toolbox-sidebar > summary")
    expect(mobile.locator('.toolbox-sidebar')).not_to_have_attribute("open", "")
    toc_toggle.tap()
    toc = mobile.get_by_role("navigation", name="分类目录")
    trading_branch = toc.locator('button[aria-controls="branch-simulation"]')
    if trading_branch.get_attribute("aria-expanded") == "false":
        trading_branch.tap()
    toc.get_by_role("link", name="交易回放").tap()
    expect(mobile).to_have_url(f"{base}/zh/games/#sp-games-simulation--trading")
    expect(mobile.locator('.toolbox-sidebar')).not_to_have_attribute("open", "")
    assert mobile.evaluate("document.documentElement.scrollWidth === innerWidth")
    search_zh = mobile.get_by_role("searchbox", name="搜索全部游戏")
    search_zh.fill("T-Sim")
    card = mobile.locator("#game-t-sim").get_by_role("link", name="T-Sim 做 T 训练场")
    expect(card).to_be_visible()
    expect(card).to_have_attribute("href", "/games/t-sim/zh/")
    card.tap()
    expect(mobile).to_have_url(f"{base}/games/t-sim/zh/")
    expect(mobile.locator("#app")).not_to_be_empty()

    static.goto(f"{base}/games/", wait_until="domcontentloaded")
    expect(static.locator("#game-t-sim a.toolbox-open")).to_be_visible()
    expect(static.locator("#toolbox-query")).to_be_hidden()


def check_gyms(browser, base):
    context = browser.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce", service_workers="block")
    catalog = context.request.get(f"{base}/gyms/catalog.json").json()
    page = context.new_page()

    def check_locale(path, language, minimum_width):
        page.goto(f"{base}{path}", wait_until="domcontentloaded")
        expect(page.locator("[data-tool-card]:visible")).to_have_count(len(catalog["gyms"]))
        check_directory_illustrations(page, minimum_width=minimum_width)
        if len(catalog["gyms"]) == 1:
            expect(page.locator('.toolbox[data-solo] .catalog-illustration')).to_be_in_viewport()

    check_locale("/gyms/", "en", 400 if len(catalog["gyms"]) == 1 else 64)
    card = page.locator("[data-tool-card]").first
    assert float(card.evaluate("element => getComputedStyle(element).borderTopWidth.replace(\"px\", \"\")")) >= 1

    link = card.locator('a.exhibit-key')
    link.hover(position={"x": 50, "y": 50})
    assert not link.evaluate('el => el.style.getPropertyValue("--aim-x")')
    page.emulate_media(reduced_motion='no-preference')
    link.hover(position={"x": 64, "y": 64})
    expect(link).to_have_attribute('style', re.compile(r'--aim-x: -'))
    page.set_viewport_size({"width": 390, "height": 844})
    check_locale("/zh/gyms/", "zh", 250 if len(catalog["gyms"]) == 1 else 64)
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    page.close()
    context.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base", nargs="?", default="http://127.0.0.1:4000")
    parser.add_argument("--chromium", help="Path to a locally installed Chromium-based browser")
    args = parser.parse_args()
    base = args.base.rstrip("/")
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=args.chromium)
        short_desktop = browser.new_page(viewport={"width": 1009, "height": 605}, reduced_motion="reduce", service_workers="block")
        short_desktop.goto(f"{base}/zh/tools/", wait_until="domcontentloaded")
        check_jumps(short_desktop, ("回到顶部", "跳到底部"), lambda link: link.click())
        short_desktop.close()

        desktop = browser.new_page(viewport={"width": 1440, "height": 900}, reduced_motion="reduce", service_workers="block")
        desktop.route(f"{base}/site-locale", lambda route: route.fulfill(json={"language": "en"}))
        errors = []
        desktop.on("pageerror", lambda error: errors.append(str(error)))
        desktop.goto(f"{base}/tools/", wait_until="domcontentloaded")
        search = desktop.get_by_role("searchbox", name="Search all tools")
        expect(search).to_be_visible()
        favorites = desktop.locator('[data-directory-favorites]')
        favorite_key = favorites.locator('summary')
        expect(favorite_key).to_be_visible()
        first_favorite = desktop.locator('[data-directory-favorite]:visible').first
        expect(first_favorite).to_be_visible()
        first_favorite.click()
        expect(favorites).to_have_attribute('data-saved', '')
        favorite_key.click()
        expect(favorites.locator('[data-favorite-list] a')).to_be_visible()
        favorites.locator('[data-favorite-remove]').click()
        expect(favorites.locator('[data-favorite-empty]')).to_be_visible()
        expect(favorite_key).to_be_focused()
        desktop.keyboard.press('Escape')
        expect(favorites.locator('[data-favorite-empty]')).to_be_hidden()
        check_shared_icons(desktop)
        check_footer(desktop, ("On this site", "Profiles"))
        check_jumps(desktop, ("Back to top", "Jump to bottom"), lambda link: link.press("Enter"))
        catalog = desktop.request.get(f"{base}/tools/catalog.json").json()
        expect(desktop.locator("[data-tool-card]")).to_have_count(len(catalog['tools']))
        expect(desktop.locator('[data-tool-card]:visible')).to_have_count(len(catalog['tools']))
        expect(desktop.locator('.toolbox-bank:not([open])')).to_have_count(0)
        expect(desktop.locator('.toolbox-bank').nth(1).locator('[data-tool-card]').first).to_be_in_viewport()
        bank = desktop.locator('.toolbox-bank').first
        bank.locator('summary').press('Space')
        expect(bank.locator('[data-tool-card]').first).to_be_hidden()
        expect(desktop.locator('.toolbox-bank:not([open])')).to_have_count(1)
        bank.locator('summary').press('Enter')
        expect(desktop.locator('[data-tool-card]:visible')).to_have_count(len(catalog['tools']))
        merger = desktop.locator("#tool-text-file-merger").get_by_role("link", name="Text File Merger", exact=True)
        expect(merger).to_have_attribute("href", "/tools/text-file-merger/")
        culling = desktop.locator("#tool-kannmu-culling").get_by_role("link", name="Kannmu Culling", exact=True)
        expect(culling).to_have_attribute("href", "/tools/kannmu-culling/")


        desktop.locator(".toolbox-sidebar > summary").click()
        toc = desktop.locator("#toolbox-toc")
        toc.get_by_role("link", name="AI Models & Services").click()
        ai = desktop.locator("#sp-tools-data")
        expect(ai).to_be_in_viewport()
        expect(toc.locator("[aria-current]")).to_have_attribute("href", "#sp-tools-data")
        expect(toc).to_be_hidden()

        # Every matching card is present; no ineffective partial-collapse control is rendered.
        expect(ai.locator("[data-more]")).to_have_count(0)
        older = ai.locator("[data-tool-card]").first
        older_id = older.get_attribute("id")
        expect(older).to_be_visible()
        search.fill(older_id.removeprefix("tool-").replace("-", " "))
        expect(older).to_be_visible()
        desktop.wait_for_function("new URL(location.href).searchParams.has('q')")
        assert urlsplit(desktop.url).query.startswith("q=")
        assert urlsplit(desktop.url).fragment == "sp-tools-data"
        search.fill("no-such-tool-987654321")
        expect(desktop.get_by_role("status")).to_have_text("No matching tools")
        expect(desktop.locator("[data-tool-card]:visible")).to_have_count(0)
        assert not urlsplit(desktop.url).fragment
        desktop.get_by_role("button", name="Show all tools").click()
        expect(search).to_be_focused()
        expect(search).to_have_value("")
        assert not urlsplit(desktop.url).query
        assert not urlsplit(desktop.url).fragment
        expect(older).to_be_visible()
        desktop.goto(f"{base}/tools/#{older_id}", wait_until="domcontentloaded")
        expect(older).to_be_in_viewport()

        desktop.goto(f"{base}/tools/?q=PHOLO", wait_until="domcontentloaded")
        expect(desktop.locator("#tool-pholo")).to_be_visible()
        search.fill("Ｐｈｏｌó，照片排版")
        expect(desktop.get_by_role("status")).to_have_text("1 matching tool")
        expect(desktop.locator("[data-tool-card]:visible")).to_have_count(1)
        expect(desktop.locator("#tool-pholo")).to_be_visible()
        desktop.locator(".toolbox-sidebar > summary").click()
        expect(toc.get_by_role("link", name="All results").locator("[data-count]")).to_have_text("1")
        expect(toc.get_by_role("link", name="Imaging & Creative").locator("[data-count]")).to_have_text("1")
        expect(toc.get_by_role("link", name="Photo Layout").locator("[data-count]")).to_have_text("1")
        expect(toc.get_by_role("link", name="Research & Publishing")).to_be_hidden()
        expect(desktop.locator("#sp-tools-generative [data-group-count]")).to_have_text("1")
        toc.get_by_role("link", name="All results").click()
        expect(search).to_have_value("Ｐｈｏｌó，照片排版")
        assert urlsplit(desktop.url).fragment == "sp-tools-index"
        desktop.go_back()
        expect(desktop.locator("#tool-pholo")).to_be_visible()
        assert not urlsplit(desktop.url).fragment
        desktop.go_forward()
        expect(search).to_have_value("Ｐｈｏｌó，照片排版")
        assert urlsplit(desktop.url).fragment == "sp-tools-index"
        search.press("Escape")
        expect(search).to_be_focused()
        expect(search).to_have_value("")
        expect(desktop.get_by_role("status")).to_have_text(f"{len(catalog['tools'])} tools")

        desktop.goto(f"{base}/tools/?group=data", wait_until="domcontentloaded")
        expect(toc.locator("[aria-current]")).to_have_attribute("href", "#sp-tools-data")
        assert desktop.url.endswith("/tools/#sp-tools-data")
        # Locator.click() may scroll to the trigger before opening, changing the
        # active shelf under test. Other cases exercise real summary clicks.
        desktop.locator(".toolbox-sidebar > summary").evaluate("summary => summary.click()")
        branch = toc.get_by_role("button", name="Subcategories for AI Models & Services")
        expect(branch).to_have_attribute("aria-expanded", "true")
        branch.press("Enter")
        expect(branch).to_have_attribute("aria-expanded", "false")
        branch.press("Enter")
        leaf = toc.get_by_role("link", name="Model Deployment & Licensing")
        leaf.focus()
        expect(leaf).to_be_focused()
        # Some browsers activate a clicked button without moving DOM focus.
        branch.evaluate("button => button.click()")
        expect(branch).to_have_attribute("aria-expanded", "false")
        expect(branch).to_be_focused()
        expect(leaf).to_be_hidden()
        branch.press("Space")
        # Exercise the complete smooth jump from the toolbar, not just its first frame.
        desktop.evaluate("window.scrollTo({top: 0, behavior: 'instant'})")
        desktop.emulate_media(reduced_motion="no-preference")
        leaf.press("Enter")
        first = desktop.locator("#sp-tools-data--model-deployment [data-tool-card]").first
        expect(first).to_be_focused()
        expect(first).to_be_in_viewport()
        desktop.wait_for_function("document.activeElement.getBoundingClientRect().top < 100")
        assert desktop.url.endswith("#sp-tools-data--model-deployment")
        expect(toc.locator("[aria-current]")).to_have_attribute("href", "#sp-tools-data--model-deployment")
        desktop.emulate_media(reduced_motion="reduce")
        assert not errors, errors

        mobile = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True,
                                  color_scheme="dark", reduced_motion="reduce", service_workers="block")
        mobile.goto(f"{base}/zh/tools/", wait_until="domcontentloaded")
        check_footer(mobile, ("站内导航", "其他平台"))
        mobile.wait_for_function("""() => ['visual', 'generative'].every((group) => {
          const icon = document.querySelector(`#sp-tools-${group} .toolbox-group-icon svg`);
          return icon?.getBBox().width > 0 && icon.getBBox().height > 0;
        })""")
        toggle = mobile.locator(".toolbox-sidebar > summary")
        search_zh = mobile.get_by_role("searchbox", name="搜索全部工具")
        expect(search_zh).to_be_visible()
        assert search_zh.bounding_box()["x"] + search_zh.bounding_box()["width"] <= toggle.bounding_box()["x"]
        assert toggle.bounding_box()["height"] >= 44
        categories = mobile.locator('.toolbox-sidebar')
        expect(categories).not_to_have_attribute("open", "")
        toggle.tap()
        nav_zh = mobile.get_by_role("navigation", name="分类目录")
        nav_zh.get_by_role("button", name="“学术与出版”的子分类").tap()
        nav_zh.get_by_role("link", name="会议与论文集").tap()
        expect(categories).not_to_have_attribute("open", "")
        assert mobile.url.endswith("#sp-tools-research--conferences")
        first = mobile.locator("#sp-tools-research--conferences [data-tool-card]").first
        expect(first).to_be_in_viewport()
        expect(first).to_be_focused()
        assert mobile.evaluate("document.documentElement.scrollWidth === innerWidth")
        toggle.tap()
        search_zh.evaluate("""input => {
          input.value = 'ＡＩ订阅';
          input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }));
        }""")
        expect(categories).to_have_attribute("open", "")
        assert not urlsplit(mobile.url).query
        search_zh.dispatch_event("compositionend")
        expect(categories).not_to_have_attribute("open", "")
        expect(mobile.locator("#tool-ai-prices")).to_be_visible()
        assert not urlsplit(mobile.url).fragment
        search_zh.fill("照片排版")
        expect(mobile.locator("#tool-pholo")).to_be_visible()
        search_zh.fill("文本文件合并器")
        merger_zh = mobile.locator("#tool-text-file-merger").get_by_role("link", name="文本文件合并器", exact=True)
        expect(merger_zh).to_be_visible()
        expect(merger_zh).to_have_attribute("href", "/tools/text-file-merger/zh/")
        search_zh.fill("不存在的工具987654321")
        expect(mobile.get_by_role("status")).to_have_text("没有找到工具")
        expect(toggle).to_be_visible()
        mobile.get_by_role("button", name="查看全部工具").tap()
        expect(search_zh).to_be_focused()
        expect(categories).not_to_have_attribute("open", "")
        search_zh.fill("photo")
        expect(mobile).to_have_url(f"{base}/zh/tools/?q=photo")
        check_jumps(mobile, ("回到顶部", "跳到底部"), lambda link: link.tap())

        static = browser.new_page(java_script_enabled=False, reduced_motion="reduce", service_workers="block",
                                  viewport={"width": 320, "height": 360})
        static.route("**/tools/shared/icons.svg*", lambda route: route.abort())
        static.goto(f"{base}/tools/", wait_until="domcontentloaded")
        expect(static.locator('.toolbox-bank:not([open])')).to_have_count(0)
        expect(static.locator("a.toolbox-open:visible")).to_have_count(len(catalog["tools"]))
        fallback_summary = static.locator(".toolbox-sidebar > summary")
        expect(static.locator("#toolbox-query")).to_be_hidden()
        expect(static.locator("[data-directory-favorites]")).to_be_hidden()
        expect(static.locator("[data-directory-favorite]")).to_have_count(len(catalog["tools"]))
        expect(static.locator("[data-directory-favorite]:visible")).to_have_count(0)
        fallback_summary.press("Enter")
        static.get_by_role("navigation", name="Categories").get_by_role("link", name="AI Models & Services").press("Enter")
        expect(static).to_have_url(f"{base}/tools/#sp-tools-data")
        expect(static.locator("#sp-tools-data")).to_be_in_viewport()
        fallback_summary.press("Space")
        check_jumps(static, ("Back to top", "Jump to bottom"), lambda link: link.evaluate("node => node.click()"))

        asia = browser.new_page(service_workers="block")
        asia.route(f"{base}/site-locale", lambda route: route.fulfill(json={"language": "zh-CN"}))
        asia.goto(f"{base}/tools/?q=photo#sp-tools-index", wait_until="domcontentloaded")
        expect(asia).to_have_url(f"{base}/zh/tools/?q=photo#sp-tools-index")
        assert asia.evaluate("localStorage.getItem('kannmu:language')") is None
        asia.locator("[data-site-language]").click()
        expect(asia).to_have_url(f"{base}/tools/?q=photo#sp-tools-index")
        asia.reload(wait_until="domcontentloaded")
        expect(asia.locator("html")).to_have_attribute("lang", "en")
        assert asia.evaluate("localStorage.getItem('kannmu:language')") == "en"

        asia.locator("[data-site-language]").click()
        expect(asia).to_have_url(f"{base}/zh/tools/?q=photo#sp-tools-index")
        asia.goto(f"{base}/tools/ai-prices/", wait_until="domcontentloaded")
        expect(asia).to_have_url(f"{base}/tools/ai-prices/zh/")
        expect(asia.locator("html")).to_have_attribute("lang", "zh-CN")
        asia.locator("[data-tool-language]").click()
        expect(asia).to_have_url(f"{base}/tools/ai-prices/")
        assert asia.evaluate("localStorage.getItem('kannmu:language')") == "en"
        for prefix in ('', '/zh'):
            desktop.goto(base + prefix + '/archive/?tag=眼动追踪')
            expect(desktop.locator('[data-toolbox="articles"]')).to_have_attribute('data-ready', '')
            check_shared_icons(desktop)
            expect(desktop.locator('[data-tool-card]:visible')).to_have_count(1)
            favorite = desktop.locator('[data-tool-card]:visible [data-directory-favorite]')
            favorite.click()
            expect(favorite).to_have_attribute('aria-pressed', 'true')
            desktop.reload()
            desktop.locator('[data-directory-favorites] summary').click()
            expect(desktop.locator('.toolbox-favorite-link')).to_have_count(1)
            desktop.locator('[data-favorite-remove]').click()
            expect(favorite).to_have_attribute('aria-pressed', 'false')
        check_early_input(browser, base)
        check_search_history(desktop, base)
        check_games(base, desktop, mobile, static)
        check_delayed_module(browser, base, "/tools/", 1440)
        check_delayed_module(browser, base, "/zh/tools/", 390)
        check_delayed_module(browser, base, "/games/", 1440)
        check_delayed_module(browser, base, "/zh/games/", 390)
        check_gyms(browser, base)
        assert not errors, errors
        print("Tools and Games passed desktop, mobile, footer, keyboard, URL history, localization, delayed script and no-JavaScript checks.")


if __name__ == "__main__":
    main()
