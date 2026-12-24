#!/usr/bin/env python3
"""Check the shared research snapshot contract, optionally in a built Astro site."""

import argparse
from datetime import datetime, timedelta
from html.parser import HTMLParser
import gzip
import json
from pathlib import Path
import re
from urllib.parse import urlsplit


DOCS = Path(__file__).resolve().parents[3] / "public"
COLLECTORS = {
    "doaj": ("oa-journal-finder", "journal-apc-compare"),
    "proceedings": ("conference-proceedings",),
    "journal-trends": ("journal-output-trends",),
    "paper-status": ("paper-status-lookup",),
}
TOOL_IDS = tuple(tool_id for ids in COLLECTORS.values() for tool_id in ids)
UTC_TIMESTAMP = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|\+00:00)")


def read_json(path):
    payload = path.read_bytes()
    data = json.loads(gzip.decompress(payload) if path.suffix == ".gz" else payload)
    if not isinstance(data, dict):
        raise ValueError(f"{path}: expected a JSON object")
    return data


def https_url(value):
    if not isinstance(value, str) or not value.startswith("https://") or any(c.isspace() for c in value):
        return False
    parts = urlsplit(value)
    return bool(parts.hostname) and parts.username is None and parts.password is None


def check_data(tool_id):
    preview = read_json(DOCS.parent / "src/data/site" / "research" / f"{tool_id}.json")
    source = DOCS.parent / "src/data/site/research" / f"{tool_id}.json.gz"
    full = read_json(source if source.exists() else DOCS / "tools" / tool_id / "data.json")
    if type(full.get("schema_version")) is not int or full["schema_version"] != 1 or full.get("tool_id") != tool_id:
        raise ValueError("full dataset must have schema_version 1 and the matching tool_id")
    for key in ("updated_at", "record_count", "sources"):
        if key not in preview or preview[key] != full.get(key):
            raise ValueError(f"preview and full dataset disagree on {key}")
    updated = full["updated_at"]
    if not isinstance(updated, str) or not UTC_TIMESTAMP.fullmatch(updated) or datetime.fromisoformat(updated).utcoffset() != timedelta(0):
        raise ValueError("updated_at must be an ISO timestamp in UTC")
    if any(type(snapshot["record_count"]) is not int or snapshot["record_count"] <= 0 for snapshot in (preview, full)):
        raise ValueError("record_count must be a positive integer")
    if not isinstance(full["sources"], list) or not full["sources"]:
        raise ValueError("expected at least one data source")
    for source in full["sources"]:
        if not isinstance(source, dict) or not https_url(source.get("url")):
            raise ValueError("each source must have an HTTPS URL")
        if any(not isinstance(source.get(key), str) or not source[key].strip() for key in ("name", "license")):
            raise ValueError("each source must have a name and license")
        if "license_url" in source and not https_url(source["license_url"]):
            raise ValueError("license_url, when present, must be an HTTPS URL")
    if f"/tools/{tool_id}/llms.txt" not in json.loads((DOCS.parent / "src/data/routes.json").read_text(encoding="utf-8")):
        raise ValueError("missing citation text")
    return full


class ResearchPage(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.lang = None
        self.headings = 0
        self.links = set()
        self.related = set()
        self.times = set()
        self.datasets = []
        self.in_related = False
        self.structured = None
        self.feed(path.read_text(encoding="utf-8"))
        self.close()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "html":
            self.lang = attrs.get("lang")
        elif tag == "h1":
            self.headings += 1
        elif tag == "time":
            self.times.add(attrs.get("datetime"))
        elif tag == "nav" and attrs.get("aria-labelledby") == "research-related-heading":
            self.in_related = True
        elif tag == "a" and attrs.get("href"):
            self.links.add(attrs["href"])
            if self.in_related:
                self.related.add(urlsplit(attrs["href"]).path)
        elif tag == "script" and attrs.get("type") == "application/ld+json":
            self.structured = []

    def handle_data(self, data):
        if self.structured is not None:
            self.structured.append(data)

    def handle_endtag(self, tag):
        if tag == "nav":
            self.in_related = False
        elif tag == "script" and self.structured is not None:
            data = json.loads("".join(self.structured))
            if isinstance(data, dict) and data.get("@type") == "Dataset":
                self.datasets.append(data)
            self.structured = None


def check_built(tool_id, full, site):
    base = site / "tools" / tool_id
    if read_json(base / "data.json") != full:
        raise ValueError("built data.json differs from the source dataset")
    if not (base / "llms.txt").read_text(encoding="utf-8").strip():
        raise ValueError("built llms.txt is empty")
    data_route = f"/tools/{tool_id}/data.json"
    citation_route = f"/tools/{tool_id}/llms.txt"
    sources = {source["url"] for source in full["sources"]}
    for lang, suffix in (("en", ""), ("zh-CN", "zh/")):
        page = ResearchPage(base / suffix / "index.html")
        if page.lang != lang or page.headings != 1 or full["updated_at"] not in page.times:
            raise ValueError(f"{lang}: expected the page language, one H1 and the snapshot timestamp")
        if not sources.issubset(page.links) or any(
            not any(urlsplit(href).path.endswith(route) for href in page.links)
            for route in (data_route, citation_route)
        ):
            raise ValueError(f"{lang}: missing source, dataset or citation links")
        if len(page.datasets) != 1:
            raise ValueError(f"{lang}: expected one Dataset JSON-LD document")
        dataset = page.datasets[0]
        if (dataset.get("identifier") != tool_id or dataset.get("inLanguage") != lang
                or dataset.get("dateModified") != full["updated_at"]
                or set(dataset.get("isBasedOn", [])) != sources):
            raise ValueError(f"{lang}: Dataset JSON-LD metadata does not match the snapshot")
        content_url = dataset.get("distribution", {}).get("contentUrl", "")
        if not https_url(content_url) or not urlsplit(content_url).path.endswith(data_route):
            raise ValueError(f"{lang}: the Dataset does not expose the public JSON download")
        expected_routes = [f"/tools/{other}/{suffix}" for other in TOOL_IDS if other != tool_id]
        if not page.related or any(not any(link.endswith(route) for route in expected_routes) for link in page.related):
            raise ValueError(f"{lang}: related links must point to other research tools in the same language")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--collector", choices=COLLECTORS, help="check only one collector's snapshots")
    parser.add_argument("--site", type=Path, help="also verify pages and data in a built Astro site")
    args = parser.parse_args()
    failed = False
    for tool_id in COLLECTORS[args.collector] if args.collector else TOOL_IDS:
        try:
            full = check_data(tool_id)
            if args.site:
                check_built(tool_id, full, args.site)
        except (OSError, ValueError, TypeError) as exc:
            print(f"{tool_id}: {exc}")
            failed = True
        else:
            print(f"{tool_id}: verified ({full['record_count']:,} records)")
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())
