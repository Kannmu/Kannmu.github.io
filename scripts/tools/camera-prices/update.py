"""Refresh published camera price aggregates. No credentials are needed for the public feeds."""

import argparse
import csv
import io
import json
import math
import os
import re
import sys
import tempfile
import time
from datetime import date
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

ROOT = Path(__file__).resolve().parents[3]
DATA = ROOT / "src/data/site"
OUTPUT = DATA / "camera_market.json"
ARCHIVE_DATE = "2024-10-05"  # Last revision of Data.json: 3c037e0. Not an observation date.
SOLD_URL = "https://www.soldcomps.io/data/sold-comps-index.json"
RETRO_URL = "https://techafterlife.com/price-index.csv"
FILM_URL = "https://lastroll.co/prices/"
FILM_PATH = re.compile(r"/prices/lastroll-used-prices-(\d{4})-q([1-4])\.csv\Z")
MODEL_ID = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*\Z")
MARKETS = {"us-sold": {"soldcomps", "retro", "film"}, "cn-sold": {"xianyu"}, "cn-ask": {"xianyu"}}
SCOPES = {"fixed", "body", "used", "mixed", "lens50", "lens90-127", "lens105", "variant"}
KINDS = {"compact", "mirrorless", "dslr", "film", "action"}
MAX_BYTES = 2_000_000
HISTORY_LIMIT = 400


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def model_catalog():
    models, brands, features = {}, set(), set()
    for brand in read_json(DATA / "camera_models.json")["brands"]:
        key = brand["id"]
        if not MODEL_ID.fullmatch(key) or key in brands or not brand["name"] or not brand["zh"]:
            raise ValueError(f"Invalid camera brand: {key}")
        brands.add(key)
        for model in brand["models"]:
            slug = model["id"]
            if not MODEL_ID.fullmatch(slug) or not slug.startswith(key + "-") or slug in models or model["type"] not in KINDS or not model["name"]:
                raise ValueError(f"Invalid or duplicate camera model: {slug}")
            feature = model.get("featured")
            if feature is not None:
                if type(feature) is not int or feature <= 0 or feature in features:
                    raise ValueError(f"Invalid featured order: {slug}")
                features.add(feature)
            models[slug] = {**model, "fullName": f"{brand['name']} {model['name']}"}
    return models


def number(value):
    if isinstance(value, bool):
        raise ValueError("Expected a price, not a boolean")
    result = float(value)
    if not math.isfinite(result) or not 0 < result <= 10_000_000:
        raise ValueError("Price outside supported range")
    rounded = round(result, 2)
    if rounded == 0:
        raise ValueError("Price is below the minimum currency unit")
    return int(rounded) if rounded.is_integer() else rounded


def sample_count(value):
    if type(value) is not int and not (isinstance(value, str) and value.isascii() and value.isdecimal()):
        raise ValueError("Invalid sample count")
    count = int(value)
    if not 0 < count <= 10_000_000:
        raise ValueError("Sample count outside supported range")
    return count


def iso_day(value, today):
    day = date.fromisoformat(value)
    if value != day.isoformat() or not date(2000, 1, 1) <= day <= today:
        raise ValueError("Invalid or future observation date")
    return value


def point(source, observed, low, high, count, scope, today, *, median=None, start=None, end=None):
    low, high = number(low), number(high)
    median = None if median is None else number(median)
    if low > high or median is not None and not low <= median <= high or scope not in SCOPES:
        raise ValueError("Invalid interval, median, or item scope")
    row = {"source": source, "date": iso_day(observed, today), "low": low, "high": high,
           "count": sample_count(count), "scope": scope}
    if median is not None:
        row["median"] = median
    if start is not None and end is not None:
        if iso_day(start, today) > iso_day(end, today):
            raise ValueError("Observation window must be ordered")
        row.update(start=start, end=end)
    elif start is not None or end is not None:
        raise ValueError("Observation window needs both dates")
    return row


