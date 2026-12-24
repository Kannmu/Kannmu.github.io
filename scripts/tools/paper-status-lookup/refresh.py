"""Build or validate the publication-notice snapshot from Crossref Retraction Watch."""

import argparse
from collections import Counter
import csv
from datetime import date, datetime, timezone
import hashlib
import io
import gzip
import json
import os
from pathlib import Path
import re
import sys
from tempfile import NamedTemporaryFile
from urllib.parse import quote
from urllib.request import Request, urlopen


TOOL = "paper-status-lookup"
ROOT = Path(__file__).resolve().parents[3]
DATA = ROOT / f"src/data/site/research/{TOOL}.json.gz"
PREVIEW = ROOT / f"src/data/site/research/{TOOL}.json"
REPO = "https://gitlab.com/crossref/retraction-watch-data"
CSV_API = ("https://gitlab.com/api/v4/projects/crossref%2Fretraction-watch-data"
           "/repository/files/retraction_watch.csv/raw?ref=main")
SOURCES = [{"name": "Crossref Retraction Watch", "url": REPO, "license": "CC0 1.0",
            "license_url": "https://www.crossref.org/documentation/retrieve-metadata/#73020"}]
TYPES = ("Retraction", "Correction", "Expression of concern", "Reinstatement")
FIELDS = ("title", "journal_index", "update_type_index", "notice_date",
          "paper_doi", "paper_pmid", "notice_doi", "notice_pmid")
COLUMNS = ("Record ID", "Title", "Journal", "RetractionNature", "RetractionDate",
           "OriginalPaperDOI", "OriginalPaperPubMedID", "RetractionDOI", "RetractionPubMedID")
MAX_DOWNLOAD = 128 * 1024 * 1024
MIN_RECORDS = 50_000
MAX_PMID = 2**53 - 1
ASCII_LOWER = str.maketrans("ABCDEFGHIJKLMNOPQRSTUVWXYZ", "abcdefghijklmnopqrstuvwxyz")
DOI = re.compile(r"10\.[0-9]{4,}(?:\.[0-9]+)*/[^\s\x00-\x1f\x7f]+")
PMID = re.compile(r"[0-9]{1,16}")
US_DATE = re.compile(r"([0-9]{1,2})/([0-9]{1,2})/([0-9]{4})(?: 0{1,2}:00(?::00)?)?")
UTC_STAMP = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z")


def clean(value):
    return " ".join(value.split())


def doi(value):
    value = value.strip().translate(ASCII_LOWER)
    # Invalid upstream identifiers are not turned into guesses or broken DOI links.
    return value if DOI.fullmatch(value) else None


def pmid(value):
    value = value.strip()
    if not value:
        return None
    if not PMID.fullmatch(value) or int(value) > MAX_PMID:
        raise ValueError(f"invalid PMID: {value!r}")
    return int(value) or None


def notice_date(value):
    value = value.strip()
    if not value:
        return None
    if match := US_DATE.fullmatch(value):
        month, day, year = (int(part) for part in match.groups())
        return date(year, month, day).isoformat()
    if re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
        return date.fromisoformat(value).isoformat()
    raise ValueError(f"unrecognized notice date: {value!r}")


def sort_key(row):
    return (row[3] or "", row[0], row[1], row[2], row[4] or "", row[5] or 0,
            row[6] or "", row[7] or 0)


def parse_csv(blob):
    with io.TextIOWrapper(io.BytesIO(blob), encoding="utf-8-sig", newline="") as text:
        reader = csv.DictReader(text, strict=True)
        if not reader.fieldnames or not set(COLUMNS) <= set(reader.fieldnames):
            raise ValueError("official CSV is missing required columns")
        if len(set(reader.fieldnames)) != len(reader.fieldnames):
            raise ValueError("official CSV has duplicate column headings")
        rows, ids, journals = [], set(), set()
        for raw in reader:
            if None in raw or any(value is None for value in raw.values()):
                raise ValueError(f"CSV line {reader.line_num} has the wrong field count")
            record_id = raw["Record ID"].strip()
            if not record_id.isascii() or not record_id.isdigit() or record_id in ids:
                raise ValueError(f"CSV line {reader.line_num} has an invalid or duplicate record ID")
            ids.add(record_id)
            title, journal = clean(raw["Title"]), clean(raw["Journal"])
            kind = raw["RetractionNature"].strip()
            if not title or not journal or kind not in TYPES:
                raise ValueError(f"CSV line {reader.line_num} has no title or journal, or an unknown notice type")
            try:
                row = [title, journal, TYPES.index(kind), notice_date(raw["RetractionDate"]),
                       doi(raw["OriginalPaperDOI"]), pmid(raw["OriginalPaperPubMedID"]),
                       doi(raw["RetractionDOI"]), pmid(raw["RetractionPubMedID"])]
            except ValueError as exc:
                raise ValueError(f"CSV line {reader.line_num}: {exc}") from exc
            rows.append(row)
            journals.add(journal)
    journals = sorted(journals)
    journal_index = {journal: index for index, journal in enumerate(journals)}
    for row in rows:
        row[1] = journal_index[row[1]]
    return journals, sorted(rows, key=sort_key, reverse=True)


