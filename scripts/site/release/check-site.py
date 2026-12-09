#!/usr/bin/env python3
"""Validate the public discovery contract against a built GitHub Pages directory."""

import argparse
import csv
import datetime as dt
import json
import re
import subprocess
import sys
from functools import lru_cache
from hashlib import sha256
from html import unescape
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
from xml.etree import ElementTree as ET

ORIGIN = "https://kannmu.com"
CATALOG_URL = ORIGIN + "/tools/catalog.json"
GAMES_CATALOG_URL = ORIGIN + "/games/catalog.json"
GYMS_CATALOG_URL = ORIGIN + "/gyms/catalog.json"
RETIRED_ROUTES = ("/lab/", "/zh/lab/", "/tools/umh-lab/", "/UMH/")
SHARE_IMAGE = ORIGIN + "/img/share/toolbox.png"
DATASET_HUBS = {"en": "/tools/datasets/", "zh-CN": "/zh/tools/datasets/"}
AI_RADAR_IDS = (
    "model-license-trail", "gguf-size-planner", "browser-onnx-payload", "ai-modality-map",
    "ai-status-recovery", "ai-sdk-release-gap", "ai-wheel-coverage", "evaluation-dataset-audit",
    "ai-review-visibility", "ai-doi-metadata",
)
REPO = Path(__file__).resolve().parents[3]
ROOT = REPO / '_site'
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
        self.resources = set()
        self.links = set()
        self.scripts = set()
        self.early_locale = False
        self.site_language_links = 0
        self.shells = set()
        self.shell_locale_controls = 0
        self.shell_locale_links = set()
        self.tool_locale_options = set()
        self.stylesheets = set()
        self.entry_files = set()
        self.app_entries = set()
        self.times = set()
        self.sprite_icons = set()
        self.radar_columns = []
        self.radar_rows = []
        self.radar_has_text = False
        self._in_tbody = 0
        self._in_noscript = False
        self.table_statuses = []
        self.has_tool_fallback = False
        self._radar_cells = None
        self.recent_sections = {}
        self.home_modules = []
        self.legacy_home_hero = False
        self.directory_groups = []
        self.directory_anchors = []
        self.directory_shelves = {}
        self.directory_cards = {}
        self.directory_more = {}
        self._directory_group = None
        self._directory_shelf = None
        self._directory_card = None
        self._recent_section = None
        self._recent_card = None
        self._recent_heading = False
        self._home_module = None
        self._home_module_field = None
        self._home_feature = None
        html = filename.read_text(encoding="utf-8")
        require(not re.search(r"<{7,}\s+HEAD\b|>{7,}\s+[0-9a-f]{7,64}\b", unescape(html)),
                f"Published Git conflict markers in {filename.relative_to(ROOT)}")
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        attr = dict(attrs)
        if tag == "tbody":
            self._in_tbody += 1
        elif tag == "noscript":
            self._in_noscript = True
        if self._in_noscript and "data-tool-fallback" in attr:
            self.has_tool_fallback = True
        if self._in_tbody and (attr.get("role") in ("status", "alert") or
                               tag == "tr" and ("data-radar-empty" in attr or "data-empty" in attr) or
                               tag in ("tr", "td") and "empty" in attr.get("class", "")):
            self.table_statuses.append(tag)
        if tag == "html":
            self.lang = attr.get("lang", "")
        elif tag == "title":
            self.in_title = True
        elif tag == "h1":
            self.has_h1 = True
        elif tag == "meta" and (attr.get("name") or attr.get("property")):
            self.meta[(attr.get("name") or attr["property"]).lower()] = attr.get("content", "")
        elif tag == "link" and attr.get("rel") == "canonical":
            self.canonicals.append(attr.get("href"))
        elif tag == "link" and attr.get("rel") == "alternate":
            if "hreflang" in attr:
                self.alternates.append((attr["hreflang"], attr.get("href")))
            else:
                self.resources.add((attr.get("type"), attr.get("href")))
        elif tag == "link" and attr.get("rel") == "stylesheet":
            self.stylesheets.add(attr.get("href"))
        elif tag == "link" and (attr.get("rel") == "modulepreload" or (
                attr.get("rel") == "preload" and attr.get("as") in {"script", "style"})):
            self.entry_files.add(attr.get("href"))
        elif tag == "a" and attr.get("href"):
            self.links.add(attr["href"])
            if "download" in attr or attr.get("type") == "application/pdf":
                self.entry_files.add(attr["href"])
            if "data-site-language" in attr:
                self.site_language_links += 1
        elif tag == "script":
            if attr.get("src"):
                self.scripts.add(attr["src"])
            elif "data-locale-endpoint" in attr and self.site_language_links == 0:
                self.early_locale = True
        elif tag == "use":
            href = urlsplit(attr.get("href") or attr.get("xlink:href") or "")
            if href.path == "/tools/shared/icons.svg":
                self.sprite_icons.add(href.fragment)
        elif tag == "time" and attr.get("datetime"):
            self.times.add(attr["datetime"])
            if self._recent_card is not None:
                self._recent_card["date"] = attr["datetime"]
        elif tag == "tr" and "data-radar-row" in attr:
            self._radar_cells = []
            self.radar_rows.append((attr["data-radar-row"], self._radar_cells))
        elif self._radar_cells is not None and tag in ("th", "td"):
            self._radar_cells.append(attr.get("data-radar-raw"))
        elif tag == "th" and "data-radar-key" in attr:
            self.radar_columns.append(attr["data-radar-key"])
        if attr.get('data-tool-entry'):
            self.app_entries.add(attr['data-tool-entry'])
        classes = attr.get("class", "").split()
        if "hero__media" in classes or "hero__actions" in classes:
            self.legacy_home_hero = True
        if tag == "header" and attr.get("id") == "siteHeader":
            self.shells.add("site")
        if tag == "header" and "kt-header" in classes:
            self.shells.add("tool")
        if tag in ("a", "summary") and "locale-control" in classes and "sp-locale-link" not in classes:
            self.shell_locale_controls += 1
            if tag == "a":
                self.shell_locale_links.add((attr.get("hreflang"), attr.get("href")))
        if tag == "a" and "data-tool-locale" in attr:
            self.tool_locale_options.add((attr.get("hreflang"), attr.get("href")))

        if tag == "section":
            if attr.get("id") in ("recent-posts", "recent-tools", "home-games", "home-gyms"):
                self._recent_section = self.recent_sections[attr["id"]] = {"classes": classes, "cards": [], "features": []}
            if "data-group" in attr:
                self._directory_group = attr["data-group"]
                self.directory_groups.append(self._directory_group)
                self.directory_shelves[self._directory_group] = {}
        if "data-toc-link" in attr:
            self.directory_anchors.append(attr.get("href"))
        if "data-shelf" in attr:
            self._directory_shelf = attr["id"]
            self.directory_shelves[self._directory_group][self._directory_shelf] = []
        if "data-more" in attr:
            self.directory_more[self._directory_group] = attr.get("data-more")
        if "data-tool-card" in attr:
            self._directory_card = attr["id"].split("-", 1)[1]
            self.directory_shelves[self._directory_group][self._directory_shelf].append(self._directory_card)
            self.directory_cards[self._directory_card] = {
                "preview": "data-preview" in attr, "hidden": "hidden" in attr, "cover": None,
            }
        if tag == "img" and self._directory_card:
            self.directory_cards[self._directory_card]["cover"] = {
                "src": attr.get("src"), "alt": attr.get("alt", ""),
                "width": attr.get("width"), "height": attr.get("height"),
                "loading": attr.get("loading"), "fetchpriority": attr.get("fetchpriority"),
            }
        if tag == "time" and "toolbox-updated" in classes:
            self.directory_cards[self._directory_card]["updated_at"] = attr.get("datetime")
        if tag == "a" and "home-console__module" in classes:
            self._home_module = {"href": attr.get("href"), "index": "", "count": ""}
            self.home_modules.append(self._home_module)
        elif tag == "span" and self._home_module is not None:
            if "home-console__module-index" in classes:
                self._home_module_field = "index"
            elif "home-console__module-count" in classes:
                self._home_module_field = "count"
        if tag == "a" and "home-feature" in classes:
            self._home_feature = {"href": attr.get("href"), "image": None}
            if self._recent_section is not None:
                self._recent_section["features"].append(self._home_feature)
        if self._home_feature is not None and tag == "img":
            self._home_feature["image"] = {
                "src": attr.get("src"), "alt": attr.get("alt", ""),
                "width": attr.get("width"), "height": attr.get("height"),
            }
        if self._recent_section is not None:
            if tag == "h2":
                self._recent_section["heading"] = classes
            elif "note-grid" in classes:
                self._recent_section["grid"] = True
            elif tag == "a" and "note-card" in classes:
                self._recent_card = {"href": attr.get("href"), "date": None, "title": "", "paragraphs": 0}
                self._recent_section["cards"].append(self._recent_card)
            elif tag == "a" and "link-arrow" in classes:
                self._recent_section["directory"] = attr.get("href")
        if self._recent_card is not None:
            if tag == "h3":
                self._recent_heading = True
            elif tag == "p":
                self._recent_card["paragraphs"] += 1

    def handle_endtag(self, tag):
        if tag == "tbody":
            self._in_tbody = max(0, self._in_tbody - 1)
        elif tag == "noscript":
            self._in_noscript = False
        if tag == "title":
            self.in_title = False
        elif tag == "tr":
            self._radar_cells = None
        elif tag == "section":
            self._recent_section = None
        elif tag == "li":
            self._directory_card = None
        elif tag == "span":
            self._home_module_field = None
        elif tag == "h3":
            self._recent_heading = False
        elif tag == "a":
            self._home_module = None
            self._home_feature = None
            self._recent_card = None

    def handle_data(self, data):
        if self.in_title:
            self.title += data
        if self._radar_cells is not None and data.strip():
            self.radar_has_text = True
        if self._home_module is not None and self._home_module_field:
            self._home_module[self._home_module_field] += data.strip()
        if self._recent_heading and self._recent_card is not None:
            self._recent_card["title"] += data


