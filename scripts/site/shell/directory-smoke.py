#!/usr/bin/env python3
"""Exercise the built Tools and Games directories with Playwright."""

import argparse
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def check_directory_covers(page, minimum_width=260):
    directory = page.locator('[data-toolbox]')
    cards = directory.locator('[data-tool-card]')
    covers = directory.locator('.toolbox-cover')
    assert covers.count() == cards.count(), (covers.count(), cards.count())
    assert covers.evaluate_all("images => images.every(image => image.alt.trim() && image.getAttribute('width') === '960' && image.getAttribute('height') === '540')")
    cover = covers.first
    expect(cover).to_be_visible()
    page.wait_for_function("""() => {
      const image = document.querySelector('.toolbox-cover');
      return image?.complete && image.naturalWidth === 960 && image.naturalHeight === 540;
    }""")
    bounds = cover.bounding_box()
    assert bounds['width'] >= minimum_width and abs(bounds['width'] / bounds['height'] - 16 / 10) < .02, bounds
    assert cover.evaluate("image => getComputedStyle(image).objectFit") == "cover"


def check_shared_icons(page):
    directory = page.locator('[data-toolbox]')
    expect(directory.locator('svg:not(.ui-icon[aria-hidden="true"][focusable="false"])')).to_have_count(0)
    card = directory.locator('.toolbox-card:visible').first
    expect(card.locator('.toolbox-open')).to_be_visible()
    expect(card.locator('.toolbox-favorite')).to_be_visible()
    favorite_bounds = card.locator('.toolbox-favorite').bounding_box()
    assert favorite_bounds['width'] >= 40 and favorite_bounds['height'] >= 40, favorite_bounds
    expect(card.locator('.toolbox-cover')).to_be_visible()
    expect(card.locator('.toolbox-mark')).to_be_hidden()
    expect(card.locator('p')).to_be_hidden()
    check_directory_covers(page)


def check_directory_favorites(page, section, entry_id):
    directory = page.locator('[data-toolbox]')
    panel = directory.locator('[data-directory-favorites]')
    expect(panel).to_be_visible()
    assert panel.evaluate("element => element.parentElement.classList.contains('toolbox-control-rail')"), "Favorites must live in the compact control rail"
    empty = panel.locator('[data-favorite-empty]')
    expect(empty).to_be_hidden()
    expect(panel.locator('[data-favorite-list]')).to_be_hidden()
    card = page.locator(f'#tool-{entry_id}')
    favorite = card.locator('[data-directory-favorite]')
    filter_toggle = directory.locator('[data-favorites-only]')
    page.evaluate("localStorage.removeItem('kannmu-directory-favorites')")
    page.reload(wait_until='domcontentloaded')
    card = page.locator(f'#tool-{entry_id}')
    favorite = card.locator('[data-directory-favorite]')
    filter_toggle = directory.locator('[data-favorites-only]')
    expect(favorite).to_have_attribute('aria-pressed', 'false')
    favorite.click()
    expect(favorite).to_have_attribute('aria-pressed', 'true')
    expect(panel.locator('[data-favorite-count]')).to_have_text('1')
    stored = page.evaluate("JSON.parse(localStorage.getItem('kannmu-directory-favorites'))")
    assert f'{section}:{entry_id}' in stored, stored
    page.reload(wait_until='domcontentloaded')
    card = page.locator(f'#tool-{entry_id}')
    favorite = card.locator('[data-directory-favorite]')
    filter_toggle = directory.locator('[data-favorites-only]')
    expect(favorite).to_have_attribute('aria-pressed', 'true')
    expect(directory.locator('[data-favorite-count]')).to_have_text('1')
    filter_label = directory.locator('label[for="toolbox-favorites-only"]')
    filter_label.click()
    expect(filter_toggle).to_be_checked()
    expect(directory.locator('[data-tool-card]:visible')).to_have_count(1)
    expect(card).to_be_visible()
    filter_label.click()
    expect(filter_toggle).not_to_be_checked()
    expect(directory.locator('[data-tool-card]:visible')).to_have_count(directory.locator('[data-tool-card]').count())
    favorite.click()
    expect(favorite).to_have_attribute('aria-pressed', 'false')
    expect(directory.locator('[data-favorite-count]')).to_have_text('0')
    remaining = page.evaluate("JSON.parse(localStorage.getItem('kannmu-directory-favorites'))")
    assert f'{section}:{entry_id}' not in remaining, remaining


