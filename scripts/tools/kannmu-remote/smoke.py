#!/usr/bin/env python3
"""Verify already-built Kannmu Remote pages, without building or using a desktop.

Python 3.10+; browser checks additionally require Playwright 1.48+ and Chromium.
Pass --site for a static artifact inventory or --url to reuse a preview origin.
"""

import argparse
from contextlib import contextmanager, nullcontext
from functools import partial
from html.parser import HTMLParser
from http.server import ThreadingHTTPServer
from pathlib import Path
import re
import runpy
from threading import Thread
from urllib.parse import unquote, urljoin, urlsplit


ROOT = Path(__file__).resolve().parents[3]
BASE = "/tools/kannmu-remote/"
PUBLIC_ORIGIN = "https://kannmu.com"
PAGES = {"en": BASE, "zh-CN": BASE + "zh/"}
FILES = {"index.html": "text/html", "zh/index.html": "text/html",
         "llms.txt": "text/plain", "style.css": "text/css"}
COPY = {
    "en": ("Kannmu Remote", "Connections are not open yet", "Windows host", "Browser controller",
           "What has been tested", "Quick start", "Local lab tests only", "Clean-network baseline"),
    "zh-CN": ("Kannmu Remote｜远程桌面", "连接暂未开放", "Windows 被控端", "浏览器主控端",
              "已完成哪些测试", "快速上手", "仅本机台架实验", "干净网络基线"),
}
DOWNLOAD_COPY = {
    "en": ("Check host downloads", "Host downloads", "The Windows installer has not been released yet."),
    "zh-CN": ("查看被控端下载状态", "被控端下载", "Windows 安装包尚未发布。"),
}
SHELL_SCRIPTS = {"/js/site-chrome.js", "/js/site-locale.js", "/js/site-webmcp.js",
                 "/js/site-search.js", "/js/site-prefetch.js", "/js/site-sound.mjs",
                 "/js/article-search.mjs", "/js/catalog-search.mjs", "/js/webmcp.mjs",
                 "/js/ui-sound.mjs", "/js/tactile-voices.mjs", "/tools/shared/dialog-events.mjs"}
SHELL_STYLES = {"/tools/shared/tool.css", "/tools/shared/tool-guide.css", "/css/site-chrome.css",
                "/css/site-transitions.css", "/css/locale-control.css", "/css/readability.css", "/css/site-palette.css"}
SHELL_BUTTONS = {"navBurger", "themeToggle", "searchOpen"}
SHELL_IMAGES = {"/favicon.ico", "/tools/shared/icons.svg"}
ADS_ORIGIN = "https://pagead2.googlesyndication.com"
ADS_SCRIPT = "/pagead/js/adsbygoogle.js"
FORBIDDEN_TAGS = {"form", "input", "select", "textarea", "video", "audio", "iframe", "object", "embed"}
PRIVATE = re.compile(
    r"(?:\bfile:/{1,3}|\b[a-z]:[\\/](?:Users|Data|Tmp|Temp)[\\/]"
    r"|(?:^|[/\\])(?:\.git|\.wrangler|node_modules|target[\\/]release)(?:[/\\]|\b)"
    r"|\b(?:local[/\\]tools[/\\]kannmu-remote|crates[/\\]host-daemon|apps[/\\]web-controller|apps[/\\]signaling-worker)\b"
    r"|\b(?:Cargo\.(?:toml|lock)|pnpm-lock\.yaml|\.dev\.vars)\b"
    r"|\b(?:host-daemon|kannmu-remote)[\w.-]*\.(?:exe|msi|msix|dmg|appimage|zip)\b"
    r"|\b(?:wss?|stun|turns?):(?:/|[a-z0-9])|\bhttps?://signal\.kannmu\.top\b)", re.I | re.M)
DEVELOPMENT = re.compile(r"(?:^|/)(?:@vite|@id|@fs|__vite_ping|__webpack_hmr|src|dev\.html)(?:/|$)|\.map$", re.I)
ACTIVE_JS = re.compile(r"\b(?:RTCPeerConnection|webkitRTCPeerConnection|RTCDataChannel|WebSocket|WebTransport|VideoDecoder|AudioContext|getDisplayMedia|getUserMedia|mediaDevices|serviceWorker)\b")


