#!/usr/bin/env python3
"""Exercise the built Kannmu Stash with Playwright Chromium.

Pass a Jekyll output directory or its loopback URL. All data are synthetic and
all clipboard events/writes are scoped to test pages, not the system clipboard.
"""

import argparse
import base64
from contextlib import contextmanager
from functools import partial
from http.server import ThreadingHTTPServer
import io
import json
from pathlib import Path
import re
import runpy
import struct
from threading import Thread
from urllib.parse import urlsplit
import zipfile
import zlib

from playwright.sync_api import expect, sync_playwright


PATH = "/tools/kannmu-stash/"
DESKTOP = {"width": 1440, "height": 900}
MOBILE = {"width": 360, "height": 812}
APP = ".stash-app"
CARDS = f"{APP} .stash-card[data-id][data-type]"
KINDS = {"text", "url", "table", "code", "color", "image", "file"}
TEXT = "Field notes: coastal algo-\nrithm\n\n潮\n汐 patterns"
TEXT_EDIT = "Field notes: coastal algorithm\n\n潮汐 patterns"
URL = "https://example.org/field-guide?utm_source=clipboard&chapter=3#tides"
CLEAN_URL = "https://example.org/field-guide?chapter=3#tides"
CODE = '{"station":"North jetty","sensors":["tide","wind"]}'
COLOR = "#177e72"
TABLE_HTML = ("<table><thead><tr><th>Station</th><th>Wind</th></tr></thead>"
              "<tbody><tr><td>North Jetty</td><td>12 kt</td></tr>"
              "<tr><td>Harbor Road</td><td>7 kt</td></tr></tbody></table>")
TABLE_TEXT = "Station\tWind\nNorth Jetty\t12 kt\nHarbor Road\t7 kt"
NOTE = "Tide atlas / 潮汐索引"
FILE_NAME = "station-reference.txt"
FILE = "Field sheet: observe the north jetty on a rising tide.\n".encode()
IMAGE_NAME = "tidal-survey.png"
IMAGE_SIZE = (320, 200)
MERGE_TEXT = "Extra note unique to the merge destination."
LOCAL_ONLY = "QA_STASH_LOCAL_ONLY_428307"


def sample_png():
    """A small PNG made from a deterministic, non-private shoreline illustration."""
    w, h = IMAGE_SIZE
    rows = []
    for y in range(h):
        row = bytearray([0])
        for x in range(w):
            if (x - 225) ** 2 + (y - 49) ** 2 < 23 ** 2:
                rgb = (252, 219, 147)
            elif y < 96 - abs(x - 140) // 6:
                rgb = (140 + y // 2, 194 + y // 3, 211 + y // 4)
            elif y < 105 + (x % 100) // 6:
                rgb = (76, 107 + y // 6, 104)
            else:
                wave = 20 if (y + x // 20) % 17 < 3 else 0
                rgb = (25 + wave, 114 + wave, 125 + wave)
            row.extend(rgb)
        rows.append(row)

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(b"".join(rows))) + chunk(b"IEND", b""))


IMAGE = sample_png()


@contextmanager
def preview(target):
    if urlsplit(target).scheme in {"http", "https"}:
        yield target.rstrip("/")
        return
    directory = Path(target).resolve()
    if not (directory / "tools" / "kannmu-stash" / "index.html").is_file():
        raise SystemExit(f"Missing built Kannmu Stash at {directory}")
    server_path = Path(__file__).resolve().parents[2] / "site" / "preview" / "serve-site.py"
    site_handler = runpy.run_path(str(server_path))["SiteHandler"]

    class QuietHandler(site_handler):
        def log_message(self, message, *args):
            pass

    with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=directory)) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}"
        finally:
            server.shutdown()
            thread.join()


INIT = r"""(() => {
  sessionStorage.setItem('kannmu:detected-language', 'en');
  window.stashQA = {clipboardText: '', clipboardWrites: [], denyClipboard: false, blobReads: []};
  const qa = window.stashQA;
  const denied = () => { throw new DOMException('QA permission denied', 'NotAllowedError'); };
  Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {
    async read() {
      if (qa.denyClipboard) denied();
      const blob = new Blob([qa.clipboardText], {type: 'text/plain'});
      return [new ClipboardItem({'text/plain': blob})];
    },
    async readText() { if (qa.denyClipboard) denied(); return qa.clipboardText; },
    async writeText(value) {
      if (qa.denyClipboard) denied();
      qa.clipboardWrites.push({type: 'text/plain', value});
    },
    async write(items) {
      if (qa.denyClipboard) denied();
      for (const item of items) for (const type of item.types) {
        const blob = await item.getType(type);
        qa.clipboardWrites.push({type, size: blob.size, ...(type === 'text/plain' && {value: await blob.text()})});
      }
    },
  }});
  for (const key of ['get', 'getAll', 'getAllRecords', 'getKey', 'getAllKeys', 'openCursor', 'openKeyCursor']) {
    const native = IDBObjectStore.prototype[key];
    if (!native) continue;
    IDBObjectStore.prototype[key] = function (...args) {
      if (this.name === 'items_blobs') qa.blobReads.push(key);
      return native.apply(this, args);
    };
  }
  document.addEventListener('input', event => {
    if (!event.target.matches('.stash-app input[type="search"]')) return;
    const query = event.target.value;
    if (!query.startsWith('benchmark-needle-')) return;
    qa.search = {query, start: performance.now()};
  }, {capture: true});
  new MutationObserver(() => {
    const cards = document.querySelectorAll('.stash-card[data-id]');
    if (qa.search?.ms == null && cards.length === 1 && cards[0].textContent.includes(qa.search?.query)) {
      qa.search.ms = performance.now() - qa.search.start;
    }
  }).observe(document, {childList: true, subtree: true});
})();"""


