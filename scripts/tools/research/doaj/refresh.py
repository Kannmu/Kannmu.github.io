"""Refresh both journal tools from the public DOAJ CSV; --check is offline."""

from argparse import ArgumentParser
from collections import Counter
import csv
from datetime import date, datetime, timezone
from decimal import Decimal
from io import StringIO
import gzip
import json
import math
from pathlib import Path
import re
import sys
import tempfile
import unicodedata
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

ROOT = Path(__file__).resolve().parents[4]
FINDER = "oa-journal-finder"
COMPARE = "journal-apc-compare"
TOOL_IDS = (FINDER, COMPARE)
CSV_URL = "https://doaj.org/csv"
SOURCES = [{
    "name": "DOAJ public Journal CSV",
    "url": "https://doaj.org/docs/journal-csv",
    "license": "CC0 1.0",
    "license_url": "https://doaj.org/terms/#metadata",
}]
MAX_BYTES = 64 * 1024 * 1024
MIN_PUBLIC_ROWS = 10_000
PREVIEW_SIZE = 6
ID = re.compile(r"[a-f0-9]{32}")
ISSN = re.compile(r"[0-9]{4}-[0-9]{3}[0-9X]")
CURRENCY = re.compile(r"[A-Z]{3}")
PRICE = re.compile(r"([0-9]{1,12}(?:\.[0-9]{1,4})?) ([A-Z]{3})")
HOST_LABEL = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", re.I)
FIELDS = {
    "title": "Journal title",
    "alternate_title": "Alternative title",
    "journal_url": "Journal URL",
    "doaj_url": "URL in DOAJ",
    "print_issn": "Journal ISSN (print version)",
    "online_issn": "Journal EISSN (online version)",
    "languages": "Languages in which the journal accepts manuscripts",
    "publisher": "Publisher",
    "publisher_country": "Country of publisher",
    "subjects": "Subjects",
    "apc": "APC",
    "apc_amounts": "APC amount",
    "apc_url": "APC information URL",
    "has_other_fees": "Has other fees",
    "other_fees_url": "Other fees information URL",
    "has_waiver": "Journal waiver policy (for developing country authors etc)",
    "waiver_url": "Waiver policy information URL",
}
COMMON_FIELDS = {"id", "title", "alternate_title", "print_issn", "online_issn", "apc_status"}
FINDER_FIELDS = COMMON_FIELDS | {"journal_url", "languages", "publisher", "publisher_country", "subjects"}
COMPARE_FIELDS = COMMON_FIELDS | {
    "apc_amounts", "apc_url", "has_other_fees", "other_fees_url", "has_waiver", "waiver_url",
}
STATUSES = ("none", "priced", "unknown")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def text(value):
    value = unicodedata.normalize("NFC", value)
    return " ".join("".join(
        c for c in value if c.isspace() or c in "\u200c\u200d" or unicodedata.category(c) not in {"Cc", "Cf"}
    ).split())


def list_text(value, separator):
    return sorted({part for item in value.split(separator) if (part := text(item))}, key=text_key)


def text_key(value):
    return value.casefold(), value


def link(value):
    # Parse the source value as-is to avoid turning embedded whitespace or controls into a URL.
    if not value or any(c.isspace() or unicodedata.category(c) in {"Cc", "Cf"} or c in '\\<>"`' for c in value):
        return None
    try:
        parts = urlsplit(value)
        if parts.scheme not in {"http", "https"} or not parts.hostname or parts.username is not None:
            return None
        if parts.netloc.endswith(":") or (parts.port is not None and parts.port == 0):
            return None
        labels = parts.hostname.rstrip(".").encode("idna").decode("ascii").split(".")
        if len(labels) < 2 or not re.fullmatch(r"[a-z].*", labels[-1], re.I):
            return None
        if not all(HOST_LABEL.fullmatch(label) for label in labels):
            return None
    except (ValueError, UnicodeError):
        return None
    return value


def flag(value):
    value = text(value).casefold()
    require(value in {"yes", "no", ""}, f"unexpected choice {value!r}")
    return {"yes": True, "no": False, "": None}[value]


def amounts(value):
    results = set()
    if value:
        for part in value.split(";"):
            match = PRICE.fullmatch(text(part))
            require(match, f"invalid APC amount {part!r}")
            number, currency = match.groups()
            decimal = Decimal(number)
            results.add((currency, int(decimal) if decimal == int(decimal) else float(decimal)))
    return [{"currency": currency, "amount": amount} for currency, amount in sorted(results)]


