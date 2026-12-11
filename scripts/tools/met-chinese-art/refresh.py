#!/usr/bin/env python3
"""Refresh a reviewed Met selection using only the Collection API and its small images."""

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass
from datetime import date, datetime, timezone
from hashlib import sha256
import http.client
import json
import os
from pathlib import Path
import re
import stat
import sys
from tempfile import NamedTemporaryFile
from threading import Lock
import time
from urllib.error import HTTPError, URLError
from urllib.parse import quote, unquote, urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener


ROOT = Path(__file__).resolve().parents[3]
ROSTER = Path(__file__).with_name("selection.json")
TOOL_ID = "met-chinese-art"
BASE = "https://collectionapi.metmuseum.org/public/collection"
DETAIL = "https://www.metmuseum.org/art/collection/search/"
SOURCES = [
    {
        "name": "The Metropolitan Museum of Art Collection API",
        "url": "https://metmuseum.github.io/",
        "license": "CC0 1.0",
        "license_url": "https://creativecommons.org/publicdomain/zero/1.0/",
    },
    {
        "name": "The Met Open Access",
        "url": "https://www.metmuseum.org/hubs/open-access",
        "license": "CC0 1.0",
        "license_url": "https://creativecommons.org/publicdomain/zero/1.0/",
    },
]
MIN_ITEMS, MAX_ITEMS = 30, 50
IMAGE_LIMIT = 150_000
TOTAL_LIMIT = 6_000_000
MAX_EDGE = 1024
JSON_LIMIT = 512_000
WORKERS = 3
INTERVAL = 0.48
TIMEOUT = 15

# These small, fixed search buckets are for discovery, not a live ranking of the gallery.
DISCOVERY = (
    ("neolithic jade", -8000, -1700), ("neolithic jar", -7000, -1600),
    ("ritual bronze", -1600, -221), ("Han earthenware", -206, 220),
    ("Han bronze", -206, 220), ("Tang sancai", 618, 907), ("Tang stone", 386, 907),
    ("Tang silver", 618, 907), ("Song celadon", 960, 1279), ("Song porcelain bowl", 960, 1279),
    ("Song stone sculpture", 960, 1279), ("Yuan vessel", 1271, 1368), ("Yuan lacquer", 1271, 1368),
    ("Yuan porcelain Jingdezhen", 1271, 1368),
    ("Ming porcelain", 1368, 1644), ("Ming lacquer", 1368, 1644), ("Ming jade", 1368, 1644),
    ("Qing jade", 1644, 1911), ("Qing silk robe", 1644, 1911), ("Qing porcelain", 1644, 1911),
    ("Qing cloisonne", 1644, 1911), ("Qing lacquer", 1644, 1911),
)

PERIOD_RULES = (
    ("neolithic", "Neolithic", "新石器时代", r"Neolithic\b"),
    ("shang-zhou", "Shang & Zhou", "商周", r"(?:Shang|(?:(?:Western|Eastern) )?Zhou)\b"),
    ("qin-han", "Qin & Han", "秦汉", r"(?:Qin|(?:(?:Western|Eastern) )?Han)\b"),
    ("division-tang", "Period of Division to Tang", "魏晋南北朝至唐", r"(?:Three Kingdoms|(?:Western|Eastern) Jin|(?:Northern|Western|Eastern) Wei|Northern Qi|Northern Zhou|Sui|Tang)\b"),
    ("song-liao-jin", "Song, Liao & Jin", "宋、辽、金", r"(?:(?:(?:Northern|Southern) )?Song|Liao|Jin)\b"),
    ("yuan", "Yuan", "元", r"Yuan\b"),
    ("ming", "Ming", "明", r"Ming\b"),
    ("qing", "Qing", "清", r"Qing\b"),
)
MATERIAL_RULES = (
    ("pottery", "Earthenware", "陶", r"earthenware\b"),
    ("stoneware", "Stoneware", "炻器", r"(?:glazed )?stoneware\b"),
    ("porcelain", "Porcelain", "瓷", r"porcelain\b"),
    ("metal", "Metal & enamel", "金属与珐琅", r"(?:gilt bronze|bronze|silver|gold|copper alloy|cloisonn[eé] enamel|iron)\b"),
    ("jade-stone", "Jade & stone", "玉石", r"(?:jade|limestone|sandstone|marble|chalcedony|agate)\b"),
    ("wood-lacquer", "Wood & lacquer", "木与漆", r"(?:wood|(?:carved )?(?:(?:red|black)(?: and (?:red|black))? )?lacquer)\b"),
    ("textile", "Textile", "纺织品", r"(?:silk|(?:tapestry|embroidery)\s*\()"),
    ("glass", "Glass", "玻璃", r"glass\b"),
)