def fetch_csv():
    request = Request(CSV_API, headers={"User-Agent": "KannmuSite-paper-status/1.0", "Accept": "text/csv, text/plain"})
    with urlopen(request, timeout=120) as response:
        expected = response.headers.get("X-Gitlab-Content-Sha256", "")
        if not re.fullmatch(r"[0-9a-f]{64}", expected):
            raise ValueError("GitLab did not provide a valid CSV checksum")
        blob = response.read(MAX_DOWNLOAD + 1)
    if len(blob) > MAX_DOWNLOAD or hashlib.sha256(blob).hexdigest() != expected:
        raise ValueError("upstream CSV exceeded the download limit or failed its SHA-256 check")
    return blob


def counts(rows):
    tally = Counter(row[2] for row in rows)
    return {kind: tally[index] for index, kind in enumerate(TYPES)}


def snapshot(journals, rows, stamp):
    return {"schema_version": 1, "tool_id": TOOL, "updated_at": stamp, "sources": SOURCES,
            "record_count": len(rows), "update_types": list(TYPES), "counts_by_type": counts(rows),
            "record_fields": list(FIELDS), "journals": journals, "records": rows}


def doi_url(value):
    return f"https://doi.org/{quote(value, safe='/')}" if value else None


def pmid_url(value):
    return f"https://pubmed.ncbi.nlm.nih.gov/{value}/" if value else None


def preview(data):
    rows = data["records"]
    cutoff = data["updated_at"][:10]
    examples = []
    for index, kind in enumerate(TYPES):
        # Pick a recent, dated example that has a resolvable notice identifier.
        match = next((row for row in rows if row[2] == index and row[3] and row[3] <= cutoff
                      and (row[6] or row[7])), None)
        if match is not None:
            title, journal, _, when, paper_doi, paper_pmid, notice_doi, notice_pmid = match
            examples.append({"title": title, "journal": data["journals"][journal], "update_type": kind,
                             "notice_date": when, "paper_doi": paper_doi, "paper_pmid": paper_pmid,
                             "notice_doi_url": doi_url(notice_doi), "notice_pmid_url": pmid_url(notice_pmid)})
    examples.sort(key=lambda row: row["notice_date"], reverse=True)
    return {**{key: data[key] for key in ("updated_at", "sources", "record_count", "counts_by_type")},
            "preview": examples}


def validate(data):
    if not isinstance(data, dict) or data.keys() != snapshot([], [], "").keys():
        raise ValueError("unexpected snapshot fields")
    stamp, journals, rows = data["updated_at"], data["journals"], data["records"]
    if not isinstance(stamp, str) or not UTC_STAMP.fullmatch(stamp):
        raise ValueError("updated_at must be an ISO 8601 UTC timestamp ending in Z")
    datetime.fromisoformat(stamp[:-1] + "+00:00")
    if (not isinstance(journals, list) or not journals
            or not all(isinstance(item, str) and item and clean(item) == item for item in journals)
            or journals != sorted(set(journals))):
        raise ValueError("invalid journal dictionary")
    if not isinstance(rows, list) or len(rows) < MIN_RECORDS:
        raise ValueError(f"expected at least {MIN_RECORDS:,} notice rows")
    for row in rows:
        if not isinstance(row, list) or len(row) != len(FIELDS):
            raise ValueError("invalid notice row format")
        title, journal, kind, when, paper_doi, paper_pmid, notice_doi, notice_pmid = row
        if (not isinstance(title, str) or not title or clean(title) != title
                or type(journal) is not int or not 0 <= journal < len(journals)
                or type(kind) is not int or not 0 <= kind < len(TYPES)):
            raise ValueError("invalid paper title, journal or update type")
        if when is not None and (not isinstance(when, str) or notice_date(when) != when):
            raise ValueError("invalid notice date")
        if any(value is not None and (not isinstance(value, str) or doi(value) != value)
               for value in (paper_doi, notice_doi)):
            raise ValueError("invalid DOI field")
        if any(value is not None and (type(value) is not int or not 0 < value <= MAX_PMID)
               for value in (paper_pmid, notice_pmid)):
            raise ValueError("invalid PMID field")
    if (data != snapshot(journals, rows, stamp) or type(data["schema_version"]) is not int
            or type(data["record_count"]) is not int or not all(data["counts_by_type"].values())
            or rows != sorted(rows, key=sort_key, reverse=True)):
        raise ValueError("snapshot metadata, category counts or sorting are inconsistent")