def check_footer(page, names, column_counts):
    footer = page.get_by_role("contentinfo")
    menus = [footer.get_by_role("navigation", name=name) for name in names]
    for menu, link_count, column_count in zip(menus, (10, 4), column_counts):
        links = menu.get_by_role("link")
        expect(links).to_have_count(link_count)
        assert menu.locator("ul").evaluate("list => getComputedStyle(list).gridTemplateColumns.split(' ').length") == column_count
        assert links.evaluate_all("links => links.every(a => a.offsetHeight >= 36 && a.scrollWidth <= a.clientWidth)")
    assert menus[0].bounding_box()["y"] == menus[1].bounding_box()["y"], "Footer navigation groups are not aligned"


def check_footer_clearance(page):
    collisions = page.locator(".site-footer").evaluate("""footer => {
      const dock = document.querySelector('.page-jumps');
      const initial = window.scrollY;
      const root = document.scrollingElement;
      const first = Math.max(0, footer.getBoundingClientRect().top + initial - root.clientHeight);
      const last = root.scrollHeight - root.clientHeight;
      const collisions = [];
      for (let step = 0; step <= 20; step++) {
        window.scrollTo({top: first + (last - first) * step / 20, behavior: 'instant'});
        const bar = dock.getBoundingClientRect();
        const foot = footer.getBoundingClientRect();
        if (bar.bottom > foot.top + 1 && bar.top < foot.bottom) {
          collisions.push({scrollY: window.scrollY, dockBottom: bar.bottom, footerTop: foot.top});
        }
      }
      window.scrollTo({top: initial, behavior: 'instant'});
      return collisions;
    }""")
    assert not collisions, f"The shortcut bar covers the footer: {collisions[:3]}"


def check_footer_content_not_clipped(page):
    state = page.locator(".site-footer").evaluate("""footer => {
      const frame = footer.getBoundingClientRect();
      const content = [...footer.querySelectorAll('.site-footer__identity, .site-footer__title, .site-footer__links a, #page-bottom')];
      const clipped = content.filter(item => {
        const box = item.getBoundingClientRect();
        return box.top < frame.top - 1 || box.bottom > frame.bottom + 1;
      });
      return { scrollTop: footer.scrollTop, clipped: clipped.map(item => item.textContent.trim()) };
    }""")
    assert not state["scrollTop"] and not state["clipped"], f"The footer clipped its own content: {state}"


def check_jumps(page, names, activate):
    dock = page.locator(".page-jumps")
    top, bottom = [dock.get_by_role("link", name=name, exact=True) for name in names]
    icons = dock.locator("svg path")
    expect(icons).to_have_count(2)
    assert icons.evaluate_all("nodes => nodes.every(path => path.getBBox().height > 0)")
    expect(page.locator("body#top")).to_have_count(1)
    assert dock.evaluate("""nav => {
      const main = nav.parentElement;
      const bottom = main.getBoundingClientRect().bottom + window.scrollY;
      window.scrollTo({top: Math.min(200, Math.max(0, bottom - innerHeight)), behavior: 'instant'});
      const edge = Math.min(innerHeight, main.getBoundingClientRect().bottom);
      return getComputedStyle(nav).position === 'sticky' && nav.getBoundingClientRect().bottom >= edge - 24;
    }"""), "The page shortcuts must stay near the bottom of the viewport or the end of the results"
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
    footer_top = page.locator("#page-bottom").get_by_role("link", name=names[0], exact=True)
    expect(footer_top).to_be_in_viewport()
    activate(footer_top)
    page.wait_for_function("window.scrollY <= 1")
    assert urlsplit(page.url).query == query