DB_SNAPSHOT = """async () => {
  const result = request => new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const db = await result(indexedDB.open('kannmu-stash'));
  try {
    const tx = db.transaction(['items_meta','items_blobs']);
    const [meta, blobs] = await Promise.all([
      result(tx.objectStore('items_meta').getAll()), result(tx.objectStore('items_blobs').getAll()),
    ]);
    return {meta: meta.map(({thumbnail, ...record}) => record), blobs: blobs.map(({id, original}) => ({id, size: original.size, type: original.type})),
      stores: [...db.objectStoreNames]};
  } finally { db.close(); }
}"""


class Session:
    def __init__(self, browser, base, **options):
        options.setdefault("viewport", DESKTOP)
        options.setdefault("color_scheme", "light")
        options.setdefault("service_workers", "block")
        options.setdefault("accept_downloads", True)
        options.setdefault("reduced_motion", "reduce")
        self.base = base
        self.context = browser.new_context(**options)
        self.context.add_init_script(INIT)
        self.errors = []
        self.broken_assets = []
        self.external = set()
        self.transmitted = []
        origin = urlsplit(base)[:2]

        def route_request(route):
            req = route.request
            url = urlsplit(req.url)
            if LOCAL_ONLY in req.url or LOCAL_ONLY in (req.post_data or ""):
                self.transmitted.append(req.url)
            if url[:2] == origin or (url.scheme == "blob" and urlsplit(url.path)[:2] == origin) or req.url.startswith("data:image/"):
                route.continue_()
            else:
                self.external.add(f"{url.scheme}://{url.netloc}{url.path}")
                route.abort()

        def check_asset(response):
            url = urlsplit(response.url)
            if url[:2] == origin and url.path.startswith((PATH, "/tools/shared/")) and response.status >= 400:
                self.broken_assets.append((response.status, url.path))

        self.context.route("**/*", route_request)
        self.context.on("response", check_asset)
        self.page = self.context.new_page()
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.set_default_timeout(8_000)

    def __enter__(self):
        return self

    def __exit__(self, exc_type, *_):
        self.context.close()
        if not exc_type:
            assert not self.errors, f"Page errors: {self.errors}"
            assert not self.broken_assets, f"Missing tool resources: {self.broken_assets}"
            assert not self.transmitted, f"Stash fixture leaked to a request: {self.transmitted}"
            assert not self.external, f"Stash made external requests: {sorted(self.external)}"
        if self.external:
            print("Blocked external resources: " + ", ".join(sorted(self.external)), flush=True)

    def open(self, zh=False):
        response = self.page.goto(self.base + PATH + ("zh/" if zh else ""), wait_until="domcontentloaded")
        assert response and response.ok, self.page.url
        expect(self.page.locator(APP)).to_be_visible()
        expect(search(self.page)).to_be_enabled()
        return self.page


def label(scope, en, zh=None):
    return scope.get_by_role("button", name=re.compile(rf"^(?:{re.escape(en)}|{re.escape(zh or en)})$"))


def search(page):
    return page.locator(APP).get_by_role("searchbox")


def cards(page, kind=None):
    return page.locator(CARDS + (f'[data-type="{kind}"]' if kind else ""))


def no_overflow(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), page.url
    for modal in page.locator("dialog[open]").all():
        box = modal.bounding_box()
        viewport = page.viewport_size
        assert box and box["x"] >= -1 and box["x"] + box["width"] <= viewport["width"] + 1, box
        assert box["y"] >= -1 and box["y"] + box["height"] <= viewport["height"] + 1, box


