#!/usr/bin/env python3
"""Refresh the CC0 proceedings index from the official DBLP SPARQL service."""

import argparse
from collections import Counter
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import sys
from tempfile import NamedTemporaryFile
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

TOOL_ID = "conference-proceedings"
ROOT = Path(__file__).resolve().parents[3]
PUBLIC = ROOT / f"public/tools/{TOOL_ID}/data.json"
PREVIEW = ROOT / f"src/data/site/research/{TOOL_ID}.json"
ENDPOINT = "https://sparql.dblp.org/sparql"
DBLP = "https://dblp.org"
WINDOW = 6
SOURCES = [{
    "name": "DBLP Computer Science Bibliography",
    "url": "https://sparql.dblp.org/",
    "license": "CC0 1.0",
    "license_url": "https://creativecommons.org/publicdomain/zero/1.0/",
}]
AREAS = {
    "ml": ("Machine learning", "机器学习"),
    "nlp": ("Natural language processing", "自然语言处理"),
    "vision": ("Computer vision", "计算机视觉"),
    "retrieval-mining": ("Retrieval & data mining", "信息检索与数据挖掘"),
    "databases": ("Databases", "数据库"),
    "systems": ("Systems & networking", "系统与网络"),
    "security": ("Security & privacy", "安全与隐私"),
    "hci": ("Human-computer interaction", "人机交互"),
    "se": ("Software engineering", "软件工程"),
    "theory": ("Theory & verification", "理论与形式化验证"),
    "hardware-hpc": ("Architecture & HPC", "体系结构与高性能计算"),
    "robotics": ("Robotics", "机器人"),
}
# Short names, discovery aliases and broad subject groupings are curated here;
# names of series and records come from DBLP.
SERIES = {
    "nips": ("NeurIPS", "ml", ("NIPS",)),
    "icml": ("ICML", "ml", ()),
    "iclr": ("ICLR", "ml", ()),
    "acl": ("ACL", "nlp", ()),
    "emnlp": ("EMNLP", "nlp", ()),
    "cvpr": ("CVPR", "vision", ()),
    "sigir": ("SIGIR", "retrieval-mining", ()),
    "kdd": ("KDD", "retrieval-mining", ("SIGKDD",)),
    "sigmod": ("SIGMOD", "databases", ()),
    "icde": ("ICDE", "databases", ()),
    "sigcomm": ("SIGCOMM", "systems", ()),
    "sosp": ("SOSP", "systems", ()),
    "osdi": ("OSDI", "systems", ()),
    "sp": ("IEEE S&P", "security", ("SP", "IEEE Security and Privacy", "Oakland")),
    "uss": ("USENIX Security", "security", ("USS", "USENIX Security Symposium")),
    "ccs": ("CCS", "security", ("ACM CCS",)),
    "chi": ("CHI", "hci", ("ACM CHI",)),
    "uist": ("UIST", "hci", ()),
    "icse": ("ICSE", "se", ()),
    "cav": ("CAV", "theory", ()),
    "stoc": ("STOC", "theory", ()),
    "focs": ("FOCS", "theory", ()),
    "isca": ("ISCA", "hardware-hpc", ()),
    "sc": ("SC", "hardware-hpc", ("Supercomputing",)),
    "icra": ("ICRA", "robotics", ()),
}
METHOD = {
    "year": "DBLP yearOfPublication of the proceedings volume",
    "volume": "DBLP Editorship with BibTeX type Proceedings, a table of contents, and a linked Inproceedings record on that same table of contents",
    "indexed_count": "Distinct DBLP Inproceedings with publishedAsPartOf pointing to the volume and listedOnTocPage matching its table of contents",
    "sample": "Matching Inproceedings record with the smallest DBLP URI",
}


