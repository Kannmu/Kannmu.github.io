#!/usr/bin/env python3
"""Smoke-test PhoLo's mobile Save to Photos flow.

This is a browser automation check, not a native Photos/long-press test.  The
page's Web Share methods are instrumented, while image rendering and download
remain real browser operations.
"""

import argparse
from pathlib import Path
from typing import Any

from playwright.sync_api import expect, sync_playwright


ROUTE = "/tools/pholo/?lang=en"
PREVIEW = ".photo-export-preview"
DIALOG = ".photo-export-dialog"
STATE = "window.__pholoPhotoSaveSmoke"


INIT_SCRIPT = r"""
(() => {
  const state = {
    canShareMode: 'supported',
    shareMode: 'resolve',
    canShareCalls: [],
    shareCalls: [],
    shareFiles: [],
    workerPosts: 0,
    pendingWorker: null,
    holdWorker: false,
    releaseWorker: null,
  };
  Object.defineProperty(window, '__pholoPhotoSaveSmoke', {
    configurable: true, writable: true, value: state,
  });

  const canShare = (data) => {
    const file = data && Array.isArray(data.files) ? data.files[0] : undefined;
    state.canShareCalls.push({
      isFile: file instanceof File,
      name: file && file.name,
      type: file && file.type,
      size: file && file.size,
      keys: data ? Object.keys(data) : [],
      hasUrl: Boolean(data && Object.prototype.hasOwnProperty.call(data, 'url')),
      hasText: Boolean(data && Object.prototype.hasOwnProperty.call(data, 'text')),
    });
    if (state.canShareMode === 'throw') throw new TypeError('share capability probe failed');
    return state.canShareMode === 'supported';
  };
  const share = (data) => {
    const files = data && Array.isArray(data.files) ? data.files : [];
    const file = files[0];
    state.shareCalls.push({
      isFile: file instanceof File,
      name: file && file.name,
      type: file && file.type,
      size: file && file.size,
      keys: data ? Object.keys(data) : [],
      hasUrl: Boolean(data && Object.prototype.hasOwnProperty.call(data, 'url')),
      hasText: Boolean(data && Object.prototype.hasOwnProperty.call(data, 'text')),
      userActivation: navigator.userActivation ? navigator.userActivation.isActive : null,
    });
    if (file instanceof File) {
      file.arrayBuffer().then((bytes) => {
        state.shareFiles.push({
          name: file.name,
          type: file.type,
          size: file.size,
          hex: Array.from(new Uint8Array(bytes.slice(0, 12)))
            .map((value) => value.toString(16).padStart(2, '0')).join(''),
        });
      });
    }
    if (state.shareMode === 'abort') {
      return Promise.reject(new DOMException('The user cancelled sharing', 'AbortError'));
    }
    if (state.shareMode === 'reject') {
      return Promise.reject(new Error('share rejected by test'));
    }
    return Promise.resolve();
  };
  try {
    Object.defineProperty(navigator, 'canShare', { configurable: true, writable: true, value: canShare });
    Object.defineProperty(navigator, 'share', { configurable: true, writable: true, value: share });
  } catch (error) {
    state.installError = String(error);
  }

  // Hold only PhoLo's export worker. This makes closing during preparation
  // deterministic without replacing the actual renderer or encoder.
  const NativeWorker = window.Worker;
  if (NativeWorker) {
    window.Worker = function(url, options) {
      const worker = new NativeWorker(url, options);
      const post = worker.postMessage.bind(worker);
      worker.postMessage = (message, transfer) => {
        state.workerPosts += 1;
        const isExportRequest = Boolean(message && message.scene && message.format);
        if (state.holdWorker && isExportRequest) {
          state.pendingWorker = { worker, message, transfer, post };
          state.releaseWorker = () => {
            const pending = state.pendingWorker;
            state.pendingWorker = null;
            state.releaseWorker = null;
            if (pending) {
              try { pending.post(pending.message, pending.transfer); } catch (_) { /* abort may terminate it */ }
            }
          };
          return;
        }
        return post(message, transfer);
      };
      return worker;
    };
    window.Worker.prototype = NativeWorker.prototype;
  }
})();
"""