@lru_cache(maxsize=None)
def document(url):
    path = output(url)
    require(path.is_file(), f"Missing output for {url}")
    return Document(path) if path.is_file() else None


def resource_text(url):
    path = output(url)
    require(path.is_file(), f"Missing output for {url}")
    return path.read_text(encoding="utf-8") if path.is_file() else ""


def check_entry_files(url, doc):
    for link in sorted(filter(None, doc.scripts | doc.stylesheets | doc.entry_files)):
        asset = urlsplit(urljoin(url, link))
        if asset.scheme != "https" or asset.netloc != urlsplit(ORIGIN).netloc or not asset.path:
            continue
        path = output(asset.path).resolve()
        require(path.is_relative_to(ROOT) and path.is_file(),
                f"Missing published asset {asset.path} referenced by {url}")

def check_profile(locs):
    data_url = ORIGIN + "/about/profile.json"
    pages = {"en": ORIGIN + "/about/", "zh-CN": ORIGIN + "/zh/about/"}
    context = resource_text(ORIGIN + "/llms.txt")
    require(data_url not in locs, "Research profile JSON should not be in the page sitemap")
    require(all(f"]({url})" in context for url in (*pages.values(), data_url)),
            "Research profiles or JSON missing from llms.txt")
    for lang, url in pages.items():
        page = document(url)
        require(page and page.lang == lang and ("application/json", data_url) in page.resources,
                f"Missing research profile JSON alternate on {url}")

    try:
        profile = json.loads(resource_text(data_url))
    except ValueError as exc:
        require(False, f"Invalid research profile JSON: {exc}")
        return
    require(isinstance(profile, dict) and profile.get("schema_version") == 1 and profile.get("urls") == pages,
            "Invalid research profile schema or locale URLs")
    papers = profile.get("publications") if isinstance(profile, dict) else None
    require(isinstance(papers, list) and bool(papers) and all(isinstance(paper, dict) for paper in papers),
            "Missing research profile publications")
    if isinstance(papers, list) and papers and all(isinstance(paper, dict) for paper in papers):
        dois = [paper.get("doi") for paper in papers]
        require(all(isinstance(doi, str) and doi.startswith("10.") for doi in dois) and len(dois) == len(set(dois)),
                "Missing or duplicate DOIs in research profile")
        require(profile.get("publication_counts") == {
            "total": len(papers),
            "first_or_cofirst_author": sum(paper.get("author_role") in ("first", "cofirst") for paper in papers),
        }, "Research profile publication counts do not match the public bibliography")


def check_radar_snapshot(url, tool_id):
    try:
        snapshot = json.loads(resource_text(url))
    except ValueError as exc:
        require(False, f"Invalid JSON for {url}: {exc}")
        return None
    if not isinstance(snapshot, dict):
        require(False, f"Expected a JSON snapshot object: {url}")
        return None
    require(snapshot.get("schema_version") == 1 and snapshot.get("tool_id") == tool_id,
            f"Unexpected snapshot schema or tool ID: {url}")
    updated_at = snapshot.get("updated_at")
    try:
        valid_utc = isinstance(updated_at, str) and "T" in updated_at and updated_at.endswith("Z")
        if valid_utc:
            dt.datetime.fromisoformat(updated_at[:-1] + "+00:00")
    except ValueError:
        valid_utc = False
    require(valid_utc, f"Missing or invalid UTC snapshot timestamp: {url}")
    for key in ("metrics", "chart", "sources"):
        items = snapshot.get(key)
        require(isinstance(items, list) and items and all(isinstance(item, dict) for item in items),
                f"Missing snapshot {key}: {url}")
    rows = snapshot.get("rows")
    valid_rows = isinstance(rows, list) and rows and all(
        isinstance(row, dict) and isinstance(row.get("id"), str) and row["id"].strip()
        and isinstance(row.get("cells"), dict) and any(value is not None for value in row["cells"].values())
        for row in rows
    )
    if not valid_rows:
        require(False, f"Missing or invalid snapshot rows: {url}")
        return None
    require(len({row["id"] for row in rows}) == len(rows), f"Duplicate snapshot row ID: {url}")
    return snapshot