def check_shell(page, zh=False):
    lang = "zh-CN" if zh else "en"
    expect(page.locator("html")).to_have_attribute("lang", lang)
    expect(page.get_by_role("heading", level=1)).to_have_text("暂存台" if zh else "Kannmu Stash")
    expect(page.locator(".kt-header .kt-nav-link")).to_have_attribute("href", "/zh/tools/" if zh else "/tools/")
    links = page.locator('head link[rel="alternate"][hreflang]').evaluate_all(
        "nodes => Object.fromEntries(nodes.map(link => [link.hreflang, new URL(link.href).pathname]))"
    )
    assert links == {"en": PATH, "zh-CN": PATH + "zh/", "x-default": PATH}, links
    page.locator(".kt-skip").press("Enter")
    expect(page.locator("main#main")).to_be_focused()
    page.evaluate("history.replaceState(null, '', location.pathname)")
    guide = page.locator('details[data-tool-guide="kannmu-stash"] > summary')
    expect(guide).to_have_text("快速上手" if zh else "Quick start")
    guide.press("Space")
    expect(page.locator(".tool-guide-body")).to_be_hidden()
    guide.press("Enter")
    expect(page.locator(".tool-guide-body")).to_be_visible()
    no_overflow(page)


def check_theme(page, expected):
    theme = page.locator(".kt-header #themeToggle")
    expect(theme).to_have_attribute("aria-pressed", str(expected).lower())
    theme.press("Enter")
    expect(theme).to_have_attribute("aria-pressed", str(not expected).lower())
    no_overflow(page)
    theme.press("Space")
    expect(theme).to_have_attribute("aria-pressed", str(expected).lower())


def transfer(page, event, *, text="", html="", files=(), target="body"):
    """Dispatch a browser DataTransfer through the same paste/drop handlers as users."""
    return page.locator(target).evaluate("""(target, sample) => {
      const transfer = new DataTransfer();
      if (sample.text) transfer.setData('text/plain', sample.text);
      if (sample.html) transfer.setData('text/html', sample.html);
      for (const {name, mime, data} of sample.files) {
        transfer.items.add(new File([Uint8Array.from(atob(data), ch => ch.charCodeAt(0))], name, {type: mime}));
      }
      const event = sample.event === 'paste'
        ? new ClipboardEvent('paste', {clipboardData: transfer, bubbles: true, cancelable: true})
        : new DragEvent(sample.event, {dataTransfer: transfer, bubbles: true, cancelable: true});
      target.dispatchEvent(event);
      return event.defaultPrevented;
    }""", {"event": event, "text": text, "html": html, "files": [
        {"name": name, "mime": mime, "data": base64.b64encode(data).decode("ascii")} for name, mime, data in files
    ]})


def paste(page, text, count, *, html=""):
    page.locator("h1").evaluate("node => { node.tabIndex = -1; node.focus(); }")
    assert transfer(page, "paste", text=text, html=html), "Global paste was not handled"
    expect(cards(page)).to_have_count(count)


def payload(name, mime, buffer):
    return {"name": name, "mimeType": mime, "buffer": buffer}


def seed_samples(page):
    for count, sample in enumerate((TEXT, URL, CODE, COLOR, TABLE_TEXT), 1):
        paste(page, sample, count, html=TABLE_HTML if sample == TABLE_TEXT else "")
    files = [(IMAGE_NAME, "image/png", IMAGE), (FILE_NAME, "text/plain", FILE)]
    assert transfer(page, "drop", files=files, target=APP), "File drop was not handled"
    expect(cards(page)).to_have_count(7)
    assert set(cards(page).evaluate_all("nodes => nodes.map(node => node.dataset.type)")) == KINDS
    expect(cards(page, "image").locator("img")).to_be_visible()
    expect(cards(page, "image")).to_contain_text("320 × 200")
    expect(cards(page, "file")).to_contain_text(FILE_NAME)
    expect(cards(page, "table").locator(".stash-mini-grid")).to_contain_text("North Jetty")
    expect(cards(page, "color").locator(".stash-swatch")).to_be_visible()


def check_duplicate(page):
    item = next(record for record in page.evaluate(DB_SNAPSHOT)["meta"] if record["originalText"] == TEXT)
    page.wait_for_function("last => Date.now() > last", arg=item["lastUsedAt"])
    paste(page, TEXT, 7)
    page.wait_for_function("""async ({id, last}) => {
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open('kannmu-stash');
        request.onsuccess = () => resolve(request.result);
        request.onerror = reject;
      });
      try {
        const value = await new Promise((resolve, reject) => {
          const request = db.transaction('items_meta').objectStore('items_meta').get(id);
          request.onsuccess = () => resolve(request.result);
          request.onerror = reject;
        });
        return value?.lastUsedAt > last;
      } finally { db.close(); }
    }""", arg={"id": item["id"], "last": item["lastUsedAt"]})
    expect(cards(page)).to_have_count(7)
    assert len(page.evaluate(DB_SNAPSHOT)["meta"]) == 7, "Duplicate was written as another record"


def open_detail(page, kind, *, touch=False):
    control = cards(page, kind).locator('[data-action="open-item"]')
    if touch:
        control.tap()
    else:
        control.press("Enter")
    modal = page.locator("dialog[data-item-id][open]")
    expect(modal).to_be_visible()
    no_overflow(page)
    return modal, control