def require(condition, message):
    if not condition:
        raise AssertionError(message)


def origin(url):
    parts = urlsplit(url)
    return f"{parts.scheme.lower()}://{parts.netloc.lower()}"


def check_origin(url):
    parts = urlsplit(url)
    require(parts.scheme in ("http", "https") and parts.hostname and not parts.username and not parts.password
            and parts.path in ("", "/") and not parts.query and not parts.fragment,
            "--url must be an HTTP(S) origin with no path, query, credentials, or fragment")
    return origin(url)


def is_ad_script(url):
    return origin(url) == ADS_ORIGIN and urlsplit(url).path == ADS_SCRIPT


def safe_text(text, label):
    hit = PRIVATE.search(unquote(text))
    require(hit is None, f"{label}: private path, native artifact or endpoint: {hit.group() if hit else ''}")


class PublishedHTML(HTMLParser):
    """Check HTML independent of script execution, including dormant/preloaded assets."""

    def __init__(self, base, path):
        super().__init__(convert_charrefs=True)
        self.base, self.path = base, path
        self.sheets, self.alternates, self.machine = set(), {}, []
        self.download_links, self.download_headings, self.download_status = 0, 0, 0
        self.inline = None
        self.in_search = False

    def url(self, value):
        return urljoin(self.base + self.path, value)

    def handle_starttag(self, tag, raw_attrs):
        attrs = dict(raw_attrs)
        rel = set((attrs.get("rel") or "").lower().split())
        if tag == "dialog" and attrs.get("id") == "searchPage":
            self.in_search = True
        if tag in FORBIDDEN_TAGS:
            search_control = tag == "form" or (tag == "input" and attrs.get("id") == "search-input"
                                              and attrs.get("type") == "search")
            require(self.in_search and search_control, f"{self.path}: unexpected <{tag}>")
        if tag == "button":
            shell_button = attrs.get("id") in SHELL_BUTTONS or "data-site-sound" in attrs
            search_button = self.in_search and (attrs.get("id") == "searchClose" or "data-search-retry" in attrs)
            require(shell_button or search_button, f"{self.path}: unexpected action button")
        require(not any(a.startswith("on") or a == "download" for a in attrs),
                f"{self.path}: inline handler or download on <{tag}>")
        if attrs.get("id") == "host-download-link" or attrs.get("href") == "#host-download":
            require(tag == "a" and attrs.get("id") == "host-download-link"
                    and attrs.get("href") == "#host-download" and "target" not in attrs and "role" not in attrs,
                    f"{self.path}: unsafe host-download link")
            self.download_links += 1
        if attrs.get("id") == "host-download":
            require(tag == "h2" and attrs.get("tabindex") == "-1", f"{self.path}: download status target must be a focusable heading")
            self.download_headings += 1
        if "data-host-download-available" in attrs:
            require(tag == "section" and attrs["data-host-download-available"] == "false",
                    f"{self.path}: unexpected host download availability")
            self.download_status += 1
        if tag == "link":
            target = self.url(attrs.get("href") or "")
            part = urlsplit(target).path
            require(not (rel & {"manifest", "modulepreload", "prefetch", "preconnect"}) and
                    not ("preload" in rel and attrs.get("as") in {"script", "video", "audio", "fetch", "worker"}),
                    f"{self.path}: unexpected active resource hint: {target}")
            if "stylesheet" in rel:
                require(origin(target) == self.base and part in SHELL_STYLES | {BASE + "style.css"},
                        f"{self.path}: unexpected stylesheet: {target}")
                self.sheets.add(part)
            if "alternate" in rel and attrs.get("hreflang"):
                lang = attrs["hreflang"]
                require(lang not in self.alternates, f"{self.path}: duplicate hreflang {lang}")
                self.alternates[lang] = target
            if "alternate" in rel and attrs.get("type") == "text/plain":
                self.machine.append(target)
        if tag == "script":
            kind = (attrs.get("type") or "").lower()
            if kind == "application/ld+json":
                require("src" not in attrs, f"{self.path}: external JSON-LD script")
                return
            require(kind in {"", "module", "text/javascript", "application/javascript"},
                    f"{self.path}: unexpected script type {kind!r}")
            if attrs.get("src"):
                target = self.url(attrs["src"])
                require((origin(target) == self.base and urlsplit(target).path in SHELL_SCRIPTS)
                        or is_ad_script(target), f"{self.path}: unexpected executable asset: {target}")
            else:
                self.inline = []
        for a in ("href", "src", "srcset", "action", "poster", "data", "ping"):
            if value := attrs.get(a):
                safe_text(value, f"{self.path} {tag}[{a}]")
                require(not re.search(r"^\s*(?:javascript:|vbscript:)", value, re.I)
                        and not DEVELOPMENT.search(unquote(urlsplit(self.url(value)).path)),
                        f"{self.path}: unsafe or development resource: {value}")

    def handle_endtag(self, tag):
        if tag == "dialog":
            self.in_search = False
        if tag != "script" or self.inline is None:
            return
        script = "".join(self.inline)
        self.inline = None
        # Shared theme, navigation and search can bootstrap before the deferred scripts.
        is_theme = ".dataset.theme" in script and "prefers-color-scheme" in script
        is_discovery = "document.modelContext" in script and "/js/site-webmcp.js" in script
        def by_id(identifier):
            return any(f"getElementById({q}{identifier}{q})" in script for q in ("'", '"', "`"))
        is_navigation = all(by_id(id) for id in ("siteHeader", "siteNav", "navBurger"))
        is_search = all(by_id(id) for id in ("searchOpen", "searchPage"))
        require((is_theme or is_discovery or is_navigation or is_search) and not ACTIVE_JS.search(script),
                f"{self.path}: unexpected inline client/connection logic")

    def handle_data(self, text):
        if self.inline is not None:
            self.inline.append(text)


