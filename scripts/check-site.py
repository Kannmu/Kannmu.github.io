#!/usr/bin/env python3
"""Validate the public discovery contract against a built GitHub Pages directory."""

import datetime as dt
import json
import sys
from functools import lru_cache
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
from xml.etree import ElementTree as ET

ORIGIN = "https://kannmu.top"
ROOT = Path(sys.argv[1]).resolve()
ERRORS = []


def require(condition, note):
    if not condition:
        ERRORS.append(note)


def output(url):
    path = unquote(urlsplit(url).path)
    return ROOT / (path.lstrip("/") + ("index.html" if path.endswith("/") else ""))


class Document(HTMLParser):
    def __init__(self, filename):
        super().__init__()
        self.lang = ""
        self.title = ""
        self.in_title = False
        self.has_h1 = False
        self.meta = {}
        self.canonicals = []
        self.alternates = []
        self.links = set()
        self.scripts = set()
        self.feed(filename.read_text(encoding="utf-8"))

    def handle_starttag(self, tag, attrs):
        attr = dict(attrs)
        if tag == "html":
            self.lang = attr.get("lang", "")
        elif tag == "title":
            self.in_title = True
        elif tag == "h1":
            self.has_h1 = True
        elif tag == "meta" and "name" in attr:
            self.meta[attr["name"].lower()] = attr.get("content", "")
        elif tag == "link" and attr.get("rel") == "canonical":
            self.canonicals.append(attr.get("href"))
        elif tag == "link" and attr.get("rel") == "alternate" and "hreflang" in attr:
            self.alternates.append((attr["hreflang"], attr.get("href")))
        elif tag == "a" and attr.get("href"):
            self.links.add(attr["href"])
        elif tag == "script" and attr.get("src"):
            self.scripts.add(attr["src"])

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False

    def handle_data(self, data):
        if self.in_title:
            self.title += data


@lru_cache(maxsize=None)
def document(url):
    path = output(url)
    require(path.is_file(), f"Missing output for {url}")
    return Document(path) if path.is_file() else None


def main():
    ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    sitemap = ET.parse(ROOT / "sitemap.xml")
    rows = sitemap.findall("s:url", ns)
    urls = [entry.findtext("s:loc", namespaces=ns) for entry in rows]
    require(bool(urls) and len(urls) == len(set(urls)), "Sitemap is empty or has duplicates")
    locs = set(urls)
    require(f"Sitemap: {ORIGIN}/sitemap.xml" in (ROOT / "robots.txt").read_text(encoding="utf-8"), "robots.txt sitemap URL")
    require((ROOT / "llms.txt").is_file(), "Missing llms.txt")
    ET.parse(ROOT / "feed.xml")
    catalog = json.loads((ROOT / "api/catalog.json").read_text(encoding="utf-8"))
    require(catalog["schema_version"] == 1 and catalog["default_language"] == "en", "Unexpected catalog contract")
    titles = {}
    for entry, url in zip(rows, urls):
        if not url:
            require(False, "Sitemap entry without loc")
            continue
        parsed = urlsplit(url)
        require(f"{parsed.scheme}://{parsed.netloc}" == ORIGIN and not parsed.query and not parsed.fragment,
                f"Sitemap URL is not canonical-form: {url}")
        day = entry.findtext("s:lastmod", namespaces=ns)
        if day:
            require(dt.date.fromisoformat(day) <= dt.date.today() + dt.timedelta(days=1), f"Invalid lastmod for {url}")
        doc = document(url)
        if not doc:
            continue
        require(doc.canonicals == [url], f"Expected one exact self-canonical: {url} ({doc.canonicals})")
        require("noindex" not in doc.meta.get("robots", "").lower(), f"noindex in sitemap: {url}")
        require(bool(doc.title.strip()) and bool(doc.meta.get("description", "").strip()), f"Missing title or description: {url}")
        if doc.title in titles:
            require(False, f"Duplicate title: {url} and {titles[doc.title]}")
        titles[doc.title] = url
        if doc.alternates:
            alternatives = dict(doc.alternates)
            require(len(alternatives) == len(doc.alternates), f"Duplicate hreflang: {url}")
            require(alternatives.get(doc.lang) == url, f"Missing self hreflang: {url}")
            require(alternatives.get("en") == alternatives.get("x-default"), f"Non-English fallback: {url}")
            for lang, other_url in alternatives.items():
                require(other_url in locs, f"hreflang target outside sitemap: {url} → {other_url}")
                if other_url not in locs or lang == "x-default":
                    continue
                other = document(other_url)
                if other:
                    require(other.lang == lang and dict(other.alternates) == alternatives,
                            f"Non-reciprocal hreflang for {url} → {other_url}")
    for route in ("/404.html", "/offline.html", "/portfolio/dist/"):
        url = ORIGIN + route
        doc = document(url)
        require(url not in locs and doc and "noindex" in doc.meta.get("robots", ""), f"Utility URL is indexable: {route}")
    for path in ("/", "/tools/", "/about/", "/archive/", "/Portfolio/", "/lab/", "/privacy/", "/contact/"):
        en, zh = ORIGIN + path, ORIGIN + "/zh" + path
        require(en in locs and zh in locs, f"Missing locale from sitemap: {path}")
        doc = document(en)
        if doc:
            require(zh in {urljoin(en, a) for a in doc.links}, f"No navigable language link from {en}")
    en = catalog["directories"]["en"]
    directory = document(en)
    require(bool(directory), "Missing catalog landing page")
    if directory:
        links = {urljoin(en, a) for a in directory.links}
        ids = set()
        for tool in catalog["tools"]:
            tool_id, url = tool["id"], tool["url"]
            require(tool_id not in ids, f"Duplicate catalog ID: {tool_id}")
            ids.add(tool_id)
            require(url in locs and url in links, f"Tool not discoverable from directory and sitemap: {url}")
            for other in tool["localized_urls"].values():
                require(other in locs, f"Localized tool URL is not in sitemap: {other}")
    for route in ("/", "/tools/", "/privacy/", "/tools/calcflow/", "/tools/pholo/", "/tools/umh-lab/"):
        doc = document(ORIGIN + route)
        require(doc and doc.meta.get("google-adsense-account") == "ca-pub-7629675373716127", f"Missing AdSense verification: {route}")
    ads_txt = (ROOT / 'ads.txt').read_text(encoding='utf-8')
    require('google.com, pub-7629675373716127, DIRECT' in ads_txt, 'ads.txt publisher entry does not match the verification tag')
    for route in ('/tools/calcflow/', '/tools/pholo/', '/tools/umh-lab/', '/privacy/', '/zh/privacy/', '/contact/', '/zh/contact/', '/404.html', '/offline.html'):
        doc = document(ORIGIN + route)
        require(doc and not any('adsbygoogle.js' in src for src in doc.scripts), f'Unexpected ad runtime: {route}')
    doc = document(ORIGIN + '/tools/image-studio/')
    require(doc and doc.has_h1 and "/zh/privacy/" in doc.links, "Image Studio is missing its static article or privacy link")
    print(f"Checked {len(urls)} sitemap URLs and {len(catalog['tools'])} tools")
    if ERRORS:
        print("\n".join(ERRORS), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