def read_json(path):
    payload = path.read_bytes()
    return json.loads(gzip.decompress(payload) if path.suffix == ".gz" else payload)


def encode_snapshot(data):
    # One compact record per line keeps snapshot changes reviewable without whitespace overhead.
    packed = lambda item: json.dumps(item, ensure_ascii=False, separators=(",", ":"))
    header = packed({key: value for key, value in data.items() if key != "records"})
    return (header[:-1] + ',\n"records":[\n' + ",\n".join(map(packed, data["records"])) + "\n]}\n").encode("utf-8")


def stage(path, contents):
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent, prefix=f".{path.name}.", delete=False) as stream:
        temp = Path(stream.name)
        try:
            stream.write(contents)
            stream.close()
        except BaseException:
            stream.close()
            temp.unlink(missing_ok=True)
            raise
    return temp


def publish(outputs):
    staged, backups, replaced = {}, {}, []
    try:
        for path, contents in outputs.items():
            if path.suffix == ".gz":
                contents = gzip.compress(contents, compresslevel=9, mtime=0)
            previous = path.read_bytes() if path.exists() else None
            if previous == contents:
                continue
            staged[path] = stage(path, contents)
            backups[path] = stage(path, previous) if previous is not None else None
        for path, temp in staged.items():
            os.replace(temp, path)
            replaced.append(path)
    except BaseException:
        for path in reversed(replaced):
            if backups[path] is None:
                path.unlink(missing_ok=True)
            else:
                os.replace(backups[path], path)
        raise
    finally:
        for temp in (*staged.values(), *backups.values()):
            if temp is not None:
                temp.unlink(missing_ok=True)


def check_outputs(data_path, preview_path):
    data = read_json(data_path)
    validate(data)
    if read_json(preview_path) != preview(data):
        raise ValueError("Astro preview does not match the snapshot")
    return data


def refresh(data_path, preview_path):
    previous = read_json(data_path) if data_path.exists() else None
    if previous is not None:
        validate(previous)
    journals, rows = parse_csv(fetch_csv())
    if previous is not None and len(rows) * 100 < previous["record_count"] * 95:
        raise ValueError("upstream snapshot lost more than 5% of its records")
    stamp = previous["updated_at"] if previous else datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    data = snapshot(journals, rows, stamp)
    changed = data != previous
    if changed and previous is not None:
        data["updated_at"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    validate(data)
    summary = (json.dumps(preview(data), ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    outputs = {data_path: encode_snapshot(data), preview_path: summary} if changed else {preview_path: summary}
    publish(outputs)
    return data, "refreshed" if changed else "unchanged"


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="validate both published JSON files offline")
    args = parser.parse_args(argv)
    try:
        if args.check:
            data, status = check_outputs(DATA, PREVIEW), "validated offline"
        else:
            data, status = refresh(DATA, PREVIEW)
    except (OSError, ValueError, csv.Error) as exc:
        print(f"{TOOL}: {exc}", file=sys.stderr)
        return 1
    print(f"{TOOL}: {status}; {data['record_count']:,} records; {data['updated_at']}")
    print(", ".join(f"{name}: {total:,}" for name, total in data["counts_by_type"].items()))
    return 0


if __name__ == "__main__":
    sys.exit(main())