def check_html(text, base, path):
    safe_text(text, path)
    require(not text.lstrip().startswith("---") and not re.search(r"\{%|\{\{\s*(?:site|page|copy)\.", text),
            f"{path}: source template instead of built HTML")
    parser = PublishedHTML(base, path)
    parser.feed(text)
    parser.close()
    require(parser.download_links == parser.download_headings == parser.download_status == 1,
            f"{path}: missing or duplicate host-download status entry")
    require({BASE + "style.css", "/tools/shared/tool.css", "/tools/shared/tool-guide.css"} <= parser.sheets,
            f"{path}: missing business, shared shell or guide stylesheet")
    expected = PAGES | {"x-default": BASE}
    for lang, target in expected.items():
        require(parser.alternates.get(lang) in {base + target, PUBLIC_ORIGIN + target},
                f"{path}: missing or wrong hreflang {lang}")
    require(len(parser.machine) == 1 and parser.machine[0] in
            {base + BASE + "llms.txt", PUBLIC_ORIGIN + BASE + "llms.txt"}, f"{path}: missing llms.txt alternate")


def check_artifact(text, name, base):
    if name.endswith(".html"):
        check_html(text, base, BASE if name == "index.html" else PAGES["zh-CN"])
    elif name == "llms.txt":
        safe_text(text, name)
        require(text.lstrip().startswith("# Kannmu Remote") and BASE in text and PAGES["zh-CN"] in text,
                "llms.txt: missing heading or bilingual routes")
        require(re.search(r"\b300\b", text) and re.search(r"5\s*%", text), "llms.txt: missing scoped lab evidence")
        require(re.search(r"preview", text, re.I)
                and re.search(r"^\s*-\s*Connection available:\s*false\s*$", text, re.I | re.M)
                and re.search(r"^\s*-\s*Host download available:\s*false\s*$", text, re.I | re.M)
                and all(path + "#host-download" in text for path in PAGES.values())
                and "do not indicate that the project passed release acceptance" in text,
                "llms.txt: missing explicit preview, release or availability status")
    else:
        safe_text(text, name)
        require(".kr-overview" in text and not re.search(r"sourceMappingURL|@import\b", text, re.I),
                "style.css: missing overview style or contains an import/source map")