def smoke_state(page) -> dict[str, Any]:
    return page.evaluate(f"{STATE}")


def setup_page(browser, device, base: str):
    page = browser.new_page(**device, reduced_motion="reduce")
    page.add_init_script(INIT_SCRIPT)
    errors: list[str] = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(base.rstrip("/") + ROUTE, wait_until="domcontentloaded")
    page.get_by_role("button", name="Try demo", exact=True).click()
    page.locator(".layout-frame").wait_for(state="visible", timeout=20_000)
    page.wait_for_function("() => !document.querySelector('.stage-loading, .decode-overlay')")
    return page, errors


def open_export(page):
    page.get_by_role("button", name="Export", exact=True).click()
    panel = page.locator(".mobile-sheet .export-panel")
    expect(panel).to_be_visible()
    return panel


def choose_format(panel, fmt: str):
    control = panel.locator(f".format-control input[type=radio][value='{fmt}']")
    expect(control).to_be_visible()
    expect(control).to_be_enabled()
    if not control.is_checked():
        control.check()
    expect(control).to_be_checked()


def read_download(download) -> bytes:
    path = download.path()
    assert path, "download did not produce a temporary file"
    return Path(path).read_bytes()


def check_download(page, link, expected_magic: bytes, expected_suffix: str):
    if link.evaluate("element => element.tagName") == "A":
        expect(link).to_have_attribute("download", __import__("re").compile(r"\." + expected_suffix + r"$"))
    with page.expect_download(timeout=20_000) as event:
        link.click()
    download = event.value
    assert download.suggested_filename.endswith("." + expected_suffix), download.suggested_filename
    data = read_download(download)
    assert data.startswith(expected_magic), data[:16].hex()
    assert len(data) > len(expected_magic)


def wait_preview(page):
    preview = page.locator(PREVIEW)
    expect(preview).to_be_visible(timeout=20_000)
    page.wait_for_function(
        """() => {
          const image = document.querySelector('.photo-export-preview');
          return image && image.src.startsWith('blob:') && image.naturalWidth > 0 && image.naturalHeight > 0;
        }""",
        timeout=20_000,
    )
    return preview


def open_photo_save(page, panel):
    trigger = panel.locator(".photo-export-trigger")
    expect(trigger).to_be_visible()
    expect(trigger).to_be_enabled()
    trigger.click()
    dialog = page.locator(DIALOG)
    expect(dialog).to_be_visible(timeout=20_000)
    return dialog


def assert_actual_file_call(state: dict[str, Any], expected_type: str):
    calls = state["canShareCalls"]
    assert calls, "navigator.canShare was not called"
    call = calls[-1]
    assert call["isFile"] is True, call
    assert call["type"] == expected_type, call
    assert call["size"] > 12, call
    assert call["keys"] == ["files"], call
    assert call["hasUrl"] is False and call["hasText"] is False, call


def assert_shared_file(page, expected_type: str, expected_magic: str):
    page.wait_for_function(f"() => {STATE}.shareFiles.length > 0")
    state = smoke_state(page)
    assert state["shareCalls"], "navigator.share was not called"
    call = state["shareCalls"][-1]
    assert call["isFile"] is True, call
    assert call["type"] == expected_type, call
    assert call["size"] > 12, call
    assert call["keys"] == ["files"], call
    assert call["hasUrl"] is False and call["hasText"] is False, call
    if call["userActivation"] is not None:
        assert call["userActivation"] is True, call
    file = state["shareFiles"][-1]
    assert file["type"] == expected_type, file
    assert file["hex"].startswith(expected_magic), file
    assert file["size"] == call["size"], (file, call)


