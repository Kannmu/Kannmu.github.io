#!/usr/bin/env python3
"""Offline release QA for the built bilingual travel and culture tools.

From the repo root, after the GitHub Pages-compatible Astro build:
  python -B scripts/site/release/check-site.py "<temp>/china-life-qa/site"
  python -B scripts/tools/china-life-data/smoke.py --site "<temp>/china-life-qa/site" \
    --screenshots "<temp>/china-life-qa/screens"
Use --url http://127.0.0.1:4000 to reuse a server, or --tool ID to check one tool.
Requires Python Playwright and the system Chrome channel (no browser download).
"""

import argparse
from collections import Counter
from contextlib import contextmanager
from datetime import date, datetime, time, timedelta, timezone
from functools import partial
from html.parser import HTMLParser
from pathlib import Path
import json
import re
import runpy
from threading import Thread
from urllib.parse import unquote, urljoin, urlsplit
from xml.etree import ElementTree

from playwright.sync_api import Error, expect, sync_playwright


ORIGIN = "https://kannmu.com"
PUBLISHER = "ca-pub-7629675373716127"
TOOLS = {
    "china-holiday-planner": "years",
    "china-trip-weather": "cities",
    "china-photo-light": "days",
    "rmb-trip-fx": "currencies",
    "met-chinese-art": "objects",
}
LANGS = {"en": "", "zh-CN": "zh/"}
DIRECTORIES = {"en": ORIGIN + "/tools/", "zh-CN": ORIGIN + "/zh/tools/"}
PROFILES = [(1280, 900, "light"), (390, 844, "dark"), (320, 720, "light")]
OVERVIEW_TOOLS = {"china-trip-weather", "china-photo-light", "rmb-trip-fx"}


PREVIEW = runpy.run_path(str(Path(__file__).resolve().parents[2] / "site/preview/serve-site.py"))


class Handler(PREVIEW["SiteHandler"]):
    def log_message(self, *_):
        pass


@contextmanager
def serve(site):
    handler = partial(Handler, directory=str(site))
    with PREVIEW["SiteServer"](("127.0.0.1", 0), handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}"
        finally:
            server.shutdown()
            thread.join()


class Report:
    def __init__(self):
        self.counts = Counter()

    def run(self, label, check, *args):
        try:
            value = check(*args)
        except (AssertionError, Error, ValueError, TypeError, KeyError, ElementTree.ParseError) as error:
            self.counts["FAIL"] += 1
            print(f"FAIL {label}: {error}", flush=True)
            return None
        self.counts["PASS"] += 1
        print(f"PASS {label}", flush=True)
        return value

    def skip(self, label):
        self.counts["SKIP"] += 1
        print(f"SKIP {label}: prerequisite data unavailable", flush=True)


class Links(HTMLParser):
    def __init__(self, html, base):
        super().__init__()
        self.urls = set()
        self.base = base
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        href = dict(attrs).get("href")
        if tag == "a" and href:
            self.urls.add(urljoin(self.base, href))


def path_for(tool):
    return f"/tools/{tool}/"


def pages_for(tool):
    return {lang: ORIGIN + path_for(tool) + suffix for lang, suffix in LANGS.items()}


def same_origin(url, base):
    return urlsplit(url)[:2] == urlsplit(base)[:2]


def local_url(base, site_url):
    parts = urlsplit(site_url)
    assert same_origin(site_url, ORIGIN), f"Not same-site: {site_url}"
    return base + parts.path + ("?" + parts.query if parts.query else "")


def fetch(api, base, site_url, mime=None, head=False):
    url = local_url(base, site_url)
    # No redirects or external calls, including from a user-supplied preview.
    response = (api.head if head else api.get)(url, max_redirects=0)
    try:
        assert response.status == 200, f"HTTP {response.status}: {site_url}"
        if mime:
            assert response.headers.get("content-type", "").split(";")[0] == mime, (
                f"Unexpected MIME type for {site_url}: {response.headers.get('content-type')}"
            )
        if not head:
            return response.text()
    finally:
        response.dispose()