class RefreshError(Exception):
    pass


class Missing(RefreshError):
    pass


class Oversize(RefreshError):
    pass


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


@dataclass(frozen=True)
class Paths:
    root: Path

    @property
    def snapshot(self):
        return self.root / "src/data/site" / "met_chinese_art.json"

    @property
    def tool(self):
        return self.root / "public" / "tools" / TOOL_ID

    @property
    def thumbs(self):
        return self.tool / "thumbs"


class Met:
    def __init__(self):
        self.lock = Lock()
        self.next_request = 0.0

    def pace(self):
        with self.lock:
            wait = self.next_request - time.monotonic()
            if wait > 0:
                time.sleep(wait)
            self.next_request = time.monotonic() + INTERVAL

    def fetch(self, url, content_type, limit, *, missing_ok=False):
        req = Request(url, headers={
            "Accept": content_type,
            "User-Agent": "KannmuSite-met-chinese-art/1.0",
        })
        for attempt in range(3):
            self.pace()
            delay = 0.8 * 2**attempt
            try:
                with build_opener(NoRedirect).open(req, timeout=TIMEOUT) as res:
                    if res.status != 200 or res.headers.get_content_type() != content_type:
                        raise RefreshError(f"unexpected response type for {url}")
                    length = res.headers.get("Content-Length")
                    if length and length.isascii() and length.isdecimal() and int(length) > limit:
                        raise Oversize(f"response exceeds {limit} bytes: {url}")
                    payload = res.read(limit + 1)
                    if len(payload) > limit:
                        raise Oversize(f"response exceeds {limit} bytes: {url}")
                    if length and length.isascii() and length.isdecimal() and int(length) != len(payload):
                        raise http.client.IncompleteRead(payload)
                    return payload
            except HTTPError as error:
                code = error.code
                retry_after = error.headers.get("Retry-After", "")
                error.close()
                if missing_ok and code in (404, 410):
                    raise Missing(f"HTTP {code}: {url}") from error
                if code not in (408, 425, 429, 500, 502, 503, 504) or attempt == 2:
                    raise RefreshError(f"HTTP {code}: {url}") from error
                if retry_after.isascii() and retry_after.isdecimal() and len(retry_after) <= 5:
                    delay = max(delay, min(30, int(retry_after)))
            except (OSError, URLError, http.client.HTTPException) as error:
                if attempt == 2:
                    raise RefreshError(f"request failed: {url}: {error}") from error
            time.sleep(delay)
        raise AssertionError("retry loop exhausted")

    def json(self, url, *, missing_ok=False):
        raw = self.fetch(url, "application/json", JSON_LIMIT, missing_ok=missing_ok)
        try:
            data = json.loads(raw)
        except (ValueError, UnicodeError) as error:
            raise RefreshError(f"invalid JSON: {url}") from error
        require(isinstance(data, dict), f"expected JSON object: {url}")
        return data

    def object(self, object_id):
        return self.json(f"{BASE}/v1/objects/{object_id}", missing_ok=True)

    def image(self, url):
        return self.fetch(image_url(url), "image/jpeg", IMAGE_LIMIT, missing_ok=True)

    def search(self, q, start, end):
        params = urlencode({"departmentId": 6, "geoLocation": "China", "hasImages": "true",
                            "q": q, "dateBegin": start, "dateEnd": end, "limit": 8})
        result = self.json(f"{BASE}/v1.1/search?{params}")
        total, ids = result.get("total"), result.get("objectIDs")
        require(type(total) is int and total >= 0, f"invalid search total: {q}")
        if total == 0 and ids is None:
            return 0, []
        require(isinstance(ids, list) and len(ids) == min(8, total) and all(valid_id(i) for i in ids),
                f"invalid search matches: {q}")
        return total, ids


