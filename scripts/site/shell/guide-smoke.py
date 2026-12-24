#!/usr/bin/env python3
"""Check localized quick starts in a running Astro preview with Playwright."""

import argparse
import json
from pathlib import Path

import yaml
from playwright.sync_api import expect, sync_playwright


DOCS = Path(__file__).resolve().parents[3] / "public"
LANGUAGES = {"en": "Quick start", "zh-CN": "快速上手"}
GUIDE_CSS = "/tools/shared/tool-guide.css"
# Check the cascade without coupling to Vite's generated asset filenames.
LEGACY_GUIDE_SHEETS = {
    "genplant": ["bundle", "readability.css", GUIDE_CSS],
    "umh-display": ["bundle", GUIDE_CSS],
}


def check_cascade(page, app_root, guide_sheet, expected):
    sheets = page.locator('head link[rel="stylesheet"]').evaluate_all(
        "links => links.map(link => new URL(link.href).pathname)"
    )
    cascade = [
        "bundle" if sheet.startswith(app_root + "assets/") else sheet.removeprefix(app_root)
        for sheet in sheets
        if sheet in (guide_sheet, app_root + "readability.css") or sheet.startswith(app_root + "assets/")
    ]
    assert cascade == expected, (app_root, cascade)


def route_for(tool, language):
    route = f"/tools/{tool['id']}/"
    if language == "en":
        return route
    if f"/tools/{tool['id']}/zh/" in json.loads((DOCS.parent / "src/data/routes.json").read_text(encoding="utf-8")):
        return route + "zh/"
    return tool.get("localized_urls", {}).get(language, route)


def check_rendered(browser, base, *, legacy_assets_only=False):
    catalog = json.loads((DOCS.parent / "src/data/site" / "tools.json").read_text(encoding="utf-8"))
    guides = yaml.safe_load((DOCS.parent / "src/data/site" / "tool_guides.yml").read_text(encoding="utf-8"))
    tools = catalog["tools"] + catalog["unlisted"]
    # Native tools author guides alongside copy in their catalog entry; other shells use YAML.
    guides.update({tool['id']: tool['guide'] for tool in tools if tool.get('guide')})
    assert set(guides) <= {tool["id"] for tool in tools}
    if legacy_assets_only:
        tools = [tool for tool in tools if tool['id'] in LEGACY_GUIDE_SHEETS]
        assert {tool['id'] for tool in tools} == set(LEGACY_GUIDE_SHEETS)
    page = browser.new_page(java_script_enabled=False, service_workers="block")
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(base + "/") else route.abort())
    for tool in tools:
        tool_id = tool["id"]
        config = guides.get(tool_id)
        if config:
            assert set(config) == set(LANGUAGES), tool_id
        for lang, summary in LANGUAGES.items():
            path = route_for(tool, lang)
            response = page.goto(base + path, wait_until="domcontentloaded")
            assert response and response.ok, path
            if tool_id in LEGACY_GUIDE_SHEETS:
                check_cascade(page, f"/tools/{tool_id}/", GUIDE_CSS, LEGACY_GUIDE_SHEETS[tool_id])
            guide = page.locator(f'details[data-tool-guide="{tool_id}"]')
            if not config:
                expect(guide).to_have_count(0)
                continue
            lang_guide = guide.filter(has=page.locator(f'summary span[lang="{lang}"]'))
            expect(lang_guide).to_have_count(1)
            assert not lang_guide.evaluate("guide => guide.open"), path
            assert lang_guide.locator(f'summary span[lang="{lang}"]').text_content().strip() == summary
            content = lang_guide.locator(f'.tool-guide-body div[lang="{lang}"]')
            assert content.locator("p").text_content().strip() == config[lang]["intro"], path
            steps = config[lang]["steps"]
            limit = 4 if tool_id == "caupa-demo" else 3  # Includes the separate calibration step.
            assert 1 <= len(steps) <= limit and all(isinstance(step, str) and step for step in steps), path
            assert [step.strip() for step in content.locator("li").all_text_contents()] == steps, path
    # T-Sim moved from the tools registry to the game shell. Keep both locale checks.
    game_sheet = '/games/shared/game-guide.css'
    for suffix in ('', 'zh/'):
        response = page.goto(base + '/games/t-sim/' + suffix, wait_until='domcontentloaded')
        assert response and response.ok
        check_cascade(page, '/games/t-sim/', game_sheet, ['bundle', game_sheet, 'readability.css'])
        expect(page.locator('details[data-game-guide="t-sim"] summary')).to_be_visible()
    page.close()
    rendered = sum(tool['id'] in guides for tool in tools)
    print(f"Rendered {rendered} bilingual guides; {len(tools) - rendered} tools without a guide.")


