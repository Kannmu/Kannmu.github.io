#!/usr/bin/env python3
"""Check the real Pages hostname, then optionally notify IndexNow of editorial changes."""

import argparse
import json
import re
import subprocess
import sys
import time
from html.parser import HTMLParser
from pathlib import Path, PurePosixPath
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from xml.etree import ElementTree as ET

ORIGIN = "https://kannmu.com"
BROWSER_ACCEPT = "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8"
CATALOG = "/tools/catalog.json"
GAME_CATALOG = "/games/catalog.json"
HUBS = {"/tools/": "/tools/datasets/", "/zh/tools/": "/zh/tools/datasets/"}
TOOL_SHELL = re.compile(r"src/render/static-tools/shells/([a-z0-9-]+)\.js")
GAME_SHELL = re.compile(r"src/render/static-games/shells/([a-z0-9-]+)\.js")
# Only named editorial sources belong here, not automated data snapshots.
TOOL_EDITORIAL_DATA = {}
SHARE_IMAGE = "/img/share/toolbox.png"
INDEXNOW = "https://api.indexnow.org/indexnow"
KEY_FILE = re.compile(r"[a-f0-9]{32}\.txt")
MAX_BATCH = 50


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *_):
        return None


HTTP = build_opener(NoRedirect())


class Page(HTMLParser):
    def __init__(self, body, url):
        super().__init__()
        self.url = url
        self.links = set()
        self.canonicals = []
        self.json_alternates = set()
        self.dataset_ids = set()
        self.meta = {}
        self.in_head = False
        self.feed(body.decode("utf-8"))

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "head":
            self.in_head = True
        if tag == "a" and attrs.get("href"):
            self.links.add(urljoin(self.url, attrs["href"]))
        if attrs.get("data-dataset-id"):
            self.dataset_ids.add(attrs["data-dataset-id"])
        if not self.in_head:
            return
        if tag == "link" and attrs.get("href"):
            href = urljoin(self.url, attrs["href"])
            rel = attrs.get("rel", "").split()
            if "canonical" in rel:
                self.canonicals.append(href)
            if "alternate" in rel and attrs.get("type") == "application/json":
                self.json_alternates.add(href)
        if tag == "meta":
            prop = attrs.get("property") or attrs.get("name")
            if prop and "content" in attrs:
                self.meta.setdefault(prop.lower(), []).append(attrs["content"])

    def handle_endtag(self, tag):
        if tag == "head":
            self.in_head = False


def need(condition, message):
    if not condition:
        raise ValueError(message)


def sitemap_urls(xml):
    rows = ET.fromstring(xml).findall("{*}url/{*}loc")
    urls = set()
    for row in rows:
        url = row.text or ""
        parsed = urlsplit(url)
        need(url.startswith(ORIGIN + "/") and parsed.netloc == urlsplit(ORIGIN).netloc
             and not parsed.query and not parsed.fragment and url not in urls,
             f"Invalid or duplicated sitemap URL: {url}")
        urls.add(url)
    need(urls, "No URLs in sitemap")
    return urls


def get(path, mime, *, accept=None):
    url = ORIGIN + path
    need(path.startswith("/") and not path.startswith("//"), f"Invalid public path: {path}")
    headers = {"User-Agent": "KannmuSite/1.0 (public release validation)"}
    if accept is not None:
        headers["Accept"] = accept
    request = Request(url, headers=headers)
    with HTTP.open(request, timeout=12) as response:
        actual_mime = response.headers.get_content_type()
        need(response.status == 200 and actual_mime in mime,
             f"Wrong status/MIME for {url}: {response.status} {actual_mime}")
        body = response.read(4 * 1024 * 1024 + 1)
        need(len(body) <= 4 * 1024 * 1024, f"Unexpected response size: {url}")
        return body, response.headers


def public_page(url):
    path = urlsplit(url).path
    body, headers = get(path, {"text/html"})
    page = Page(body, url)
    robots = page.meta.get("robots", []) + page.meta.get("bingbot", []) + headers.get_all("X-Robots-Tag", [])
    need(page.canonicals == [url], f"Missing exact self-canonical: {url} ({page.canonicals})")
    need(not re.search(r"\b(noindex|none)\b", " ".join(robots), flags=re.I), f"Non-indexable page: {url}")
    return page


def verify_homepage_formats():
    for path in ("/", "/zh/"):
        markdown, _ = get(path, {"text/markdown"}, accept="text/markdown")
        need(re.search(br"^# \S", markdown, re.MULTILINE), f"Expected a Markdown heading on {path}")
        html, _ = get(path, {"text/html"}, accept=BROWSER_ACCEPT)
        need(re.match(br"<!doctype\s+html\b", html.lstrip(), re.IGNORECASE), f"Expected an HTML document on {path}")