def sparql(first, last):
    streams = " ".join(f"<{DBLP}/streams/conf/{key}>" for key in sorted(SERIES))
    return f"""PREFIX dblp: <https://dblp.org/rdf/schema#>
SELECT ?stream ?seriesTitle ?seriesPage ?volume ?year ?toc ?volumeTitle ?indexed ?sample ?sampleTitle WHERE {{
  {{ SELECT ?stream ?volume ?year ?toc (COUNT(DISTINCT ?pub) AS ?indexed) (MIN(?pub) AS ?sample) WHERE {{
    VALUES ?stream {{ {streams} }}
    ?volume a dblp:Editorship; dblp:bibtexType <http://purl.org/net/nknouf/ns/bibtex#Proceedings>;
            dblp:publishedInStream ?stream; dblp:yearOfPublication ?year; dblp:listedOnTocPage ?toc .
    FILTER(STR(?year) >= "{first}" && STR(?year) <= "{last}")
    ?pub a dblp:Inproceedings; dblp:publishedAsPartOf ?volume; dblp:listedOnTocPage ?toc .
  }} GROUP BY ?stream ?volume ?year ?toc }}
  ?stream dblp:primaryStreamTitle ?seriesTitle; dblp:indexPage ?seriesPage .
  ?volume dblp:title ?volumeTitle .
  ?sample dblp:title ?sampleTitle .
}}"""


def request_bindings(first, last):
    request = Request(ENDPOINT + "?" + urlencode({"query": sparql(first, last)}), headers={
        "Accept": "application/sparql-results+json",
        "User-Agent": f"KannmuSite {TOOL_ID} (+https://kannmu.com/tools/{TOOL_ID}/)",
    })
    # A single batched request per run; no automatic retries on rate limits.
    with urlopen(request, timeout=45) as response:
        if response.status != 200 or response.headers.get_content_type() != "application/sparql-results+json":
            raise ValueError(f"Unexpected SPARQL status or content type: {response.status}")
        payload = response.read(4_000_001)
        if len(payload) > 4_000_000:
            raise ValueError("SPARQL response exceeds size limit")
    result = json.loads(payload)
    if not isinstance(result, dict) or not isinstance(result.get("results"), dict):
        raise ValueError("Invalid SPARQL results object")
    bindings = result["results"].get("bindings")
    if not isinstance(bindings, list) or not bindings:
        raise ValueError("Missing SPARQL bindings")
    return bindings


def binding(row, field, *types):
    if not isinstance(row, dict):
        raise ValueError("Invalid SPARQL binding row")
    term = row.get(field)
    if not isinstance(term, dict) or term.get("type") not in types or not isinstance(term.get("value"), str):
        raise ValueError(f"Invalid SPARQL binding: {field}")
    return term["value"]


def clean_text(value):
    if not isinstance(value, str) or not value.strip() or any(ord(char) < 32 and not char.isspace() for char in value):
        raise ValueError("Missing or malformed title")
    return " ".join(value.split())


def dblp_url(value, prefix):
    if not isinstance(value, str) or not value.startswith(DBLP + prefix):
        raise ValueError(f"Unexpected DBLP URL: {value!r}")
    path = urlsplit(value).path
    suffix = path.removeprefix(prefix)
    if (not re.fullmatch(r"[A-Za-z0-9_.~%/+:-]+", suffix)
            or any(part in {"", ".", ".."} for part in suffix.split("/"))
            or value != DBLP + path):
        raise ValueError(f"Invalid DBLP URL: {value!r}")
    return value


def series_row(series_id, title, page):
    abbr, area, aliases = SERIES[series_id]
    return {"id": series_id, "abbr": abbr, "title": clean_text(title), "aliases": list(aliases),
            "area": area, "source_url": f"{DBLP}/streams/conf/{series_id}", "index_url": dblp_url(page, "/db/conf/")}


def checked_record(series_id, year, title, toc, volume, indexed, sample, sample_title, first, last):
    if series_id not in SERIES or type(year) is not int or not first <= year <= last or type(indexed) is not int or indexed < 1:
        raise ValueError("Invalid series, year or indexed count")
    return {"series_id": series_id, "year": year, "title": clean_text(title),
            "toc_url": dblp_url(toc, "/db/conf/"), "volume_url": dblp_url(volume, "/rec/conf/"),
            "indexed_count": indexed, "sample_url": dblp_url(sample, "/rec/"), "sample_title": clean_text(sample_title)}


