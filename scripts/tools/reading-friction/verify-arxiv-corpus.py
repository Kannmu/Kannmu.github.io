#!/usr/bin/env python3
"""Check the pinned arXiv reading-friction corpus; add --verify-source for Atom verification."""

import argparse
import json
import re
from collections import Counter
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen
from xml.etree import ElementTree as ET

FIXTURE = Path(__file__).with_name("fixtures") / "arxiv.cs.json"
API_URL = "https://export.arxiv.org/api/query"
NAMESPACES = {"a": "http://www.w3.org/2005/Atom", "x": "http://arxiv.org/schemas/atom"}
FAMILIES = {"stack", "pair", "verb", "agency", "relative", "dependency"}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def normalize(text):
    return " ".join(text.split())


def check_fixture(corpus):
    require(corpus["schemaVersion"] == 1, "Unsupported fixture schema")
    source = corpus["source"]
    require(source["apiUrl"] == API_URL, "Unexpected arXiv API URL")
    require(source["expectNoFlagFamilies"] == ["stack", "pair"], "Unexpected negative scope")
    entries = corpus["entries"]
    require(len({row["id"] for row in entries}) == len(entries), "Duplicate fixture ID")
    excerpts = {row["id"]: row for row in entries if row["kind"] == "arxiv-excerpt"}
    dates = []
    categories = Counter()
    negative_count = positive_count = 0
    for row in entries:
        id_, text = row["id"], row["text"]
        negatives, positives = row["expectNoFlag"], row["expectFlag"]
        anchors = negatives + [anchor["text"] for anchor in positives]
        require(bool(negatives), f"{id_}: missing negative anchors")
        require(len(set(anchors)) == len(anchors), f"{id_}: duplicate anchors")
        for anchor in anchors:
            index = text.find(anchor)
            require(anchor and index >= 0 and text.find(anchor, index + 1) == -1,
                    f"{id_}: anchor must occur exactly once: {anchor!r}")
        for anchor in positives:
            require(anchor["family"] in FAMILIES, f"{id_}: unknown rule family")
        negative_count += len(negatives)
        positive_count += len(positives)
        if id_ in excerpts:
            require(not positives, f"{id_}: a real excerpt must not declare positive controls")
            require(re.fullmatch(r"[0-9]{4}\.[0-9]{5}v[1-9][0-9]*", id_), f"{id_}: no pinned version")
            require(row["sourceUrl"] == f"https://arxiv.org/abs/{id_}", f"{id_}: incorrect source URL")
            require(row["authors"] and row["title"], f"{id_}: missing attribution")
            primary = row["primaryCategory"]
            require(primary.startswith("cs.") and primary in row["categories"], f"{id_}: invalid primary category")
            start, end = (row["sourceSpan"][key] for key in ("start", "end"))
            require(0 <= start < end and end - start == len(text) and text == normalize(text),
                    f"{id_}: invalid source range or whitespace")
            dates.append(row["publishedAt"][:10])
            categories[primary] += 1
        else:
            require(row["kind"] == "synthetic-rewrite" and id_.startswith("synthetic-"),
                    f"{id_}: unexpected fixture kind")
            require(row["basedOn"] in excerpts, f"{id_}: unknown source excerpt")
    require(bool(dates), "No real abstracts")
    require(corpus["aggregate"] == {
        "excerpts": len(excerpts),
        "syntheticRewrites": len(entries) - len(excerpts),
        "submittedDateUtcInclusive": [min(dates), max(dates)],
        "primaryCategories": dict(categories),
        "expectNoFlagAnchors": negative_count,
        "expectFlagAnchors": positive_count,
    }, "Fixture aggregate is stale")
    return excerpts


def verify_source(excerpts):
    # One request with versioned identifiers; do not emit or save full abstracts.
    query = urlencode({"id_list": ",".join(excerpts), "max_results": len(excerpts)})
    with urlopen(f"{API_URL}?{query}", timeout=30) as response:
        xml = response.read(2_000_001)
    require(len(xml) <= 2_000_000, "Unexpectedly large Atom response")
    feed = ET.fromstring(xml)
    entries = feed.findall("a:entry", NAMESPACES)
    by_id = {node.findtext("a:id", namespaces=NAMESPACES).rsplit("/", 1)[-1]: node for node in entries}
    require(len(entries) == len(by_id) and by_id.keys() == excerpts.keys(),
            f"arXiv returned different IDs (missing {sorted(excerpts.keys() - by_id.keys())}, "
            f"unexpected {sorted(by_id.keys() - excerpts.keys())})")
    for id_, row in excerpts.items():
        atom = by_id[id_]
        fields = {
            "title": normalize(atom.findtext("a:title", namespaces=NAMESPACES)),
            "authors": [author.text for author in atom.findall("a:author/a:name", NAMESPACES)],
            "publishedAt": atom.findtext("a:published", namespaces=NAMESPACES),
            "primaryCategory": atom.find("x:primary_category", NAMESPACES).get("term"),
            "categories": [category.get("term") for category in atom.findall("a:category", NAMESPACES)],
        }
        for key, value in fields.items():
            require(row[key] == value, f"{id_}: source mismatch for {key}")
        summary = normalize(atom.findtext("a:summary", namespaces=NAMESPACES))
        start, end = (row["sourceSpan"][key] for key in ("start", "end"))
        require(summary[start:end] == row["text"] and len(row["text"]) < len(summary),
                f"{id_}: text does not match the pinned excerpt range")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify-source", action="store_true", help="compare every excerpt with the official Atom API")
    args = parser.parse_args()
    try:
        corpus = json.loads(FIXTURE.read_text(encoding="utf-8"))
        excerpts = check_fixture(corpus)
        if args.verify_source:
            verify_source(excerpts)
    except (OSError, ValueError, TypeError, KeyError, AttributeError, ET.ParseError) as error:
        parser.exit(1, f"arXiv fixture verification failed: {error}\n")
    print(f"Checked {len(excerpts)} pinned arXiv excerpts and {len(corpus['entries']) - len(excerpts)} synthetic rewrites"
          f"{' against arXiv Atom records' if args.verify_source else ' locally'}.")


if __name__ == "__main__":
    main()