def sort_key(row):
    return row["title"].casefold(), row["id"]


def normalized(row):
    values = {key: row[column] for key, column in FIELDS.items()}
    title = text(values["title"])
    require(title, "missing journal title")
    row_url = values["doaj_url"]
    require(re.fullmatch(r"https://doaj\.org/toc/[a-f0-9]{32}", row_url), "invalid DOAJ record URL")
    print_issn = text(values["print_issn"]).upper()
    online_issn = text(values["online_issn"]).upper()
    require(all(not issn or ISSN.fullmatch(issn) for issn in (print_issn, online_issn)), "invalid ISSN")
    require(print_issn or online_issn, "missing both ISSNs")
    apc = flag(values["apc"])
    quotes = amounts(text(values["apc_amounts"]))
    require(not quotes or apc is True, "APC amount without affirmative APC status")
    common = {
        "id": row_url.rsplit("/", 1)[1],
        "title": title,
        "alternate_title": text(values["alternate_title"]),
        "print_issn": print_issn or None,
        "online_issn": online_issn or None,
        "apc_status": "none" if apc is False else "priced" if quotes else "unknown",
    }
    finder = {
        **common,
        "journal_url": link(values["journal_url"]),
        "languages": list_text(values["languages"], ","),
        "publisher": text(values["publisher"]),
        "publisher_country": text(values["publisher_country"]),
        "subjects": list_text(values["subjects"], "|"),
    }
    compare = {
        **common,
        "apc_amounts": quotes,
        "apc_url": link(values["apc_url"]),
        "has_other_fees": flag(values["has_other_fees"]),
        "other_fees_url": link(values["other_fees_url"]),
        "has_waiver": flag(values["has_waiver"]),
        "waiver_url": link(values["waiver_url"]),
    }
    return finder, compare


def parse_csv(payload):
    require(0 < len(payload) <= MAX_BYTES, "CSV is empty or exceeds the download limit")
    reader = csv.DictReader(StringIO(payload.decode("utf-8-sig"), newline=""), strict=True)
    columns = reader.fieldnames or []
    require(len(columns) == len(set(columns)) and set(FIELDS.values()) <= set(columns), "unexpected CSV header")
    finder, compare = [], []
    seen = set()
    for row in reader:
        try:
            require(None not in row and None not in row.values(), "CSV row width differs from header")
            a, b = normalized(row)
            require(a["id"] not in seen, "duplicate DOAJ record ID")
        except ValueError as exc:
            raise ValueError(f"CSV line {reader.line_num}: {exc}") from exc
        seen.add(a["id"])
        finder.append(a)
        compare.append(b)
    require(finder, "CSV has no journal records")
    return {FINDER: sorted(finder, key=sort_key), COMPARE: sorted(compare, key=sort_key)}


def stats(tool_id, rows):
    counts = Counter(row["apc_status"] for row in rows)
    result = {"apc_status": {status: counts[status] for status in STATUSES}}
    if tool_id == FINDER:
        result["language_count"] = len({language for row in rows for language in row["languages"]})
        result["subject_count"] = len({subject.split(":")[0] for row in rows for subject in row["subjects"]})
    else:
        result["currency_count"] = len({price["currency"] for row in rows for price in row["apc_amounts"]})
        result["other_fees_count"] = sum(row["has_other_fees"] is True for row in rows)
    return result


def subset(tool_id, rows):
    result, seen = [], set()
    # Seed the example with distinct budget states and a second manuscript language.
    if tool_id == FINDER:
        selectors = [lambda row: "Chinese" in row["languages"]]
    else:
        selectors = [lambda row: row["apc_status"] == "none" and row["has_other_fees"] is True]
    for status in STATUSES:
        selectors.append(lambda row, status=status: row["apc_status"] == status)
    for select in selectors:
        for row in rows:
            if row["id"] not in seen and select(row):
                result.append(row)
                seen.add(row["id"])
                break
    return (result + [row for row in rows if row["id"] not in seen])[:PREVIEW_SIZE]


def build(tool_id, rows, timestamp, source_day=None):
    preview = {
        "updated_at": timestamp,
        "source_updated_on": source_day,
        "sources": SOURCES,
        "record_count": len(rows),
        "stats": stats(tool_id, rows),
        "preview": subset(tool_id, rows),
    }
    full = {
        "schema_version": 1,
        "tool_id": tool_id,
        "updated_at": timestamp,
        "source_updated_on": source_day,
        "sources": SOURCES,
        "source_csv_url": CSV_URL,
        "record_count": len(rows),
        "stats": preview["stats"],
        "records": rows,
    }
    return full, preview


