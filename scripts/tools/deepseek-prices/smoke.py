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
        # Availability varies by daily snapshot. Exercise every published
        # platform, including the absence of providers that are no longer listed.
        offers = snapshot["api_offers"]
        platforms = {row["source"] for row in offers}
        source = fields.locator('[name="source"]')
        assert set(source.locator('option').evaluate_all("rows => rows.map(row => row.value)")) == platforms | {""}
        for platform in sorted(platforms):
            source.select_option(platform)
            live = [row for row in offers if row["source"] == platform and row["mode"] == "live" and row["currency"] == "USD"]
            if len(live) > 7:
                browse.click()
            expect(visible).to_have_count(len(live))
            assert set(visible.evaluate_all("rows => rows.map(row => row.id)")) == {row["id"] for row in live}

        # Choose a USD source with a known cache rate, no batch mode, and
        # independently calculate both pricing periods from the public data.
        candidates = [key for key in sorted(platforms)
                      if all(row["mode"] == "live" and row["currency"] == "USD"
                             and row.get("schedule") != "range" and row["rates"].get("cachedInput") is not None
                             for row in offers if row["source"] == key)]
        assert candidates
        provider = "together" if "together" in candidates else candidates[0]
        source.select_option(provider)
        rates = [row for row in offers if row["source"] == provider]
        def check_price(peak=False, cached=False):
            prices = [row.get("peakRates", row["rates"]) if peak else row["rates"] for row in rates]
            best = min(price["cachedInput" if cached else "input"] + .25 * price["output"] for price in prices)
            expect(en.locator("[data-best-price]")).to_have_text("$" + f"{best:,.9f}".rstrip("0").rstrip("."))
        check_price()
        fields.locator('[name="period"]').select_option("peak")
        check_price(peak=True)
        fields.locator('[name="cached"]').fill("100")
        check_price(peak=True, cached=True)
        fields.locator('[name="currency"]').select_option("CNY")
        expect(en.locator("[data-best-price]")).to_have_text("—")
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
        source.select_option(provider)
        expect(visible).to_have_count(min(len(rates), 7))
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