def check_interaction(browser, base):
    for width, height, color in ((1440, 900, "light"), (375, 812, "dark")):
        page = browser.new_page(viewport={"width": width, "height": height}, color_scheme=color, service_workers="block")
        page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(base + "/") else route.abort())
        for path, lang, lang_count in (
            ("reading-friction/", "en", 1),
            ("flight-planner/zh/", "zh-CN", 1),
            ("kannmu-culling/", "en", 1),
            ("kannmu-culling/zh/", "zh-CN", 1),
            ("image-studio/?lang=zh-CN", "zh-CN", 1),
            ("pholo/zh/", "zh-CN", 1),
        ):
            page.goto(base + "/tools/" + path, wait_until="domcontentloaded")
            expect(page.locator("html")).to_have_attribute("lang", lang)
            guide = page.locator("details[data-tool-guide]")
            summary = guide.locator("summary")
            expect(summary).to_be_visible()
            expect(summary.locator("span:visible")).to_have_text(LANGUAGES[lang])
            expect(summary.locator("span")).to_have_count(lang_count)
            body = guide.locator(".tool-guide-body")
            expect(body).not_to_be_visible()
            summary.press("Enter")
            expect(body.locator("> div:visible p")).to_have_count(1)
            expect(body.locator(f'div[lang="{lang}"] p')).to_be_visible()
            assert guide.evaluate("guide => guide.scrollWidth <= guide.clientWidth + 1"), path
            summary.press("Enter")
            expect(body).not_to_be_visible()
            summary.press("Space")
            expect(body).to_be_visible()
            if path.startswith("pholo/"):
                advanced = page.locator(".tool-editorial details:not([data-tool-guide]):visible")
                expect(advanced).to_have_count(1)
                assert not advanced.evaluate("details => details.open"), path

        for path, lang in (("calcflow/", "en"), ("pholo/?lang=zh-CN", "zh-CN")):
            page.goto(base + "/tools/" + path, wait_until="domcontentloaded")
            guide = page.locator("details[data-tool-guide]")
            content = page.locator(f'#tool-notes div[lang="{lang}"]')
            expect(content).not_to_be_visible()
            page.locator('#app a[href="#tool-notes"]:visible').first.click()
            expect(content).to_be_visible()
        page.close()

    page = browser.new_page(service_workers="block")
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(base + "/") else route.abort())
    reading_copy = yaml.safe_load((DOCS.parent / "src/data/site" / "reading_friction_copy.yml").read_text(encoding="utf-8"))
    for locale, suffix in (("en", ""), ("zh-CN", "zh/")):
        page.goto(base + "/tools/reading-friction/" + suffix, wait_until="domcontentloaded")
        expect(page.locator("html")).to_have_attribute("lang", locale)
        page.get_by_role("button", name=reading_copy[locale]["sample"], exact=True).click()
        expect(page.locator("#rf-review-pane")).to_be_visible()
    page.close()
    print("Verified keyboard, language, mobile widths, guide links and the bilingual reading sample workflow.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base", nargs="?", default="http://127.0.0.1:4000")
    parser.add_argument("--chromium", help="Path to a locally installed Chromium-based browser")
    parser.add_argument("--legacy-assets-only", action="store_true", help="Check the six localized legacy guide pages only")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=args.chromium)
        check_rendered(browser, args.base.rstrip("/"), legacy_assets_only=args.legacy_assets_only)
        if not args.legacy_assets_only:
            check_interaction(browser, args.base.rstrip("/"))
        browser.close()


if __name__ == "__main__":
    main()