def require(condition, message):
    if not condition:
        raise RefreshError(message)


def valid_id(value):
    return type(value) is int and 0 < value < 10_000_000


def words(value, limit=400):
    return isinstance(value, str) and 0 < len(value) <= limit and value.strip() == value and not any(
        ord(ch) < 32 or ord(ch) == 127 for ch in value
    )


def image_url(url):
    parts = urlsplit(url)
    path = unquote(parts.path, errors="strict")
    require(parts.scheme == "https" and parts.netloc == "images.metmuseum.org" and not parts.query
            and not parts.fragment and words(path) and re.fullmatch(
                r"/CRDImages/as/(?:web-large|web-medium|mobile-large)/[^/\\]+\.jpe?g", path, re.I
            ), "expected an official Asian Art JPEG thumbnail URL")
    return f"https://images.metmuseum.org{quote(path, safe='/')}"


def jpeg_dimensions(payload):
    require(0 < len(payload) <= IMAGE_LIMIT and payload.startswith(b"\xff\xd8")
            and payload.endswith(b"\xff\xd9"), "invalid or oversized JPEG")
    index, dimensions = 2, None
    while index < len(payload) - 2:
        require(payload[index] == 255, "invalid JPEG marker")
        while index < len(payload) and payload[index] == 255:
            index += 1
        require(index + 2 < len(payload), "truncated JPEG marker")
        marker = payload[index]
        size = int.from_bytes(payload[index + 1:index + 3], "big")
        end = index + 1 + size
        require(2 <= size and end <= len(payload) - 2, "invalid JPEG segment length")
        if marker in (192, 193, 194):
            require(dimensions is None and size >= 11 and payload[index + 3] == 8, "invalid JPEG frame")
            height = int.from_bytes(payload[index + 4:index + 6], "big")
            width = int.from_bytes(payload[index + 6:index + 8], "big")
            components = payload[index + 8]
            require(components in (1, 3, 4) and size == 8 + 3 * components
                    and 1 <= width <= MAX_EDGE and 1 <= height <= MAX_EDGE, "invalid JPEG frame dimensions")
            dimensions = width, height
        if marker == 218:
            require(dimensions is not None and size >= 8 and end < len(payload) - 2, "invalid JPEG scan")
            return dimensions
        require(marker not in (0, 216, 217) and not 208 <= marker <= 215, "invalid JPEG segment")
        index = end
    raise RefreshError("JPEG has no scan")


def group(value, rules):
    return next((key for key, _, _, pattern in rules if re.match(pattern, value, re.I)), None)


def taxonomy(rules):
    return [{"id": key, "en": en, "zh": zh} for key, en, zh, _ in rules]


def translation(raw, review, field, object_id):
    original, chinese = review[field]
    if raw == original:
        return chinese
    print(f"Review Chinese {field} for Met object {object_id}: source changed", file=sys.stderr)
    return raw


def load_roster():
    rows = json.loads(ROSTER.read_text(encoding="utf-8"))
    require(isinstance(rows, list) and MIN_ITEMS <= len(rows) <= MAX_ITEMS, "invalid reviewed selection size")
    seen = set()
    for row in rows:
        require(isinstance(row, dict) and set(row) == {"id", "title", "date", "medium"}, "invalid reviewed record")
        require(valid_id(row["id"]) and row["id"] not in seen, "invalid or duplicate reviewed Met ID")
        seen.add(row["id"])
        for field in ("title", "date", "medium"):
            value = row[field]
            require(isinstance(value, list) and len(value) == 2 and all(words(v) for v in value),
                    f"invalid {field} translation for Met {row['id']}")
    return rows