def close_detail(page, modal, control):
    page.keyboard.press("Escape")
    expect(modal).to_have_count(0)
    expect(control).to_be_focused()


def download(page, control):
    with page.expect_download() as pending:
        control.click()
    item = pending.value
    return item.suggested_filename, item.path().read_bytes()


def action(page, name):
    return page.locator(f'{APP} [data-action="{name}"]')


def check_search(page):
    page.locator(".stash-topbar").click(position={"x": 1, "y": 1})
    page.keyboard.press("/")
    expect(search(page)).to_be_focused()
    for query, kind in (("ＣＯＡＳＴＡＬ patterns", "text"), ("North wind", "code"), ("field-guide chapter", "url"),
                        ("Harbor 7 kt", "table"), ("station-reference", "file")):
        search(page).fill(query)
        expect(cards(page)).to_have_count(1)
        expect(cards(page, kind)).to_have_count(1)
        assert cards(page, kind).locator("mark").count(), query
    search(page).fill("north nonexistent")
    expect(page.locator(".stash-empty")).to_contain_text("No matching items")
    page.keyboard.press("Escape")
    expect(search(page)).to_have_value("")
    expect(cards(page)).to_have_count(7)
    page.keyboard.press("Control+K")
    expect(search(page)).to_be_focused()
    assert not transfer(page, "paste", text="not an item", target=f'{APP} input[type="search"]')
    expect(cards(page)).to_have_count(7)
    page.locator(f'{APP} .stash-filter[data-filter="url"]').press("Enter")
    expect(cards(page)).to_have_count(1)
    expect(cards(page, "url")).to_have_count(1)
    page.locator(f'{APP} .stash-filter[data-filter="all"]').press("Enter")
    expect(cards(page)).to_have_count(7)
    page.get_by_role("combobox", name="Sort items").select_option("recent")
    expect(cards(page).first).to_have_attribute("data-type", "text")
    action(page, "view").press("Enter")
    expect(page.locator(".stash-list")).to_be_visible()
    action(page, "view").press("Space")
    expect(page.locator(".stash-grid")).to_be_visible()


def check_text(page):
    modal, control = open_detail(page, "text")
    editor = modal.locator("textarea.stash-editor")
    expect(modal.get_by_role("button", name="Original", exact=True)).to_be_focused()
    expect(editor).to_have_value(TEXT)
    modal.get_by_role("button", name="Restore paragraphs").press("Enter")
    expect(editor).to_have_value(TEXT_EDIT)
    page.keyboard.press("Control+Z")
    expect(editor).to_have_value(TEXT)
    modal.get_by_role("button", name="Redo", exact=True).press("Enter")
    expect(editor).to_have_value(TEXT_EDIT)
    modal.get_by_role("button", name="Original", exact=True).press("Space")
    expect(editor).to_have_value(TEXT)
    assert editor.evaluate("node => node.readOnly")
    modal.get_by_role("button", name="Current", exact=True).press("Enter")
    expect(editor).to_have_value(TEXT_EDIT)
    modal.get_by_role("textbox", name="Note").fill(NOTE)
    expect(page.locator(".stash-dialog :focus-visible")).to_have_count(1)
    # Clipboard failure should provide the actual content in a selected, named field.
    page.evaluate("window.stashQA.denyClipboard = true")
    modal.get_by_role("button", name="Copy", exact=True).press("Enter")
    manual = modal.get_by_role("textbox", name="Text to copy manually")
    expect(manual).to_have_value(TEXT_EDIT)
    expect(manual).to_be_focused()
    page.evaluate("window.stashQA.denyClipboard = false")
    close_detail(page, modal, control)
    search(page).fill("潮汐索引")
    expect(cards(page)).to_have_count(1)
    expect(cards(page).locator("mark")).to_have_text("潮汐索引")
    page.keyboard.press("Escape")
    expect(cards(page)).to_have_count(7)


def check_other_text_types(page):
    modal, control = open_detail(page, "url")
    editor = modal.locator("textarea.stash-editor")
    modal.get_by_role("button", name="Remove tracking").click()
    expect(editor).to_have_value(CLEAN_URL)
    modal.get_by_role("button", name="QR code", exact=True).click()
    expect(modal.get_by_role("img", name="QR code for selected link")).to_be_visible()
    close_detail(page, modal, control)

    modal, control = open_detail(page, "code")
    editor = modal.locator("textarea.stash-editor")
    modal.get_by_role("button", name="JSON 2 spaces").click()
    formatted = json.dumps(json.loads(CODE), indent=2)
    expect(editor).to_have_value(formatted)
    editor.fill("{broken")
    modal.get_by_role("button", name="JSON 2 spaces").click()
    expect(modal.locator(".stash-detail-status")).to_contain_text("Invalid JSON")
    page.keyboard.press("Control+Z")
    expect(editor).to_have_value(formatted)
    close_detail(page, modal, control)


