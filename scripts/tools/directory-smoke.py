#!/usr/bin/env python3
"""Exercise the built tool directory with Playwright and a local preview URL."""

import argparse
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def check_footer(page, names, column_counts):
    footer = page.get_by_role("contentinfo")
    menus = [footer.get_by_role("navigation", name=name) for name in names]
    for menu, link_count, column_count in zip(menus, (9, 4), column_counts):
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
        check_footer(desktop, ("On this site", "Profiles"), (3, 2))
        check_footer_clearance(desktop)
        check_jumps(desktop, ("Back to top", "Jump to bottom"), lambda link: link.press("Enter"))
        catalog = desktop.request.get(f"{base}/tools/catalog.json").json()
        for section in desktop.locator("[data-group]").all():
            cards = section.locator("[data-tool-card]").count()
            expect(section.locator("[data-tool-card]:visible")).to_have_count(min(8, cards))

        toc = desktop.get_by_role("navigation", name="Categories")
        toc.get_by_role("link", name="AI Models & Services").click()
        ai = desktop.locator("#sp-tools-data")
        expect(ai).to_be_in_viewport()
        expect(toc.locator("[aria-current]")).to_have_attribute("href", "#sp-tools-data")
        assert toc.bounding_box()["y"] < 140, "The desktop table of contents did not stick"

        overflow = desktop.locator("[data-group]").filter(has=desktop.locator("[data-more]")).first
        more = overflow.locator("[data-more]")
        older = overflow.locator("[data-tool-card]:not([data-preview])").first
        older_id = older.get_attribute("id")
        expect(older).to_be_hidden()
        more.click()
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
        expect(desktop.get_by_role("heading", name="No matching tools")).to_be_visible()
        expect(toc).to_be_hidden()
        desktop.get_by_role("button", name="Show all tools").click()
        expect(search).to_be_focused()
        expect(search).to_have_value("")
        assert not urlsplit(desktop.url).query
        assert urlsplit(desktop.url).fragment == "sp-tools-data"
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
        toggle = mobile.get_by_role("button", name="分类目录")
        search_zh = mobile.get_by_role("searchbox", name="搜索全部工具")
        expect(search_zh).to_be_visible()
        assert search_zh.bounding_box()["y"] < toggle.bounding_box()["y"]
        assert toggle.bounding_box()["height"] >= 44
        expect(toggle).to_have_attribute("aria-expanded", "false")
        toggle.tap()
        nav_zh = mobile.get_by_role("navigation", name="分类目录")
        nav_zh.get_by_role("button", name="学术与出版的子分类").tap()
        nav_zh.get_by_role("link", name="会议与论文集").tap()
        expect(toggle).to_have_attribute("aria-expanded", "false")
        assert mobile.url.endswith("#sp-tools-research--conferences")
        expect(mobile.locator("#sp-tools-research--conferences")).to_be_in_viewport()
        assert mobile.evaluate("document.documentElement.scrollWidth === innerWidth")
        toggle.tap()
        search_zh.evaluate("""input => {
          input.value = 'ＡＩ订阅';
          input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }));
        }""")
        expect(toggle).to_have_attribute("aria-expanded", "true")
        assert not urlsplit(mobile.url).query
        search_zh.dispatch_event("compositionend")
        expect(toggle).to_have_attribute("aria-expanded", "false")
        expect(mobile.locator("#tool-ai-prices")).to_be_visible()
        assert urlsplit(mobile.url).fragment == "sp-tools-research--conferences"
        search_zh.fill("照片排版")
        expect(mobile.locator("#tool-pholo")).to_be_visible()
        search_zh.fill("不存在的工具987654321")
        expect(mobile.get_by_role("heading", name="没有找到工具")).to_be_visible()
        expect(toggle).to_be_hidden()
        mobile.get_by_role("button", name="查看全部工具").tap()
        expect(search_zh).to_be_focused()
        expect(toggle).to_have_attribute("aria-expanded", "false")
        search_zh.fill("photo")
        check_jumps(mobile, ("回到顶部", "跳到底部"), lambda link: link.tap())

        static = browser.new_page(java_script_enabled=False, reduced_motion="reduce", service_workers="block",
                                  viewport={"width": 320, "height": 360})
        static.route("**/tools/shared/icons.svg*", lambda route: route.abort())
        static.goto(f"{base}/tools/", wait_until="domcontentloaded")
        expect(static.locator("a.toolbox-open:visible")).to_have_count(len(catalog["tools"]))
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
        print("Directory passed desktop, mobile, footer clearance, keyboard, search, localization and no-JavaScript checks.")


if __name__ == "__main__":
    main()
