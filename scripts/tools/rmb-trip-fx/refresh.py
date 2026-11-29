"""Refresh the travel FX snapshot from the ECB's EUR reference-rate feeds."""

from __future__ import annotations

import argparse
from datetime import date, timedelta
from decimal import Decimal, ROUND_HALF_UP
import gzip
import io
import json
import os
from pathlib import Path
import re
import sys
import tempfile
from urllib.request import Request, urlopen
from xml.etree import ElementTree
import zlib


ROOT = Path(__file__).resolve().parents[3]
OUTPUT = ROOT / "docs" / "_data" / "rmb_trip_fx.json"
TOOL_ID = "rmb-trip-fx"
ECB = "https://www.ecb.europa.eu"
FEEDS = {
    "latest": ECB + "/stats/eurofxref/eurofxref-daily.xml",
    "history": ECB + "/stats/eurofxref/eurofxref-hist.xml",
}
LICENSE_URL = ECB + "/services/using-our-site/disclaimer/html/index.en.html#c"
SOURCES = [{
    "name": "European Central Bank (ECB) euro foreign exchange reference rates",
    "url": ECB + "/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html",
    "license": "ECB copyright and reuse terms",
    "license_url": LICENSE_URL,
}]
NS = "{http://www.ecb.int/vocabulary/2002-08-01/eurofxref}"
ENVELOPE = "{http://www.gesmes.org/xml/2002-08-01}Envelope"
DAY_COUNTS = (30, 90)
INPUT_BOUNDS = {"min": 0, "max": 1_000_000_000, "decimal_places": 2}
# Fixed illustration amounts in local currency: meal, hotel night.
SAMPLES = {
    "JPY": (1200, 12000), "KRW": (12000, 100000), "HKD": (65, 850),
    "THB": (120, 1800), "SGD": (12, 170), "MYR": (18, 220),
    "USD": (18, 160), "EUR": (16, 120), "GBP": (14, 125),
    "AUD": (22, 165), "CAD": (20, 160), "IDR": (60000, 700000),
    "PHP": (350, 2700), "CHF": (24, 160),
}
SOURCE_CODES = {"CNY"} | (set(SAMPLES) - {"EUR"})
RATE_SCALE = Decimal("0.000000000001")
CENT = Decimal("0.01")
DAY = timedelta(days=1)
MAX_GAP = timedelta(days=7)
MAX_XML = 16 * 1024 * 1024


def read_date(value: str) -> date:
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
        raise ValueError(f"invalid ECB date: {value!r}")
    day = date.fromisoformat(value)
    if day.weekday() >= 5:
        raise ValueError(f"ECB observation falls on a weekend: {value}")
    return day


def read_rate(value: str) -> Decimal:
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{1,8}(?:\.[0-9]{1,8})?", value):
        raise ValueError(f"invalid ECB rate: {value!r}")
    rate = Decimal(value)
    if rate <= 0:
        raise ValueError(f"ECB rate must be positive: {value}")
    return rate


def fetch_xml(url: str) -> bytes:
    request = Request(url, headers={"Accept-Encoding": "gzip", "User-Agent": "Kannmu-rmb-trip-fx/1"})
    with urlopen(request, timeout=30) as response:
        if not response.geturl().startswith(ECB + "/"):
            raise ValueError("ECB feed redirected outside the ECB website")
        body = response.read(MAX_XML + 1)
        encoding = response.headers.get("Content-Encoding", "identity").lower()
    if len(body) > MAX_XML:
        raise ValueError("ECB response is too large")
    if encoding == "gzip":
        with gzip.GzipFile(fileobj=io.BytesIO(body)) as archive:
            body = archive.read(MAX_XML + 1)
    elif encoding != "identity":
        raise ValueError(f"unexpected ECB transport encoding: {encoding}")
    if not body or len(body) > MAX_XML or b"<!DOCTYPE" in body.upper():
        raise ValueError("unexpected ECB XML payload")
    return body