def inventory(api, base):
    catalog = json.loads(fetch(api, base, ORIGIN + "/tools/catalog.json", "application/json"))
    assert catalog["schema_version"] == 1 and catalog["default_language"] == "en"
    assert catalog["directories"] == DIRECTORIES, catalog["directories"]
    sitemap = ElementTree.fromstring(fetch(api, base, ORIGIN + "/sitemap.xml"))
    locs = [element.text for element in sitemap.findall(".//{*}loc")]
    assert locs and len(set(locs)) == len(locs), "Empty or duplicate sitemap entries"
    root_llms = fetch(api, base, ORIGIN + "/llms.txt", "text/plain")
    assert root_llms.lstrip().startswith("# "), "Root llms.txt is not a citation index"
    dir_links = {lang: Links(fetch(api, base, url, "text/html"), url).urls for lang, url in DIRECTORIES.items()}
    assert set(DIRECTORIES.values()) <= set(locs)
    return catalog["tools"], set(locs), root_llms, dir_links


def public_data(api, base, tool):
    tool_url = ORIGIN + path_for(tool)
    snapshot = json.loads(fetch(api, base, tool_url + "data.json", "application/json"))
    assert snapshot["id"] == tool and snapshot["schema_version"] == 1, "Wrong snapshot ID or version"
    date.fromisoformat(snapshot["as_of"])
    assert snapshot[TOOLS[tool]], "Missing useful records"
    assert snapshot["sources"] and all(
        source["name"].strip() and urlsplit(source["url"]).scheme == "https" and urlsplit(source["url"]).hostname
        for source in snapshot["sources"]
    ), "Missing provenance"
    if tool != "met-chinese-art":
        assert date.fromisoformat(snapshot["coverage_start"]) <= date.fromisoformat(snapshot["coverage_end"])
    else:
        for item in snapshot["objects"]:
            thumb = item["thumbnail"]["path"]
            assert re.fullmatch(r"thumbs/\d+-[a-f0-9]{64}\.jpg", thumb), f"Non-local thumbnail: {thumb}"
            fetch(api, base, tool_url + thumb, "image/jpeg", head=True)
    return snapshot


def discovery(api, base, tool, snapshot, index):
    catalog, locs, root_llms, dir_links = index
    pages = pages_for(tool)
    en, zh = pages.values()
    resources = {"data": en + "data.json", "context": en + "llms.txt"}
    if tool in OVERVIEW_TOOLS:
        resources["overview"] = en + "summary.json"
    entries = [item for item in catalog if item["id"] == tool]
    assert len(entries) == 1, f"Expected one catalog entry; got {len(entries)}"
    entry = entries[0]
    assert entry["url"] == en and entry["localized_urls"] == {"default": en, "zh-CN": zh}, entry
    assert entry["resources"] == resources, entry["resources"]
    assert all(entry["summary"].get(lang, "").strip() for lang in LANGS), "Missing bilingual catalog summaries"
    assert not locs.intersection(resources.values()), "Machine resources must not appear in the page sitemap"
    for lang, url in pages.items():
        assert url in locs and url in dir_links[lang], f"Page missing from sitemap or {lang} directory: {url}"
    for url in resources.values():
        assert f"]({url})" in root_llms, f"Missing link in /llms.txt: {url}"
    llms = fetch(api, base, resources["context"], "text/plain")
    assert llms.lstrip().startswith("# ") and "\n## " in llms and "{{" not in llms and "{%" not in llms, (
        "Citation guide lacks Markdown headings or contains unresolved Liquid"
    )
    for substance in (en, zh, resources["data"], snapshot["as_of"], *(item["url"] for item in snapshot["sources"])):
        assert substance in llms, f"Missing from tool citation guide: {substance}"


@contextmanager
def page_for(browser, base, lang, profile, *, javascript=True):
    width, height, scheme = profile
    context = browser.new_context(
        viewport={"width": width, "height": height}, color_scheme=scheme,
        is_mobile=width < 500, has_touch=width < 500,
        locale="en-US" if lang == "en" else "zh-CN", timezone_id="America/Los_Angeles",
        java_script_enabled=javascript, service_workers="block",
    )
    context.set_default_timeout(4000)
    issues = set()

    def block_external(route):
        url = urlsplit(route.request.url)
        if url.scheme == "https" and url.netloc == "pagead2.googlesyndication.com" and url.path == "/pagead/js/adsbygoogle.js":
            route.fulfill(content_type="text/javascript", body="")
            return
        issues.add(f"Blocked external request: {route.request.url}")
        route.abort()

    context.route(lambda url: not same_origin(url, base), block_external)
    page = context.new_page()
    page.on("pageerror", lambda error: issues.add(f"Uncaught JS: {error}"))
    page.on("console", lambda msg: issues.add(f"Console: {msg.text}") if msg.type == "error" else None)
    page.on("response", lambda res: issues.add(f"HTTP {res.status}: {res.url}") if res.status >= 400 else None)
    page.on("requestfailed", lambda req: issues.add(f"Request failed: {req.url} ({req.failure})")
            if req.failure != "net::ERR_ABORTED" else None)
    try:
        yield page
    except (AssertionError, Error, ValueError, TypeError, KeyError) as error:
        if issues:
            raise AssertionError(f"{error}\n" + "\n".join(sorted(issues))) from error
        raise
    else:
        assert not issues, "\n".join(sorted(issues))
    finally:
        context.close()