def collect_object(met, review):
    object_id = review["id"]
    try:
        raw = met.object(object_id)
    except Missing as error:
        return None, None, str(error)
    require(raw.get("objectID") == object_id and valid_id(raw.get("objectID")), f"mismatched Met object: {object_id}")
    require(type(raw.get("isPublicDomain")) is bool, f"missing/invalid CC0 flag: {object_id}")
    require(isinstance(raw.get("primaryImageSmall"), str), f"missing/invalid image field: {object_id}")
    require(all(isinstance(raw.get(k), str) for k in ("department", "culture", "country")),
            f"missing/invalid origin fields: {object_id}")
    if not raw["isPublicDomain"] or not raw["primaryImageSmall"].strip():
        return None, None, "public-domain small image withdrawn or unavailable"
    if raw["department"] != "Asian Art" or raw["culture"] != "China" or raw["country"] not in ("", "China"):
        return None, None, "catalog attribution is outside the selected scope"

    fields = {"title": "title", "object_date": "objectDate", "medium": "medium", "met_period": "period",
              "accession_number": "accessionNumber", "credit_line": "creditLine"}
    record = {key: raw.get(met_key) for key, met_key in fields.items()}
    require(all(words(v) for v in record.values()), f"missing/invalid citation metadata: {object_id}")
    require(raw.get("objectURL") == DETAIL + str(object_id), f"unexpected Met detail URL: {object_id}")
    period = group(record["met_period"], PERIOD_RULES)
    material = group(record["medium"], MATERIAL_RULES)
    require(period is not None and material is not None, f"unsupported period or material for Met object {object_id}")
    try:
        payload = met.image(raw["primaryImageSmall"])
    except (Missing, Oversize) as error:
        return None, None, str(error)
    width, height = jpeg_dimensions(payload)
    digest = sha256(payload).hexdigest()
    record.update({
        "object_id": object_id, "title_zh": translation(record["title"], review, "title", object_id),
        "object_date_zh": translation(record["object_date"], review, "date", object_id),
        "medium_zh": translation(record["medium"], review, "medium", object_id),
        "period_id": period, "material_id": material, "culture": "China",
        "begin_year": raw.get("objectBeginDate"), "end_year": raw.get("objectEndDate"),
        "object_url": raw["objectURL"], "is_public_domain": True,
        "thumbnail": {"path": f"thumbs/{object_id}-{digest}.jpg", "width": width,
                      "height": height, "sha256": digest, "bytes": len(payload)},
    })
    return record, payload, None


def stable_order(item):
    periods = [key for key, *_ in PERIOD_RULES]
    return periods.index(item["period_id"]), item["begin_year"], item["end_year"], item["object_id"]