def check_directory(site):
    require(site.is_dir() and (site / "index.html").is_file(), f"Not a built site: {site}")
    tool = site / BASE.strip("/")
    require(tool.is_dir() and not tool.is_symlink() and tool.resolve().is_relative_to(site),
            f"Missing or unsafe preview output: {tool}")
    seen = set()
    for file in tool.rglob("*"):
        relative = file.relative_to(tool).as_posix()
        require(not file.is_symlink(), f"Unexpected symlink in public preview: {relative}")
        if file.is_dir():
            require(relative == "zh", f"Unexpected public preview directory: {relative}")
        else:
            require(file.is_file() and relative in FILES, f"Unexpected public preview asset: {relative}")
            seen.add(relative)
            check_artifact(file.read_text(encoding="utf-8"), relative, PUBLIC_ORIGIN)
    require(seen == FILES.keys(), f"Missing publish artifacts: {sorted(FILES.keys() - seen)}")


@contextmanager
def serve(site):
    # Reuse the repository server's MIME rules, notably JavaScript on Windows.
    venue = runpy.run_path(str(ROOT / "scripts/site/preview/serve-site.py"))["SiteHandler"]

    class QuietHandler(venue):
        def log_message(self, *_):
            pass

    with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=site)) as server:
        worker = Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}"
        finally:
            server.shutdown()
            worker.join()


API_PROBE = """() => {
  // Mute the shared interface sounds while probing for remote-media activity.
  localStorage.setItem('kannmu-ui-sound-muted', 'true');
  const calls = [];
  Object.defineProperty(globalThis, '__remoteQAAttempts', {value: calls});
  const guard = (target, key) => {
    if (!target || !(key in target)) return;
    Object.defineProperty(target, key, {configurable: true, value: function () {
      calls.push(key);
      throw new Error('Forbidden API in static preview: ' + key);
    }});
  };
  for (const key of ['WebSocket', 'WebTransport', 'EventSource', 'RTCPeerConnection',
       'webkitRTCPeerConnection', 'VideoDecoder', 'AudioContext', 'MediaRecorder', 'Worker', 'SharedWorker']) {
    guard(globalThis, key);
  }
  for (const key of ['getUserMedia', 'getDisplayMedia', 'enumerateDevices']) guard(navigator.mediaDevices, key);
  guard(navigator, 'webkitGetUserMedia');
  guard(navigator.serviceWorker, 'register');
}"""


def audit_network(context, base):
    violations = []

    def route_http(route):
        request = route.request
        url, kind = request.url, request.resource_type
        path = unquote(urlsplit(url).path)
        if kind == "script" and is_ad_script(url):
            route.abort()  # Shared optional advertising is not executed in this acceptance test.
            return
        if origin(url) == base and request.method == "GET":
            if path == "/site-locale" and kind == "fetch":
                route.fulfill(json={"language": "en"})  # Shared locale bootstrap, not a feature endpoint.
                return
            expected = {
                "document": set(PAGES.values()), "script": SHELL_SCRIPTS,
                "stylesheet": SHELL_STYLES | {BASE + "style.css"}, "image": SHELL_IMAGES,
                # Chromium reports some SVG sprites and icons as "other".
                "other": SHELL_IMAGES,
            }
            language_prefetch = path in PAGES.values() and request.headers.get("sec-purpose") == "prefetch"
            if path in expected.get(kind, set()) or language_prefetch:
                route.continue_()
                return
        violations.append(f"unexpected {request.method} {kind} {url}")
        route.abort()

    def route_socket(socket):
        violations.append(f"unexpected WebSocket {socket.url}")
        socket.close()

    context.route("**/*", route_http)
    context.route_web_socket("**/*", route_socket)
    context.add_init_script(f"({API_PROBE})();")
    return violations