def open_page(page, url):
    response = page.goto(url, wait_until="load")
    assert response and response.status == 200 and same_origin(page.url, url) and urlsplit(page.url).path == urlsplit(url).path, (
        f"Navigation did not reach {url}: {page.url}"
    )
    expect(page.locator("main h1")).to_be_visible()


def values(page, selector, attribute):
    return page.locator(selector).evaluate_all("(nodes, attr) => nodes.map(node => node.getAttribute(attr))", attribute)


def links(page, selector, canonical):
    return {urljoin(canonical, href) for href in values(page, selector, "href") if href}


def datasets(node):
    if isinstance(node, dict):
        if node.get("@type") == "Dataset" or (isinstance(node.get("@type"), list) and "Dataset" in node["@type"]):
            yield node
        if "@graph" in node:
            yield from datasets(node["@graph"])
    elif isinstance(node, list):
        for child in node:
            yield from datasets(child)


def static_page(browser, api, base, tool, lang, snapshot, index, checked_assets):
    pages = pages_for(tool)
    canonical, english = pages[lang], pages["en"]
    json_url, llms_url = english + "data.json", english + "llms.txt"
    local = local_url(base, canonical)
    with page_for(browser, base, lang, PROFILES[1], javascript=False) as page:
        open_page(page, local)
        expect(page.locator("html")).to_have_attribute("lang", lang)
        expect(page.locator("head meta[name=description]")).to_have_attribute("content", re.compile(r"\S"))
        if lang == "zh-CN":
            expect(page.locator("main h1")).to_contain_text(re.compile(r"[\u3400-\u9fff]"))
        assert values(page, "head link[rel=canonical]", "href") == [canonical], "Non-self or duplicate canonical"
        alternates = page.locator("head link[rel=alternate][hreflang]").evaluate_all(
            "nodes => nodes.map(node => [node.hreflang, node.getAttribute('href')])"
        )
        assert len(alternates) == 3 and dict(alternates) == {**pages, "x-default": english}, alternates
        expected_json = {json_url}
        if tool in OVERVIEW_TOOLS:
            expected_json.add(english + "summary.json")
        for mime, expected_urls in (("text/plain", {llms_url}), ("application/json", expected_json)):
            actual = values(page, f'head link[rel=alternate][type="{mime}"]', "href")
            assert len(actual) == len(expected_urls) and set(actual) == expected_urls, (mime, actual, expected_urls)
        assert values(page, "meta[name=google-adsense-account]", "content") == [PUBLISHER], "AdSense publisher not recognized"
        expect(page.locator('ins.adsbygoogle, [data-ad-slot]')).to_have_count(0)
        anchors = links(page, "a[href]", canonical)
        other = pages["zh-CN" if lang == "en" else "en"]
        assert {DIRECTORIES[lang], other, json_url, llms_url} <= anchors, "Missing static directory, locale or machine link"
        related = links(page, ".life-related a[href]", canonical)
        assert related and canonical not in related and all(same_origin(url, ORIGIN) for url in related), "Invalid static related links"
        assert all(url.endswith("/zh/") == (lang == "zh-CN") for url in related), f"Wrong-language related links: {related}"
        if index:
            assert related <= index[1] & index[3][lang], f"Related link missing from sitemap or locale directory: {related}"
        for url in related:
            if url not in checked_assets:
                fetch(api, base, url, "text/html", head=True)
                checked_assets.add(url)
        sources = {source["url"] for source in snapshot["sources"]}
        assert sources <= links(page, ".life-sources a[href]", canonical), "Static source links do not match the snapshot"
        page.locator(".life-sources > summary").click()
        expect(page.locator(f'.life-sources time[datetime="{snapshot["as_of"]}"]')).to_be_visible()
        structured = [item for text in page.locator('script[type="application/ld+json"]').all_text_contents()
                      for item in datasets(json.loads(text))]
        assert len(structured) == 1, f"Expected one Dataset, found {len(structured)}"
        dataset = structured[0]
        assert dataset["url"] == canonical and dataset["inLanguage"] == lang, f"Dataset is not localized: {dataset}"
        assert dataset["name"].strip() and dataset["description"].strip(), "Unnamed Dataset"
        downloads = dataset["distribution"]
        assert downloads == {"@type": "DataDownload", "encodingFormat": "application/json", "contentUrl": json_url}, downloads
        assert set(dataset["isBasedOn"]) == sources, "Dataset provenance does not match the public snapshot"
        if "coverage_start" in snapshot and "coverage_end" in snapshot:
            start, end = snapshot["coverage_start"], snapshot["coverage_end"]
            assert dataset.get("temporalCoverage") == (start if start == end else f"{start}/{end}"), "Dataset coverage differs"
        assets = links(page, 'head link[rel="stylesheet"], head link[rel="icon"], svg use[href]', canonical)
        assets.update(urljoin(canonical, src) for src in values(page, "script[src]", "src") if src)
        for url in assets - checked_assets:
            if same_origin(url, ORIGIN):
                fetch(api, base, url, head=True)
                checked_assets.add(url)
        STATIC[tool](page, snapshot, lang)