def check_radar_rows(doc, snapshot, url):
    require(doc.has_h1 and doc.radar_has_text and doc.radar_rows and doc.radar_columns,
            f"Missing static radar content: {url}")
    if not snapshot:
        return
    updated_at = snapshot.get("updated_at")
    require(isinstance(updated_at, str) and updated_at in doc.times, f"Missing static snapshot timestamp: {url}")
    columns = set(doc.radar_columns)
    require(len(columns) == len(doc.radar_columns) and all(set(row["cells"]) == columns for row in snapshot["rows"]),
            f"Static table columns do not match snapshot: {url}")
    try:
        actual = [(row_id, [json.loads(raw) for raw in cells]) for row_id, cells in doc.radar_rows]
    except (TypeError, ValueError):
        require(False, f"Missing or invalid static table cells: {url}")
        return
    expected = [(row["id"], [row["cells"].get(key) for key in doc.radar_columns]) for row in snapshot["rows"]]
    require(actual == expected, f"Static table rows do not match snapshot: {url}")


def check_ai_radar(catalog, locs):
    directories = {"en": ORIGIN + "/tools/", "zh-CN": ORIGIN + "/zh/tools/"}
    tools = {tool["id"]: tool for tool in catalog["tools"]}
    global_context = resource_text(ORIGIN + "/llms.txt")
    directory_links = {}
    for lang, url in directories.items():
        doc = document(url)
        require(catalog["directories"].get(lang) == url and doc and doc.lang == lang and url in locs,
                f"Invalid tool directory for {lang}: {url}")
        require(f"]({url})" in global_context, f"Tool directory missing from global llms.txt: {url}")
        directory_links[lang] = {urljoin(url, link) for link in doc.links} if doc else set()
    css, js = "/tools/shared/ai-radar.css", "/tools/shared/ai-radar.mjs"
    for asset in (css, js):
        require(output(asset).is_file(), f"Missing shared radar asset: {asset}")

    for tool_id in AI_RADAR_IDS:
        base = ORIGIN + f"/tools/{tool_id}/"
        zh = base + "zh/"
        data, context = base + "data.json", base + "llms.txt"
        pages = {"en": base, "zh-CN": zh}
        alternates = {**pages, "x-default": base}
        resources = {"context": context, "data": data}
        tool = tools.get(tool_id, {})
        require(tool.get("url") == base and tool.get("localized_urls") == {"default": base, "zh-CN": zh}
                and all(tool.get("resources", {}).get(kind) == target for kind, target in resources.items())
                and bool(tool.get("name"))
                and all(tool.get("summary", {}).get(lang) for lang in pages),
                f"Missing or incomplete radar catalog entry: {tool_id}")
        require(data not in locs and context not in locs, f"Machine routes in page sitemap: {tool_id}")
        require(all(f"]({url})" in global_context for url in resources.values()),
                f"Radar resources missing from global llms.txt: {tool_id}")
        citation = resource_text(context)
        snapshot = check_radar_snapshot(data, tool_id)
        require(unescape(citation.partition("\n")[0]) == f"# {tool.get('name', '')}" and "## Method" in citation
                and all(f"]({url})" in citation for url in (base, zh, data)),
                f"Incomplete radar citation guide: {context}")
        if snapshot and isinstance(snapshot.get("updated_at"), str):
            require(snapshot["updated_at"] in citation, f"Missing snapshot timestamp in {context}")

        for lang, url in pages.items():
            sibling = zh if lang == "en" else base
            doc = document(url)
            require(url in locs and url in directory_links[lang], f"Radar view not discoverable: {url}")
            if not doc:
                continue
            require(doc.lang == lang and doc.canonicals == [url] and dict(doc.alternates) == alternates
                    and len(doc.alternates) == len(alternates), f"Invalid radar locale SEO: {url}")
            links = {urljoin(url, link) for link in doc.links}
            require({sibling, directories[lang], data, context} <= links, f"Missing radar navigation or resource links: {url}")
            suffix = "zh/" if lang == "zh-CN" else ""
            related = {ORIGIN + f"/tools/{other}/{suffix}" for other in AI_RADAR_IDS if other != tool_id}
            require(bool(related & links & locs), f"Missing a related radar link in {lang}: {url}")
            require({("text/plain", context), ("application/json", data)} <= doc.resources,
                    f"Missing machine resource alternates: {url}")
            require(css in doc.stylesheets and js in doc.scripts, f"Missing shared radar assets on {url}")
            check_radar_rows(doc, snapshot, url)


def check_directory_outline(catalog, directory, url, section="tools"):
    tools = catalog[section]
    anchor_prefix = f"sp-{section}-"
    taxonomy = {group["id"]: {shelf["id"] for shelf in group["subgroups"]} for group in catalog["groups"]}
    for tool in tools:
        require(tool["subgroup"] in taxonomy.get(tool["group"], set()), f"Unrecognized tool category: {tool['id']}")
    eligible = {tool["group"] for tool in tools}
    expected_groups = [group for group in taxonomy if group in eligible]
    require(directory.directory_groups == expected_groups, f"Wrong catalog section order: {url}")
    expected_ids = {tool["id"] for tool in tools}
    require(set(directory.directory_cards) == expected_ids, f"Directory cards do not match the catalog: {url}")
    anchors = [f"#{anchor_prefix}index"] if tools else []
    overflows = {}
    cover_index = 0
    for group in expected_groups:
        major = f"{anchor_prefix}{group}"
        anchors.append(f"#{major}")
        entries = sorted((tool for tool in reversed(tools) if tool["group"] == group),
                         key=lambda tool: tool["updated_at"] or "9999", reverse=True)
        shelf_ids = {}
        if len(entries) > 8:
            overflows[group] = str(len(entries) - 8)
        for index, tool in enumerate(entries):
            shelf_ids.setdefault(f"{major}--{tool['subgroup']}", []).append(tool["id"])
            card = directory.directory_cards.get(tool["id"], {})
            require(card.get("preview") == (index < 8) and card.get("hidden") is False
                    and card.get("updated_at") == tool["updated_at"], f"Wrong card preview or date for {tool['id']}: {url}")
            cover = card.get("cover") or {}
            cover_section = "tools" if section == "tools" or urlsplit(tool.get("url", "")).path.startswith("/tools/") else section
            expected_src = f"/img/catalog/{cover_section}/{tool['id']}.webp"
            cover_url = urljoin(url, cover.get("src") or "")
            require(urlsplit(cover_url).path == expected_src and output(cover_url).is_file()
                    and cover.get("alt", "").strip() and cover.get("width") == "960" and cover.get("height") == "540",
                    f"Missing or invalid localized directory cover for {tool['id']}: {url}")
            require(cover.get("fetchpriority") == ("high" if cover_index == 0 else None)
                    and cover.get("loading") in (None, "lazy"),
                    f"Wrong image priority or lazy-loading for {tool['id']}: {url}")
            cover_index += 1
        actual = directory.directory_shelves.get(group, {})
        require(list(actual.items()) == list(shelf_ids.items()), f"Wrong subcategory placement or recency order for {group}: {url}")
        anchors.extend(f"#{shelf}" for shelf in shelf_ids)
    require(directory.directory_anchors == anchors, f"Wrong directory outline links: {url}")
    require(directory.directory_more == overflows, f"Wrong directory expand buttons: {url}")


