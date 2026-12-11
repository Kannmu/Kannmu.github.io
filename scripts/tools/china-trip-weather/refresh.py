"""Collect a rolling 10-year, 16-city snapshot from the NASA POWER Daily API."""

import argparse
import calendar
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, datetime, timedelta, timezone
import json
import math
from pathlib import Path
import re
import sys
import tempfile
from urllib.parse import urlencode
from urllib.request import Request, urlopen


SNAPSHOT = Path(__file__).resolve().parents[3] / "src/data/site/china_trip_weather.json"
TOOL_ID = "china-trip-weather"
YEARS = 10
MATURITY_MONTH = 7
WORKERS = 2
ENDPOINT = "https://power.larc.nasa.gov/api/temporal/daily/point"
PARAMETERS = {"T2M_MAX": "C", "T2M_MIN": "C", "PRECTOTCORR": "mm/day"}
RAIN_MM = 1
API_NAME = "POWER Daily API"
DEFAULT = {"month": 7, "cities": ["guiyang", "chongqing"]}
CITIES = (
    ("beijing", "Beijing", "北京", 39.90, 116.41),
    ("chengdu", "Chengdu", "成都", 30.57, 104.07),
    ("chongqing", "Chongqing", "重庆", 29.56, 106.55),
    ("guangzhou", "Guangzhou", "广州", 23.13, 113.26),
    ("guiyang", "Guiyang", "贵阳", 26.65, 106.63),
    ("hangzhou", "Hangzhou", "杭州", 30.27, 120.16),
    ("harbin", "Harbin", "哈尔滨", 45.80, 126.53),
    ("kunming", "Kunming", "昆明", 25.04, 102.71),
    ("lhasa", "Lhasa", "拉萨", 29.65, 91.12),
    ("qingdao", "Qingdao", "青岛", 36.07, 120.38),
    ("sanya", "Sanya", "三亚", 18.25, 109.51),
    ("shanghai", "Shanghai", "上海", 31.23, 121.47),
    ("urumqi", "Urumqi", "乌鲁木齐", 43.82, 87.62),
    ("wuhan", "Wuhan", "武汉", 30.59, 114.30),
    ("xian", "Xi'an", "西安", 34.34, 108.94),
    ("xiamen", "Xiamen", "厦门", 24.48, 118.09),
)
CITIES = tuple(sorted(CITIES))
SOURCES = [
    {"name": "NASA POWER Daily API", "url": "https://power.larc.nasa.gov/docs/services/api/temporal/daily/"},
    {"name": "NASA POWER open-data release", "url": "https://registry.opendata.aws/nasa-power/",
     "license": "CC BY 4.0", "license_url": "https://creativecommons.org/licenses/by/4.0/"},
    {"name": "NASA POWER referencing guide", "url": "https://power.larc.nasa.gov/docs/referencing/"},
    {"name": "NASA POWER meteorological data", "url": "https://power.larc.nasa.gov/docs/methodology/data/sources_meteorology/"},
]
METHOD = {
    "years": YEARS,
    "time_standard": "LST",
    "grid_degrees": {"latitude": 0.5, "longitude": 0.625},
    "grid_definition": "MERRA-2 reanalysis combines observations with a model on a regular grid; these are estimates for the grid cell at each city coordinate.",
    "daily_inputs": {key: {"unit": unit} for key, unit in PARAMETERS.items()},
    "high_c": "Mean daily 2 m maximum in the calendar month, in degrees Celsius.",
    "low_c": "Mean daily 2 m minimum in the calendar month, in degrees Celsius.",
    "rain_days": "Count of days with corrected precipitation (including snow as water equivalent) at or above the threshold in that calendar month, divided by the number of sample years. Includes February 29.",
    "rain_threshold_mm_per_day": RAIN_MM,
    "missing": "A missing or invalid daily value prevents publication of the entire update.",
}


def window(today):
    end_year = today.year - (1 if today.month >= MATURITY_MONTH else 2)
    return date(end_year - YEARS + 1, 1, 1), date(end_year, 12, 31)


def compact(day):
    return day.isoformat().replace("-", "")


def api_url(city, start, end):
    return ENDPOINT + "?" + urlencode({
        "parameters": ",".join(PARAMETERS), "community": "AG", "longitude": city[4],
        "latitude": city[3], "start": compact(start), "end": compact(end),
        "format": "JSON", "time-standard": "LST",
    })