def date_rows(xml: bytes) -> dict[date, ElementTree.Element]:
    root = ElementTree.fromstring(xml)
    container = root.find(f"{NS}Cube")
    if root.tag != ENVELOPE or container is None or len(container) == 0:
        raise ValueError("expected ECB euro exchange-rate XML")
    rows = {}
    for row in container:
        if row.tag != f"{NS}Cube":
            raise ValueError("unexpected ECB date element")
        day = read_date(row.get("time"))
        if day in rows:
            raise ValueError(f"duplicate ECB date: {day}")
        rows[day] = row
    return rows


def observation(day: date, row: ElementTree.Element) -> dict:
    rates = {"EUR": "1"}
    for child in row:
        if child.tag != f"{NS}Cube":
            raise ValueError(f"unexpected ECB rate element on {day}")
        code = child.get("currency")
        if code not in SOURCE_CODES:
            continue
        if code in rates:
            raise ValueError(f"duplicate ECB rate {code} on {day}")
        rate = child.get("rate")
        read_rate(rate)
        rates[code] = rate
    missing = SOURCE_CODES - rates.keys()
    if missing:
        raise ValueError(f"missing ECB rates on {day}: {', '.join(sorted(missing))}")
    return {"date": day.isoformat(), "rates": dict(sorted(rates.items()))}


def cny_per_unit(rates: dict[str, str], code: str) -> Decimal:
    return read_rate(rates["CNY"]) / read_rate(rates[code])


def rate_number(value: Decimal) -> float:
    result = value.quantize(RATE_SCALE, rounding=ROUND_HALF_UP)
    if result <= 0:
        raise ValueError("calculated ECB cross rate is too small")
    return float(result)


def money(value: Decimal) -> float:
    return float(value.quantize(CENT, rounding=ROUND_HALF_UP))


def window_start(as_of: date, days: int) -> date:
    return as_of - (days - 1) * DAY


def build_snapshot(observations: list[dict]) -> dict:
    if not isinstance(observations, list) or not observations:
        raise ValueError("missing ECB observations")
    dates = []
    for record in observations:
        if not isinstance(record, dict) or set(record) != {"date", "rates"}:
            raise ValueError("invalid ECB observation")
        rates = record["rates"]
        if (not isinstance(rates, dict) or set(rates) != SOURCE_CODES | {"EUR"}
                or rates["EUR"] != "1"):
            raise ValueError("observation must include CNY, EUR = 1 and every destination rate")
        for value in rates.values():
            read_rate(value)
        dates.append(read_date(record["date"]))

    as_of = dates[-1]
    if any(not DAY <= b - a <= MAX_GAP for a, b in zip(dates, dates[1:])):
        raise ValueError("ECB observation dates must be increasing, with no gaps over seven days")
    if not timedelta(0) <= dates[0] - window_start(as_of, max(DAY_COUNTS)) < MAX_GAP:
        raise ValueError("observations do not start within the full 90-calendar-day window")

    recent = {
        days: [record for day, record in zip(dates, observations) if day >= window_start(as_of, days)]
        for days in DAY_COUNTS
    }
    latest = observations[-1]["rates"]
    currencies = []
    for code, (meal, hotel) in SAMPLES.items():
        rate = cny_per_unit(latest, code)
        windows = {}
        for days, records in recent.items():
            values = [cny_per_unit(record["rates"], code) for record in records]
            windows[str(days)] = {
                "min_cny_per_unit": rate_number(min(values)),
                "max_cny_per_unit": rate_number(max(values)),
                "min_units_per_cny": rate_number(1 / max(values)),
                "max_units_per_cny": rate_number(1 / min(values)),
            }
        currencies.append({
            "code": code,
            "rate": {"cny_per_unit": rate_number(rate), "units_per_cny": rate_number(1 / rate)},
            "sample": {
                "meal": {"local": meal, "cny": money(meal * rate)},
                "hotel": {"local": hotel, "cny": money(hotel * rate)},
            },
            "windows": windows,
        })

    return {
        "schema_version": 1,
        "id": TOOL_ID,
        "as_of": as_of.isoformat(),
        "coverage_start": dates[0].isoformat(),
        "coverage_end": as_of.isoformat(),
        "sources": SOURCES,
        "license_url": LICENSE_URL,
        "feeds": FEEDS,
        "reference_base": "EUR",
        "budget_base": "CNY",
        "rate_basis": "CNY cross rates calculated from ECB euro foreign exchange reference rates.",
        "input_bounds": INPUT_BOUNDS,
        "windows": {
            str(days): {
                "calendar_days": days,
                "start": window_start(as_of, days).isoformat(),
                "end": as_of.isoformat(),
                "observation_count": len(records),
            }
            for days, records in recent.items()
        },
        "currencies": currencies,
        "observations": observations,
    }