def check_svg_rendering(page):
    result = page.evaluate("""async () => {
      const { sanitizeSVG, renderSVGBlob } = await import('/tools/shared/svg-render.mjs');
      const source = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10" onload="alert(1)"><script>alert(1)</script><image href="https://example.invalid/x"/><rect width="20" height="10" fill="red"/></svg>';
      const safe = await sanitizeSVG(source), text = await safe.text();
      const png = await renderSVGBlob(source, 'image/png', 2), jpg = await renderSVGBlob(source, 'image/jpeg', 1);
      const image = await createImageBitmap(png), dimensions = [image.width, image.height]; image.close();
      let rejectsWebp = false;
      try { await renderSVGBlob(source, 'image/webp', 1); } catch { rejectsWebp = true; }
      return { text, pngType: png.type, jpgType: jpg.type, dimensions, rejectsWebp };
    }""")
    assert "onload" not in result["text"] and "script" not in result["text"] and "example.invalid" not in result["text"]
    assert result["pngType"] == "image/png" and result["dimensions"] == [1600, 800]
    assert result["jpgType"] == "image/jpeg" and result["rejectsWebp"]

    modal, control = open_detail(page, "table")
    modal.get_by_role("button", name="CSV", exact=True).click()
    assert modal.locator("textarea.stash-editor").input_value().splitlines() == [
        "Station,Wind", "North Jetty,12 kt", "Harbor Road,7 kt",
    ]
    close_detail(page, modal, control)

    modal, control = open_detail(page, "color")
    modal.get_by_role("button", name="Copy RGB").press("Enter")
    expect(modal.locator(".stash-detail-status")).to_have_text("Copied.")
    assert re.fullmatch(r"rgb\(23,? 126,? 114\)", page.evaluate("stashQA.clipboardWrites.at(-1).value"))
    close_detail(page, modal, control)


def check_image(page, *, zh=False):
    modal, control = open_detail(page, "image", touch=zh)
    image_editor = modal.locator(".stash-img")
    expect(image_editor).to_be_visible()
    image_editor.locator('[data-tool="crop"]').click()
    crop = image_editor.get_by_role("combobox", name="裁剪比例" if zh else "Aspect ratio")
    crop.select_option("1:1")
    crop_panel = image_editor.get_by_role("group", name="裁剪区域" if zh else "Crop area")
    width = crop_panel.get_by_role("spinbutton", name="宽度" if zh else "Width")
    width.fill("160")
    width.press("Tab")
    image_editor.locator('[data-tool="rect"]').click()
    label(image_editor, "Add at center", "在中央添加").click()
    label(modal, "Undo", "撤销").press("Enter")
    label(modal, "Redo", "重做").press("Enter")
    output = label(modal, "Download image", "下载图片")
    filename, data = download(page, output)
    assert filename.endswith("-edited.png") and data.startswith(b"\x89PNG\r\n\x1a\n"), filename
    width, height = struct.unpack_from(">II", data, 16)
    assert width == height and width < IMAGE_SIZE[0] and data != IMAGE, (width, height)
    label(modal, "Original", "原件").press("Enter")
    assert download(page, output) == (IMAGE_NAME, IMAGE), "Original image bytes changed"
    label(modal, "Current", "修改态").press("Enter")
    no_overflow(page)
    close_detail(page, modal, control)


def check_delete(page):
    item = cards(page, "file")
    id_before = item.get_attribute("data-id")
    item.locator('[data-action="delete-item"]').press("Enter")
    expect(item).to_have_count(0)
    undo = action(page, "undo-delete")
    expect(undo).to_be_visible()
    page.keyboard.press("Control+Z")
    expect(item).to_have_attribute("data-id", id_before)
    expect(undo).to_be_hidden()
    item.locator('[data-action="delete-item"]').press("Enter")
    expect(item).to_have_count(0)
    undo.press("Enter")
    expect(item).to_have_attribute("data-id", id_before)


def check_batch(page):
    select = action(page, "select")
    select.press("Enter")
    expect(select).to_have_attribute("aria-pressed", "true")
    start = cards(page).nth(0).locator('[data-action="open-item"]')
    end = cards(page).nth(2).locator('[data-action="open-item"]')
    start.press("Enter")
    end.press("Shift+Enter")
    expect(cards(page).locator('button[data-action="open-item"][aria-pressed="true"]')).to_have_count(3)
    filename, data = download(page, page.get_by_role("button", name="Export selected ZIP"))
    assert filename.endswith(".zip")
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        assert len(json.loads(archive.read("manifest.json"))["items"]) == 3
    page.keyboard.press("Escape")
    expect(select).to_have_attribute("aria-pressed", "false")
    expect(page.locator(".stash-batchbar")).to_be_hidden()