def numeric(value, low, high):
    return type(value) in (int, float) and low <= value <= high


def api_version(version):
    return isinstance(version, str) and re.fullmatch(r"v\d+\.\d+\.\d+", version) is not None


def monthly(daily, start, end, fill_value):
    dates = [start + timedelta(days=offset) for offset in range((end - start).days + 1)]
    keys = [compact(day) for day in dates]
    expected = set(keys)
    columns = [daily.get(key) for key in PARAMETERS]
    for key, column in zip(PARAMETERS, columns):
        if not isinstance(column, dict):
            raise ValueError(f"missing daily series: {key}")
        if column.keys() != expected:
            missing = expected - column.keys()
            raise ValueError(f"unexpected dates in {key}" + (f" (missing {min(missing)})" if missing else ""))

    months = {month: {"highs": [], "lows": [], "wet": 0, "years": set()} for month in range(1, 13)}
    for day, key in zip(dates, keys):
        high, low, precip = (column[key] for column in columns)
        if fill_value in (high, low, precip) or any(value is None for value in (high, low, precip)):
            raise ValueError(f"missing daily value on {key}")
        if not numeric(high, -90, 65) or not numeric(low, -90, high) or not numeric(precip, 0, 2000):
            raise ValueError(f"invalid daily value on {key}")
        bucket = months[day.month]
        bucket["highs"].append(high)
        bucket["lows"].append(low)
        bucket["wet"] += precip >= RAIN_MM
        bucket["years"].add(day.year)
    return [
        {"month": month, "high_c": round(math.fsum(bucket["highs"]) / len(bucket["highs"]), 1),
         "low_c": round(math.fsum(bucket["lows"]) / len(bucket["lows"]), 1),
         "rain_days": round(bucket["wet"] / len(bucket["years"]), 1)}
        for month, bucket in months.items() if bucket["years"]
    ]


def city_record(payload, city, start, end):
    city_id, name_en, name_zh, latitude, longitude = city
    try:
        header = payload["header"]
        api = header["api"]
        upstream_sources = header["sources"]
        coords = payload["geometry"]["coordinates"]
        valid = (
            payload["type"] == "Feature" and payload["geometry"]["type"] == "Point"
            and coords[:2] == [longitude, latitude]
            and header["start"] == compact(start) and header["end"] == compact(end)
            and header["time_standard"] == "LST" and header["fill_value"] == -999
            and api["name"] == API_NAME and api_version(api["version"])
            and isinstance(upstream_sources, list) and "MERRA2" in upstream_sources
            and all(source in ("MERRA2", "POWER") for source in upstream_sources)
            and all(payload["parameters"][key]["units"] == unit for key, unit in PARAMETERS.items())
        )
        daily = payload["properties"]["parameter"]
        if not valid or not isinstance(daily, dict):
            raise ValueError("unexpected POWER metadata, grid point, period, data source or units")
    except (KeyError, TypeError, AttributeError, IndexError) as exc:
        raise ValueError("malformed POWER response") from exc
    return {
        "id": city_id, "name_en": name_en, "name_zh": name_zh,
        "latitude": latitude, "longitude": longitude, "api_url": api_url(city, start, end),
        "months": monthly(daily, start, end, header["fill_value"]),
    }, api["version"]


def fetch_daily(url):
    request = Request(url, headers={"Accept": "application/json", "User-Agent": "Kannmu-China-Trip-Weather/1.0"})
    with urlopen(request, timeout=50) as response:
        if response.status != 200:
            raise ValueError(f"HTTP {response.status}")
        body = response.read(1_000_001)
    if len(body) > 1_000_000:
        raise ValueError("POWER response exceeded 1 MB")
    return json.loads(body)