def canonical_json(snapshot: dict) -> str:
    return json.dumps(snapshot, sort_keys=True, allow_nan=False, separators=(",", ":"))


def validate_snapshot(snapshot: dict) -> None:
    if not isinstance(snapshot, dict):
        raise ValueError("snapshot must be an object")
    expected = build_snapshot(snapshot.get("observations"))
    if canonical_json(snapshot) != canonical_json(expected):
        raise ValueError("snapshot metadata, samples or calculated ranges do not match the ECB observations")


def read_snapshot(output: Path) -> dict:
    snapshot = json.loads(output.read_text(encoding="utf-8"))
    validate_snapshot(snapshot)
    return snapshot


def make_snapshot(xml_history: bytes, latest: dict) -> dict:
    rows = date_rows(xml_history)
    end = read_date(latest["date"])
    start = window_start(end, max(DAY_COUNTS))
    if max(rows) != end or not any(day < start for day in rows):
        raise ValueError("ECB history must agree with the daily date and extend before the 90-day window")
    observations = [observation(day, rows[day]) for day in sorted(rows) if day >= start]
    if any(read_rate(archive_rate) != read_rate(latest["rates"][code])
           for code, archive_rate in observations[-1]["rates"].items()):
        raise ValueError("ECB history and daily rates disagree on the latest observation")
    return build_snapshot(observations)


def write_snapshot(output: Path, snapshot: dict) -> None:
    validate_snapshot(snapshot)
    temp_path = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w", encoding="utf-8", newline="\n", dir=output.parent,
            prefix=f".{output.stem}-", suffix=".tmp", delete=False,
        ) as temporary:
            temp_path = Path(temporary.name)
            json.dump(snapshot, temporary, indent=2, allow_nan=False)
            temporary.write("\n")
            temporary.flush()
            os.fsync(temporary.fileno())
        os.replace(temp_path, output)
    finally:
        if temp_path is not None:
            temp_path.unlink(missing_ok=True)


def refresh(output: Path) -> str:
    current = read_snapshot(output) if output.exists() else None
    rows = date_rows(fetch_xml(FEEDS["latest"]))
    if len(rows) != 1:
        raise ValueError("ECB daily feed must contain exactly one date")
    day, row = next(iter(rows.items()))
    latest = observation(day, row)
    if current is not None:
        if latest["date"] < current["as_of"]:
            raise ValueError(f"ECB date regressed: {latest['date']} < {current['as_of']}")
        if latest["date"] == current["as_of"]:
            return f"Unchanged: ECB reference date {latest['date']}"
    snapshot = make_snapshot(fetch_xml(FEEDS["history"]), latest)
    write_snapshot(output, snapshot)
    return f"Updated: ECB reference date {day}, {len(snapshot['observations'])} observations"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="validate local snapshot, without network")
    args = parser.parse_args(argv)
    try:
        if args.check:
            snapshot = read_snapshot(OUTPUT)
            print(f"Valid snapshot: ECB reference date {snapshot['as_of']}")
        else:
            print(refresh(OUTPUT))
    except (OSError, ValueError, ElementTree.ParseError, EOFError, zlib.error) as error:
        print(f"rmb-trip-fx: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