def verify_document(page, lang, expect):
    title, availability, host, controller, tested, quick, local, clean = COPY[lang]
    expect(page.locator("html")).to_have_attribute("lang", lang)
    main = page.get_by_role("main")
    overview = main.locator('.kr-overview[data-remote-stage="development-preview"]')
    expect(overview).to_be_visible()
    expect(main.get_by_role("heading", level=1)).to_have_count(1)
    for name in (title, availability, host, controller, tested):
        expect(overview.get_by_role("heading", name=name, exact=True)).to_be_visible()
    expect(overview.locator(".kr-role h3")).to_have_count(2)
    evidence = overview.locator(".kr-validation")
    expect(evidence.get_by_text(local, exact=False)).to_be_visible()
    expect(evidence.locator("dl dd")).to_have_text("300")
    expect(evidence.locator("dl dt")).to_contain_text(re.compile(r"5\s*%"))
    gates = evidence.locator(".kr-checks li")
    expect(gates).to_have_count(3)
    expect(gates.filter(has_text=clean).locator("strong")).to_have_text("Not passed" if lang == "en" else "未通过")
    for expression in (r"3\s*%.*30", r"AVC"):
        expect(gates.filter(has_text=re.compile(expression, re.I)).locator("strong")).to_have_text("Passed" if lang == "en" else "通过")
    link_name, heading, status = DOWNLOAD_COPY[lang]
    download_link = overview.get_by_role("link", name=link_name, exact=True)
    expect(download_link).to_have_attribute("href", "#host-download")
    download_section = overview.locator('section[data-host-download-available="false"]')
    expect(download_section.get_by_role("heading", level=2, name=heading, exact=True)).to_be_visible()
    expect(download_section.get_by_text(status, exact=True)).to_be_visible()
    expect(overview.locator('a[href], button, [role="button"], [role="link"], [contenteditable], [onclick]')).to_have_count(1)
    expect(main.locator('form, input, video, audio, iframe, object, embed, a[download]')).to_have_count(0)
    expect(page.locator('a[download], link[rel="manifest"]')).to_have_count(0)
    require(page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1"),
            f"{lang}: horizontal page overflow")
    require(overview.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), f"{lang}: overview overflow")
    guide = main.locator('details.tool-guide[data-tool-guide="kannmu-remote"]')
    summary = guide.locator(":scope > summary")
    expect(summary).to_have_text(quick)
    content = guide.locator(f'.tool-guide-body > div[lang="{lang}"]')
    require(1 <= content.locator("ol li").count() <= 3, f"{lang}: malformed shared guide steps")
    return guide, summary, content


def tab_to(page, locator, limit=12):
    for _ in range(limit):
        page.keyboard.press("Tab")
        if locator.evaluate("el => el === document.activeElement"):
            return
    raise AssertionError(f"Not reachable through sequential Tab: {locator}")