def collect(start, end, retrieved_on, fetch=fetch_daily):
    def fetch_city(city):
        try:
            record, version = city_record(fetch(api_url(city, start, end)), city, start, end)
        except (OSError, ValueError) as exc:
            raise ValueError(f"{city[0]}: {exc}") from exc
        print(f"{city[0]}: HTTP 200, {API_NAME} {version}, {len(record['months'])} months", flush=True)
        return record, version

    records = []
    versions = set()
    with ThreadPoolExecutor(max_workers=WORKERS) as pool:
        futures = [pool.submit(fetch_city, city) for city in CITIES]
        try:
            for future in as_completed(futures):
                record, version = future.result()
                records.append(record)
                versions.add(version)
        except Exception:
            for future in futures:
                future.cancel()
            raise
    if len(versions) != 1:
        raise ValueError("POWER API version changed within this refresh")
    records.sort(key=lambda record: record["id"])
    return {
        "schema_version": 1, "id": TOOL_ID, "as_of": end.isoformat(),
        "license_url": SOURCES[1]["license_url"], "sources": SOURCES, "coverage_start": start.isoformat(), "coverage_end": end.isoformat(),
        "upstream": {"service": API_NAME, "version": versions.pop(), "retrieved_on": retrieved_on.isoformat(),
                     "project": "NASA Langley Research Center's Prediction Of Worldwide Energy Resources (POWER), funded by the NASA Earth Science Division"},
        "method": METHOD, "default_comparison": DEFAULT, "cities": records,
    }


def iso_date(value):
    day = date.fromisoformat(value)
    if day.isoformat() != value:
        raise ValueError(f"not an ISO calendar date: {value}")
    return day


def validate(snapshot):
    try:
        start, end = (iso_date(snapshot[key]) for key in ("coverage_start", "coverage_end"))
        upstream = snapshot["upstream"]
        if not (
            type(snapshot["schema_version"]) is int and snapshot["schema_version"] == 1
            and snapshot["id"] == TOOL_ID and snapshot["as_of"] == end.isoformat()
            and start == date(end.year - YEARS + 1, 1, 1) and end == date(end.year, 12, 31)
            and window(iso_date(upstream["retrieved_on"]))[1] >= end
            and upstream["service"] == API_NAME and api_version(upstream["version"])
            and isinstance(upstream["project"], str) and upstream["project"]
            and snapshot["sources"] == SOURCES and snapshot["license_url"] == SOURCES[1]["license_url"]
            and snapshot["method"] == METHOD and snapshot["default_comparison"] == DEFAULT
            and [record["id"] for record in snapshot["cities"]] == [city[0] for city in CITIES]
        ):
            raise ValueError("invalid snapshot metadata, coverage or city list")
        for record, city in zip(snapshot["cities"], CITIES):
            if [record[key] for key in ("name_en", "name_zh", "latitude", "longitude", "api_url")] != [
                *city[1:], api_url(city, start, end),
            ]:
                raise ValueError(f"invalid city metadata: {city[0]}")
            if [row["month"] for row in record["months"]] != list(range(1, 13)):
                raise ValueError(f"invalid month coverage: {city[0]}")
            for month in record["months"]:
                high, low, rain = (month[key] for key in ("high_c", "low_c", "rain_days"))
                typical_length = sum(calendar.monthrange(year, month["month"])[1]
                                     for year in range(start.year, end.year + 1)) / YEARS
                if not (numeric(high, -90, 65) and numeric(low, -90, high) and numeric(rain, 0, typical_length)):
                    raise ValueError(f"invalid monthly metrics: {city[0]} month {month['month']}")
    except (KeyError, TypeError, AttributeError) as exc:
        raise ValueError("malformed snapshot") from exc
    return end


def atomic_write(path, snapshot):
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", newline="\n", dir=path.parent,
                                         prefix=f".{path.name}.", suffix=".tmp", delete=False) as stream:
            temporary = Path(stream.name)
            json.dump(snapshot, stream, ensure_ascii=False, allow_nan=False, indent=2)
            stream.write("\n")
        temporary.replace(path)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def refresh(path, today, *, check=False, collector=collect):
    current_end = None
    if path.exists():
        current_end = validate(json.loads(path.read_text(encoding="utf-8")))
    if check:
        if current_end is None:
            raise ValueError("no snapshot to check")
        return f"Validated {len(CITIES)} cities through {current_end} (no network)"
    start, end = window(today)
    if current_end and current_end >= end:
        return f"Already covers the latest mature year ({end.year}); no network requests"
    snapshot = collector(start, end, today)
    if validate(snapshot) != end:
        raise ValueError("collector returned an unexpected sample period")
    atomic_write(path, snapshot)
    return f"Published {len(CITIES)} cities for {start} through {end}"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="validate the checked-in snapshot without accessing the API")
    args = parser.parse_args()
    try:
        print(refresh(SNAPSHOT, datetime.now(timezone.utc).date(), check=args.check))
    except (OSError, ValueError) as exc:
        print(f"Weather snapshot unchanged: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
