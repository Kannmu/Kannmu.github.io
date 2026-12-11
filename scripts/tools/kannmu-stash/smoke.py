#!/usr/bin/env python3
"""Exercise the built Kannmu Stash with Playwright Chromium.

Pass an Astro output directory or its loopback URL. All data are synthetic and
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
from time import perf_counter
from urllib.parse import urlsplit
import zipfile
import zlib

from playwright.sync_api import expect, sync_playwright


PATH = "/tools/kannmu-stash/"
DESKTOP = {"width": 1440, "height": 900}
MOBILE = {"width": 360, "height": 812}
APP = ".stash-app"
TOAST = ".kt-toast"
CARDS = f"{APP} .stash-card[data-id][data-type]"
KINDS = {"text", "url", "table", "code", "color", "image", "file"}
TEXT = "Field notes: coastal algo-\nrithm\n\n潮\n汐 patterns"
TEXT_EDIT = "Field notes: coastal algorithm\n\n潮汐 patterns"
URL = "https://example.org/field-guide?utm_source=clipboard&chapter=3#tides"
CLEAN_URL = "https://example.org/field-guide?chapter=3#tides"
CODE = '{"station":"North jetty","sensors":["tide","wind"]}'
SVG = ('<svg viewBox="0 0 24 12" onload="void(0)">'
       '<style>.cut{fill:#b85b39}</style><desc>Tide marker</desc>'
       '<image href="https://example.invalid/tide.png"/><script>void(0)</script>'
       '<rect class="cut" x="2" y="2" width="20" height="8" rx="2"/></svg>')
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
  window.stashQA = {clipboardText: '', clipboardWrites: [], denyClipboard: false, blobReads: [], sounds: []};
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
        const entry = {type, size: blob.size};
      if (type === 'text/plain') entry.value = await blob.text();
      if (type === 'image/png') {
        const bitmap = await createImageBitmap(blob);
        entry.width = bitmap.width; entry.height = bitmap.height; bitmap.close();
      }
      qa.clipboardWrites.push(entry);
      }
    },
  }});
  if (globalThis.AudioBufferSourceNode) {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      qa.sounds.push(this.buffer?.getChannelData(0).slice(8, 24).join(','));
      return start.apply(this, args);
    };
  }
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
    return {meta: meta.map(({thumbnail, ...record}) => record), blobs: blobs.map(({id, original, type}) => ({id, size: original instanceof Blob ? original.size : original.byteLength, type: original.type ?? type, serialized: !(original instanceof Blob)})),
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
    expect(page.locator('#siteHeader nav a[aria-current="location"]')).to_have_attribute("href", "/zh/tools/" if zh else "/tools/")
    expect(page.locator('#tool-status')).to_have_count(0)
    links = page.locator('head link[rel="alternate"][hreflang]').evaluate_all(
        "nodes => Object.fromEntries(nodes.map(link => [link.hreflang, new URL(link.href).pathname]))"
    )
    assert links == {"en": PATH, "zh-CN": PATH + "zh/", "x-default": PATH}, links
    page.locator('.skip-link[href="#main"]').press("Enter")
    expect(page.locator("main#main")).to_be_focused()
    page.evaluate("history.replaceState(null, '', location.pathname)")
    guide = page.locator('details[data-tool-guide="kannmu-stash"] > summary')
    expect(guide).to_have_text("快速上手" if zh else "Quick start")
    expect(page.locator(".tool-guide-body")).to_be_hidden()
    guide.press("Space")
    expect(page.locator(".tool-guide-body")).to_be_visible()
    guide.press("Enter")
    expect(page.locator(".tool-guide-body")).to_be_hidden()
    no_overflow(page)


def check_theme(page, expected):
    theme = page.locator("#siteHeader #themeToggle")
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
    assert cards(page, "image").locator("img").evaluate("async img => { await img.decode(); return [img.naturalWidth, img.naturalHeight]; }") == list(IMAGE_SIZE)
    expect(cards(page, "file")).to_contain_text(FILE_NAME)
    expect(cards(page, "table").locator(".stash-mini-grid")).to_contain_text("North Jetty")
    expect(cards(page, "color").locator(".stash-swatch")).to_be_visible()


def check_duplicate(page):
    item = next(record for record in page.evaluate(DB_SNAPSHOT)["meta"] if record["originalText"] == TEXT)
    page.wait_for_function("last => Date.now() > last", arg=item["lastUsedAt"])
    paste(page, TEXT, 7)
    expect(page.locator(TOAST)).to_have_text('Already saved · found it')
    refreshed = next(record for record in page.evaluate(DB_SNAPSHOT)["meta"] if record['id'] == item['id'])
    assert refreshed['lastUsedAt'] > item['lastUsedAt']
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
    for query, kind in (("ＣＯＡＳＴＡＬ patterns", "text"), ("North sensors", "code"), ("field-guide chapter", "url"),
                        ("Harbor 7 kt", "table"), ("station-reference", "file")):
        search(page).fill(query)
        expect(cards(page, kind)).to_have_count(1)
        expect(cards(page)).to_have_count(1)
        assert cards(page, kind).locator("mark").count(), query
    search(page).fill("north nonexistent")
    expect(page.locator(".stash-empty")).to_contain_text("No matches")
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
    expect(label(modal, "Close")).to_be_focused()
    expect(label(modal, "Original")).to_be_hidden()
    expect(label(modal, "Copy")).to_have_class(re.compile(r"kt-key--signal"))
    expect(editor).to_have_value(TEXT)
    label(modal, "Layout").press("Enter")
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
    label(modal, "Note").click()
    modal.get_by_role("textbox", name="Note").fill(NOTE)
    expect(page.locator(".stash-dialog :focus-visible")).to_have_count(1)
    # Clipboard failure should provide the actual content in a selected, named field.
    page.evaluate("window.stashQA.denyClipboard = true")
    modal.get_by_role("button", name="Copy", exact=True).press("Enter")
    manual = modal.get_by_role("textbox", name="Text to copy manually")
    expect(manual).to_have_value(TEXT_EDIT)
    expect(manual).to_be_focused()
    expect(modal.locator(TOAST)).to_have_text("Select and copy the text")
    expect(modal.locator(".kt-toast-live")).to_have_text("Select and copy the text")
    page.evaluate("window.stashQA.denyClipboard = false")
    close_detail(page, modal, control)
    expect(page.locator(".stash-app .kt-toast-live")).to_have_count(1)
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
    expect(modal.locator(TOAST)).to_contain_text("Invalid JSON")
    page.keyboard.press("Control+Z")
    expect(editor).to_have_value(formatted)
    close_detail(page, modal, control)


    modal, control = open_detail(page, "table")
    modal.get_by_role("button", name="CSV", exact=True).click()
    assert modal.locator("textarea.stash-editor").input_value().splitlines() == [
        "Station,Wind", "North Jetty,12 kt", "Harbor Road,7 kt",
    ]
    close_detail(page, modal, control)

    modal, control = open_detail(page, "color")
    modal.get_by_role("button", name="Copy RGB").press("Enter")
    expect(modal.locator(TOAST)).to_have_text("Copied")
    assert re.fullmatch(r"rgb\(23,? 126,? 114\)", page.evaluate("stashQA.clipboardWrites.at(-1).value"))
    sliders = modal.get_by_role('slider')
    alpha = modal.get_by_role('slider', name='Opacity')
    alpha.fill('35')
    expect(alpha).to_have_value('35')
    editor = modal.locator('textarea.stash-editor')
    expect(editor).to_have_value(re.compile(r',\s*0\.35\)'))
    label(modal, 'Undo').press('Enter')
    expect(alpha).to_have_value('100')
    editor.fill('rgba(10, 20, 30, 0.317)')
    expect(alpha).to_have_value('32')
    expect(sliders.first).to_have_value('8')
    close_detail(page, modal, control)


def preview_digest(canvas, u, v, radius=5):
    return canvas.evaluate("""async (node, [u, v, radius]) => {
      await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame);
      const x = Math.round(node.width * u), y = Math.round(node.height * v);
      const pixels = node.getContext('2d').getImageData(x - radius, y - radius, radius * 2 + 1, radius * 2 + 1).data;
      return pixels.reduce((acc, channel) => Math.imul(acc ^ channel, 16777619) >>> 0, 2166136261);
    }""", [u, v, radius])


def current_image(page, include_thumbnail=False):
    return page.evaluate("""async ({id, include}) => {
      const result = request => new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const db = await result(indexedDB.open('kannmu-stash'));
      try {
        const {thumbnail, ...record} = await result(db.transaction('items_meta').objectStore('items_meta').get(id));
        return include ? {...record, thumbnail} : record;
      } finally { db.close(); }
    }""", {'id': cards(page, 'image').get_attribute('data-id'), 'include': include_thumbnail})


def wait_image_change(page, previous):
    deadline = perf_counter() + 4
    while perf_counter() < deadline:
        item = current_image(page)
        if item['revision'] > previous['revision']:
            return item
        page.wait_for_timeout(35)
    raise AssertionError(f"Image revision {previous['revision']} was not saved")


def check_image(page, *, zh=False, comprehensive=True):
    modal, control = open_detail(page, "image", touch=zh)
    image_editor = modal.locator(".stash-img")
    board = image_editor.locator(".stash-img-board")
    canvas = image_editor.locator(".stash-img-preview")
    overlay = image_editor.locator(".stash-img-overlay")
    expect(board).to_be_visible()
    page.wait_for_function("document.querySelector('.stash-img-preview').width > 300 || innerWidth < 400")
    preview_digest(canvas, .5, .5)
    original = current_image(page, include_thumbnail=True)
    assert original["imageState"] is None and not original["editedText"]
    tool = lambda name: image_editor.locator(f'button[data-tool="{name}"]')

    def pointer(u, v):
        frame = board.bounding_box()
        assert frame and frame["width"] > 40 and frame["height"] > 30, frame
        return frame["x"] + u * frame["width"], frame["y"] + v * frame["height"]

    def drag(a, b, sample=None, *, cancel=False):
        before = preview_digest(canvas, *sample) if sample else None
        (ax, ay), (bx, by) = pointer(*a), pointer(*b)
        page.mouse.move(ax, ay)
        page.mouse.down()
        page.mouse.move(bx, by, steps=4)
        if sample:
            assert preview_digest(canvas, *sample) != before, f"No live pixels changed at {sample}"
        if cancel:
            page.keyboard.press("Escape")
            expect(modal).to_be_visible()
        page.mouse.up()

    def draw(name, a, b, sample):
        previous = current_image(page)
        tool(name).click()
        drag(a, b, sample)
        expect(tool(name)).to_have_attribute("aria-pressed", "true")
        return wait_image_change(page, previous)

    if comprehensive:
        first = draw('mosaic', (.06, .53), (.28, .84), (.16, .69))
        drag((.31, .54), (.46, .74), (.38, .68))
        next_state = wait_image_change(page, first)['imageState']
        assert len(next_state['layers']) == 2, (first['imageState'], next_state)
        expect(tool('mosaic')).to_have_attribute("aria-pressed", "true")
        draw('blur', (.67, .39), (.9, .75), (.75, .48))
        draw('rect', (.07, .13), (.27, .33), (.16, .13))
        draw('ellipse', (.68, .10), (.88, .31), (.78, .10))
        draw('arrow', (.32, .19), (.55, .38), (.439, .285))
        record = draw('highlight', (.49, .67), (.62, .88), (.56, .74))
        actual = [layer['type'] for layer in record['imageState']['layers']]
        assert actual == ['mosaic', 'mosaic', 'blur', 'rect', 'ellipse', 'arrow', 'highlight'], actual
        for name, a, b, sample in (
                ('mosaic', (.16, .69), (.22, .71), (.12, .55)),
                ('blur', (.77, .52), (.82, .59), (.74, .44)),
                ('rect', (.16, .23), (.19, .28), (.16, .13)),
                ('arrow', (.44, .29), (.47, .34), (.439, .285))):
            tool('select').click()
            before = record
            drag(a, b, sample)
            record = wait_image_change(page, before)
            old = next(layer for layer in before['imageState']['layers'] if layer['type'] == name)
            new = next(layer for layer in record['imageState']['layers'] if layer['id'] == old['id'])
            assert new['x'] > old['x'] and new['y'] > old['y'], (name, old, new)
        line = next(layer for layer in record['imageState']['layers'] if layer['type'] == 'arrow')
        drag((line['x2']/320, line['y2']/200), (.64, .54))
        record = wait_image_change(page, record)
        end = next(layer for layer in record['imageState']['layers'] if layer['id'] == line['id'])
        assert [end['x'], end['y']] == [line['x'], line['y']] and end['x2'] > line['x2'] and end['y2'] > line['y2']
        rectangle = next(layer for layer in record['imageState']['layers'] if layer['type'] == 'rect')
        page.mouse.click(*pointer((rectangle['x']+8)/320, (rectangle['y']+12)/200))
        corner = ((rectangle['x']+rectangle['width'])/320, (rectangle['y']+rectangle['height'])/200)
        drag(corner, (corner[0]+.10, corner[1]+.05))
        record = wait_image_change(page, record)
        resized = next(layer for layer in record['imageState']['layers'] if layer['id'] == rectangle['id'])
        assert resized['width'] > rectangle['width'] and resized['height'] > rectangle['height']
        tool('mosaic').click()
        drag((.08, .36), (.24, .45), cancel=True)
        assert current_image(page)['imageState']['layers'] == record['imageState']['layers']

        tool('text').click()
        before = preview_digest(canvas, .49, .49, 42)
        page.mouse.click(*pointer(.45, .41))
        inline = image_editor.locator('.stash-img-inline-editor')
        expect(inline).to_be_focused()
        inline.fill('Tide')
        assert preview_digest(canvas, .49, .49, 42) != before, 'Draft text did not paint onto the canvas'
        inline.press('Escape')
        expect(inline).to_have_count(0)
        expect(modal).to_be_visible()
        page.mouse.click(*pointer(.44, .41))
        inline.fill('Tide map')
        inline.press('Enter')
        expect(tool('text')).to_have_attribute('aria-pressed', 'true')
        record = wait_image_change(page, record)
        text = next(layer for layer in record['imageState']['layers'] if layer['type'] == 'text')
        tool('select').click()
        drag(((text['x'] + 32)/320, (text['y'] + 10)/200), (.99, .98), (.51, .49, 35))
        record = wait_image_change(page, record)
        moved = next(layer for layer in record['imageState']['layers'] if layer['id'] == text['id'])
        assert text['x'] < moved['x'] < 310 and text['y'] < moved['y'] < 180, moved
        page.keyboard.press('Escape')
        expect(modal).to_be_visible()

    tool('crop').click()
    expect(overlay).to_have_attribute("data-tool", "crop")
    record = current_image(page)
    drag((.09, .12), (.87, .84))
    record = wait_image_change(page, record)
    crop = record['imageState']['crop']
    assert 20 < crop['x'] < 35 and 220 < crop['width'] < 260, crop
    drag(((crop['x'] + crop['width'])/320, (crop['y'] + crop['height'])/200), (.82, .79))
    record = wait_image_change(page, record)
    smaller = record['imageState']['crop']
    assert smaller['width'] < crop['width'] and smaller['height'] < crop['height'], smaller
    if comprehensive:
        top = ((smaller['x'] + smaller['width']/2)/320, smaller['y']/200)
        drag(top, (top[0], top[1] + .05))
        record = wait_image_change(page, record)
        shorter = record['imageState']['crop']
        assert shorter['width'] == smaller['width'] and shorter['height'] < smaller['height']
    scale = image_editor.get_by_role('combobox', name='裁剪比例' if zh else 'Aspect ratio')
    scale.select_option('1:1')
    record = wait_image_change(page, record)
    square = record['imageState']['crop']
    assert square['width'] == square['height']
    center = ((square['x'] + square['width']/2)/320, (square['y'] + square['height']/2)/200)
    drag(center, (center[0]+.06, center[1]-.02))
    record = wait_image_change(page, record)
    crop = record['imageState']['crop']
    assert crop['x'] > square['x'] and crop['width'] == square['width']
    label(modal, 'Undo', '撤销').press('Enter')
    expect(label(modal, 'Redo', '重做')).to_be_enabled()
    label(modal, 'Redo', '重做').press('Enter')

    if not comprehensive:
        tool('rect').click()
        overlay.press('Enter')  # keyboard equivalent to drawing with a pointer
        expect(tool('rect')).to_have_attribute('aria-pressed', 'true')
    tool('select').click()
    if not comprehensive:
        overlay.press('Escape')  # clear selection, not the dialog
        expect(modal).to_be_visible()
    zoom_in = label(modal, 'Zoom in', '放大')
    board = modal.locator('.stash-img-board')
    expect(board).to_be_visible()
    fit = label(modal, 'Fit canvas', '适合画布')
    fit.click()
    preview_digest(canvas, .5, .5)
    width = lambda: board.bounding_box()['width']
    before = width()
    label(modal, 'Zoom out', '缩小').click()
    preview_digest(canvas, .5, .5)
    smaller = width()
    assert smaller < before * .9, (smaller, before)
    page.mouse.move(*pointer(.5, .5))
    page.mouse.wheel(0, -50)
    preview_digest(canvas, .5, .5)
    nearer = width()
    assert nearer > smaller + 2, (nearer, smaller)
    zoom_in.click()
    preview_digest(canvas, .5, .5)
    assert width() > nearer + 2
    fit.click()
    preview_digest(canvas, .5, .5)
    assert abs(width() - before) <= 1
    output = modal.locator('[data-action="detail-download"]')
    filename, data = download(page, output)
    assert filename.endswith('-edited.png') and data.startswith(b"\x89PNG\r\n\x1a\n"), filename
    assert struct.unpack_from('>II', data, 16) == (crop['width'], crop['height']) and data != IMAGE
    label(modal, 'Original', '原件').press('Enter')
    assert download(page, output) == (IMAGE_NAME, IMAGE), 'Original image bytes changed'
    label(modal, 'Current', '当前').press('Enter')
    no_overflow(page)
    assert modal.evaluate("""el => {
      const body = el.querySelector('.stash-dialog-body');
      return el.scrollHeight <= el.clientHeight + 1 && body.scrollHeight <= body.clientHeight + 1;
    }"""), 'Image dialog has redundant scrolling'
    close_detail(page, modal, control)
    thumb = cards(page, 'image').locator('img')
    assert thumb.evaluate("async img => { await img.decode(); return [img.naturalWidth, img.naturalHeight]; }") == [crop['width'], crop['height']]
    current = current_image(page, include_thumbnail=True)
    assert current['thumbnailCurrent'] and current['thumbnail'] != original['thumbnail']
    assert thumb.get_attribute('src') == current['thumbnail']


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
    expect(page.locator(TOAST)).to_contain_text("Already saved")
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
    expect(modal.locator(".stash-storage-total")).to_contain_text(re.compile(r"[0-9]+.*B"))
    expect(modal.locator(".stash-storage-types progress").first).to_be_visible()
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
        expect(page.locator(TOAST)).to_contain_text("not a valid Kannmu Stash backup")
        expect(cards(page)).to_have_count(1)
        for restored, skipped in ((8, 0), (0, 8)):
            restore_picker(page, backup)
            modal = page.get_by_role("dialog", name="Restore backup")
            expect(modal).to_contain_text("qa-stash.zip")
            modal.get_by_role("button", name="Merge backup").press("Enter")
            expect(page.locator(TOAST)).to_have_text(f"Restored {restored} items. Skipped {skipped} duplicates.")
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
    assert all(blob['serialized'] for blob in snapshot['blobs']), 'Binary inputs are stored in portable IndexedDB form'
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
        check_image(page, zh=True, comprehensive=False)
        for zh, next_path in ((False, PATH), (True, PATH + "zh/")):
            page.locator("#siteHeader [data-tool-language]").press("Enter")
            expect(page).to_have_url(session.base + next_path)
            check_shell(page, zh=zh)
            expect(cards(page)).to_have_count(2)
            no_overflow(page)
        page.set_viewport_size({"width": 375, "height": MOBILE["height"]})
        no_overflow(page)


def check_landscape(browser, base):
    with Session(browser, base, viewport={"width": 667, "height": 375}, has_touch=True, is_mobile=True) as session:
        page = session.open(zh=True)
        seed_samples(page)
        topbar = page.locator(".stash-topbar")
        assert topbar.evaluate("node => getComputedStyle(node).position") == "relative", "Short landscape must keep the workspace unpinned"
        control = cards(page, "image").locator('[data-action="open-item"]')
        control.tap()
        modal = page.locator("dialog[data-item-id][open]")
        expect(modal).to_be_visible()
        stage = modal.locator(".stash-img-stage")
        expect(stage).to_be_visible()
        assert stage.evaluate("node => node.clientHeight") >= 165, "Short landscape must reserve usable height for the image canvas"
        preview = modal.locator(".stash-img-preview")
        assert preview.evaluate("node => node.height") >= 125, "Short landscape canvas should render the image at a usable preview size"
        zoom = modal.locator(".stash-img-zoom")
        assert zoom.bounding_box()["x"] >= stage.bounding_box()["x"] + stage.bounding_box()["width"], "Zoom keys must stay off the short canvas"
        toolbar = modal.locator(".stash-img-toolbar")
        assert toolbar.evaluate("node => getComputedStyle(node).flexWrap") == "nowrap", "Short landscape tools should remain one tactile row"
        no_overflow(page)
        print("Landscape: short viewport unpins filters, keeps editor tools compact, and reserves a useful touch canvas", flush=True)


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
        session.context.new_cdp_session(page).send("Network.clearBrowserCache")
        session.context.set_offline(True)
        privacy_icon = "document.querySelector('[data-kt-privacy-link] use')?.getBBox().width > 0"
        response = page.reload(wait_until="domcontentloaded")
        assert response and response.from_service_worker
        expect(cards(page, "text")).to_contain_text("Offline workspace item")
        page.wait_for_function(privacy_icon)
        page.locator("#siteHeader [data-tool-language]").press("Enter")
        expect(page.locator("html")).to_have_attribute("lang", "zh-CN")
        expect(cards(page, "text")).to_contain_text("Offline workspace item")
        page.wait_for_function(privacy_icon)
        paste(page, URL, 2)
        modal, control = open_detail(page, "url")
        modal.get_by_role("button", name="二维码", exact=True).click()
        expect(modal.get_by_role("img", name="所选链接的二维码")).to_be_visible()
        close_detail(page, modal, control)
        assert transfer(page, "drop", files=[(IMAGE_NAME, "image/png", IMAGE)], target=APP)
        expect(cards(page, "image")).to_have_count(1)
        check_image(page, zh=True, comprehensive=False)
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


def check_webkit_storage(browser, base):
    with Session(browser, base, viewport=MOBILE, has_touch=True, is_mobile=True) as session:
        page = session.open(zh=True)
        inputs = [(IMAGE_NAME, "image/png", IMAGE), (FILE_NAME, "text/plain", FILE)]
        assert transfer(page, "drop", files=inputs, target=APP), "WebKit did not accept a local file drop"
        expect(cards(page, "image")).to_have_count(1)
        expect(cards(page, "file")).to_have_count(1)
        snapshot = page.evaluate(DB_SNAPSHOT)
        rows = {row["name"]: row for row in snapshot["meta"]}
        expected = {IMAGE_NAME: ("image/png", IMAGE), FILE_NAME: ("text/plain", FILE)}
        assert set(rows) == set(expected), rows
        assert all(blob["serialized"] for blob in snapshot["blobs"]), snapshot["blobs"]
        for name, (kind, original) in expected.items():
            row = rows[name]
            actual = page.evaluate("""async ({id, instance}) => {
              const { openStash } = await import('/tools/kannmu-stash/app/assets/store.mjs');
              const db = await openStash();
              const blob = await db.blob(id, instance);
              return {type: blob?.type, name: blob?.name ?? '', bytes: [...new Uint8Array(await blob.arrayBuffer())]};
            }""", {"id": row["id"], "instance": row["instance"]})
            assert (actual["type"], actual["name"], bytes(actual["bytes"])) == (kind, name, original), name
        page.reload(wait_until="domcontentloaded")
        expect(cards(page, "image")).to_have_count(1)
        modal, control = open_detail(page, "image", touch=True)
        expect(modal.locator(".stash-img")).to_be_visible()
        close_detail(page, modal, control)
        print("WebKit: dropped image and file persist losslessly across reloads.", flush=True)


def check_svg(browser, base):
    with Session(browser, base) as session:
        page = session.open()
        paste(page, SVG, 1)
        card = cards(page, 'svg')
        expect(page.locator('.stash-filters')).to_be_hidden()
        expect(card.locator('img')).to_be_visible()
        assert card.locator('img').evaluate("async img => { await img.decode(); return [img.naturalWidth, img.naturalHeight]; }") == [800, 400]
        expect(page.locator('.stash-card svg rect')).to_have_count(0)  # Graphic is not inline DOM.
        copy_image = card.locator('[data-action="copy-item"]')
        copy_image.press('Enter')
        expect(page.locator(TOAST)).to_have_text('Image copied')
        expect(copy_image).to_have_attribute('data-copied', '')
        assert page.evaluate('stashQA.clipboardWrites.at(-1).width') == 1600
        card.locator('[data-action="copy-source"]').press('Enter')
        expect(page.locator(TOAST)).to_have_text('Copied')
        assert page.evaluate('stashQA.clipboardWrites.at(-1).value') == SVG

        modal, control = open_detail(page, 'svg')
        preview = modal.get_by_role('img', name='SVG preview')
        expect(preview).to_be_visible()
        expect(label(modal, 'Original')).to_be_hidden()
        label(modal, 'Source').press('Enter')
        source = modal.get_by_role('textbox', name='Item content')
        expect(source).to_be_focused()
        expect(source).to_have_value(SVG)
        updated = SVG.replace('#b85b39', '#273f44')
        source.fill(updated)
        label(modal, 'Graphic').click()
        expect(preview).to_be_visible()
        expect(label(modal, 'Current')).to_have_attribute('aria-pressed', 'true')
        assert preview.evaluate("""async img => {
          await img.decode(); const canvas = new OffscreenCanvas(2, 2), ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, 2, 2); return ctx.getImageData(1,1,1,1).data[2] > 45;
        }""")
        label(modal, 'Original').click()
        label(modal, 'Copy source').click()
        expect(modal.locator(TOAST)).to_have_text('Copied')
        assert page.evaluate('stashQA.clipboardWrites.at(-1).value') == SVG
        label(modal, 'Current').click()
        fmt = modal.get_by_role('combobox', name='Download format')
        resolution = modal.get_by_role('combobox', name='Image resolution')
        download_key = modal.locator('[data-action="detail-download"]')
        assert resolution.input_value() == '2'
        resolution.select_option('1')
        name, png = download(page, download_key)
        assert name.endswith('.png') and struct.unpack_from('>II', png, 16) == (800, 400)
        resolution.select_option('4')
        _, png = download(page, download_key)
        assert struct.unpack_from('>II', png, 16) == (3200, 1600)
        fmt.select_option('jpg')
        resolution.select_option('custom')
        edge = modal.get_by_role('spinbutton', name='Long edge in pixels')
        edge.fill('1024')
        name, jpg = download(page, download_key)
        assert name.endswith('.jpg') and jpg[:2] == b'\xff\xd8'
        w, h, background = page.evaluate("""async input => {
          const bytes = Uint8Array.from(atob(input), ch => ch.charCodeAt(0));
          const image = await createImageBitmap(new Blob([bytes], {type:'image/jpeg'}));
          const canvas = new OffscreenCanvas(1, 1), ctx = canvas.getContext('2d');
          ctx.drawImage(image, 0, 0); const white = ctx.getImageData(0,0,1,1).data[0];
          const size = [image.width, image.height, white]; image.close(); return size;
        }""", base64.b64encode(jpg).decode('ascii'))
        assert [w, h] == [1024, 512] and background > 245, (w, h, background)
        label(modal, 'Copy image').click()
        expect(modal.locator(TOAST)).to_have_text('Image copied')
        assert page.evaluate('stashQA.clipboardWrites.at(-1).width') == 1024
        edge.fill('4097')
        download_key.click()
        expect(modal.locator(TOAST)).to_have_text('Choose a smaller image size')
        fmt.select_option('svg')
        expect(resolution).to_be_hidden()
        name, svg = download(page, download_key)
        assert name.endswith('.svg') and b'#273f44' in svg and b'viewBox="0 0 24 12"' in svg
        assert not any(token in svg for token in (b'onload', b'script', b'example.invalid', b'<image'))
        label(modal, 'Source').click()
        source.fill('<svg viewBox="0 0 1 1"><rect></svg>')
        label(modal, 'Graphic').click()
        expect(modal.locator('.stash-svg-invalid')).to_have_text('Invalid SVG')
        label(modal, 'Source').click()
        source.fill(updated)
        close_detail(page, modal, control)
        page.reload(wait_until='domcontentloaded')
        expect(card.locator('img')).to_be_visible()
        assert not session.external, session.external
        expect(action(page, 'storage')).to_be_enabled()
        modal = open_storage(page)
        _, stored = download(page, modal.locator('[data-action="backup-zip"]'))
        with zipfile.ZipFile(io.BytesIO(stored)) as archive:
            record = json.loads(archive.read('manifest.json'))['items'][0]
            assert record['originalType'] == 'svg'
            assert archive.read(record['original']).decode() == SVG and archive.read(record['edited']).decode() == updated
        print('SVG: isolated preview, editable source, clipboard PNG, all export formats/densities, limits and backup passed', flush=True)


def check_native_clipboard(browser, base):
    # Use a separate headless browser context with the real Clipboard API.
    with browser.new_context(permissions=['clipboard-read', 'clipboard-write'], service_workers='block') as context:
        page = context.new_page()
        page.add_init_script("sessionStorage.setItem('kannmu:detected-language', 'en')")
        # Pin the locale before navigation so automatic detection cannot cancel
        # this direct, non-Session load halfway through module initialization.
        page.goto(base + PATH + '?lang=en', wait_until='load')
        expect(search(page)).to_be_enabled()
        paste(page, '<svg viewBox="0 0 30 10"><rect width="30" height="10"/></svg>', 1)
        cards(page, 'svg').locator('[data-action="copy-item"]').press('Enter')
        expect(page.locator(TOAST)).to_have_text('Image copied')
        result = page.evaluate("""async () => {
          const result = (await navigator.clipboard.read()).find(row => row.types.includes('image/png'));
          const bitmap = await createImageBitmap(await result.getType('image/png'));
          const {width, height} = bitmap; bitmap.close(); return [width, height];
        }""")
        assert result == [1600, 534], result
        print('Native Chromium clipboard: read back the 1600 × 534 PNG', flush=True)


def check_feedback(browser, base):
    with Session(browser, base, reduced_motion='no-preference') as session:
        page = session.open()
        toast = page.locator(TOAST)
        key = page.locator('[data-site-sound]')
        expect(key).to_have_attribute('aria-pressed', 'true')
        expect(page.locator('.stash-filters')).to_be_hidden()
        assert page.evaluate('stashQA.sounds.length') == 0
        page.evaluate("stashQA.clipboardText = 'A shoreline pinned to the board'")
        action(page, 'paste').click()
        expect(toast).to_have_text('Saved 1 item')
        page.wait_for_function('stashQA.sounds.length === 1')
        assert transfer(page, 'dragover', text='A second note from a website', target='body')
        expect(page.locator('.stash-drop-zone')).to_be_visible()
        assert transfer(page, 'drop', text='A second note from a website', target='body')
        expect(cards(page)).to_have_count(2)
        expect(page.locator('.stash-drop-zone')).to_be_hidden()
        expect(page.locator('.stash-filters')).to_be_hidden()
        card = cards(page, 'text').filter(has_text='shoreline')
        identity = card.get_attribute('data-id')
        paste(page, 'A shoreline pinned to the board', 2)
        expect(toast).to_have_text('Already saved · found it')
        expect(card).to_have_class(re.compile(r'\bstash-highlight\b'))
        expect(page.locator(TOAST)).to_have_count(1)

        page.locator('main').focus()
        card.hover()
        expect(card.locator('[data-action="copy-item"]')).to_be_visible()
        page.keyboard.press('Control+C')
        expect(toast).to_have_text('Copied')
        expect(card.locator('[data-action="copy-item"]')).to_have_attribute('data-copied', '')
        page.wait_for_timeout(1150)
        page.keyboard.press('Control+C')
        page.wait_for_timeout(1150)
        expect(toast).to_be_visible()  # Replacement restarted the clock.
        expect(toast).to_be_hidden(timeout=2800)
        favorite = card.locator('[data-action="favorite-item"]')
        favorite.press('Enter')
        expect(favorite).to_have_attribute('aria-pressed', 'true')
        second = cards(page, 'text').filter(has_text='second note')
        next_favorite = second.locator('[data-action="favorite-item"]')
        next_favorite.press('Enter')
        expect(next_favorite).to_have_attribute('aria-pressed', 'true')
        # Drag uses a dedicated payload so the external drop veil does not steal it.
        node = second.element_handle()
        assert card.evaluate("""(from, to) => {
          const dt = new DataTransfer(); from.dispatchEvent(new DragEvent('dragstart', {dataTransfer: dt, bubbles: true}));
          const r = to.getBoundingClientRect();
          to.dispatchEvent(new DragEvent('dragover', {dataTransfer: dt, clientX: r.right - 4, cancelable: true, bubbles: true}));
          const line = to.dataset.drop;
          to.dispatchEvent(new DragEvent('drop', {dataTransfer: dt, clientX: r.right - 4, cancelable: true, bubbles: true}));
          from.dispatchEvent(new DragEvent('dragend', {dataTransfer: dt, bubbles: true}));
          return line;
        }""", node) == 'after'
        expect(page.locator('.stash-favorites .stash-card').first).to_have_attribute('data-id', second.get_attribute('data-id'))
        expect(page.locator('.stash-drop-zone')).to_be_hidden()
        card.locator('[data-action="delete-item"]').press('Enter')
        expect(card).to_have_count(0)
        undo = action(page, 'undo-delete')
        expect(undo).to_be_visible()
        expect(toast.locator('.kt-toast-progress')).to_be_visible()
        toast.hover()
        page.wait_for_timeout(5160)
        expect(undo).to_be_visible()  # Undo paused during pointer hover.
        undo.click()
        expect(card).to_have_attribute('data-id', identity)
        expect(toast).to_have_text('Restored')
        assert page.evaluate('new Set(stashQA.sounds).size') >= 6
        card.locator('[data-action="delete-item"]').press('Enter')
        expect(undo).to_be_visible()
        paste(page, 'A shoreline pinned to the board', 2)
        expect(card).to_have_attribute('data-id', identity)
        expect(undo).to_have_count(0)
        page.keyboard.press('Control+Z')
        expect(toast).to_have_text('Already saved · found it')
        expect(toast).to_be_hidden(timeout=3000)
        expect(undo).to_have_count(0)

        key.click()
        expect(key).to_have_attribute('aria-pressed', 'false')
        assert page.evaluate("localStorage.getItem('kannmu-ui-sound-muted')") == 'true'
        page.reload(wait_until='domcontentloaded')
        expect(key).to_have_attribute('aria-pressed', 'false')
        expect(cards(page)).to_have_count(2)
        card.locator('[data-action="copy-item"]').press('Enter')
        expect(toast).to_have_text('Copied')
        assert page.evaluate('stashQA.sounds.length') == 0
        expect(toast).to_be_hidden(timeout=3000)
        card.locator('[data-action="delete-item"]').press('Enter')
        expect(undo).to_be_visible()
        page.mouse.move(8, 8)
        expect(undo).to_be_hidden(timeout=6000)
        assert not any(row['id'] == identity for row in page.evaluate(DB_SNAPSHOT)['meta'])
        print('Feedback: singleton toast, expiry, hover pause, revive pruning, hover-copy, sound and persisted mute passed', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target", help="Built Astro directory or preview base URL")
    parser.add_argument("--chromium", help="Path to a Chromium executable")
    parser.add_argument("--channel", default="chromium", help="Playwright browser channel when --chromium is omitted")
    parser.add_argument("--cover-output", type=Path, help="Capture a 960 × 540 workspace WebP (requires Pillow)")
    parser.add_argument("--skip-offline", action="store_true", help="Skip the service-worker test")
    parser.add_argument("--native-clipboard", action="store_true", help="Read back a PNG through Chromium’s real Clipboard API")
    parser.add_argument("--webkit-storage", action="store_true", help="Verify file and image persistence with the available WebKit browser")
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
            check_svg(browser, base)
            check_feedback(browser, base)
            if args.native_clipboard:
                check_native_clipboard(browser, base)
            if args.webkit_storage:
                webkit = runtime.webkit.launch()
                try:
                    check_webkit_storage(webkit, base)
                finally:
                    webkit.close()
            check_performance(browser, base, args.strict_perf)
            check_mobile(browser, base)
            check_landscape(browser, base)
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
