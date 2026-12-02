#!/usr/bin/env python3
"""Exercise the published Undercover tool in Chromium."""

import argparse
import csv
import io
import json
from collections import Counter
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


PATH = "/tools/undercover-pair-lab/"


def go(page, base, path):
    response = page.goto(base + path, wait_until="domcontentloaded")
    assert response and response.ok, path


def no_overflow(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")


def save(page, directory, name):
    if directory:
        directory.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=directory / name, full_page=True)


def download(page, button):
    with page.expect_download() as pending:
        page.locator(button).click()
    return pending.value.path().read_bytes()


def check_catalog(page, base):
    for directory in ("tools", "games"):
        for prefix, localized in (("/", ""), ("/zh/", "zh/")):
            go(page, base, f"{prefix}{directory}/")
            card = page.locator(f"#{directory.removesuffix('s')}-undercover-pair-lab a.toolbox-open")
            expect(card).to_have_attribute("href", PATH + localized)
        response = page.request.get(base + f"/{directory}/catalog.json")
        assert response.ok
        entry = next(item for item in response.json()[directory] if item["id"] == "undercover-pair-lab")
        assert entry["localized_urls"]["zh-CN"].endswith(PATH + "zh/")


def check_game(page, base, screenshots):
    go(page, base, PATH)
    expect(page.locator("#upl-play button[type=submit]")).to_be_enabled()
    expect(page.get_by_role("heading", level=1)).to_have_text("Undercover Pair Lab")
    no_overflow(page)
    save(page, screenshots, "undercover-desktop.png")
    page.locator("#upl-players").fill("4")
    expect(page.locator("#upl-undercovers option")).to_have_count(1)
    page.get_by_role("button", name="Deal words").click()
    stage = page.locator("#upl-stage")
    secret = stage.locator(".upl-secret")
    expect(page.locator("[data-upl-mode]")).to_be_hidden()
    seen = []
    for seat in range(1, 5):
        expect(stage.get_by_role("heading")).to_have_text(f"Pass to Player {seat}")
        expect(secret).to_have_count(0)
        page.get_by_role("button", name="Show my word").click()
        expect(secret).to_have_count(1)
        expect(secret).to_be_focused()
        seen.append(secret.inner_text())
        if seat == 1:
            page.evaluate("window.dispatchEvent(new Event('pagehide'))")
            expect(secret).to_have_count(0)
            expect(stage.get_by_role("heading")).to_have_text("Pass to Player 1")
            page.get_by_role("button", name="Show my word").click()
            expect(secret).to_have_text(seen[0])
        page.get_by_role("button", name="Hide and pass" if seat < 4 else "Hide and start clues").click()
        expect(secret).to_have_count(0)
    expect(stage.get_by_role("heading")).to_have_text("Give clues, then vote")
    assert sorted(Counter(seen).values()) == [1, 3]
    civilian = next(index for index, word in enumerate(seen) if seen.count(word) == 3)
    undercover = next(index for index, word in enumerate(seen) if seen.count(word) == 1)
    for vote in (civilian, undercover):
        stage.locator(f'label[for="upl-vote-{vote}"]').click()
        stage.get_by_role("button", name="Record vote").click()
        expect(stage.locator(f"#upl-vote-{vote}")).to_have_count(0)
    expect(stage.get_by_role("heading")).to_have_text("Civilians win")
    assert stage.locator(".upl-result-words dd").all_inner_texts() == [seen[civilian], seen[undercover]]
    stage.get_by_role("button", name="Next round").click()
    stage.get_by_role("button", name="Show my word").click()
    assert secret.inner_text() not in seen, "Word reused within a live session"
    stage.get_by_role("button", name="Quit round").click()
    expect(secret).to_have_count(0)
    expect(page.get_by_role("button", name="Deal words")).to_be_focused()