def layout(page, profile):
    width, _, scheme = profile
    sizes = page.evaluate("""() => ({
        width: window.innerWidth, viewport: document.documentElement.clientWidth,
        html: document.documentElement.scrollWidth, body: document.body.scrollWidth,
        bg: getComputedStyle(document.body).backgroundColor,
        dark: matchMedia('(prefers-color-scheme: dark)').matches
    })""")
    assert sizes["width"] == width and sizes["html"] <= sizes["viewport"] and sizes["body"] <= width, (
        f"Horizontal overflow at {width}px: {sizes}"
    )
    rgb = [int(channel) for channel in re.findall(r"\d+", sizes["bg"])[:3]]
    assert len(rgb) == 3 and sizes["dark"] == (scheme == "dark"), f"Color scheme not set: {sizes}"
    luminance = sum(component * weight for component, weight in zip(rgb, (0.2126, 0.7152, 0.0722)))
    assert (luminance < 110 if scheme == "dark" else luminance > 135), f"Wrong background for {scheme}: {sizes['bg']}"


def viewport_page(browser, base, tool, lang, profile, screens):
    with page_for(browser, base, lang, profile) as page:
        open_page(page, base + path_for(tool) + LANGS[lang])
        layout(page, profile)
        if screens and profile == PROFILES[1] and lang == "zh-CN":
            page.screenshot(path=screens / f"{tool}-zh-390-dark.png", animations="disabled")


def visible_text(page, selector):
    node = page.locator(selector)
    expect(node).to_be_visible()
    text = node.inner_text().strip()
    assert text, f"No visible answer in {selector}"
    return text


def weather_result(page, snapshot, lang, month, city_ids):
    cities = {city["id"]: city for city in snapshot["cities"]}
    cards = page.locator("[data-ctw-card]")
    assert cards.count() == len(city_ids), "Missing weather comparison cards"
    for index, city_id in enumerate(city_ids):
        city = cities[city_id]
        card = cards.nth(index)
        expect(card.locator("[data-ctw-name]")).to_have_text(city["name_en" if lang == "en" else "name_zh"])
        for metric in ("high_c", "low_c", "rain_days"):
            value = card.locator(f'[data-ctw-value="{metric}"]')
            expect(value).to_be_visible()
            assert float(value.inner_text()) == city["months"][month - 1][metric], f"Wrong {city_id}/{month}/{metric}"
    month_label = page.locator(f'#ctw-month option[value="{month}"]').inner_text()
    expect(page.locator("#ctw-result-heading")).to_have_text(month_label)
    expect(page.locator("tbody [data-ctw-city]")).to_have_count(len(cities))


def weather_static(page, snapshot, lang):
    default = snapshot["default_comparison"]
    weather_result(page, snapshot, lang, default["month"], default["cities"])
    row = page.locator(f'tbody [data-ctw-city="{default["cities"][0]}"]')
    expect(row).to_be_visible()
    assert all(text.strip() for text in row.locator("td").all_inner_texts()), "Empty static weather rankings"


