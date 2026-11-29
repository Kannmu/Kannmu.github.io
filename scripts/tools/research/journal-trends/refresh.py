"""Collect Crossref's publication-year facet for a curated set of journals."""

import argparse
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import json
from pathlib import Path
import re
import sys
from tempfile import NamedTemporaryFile
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from catalog import CATALOG, DEFAULT_JOURNALS, FIELDS

TOOL_ID = "journal-output-trends"
ROOT = Path(__file__).resolve().parents[4]
DATA_PATH = ROOT / "docs" / "tools" / TOOL_ID / "data.json"
PREVIEW_PATH = ROOT / "docs" / "_data" / "research" / f"{TOOL_ID}.json"
API = "https://api.crossref.org"
MAILTO = "Kannmu@163.com"
YEAR_COUNT = 6
SOURCES = [{
    "name": "Crossref REST API",
    "url": "https://www.crossref.org/documentation/retrieve-metadata/rest-api/",
    "license": "CC0 (Crossref aggregations)",
    "license_url": "https://www.crossref.org/documentation/retrieve-metadata/#73020",
}]
METHOD = {
    "unit": "Crossref DOI record",
    "work_type": "journal-article",
    "year_facet": "published",
    "endpoint": f"{API}/journals/{{query_issn}}/works",
    "window": "Most recent six complete calendar years, based on UTC",
    "selection": "Fixed editorial sample of journals in nine fields; not a ranking or all of Crossref",
    "issn_policy": "Query one ISSN per journal; other Crossref ISSNs are search aliases, never added to counts",
    "coverage": "Deposits and publication dates may be backfilled. Zero is a verified empty bucket; null denotes unknown. Failed refreshes keep the previous snapshot.",
}


class SnapshotError(ValueError):
    """An unexpected Crossref response or invalid local snapshot."""


def utc_now():
    return datetime.now(timezone.utc)


def complete_years(now):
    year = now.astimezone(timezone.utc).year
    return list(range(year - YEAR_COUNT, year))


def valid_issn(value):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{3}[0-9X]", value):
        return False
    return sum((10 if digit == "X" else int(digit)) * weight
               for digit, weight in zip(value.replace("-", ""), range(8, 0, -1))) % 11 == 0


def is_count(value):
    return type(value) is int and value >= 0


def retry_delay(value, now):
    if value is None:
        return 0
    if value.strip().isdigit():
        return int(value)
    try:
        return max(0, (parsedate_to_datetime(value) - now).total_seconds())
    except (TypeError, ValueError):
        return 0


class Crossref:
    def __init__(self, email=MAILTO, *, opener=urlopen, clock=time.monotonic, pause=time.sleep):
        self.email = email
        self.opener = opener
        self.clock = clock
        self.pause = pause
        self.interval = 0.35 if email else 1.05
        self.next_request = 0

    def message(self, path, params=None):
        query = dict(params or {})
        user_agent = "Kannmu-Site journal-output-trends/1.0 (+https://kannmu.top/contact/)"
        if self.email:
            query["mailto"] = self.email
            user_agent += f" (mailto:{self.email})"
        url = API + path + ("?" + urlencode(query) if query else "")
        request = Request(url, headers={"User-Agent": user_agent, "Accept": "application/json"})
        for attempt in range(4):
            wait = self.next_request - self.clock()
            if wait > 0:
                self.pause(wait)
            self.next_request = self.clock() + self.interval
            try:
                with self.opener(request, timeout=25) as response:
                    payload = json.load(response)
                if not isinstance(payload, dict) or payload.get("status") != "ok" or not isinstance(payload.get("message"), dict):
                    raise SnapshotError(f"{path}: invalid Crossref response envelope")
                return payload["message"]
            except HTTPError as exc:
                delay = retry_delay(exc.headers.get("Retry-After") if exc.headers else None, utc_now())
                exc.close()
                if exc.code not in (429, 500, 502, 503, 504) or attempt == 3 or delay > 120:
                    raise SnapshotError(f"{path}: HTTP {exc.code}") from exc
                self.next_request = max(self.next_request, self.clock() + max(delay, 2 ** (attempt + 1)))
            except (URLError, TimeoutError, ConnectionError) as exc:
                if attempt == 3:
                    raise SnapshotError(f"{path}: {exc}") from exc
                self.next_request = max(self.next_request, self.clock() + 2 ** (attempt + 1))