def check_home_and_catalog(catalog, locs):
    unlisted = {"umh-demo", "umh-display", "acoustic-field"}
    tools = catalog["tools"]
    require(not any(tool["id"] in unlisted or tool["group"] == "haptic" for tool in tools),
            "Interaction Lab leaked into the catalog JSON")
    context = resource_text(ORIGIN + "/llms.txt")
    require(all(f"/tools/{tool_id}/" not in context for tool_id in unlisted),
            "Interaction Lab leaked into the catalog citation guide")
    require(all(ORIGIN + path in locs for path in (
        "/tools/umh-demo/", "/tools/umh-display/",
    )), "Standalone Interaction Lab pages fell out of the site sitemap")
    games = json.loads(resource_text(GAMES_CATALOG_URL))
    gyms = json.loads(resource_text(GYMS_CATALOG_URL))
    search_index = json.loads(resource_text(ORIGIN + "/search.json"))
    article_count = len({row["note"] for row in search_index if row.get("type") == "article"})
    for lang, home_path in (("en", "/"), ("zh-CN", "/zh/")):
        home_url = ORIGIN + home_path
        home, directory = document(home_url), document(catalog["directories"][lang])
        if directory:
            check_directory_outline(catalog, directory, catalog["directories"][lang])
        if not home:
            continue
        require(not home.legacy_home_hero, f"The old large home hero remains: {home_url}")
        expected_modules = [
            ("01", catalog["directories"][lang], len(tools)),
            ("02", games["directories"][lang], len(games["games"])),
            ("03", gyms["directories"][lang], len(gyms["gyms"])),
            ("04", ORIGIN + ("/archive/" if lang == "en" else "/zh/archive/"), article_count),
        ]
        require(len(home.home_modules) == 4, f"Home must expose exactly four numbered entry modules: {home_url}")
        actual_modules = [(row["index"], urljoin(home_url, row["href"] or ""), row["count"]) for row in home.home_modules]
        require(actual_modules == [(index, url, str(count)) for index, url, count in expected_modules],
                f"Home module numbers, counts, or localized destinations are incorrect: {home_url}")

        posts = home.recent_sections.get("recent-posts", {})
        recent = posts.get("cards", [])
        require(len(recent) == 4, f"Home must show four recent article index rows: {home_url}")
        for row in recent:
            url = urljoin(home_url, row["href"] or "")
            try:
                dt.date.fromisoformat(row["date"] or "")
                valid_date = True
            except ValueError:
                valid_date = False
            require(valid_date and bool(row["title"].strip()) and row["paragraphs"] == 0
                    and output(url).is_file(),
                    f"Home recent article is missing its date/title, includes a long excerpt, or is unreachable: {url}")

        feature_catalogs = {
            "recent-tools": {urlsplit(url).path for entry in tools for url in (entry["url"], *entry["localized_urls"].values())},
            "home-games": {urlsplit(url).path for entry in games["games"] for url in (entry["url"], *entry["localized_urls"].values())},
            "home-gyms": {urlsplit(url).path for entry in gyms["gyms"] for url in (entry["url"], *entry["localized_urls"].values())},
        }
        for section_id, allowed in feature_catalogs.items():
            features = home.recent_sections.get(section_id, {}).get("features", [])
            require(bool(features), f"Home is missing its featured {section_id} cover links: {home_url}")
            for feature in features:
                target = urljoin(home_url, feature["href"] or "")
                image = feature["image"] or {}
                image_url = urljoin(home_url, image.get("src") or "")
                try:
                    valid_size = int(image.get("width", 0)) > 0 and int(image.get("height", 0)) > 0
                except ValueError:
                    valid_size = False
                require(urlsplit(target).path in allowed and output(target).is_file()
                        and bool(image.get("alt", "").strip()) and valid_size and output(image_url).is_file(),
                        f"Invalid or broken featured cover entry: {target} ({home_url})")

def check_games_catalog(locs):
    games = json.loads(resource_text(GAMES_CATALOG_URL))
    directories = {"en": ORIGIN + "/games/", "zh-CN": ORIGIN + "/zh/games/"}
    require(games["schema_version"] == 1 and games["default_language"] == "en" and games["directories"] == directories,
            "Unexpected games catalog contract")
    require(GAMES_CATALOG_URL not in locs, "Games catalog JSON should not be in the page sitemap")
    context = resource_text(ORIGIN + "/llms.txt")
    require(all(f"]({url})" in context for url in (*directories.values(), GAMES_CATALOG_URL)),
            "Games pages or catalog missing from llms.txt")
    for lang, url in directories.items():
        doc = document(url)
        if not doc:
            continue
        require(doc.has_h1 and doc.lang == lang and ("application/json", GAMES_CATALOG_URL) in doc.resources,
                f"Missing games catalog metadata: {url}")
        check_directory_outline(games, doc, url, section="games")
        links = {urljoin(url, link) for link in doc.links}
        for game in games["games"]:
            target = game["localized_urls"].get(lang, game["url"])
            require(target in links and output(target).is_file() and game["url"] in locs,
                    f"Missing indexed or playable game link for {game['id']}: {url}")



def check_downloads(catalog, locs):
    require(CATALOG_URL not in locs, "Machine catalog should not be in the page sitemap")
    legacy = resource_text(ORIGIN + "/api/catalog.json")
    require(bool(legacy) and json.loads(legacy) == catalog, "Legacy catalog differs from the shared output")
    context = resource_text(ORIGIN + "/llms.txt")
    require(f"]({CATALOG_URL})" in context and "/api/catalog.json" not in context, "Stale catalog in llms.txt")
    require(output(SHARE_IMAGE).is_file(), "Share image missing from the build")
    datasets = [tool for tool in catalog["tools"] if tool.get("resources", {}).get("data")]
    for lang, path in DATASET_HUBS.items():
        hub = ORIGIN + path
        directory_url = catalog["directories"][lang]
        directory, downloads = document(directory_url), document(hub)
        require(hub in locs and f"]({hub})" in context, f"Dataset hub not discoverable: {hub}")
        if not directory or not downloads:
            continue
        directory_links = {urljoin(directory_url, link) for link in directory.links}
        hub_links = {urljoin(hub, link) for link in downloads.links}
        require(hub in directory_links and {directory_url, CATALOG_URL} <= hub_links, f"Missing discovery links: {hub}")
        require(downloads.lang == lang and downloads.has_h1, f"Invalid dataset page: {hub}")
        for doc in (directory, downloads):
            require(("application/json", CATALOG_URL) in doc.resources and doc.meta.get("og:image") == SHARE_IMAGE
                    and doc.meta.get("twitter:card") == "summary_large_image", f"Invalid discovery/share metadata: {doc.canonicals}")
        for tool in datasets:
            resource_urls = set(tool["resources"].values())
            page_url = tool["localized_urls"].get(lang, tool["url"])
            require(resource_urls | {page_url} <= hub_links, f"Missing data or locale link for {tool['id']} in {hub}")
            require(all(output(url).is_file() and url not in locs for url in resource_urls), f"Invalid dataset download: {tool['id']}")
    for path in ("/tools/calcflow/", "/tools/pholo/"):
        url = ORIGIN + path
        doc = document(url)
        if doc:
            catalogs = {urljoin(url, target) for mime, target in doc.resources if mime == "application/json" and target}
            require(CATALOG_URL in catalogs and ORIGIN + "/api/catalog.json" not in catalogs, f"Stale catalog meta: {url}")