def validate(snapshot, read_thumbnail, *, previous=False):
    require(isinstance(snapshot, dict) and set(snapshot) == {
        "schema_version", "id", "as_of", "sources", "periods", "materials", "objects"
    }, "invalid snapshot root keys")
    require(type(snapshot["schema_version"]) is int and snapshot["schema_version"] == 1
            and snapshot["id"] == TOOL_ID, "invalid snapshot identity")
    as_of = snapshot["as_of"]
    require(isinstance(as_of, str) and re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", as_of)
            and date.fromisoformat(as_of).isoformat() == as_of, "invalid snapshot as_of")
    require(snapshot["periods"] == taxonomy(PERIOD_RULES) and snapshot["materials"] == taxonomy(MATERIAL_RULES),
            "unexpected taxonomy")
    sources = snapshot["sources"]
    if previous:
        require(isinstance(sources, list) and 0 < len(sources) <= 8, "invalid previous sources")
        for source in sources:
            require(isinstance(source, dict) and set(source) == {"name", "url", "license", "license_url"}
                    and all(words(value) for value in source.values()), "invalid previous source fields")
            parts = urlsplit(source["url"])
            require(parts.scheme == "https" and parts.netloc in {"metmuseum.github.io", "www.metmuseum.org"}
                    and not parts.query and not parts.fragment and source["license"] == "CC0 1.0"
                    and source["license_url"] == SOURCES[0]["license_url"], "invalid previous Met source")
    else:
        require(sources == SOURCES, "unexpected Met sources")
    objects = snapshot["objects"]
    require(isinstance(objects, list) and MIN_ITEMS <= len(objects) <= MAX_ITEMS, "invalid snapshot object count")
    text_keys = {"title", "title_zh", "object_date", "object_date_zh", "met_period", "medium", "medium_zh",
                 "accession_number", "credit_line"}
    seen, accessions, total = set(), set(), 0
    for item in objects:
        require(isinstance(item, dict) and set(item) == text_keys | {"object_id", "culture", "period_id", "material_id",
            "begin_year", "end_year", "is_public_domain", "object_url", "thumbnail"}, "invalid catalog record keys")
        object_id = item["object_id"]
        require(valid_id(object_id) and object_id not in seen, "invalid/duplicate Met object ID")
        seen.add(object_id)
        require(item["is_public_domain"] is True and item["culture"] == "China"
                and item["object_url"] == DETAIL + str(object_id), f"invalid record scope: {object_id}")
        require(all(words(item[k]) for k in text_keys), f"invalid display metadata: {object_id}")
        require(item["accession_number"] not in accessions, f"duplicate accession: {object_id}")
        accessions.add(item["accession_number"])
        a, b = item["begin_year"], item["end_year"]
        require(type(a) is int and type(b) is int and -10000 <= a <= b <= 1911,
                f"invalid catalog sort years: {object_id}")
        require(item["period_id"] is not None and item["period_id"] == group(item["met_period"], PERIOD_RULES)
                and item["material_id"] is not None and item["material_id"] == group(item["medium"], MATERIAL_RULES),
                f"invalid period/material mapping: {object_id}")
        thumb = item["thumbnail"]
        require(isinstance(thumb, dict) and set(thumb) == {"path", "sha256", "width", "height", "bytes"},
                f"invalid thumbnail metadata: {object_id}")
        digest = thumb["sha256"]
        require(isinstance(digest, str) and re.fullmatch(r"[0-9a-f]{64}", digest)
                and thumb["path"] == f"thumbs/{object_id}-{digest}.jpg", f"invalid thumbnail path/hash: {object_id}")
        require(all(type(thumb[k]) is int for k in ("width", "height", "bytes"))
                and 0 < thumb["bytes"] <= IMAGE_LIMIT, f"invalid thumbnail size metadata: {object_id}")
        payload = read_thumbnail(thumb["path"])
        require(len(payload) == thumb["bytes"] and sha256(payload).hexdigest() == digest
                and jpeg_dimensions(payload) == (thumb["width"], thumb["height"]),
                f"unexpected thumbnail bytes: {thumb['path']}")
        total += len(payload)
    require(objects == sorted(objects, key=stable_order), "unstable snapshot object order")
    require(total <= TOTAL_LIMIT, "thumbnail bundle exceeds its size budget")
    return total


def regular(path, *, directory=False, missing_ok=False):
    try:
        info = path.lstat()
    except FileNotFoundError:
        if missing_ok:
            return False
        raise RefreshError(f"missing local {'directory' if directory else 'file'}: {path}") from None
    type_ok = stat.S_ISDIR(info.st_mode) if directory else stat.S_ISREG(info.st_mode)
    reparse = getattr(info, "st_file_attributes", 0) & getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 0)
    require(type_ok and not reparse, f"unexpected local path (non-regular or link): {path}")
    return True


def verify_dirs(paths, *, bootstrapping=False):
    for parent in (paths.root / "public", paths.root / "src", paths.root / "src/data", paths.snapshot.parent, paths.tool.parent, paths.tool):
        regular(parent, directory=True)
    regular(paths.thumbs, directory=True, missing_ok=bootstrapping)


def read_local(path, limit):
    regular(path)
    with path.open("rb") as handle:
        data = handle.read(limit + 1)
    require(len(data) <= limit, f"oversized local file: {path}")
    return data


def local_images(paths, relative):
    return read_local(paths.tool / relative, IMAGE_LIMIT)


def read_snapshot(paths):
    return json.loads(read_local(paths.snapshot, JSON_LIMIT))


def snapshot_bytes(snapshot):
    return (json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def atomic_write(path, data):
    temporary = None
    try:
        with NamedTemporaryFile(dir=path.parent, prefix=".met-", delete=False) as handle:
            temporary = Path(handle.name)
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, path)
    finally:
        if temporary is not None and temporary.exists():
            temporary.unlink()