def check_delayed_module(browser, base, path, width):
    page = browser.new_page(viewport={"width": width, "height": 900}, reduced_motion="reduce", service_workers="block")
    paused = []
    page.route("**/tools/shared/directory.js*", lambda route: paused.append(route))
    page.goto(f"{base}{path}", wait_until="commit")
    card = page.locator("[data-tool-card]").first
    expect(card).to_be_visible()
    page.wait_for_function("document.fonts.status === 'loaded' && document.documentElement.classList.contains('site-nav-ready')")
    expect(page.locator("#toolbox-query")).to_be_hidden()
    original = card.bounding_box()
    assert paused, "Directory module wasn’t intercepted"
    paused[0].continue_()
    expect(page.locator("#toolbox-query")).to_be_visible()
    enhanced = card.bounding_box()
    assert abs(original["x"] - enhanced["x"]) < 1 and abs(original["y"] - enhanced["y"]) < 1, (path, original, enhanced)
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
    expect(desktop.locator("#game-t-sim").get_by_role("link", name="T-Sim Market Replay")).to_have_attribute("href", "/tools/t-sim/")
    expect(desktop.get_by_role("status")).to_have_text("1 matching game")
    search.fill("no-such-game-987654321")
    expect(desktop.get_by_role("status")).to_have_text("No matching games")
    desktop.get_by_role("button", name="Show all games").click()
    expect(search).to_have_value("")
    expect(search).to_be_focused()
    expect(desktop.get_by_role("navigation", name="Categories").get_by_role("link", name="All games")).to_be_visible()
    check_shared_icons(desktop)
    search.fill("T-Sim")
    desktop.locator("[data-site-language]").click()
    expect(desktop).to_have_url(f"{base}/zh/games/?q=T-Sim#sp-games-index")
    expect(desktop.get_by_role("searchbox", name="搜索全部游戏")).to_have_value("T-Sim")

    mobile.goto(f"{base}/zh/games/", wait_until="domcontentloaded")
    expect(mobile.get_by_role("heading", name="浏览器小游戏")).to_be_visible()
    check_directory_covers(mobile, minimum_width=140)
    toc = mobile.get_by_role("navigation", name="分类目录")
    expect(toc).to_be_visible()
    assert toc.evaluate("nav => nav.scrollWidth > nav.clientWidth"), "Mobile category facets must scroll horizontally"
    simulation = toc.get_by_role("link", name="模拟游戏", exact=True)
    assert simulation.bounding_box()["height"] >= 40
    simulation.tap()
    expect(mobile).to_have_url(f"{base}/zh/games/#sp-games-simulation")
    expect(toc.locator("[aria-current]")).to_have_attribute("href", "#sp-games-simulation")
    assert mobile.evaluate("document.documentElement.scrollWidth === innerWidth")
    search_zh = mobile.get_by_role("searchbox", name="搜索全部游戏")
    search_zh.fill("交易模拟")
    card = mobile.locator("#game-t-sim").get_by_role("link", name="T-Sim 做T训练场")
    expect(card).to_be_visible()
    expect(card).to_have_attribute("href", "/tools/t-sim/zh/")
    card.tap()
    expect(mobile).to_have_url(f"{base}/tools/t-sim/zh/")
    expect(mobile.locator("#app")).not_to_be_empty()

    static.goto(f"{base}/games/", wait_until="domcontentloaded")
    expect(static.locator("#game-t-sim a.toolbox-open")).to_be_visible()
    expect(static.locator("#toolbox-query")).to_be_hidden()