def verify_release(site, candidates):
    verify_homepage_formats()
    live_map = sitemap_urls(get("/sitemap.xml", {"application/xml", "text/xml"})[0])
    expected = json.loads((site / CATALOG.lstrip("/")).read_bytes())
    live = json.loads(get(CATALOG, {"application/json"})[0])
    need(live == expected, "Live catalog does not match the built catalog")
    datasets = [tool for tool in live["tools"] if tool.get("resources", {}).get("data")]
    ids = {tool["id"] for tool in datasets}
    data_urls = {url for tool in datasets for url in tool["resources"].values()}
    pages = {ORIGIN + path for path in (*HUBS, *HUBS.values())}
    need((pages | set(candidates)) <= live_map, "Built discovery page(s) not in the public sitemap")
    seen = {}
    for url in sorted(pages | set(candidates)):
        seen[url] = public_page(url)
    for directory, hub in HUBS.items():
        directory_page, hub_page = seen[ORIGIN + directory], seen[ORIGIN + hub]
        need(ORIGIN + hub in directory_page.links and ORIGIN + directory in hub_page.links,
             f"Missing directory and dataset cross-links: {directory}")
        need(hub_page.dataset_ids == ids and data_urls <= hub_page.links, f"Incomplete public dataset listing: {hub}")
        for page in (directory_page, hub_page):
            need(ORIGIN + CATALOG in page.json_alternates and ORIGIN + SHARE_IMAGE in page.meta.get("og:image", []),
                 f"Missing catalog or share image metadata: {page.url}")
    context = get("/llms.txt", {"text/plain"})[0].decode("utf-8")
    need(all(f"]({ORIGIN}{path})" in context for path in (CATALOG, *HUBS.values())), "Public citation guide has stale links")
    image = get(SHARE_IMAGE, {"image/png"})[0]
    need(image.startswith(b"\x89PNG\r\n\x1a\n") and image[16:24] == bytes.fromhex("000004b000000276"),
         "Public share image is not a 1200 by 630 PNG")
    print(f"Public discovery verified: {len(live_map)} sitemap URLs, {len(live['tools'])} tools, {len(ids)} datasets per locale.", flush=True)


def changed_routes(changes, sitemap, tools, games=()):
    """Map editorial paths to their separate Tool, Game and Gym catalog routes."""
    tool_urls = {tool["id"]: {tool["url"], *tool.get("localized_urls", {}).values()} for tool in tools}
    game_urls = {game["id"]: {game["url"], *game.get("localized_urls", {}).values()} for game in games}
    routes, catalog_urls = set(), set()
    for name in changes:
        if name == "src/render/site-content/home.js":
            routes.update(("/", "/zh/"))
        elif name in {"src/data/site/tools.json", "src/data/site/tool_editorial_en.yml",
                      "src/render/site-content/tools.js", "src/render/site-content/datasets.js"}:
            routes.update(HUBS)
            routes.update(HUBS.values())
        elif name == "src/data/site/games.yml":
            routes.update(("/games/", "/zh/games/"))
        elif name == "src/data/site/directory_illustrations.json":
            routes.update(("/tools/", "/zh/tools/", "/games/", "/zh/games/", "/gyms/", "/zh/gyms/"))
        elif name in {"docs/datasets.html", "docs/zh/datasets.html"}:
            routes.update(HUBS.values())
        elif name == "src/data/site/gyms.yml":
            routes.update(("/gyms/", "/zh/gyms/"))
        elif name == "src/layouts/Gym.astro":
            routes.update(("/gyms/wfc-spatial/", "/gyms/wfc-spatial/zh/"))
        elif name in TOOL_EDITORIAL_DATA:
            catalog_urls.update(tool_urls.get(TOOL_EDITORIAL_DATA[name], ()))
        elif shell := TOOL_SHELL.fullmatch(name):
            catalog_urls.update(tool_urls.get(shell[1], ()))
        elif shell := GAME_SHELL.fullmatch(name):
            catalog_urls.update(game_urls.get(shell[1], ()))
        elif name.startswith("src/content/articles/"):
            slug = PurePosixPath(name).stem
            if slug:
                routes.update(urlsplit(url).path for url in sitemap if url.endswith(f"/{slug}/"))
        elif name.startswith("src/render/") and name.count("/") == 2 and name.endswith(".js"):
            slug = PurePosixPath(name).stem
            catalog_urls.update(game_urls.get(slug, ()))
            base = f"/tools/{slug}/"
            routes.update((base, base + "zh/"))
        elif name.startswith("docs/") and not name.startswith("docs/_") and name.endswith((".html", ".md")):
            path = "/" + name.removeprefix("docs/")
            if path.endswith("/index.html"):
                routes.add(path.removesuffix("index.html"))
            else:
                routes.update((path, path.rsplit(".", 1)[0] + "/"))
    return sorted(sitemap & (catalog_urls | {ORIGIN + path for path in routes}))