def check_picker_and_blank(page):
    with page.expect_file_chooser() as pending:
        action(page, "add-files").press("Enter")
    pending.value.set_files(payload(FILE_NAME, "text/plain", FILE))
    expect(page.locator(".stash-toast")).to_contain_text("Already saved")
    expect(cards(page)).to_have_count(7)
    action(page, "new-text").press("Enter")
    modal = page.locator("dialog[data-item-id][open]")
    editor = modal.locator("textarea.stash-editor")
    expect(editor).to_be_focused()
    editor.fill(LOCAL_ONLY)
    page.keyboard.press("Escape")
    expect(modal).not_to_be_visible()
    expect(cards(page)).to_have_count(8)
    assert LOCAL_ONLY not in page.evaluate("JSON.stringify(localStorage) + location.href")


def open_storage(page):
    action(page, "storage").press("Enter")
    modal = page.locator("dialog[open]")
    expect(modal.locator(".stash-storage-meter")).to_contain_text(re.compile(r"Stash originals|暂存台原件"))
    no_overflow(page)
    return modal


def export_backup(page):
    modal = open_storage(page)
    filename, data = download(page, modal.locator('[data-action="backup-zip"]'))
    assert filename.endswith(".zip"), filename
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        assert archive.testzip() is None
        manifest = json.loads(archive.read("manifest.json"))
        assert manifest["format"] == "kannmu-stash" and manifest["schemaVersion"] == 1
        records = {item["originalType"]: item for item in manifest["items"] if item["originalType"] != "text"}
        assert archive.read(records["image"]["original"]) == IMAGE
        assert archive.read(records["file"]["original"]) == FILE
        assert any(layer["type"] == "rect" for layer in records["image"]["imageState"]["layers"])
        assert records["url"]["favorite"] and archive.read(records["url"]["edited"]).decode() == CLEAN_URL
        text = next(item for item in manifest["items"] if item["note"] == NOTE)
        assert archive.read(text["original"]).decode() == TEXT and archive.read(text["edited"]).decode() == TEXT_EDIT
    return data


def restore_picker(page, data):
    modal = open_storage(page)
    with page.expect_file_chooser() as pending:
        modal.locator('[data-action="restore-zip"]').press("Enter")
    pending.value.set_files(payload("qa-stash.zip", "application/zip", data))


def check_restore(browser, base, backup):
    with Session(browser, base) as session:
        page = session.open()
        paste(page, MERGE_TEXT, 1)
        restore_picker(page, b"this is not a zip archive")
        expect(page.locator(".stash-toast")).to_contain_text("not a valid Kannmu Stash backup")
        expect(cards(page)).to_have_count(1)
        for restored, skipped in ((8, 0), (0, 8)):
            restore_picker(page, backup)
            modal = page.get_by_role("dialog", name="Restore backup")
            expect(modal).to_contain_text("qa-stash.zip")
            modal.get_by_role("button", name="Merge backup").press("Enter")
            expect(page.locator(".stash-toast")).to_have_text(f"Restored {restored} items. Skipped {skipped} duplicates.")
        expect(cards(page)).to_have_count(9)
        restore_picker(page, backup)
        page.get_by_role("button", name="Replace stash").press("Enter")
        confirmation = page.get_by_role("dialog", name="Replace all items?")
        expect(confirmation.get_by_role("button", name="Cancel")).to_be_focused()
        confirmation.get_by_role("button", name="Replace all items", exact=True).press("Enter")
        expect(cards(page)).to_have_count(8)
        assert not cards(page).filter(has_text=MERGE_TEXT).count()
        assert {record["originalType"] for record in page.evaluate(DB_SNAPSHOT)["meta"]} == KINDS
        # Compare the restored open-format payload as well as DOM counts.
        export_backup(page)
        check_cleanup_protects_favorite(page)


def check_cleanup_protects_favorite(page):
    modal = open_storage(page)
    modal.get_by_role("button", name="Clear non-favorites", exact=True).press("Enter")
    confirm = page.get_by_role("dialog", name="Clear non-favorites?")
    expect(confirm.get_by_role("button", name="Cancel")).to_be_focused()
    page.keyboard.press("Escape")
    expect(confirm).to_be_hidden()
    expect(cards(page)).to_have_count(8)
    open_storage(page).get_by_role("button", name="Clear non-favorites", exact=True).press("Enter")
    confirm.get_by_role("button", name="Clear items").press("Enter")
    expect(cards(page)).to_have_count(1)
    expect(cards(page, "url").locator('[data-action="favorite-item"]')).to_have_attribute("aria-pressed", "true")
    action(page, "undo-delete").press("Enter")
    expect(cards(page)).to_have_count(8)