def decode(bindings, first, last):
    series = {}
    volumes = {}
    for row in bindings:
        uri = binding(row, "stream", "uri")
        series_id = uri.rsplit("/", 1)[-1]
        if series_id not in SERIES or uri != f"{DBLP}/streams/conf/{series_id}":
            raise ValueError(f"Unexpected stream: {uri}")
        item = series_row(series_id, binding(row, "seriesTitle", "literal"), binding(row, "seriesPage", "uri"))
        if series.setdefault(series_id, item) != item:
            raise ValueError(f"Conflicting series metadata: {series_id}")
        record = checked_record(series_id, int(binding(row, "year", "literal", "typed-literal")),
                                binding(row, "volumeTitle", "literal"), binding(row, "toc", "uri"),
                                binding(row, "volume", "uri"), int(binding(row, "indexed", "literal", "typed-literal")),
                                binding(row, "sample", "uri"), binding(row, "sampleTitle", "literal"), first, last)
        key = record["volume_url"], record["toc_url"]
        if volumes.setdefault(key, record) != record:
            raise ValueError(f"Conflicting volume metadata: {key}")
    return list(series.values()), list(volumes.values())


def timestamp(value):
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ", value):
        raise ValueError("updated_at must be a UTC ISO timestamp ending in Z")
    return datetime.fromisoformat(value[:-1] + "+00:00")


def create_data(series, records, updated):
    last = timestamp(updated).year
    first = last - WINDOW + 1
    series = sorted(series, key=lambda item: item["abbr"].casefold())
    records = sorted(records, key=lambda item: (-item["year"], SERIES[item["series_id"]][0].casefold(),
                                                 -item["indexed_count"], item["volume_url"], item["toc_url"]))
    if sorted(item["id"] for item in series) != sorted(SERIES):
        raise ValueError("Snapshot is missing configured DBLP series")
    if set(item["series_id"] for item in records) != set(SERIES):
        raise ValueError("Snapshot is missing records for configured series")
    keys = {(item["volume_url"], item["toc_url"]) for item in records}
    if len(keys) != len(records):
        raise ValueError("Duplicate volume/contents pairs")
    by_year = Counter(item["year"] for item in records)
    if any(len({item["series_id"] for item in records if item["year"] == year}) < len(SERIES) * 0.7
           for year in range(first, last)):
        raise ValueError("Incomplete coverage in a historical year")
    return {"schema_version": 1, "tool_id": TOOL_ID, "updated_at": updated, "sources": SOURCES,
            "coverage": {"first_year": first, "last_year": last, "by_year": [
                {"year": year, "volume_count": count} for year, count in sorted(by_year.items(), reverse=True)]},
            "method": METHOD, "areas": [{"id": area, "en": en, "zh": zh} for area, (en, zh) in AREAS.items()],
            "series": series, "record_count": len(records), "records": records}


def create_preview(data):
    """Show a real recent volume for each area without duplicating the catalog."""
    latest_complete = data["coverage"]["last_year"] - 1
    series = {item["id"]: item for item in data["series"]}
    ordered = sorted(data["records"], key=lambda item: (abs(latest_complete - item["year"]),
                                                        item["year"] > latest_complete, -item["indexed_count"]))
    by_area = {}
    for record in ordered:
        info = series[record["series_id"]]
        area = info["area"]
        if area not in by_area:
            by_area[area] = {**record, "abbr": info["abbr"], "index_url": info["index_url"],
                             "area_en": AREAS[area][0], "area_zh": AREAS[area][1]}
    preview = sorted(by_area.values(), key=lambda item: item["abbr"].casefold())
    return {"updated_at": data["updated_at"], "sources": data["sources"], "record_count": data["record_count"],
            "coverage": data["coverage"], "series_count": len(data["series"]), "area_count": len(data["areas"]),
            "preview": preview}