def facet_counts(message, years):
    total = message.get("total-results")
    facets = message.get("facets")
    if not is_count(total) or not isinstance(facets, dict):
        raise SnapshotError("missing facet response or invalid total-results")
    if "published" not in facets and total == 0 and not facets:
        return [0] * len(years)
    facet = facets.get("published")
    year_keys = {str(year) for year in years}
    if not isinstance(facet, dict) or not isinstance(values := facet.get("values"), dict):
        raise SnapshotError("missing published facet")
    if values.keys() - year_keys or not all(is_count(value) for value in values.values()):
        raise SnapshotError("published facet contains an unexpected year or count")
    if not is_count(size := facet.get("value-count")) or size != len(values) or sum(values.values()) != total:
        raise SnapshotError("published facet buckets do not account for total-results")
    return [values.get(str(year), 0) for year in years]


def aliases_from(message, primary):
    issns = message.get("ISSN")
    if not isinstance(issns, list) or not all(valid_issn(code) for code in issns) or primary not in issns:
        raise SnapshotError(f"{primary}: invalid Crossref journal ISSN list")
    return sorted(set(issns))


def collect(client, years):
    journals = []
    filters = f"type:journal-article,from-pub-date:{years[0]}-01-01,until-pub-date:{years[-1]}-12-31"
    for field, title, primary, aliases in CATALOG:
        try:
            path = f"/journals/{primary}"
            identity = client.message(path)
            issns = aliases_from(identity, primary)
            counts = facet_counts(client.message(path + "/works", {
                "filter": filters, "rows": 0, "facet": "published:*",
            }), years)
        except SnapshotError as exc:
            raise SnapshotError(f"{title} ({primary}): {exc}") from exc
        print(f"{title} [{primary}; Crossref: {identity.get('title')}]: {', '.join(map(str, counts))}", flush=True)
        journals.append({"title": title, "field": field, "query_issn": primary,
                         "issns": issns, "aliases": list(aliases), "counts": counts})
    return {
        "schema_version": 1, "tool_id": TOOL_ID, "sources": SOURCES,
        "method": METHOD, "years": years, "record_count": len(journals),
        "fields": [{"id": code, "en": labels[0], "zh": labels[1]} for code, labels in FIELDS.items()],
        "default_journals": list(DEFAULT_JOURNALS), "journals": journals,
    }