def check_persistence(page):
    snapshot = page.evaluate(DB_SNAPSHOT)
    assert set(snapshot["stores"]) == {"items_meta", "items_blobs"}
    assert len(snapshot["meta"]) == 8, snapshot["meta"]
    sizes = {blob["type"]: blob["size"] for blob in snapshot["blobs"]}
    assert sizes == {"image/png": len(IMAGE), "text/plain": len(FILE)}, sizes
    page.reload(wait_until="domcontentloaded")
    expect(cards(page)).to_have_count(8)
    assert page.evaluate("stashQA.blobReads") == [], "Full blobs read on initial rendering"
    modal, control = open_detail(page, "image")
    expect(modal.locator(".stash-img")).to_be_visible()
    assert page.evaluate("stashQA.blobReads") == ["get"], "Image details did not load lazily"
    close_detail(page, modal, control)


def benchmark_records(page, count):
    page.evaluate("""count => new Promise((resolve, reject) => {
      const req = indexedDB.open('kannmu-stash');
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('items_meta', 'readwrite');
        const store = tx.objectStore('items_meta');
        const now = Date.now();
        store.clear();
        for (let i = 0; i < count; i++) {
          const text = `benchmark-needle-${String(i).padStart(4, '0')} local search row`;
          store.put({id: crypto.randomUUID(), instance: crypto.randomUUID(), originalType: 'text',
            createdAt: now - i, lastUsedAt: now - i, sequence: i, favorite: false,
            favoriteOrder: 0, note: '', revision: 0, deletedAt: null, deleteToken: null,
            asText: false, name: '', mimeType: '', originalText: text, editedText: null,
            size: text.length, width: null, height: null, thumbnail: null, imageState: null,
            originalTable: null, table: null, hashKey: `text:benchmark-${i}`, searchText: text});
        }
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
    })""", count)


def check_performance(browser, base, strict):
    with Session(browser, base) as session:
        page = session.open()
        benchmark_records(page, 500)
        page.reload(wait_until="domcontentloaded")
        expect(page.locator(".stash-result-summary")).to_have_text("500 items")
        assert 0 < cards(page).count() < 500, "500 records rendered without pagination"
        ready = page.evaluate("performance.getEntriesByName('kannmu:kannmu-stash:ready').at(-1)?.startTime ?? null")
        assert ready is not None, "Missing Stash-ready performance mark"
        action(page, "show-more").press("Enter")
        assert 36 < cards(page).count() < 500
        benchmark_records(page, 2_000)
        page.reload(wait_until="domcontentloaded")
        expect(page.locator(".stash-result-summary")).to_have_text("2,000 items")
        timings = []
        for i in (692, 1111, 1999):
            query = f"benchmark-needle-{i:04d}"
            search(page).fill(query)
            page.wait_for_function("query => stashQA.search?.query === query && stashQA.search?.ms != null", arg=query)
            expect(cards(page)).to_have_count(1)
            timings.append(page.evaluate("stashQA.search.ms"))
        print(f"Performance: 500-record ready {ready:.1f} ms; 2,000-record search {', '.join(f'{ms:.1f}' for ms in timings)} ms", flush=True)
        passed = ready < 300 and max(timings) < 50
        if strict:
            assert passed, "Benchmark missed the 300 ms ready / 50 ms search PRD target"
        if not passed:
            print("Performance: missed 300 ms ready and/or 50 ms search target on this browser", flush=True)


def check_mobile(browser, base):
    with Session(browser, base, viewport=MOBILE, color_scheme="dark", has_touch=True, is_mobile=True) as session:
        page = session.open(zh=True)
        check_shell(page, zh=True)
        check_theme(page, True)
        expect(action(page, "paste")).to_have_accessible_name("粘贴")
        page.evaluate("stashQA.clipboardText = '窄屏键盘与双语验收样例'")
        action(page, "paste").tap()
        expect(cards(page, "text")).to_contain_text("窄屏键盘与双语验收样例")
        assert transfer(page, "drop", files=[(IMAGE_NAME, "image/png", IMAGE)], target=APP)
        expect(cards(page, "image")).to_have_count(1)
        check_image(page, zh=True)
        for zh, next_path in ((False, PATH), (True, PATH + "zh/")):
            page.locator(".kt-header [data-tool-language]").press("Enter")
            expect(page).to_have_url(session.base + next_path)
            check_shell(page, zh=zh)
            expect(cards(page)).to_have_count(2)
            no_overflow(page)
        page.set_viewport_size({"width": 375, "height": MOBILE["height"]})
        no_overflow(page)


def check_static(browser, base):
    with Session(browser, base, java_script_enabled=False) as session:
        for zh, title in ((False, "Kannmu Stash"), (True, "暂存台")):
            page = session.page
            response = page.goto(base + PATH + ("zh/" if zh else ""), wait_until="domcontentloaded")
            assert response and response.ok
            expect(page.get_by_role("heading", level=1)).to_have_text(title)
            fallback = page.locator("[data-tool-fallback]")
            expect(fallback).to_contain_text("浏览器" if zh else "this browser")
            expect(fallback.get_by_role("link")).to_have_attribute("href", PATH + "llms.txt")


