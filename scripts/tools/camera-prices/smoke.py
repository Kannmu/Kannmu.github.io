"""Playwright checks for the built camera tool: python smoke.py http://127.0.0.1:4179 [screenshot-directory]."""

import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4000").rstrip("/")
screens = Path(sys.argv[2]) if len(sys.argv) > 2 else None
page_url = f"{base}/tools/camera-prices/"


def same_origin_only(route):
    (route.continue_ if urlsplit(route.request.url).netloc == urlsplit(base).netloc else route.abort)()


def ready(page):
    expect(page.locator("[data-market='us-sold']")).to_be_visible()


def verify_chart(page):
    page.locator("[data-chart-wrap]").scroll_into_view_if_needed()
    chart = page.locator("canvas[data-chart]")
    expect(chart).to_be_visible()
    assert chart.evaluate("""canvas => {
      const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      return pixels.some((alpha, index) => index % 4 === 3 && alpha > 30);
    }"""), "Chart canvas is blank"


with sync_playwright() as runtime:
    browser = runtime.chromium.launch(channel=os.environ.get("PLAYWRIGHT_CHANNEL", "msedge" if os.name == "nt" else None))
    desktop = browser.new_context(viewport={"width": 1440, "height": 940}, color_scheme="light", accept_downloads=True)
    desktop.route("**/*", same_origin_only)
    data = desktop.request.get(page_url + "market.json").json()
    benchmark = data["models"]["fujifilm-x100vi"]["us-sold"][-1]
    assert data["markets"]["cn-archive"]["kind"] == "archived-asking-mean"
    assert data["markets"]["us-sold"]["currency"] == "USD"
    assert data["sourceInfo"][benchmark["source"]]["url"] == "https://www.soldcomps.io"
    catalog = desktop.request.get(page_url + "catalog.json").json()
    assert any(model["id"] == "ricoh-gr-iii" for brand in catalog["brands"] for model in brand["models"])
    assert "/tools/camera-prices/market.json" in desktop.request.get(base + "/llms.txt").text()
    article = desktop.request.get(base + "/zh/2024/09/06/Camera-Market/")
    assert article.ok and "/tools/camera-prices/zh/" in article.text()
    now = datetime.fromisoformat(benchmark["date"]).replace(tzinfo=timezone.utc) + timedelta(days=8)
    page = desktop.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.clock.set_fixed_time(now)
    page.goto(page_url)
    ready(page)
    expect(page.locator("h1")).to_have_text("Used Camera Prices")
    expect(page.locator("#cp-model-name")).to_have_text("Fujifilm X100VI")
    expect(page.locator("link[hreflang='zh-CN'][rel='alternate']")).to_have_count(1)
    datasets = page.locator("link[rel='alternate'][type='application/json']")
    expect(datasets).to_have_count(2)
    expect(page.locator("link[rel='alternate'][href$='/tools/camera-prices/market.json']")).to_have_count(1)
    expect(page.locator("link[rel='alternate'][href$='/tools/camera-prices/summary.json']")).to_have_count(1)
    active_option = page.locator("[role='option'][aria-selected='true']")
    active_option.focus()
    active_option.press("ArrowDown")
    expect(page.locator("[role='option']:focus")).to_have_attribute("data-model", "ricoh-gr-iii")
    expect(page.locator("[data-provenance] a")).to_have_text("Sold data by SoldComps.io")
    verify_chart(page)
    if screens:
        screens.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(screens / "camera-prices-desktop.png"))
    quote = page.locator("#cp-quote")
    for price, verdict in [(benchmark["low"] - 10, "below"), (benchmark["low"], "within"), (benchmark["high"] + 10, "above")]:
        quote.fill(str(price))
        expect(page.locator("[data-verdict]")).to_have_attribute("data-tone", verdict)
    page.locator("[data-days='90']").click()
    page.locator("[data-history-table] summary").click()
    expect(page.locator("[data-history-table] tbody tr").first).to_be_visible()
    with page.expect_download() as download:
        page.locator("[data-csv]").click()
    assert download.value.suggested_filename == "fujifilm-x100vi-us-sold.csv"
    page.locator("#cp-search").fill("理光 GR3")
    page.locator("[data-model='ricoh-gr-iii']").click()
    expect(page.locator("#cp-model-name")).to_have_text("Ricoh GR III")
    expect(page.locator("[data-quote-field]")).to_be_hidden()
    page.locator("[data-tool-language]").click()
    ready(page)
    expect(page.locator("h1")).to_have_text("二手相机价格查询")
    expect(page.locator("#cp-model-name")).to_have_text("理光 GR III")
    expect(page.locator("[data-market='us-sold']")).to_have_attribute("aria-pressed", "true")
    page.locator("[data-market='cn-sold']").click()
    if data["sources"]["xianyu"]["status"] == "unconfigured":
        expect(page.locator("[data-provenance]")).to_contain_text("当前闲鱼授权数据未接入")
    expect(page.locator("[data-currency]")).to_have_text("CNY")
    assert not errors, errors

    mobile = browser.new_context(viewport={"width": 390, "height": 844}, color_scheme="dark", is_mobile=True, has_touch=True)
    mobile.route("**/*", same_origin_only)
    phone = mobile.new_page()
    phone.on("pageerror", lambda error: errors.append(str(error)))
    phone.goto(page_url + "zh/?market=cn-archive&model=fujifilm-x-t30")
    ready(phone)
    expect(phone.locator("#cp-model-name")).to_have_text("富士 X-T30")
    expect(phone.locator("[data-chart-note]")).to_contain_text("日期未知")
    expect(phone.locator("[data-quote-field]")).to_be_hidden()
    verify_chart(phone)
    assert phone.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "Mobile document overflows"
    if screens:
        phone.screenshot(path=str(screens / "camera-prices-mobile.png"), full_page=True)
    browser.close()
    assert not errors, errors

print("Camera tool browser checks passed: English, Chinese, quote, filters, export, chart pixels and mobile layout.")