def publish(paths, snapshot, images, old):
    paths.thumbs.mkdir(exist_ok=True)
    regular(paths.thumbs, directory=True)
    old_refs = {row["thumbnail"]["path"]: row["thumbnail"] for row in (old or {}).get("objects", [])}
    introduced = []
    try:
        for relative, payload in sorted(images.items()):
            target = paths.tool / relative
            if regular(target, missing_ok=True):
                require(read_local(target, IMAGE_LIMIT) == payload, f"refusing to replace different bytes: {target}")
            else:
                atomic_write(target, payload)
                introduced.append(target)
        atomic_write(paths.snapshot, snapshot_bytes(snapshot))
    except (OSError, RefreshError):
        for target in reversed(introduced):
            regular(target)
            target.unlink()
        raise
    # The JSON is the commit point. Only prune paths that the previous validated snapshot owned.
    for relative in sorted(old_refs.keys() - images.keys()):
        target = paths.tool / relative
        require(sha256(read_local(target, IMAGE_LIMIT)).hexdigest() == old_refs[relative]["sha256"],
                f"refusing to remove changed thumbnail: {target}")
        target.unlink()


def refresh(paths, met, roster, today):
    verify_dirs(paths, bootstrapping=True)
    lock = paths.tool / ".refresh.lock"
    try:
        fd = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    except FileExistsError:
        raise RefreshError(f"another refresh is running (lock: {lock})") from None
    try:
        os.close(fd)
        old = read_snapshot(paths) if regular(paths.snapshot, missing_ok=True) else None
        if old is not None:
            verify_dirs(paths)
            validate(old, lambda relative: local_images(paths, relative), previous=True)
        records, images = [], {}
        with ThreadPoolExecutor(max_workers=WORKERS) as pool:
            pending = {pool.submit(collect_object, met, row): row["id"] for row in roster}
            try:
                for future in as_completed(pending):
                    record, payload, omitted = future.result()
                    if omitted:
                        print(f"Omitted Met object {pending[future]}: {omitted}", file=sys.stderr)
                        continue
                    records.append(record)
                    images[record["thumbnail"]["path"]] = payload
            except BaseException:
                for future in pending:
                    future.cancel()
                raise
        require(all(type(r["begin_year"]) is int and type(r["end_year"]) is int for r in records), "invalid catalog years")
        candidate = {"schema_version": 1, "id": TOOL_ID, "as_of": old["as_of"] if old else today,
                     "sources": SOURCES, "periods": taxonomy(PERIOD_RULES), "materials": taxonomy(MATERIAL_RULES),
                     "objects": sorted(records, key=stable_order)}
        total = validate(candidate, images.__getitem__)
        if old is not None:
            require(len(records) * 5 >= len(old["objects"]) * 4, "too many omitted objects; review upstream before publishing")
        if old == candidate:
            print(f"Unchanged: {len(records)} objects, {total:,} thumbnail bytes, as_of {candidate['as_of']}")
            return False
        candidate["as_of"] = today
        publish(paths, candidate, images, old)
        print(f"Published: {len(records)} objects, {total:,} thumbnail bytes, as_of {candidate['as_of']}")
        return True
    finally:
        lock.unlink()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="validate the local snapshot and thumbnails without network access")
    mode.add_argument("--discover", action="store_true", help="show candidate IDs from Met v1.1 search without changing files")
    args = parser.parse_args()
    paths = Paths(ROOT)
    try:
        if args.check:
            verify_dirs(paths)
            snapshot = read_snapshot(paths)
            total = validate(snapshot, lambda relative: local_images(paths, relative))
            print(f"Checked: {len(snapshot['objects'])} objects, {total:,} thumbnail bytes, as_of {snapshot['as_of']}")
        elif args.discover:
            met = Met()
            for spec in DISCOVERY:
                total, ids = met.search(*spec)
                print(f"{spec[0]}: {total} matches; candidates {', '.join(map(str, ids)) or 'none'}")
        else:
            refresh(paths, Met(), load_roster(), datetime.now(timezone.utc).date().isoformat())
    except (OSError, RefreshError, ValueError) as error:
        parser.exit(1, f"Met refresh failed: {error}\n")


if __name__ == "__main__":
    main()