def validate_snapshot(data, as_of=None):
    if not isinstance(data, dict) or type(data.get("schema_version")) is not int or data["schema_version"] != 1 or data.get("tool_id") != TOOL_ID:
        raise SnapshotError("wrong snapshot schema or tool")
    stamp = data.get("updated_at")
    if not isinstance(stamp, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z", stamp):
        raise SnapshotError("updated_at must be a UTC timestamp ending in Z")
    updated = datetime.fromisoformat(stamp[:-1] + "+00:00")
    years = data.get("years")
    if updated > (as_of or utc_now()) or years != complete_years(updated):
        raise SnapshotError("year range must be the six complete UTC calendar years before updated_at")
    sources = data.get("sources")
    fields = data.get("fields")
    if sources != SOURCES or data.get("method") != METHOD:
        raise SnapshotError("snapshot source or method does not match the collector")
    expected_fields = [{"id": code, "en": labels[0], "zh": labels[1]} for code, labels in FIELDS.items()]
    if fields != expected_fields or data.get("default_journals") != list(DEFAULT_JOURNALS):
        raise SnapshotError("snapshot field labels or default journals differ from the catalog")
    journals = data.get("journals")
    if not isinstance(journals, list) or data.get("record_count") != len(CATALOG) or len(journals) != len(CATALOG):
        raise SnapshotError("snapshot journal count differs from the catalog")
    seen_issns = set()
    for row, (field, title, primary, aliases) in zip(journals, CATALOG):
        keys = {"title", "field", "query_issn", "issns", "aliases", "counts"}
        if not isinstance(row, dict) or row.keys() != keys or (row["field"], row["title"], row["query_issn"], row["aliases"]) != (field, title, primary, list(aliases)):
            raise SnapshotError(f"{primary}: snapshot identity differs from the catalog")
        issns = row["issns"]
        if aliases_from({"ISSN": issns}, primary) != issns or seen_issns.intersection(issns):
            raise SnapshotError(f"{primary}: unordered or duplicate ISSNs in snapshot")
        seen_issns.update(issns)
        counts = row["counts"]
        if not isinstance(counts, list) or len(counts) != len(years) or not all(is_count(value) for value in counts):
            raise SnapshotError(f"{primary}: expected a verified count for every year")


def preview_for(data):
    lookup = {row["query_issn"]: row for row in data["journals"]}
    return {
        "updated_at": data["updated_at"], "sources": data["sources"], "record_count": data["record_count"],
        "years": data["years"], "field_count": len(data["fields"]),
        "journal_year_count": data["record_count"] * len(data["years"]),
        "preview": [lookup[code] for code in data["default_journals"]],
    }


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def put_files(files):
    """Stage both documents before replacing either; restore the first on an I/O error."""
    staged = []
    replaced = []
    try:
        for path, text in files:
            original = path.read_bytes() if path.exists() else None
            if original == text:
                continue
            path.parent.mkdir(parents=True, exist_ok=True)
            with NamedTemporaryFile(dir=path.parent, prefix=path.name + ".", suffix=".tmp", delete=False) as output:
                staged.append((path, Path(output.name), original))
                output.write(text)
        for path, temporary, original in staged:
            temporary.replace(path)
            replaced.append((path, original))
    except OSError:
        for path, original in reversed(replaced):
            if original is None:
                path.unlink()
            else:
                path.write_bytes(original)
        raise
    finally:
        for _, temporary, _ in staged:
            temporary.unlink(missing_ok=True)


def refresh(client, data_path=DATA_PATH, preview_path=PREVIEW_PATH, now=utc_now):
    previous = read_json(data_path) if data_path.exists() else {}
    if not isinstance(previous, dict):
        raise SnapshotError("existing snapshot is not an object")
    data = collect(client, complete_years(now()))
    substantive = {key: value for key, value in previous.items() if key != "updated_at"}
    stamp = now()
    data["updated_at"] = previous.get("updated_at") if data == substantive else stamp.strftime("%Y-%m-%dT%H:%M:%SZ")
    validate_snapshot(data, stamp)
    put_files((path, (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
              for path, value in ((data_path, data), (preview_path, preview_for(data))))
    return data


def check(data_path=DATA_PATH, preview_path=PREVIEW_PATH):
    data = read_json(data_path)
    validate_snapshot(data)
    if read_json(preview_path) != preview_for(data):
        raise SnapshotError("Jekyll preview does not match data.json")
    return data


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Validate the checked-in snapshot and preview without network access.")
    parser.add_argument("--public", action="store_true", help="Use the public pool (no email, at most one request per second).")
    args = parser.parse_args(argv)
    try:
        data = check() if args.check else refresh(Crossref(email=None if args.public else MAILTO))
    except (OSError, ValueError) as exc:
        print(f"{TOOL_ID}: {exc}", file=sys.stderr)
        return 1
    years = data["years"]
    print(f"{TOOL_ID}: {data['record_count']} journals, {years[0]}–{years[-1]}, updated {data['updated_at']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