def check_offline(browser, base):
    with Session(browser, base, service_workers="allow", has_touch=True) as session:
        page = session.open()
        manifests = page.locator('link[rel="manifest"]')
        if not manifests.count():
            print("Offline: not configured (no manifest)", flush=True)
            return
        expect(page.locator("[data-offline-ready]")).to_be_visible(timeout=20_000)
        page.wait_for_function("Boolean(navigator.serviceWorker.controller)")
        paste(page, "Offline workspace item", 1)
        session.context.set_offline(True)
        page.reload(wait_until="domcontentloaded")
        expect(cards(page, "text")).to_contain_text("Offline workspace item")
        page.locator(".kt-header [data-tool-language]").press("Enter")
        expect(page.locator("html")).to_have_attribute("lang", "zh-CN")
        expect(cards(page, "text")).to_contain_text("Offline workspace item")
        paste(page, URL, 2)
        modal, control = open_detail(page, "url")
        modal.get_by_role("button", name="二维码", exact=True).click()
        expect(modal.get_by_role("img", name="所选链接的二维码")).to_be_visible()
        close_detail(page, modal, control)
        assert transfer(page, "drop", files=[(IMAGE_NAME, "image/png", IMAGE)], target=APP)
        expect(cards(page, "image")).to_have_count(1)
        check_image(page, zh=True)
        action(page, "storage").click()
        with page.expect_download() as pending:
            action(page, "backup-zip").click()
        with zipfile.ZipFile(pending.value.path()) as archive:
            data = json.loads(archive.read("manifest.json"))
            assert len(data["items"]) == 3
        print("Offline: reload, EN-to-zh continuity, lazy QR/image editing, and ZIP export passed", flush=True)


def capture_cover(page, output):
    from PIL import Image

    if output.suffix.lower() != ".webp":
        raise ValueError("--cover-output must be a WebP path")
    page.evaluate("document.activeElement.blur(); window.scrollTo(0, 0)")
    box = page.locator(APP).bounding_box()
    assert box and box["width"] >= 960 and box["height"] >= 540, box
    # Preserve all columns and avoid stretching by using a 16:9 clip at a fitting viewport.
    screenshot = page.screenshot(clip={"x": round(box["x"]), "y": round(box["y"]), "width": 960, "height": 540})
    image = Image.open(io.BytesIO(screenshot)).convert("RGB")
    for quality in (88, 82, 76, 68, 58):
        buffer = io.BytesIO()
        image.save(buffer, format="WEBP", quality=quality, method=6)
        if buffer.tell() <= 110 * 1024:
            output.parent.mkdir(parents=True, exist_ok=True)
            output.write_bytes(buffer.getvalue())
            print(f"Workspace cover: {output} (960 × 540, {buffer.tell()} bytes)", flush=True)
            return
    raise AssertionError("Workspace cover exceeds 110 KiB")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target", help="Built Jekyll directory or preview base URL")
    parser.add_argument("--chromium", help="Path to a Chromium executable")
    parser.add_argument("--channel", default="chromium", help="Playwright browser channel when --chromium is omitted")
    parser.add_argument("--cover-output", type=Path, help="Capture a 960 × 540 workspace WebP (requires Pillow)")
    parser.add_argument("--skip-offline", action="store_true", help="Skip the service-worker test")
    parser.add_argument("--strict-perf", action="store_true", help="Fail if this run misses the PRD latency targets")
    args = parser.parse_args()
    with preview(args.target) as base, sync_playwright() as runtime:
        launch = {"executable_path": args.chromium} if args.chromium else {"channel": args.channel}
        browser = runtime.chromium.launch(**launch)
        try:
            with Session(browser, base) as session:
                page = session.open()
                check_shell(page)
                check_theme(page, False)
                seed_samples(page)
                check_duplicate(page)
                check_search(page)
                check_text(page)
                check_other_text_types(page)
                check_svg_rendering(page)
                check_image(page)
                check_delete(page)
                if args.cover_output:
                    page.set_viewport_size({"width": 992, "height": DESKTOP["height"]})
                    capture_cover(page, args.cover_output)
                    page.set_viewport_size(DESKTOP)
                check_batch(page)
                cards(page, "url").locator('[data-action="favorite-item"]').press("Enter")
                expect(page.locator(".stash-favorites")).to_contain_text("example.org")
                check_picker_and_blank(page)
                backup = export_backup(page)
                check_persistence(page)
            check_restore(browser, base, backup)
            check_performance(browser, base, args.strict_perf)
            check_mobile(browser, base)
            check_static(browser, base)
            if not args.skip_offline:
                check_offline(browser, base)
            else:
                print("Offline: skipped by --skip-offline", flush=True)
        finally:
            browser.close()
    print("Kannmu Stash smoke passed: bilingual shell and themes, 7-type capture, keyboard/search, non-destructive edits, ZIP merge/replace, undo, IndexedDB, and narrow touch layout.", flush=True)


if __name__ == "__main__":
    main()