def check_browser(base, chromium, channel):
    from playwright.sync_api import expect, sync_playwright

    palette = {}
    with sync_playwright() as pw:
        with pw.chromium.launch(headless=True, executable_path=chromium, channel=channel,
                                args=["--disable-background-networking"]) as browser:
            for lang, path in PAGES.items():
                other = "zh-CN" if lang == "en" else "en"
                for width, height in ((1440, 900), (360, 800)):
                    for color in ("light", "dark"):
                        for js in (True, False):
                            label = f"{lang} {width}px {color} JS {'on' if js else 'off'}"
                            with browser.new_context(viewport={"width": width, "height": height},
                                                     color_scheme=color, java_script_enabled=js,
                                                     service_workers="block", locale="en-US", accept_downloads=False) as ctx:
                                violations = audit_network(ctx, base)
                                page = ctx.new_page()
                                page.on("pageerror", lambda error: violations.append(f"page error: {error}"))
                                page.on("response", lambda reply: violations.append(f"HTTP {reply.status}: {reply.url}")
                                        if reply.status >= 400 else None)
                                page.on("download", lambda download: violations.append(f"download: {download.suggested_filename}"))
                                response = page.goto(base + path, wait_until="load")
                                require(response is not None and response.status == 200 and page.url == base + path,
                                        f"{label}: wrong response or unexpected navigation")
                                guide, summary, content = verify_document(page, lang, expect)
                                html = page.locator("html")
                                colors = page.locator("body").evaluate("el => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color]")
                                palette[lang, width, color, js] = colors
                                if color == "dark":
                                    light = palette[lang, width, "light", js]
                                    require(all(a != b for a, b in zip(light, colors)), f"{label}: dark palette did not change")
                                if js:
                                    expect(html).to_have_attribute("data-theme", color)
                                else:
                                    require(html.get_attribute("data-theme") is None,
                                            f"{label}: script-dependent theme should not be required")

                                tab_to(page, page.locator('a.skip-link[href="#main"]'))
                                page.keyboard.press("Enter")
                                expect(page.locator("#main")).to_be_focused()
                                download_link = page.locator("#host-download-link")
                                tab_to(page, download_link)
                                require(download_link.evaluate("el => el.matches(':focus-visible') && parseFloat(getComputedStyle(el).outlineWidth) > 0"),
                                        f"{label}: keyboard focus is not visibly indicated on download status link")
                                page.keyboard.press("Enter")
                                require(page.url == base + path + "#host-download", f"{label}: download status link left the page")
                                expect(page.locator("#host-download")).to_be_focused()
                                tab_to(page, summary)
                                require(summary.evaluate("el => el.matches(':focus-visible') && parseFloat(getComputedStyle(el).outlineWidth) > 0 && getComputedStyle(el).outlineStyle !== 'none'"),
                                        f"{label}: keyboard focus is not visibly indicated on guide")
                                expect(guide).not_to_have_attribute("open", "")
                                page.keyboard.press("Enter")
                                expect(guide).to_have_attribute("open", "")
                                expect(content.locator("p")).to_be_visible()
                                expect(summary).to_be_focused()
                                page.keyboard.press("Space")
                                expect(guide).not_to_have_attribute("open", "")
                                expect(summary).to_be_focused()

                                if js:
                                    require(page.evaluate("globalThis.__remoteQAAttempts") == [], f"{label}: unexpected socket/media API use")
                                language = page.locator(f'#siteHeader a[data-tool-language][hreflang="{other}"]')
                                expect(language).to_have_attribute("href", PAGES[other])
                                # Locale controls can preserve the current in-page fragment.
                                language.press("Enter")
                                page.wait_for_url(re.compile(re.escape(base + PAGES[other]) + r"(?:#host-download)?$"), wait_until="load")
                                expect(page.locator("html")).to_have_attribute("lang", other)
                                expect(page.locator("main .kr-overview")).to_be_visible()
                                if js:
                                    require(page.evaluate("globalThis.__remoteQAAttempts") == [], f"{label}: unexpected socket/media API use")
                                require(not violations, f"{label}: {violations}")
                            print(f"PASS browser {label}")


def fetch_artifacts(base):
    """Fetch only the four public URLs, with no redirects or broad crawler."""
    from urllib.request import HTTPRedirectHandler, Request, build_opener

    class NoRedirect(HTTPRedirectHandler):
        def redirect_request(self, *args, **kwargs):
            return None

    opener = build_opener(NoRedirect())
    for name, mime in FILES.items():
        path = BASE if name == "index.html" else PAGES["zh-CN"] if name == "zh/index.html" else BASE + name
        with opener.open(Request(base + path), timeout=10) as response:
            require(response.status == 200 and response.headers.get_content_type() == mime,
                    f"{path}: unexpected status or media type")
            payload = response.read(1024 * 1024 + 1)
            require(len(payload) <= 1024 * 1024, f"{path}: oversized preview artifact")
            check_artifact(payload.decode("utf-8"), name, base)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--site", type=Path, help="existing Astro output; includes exact public preview inventory")
    source.add_argument("--url", help="already running HTTP(S) origin; validates the four public responses")
    browser = parser.add_mutually_exclusive_group()
    browser.add_argument("--chromium", help="path to an installed Chromium/Chrome executable")
    browser.add_argument("--channel", help="Playwright Chromium browser channel, e.g. chrome")
    parser.add_argument("--assets-only", action="store_true", help="do not launch Chromium")
    args = parser.parse_args()
    try:
        if args.site:
            site = args.site.resolve()
            check_directory(site)
            print("PASS built preview inventory")
            if args.assets_only:
                return 0
            endpoint = serve(site)
        else:
            endpoint = nullcontext(check_origin(args.url))
        with endpoint as base:
            fetch_artifacts(base)
            print("PASS public HTTP artifacts")
            if not args.assets_only:
                check_browser(base, args.chromium, args.channel)
                print("PASS 16 headless Chromium profiles (English/Chinese, 1440/360 px, light/dark, JS on/off)")
    except (AssertionError, ValueError, OSError) as exc:
        parser.exit(1, f"FAIL {exc}\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