def tool_paths(root, tool_id):
    return root / "src/data/site/research" / f"{tool_id}.json.gz", root / "src/data/site" / "research" / f"{tool_id}.json"


def load_json(path):
    with (gzip.open if path.suffix == ".gz" else open)(path, "rt", encoding="utf-8") as stream:
        value = json.load(stream)
    require(isinstance(value, dict), f"expected an object in {path.name}")
    return value


def valid_timestamp(value):
    return (
        isinstance(value, str)
        and re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z", value)
        and datetime.fromisoformat(value[:-1] + "+00:00")
    )


def check_row(tool_id, row):
    fields = FINDER_FIELDS if tool_id == FINDER else COMPARE_FIELDS
    require(isinstance(row, dict) and row.keys() == fields, f"{tool_id}: unexpected row format")
    require(isinstance(row["id"], str) and ID.fullmatch(row["id"]), f"{tool_id}: invalid ID")
    for key in ("title", "alternate_title", *(["publisher", "publisher_country"] if tool_id == FINDER else [])):
        value = row[key]
        require(isinstance(value, str) and text(value) == value and (key != "title" or value), f"{tool_id}: invalid {key}")
    for key in ("print_issn", "online_issn"):
        value = row[key]
        require(value is None or isinstance(value, str) and ISSN.fullmatch(value), f"{tool_id}: invalid {key}")
    require(row["print_issn"] or row["online_issn"], f"{tool_id}: missing ISSNs")
    require(row["apc_status"] in STATUSES, f"{tool_id}: invalid APC status")
    for key in (key for key in fields if key.endswith("_url")):
        value = row[key]
        require(value is None or isinstance(value, str) and link(value) is not None, f"{tool_id}: invalid {key}")
    if tool_id == FINDER:
        for key in ("languages", "subjects"):
            values = row[key]
            require(isinstance(values, list) and all(isinstance(value, str) and value and text(value) == value for value in values)
                    and values == sorted(set(values), key=text_key), f"{tool_id}: invalid {key}")
    else:
        prices = row["apc_amounts"]
        require(isinstance(prices, list) and bool(prices) == (row["apc_status"] == "priced"), f"{tool_id}: prices disagree with status")
        indexed = []
        for price in prices:
            require(isinstance(price, dict) and price.keys() == {"currency", "amount"}, f"{tool_id}: invalid APC quote")
            amount, currency = price["amount"], price["currency"]
            require(type(amount) in (int, float) and math.isfinite(amount) and 0 <= amount < 1e12
                    and isinstance(currency, str) and CURRENCY.fullmatch(currency), f"{tool_id}: invalid APC quote")
            indexed.append((currency, amount))
        require(indexed == sorted(set(indexed)), f"{tool_id}: unordered or duplicate APC quotes")
        for key in ("has_other_fees", "has_waiver"):
            require(row[key] is None or type(row[key]) is bool, f"{tool_id}: invalid {key}")


def validate(snapshots, minimum):
    for tool_id, (full, preview) in snapshots.items():
        rows = full.get("records")
        require(isinstance(rows, list) and len(rows) >= minimum, f"{tool_id}: unexpectedly few journal records")
        timestamp = full.get("updated_at")
        require(valid_timestamp(timestamp), f"{tool_id}: invalid UTC timestamp")
        for row in rows:
            check_row(tool_id, row)
        require(rows == sorted(rows, key=sort_key) and len({row["id"] for row in rows}) == len(rows),
                f"{tool_id}: unordered or duplicate journal records")
        day = full.get("source_updated_on")
        require(day is None or (isinstance(day, str) and date.fromisoformat(day).isoformat() == day),
                f"{tool_id}: invalid DOAJ CSV release date")
        require((full, preview) == build(tool_id, rows, timestamp, day), f"{tool_id}: data, stats, or preview disagree")
    finder, compare = (snapshots[tool_id][0] for tool_id in TOOL_IDS)
    require(all(finder[key] == compare[key] for key in ("updated_at", "source_updated_on", "record_count")),
            "journal tool snapshots differ in timestamp, release date, or size")
    require(all(all(a[key] == b[key] for key in COMMON_FIELDS) for a, b in zip(finder["records"], compare["records"])),
            "journal records disagree across tools")


def source_day_from_path(path):
    match = re.fullmatch(r"/?doaj_journalcsv_([0-9]{8})_[0-9]{4}_utf8\.csv", path)
    return date.fromisoformat(match[1]).isoformat() if match else None


class OfficialRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        parts = urlsplit(newurl)
        official = parts.hostname in {"doaj.org", "www.doaj.org"} and parts.path == "/csv"
        public_bucket = parts.hostname == "doaj-live-journal-csv.s3.amazonaws.com" and source_day_from_path(parts.path)
        require(parts.scheme == "https" and (official or public_bucket)
                and parts.username is None and parts.port is None, "unexpected DOAJ download redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def download():
    request = Request(CSV_URL, headers={"User-Agent": "Kannmu DOAJ journal tools refresh/1.0", "Accept": "text/csv"})
    with build_opener(OfficialRedirect).open(request, timeout=90) as response:
        payload = response.read(MAX_BYTES + 1)
        length = response.headers.get("Content-Length")
        require(not length or len(payload) == int(length), "incomplete CSV download")
        return payload, source_day_from_path(urlsplit(response.geturl()).path)


def dumps(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def encode_snapshot(value):
    if "records" not in value:
        return json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
    metadata = {key: item for key, item in value.items() if key != "records"}
    header = json.dumps(metadata, ensure_ascii=False, indent=2, allow_nan=False)[:-2]
    return header + ',\n  "records": [\n' + ",\n".join("    " + dumps(row) for row in value["records"]) + "\n  ]\n}\n"


def write_snapshots(root, snapshots):
    pending = []
    try:
        for tool_id, pair in snapshots.items():
            for path, value in zip(tool_paths(root, tool_id), pair):
                path.parent.mkdir(parents=True, exist_ok=True)
                with tempfile.NamedTemporaryFile("wb", dir=path.parent, delete=False) as stream:
                    pending.append((Path(stream.name), path))
                    payload = encode_snapshot(value).encode("utf-8")
                    stream.write(gzip.compress(payload, compresslevel=9, mtime=0) if path.suffix == ".gz" else payload)
        for temporary, path in pending:
            temporary.replace(path)
    finally:
        for temporary, _ in pending:
            temporary.unlink(missing_ok=True)


def refresh(root, payload, minimum=MIN_PUBLIC_ROWS, source_day=None):
    rows = parse_csv(payload)
    existing = {
        tool_id: tuple(load_json(path) if path.exists() else None for path in tool_paths(root, tool_id))
        for tool_id in TOOL_IDS
    }
    previous_size = max(len(pair[0].get("records", [])) for pair in existing.values() if pair[0] is not None) \
        if any(pair[0] is not None for pair in existing.values()) else 0
    require(len(rows[FINDER]) >= max(minimum, (previous_size * 9 + 9) // 10), "CSV row count unexpectedly dropped")
    timestamp = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    timestamps = {pair[0].get("updated_at") for pair in existing.values() if pair[0] is not None}
    if len(timestamps) == 1:
        old = next(iter(timestamps))
        if valid_timestamp(old) and all(pair[0] is not None and pair[0].get("records") == rows[tool_id]
                                        for tool_id, pair in existing.items()):
            timestamp = old
            dated = {pair[0].get("source_updated_on") for pair in existing.values()}
            if len(dated) == 1 and None not in dated:
                source_day = next(iter(dated))
    snapshots = {tool_id: build(tool_id, rows[tool_id], timestamp, source_day) for tool_id in TOOL_IDS}
    if snapshots == existing:
        return len(rows[FINDER]), False
    validate(snapshots, minimum)
    write_snapshots(root, snapshots)
    return len(rows[FINDER]), True


def main():
    parser = ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="verify data and previews without network access or writes")
    mode.add_argument("--csv", type=Path, help="replay a local copy of the full DOAJ public CSV")
    args = parser.parse_args()
    try:
        if args.check:
            snapshots = {tool_id: tuple(load_json(path) for path in tool_paths(ROOT, tool_id)) for tool_id in TOOL_IDS}
            validate(snapshots, MIN_PUBLIC_ROWS)
            print(f"Verified both DOAJ snapshots and previews ({snapshots[FINDER][0]['record_count']:,} journals each).")
        else:
            if args.csv:
                with args.csv.open("rb") as stream:
                    payload = stream.read(MAX_BYTES + 1)
                source_day = source_day_from_path(args.csv.name)
            else:
                payload, source_day = download()
            count, changed = refresh(ROOT, payload, source_day=source_day)
            print(f"{'Refreshed' if changed else 'Unchanged'}: {count:,} DOAJ journals in both tools.")
    except (OSError, ValueError, TypeError, OverflowError, csv.Error) as exc:
        print(f"DOAJ: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