def weather_live(page, snapshot, lang):
    weather_static(page, snapshot, lang)
    month = snapshot["default_comparison"]["month"] % 12 + 1
    city_a, city_b = snapshot["default_comparison"]["cities"]
    alternate = next(city["id"] for city in snapshot["cities"] if city["id"] not in (city_a, city_b))
    page.locator("#ctw-month").select_option(str(month))
    page.locator("#ctw-city-1").select_option(alternate)
    weather_result(page, snapshot, lang, month, [alternate, city_b])
    page.locator("#ctw-sort").select_option("rain_days:asc")
    rain = page.locator('tbody [data-ctw-value="rain_days"]').all_text_contents()
    assert list(map(float, rain)) == sorted(map(float, rain)), "Rain-day sort is not ascending"
    expect(page.locator('[data-ctw-col="rain_days"]')).to_have_attribute("aria-sort", "ascending")


def holiday_plan(card, plan, lang):
    expect(card).to_be_visible()
    expect(card.locator("[data-chp-name]")).to_have_text(plan["name_en" if lang == "en" else "name_zh"])
    for endpoint in ("start", "end"):
        expect(card.locator(f"[data-chp-{endpoint}]")).to_have_attribute("datetime", plan[endpoint])
    expect(card.locator("[data-chp-total]")).to_have_text(str(plan["total_days"]))
    expect(card.locator("[data-chp-days] li")).to_have_count(plan["total_days"])
    for selector, expected in (("[data-chp-leave] time", plan["leave_dates"]),
                               ('[data-makeup="inside"] time', plan["make_up_leave_dates"]),
                               ('[data-makeup="outside"] time', plan["nearby_make_up_dates"])):
        dates = card.locator(selector).evaluate_all("nodes => nodes.map(node => node.dateTime)")
        assert dates == expected, f"Wrong plan dates under {selector}: {dates}"


def holiday_static(page, snapshot, lang):
    expect(page.locator("[data-chp-results-year]")).to_have_text(str(snapshot["default_year"]))
    expect(page.locator(".chp-plan")).to_have_count(len(snapshot["featured"]))
    for i, plan in enumerate(snapshot["featured"]):
        holiday_plan(page.locator(".chp-plan").nth(i), plan, lang)


def holiday_live(page, snapshot, lang):
    holiday_static(page, snapshot, lang)
    form = page.locator("[data-chp-controls]")
    expect(form).to_be_visible()
    first = page.locator(".chp-plan").first
    starts = values(page, ".chp-plan [data-chp-start]", "datetime")
    form.locator('label:has(input[name=leave][value="0"])').click()
    expect(form.locator('input[name=leave][value="0"]')).to_be_checked()
    expect(first).to_be_visible()
    expect(page.locator(".chp-plan [data-chp-leave] time")).to_have_count(0)
    assert starts != values(page, ".chp-plan [data-chp-start]", "datetime"), "Zero leave did not change the breaks"
    previous = snapshot["years"][-2]
    form.locator("[data-chp-year]").select_option(str(previous["year"]))
    expect(page.locator("[data-chp-results-year]")).to_have_text(str(previous["year"]))
    expect(page.locator("[data-chp-notice]")).to_have_attribute("href", previous["official_url"])
    expect(first).to_be_visible()

    plan = snapshot["featured"][0]
    url = page.url.split("?")[0]
    open_page(page, f"{url}?year={snapshot['default_year']}&leave={snapshot['featured_budget']}"
                    f"&start={plan['start']}&end={plan['end']}")
    expect(first.locator("[data-chp-shared]")).to_be_visible()
    holiday_plan(first, plan, lang)


def holiday_bad(page, snapshot, lang):
    holiday_static(page, snapshot, lang)
    expect(page.locator("[data-chp-status]")).to_be_visible()
    missing_year = snapshot["default_year"] + 1
    open_page(page, page.url.split("?")[0] + f"?year={missing_year}")
    expect(page.locator(".chp-plan")).to_have_count(0)
    expect(page.locator("[data-chp-status]")).to_contain_text(str(missing_year))


def photo_result(page, snapshot, lang, city_id, day):
    city = next(city for city in snapshot["cities"] if city["id"] == city_id)
    item = snapshot["days"][day][city_id]
    expect(page.locator('[data-val="city"]')).to_have_text(city["en" if lang == "en" else "zh"])
    expect(page.locator('[data-val="plan-date"]')).to_have_text(day)
    for event in ("sunrise", "sunset"):
        value = page.locator(f'[data-val="{event}"]')
        expect(value).to_be_visible()
        expect(value).to_have_text(item[event]["time"])
        expect(value).to_have_attribute("datetime", f"{day}T{item[event]['time']}:00+08:00")
    expect(page.locator('[data-val="evening-gold"]')).to_have_text("\u2013".join(item["golden"]["evening"]))
    expect(page.locator('[data-val="evening-blue"]')).to_have_text("\u2013".join(item["blue"]["evening"]))


