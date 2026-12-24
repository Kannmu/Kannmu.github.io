"""Smoke test a built site; run with Python Playwright and Chromium installed."""

import argparse
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


ROUTE = "/tools/deepseek-prices/"
CONTROL = "[data-controls]"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("--screenshots", type=Path)
    args = parser.parse_args()
    base = args.url.rstrip("/") + ROUTE
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv("PLAYWRIGHT_CHROMIUM_EXECUTABLE") or None)
        en = browser.new_page(viewport={"width": 1280, "height": 900}, locale="en-US", color_scheme="light")
        errors = []
        en.on("pageerror", lambda error: errors.append(str(error)))
        en.goto(base + "?lang=en", wait_until="domcontentloaded")
        expect(en.locator(CONTROL)).to_be_visible()
        expect(en.get_by_role("heading", level=1)).to_contain_text("DeepSeek V4.1 Flash 1017")
        assert en.locator(".dp-heading-icon img").evaluate("el => el.complete && el.naturalWidth > 0")
        snapshot = en.request.get(base + "data.json").json()
        assert snapshot["model"]["id"] == "deepseek-v4.1-flash-1017"
        expected_sources = {"deepseek", "zenmux", "openrouter", "opencode", "open-design", "deepinfra", "cloudflare-workers",
                            "together", "fireworks", "sail-research", "alibaba-token-plan", "tencent-general-token-plan",
                            "huawei-maas-token-plan", "volcengine-agent-plan"}
        assert expected_sources <= {source["id"] for source in snapshot["sources"]}
        assert "deepseek-prices/" in en.request.get(args.url.rstrip("/") + "/llms.txt").text()
        leader = snapshot["default_winner_id"]
        assert leader and en.locator(f"#{leader}").is_visible()
        expect(en.locator("[data-best-route]")).to_have_attribute("href", f"#{leader}")
        if args.screenshots:
            en.screenshot(path=args.screenshots / "deepseek-prices-en.png")

        api = en.locator("[data-api-rows]")
        fields = en.locator(CONTROL)
        visible = api.locator("[data-offer]:visible")
        browse = en.locator("[data-more]")
        expect(visible).to_have_count(7)
        browse.click()
        assert visible.count() > 7
        expect(browse).to_have_attribute("aria-expanded", "true")
        # Official offers disappear when the checkpoint is no longer listed.
        # Keep exercising rates and empty currency filters against live rows.
        official = any(row["source"] == "deepseek" for row in snapshot["api_offers"])
        fields.locator('[name="source"]').select_option("deepseek" if official else "together")
        expect(visible).to_have_count(1 if official else 2)
        expect(en.locator("[data-best-price]")).to_have_text("$0.3" if official else "$0.6")
        fields.locator('[name="period"]').select_option("peak")
        expect(en.locator("[data-best-price]")).to_have_text("$0.6")
        fields.locator('[name="cached"]').fill("100")
        expect(en.locator("[data-best-price]")).to_have_text("$0.306")
        fields.locator('[name="currency"]').select_option("CNY")
        expect(en.locator("[data-best-price]")).to_have_text("¥2.04" if official else "—")
        if not official:
            expect(en.locator("[data-empty]")).to_be_visible()
            fields.locator('[name="currency"]').select_option("USD")
        fields.locator('[name="cached"]').fill("101")
        expect(en.locator("[data-invalid]")).to_be_visible()
        expect(en.locator("[data-best-price]")).to_have_text("—")
        fields.locator('[name="cached"]').fill("0")
        fields.locator('[name="mode"]').select_option("batch")
        expect(en.locator("[data-empty]")).to_be_visible()
        fields.locator('[name="source"]').select_option("openrouter")
        fields.locator('[name="currency"]').select_option("USD")
        expect(en.locator("[data-empty]")).to_be_hidden()
        assert all("-batch-" in row for row in visible.evaluate_all("rows => rows.map(row => row.id)"))
        fields.locator('[name="mode"]').select_option("live")
        fields.locator('[name="source"]').select_option("deepinfra")
        native_rows = [row for row in snapshot["api_offers"] if row["source"] == "deepinfra"]
        expect(visible).to_have_count(len(native_rows))
        for offer in native_rows:
            expect(api.locator(f'#{offer["id"]}')).to_be_visible()
        assert not errors, errors

        mobile = browser.new_page(viewport={"width": 360, "height": 800}, locale="zh-CN", color_scheme="dark", is_mobile=True, has_touch=True)
        mobile.goto(base + "zh/?lang=zh-CN", wait_until="domcontentloaded")
        expect(mobile.locator("html")).to_have_attribute("lang", "zh-CN")
        expect(mobile.locator(CONTROL)).to_be_visible()
        expect(mobile.get_by_role("heading", level=1)).to_have_text("DeepSeek V4.1 Flash 1017 比价")
        expect(mobile.get_by_role("link", name="English")).to_have_attribute("href", ROUTE)
        assert mobile.evaluate("document.documentElement.scrollWidth === innerWidth")
        expect(mobile.locator("#subscriptions table tbody tr")).to_have_count(len(snapshot["plans"]))
        for currency in ("USD", "CNY"):
            plans = [plan for plan in snapshot["plans"] if plan["currency"] == currency]
            table = mobile.locator(f'table[data-plan-currency="{currency}"]')
            expect(table).to_be_visible()
            expect(table.locator("[data-plan]")).to_have_count(len(plans))
            assert [plan["monthly_total"] for plan in plans] == sorted(plan["monthly_total"] for plan in plans)
            expect(mobile.locator(f'.dp-plan-summary a[href="#plans-{currency}"]')).to_be_visible()
        expect(mobile.locator('[data-plan="tencent-general-token-plan-lite"]')).to_contain_text("¥39")
        expect(mobile.locator('[data-plan="alibaba-token-plan-lite"]')).to_contain_text("$6")
        if args.screenshots:
            mobile.screenshot(path=args.screenshots / "deepseek-prices-zh-mobile.png", full_page=True)

        fallback = browser.new_page(java_script_enabled=False)
        fallback.goto(base, wait_until="domcontentloaded")
        expect(fallback.locator(f"#{leader}")).to_be_visible()
        expect(fallback.locator('table[data-plan-currency="USD"]')).to_be_visible()
        expect(fallback.locator('table[data-plan-currency="CNY"]')).to_be_visible()
        expect(fallback.locator(CONTROL)).to_be_hidden()
        browser.close()
    print("DeepSeek desktop, mobile, static rendering and pricing interactions passed.")


if __name__ == "__main__":
    main()
