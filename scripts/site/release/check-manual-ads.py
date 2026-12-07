#!/usr/bin/env python3
"""Check that a Jekyll artifact contains only explicitly configured manual ad slots."""

import argparse
import json
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

import yaml

REPO = Path(__file__).resolve().parents[3]
LOADER = "/js/manual-ads.js"
STYLESHEET = "/css/ads.css"
PLACEMENTS = {"tool_end", "article_end"}
MARKERS = re.compile(r"adsbygoogle|enable_page_level_ads|data-ad-client|data-ad-slot|data-manual-ad|manual-ads\.js|css/ads\.css", re.I)


class AdMarkup(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.language = ""
        self.placements = []
        self.units = []
        self.loaders = []
        self.styles = 0
        self.direct = 0
        self.in_inline_script = False
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "html":
            self.language = attrs.get("lang", "")
        if "data-manual-ad" in attrs:
            self.placements.append((tag, attrs))
        if "adsbygoogle" in (attrs.get("class") or "").split() or "data-ad-slot" in attrs or "data-ad-client" in attrs:
            self.units.append((tag, attrs))
        if tag == "script":
            src = urlsplit(attrs.get("src") or "").path
            if src == LOADER:
                self.loaders.append(attrs)
            elif "adsbygoogle" in src:
                self.direct += 1
            self.in_inline_script = not src
        if tag == "link" and urlsplit(attrs.get("href") or "").path == STYLESHEET:
            self.styles += 1

    def handle_data(self, data):
        if self.in_inline_script and re.search(r"\b(?:adsbygoogle|enable_page_level_ads)\b", data):
            self.direct += 1

    def handle_endtag(self, tag):
        if tag == "script":
            self.in_inline_script = False


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site", type=Path)
    parser.add_argument("--preview", action="store_true", help="Check a development build with placeholders.")
    parser.add_argument("--config", type=Path, action="append", default=[], help="Additional Jekyll config used for this build.")
    args = parser.parse_args()

    manifest = json.loads((REPO / "docs/_data/manual_ads.json").read_text(encoding="utf-8"))
    config = yaml.safe_load((REPO / "docs/_config.yml").read_text(encoding="utf-8"))
    for path in args.config:
        override = yaml.safe_load(path.read_text(encoding="utf-8"))
        if "adsense_slots" in override:
            override["adsense_slots"] = {**config.get("adsense_slots", {}), **override["adsense_slots"]}
        config.update(override)

    paths = {}
    for route, position in manifest.items():
        if position not in PLACEMENTS or not re.fullmatch(r"/(?:[A-Za-z0-9._-]+/)+", route) or set(route.split("/")) & {".", ".."}:
            parser.error(f"Invalid manual placement: {route} ({position})")
        paths[args.site / route.strip("/") / "index.html"] = (route, position)

    errors = []
    visited = set()
    count = 0
    for path in args.site.rglob("*.html"):
        route, position = paths.get(path, ("/" + path.relative_to(args.site).as_posix(), None))
        if position:
            visited.add(path)
        source = path.read_text(encoding="utf-8-sig", errors="replace")
        if not position and not MARKERS.search(source):
            continue
        doc = AdMarkup(source)
        slot = str(config.get("adsense_slots", {}).get(position) or "")
        live = bool(position and not args.preview and config.get("adsense_serving_enabled") is True and re.fullmatch(r"[0-9]+", slot))
        preview = bool(position and args.preview)
        active = live or preview
        if doc.direct:
            errors.append(f"{route}: Google runtime must not appear directly in page HTML")
        if (len(doc.placements), len(doc.units), len(doc.loaders), doc.styles) != (int(active), int(live), int(live), int(active)):
            errors.append(f"{route}: unexpected ad component, unit, loader or stylesheet count")
            continue
        if not active:
            continue
        count += 1
        tag, attrs = doc.placements[0]
        if tag != "aside" or attrs["data-manual-ad"] != position or ("data-ad-preview" in attrs) != preview:
            errors.append(f"{route}: wrong position or preview mode")
        if live:
            unit_tag, unit = doc.units[0]
            loader = doc.loaders[0]
            label = "广告" if doc.language == "zh-CN" else "Advertisements"
            if (unit_tag != "ins" or unit.get("data-ad-client") != config["adsense_publisher"]
                    or unit.get("data-ad-slot") != slot or "data-full-width-responsive" in unit
                    or attrs.get("data-ad-origin") != config["url"] or attrs.get("aria-label") != label):
                errors.append(f"{route}: wrong publisher, manual ad unit, origin or label")
            if ("defer" not in loader or loader.get("fetchpriority") != "low"
                    or urlsplit(loader["src"]).query != f"v={config['asset_versions']['manual_ads_js']}"):
                errors.append(f"{route}: ad loader must be deferred, low priority, and versioned")

    if visited != set(paths):
        errors.extend(f"{paths[path][0]}: placement route missing from build" for path in paths.keys() - visited)
    if errors:
        parser.exit(1, "\n".join(errors) + "\n")
    print(f"Checked manual AdSense policy: {count} {'preview' if args.preview else 'production'} placements across {len(paths)} registered routes.")


if __name__ == "__main__":
    main()