def check_export(page, base, screenshots, zh=False):
    go(page, base, PATH + ("zh/" if zh else ""))
    expect(page.locator("html")).to_have_attribute("lang", "zh-CN" if zh else "en")
    expect(page.locator("#upl-play button[type=submit]")).to_be_enabled()
    if zh:
        no_overflow(page)
        save(page, screenshots, "undercover-mobile-zh.png")
        page.locator('label[for="upl-mode-deck"]').tap()
    else:
        page.locator("#upl-mode-play").press("ArrowRight")
    expect(page.locator("#upl-deck")).to_be_visible()
    page.locator("#upl-deck-category").select_option("food")
    page.locator("#upl-deck-difficulty").select_option("easy")
    page.locator("#upl-rounds").fill("3")
    page.locator("#upl-seed").fill("bad seed!")
    build = page.locator("#upl-deck button[type=submit]")
    build.click()
    expect(page.locator("#upl-seed")).to_have_attribute("aria-invalid", "true")
    expect(page.locator("#upl-downloads")).to_be_hidden()
    page.locator("#upl-seed").fill("ci-food-3")
    build.click()
    expect(page.locator("#upl-pairs > li")).to_have_count(3)
    summary = page.locator("#upl-pairs summary").first
    summary.press("Enter")
    expect(page.locator("#upl-pairs details .upl-clues").first).to_be_visible()
    no_overflow(page)
    save(page, screenshots, "undercover-deck-zh.png" if zh else "undercover-deck.png")
    json_bytes = download(page, "#upl-json")
    deck = json.loads(json_bytes)
    assert deck["type"] == "undercover-deck" and deck["seed"] == "ci-food-3"
    assert deck["filters"] == {"category": "food", "difficulty": "easy"}
    for lang in ("en", "zh-CN"):
        assert len({word for pair in deck["pairs"] for word in pair["words"][lang]}) == 6
    csv_bytes = download(page, "#upl-csv")
    rows = list(csv.DictReader(io.StringIO(csv_bytes.decode("utf-8-sig"))))
    assert [r["id"] for r in rows] == [p["id"] for p in deck["pairs"]]
    assert [r["word_zh_a"] for r in rows] == [p["words"]["zh-CN"][0] for p in deck["pairs"]]
    assert len(rows) == 3
    resources = page.locator("details.upl-integration")
    controls = resources.locator("summary")
    controls.press("Space")
    for filename, mime in (
        ("sample-deck.json", "application/json"), ("pairs.json", "application/json"),
        ("sps-dc.pdf", "application/pdf"),
    ):
        link = resources.locator(f'a[href="{PATH}{filename}"][type="{mime}"]')
        expect(link).to_be_visible()
    expect(controls).to_be_focused()
    page.locator("#upl-rounds").fill("2")
    expect(page.locator("#upl-downloads")).to_be_hidden()
    return json_bytes, csv_bytes


def check_recovery(page, base):
    page.route("**/undercover-pair-lab/pairs.json", lambda route: route.fulfill(status=503), times=1)
    go(page, base, PATH)
    expect(page.get_by_role("alert")).to_have_text("Could not load the word pool.")
    expect(page.get_by_role("button", name="Deal words")).to_be_disabled()
    expect(page.locator("#upl-mode-deck")).to_be_disabled()
    page.get_by_role("button", name="Try again").click()
    expect(page.get_by_role("alert")).to_be_hidden()
    expect(page.get_by_role("button", name="Deal words")).to_be_enabled()
    expect(page.locator("#upl-mode-deck")).to_be_enabled()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base")
    parser.add_argument("--chromium")
    parser.add_argument("--screenshots", type=Path)
    args = parser.parse_args()
    base = args.base.rstrip("/")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.chromium)
        desktop = browser.new_page(viewport={"width": 1240, "height": 900}, service_workers="block")
        mobile = browser.new_page(viewport={"width": 375, "height": 790}, is_mobile=True, has_touch=True, color_scheme="dark", service_workers="block")
        errors = []
        for page in (desktop, mobile):
            page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(base + "/") else route.abort())
            page.on("pageerror", lambda error: errors.append(str(error)))
        check_catalog(desktop, base)
        check_recovery(desktop, base)
        check_game(desktop, base, args.screenshots)
        assert check_export(desktop, base, args.screenshots) == check_export(mobile, base, args.screenshots, zh=True)
        assert not errors, errors
        pdf = desktop.request.get(base + PATH + "sps-dc.pdf")
        assert pdf.ok and pdf.headers.get("content-type", "").startswith("application/pdf") and pdf.body().startswith(b"%PDF-")
        browser.close()
    print("Undercover catalog routes, private deal, vote, no-repeat playback, JSON/CSV parity, mobile layout and PDF passed.")


if __name__ == "__main__":
    main()