def release_routes(changes, sitemap, tools, games):
    """Keep automatic notifications bounded without splitting a source's locales."""
    def priority(item):
        status, name = item
        # New pages and directory updates come before bulk edits to existing posts.
        return (name.startswith('src/content/articles/') and status != 'A', status != 'A', name)

    selected, deferred = set(), set()
    for _, name in sorted(changes, key=priority):
        group = changed_routes([name], sitemap, tools, games)
        if len(selected.union(group)) <= MAX_BATCH:
            selected.update(group)
        else:
            deferred.update(group)
    deferred.difference_update(selected)
    if deferred:
        print(f'IndexNow: {len(deferred)} URLs left to sitemap discovery or manual replay:', file=sys.stderr)
        print('\n'.join(sorted(deferred)), file=sys.stderr)
    return sorted(selected)


def indexnow_key(site):
    # Other services also publish hex-named files. An IndexNow key matches its own filename.
    keys = [file for file in site.glob("*.txt")
            if KEY_FILE.fullmatch(file.name) and file.is_file()
            and file.read_bytes().strip() == file.stem.encode("ascii")]
    need(len(keys) == 1, "Expected one self-matching IndexNow verification file in the site root")
    key_file = keys[0]
    key = key_file.stem
    live = get("/" + key_file.name, {"text/plain"})[0].decode("utf-8").strip()
    need(live == key, "Public IndexNow verification file does not match")
    return key


def submit(urls, key):
    data = json.dumps({"host": urlsplit(ORIGIN).hostname, "key": key, "urlList": urls}).encode("utf-8")
    request = Request(INDEXNOW, data=data, headers={"Content-Type": "application/json; charset=utf-8"})
    try:
        with HTTP.open(request, timeout=20) as response:
            status = response.status
    except HTTPError as error:
        retry = error.headers.get("Retry-After")
        hint = f"; Retry-After: {retry}" if retry else ""
        raise ValueError(f"IndexNow declined the batch (HTTP {error.code}{hint}); no automatic retry") from None
    need(status in (200, 202), f"Unexpected IndexNow response: HTTP {status}")
    message = "received; key verification pending" if status == 202 else "received"
    print(f"IndexNow HTTP {status}: {len(urls)} URLs {message}; not an indexing result.", flush=True)


def wait_for_release(site, routes, seconds):
    deadline = time.monotonic() + seconds
    while True:
        try:
            verify_release(site, routes)
            return
        except (ValueError, URLError, TimeoutError, ET.ParseError) as error:
            remaining = deadline - time.monotonic()
            detail = str(error)
            if isinstance(error, HTTPError):
                challenge = error.headers is not None and error.headers.get("CF-Mitigated") == "challenge"
                reason = " (Cloudflare challenge)" if challenge else ""
                detail = f"HTTP {error.code}{reason}: {error.url}"
                error.close()
                if error.code not in (404, 502, 503, 504):
                    raise ValueError(detail) from None
            if remaining <= 0:
                raise ValueError(detail) from None
            print(f"Waiting for the public site: {detail}", flush=True)
            time.sleep(min(15, remaining))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--site", type=Path, required=True)
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--since", help="Select live canonical pages whose editorial source recently changed")
    source.add_argument("--route", action="append", default=[], help="Select an explicitly updated canonical path")
    parser.add_argument("--wait-seconds", type=int, default=0, help="Allow time for the public GET checks to pass after deploy")
    operation = parser.add_mutually_exclusive_group()
    operation.add_argument("--submit", action="store_true", help="POST the verified selection to IndexNow")
    operation.add_argument("--list-routes", action="store_true", help="Print selected URLs without contacting the live site")
    args = parser.parse_args()
    if not 0 <= args.wait_seconds <= 180:
        parser.error("--wait-seconds must be between 0 and 180")
    sitemap = sitemap_urls((args.site / "sitemap.xml").read_bytes())
    if args.since:
        need(re.fullmatch(r"[a-f0-9]{40}", args.since), "Expected a full base commit SHA")
        output = subprocess.check_output(["git", "-c", "core.quotePath=false", "diff", "--name-status", "-z",
                                          "--diff-filter=AMT", "--no-renames", args.since, "HEAD", "--", "src/", "public/"])
        tools = json.loads((args.site / CATALOG.lstrip("/")).read_bytes())["tools"]
        games = json.loads((args.site / GAME_CATALOG.lstrip("/")).read_bytes())["games"]
        fields = output.decode('utf-8').split('\0')[:-1]
        routes = release_routes(zip(fields[::2], fields[1::2], strict=True), sitemap, tools, games)
    else:
        routes = sorted({ORIGIN + path for path in args.route})
        need(set(routes) <= sitemap, "Selected route is not a built canonical URL")
    need(len(routes) <= MAX_BATCH, f"Limit a release to {MAX_BATCH} notified URLs")
    if args.list_routes:
        for route in routes:
            print(route)
        return
    wait_for_release(args.site, routes, args.wait_seconds)
    if not routes:
        print("No canonical changes selected; nothing sent to IndexNow.")
    else:
        print("Selected URLs:\n" + "\n".join(routes), flush=True)
        if args.submit:
            submit(routes, indexnow_key(args.site))
        else:
            print("Verification only; nothing sent to IndexNow.")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, URLError, ET.ParseError, subprocess.SubprocessError) as error:
        print(f"Discovery check failed: {error}", file=sys.stderr)
        sys.exit(1)