def photo_static(page, snapshot, lang):
    expect(page.locator("[data-example]")).to_be_visible()
    photo_result(page, snapshot, lang, "beijing", snapshot["as_of"])
    expect(page.locator(".photo-table tbody tr")).to_have_count(len(snapshot["cities"]))
    expect(page.locator(".photo-table tbody tr:first-child time")).to_be_visible()


def photo_clock(page, snapshot):
    # The Asia/Shanghai date here differs from the browser's Los Angeles date.
    day = date.fromisoformat(snapshot["dates"][1])
    page.clock.set_fixed_time(datetime.combine(day, time(0, 30), timezone(timedelta(hours=8))))


def photo_default(page, snapshot, lang):
    expect(page.locator("[data-example]")).to_be_hidden()
    expect(page.locator("#photo-city")).to_have_value("beijing")
    expect(page.locator("#photo-date")).to_have_value(snapshot["dates"][1])
    photo_result(page, snapshot, lang, "beijing", snapshot["dates"][1])


def photo_live(page, snapshot, lang):
    photo_default(page, snapshot, lang)
    city = "urumqi"
    page.locator("#photo-city").select_option(city)
    photo_result(page, snapshot, lang, city, snapshot["dates"][1])
    day = snapshot["dates"][-1]
    page.locator("#photo-date").fill(day)
    photo_result(page, snapshot, lang, city, day)
    slider = page.locator("#photo-time")
    slider.press("Home")
    expect(slider).to_have_value("0")
    expect(page.locator('[data-val="position"]')).to_contain_text("00:00")
    expect(slider).to_have_attribute("aria-valuetext", re.compile(r"^00:00"))


def fx_static(page, snapshot, _lang):
    quick = page.locator("#fx-quick-facts")
    expect(quick).to_be_visible()
    expect(page.locator("#fx-samples tbody tr")).to_have_count(len(snapshot["currencies"]))
    for row in snapshot["currencies"]:
        code, meal = row["code"], row["sample"]["meal"]
        example = f"{meal['local']} {code} \u2248 {meal['cny']} CNY"
        if code in ("JPY", "USD"):
            expect(quick).to_contain_text(example)
        sample = page.locator("#fx-samples tbody tr").filter(has=page.locator("th", has_text=re.compile(rf"^{code}\b")))
        expect(sample).to_be_visible()
        expect(sample).to_contain_text(example)


def fx_result(page, snapshot, code, amount, mode, days):
    currency = next(row for row in snapshot["currencies"] if row["code"] == code)
    for field, expected in (("currency", code), ("amount", amount), ("mode", mode), ("days", days)):
        expect(page.locator(f"#fx-{field}")).to_have_value(str(expected))
    output, key = ("CNY", "cny_per_unit") if mode == "to-cny" else (code, "units_per_cny")
    window = currency["windows"][days]
    result = visible_text(page, "#fx-result")
    range_text = visible_text(page, "#fx-range")
    for text, expected in ((result, [amount * currency["rate"][key]]),
                           (range_text, [amount * window[f"min_{key}"], amount * window[f"max_{key}"]])):
        amounts = [float(number.replace(",", "")) for number in re.findall(r"\d[\d,]*(?:\.\d+)?", text)]
        assert text.endswith(output) and len(amounts) == len(expected), text
        assert all(abs(found - wanted) <= 0.00500001 for found, wanted in zip(amounts, expected)), (text, expected)
    window_info = snapshot["windows"][days]
    date_range = page.evaluate("""([start, end]) => {
        const format = new Intl.DateTimeFormat(document.documentElement.lang, {dateStyle: 'medium', timeZone: 'UTC'});
        const first = new Date(start), last = new Date(end);
        return format.formatRange?.(first, last) ?? `${format.format(first)} – ${format.format(last)}`;
    }""", [window_info["start"], window_info["end"]])
    summary = visible_text(page, "#fx-window")
    assert summary.startswith(date_range) and str(window_info["observation_count"]) in summary[len(date_range):], summary