def archive(models):
    raw = read_json(ROOT / "public" / "Data" / "Data.json")
    series = {key: prices for group in raw.values() for key, prices in group.items()}
    mapping = {model["legacy"]: slug for slug, model in models.items() if "legacy" in model}
    if len(mapping) != sum("legacy" in m for m in models.values()) or series.keys() != mapping.keys():
        raise ValueError("Historical archive needs an exact catalog mapping")
    return {"asOf": ARCHIVE_DATE, "series": {mapping[key]: [number(n) for n in prices] for key, prices in series.items()}}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def fetch_text(url, token=""):
    parsed = urlsplit(url)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password or parsed.fragment:
        raise ValueError("Feed URL must use HTTPS without embedded credentials")
    headers = {"User-Agent": "Kannmu-Camera-Prices/1.0 (+https://kannmu.com/tools/camera-prices/)"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    for attempt in range(3):
        try:
            with build_opener(NoRedirect()).open(Request(url, headers=headers), timeout=15) as response:
                data = response.read(MAX_BYTES + 1)
                if len(data) > MAX_BYTES:
                    raise ValueError("Feed exceeds size limit")
                return data.decode("utf-8-sig")
        except HTTPError as exc:
            if exc.code not in {429, 500, 502, 503, 504} or attempt == 2:
                raise ValueError(f"Feed HTTP {exc.code}") from None
        except (URLError, TimeoutError):
            if attempt == 2:
                raise ValueError("Feed network error") from None
        time.sleep(2 ** (attempt + 1))
    raise AssertionError("Unreachable")


def window_dates(value):
    match = re.fullmatch(r"([A-Z][a-z]{2}) (\d{1,2})(?:\s*[-–]\s*| to )([A-Z][a-z]{2}) (\d{1,2}), (\d{4})", value)
    if not match:
        raise ValueError("Unrecognized sale window")
    m1, d1, m2, d2, year = match.groups()
    months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
    m1, m2 = months.index(m1) + 1, months.index(m2) + 1
    return date(int(year) - (m1 > m2), m1, int(d1)).isoformat(), date(int(year), m2, int(d2)).isoformat()


def soldcomps(text, models, today):
    data = json.loads(text)
    if data["site"] != "EBAY_US" or "https://www.soldcomps.io/comps" not in data["license"]:
        raise ValueError("Unexpected SoldComps market or license")
    snapshot = iso_day(data["snapshot"], today)
    keys = {model.get("sold", slug): slug for slug, model in models.items() if model["type"] != "film"}
    rows = []
    for item in data["items"]:
        slug = keys.get(item["slug"])
        if slug is None or item["category"] != "Cameras" or item["condition"] != "used":
            continue
        scope = "body" if item["name"].endswith("(body only)") else "fixed" if models[slug]["type"] == "compact" else "used"
        rows.append((slug, "us-sold", point("soldcomps", snapshot, item["p25"], item["p75"], item["counted"], scope, today,
                     median=item["median"], start=item["oldest"], end=item["newest"])))
    return rows


def retro(text, models, today):
    keys = {value["fullName"]: slug for slug, value in models.items() if value["type"] == "compact"}
    rows = []
    for item in csv.DictReader(io.StringIO(text)):
        slug = keys.get(item["device"])
        if slug is None or item["category"] != "Digital Cameras" or "eBay sold listings" not in item["source"]:
            continue
        start, end = window_dates(item["sold_period"])
        rows.append((slug, "us-sold", point("retro", item["updated"], item["p25_usd"], item["p75_usd"], item["sales"],
                     "fixed", today, median=item["median_usd"], start=start, end=end)))
    return rows


class FilmLinks(HTMLParser):
    def __init__(self):
        super().__init__()
        self.matches = []

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            link = urlsplit(urljoin(FILM_URL, dict(attrs).get("href", "")))
            match = FILM_PATH.fullmatch(link.path)
            if link.scheme == "https" and link.netloc == "lastroll.co" and match:
                self.matches.append((int(match[1]), int(match[2]), link.path))


def film_export(html):
    parser = FilmLinks()
    parser.feed(html)
    if not parser.matches:
        raise ValueError("Film index CSV link missing")
    return urljoin(FILM_URL, max(parser.matches)[2])


def film_scope(value):
    if "105mm" in value:
        return "lens105"
    if "90mm or 127mm" in value:
        return "lens90-127"
    if "50mm" in value:
        return "lens50"
    if "body or kit" in value:
        return "mixed"
    if value == "body only":
        return "body"
    if value == "any listing":
        return "used"
    return "variant"


def film(text, models, today):
    keys = {model.get("film", slug): slug for slug, model in models.items() if model["type"] == "film"}
    rows = []
    for item in csv.DictReader(io.StringIO(text)):
        slug = keys.get(item["slug"])
        if slug is None or item["currency"] != "USD":
            continue
        start, end = window_dates(item["window"])
        # lastroll's 'mid' is the midpoint of its range, not a sale median.
        rows.append((slug, "us-sold", point("film", item["checked_on"], item["low"], item["high"], item["sales"],
                     film_scope(item["includes"]), today, start=start, end=end)))
    return rows


def xianyu(text, models, today):
    data = json.loads(text)
    if data["schema"] != 1 or data["market"] != "xianyu-cn" or data["currency"] != "CNY":
        raise ValueError("Expected authorized Xianyu CN aggregate schema v1, in CNY")
    rows = []
    for item in data["observations"]:
        slug = item["model"]
        market = {"sold": "cn-sold", "ask": "cn-ask"}.get(item["kind"])
        if slug not in models or market is None:
            raise ValueError("Unknown Xianyu model or price kind")
        rows.append((slug, market, point("xianyu", item["date"], item["p25"], item["p75"], item["count"], item["scope"], today,
                     median=item["median"], start=item["start"], end=item["end"])))
    return rows


def recent_key(row):
    return row["date"], row["source"]


def merge(market, rows):
    # One observation per model, market, publisher and date. Replaying a feed is idempotent.
    if not rows:
        raise ValueError("Feed contains no recognized camera prices")
    seen = set()
    for slug, segment, row in rows:
        key = (slug, segment, *recent_key(row))
        if key in seen:
            raise ValueError("Duplicate observation within a single feed")
        seen.add(key)
    for slug, segment, row in rows:
        history = market["models"].setdefault(slug, {}).setdefault(segment, [])
        by_date = {recent_key(previous): previous for previous in history}
        by_date[recent_key(row)] = row
        market["models"][slug][segment] = sorted(by_date.values(), key=recent_key)[-HISTORY_LIMIT:]


def validate(market, models, today):
    if market["schema"] != 1 or market["archive"] != archive(models):
        raise ValueError("Wrong market schema or legacy archive has changed")
    for slug, segments in market["models"].items():
        if slug not in models:
            raise ValueError(f"Missing catalog model: {slug}")
        for segment, history in segments.items():
            if not history or len(history) > HISTORY_LIMIT or segment not in MARKETS:
                raise ValueError("Invalid market history")
            keys = [recent_key(row) for row in history]
            if keys != sorted(set(keys)):
                raise ValueError("History is not ordered and unique")
            for row in history:
                if row["source"] not in MARKETS[segment] or row != point(row["source"], row["date"], row["low"], row["high"], row["count"],
                    row["scope"], today, median=row.get("median"), start=row.get("start"), end=row.get("end")):
                    raise ValueError("Invalid published observation")
    for source, status in market["sources"].items():
        if source not in {"soldcomps", "retro", "film", "xianyu"} or status["status"] not in {"ok", "unavailable", "unconfigured"}:
            raise ValueError("Invalid source status")
        if status.get("latest"):
            iso_day(status["latest"], today)


def write_market(market):
    encoded = json.dumps(market, ensure_ascii=False, indent=2, sort_keys=True, allow_nan=False) + "\n"
    if OUTPUT.exists() and OUTPUT.read_text(encoding="utf-8") == encoded:
        return False
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", newline="\n", dir=OUTPUT.parent, delete=False) as handle:
        handle.write(encoded)
    os.replace(handle.name, OUTPUT)
    return True


def update(models, today):
    market = read_json(OUTPUT) if OUTPUT.exists() else {"schema": 1, "sources": {}, "models": {}}
    market["archive"] = archive(models)
    validate(market, models, today)
    feeds = {
        "soldcomps": lambda: soldcomps(fetch_text(SOLD_URL), models, today),
        "retro": lambda: retro(fetch_text(RETRO_URL), models, today),
        "film": lambda: film(fetch_text(film_export(fetch_text(FILM_URL))), models, today),
    }
    if endpoint := os.environ.get("XIANYU_CAMERA_FEED_URL", "").strip():
        feeds["xianyu"] = lambda: xianyu(fetch_text(endpoint, os.environ.get("XIANYU_CAMERA_FEED_TOKEN", "")), models, today)
    else:
        market["sources"].setdefault("xianyu", {})["status"] = "unconfigured"
    failures = 0
    for source, download in feeds.items():
        status = market["sources"].setdefault(source, {})
        try:
            rows = download()
            merge(market, rows)
            status["latest"] = max([row["date"] for _, _, row in rows] + [status.get("latest", "")])
            status["status"] = "ok"
            print(f"{source}: {len(rows)} observations; latest source date {status['latest']}")
        except (ValueError, KeyError, TypeError, AttributeError, csv.Error, IndexError) as error:
            failures += 1
            status["status"] = "unavailable"
            # Do not print response content, headers, or private feed URLs to public Actions logs.
            print(f"{source}: update failed ({type(error).__name__}); retained previous observations", file=sys.stderr)
    validate(market, models, today)
    changed = write_market(market)
    print(f"{'Updated' if changed else 'Unchanged'} public aggregates: {len(market['models'])} priced models; "
          f"{len(market['archive']['series'])} archived models; {failures} feed failures")
    return failures == len(feeds)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Validate checked-in data without using the network")
    args = parser.parse_args()
    models, today = model_catalog(), date.today()
    if args.check:
        validate(read_json(OUTPUT), models, today)
        print(f"Validated {len(models)} camera models and published data")
        return 0
    return int(update(models, today))


if __name__ == "__main__":
    raise SystemExit(main())