def check_gyms(browser, base):
    context = browser.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce", service_workers="block")
    catalog = context.request.get(f"{base}/gyms/catalog.json").json()
    cover_file = Path(__file__).resolve().parents[3] / "docs/_data/directory_covers.json"
    cover_copy = json.loads(cover_file.read_text(encoding="utf-8"))["gyms"]
    page = context.new_page()

    def check_locale(path, language, minimum_width):
        page.goto(f"{base}{path}", wait_until="domcontentloaded")
        expect(page.locator("[data-tool-card]")).to_have_count(len(catalog["gyms"]))
        check_directory_covers(page, minimum_width=minimum_width)
        for entry in catalog["gyms"]:
            gym_id = entry["id"]
            cover = page.locator(f"#gym-{gym_id} .toolbox-cover")
            expect(cover).to_have_attribute("alt", cover_copy[gym_id][language])

    check_locale("/gyms/", "en", 400)
    card = page.locator("[data-tool-card]").first
    assert card.evaluate("element => getComputedStyle(element).display") == "grid"

    page.set_viewport_size({"width": 390, "height": 844})
    check_locale("/zh/gyms/", "zh", 300)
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
        check_shared_icons(desktop)
        check_footer(desktop, ("On this site", "Profiles"), (3, 2))
        check_footer_clearance(desktop)
        check_jumps(desktop, ("Back to top", "Jump to bottom"), lambda link: link.press("Enter"))
        catalog = desktop.request.get(f"{base}/tools/catalog.json").json()
        expect(desktop.locator("[data-tool-card]:visible")).to_have_count(len(catalog['tools']))
        check_directory_favorites(desktop, "tools", catalog["tools"][0]["id"])
        merger = desktop.locator("#tool-text-file-merger").get_by_role("link", name="Text File Merger", exact=True)
        expect(merger).to_have_attribute("href", "/tools/text-file-merger/")
        culling = desktop.locator("#tool-kannmu-culling").get_by_role("link", name="Kannmu Culling", exact=True)
        expect(culling).to_have_attribute("href", "/tools/kannmu-culling/")

        toc = desktop.get_by_role("navigation", name="Categories")
        toc.get_by_role("link", name="AI Models & Services").click()
        ai = desktop.locator("#sp-tools-data")
        expect(ai).to_be_in_viewport()
        expect(toc.locator("[aria-current]")).to_have_attribute("href", "#sp-tools-data")
        toc_bounds = toc.bounding_box()
        main_bounds = desktop.locator("[data-toolbox]").bounding_box()
        assert toc_bounds["x"] <= main_bounds["x"] + 2 and toc_bounds["width"] >= main_bounds["width"] * .9, (toc_bounds, main_bounds)
        assert desktop.locator("[data-tool-card]:visible").count() == ai.locator("[data-tool-card]").count(), "Selecting a category facet must filter to that category"

        # The overflow being exercised belongs to the category whose hash was just selected.
        more = ai.locator("[data-more]")
        older = ai.locator("[data-tool-card]:not([data-preview])").first
        older_id = older.get_attribute("id")
        expect(older).to_be_visible()
        more.press("Space")
        expect(more).to_have_attribute("aria-expanded", "false")
        expect(older).to_be_hidden()
        more.press("Enter")
        expect(more).to_have_attribute("aria-expanded", "true")
        expect(older).to_be_visible()
        more.click()
        expect(older).to_be_hidden()

        search.fill(older_id.removeprefix("tool-").replace("-", " "))
        expect(older).to_be_visible()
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
        expect(older).to_be_hidden()
        desktop.goto(f"{base}/tools/#{older_id}", wait_until="domcontentloaded")
        expect(older).to_be_in_viewport()

        desktop.goto(f"{base}/tools/?q=PHOLO", wait_until="domcontentloaded")
        expect(desktop.locator("#tool-pholo")).to_be_visible()
        search.fill("Ｐｈｏｌó，照片排版")
        expect(desktop.get_by_role("status")).to_have_text("1 matching tool")
        expect(desktop.locator("[data-tool-card]:visible")).to_have_count(1)
        expect(desktop.locator("#tool-pholo")).to_be_visible()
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
        leaf.press("Enter")
        expect(desktop.locator("#sp-tools-data--model-deployment")).to_be_focused()
        expect(leaf).to_have_attribute("aria-current", "location")
        assert not errors, errors

        mobile = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True,
                                  color_scheme="dark", reduced_motion="reduce", service_workers="block")
        mobile.goto(f"{base}/zh/tools/", wait_until="domcontentloaded")
        check_footer(mobile, ("站内导航", "其他平台"), (2, 1))
        check_footer_clearance(mobile)
        mobile.wait_for_function("""() => ['visual', 'generative'].every((group) => {
          const icon = document.querySelector(`#sp-tools-${group} .toolbox-group-icon use`);
          return icon?.getBBox().width > 0 && icon.getBBox().height > 0;
        })""")
        categories = mobile.get_by_role('navigation', name="分类目录")
        search_zh = mobile.get_by_role("searchbox", name="搜索全部工具")
        expect(search_zh).to_be_visible()
        expect(categories).to_be_visible()
        assert categories.evaluate("nav => nav.scrollWidth > nav.clientWidth"), "Mobile categories must remain available in a horizontal facet strip"
        categories.get_by_role("link", name="学术与出版").tap()
        expect(mobile).to_have_url(f"{base}/zh/tools/#sp-tools-research")
        expect(categories.locator("[aria-current]")).to_have_attribute("href", "#sp-tools-research")
        conference = categories.get_by_role("link", name="会议与论文集")
        expect(conference).to_be_visible()
        assert conference.bounding_box()["height"] >= 40
        conference.tap()
        expect(mobile).to_have_url(f"{base}/zh/tools/#sp-tools-research--conferences")
        expect(mobile.locator("#sp-tools-research--conferences")).to_be_in_viewport()
        assert mobile.evaluate("document.documentElement.scrollWidth === innerWidth")
        search_zh.evaluate("""input => {
          input.value = 'ＡＩ订阅';
          input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }));
        }""")
        expect(categories).to_be_visible()
        assert not urlsplit(mobile.url).query
        search_zh.dispatch_event("compositionend")
        expect(categories).to_be_visible()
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
        mobile.get_by_role("button", name="查看全部工具").tap()
        expect(search_zh).to_be_focused()
        expect(categories).to_be_visible()
        search_zh.fill("photo")
        expect(mobile).to_have_url(f"{base}/zh/tools/?q=photo")
        check_jumps(mobile, ("回到顶部", "跳到底部"), lambda link: link.tap())

        static = browser.new_page(java_script_enabled=False, reduced_motion="reduce", service_workers="block",
                                  viewport={"width": 320, "height": 360})
        static.route("**/tools/shared/icons.svg*", lambda route: route.abort())
        static.goto(f"{base}/tools/", wait_until="domcontentloaded")
        expect(static.locator("a.toolbox-open:visible")).to_have_count(len(catalog["tools"]))
        categories = static.get_by_role("navigation", name="Categories")
        expect(categories).to_be_visible()
        categories.get_by_role("link", name="AI Models & Services").press("Enter")
        expect(static).to_have_url(f"{base}/tools/#sp-tools-data")
        expect(static.locator("#sp-tools-data")).to_be_in_viewport()
        check_footer_clearance(static)
        check_jumps(static, ("Back to top", "Jump to bottom"), lambda link: link.click())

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