def validate(data):
    if not isinstance(data, dict) or type(data.get("schema_version")) is not int or data["schema_version"] != 1:
        raise ValueError("Unsupported snapshot schema")
    updated = data["updated_at"]
    last = timestamp(updated).year
    first = last - WINDOW + 1
    series = [series_row(row["id"], row["title"], row["index_url"]) for row in data["series"]]
    records = [checked_record(row["series_id"], row["year"], row["title"], row["toc_url"], row["volume_url"],
                              row["indexed_count"], row["sample_url"], row["sample_title"], first, last)
               for row in data["records"]]
    if encode(create_data(series, records, updated)) != encode(data):
        raise ValueError("Noncanonical or inconsistent snapshot")


def encode(data):
    return (json.dumps(data, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def read_data(path):
    return json.loads(path.read_bytes())


def check(public, preview):
    data = read_data(public)
    validate(data)
    if (public.read_bytes().replace(b"\r\n", b"\n") != encode(data)
            or preview.read_bytes().replace(b"\r\n", b"\n") != encode(create_preview(data))):
        raise ValueError("Snapshot or Astro preview does not match the generated output")
    return data


def guard_coverage(previous, current):
    """Reject severe losses in the overlapping window before replacing snapshots."""
    low, high = current["coverage"]["first_year"], current["coverage"]["last_year"]
    old = Counter((row["series_id"], row["year"]) for row in previous["records"] if low <= row["year"] <= high)
    new = Counter((row["series_id"], row["year"]) for row in current["records"])
    if old.keys() - new.keys() or sum((old - new).values()) > sum(old.values()) * 0.1:
        raise ValueError("Unexpected loss of DBLP coverage in the previous snapshot's years")


def write_outputs(outputs):
    """Stage all writes before replacing either file, and roll back a partial replace."""
    staged, replaced = {}, []
    try:
        for path, content in outputs.items():
            path.parent.mkdir(parents=True, exist_ok=True)
            previous = path.read_bytes() if path.exists() else None
            if previous is not None and previous.replace(b"\r\n", b"\n") == content:
                continue
            with NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
                staged[path] = (Path(tmp.name), previous)
                tmp.write(content)
        for path, (stage, _) in staged.items():
            stage.replace(path)
            replaced.append(path)
    except OSError:
        for path in reversed(replaced):
            _, previous = staged[path]
            if previous is None:
                path.unlink()
            else:
                with NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
                    tmp.write(previous)
                Path(tmp.name).replace(path)
        raise
    finally:
        for stage, _ in staged.values():
            stage.unlink(missing_ok=True)


def refresh(public, preview, now):
    last = now.year
    first = last - WINDOW + 1
    series, records = decode(request_bindings(first, last), first, last)
    data = create_data(series, records, now.strftime("%Y-%m-%dT%H:%M:%SZ"))
    if public.exists():
        previous = read_data(public)
        if not isinstance(previous, dict) or previous.get("tool_id") != TOOL_ID or previous.get("schema_version") != 1:
            raise ValueError("Unexpected previous snapshot identity")
        timestamp(previous["updated_at"])
        guard_coverage(previous, data)
        if {**data, "updated_at": previous["updated_at"]} == previous:
            data["updated_at"] = previous["updated_at"]
    validate(data)
    write_outputs({public: encode(data), preview: encode(create_preview(data))})
    return data


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="validate both committed snapshots without a network request")
    args = parser.parse_args(argv)
    try:
        data = check(PUBLIC, PREVIEW) if args.check else refresh(PUBLIC, PREVIEW, datetime.now(timezone.utc))
    except (OSError, ValueError, KeyError, TypeError) as error:
        print(f"{TOOL_ID}: {error}", file=sys.stderr)
        return 1
    print(f"{TOOL_ID}: {data['record_count']} volumes, {len(data['series'])} series, updated {data['updated_at']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