def fx_default(page, snapshot, _lang):
    first = snapshot["currencies"][0]
    fx_result(page, snapshot, first["code"], first["sample"]["meal"]["local"], "to-cny", "30")


def fx_live(page, snapshot, lang):
    fx_default(page, snapshot, lang)
    page.locator("#fx-currency").select_option("KRW")
    amount = page.locator("#fx-amount")
    amount.fill("10000")
    fx_result(page, snapshot, "KRW", 10000, "to-cny", "30")
    page.locator("#fx-days").select_option("90")
    fx_result(page, snapshot, "KRW", 10000, "to-cny", "90")
    page.locator("#fx-mode").select_option("from-cny")
    amount.fill("1000")
    fx_result(page, snapshot, "KRW", 1000, "from-cny", "90")
    amount.fill("0")
    fx_result(page, snapshot, "KRW", 0, "from-cny", "90")
    amount.fill(str(snapshot["input_bounds"]["max"] + 1))
    expect(page.locator("#fx-error")).to_be_visible()
    expect(page.locator("#fx-readout")).to_be_hidden()
    expect(page.locator("#fx-copy")).to_be_disabled()
    page.locator('[data-fx-sample="hotel"]').click()
    alternate = next(row for row in snapshot["currencies"] if row["code"] == "KRW")
    fx_result(page, snapshot, "KRW", alternate["sample"]["hotel"]["local"], "to-cny", "90")
    expect(page.locator("#fx-share")).to_have_attribute("href", page.url)


MET_CARD = "[data-met-gallery] [data-met-object]:visible"


def met_result(page, snapshot, lang, material="", period=""):
    cards = page.locator(MET_CARD)
    expected = [item for item in snapshot["objects"] if (not material or item["material_id"] == material)
                and (not period or item["period_id"] == period)]
    expect(cards).to_have_count(len(expected))
    assert values(page, MET_CARD, "data-met-object") == [str(item["object_id"]) for item in expected]
    counter = visible_text(page, "[data-met-count]")
    assert list(map(int, re.findall(r"\d+", counter))) == [len(expected), len(snapshot["objects"])], counter
    if not expected:
        expect(page.locator("[data-met-empty]")).to_be_visible()
        return
    item = expected[0]
    first = cards.first
    title = item["title" if lang == "en" else "title_zh"]
    expect(first.locator("h3")).to_have_text(title)
    expect(first).to_contain_text(item["accession_number"])
    expect(first.locator(".met-detail")).to_have_attribute("href", item["object_url"])
    image = first.locator("img")
    expect(image).to_have_attribute("src", path_for("met-chinese-art") + item["thumbnail"]["path"])
    expect(image).to_have_attribute("alt", title)
    image.scroll_into_view_if_needed()
    assert image.evaluate("image => image.decode().then(() => image.naturalWidth)") > 0, "Broken Met thumbnail"


def met_live(page, snapshot, lang):
    met_result(page, snapshot, lang)
    material, period = page.locator("[data-met-material]"), page.locator("[data-met-period]")
    material.select_option("pottery")
    met_result(page, snapshot, lang, material="pottery")
    period.select_option("division-tang")
    met_result(page, snapshot, lang, "pottery", "division-tang")
    material.select_option("glass")
    period.select_option("neolithic")
    met_result(page, snapshot, lang, "glass", "neolithic")
    page.locator("[data-met-reset]").click()
    expect(material).to_have_value("")
    expect(period).to_have_value("")
    met_result(page, snapshot, lang)
    open_page(page, page.url.split("?")[0] + "?material=pottery&period=division-tang")
    met_result(page, snapshot, lang, "pottery", "division-tang")


def met_bad(page, snapshot, lang):
    expect(page.locator("[data-met-material]")).to_have_value("")
    expect(page.locator("[data-met-period]")).to_have_value("")
    met_result(page, snapshot, lang)


def live_page(browser, base, tool, lang, snapshot):
    target = base + path_for(tool)
    url = target + LANGS[lang]
    opposite = "zh-CN" if lang == "en" else "en"
    with page_for(browser, base, lang, PROFILES[0]) as page:
        if tool == "china-photo-light":
            photo_clock(page, snapshot)
        open_page(page, url)
        LIVE[tool](page, snapshot, lang)
        query = urlsplit(page.url).query
        page.locator("[data-tool-language]").click()
        page.wait_for_url(re.compile(re.escape(target + LANGS[opposite]) + r"(?:\?.*)?$"), wait_until="load")
        expect(page.locator("html")).to_have_attribute("lang", opposite)
        if tool != "china-trip-weather":
            assert query and urlsplit(page.url).query == query, "Language switch lost the current plan or filter"