def close_dialog(page):
    dialog = page.locator(DIALOG)
    close = dialog.get_by_role("button", name="Close", exact=True)
    expect(close).to_be_visible()
    close.click()
    expect(dialog).to_be_hidden(timeout=5_000)


def check_supported(page, fmt: str, expected_type: str, magic: bytes, magic_hex: str, *, test_race: bool):
    panel = open_export(page)
    choose_format(panel, fmt)

    if test_race:
        # Start an uncached photo render, then close while its export worker is
        # held. The next open must prepare a new preview without stale state.
        page.evaluate(f"{STATE}.holdWorker = true")
        open_photo_save(page, panel)
        page.wait_for_function(f"() => {STATE}.pendingWorker !== null", timeout=10_000)
        close_dialog(page)
        page.evaluate(f"{STATE}.holdWorker = false; {STATE}.releaseWorker?.()")
        expect(page.locator(DIALOG)).to_be_hidden()
        expect(page.locator(PREVIEW)).to_have_count(0, timeout=5_000)
        page.wait_for_timeout(100)

    # The ordinary ExportPanel download is still a real browser download. It
    # runs after the race so it cannot satisfy the held preparation by cache.
    check_download(page, panel.locator(".download-action"), magic, fmt)
    dialog = open_photo_save(page, panel)

    preview = wait_preview(page)
    first_url = preview.get_attribute("src")
    state = smoke_state(page)
    assert not state["shareCalls"], "share happened while rendering"
    assert_actual_file_call(state, expected_type)

    share = dialog.get_by_role("button", name="Open share menu", exact=True)
    expect(share).to_be_visible()
    expect(share).to_be_enabled()
    page.evaluate(f"{STATE}.shareMode = 'resolve'")
    share.click()
    assert_shared_file(page, expected_type, magic_hex)
    expect(preview).to_have_attribute("src", first_url)

    # A browser-level AbortError is a quiet cancellation: no download, same
    # preview, and the action can be tried again.
    page.evaluate(f"{STATE}.shareCalls = []; {STATE}.shareFiles = []; {STATE}.shareMode = 'abort'")
    share.click()
    page.wait_for_function(f"() => {STATE}.shareCalls.length === 1")
    page.wait_for_timeout(100)
    expect(dialog.get_by_role("button", name="Open share menu", exact=True)).to_be_enabled()
    expect(preview).to_have_attribute("src", first_url)
    assert page.locator(".photo-export-preview").count() == 1
    check_download(page, dialog.get_by_role("link", name="Download", exact=True), magic, fmt)
    close_dialog(page)
    expect(page.locator(PREVIEW)).to_have_count(0, timeout=5_000)


def check_svg_boundary(page):
    panel = open_export(page)
    choose_format(panel, "svg")
    check_download(page, panel.locator(".download-action"), b"<svg", "svg")
    dialog = open_photo_save(page, panel)
    preview = wait_preview(page)
    state = smoke_state(page)
    assert not state["shareCalls"], state
    assert_actual_file_call(state, "image/png")
    expect(dialog.locator(".photo-export-adjustment")).to_contain_text("PNG")
    share = dialog.get_by_role("button", name="Open share menu", exact=True)
    expect(share).to_be_visible()
    page.evaluate(f"{STATE}.shareMode = 'resolve'")
    share.click()
    assert_shared_file(page, "image/png", "89504e470d0a1a0a")
    close_dialog(page)
    expect(page.locator(PREVIEW)).to_have_count(0, timeout=5_000)