def check_dual_audience(catalog, locs):
    root_context = resource_text(ORIGIN + "/llms.txt")
    mime = {"context": "text/plain", "overview": "application/json", "data": "application/json", "csv": "text/csv"}
    # These pages render a workspace with JS, not user-supplied results on the server.
    fallback_ids = {"calcflow", "pholo", "image-studio", "genplant", "t-sim", "zenmux-balance",
                    "flight-planner", "seu-charging", "reading-friction", "livecrop", "undercover-pair-lab",
                    "spatial-soundfield", "text-file-merger", "kannmu-dial", "kannmu-skylight", "kannmu-vector", "kannmu-world", "tactile-field"}
    for tool in catalog["tools"]:
        ident = tool["id"]
        en, zh = tool["url"], tool["localized_urls"].get("zh-CN")
        date = tool.get("updated_at") or ""
        require(bool(re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z", date)), f"No UTC directory date: {ident}")
        require(zh and zh != en, f"No Chinese route: {ident}")
        if not zh:
            continue
        resources = tool.get("resources", {})
        require("context" in resources, f"No local machine context: {ident}")
        for kind, target in resources.items():
            require(kind in mime and target.startswith(en) and output(target).is_file() and target not in locs
                    and f"]({target})" in root_context, f"Invalid public machine link for {ident}: {kind}")
        expected = {(mime[kind], target) for kind, target in resources.items() if kind in mime}
        for lang, url in (("en", en), ("zh-CN", zh)):
            doc = document(url)
            if not doc:
                continue
            require(doc.lang == lang and url in locs and doc.has_h1 and not doc.table_statuses,
                    f"Missing or non-semantic static content: {url}")
            require({"en": en, "zh-CN": zh, "x-default": en}.items() <= set(doc.alternates), f"Locale links differ from catalog: {url}")
            require(expected <= doc.resources, f"Machine alternates differ from catalog: {url}")
            require(doc.meta.get("article:modified_time") == date, f"UTC page and catalog dates differ: {url}")
            if ident in fallback_ids:
                require(doc.has_tool_fallback, f"No static interface description for {url}")


def check_cloudflare_headers():
    routes = json.loads(resource_text(ORIGIN + "/_routes.json"))
    require(routes == {
        "version": 1,
        "include": ["/*"],
        "exclude": [
            "/api/*", "/css/*", "/js/*", "/assets/*", "/img/*", "/tools/*/assets/*",
            "/portfolio/dist/assets/*", "/pwa/*", "/.well-known/*", "/auth.md", "/feed.xml", "/en/feed.xml",
            "/ads.txt", "/sw.js", "/robots.txt", "/sitemap.xml", "/tools/catalog.json",
            "/games/catalog.json", "/gyms/catalog.json",
            "/benchmarks", "/benchmarks/*", "/zh/benchmarks", "/zh/benchmarks/*",
            "/tools/ai-benchmark", "/tools/ai-benchmark/*",
            "/tools/benchmark-data-audit", "/tools/benchmark-data-audit/*",
            "/gyms/*/v1/*", "/gyms/*/v2/*",
            "/gyms/*/examples/*", "/gyms/*/spec/*", "/gyms/*/results/*",
            "/tools/*/data.json", "/about/profile.json", "/*.json",
        ],
    }, "Cloudflare Pages routes must keep static data and assets out of Functions")
    require(not (ROOT / "functions" / "site-locale.js").exists(), "Published Cloudflare Pages function source")
    headers = resource_text(ORIGIN + "/_headers")
    require("https://kannmu-github-io.pages.dev/*\n  X-Robots-Tag: noindex" in headers,
            "Missing hostname-scoped noindex for the duplicate Pages host")
    require("/sw.js\n  Cache-Control: no-cache" in headers, "The worker URL must revalidate")
    require("/tools/livecrop/*.mjs\n  Cache-Control: no-cache" in headers and
            "/tools/shared/sha256.mjs\n  Cache-Control: no-cache" in headers,
            "The LiveCrop worker module graph must revalidate stable imports")
    immutable = "\n  Cache-Control: public, max-age=31536000, immutable"
    directory_patterns = {"/tools/:tool/assets/*": "tools/*/assets", "/portfolio/dist/assets/*": "portfolio/dist/assets"}
    chunk_reference = re.compile(r'''(?<=[`"'])(?:\./|assets/)?([A-Za-z0-9._-]+-[A-Za-z0-9_-]{8}\.m?js)(?=[`"'])''')
    for url_pattern, glob in directory_patterns.items():
        require(url_pattern + immutable in headers, f"Missing immutable cache header for {url_pattern}")
        for folder in ROOT.glob(glob):
            for asset in folder.rglob("*"):
                if asset.is_file():
                    relative = asset.relative_to(ROOT)
                    require(re.search(r"-[A-Za-z0-9_-]{8}\.[a-z0-9]+$", asset.name),
                            f"Unversioned file covered by immutable cache: {relative}")
                    if asset.suffix in {".js", ".mjs"}:
                        # Bundled imports, preload lists and worker URLs refer to sibling chunks.
                        for chunk in sorted(set(chunk_reference.findall(asset.read_text(encoding="utf-8")))):
                            require(asset.with_name(chunk).is_file(), f"Missing bundle chunk {chunk} referenced by {relative}")


def check_icon_sprite():
    ns = "{http://www.w3.org/2000/svg}"
    try:
        svg = ET.fromstring(resource_text(ORIGIN + "/tools/shared/icons.svg"))
    except ET.ParseError as exc:
        require(False, f"Invalid shared SVG sprite: {exc}")
        return set()
    symbols = svg.findall(f"{ns}symbol")
    ids = [symbol.get("id", "") for symbol in symbols]
    require(svg.tag == f"{ns}svg" and ids and all(ids) and all(len(symbol) for symbol in symbols),
            "Shared SVG needs nonempty symbols with IDs")
    require(len(ids) == len(set(ids)), "Duplicate symbol IDs in shared SVG")
    return set(ids)


def check_versioned_assets():
    examples = {
        '/css/site.css': ('/', '/tools/', '/zh/tools/', '/games/', '/zh/games/'),
        '/css/site-chrome.css': ('/', '/tools/', '/about/', '/archive/', '/zh/portfolio/', '/zh/games/'),
        '/css/readability.css': ('/', '/tools/', '/zh/tools/', '/tools/deepseek-prices/'),
        '/tools/shared/tool.css': ('/tools/ai-model-scout/', '/tools/ai-model-scout/zh/', '/tools/camera-prices/',
                                   '/tools/camera-prices/zh/', '/tools/ai-prices/', '/tools/ai-oss/'),
        '/js/site.js': ('/about/', '/zh/about/'),
        '/js/site-chrome.js': ('/', '/tools/', '/about/', '/archive/', '/zh/portfolio/', '/zh/games/'),
        '/js/site-search.js': ('/', '/tools/', '/about/', '/archive/', '/zh/portfolio/', '/zh/games/'),
        '/js/site-locale.js': ('/tools/pholo/', '/tools/deepseek-prices/', '/tools/rmb-trip-fx/'),
        '/js/academic-sync.js': ('/about/', '/zh/about/'),
        '/assets/space/css/space.css': ('/archive/', '/portfolio/', '/en/genplant/'),
        '/assets/space/css/pages.css': ('/archive/', '/portfolio/'),
        '/css/reading.css': ('/archive/', '/zh/portfolio/', '/zh/privacy/'),
        '/tools/shared/tool-header.css': ('/tools/ai-model-scout/', '/tools/calcflow/zh/', '/tools/pholo/'),
        '/assets/space/css/prose.css': ('/en/genplant/', '/zh/2025/10/26/GenPlant/'),
        '/tools/camera-prices/style.css': ('/tools/camera-prices/', '/tools/camera-prices/zh/'),
        '/tools/camera-prices/app.js': ('/tools/camera-prices/', '/tools/camera-prices/zh/'),
        '/tools/reading-friction/style.css': ('/tools/reading-friction/', '/tools/reading-friction/zh/'),
        '/tools/reading-friction/app.mjs': ('/tools/reading-friction/', '/tools/reading-friction/zh/'),
        '/tools/livecrop/app.mjs': ('/tools/livecrop/', '/tools/livecrop/zh/'),
        '/tools/kannmu-culling/app.mjs': ('/tools/kannmu-culling/', '/tools/kannmu-culling/zh/'),
        '/tools/oa-journal-finder/app.mjs': ('/tools/oa-journal-finder/', '/tools/oa-journal-finder/zh/'),
        '/tools/journal-apc-compare/app.mjs': ('/tools/journal-apc-compare/', '/tools/journal-apc-compare/zh/'),
        '/tools/china-holiday-planner/app.mjs': ('/tools/china-holiday-planner/', '/tools/china-holiday-planner/zh/'),
        '/tools/seu-charging/app.mjs': tuple(f'/tools/seu-charging/{lang}' for lang in ('', 'zh/', 'ru/', 'ar/')),
        '/tools/china-photo-light/app.mjs': ('/tools/china-photo-light/', '/tools/china-photo-light/zh/'),
        '/css/article-archive.css': ('/archive/', '/zh/archive/'),
        '/js/article-archive.mjs': ('/archive/', '/zh/archive/'),
    }
    for route in ('/', '/tools/', '/about/', '/zh/about/', '/archive/', '/zh/portfolio/', '/games/', '/zh/games/'):
        doc = document(ORIGIN + route)
        require(doc and doc.early_locale and doc.site_language_links == 1,
                f'Missing pre-render language switch runtime on {route}')
    journals = ('/tools/oa-journal-finder/app.mjs', '/tools/journal-apc-compare/app.mjs',
                '/tools/shared/journal-identity.mjs', '/tools/shared/research-pager.mjs')
    groups = {path: journals for path in journals[:2]}
    groups['/js/site-search.js'] = (
        '/js/site-search.js', '/js/article-search.mjs', '/tools/shared/ui-controls.mjs', '/tools/shared/ui-sound.mjs')
    for path in ('/tools/camera-prices/app.js', '/tools/reading-friction/app.mjs', '/tools/seu-charging/app.mjs'):
        groups[path] = (path, '/tools/shared/copy-feedback.mjs')
    groups['/tools/camera-prices/app.js'] += ('/tools/shared/csv-export.mjs', '/js/fetch-json.mjs')
    groups['/tools/livecrop/app.mjs'] = (
        '/tools/livecrop/app.mjs', '/tools/shared/file-intake.mjs', '/tools/shared/sha256.mjs')
    for slug, core in (('china-holiday-planner', 'core.mjs'), ('china-photo-light', 'light.mjs')):
        entry = f'/tools/{slug}/app.mjs'
        groups[entry] = (entry, f'/tools/{slug}/{core}', '/tools/shared/civil-date.mjs')
    groups['/tools/kannmu-culling/app.mjs'] = (
        '/tools/kannmu-culling/app.mjs', '/tools/kannmu-culling/rank.mjs', '/tools/shared/marquee-selection.mjs',
        '/tools/shared/csv-export.mjs', '/tools/shared/file-intake.mjs', '/tools/shared/sha256.mjs')
    for path, routes in examples.items():
        paths = groups.get(path, (path,))
        assets = [output(name) for name in paths]
        if not all(asset.is_file() for asset in assets):
            require(False, f'Missing versioned assets for {path}: {", ".join(name for name, asset in zip(paths, assets) if not asset.is_file())}')
            continue
        content = b'\0'.join(asset.read_bytes().replace(b'\r\n', b'\n') for asset in assets)
        versioned = f'{path}?v={sha256(content).hexdigest()[:12]}'
        for route in routes:
            doc = document(ORIGIN + route)
            urls = (doc.scripts if path.endswith(('.js', '.mjs')) else doc.stylesheets) if doc else set()
            require(versioned in urls, f'Missing {versioned} on {route} (check asset_versions in _config.yml)')


def check_new_pages(base, locs):
    from yaml import safe_load

    def git(*args):
        return subprocess.check_output(['git', *args], cwd=REPO, encoding='utf-8')

    commit = git('rev-parse', '--verify', '--end-of-options', f'{base}^{{commit}}').strip()
    sections = {
        'tools': ('tool_id', {'standalone-tool', 'localized-app'}),
        'games': ('game_id', {'standalone-game'}),
        'gyms': ('gym_id', {'gym'}),
    }
    added = git('diff', '--name-only', '--diff-filter=A', '--no-renames', '-z', commit, '--',
                *(f'docs/{section}' for section in sections))
    candidates = {section: set() for section in sections}
    for path in added.split('\0'):
        match = re.match(r'^docs/(tools|games|gyms)/([^/]+)/', path)
        if match:
            candidates[match[1]].add(match[2])
    tools = json.loads((REPO / 'docs/_data/tools.json').read_text(encoding='utf-8'))
    registered = {'tools': tools['tools'] + tools.get('unlisted', []),
                  'games': json.loads(resource_text(GAMES_CATALOG_URL))['games'],
                  'gyms': json.loads(resource_text(GYMS_CATALOG_URL))['gyms']}
    checked = 0
    for section, ids in candidates.items():
        if not ids:
            continue
        # A category may not exist yet at the comparison commit.
        existing = {path.rsplit('/', 1)[-1] for path in
                    git('ls-tree', '-d', '-r', '--name-only', commit, '--', f'docs/{section}/').splitlines()
                    if path.count('/') == 2}
        records = {record['id']: record for record in registered[section]}
        id_field, allowed_layouts = sections[section]
        for page_id in sorted(ids - existing - {'shared'}):
            checked += 1
            folder = REPO / f'docs/{section}/{page_id}'
            require(re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*', page_id), f'Invalid new page ID: {folder}')
            readme = folder / 'README.md'
            require(readme.is_file() and bool(readme.read_text(encoding='utf-8').strip()),
                    f'New page needs a maintenance README: {readme.relative_to(REPO)}')
            record = records.get(page_id)
            route = f'/{section}/{page_id}/'
            expected_url = ORIGIN + route
            require(record is not None and record.get('url', expected_url) in (route, expected_url),
                    f'New page is not registered at its canonical route: {route}')
            alternates = {'en': expected_url, 'zh-CN': expected_url + 'zh/', 'x-default': expected_url}
            layouts = set()
            runtimes = []
            for lang, suffix in (('en', ''), ('zh-CN', 'zh/')):
                path = folder / suffix / 'index.html'
                fields = {}
                if path.is_file():
                    # Parse Jekyll front matter without shelling out to the builder.
                    text = path.read_text(encoding='utf-8')
                    front = re.match(r'\A---\n(.*?)\n---(?:\n|\Z)', text, flags=re.DOTALL)
                    if front:
                        metadata = safe_load(front[1])
                        if isinstance(metadata, dict):
                            fields = metadata
                layout = fields.get('layout')
                if isinstance(layout, str):
                    layouts.add(layout)
                require(isinstance(layout, str) and layout in allowed_layouts and fields.get(id_field) == page_id
                        and fields.get('lang') == lang and fields.get('permalink') == route + suffix,
                        f'Use the shared layout and matching {id_field}, lang and permalink: {path.relative_to(REPO)}')
                url = expected_url + suffix
                require(url in locs, f'New page is missing from the sitemap: {url}')
                doc = document(url)
                if not doc:
                    continue
                styles = {urlsplit(href).path for href in doc.stylesheets if href}
                scripts = {urlsplit(urljoin(url, src)).path for src in doc.scripts if src}
                assets = {urlsplit(urljoin(url, src)).path for src in doc.entry_files | doc.app_entries if src}
                runtimes.append({src for src in scripts | assets if src.startswith(route) and src.endswith(('.js', '.mjs'))})
                require(doc.lang == lang and dict(doc.alternates) == alternates and doc.has_h1,
                        f'New page needs a static heading and reciprocal bilingual metadata: {url}')
                directory = ('/zh' if lang == 'zh-CN' else '') + f'/{section}/'
                require(ORIGIN + directory in {urljoin(url, link) for link in doc.links},
                        f'New page needs a link back to its localized directory: {url}')
                other = 'en' if lang == 'zh-CN' else 'zh-CN'
                require(any(code == other and urljoin(url, href) == alternates[other]
                            for code, href in doc.shell_locale_links | doc.tool_locale_options if href)
                        and '/css/locale-control.css' in styles,
                        f'New page must use the shared language control: {url}')
                if section in ('tools', 'gyms'):
                    require('tool' in doc.shells and '/tools/shared/tool-header.css' in styles
                            and ('/tools/shared/tool.css' in styles or (section == 'tools' and '/tools/shared/localized-app.css' in styles))
                            and '/css/site-palette.css' in styles and '/js/site-chrome.js' in scripts,
                            f'New {id_field.removesuffix("_id")} must use the shared header, palette, stylesheet and theme: {url}')
                else:
                    require('/css/site-palette.css' in styles, f'New game must use the shared site palette: {url}')
            require(len(layouts) == 1, f'Both locales must use the same layout: {route}')
            if len(runtimes) == 2:
                require(runtimes[0] == runtimes[1], f'Both locales must share the same application modules: {route}')
            if layouts == {'localized-app'}:
                shell = REPO / f'docs/_includes/static-tools/shells/{page_id}.html'
                includes = ('static-tools/app-head.html', 'tool-header.html')
                source = shell.read_text(encoding='utf-8') if shell.is_file() else ''
                require(all(re.search(r'{%-?\s*include\s+' + re.escape(include) + r'(?=\s|[-%]})', source)
                            for include in includes), f'Reuse the shared app head and tool header: {route}')
    print(f'Checked shared layout and maintenance contracts for {checked} new tool/game/gym directories')


def main():
    global ROOT
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('site', type=Path, help='built Jekyll site directory')
    parser.add_argument('--new-since', metavar='GIT_REF', help='also validate tool/game/gym directories added since this ref')
    args = parser.parse_args()
    ROOT = args.site.resolve()
    check_cloudflare_headers()
    check_versioned_assets()
    ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    sitemap = ET.parse(ROOT / "sitemap.xml")
    rows = sitemap.findall("s:url", ns)
    urls = [entry.findtext("s:loc", namespaces=ns) for entry in rows]
    require(bool(urls) and len(urls) == len(set(urls)), "Sitemap is empty or has duplicates")
    locs = set(urls)
    require(f"Sitemap: {ORIGIN}/sitemap.xml" in (ROOT / "robots.txt").read_text(encoding="utf-8"), "robots.txt sitemap URL")
    for route in RETIRED_ROUTES:
        require(ORIGIN + route not in locs and not output(route).exists(), f"Retired page is still published: {route}")
    require((ROOT / "favicon.ico").is_file(), "Missing root favicon.ico")
    context = resource_text(ORIGIN + "/llms.txt")
    featured = context.partition("## Start here\n")[2].split("\n## ", 1)[0]
    featured_links = re.findall(r"\]\(([^)]+)\)", featured)
    require(bool(featured_links), "Missing featured links in llms.txt")
    for link in featured_links:
        require(link in locs, f"Featured llms.txt link is not a canonical sitemap URL: {link}")
    for path, lang, prefix, preview in (('/feed.xml', 'zh-cn', '/zh/', '/zh/feed/'),
                                         ('/en/feed.xml', 'en', '/en/', '/feed/')):
        feed_source = resource_text(ORIGIN + path)
        channel = ET.fromstring(feed_source).find('channel')
        require(channel.findtext('language') == lang and bool(channel.findall('item')),
                f'Empty or incorrectly localized RSS feed: {path}')
        require(all(item.findtext('link').startswith(ORIGIN + prefix) for item in channel.findall('item')),
                f'RSS contains the wrong language URLs: {path}')
        require('<?xml-stylesheet ' in feed_source and (ROOT / 'assets' / 'feed.xsl').is_file(),
                f'Missing RSS stylesheet: {path}')
        reader = document(ORIGIN + preview)
        require(reader and ORIGIN + path in reader.links, f'Missing browser-readable RSS preview: {preview}')
    aliases = json.loads(resource_text(ORIGIN + '/redirects.json'))
    require(len(aliases) > 0 and all(ORIGIN + source not in locs and target.startswith(ORIGIN + '/zh/')
                                    and output(target).is_file() for source, target in aliases.items()),
            'Legacy article redirects are missing or indexable')
    catalog = json.loads(resource_text(CATALOG_URL))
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
        if doc.shells and doc.alternates:
            alternatives = {lang: target for lang, target in doc.alternates if lang not in (doc.lang, "x-default")}
            if alternatives:
                require(doc.shell_locale_controls == 1, f"Expected one shared language control: {url}")
                require(any(urlsplit(href).path == "/css/locale-control.css" and urlsplit(href).query
                            for href in doc.stylesheets), f"Missing versioned language control stylesheet: {url}")
                links = {(lang, urljoin(url, href)) for lang, href in doc.shell_locale_links | doc.tool_locale_options if lang and href}
                require(set(alternatives.items()) <= links, f"Language control does not match hreflang targets: {url}")
        if parsed.path.startswith("/tools/") and parsed.path not in ("/tools/", "/tools/datasets/") and doc.alternates:
            require("tool" in doc.shells, f"Localized tool is missing the shared tool header: {url}")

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
    sprite = check_icon_sprite()
    for url in locs:
        path = urlsplit(url).path
        if not path.endswith(("/", ".html")):
            continue
        doc = document(url)
        if doc:
            if path.startswith(("/tools/", "/games/")):
                check_entry_files(url, doc)
            require(not (doc.sprite_icons - sprite), f"Unknown shared icons at {url}: {sorted(doc.sprite_icons - sprite)}")
            retired = {urlsplit(urljoin(url, link)).path for link in doc.links}.intersection(RETIRED_ROUTES)
            require(not retired, f"Links to retired pages at {url}: {retired}")
    for route in ("/404.html", "/offline.html", "/zh/404.html", "/zh/offline.html", "/portfolio/dist/"):
        url = ORIGIN + route
        doc = document(url)
        require(url not in locs and doc and "noindex" in doc.meta.get("robots", ""), f"Utility URL is indexable: {route}")
    for path in ("/404.html", "/offline.html"):
        en, zh = document(ORIGIN + path), document(ORIGIN + "/zh" + path)
        require(en and zh and en.lang == "en" and zh.lang == "zh-CN" and
                "/zh" + path in en.links and path in zh.links,
                f"Missing reciprocal locale switch: {path}")
    for path in ("/", "/tools/", "/about/", "/archive/", "/portfolio/", "/games/", "/gyms/", "/privacy/", "/contact/"):
        en, zh = ORIGIN + path, ORIGIN + "/zh" + path
        require(en in locs and zh in locs, f"Missing locale from sitemap: {path}")
        doc = document(en)
        if doc:
            require(zh in {urljoin(en, a) for a in doc.links}, f"No navigable language link from {en}")
    en = catalog["directories"]["en"]
    zh = catalog["directories"]["zh-CN"]
    directory = document(en)
    chinese_directory = document(zh)
    chinese_links = {urljoin(zh, link) for link in chinese_directory.links} if chinese_directory else set()
    require(bool(directory), "Missing catalog landing page")
    if directory:
        links = {urljoin(en, a) for a in directory.links}
        ids = set()
        for tool in catalog["tools"]:
            tool_id, url = tool["id"], tool["url"]
            require(tool_id not in ids, f"Duplicate catalog ID: {tool_id}")
            ids.add(tool_id)
            require(url in locs and url in links, f"Tool not discoverable from directory and sitemap: {url}")
            localized = tool["localized_urls"]
            if tool_id in {"calcflow", "pholo", "genplant", "image-studio", "t-sim"}:
                require(localized.get("zh-CN") == url + "zh/", f"Missing canonical Chinese app link: {url}")
                require(url + "zh/" in chinese_links, f"Chinese app link is missing from the directory: {url}")
                app = document(url)
                require(app and any(urlsplit(src).path == "/js/site-locale.js" for src in app.scripts),
                        f"Missing shared language preference: {url}")
            for lang, other in localized.items():
                if lang == "zh-CN" and other == url + "?lang=zh-CN":
                    require(other in chinese_links and other not in locs, f"Chinese app link is not discoverable separately from the sitemap: {other}")
                else:
                    require(other in locs, f"Localized tool URL is not in sitemap: {other}")
    doc = document(ORIGIN + '/tools/image-studio/')
    require(doc and doc.has_h1 and {"/privacy/", "/zh/privacy/"} <= doc.links,
            "Image Studio is missing its static article or localized privacy links")
    slop = ROOT / 'tools/web-slop-index'
    snapshot = json.loads((slop / 'data.json').read_text(encoding='utf-8'))
    with (slop / 'history.csv').open(encoding='utf-8', newline='') as handle:
        actual = [(row.get('source'), row.get('week_start_utc'), row.get('texts')) for row in csv.DictReader(handle)]
    expected = [(source['id'], row['week'], str(row['texts'])) for source in snapshot['sources'] for row in source['weeks']]
    require(bool(expected) and actual == expected, 'Web Slop Index CSV must have one row per published source-week')
    index = json.loads(resource_text(ORIGIN + "/search.json"))
    require({row['type'] for row in index} == {'article', 'tool', 'game', 'gym', 'portfolio'}, 'Missing site search types')
    require(len({(row['note'], row['lang']) for row in index}) == len(index), 'Duplicate search results in one language')
    localized_search_urls = {urljoin(ORIGIN, row['url']) for row in index if row['type'] in {'tool', 'game', 'gym'}}
    listed_games = json.loads(resource_text(GAMES_CATALOG_URL))['games']
    listed_gyms = json.loads(resource_text(GYMS_CATALOG_URL))['gyms']
    for entry in catalog['tools'] + listed_games + listed_gyms:
        require({entry['url'], *entry['localized_urls'].values()} <= localized_search_urls,
                f"Catalog entry missing from search: {entry['id']}")
    for row in index:
        require(bool(row['title']) and not row['title'].startswith('[Tch]') and output(row['url']).is_file(),
                f'Invalid search result: {row}')
    notes = [row for row in index if row['type'] == 'article' and row['lang'] == 'en' and row['url'].startswith('/en/')]
    require(bool(notes) and len({row["note"] for row in notes}) == len(notes), "Missing or duplicate English notes in search")
    for row in notes:
        note_url = ORIGIN + row["url"]
        original_url = ORIGIN + row["note"]
        translated, original = document(note_url), document(original_url)
        if not translated or not original:
            continue
        require(translated.lang == "en" and original.lang == "zh-CN", f"Wrong note language: {note_url}")
        require(row["note"] in translated.links and row["url"] in original.links,
                f"Missing reciprocal note link: {note_url}")

    require('## Sources and methods' in (slop / 'llms.txt').read_text(encoding='utf-8').splitlines(), 'Web Slop Index citation guide lost line breaks')
    for path in ('/tools/web-slop-index/', '/tools/web-slop-index/zh/'):
        doc = document(ORIGIN + path)
        require(doc and '/tools/web-slop-index/llms.txt' in doc.links, f'Missing citation guide link: {path}')
    check_home_and_catalog(catalog, locs)
    check_profile(locs)
    check_ai_radar(catalog, locs)
    check_games_catalog(locs)
    check_downloads(catalog, locs)
    check_dual_audience(catalog, locs)
    if args.new_since:
        check_new_pages(args.new_since, locs)
    print(f"Checked {len(urls)} sitemap URLs, {len(catalog['tools'])} tools and {len(AI_RADAR_IDS) * 4} AI radar routes")
    if ERRORS:
        print("\n".join(ERRORS), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