def bad_page(browser, base, tool, lang, snapshot):
    url = base + path_for(tool) + LANGS[lang]
    query, check = BAD[tool]
    with page_for(browser, base, lang, PROFILES[0]) as page:
        if tool == "china-photo-light":
            photo_clock(page, snapshot)
        response = page.goto(url + query, wait_until="load")
        assert response and response.status == 200 and urlsplit(page.url).path == urlsplit(url).path
        check(page, snapshot, lang)


STATIC = {
    "china-holiday-planner": holiday_static,
    "china-trip-weather": weather_static,
    "china-photo-light": photo_static,
    "rmb-trip-fx": fx_static,
    "met-chinese-art": met_result,
}
LIVE = {
    "china-holiday-planner": holiday_live,
    "china-trip-weather": weather_live,
    "china-photo-light": photo_live,
    "rmb-trip-fx": fx_live,
    "met-chinese-art": met_live,
}
BAD = {
    "china-holiday-planner": ("?year=wrong&leave=9&start=invalid&end=invalid", holiday_bad),
    "china-trip-weather": ("?month=99&city=invalid", weather_static),
    "china-photo-light": ("?city=invalid&date=2027-02-31", photo_default),
    "rmb-trip-fx": ("?currency=INVALID&amount=-1&mode=bad&days=999", fx_default),
    "met-chinese-art": ("?material=invalid&period=invalid", met_bad),
}


def verify(runtime, base, args):
    report = Report()
    print(f"Testing {base} with same-origin-only Chrome", flush=True)
    api = runtime.request.new_context(timeout=4000)
    browser = runtime.chromium.launch(channel="chrome", args=["--disable-background-networking"])
    try:
        index = report.run("shared sitemap / catalog / root llms / directories", inventory, api, base)
        assets = set()
        for tool in args.tool or TOOLS:
            snapshot = report.run(f"{tool} public data and referenced thumbnails", public_data, api, base, tool)
            if index and snapshot:
                report.run(f"{tool} site and machine discovery", discovery, api, base, tool, snapshot, index)
            else:
                report.skip(f"{tool} site and machine discovery")
            for lang in LANGS:
                label = f"{tool} {lang}"
                for profile in PROFILES:
                    report.run(f"{label} {profile[0]}px {profile[2]}", viewport_page,
                               browser, base, tool, lang, profile, args.screenshots)
                if not snapshot or tool not in STATIC:
                    for case in ("static + no JS", "controls + language switch", "bad params"):
                        report.skip(f"{label} {case}")
                    continue
                report.run(f"{label} static + no JS", static_page, browser, api, base, tool, lang, snapshot, index, assets)
                report.run(f"{label} controls + language switch", live_page, browser, base, tool, lang, snapshot)
                report.run(f"{label} bad params", bad_page, browser, base, tool, lang, snapshot)
    finally:
        browser.close()
        api.dispose()
    print(f"Result: {report.counts['PASS']} passed / {report.counts['FAIL']} failed / {report.counts['SKIP']} skipped.")
    return int(bool(report.counts['FAIL'] or report.counts['SKIP']))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    target = parser.add_mutually_exclusive_group(required=True)
    target.add_argument("--site", type=Path, help="Built Astro directory; served on an ephemeral loopback port")
    target.add_argument("--url", help="Use the origin of an already-running preview server")
    parser.add_argument("--screenshots", type=Path, help="Output directory for the five dark-mode mobile views")
    parser.add_argument("--tool", action="append", choices=tuple(TOOLS), help="Run selected tools only; repeatable")
    args = parser.parse_args()
    if args.site:
        args.site = args.site.resolve()
        if not args.site.is_dir():
            parser.error(f"Not a built site directory: {args.site}")
    else:
        args.url = args.url.rstrip("/")
        parts = urlsplit(args.url)
        if parts.scheme not in ("http", "https") or not parts.hostname or parts.path or parts.query or parts.fragment or parts.username or parts.password:
            parser.error("--url must be an HTTP(S) origin without path, credentials, query, or fragment")
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as runtime:
        if args.site:
            with serve(args.site) as base:
                return verify(runtime, base, args)
        return verify(runtime, args.url, args)


if __name__ == "__main__":
    raise SystemExit(main())