def check_unsupported_or_rejected(page, *, mode: str):
    panel = open_export(page)
    choose_format(panel, "png")
    dialog = open_photo_save(page, panel)
    preview = wait_preview(page)
    before = preview.get_attribute("src")
    page.evaluate(f"{STATE}.canShareMode = {'supported' if mode == 'rejected' else mode!r}; {STATE}.shareMode = {'reject' if mode == 'rejected' else 'resolve'!r}")
    # Re-open the actual capability check with the chosen mode. Implementations
    # probe on preparation, so a reload of the flow is required for false.
    close_dialog(page)
    dialog = open_photo_save(page, panel)
    preview = wait_preview(page)
    state = smoke_state(page)
    assert not state["shareCalls"], state
    assert_actual_file_call(state, "image/png")
    share = dialog.get_by_role("button", name="Open share menu", exact=True)
    if mode == "unsupported":
        expect(share).to_have_count(0)
    else:
        expect(share).to_be_visible()
        page.evaluate(f"{STATE}.shareMode = 'reject'")
        share.click()
        expect(dialog.get_by_role("status")).to_have_text("Could not open the share menu.", timeout=5_000)
        expect(preview).to_be_visible()
        assert page.locator(PREVIEW).count() == 1
        assert smoke_state(page)["shareCalls"]
    # Blob preview remains directly downloadable when native sharing is absent
    # or rejected. This is the browser equivalent of a long-press fallback;
    # no test claims to perform the OS gesture.
    assert page.evaluate("""() => {
      const image = document.querySelector('.photo-export-preview');
      return Boolean(image && image.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true})));
    }""") is True
    check_download(page, dialog.get_by_role("link", name="Download", exact=True), b"\x89PNG\r\n\x1a\n", "png")
    assert preview.get_attribute("src") == before or preview.get_attribute("src").startswith("blob:")
    close_dialog(page)


def run(base: str, browser_kind: str, chromium_path: str | None):
    with sync_playwright() as playwright:
        browser = (
            playwright.webkit.launch()
            if browser_kind == "webkit"
            else playwright.chromium.launch(executable_path=chromium_path)
        )
        device = playwright.devices["iPhone 13" if browser_kind == "webkit" else "Pixel 7"]
        try:
            page, errors = setup_page(browser, device, base)
            check_supported(page, "png", "image/png", b"\x89PNG\r\n\x1a\n", "89504e470d0a1a0a", test_race=True)
            assert not errors, errors
            page.close()

            page, errors = setup_page(browser, device, base)
            check_supported(page, "jpeg", "image/jpeg", b"\xff\xd8\xff", "ffd8ff", test_race=False)
            assert not errors, errors
            page.close()

            page, errors = setup_page(browser, device, base)
            check_svg_boundary(page)
            assert not errors, errors
            page.close()

            page, errors = setup_page(browser, device, base)
            check_unsupported_or_rejected(page, mode="unsupported")
            assert not errors, errors
            page.close()

            page, errors = setup_page(browser, device, base)
            check_unsupported_or_rejected(page, mode="rejected")
            assert not errors, errors
            page.close()

            # The smallest supported mobile layout keeps the flow usable and
            # does not introduce horizontal overflow.
            narrow = browser.new_page(**{**device, "viewport": {"width": 320, "height": 700}}, reduced_motion="reduce")
            narrow.add_init_script(INIT_SCRIPT)
            narrow.goto(base.rstrip("/") + ROUTE, wait_until="domcontentloaded")
            narrow.get_by_role("button", name="Try demo", exact=True).click()
            narrow.locator(".layout-frame").wait_for(state="visible", timeout=20_000)
            narrow.get_by_role("button", name="Export", exact=True).click()
            expect(narrow.locator(".mobile-sheet .export-panel")).to_be_visible()
            assert narrow.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
            narrow.close()
        finally:
            browser.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base", nargs="?", default="http://127.0.0.1:4000")
    parser.add_argument("--chromium", help="Path to a locally installed Chromium-based browser")
    parser.add_argument("--webkit", action="store_true", help="Use Playwright WebKit with an iPhone viewport")
    args = parser.parse_args()
    run(args.base, "webkit" if args.webkit else "chromium", args.chromium)
    print("PhoLo passed: mobile Photos preview, real File sharing, PNG/JPEG bytes, SVG-to-PNG conversion, cancellation/rejection fallbacks, downloads, close-race cleanup, and 320px layout.")


if __name__ == "__main__":
    main()
