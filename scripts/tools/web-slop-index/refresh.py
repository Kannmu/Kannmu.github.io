"""Update or validate the Web Slop Index snapshot (Python standard library only)."""

import argparse
from datetime import date, datetime, timedelta
import gzip
from hashlib import sha256
import json
import math
from pathlib import Path
import sys

from metrics import COUNT_FIELDS, MARKERS, MARKER_SET, WORD, measure, pooled, reference_pairs, with_rates
from sample import REFERENCE_END, REFERENCE_START, START, UTC, WEEK, atomic_bytes, collect, gzip_bytes, week_start, weeks


HERE = Path(__file__).resolve().parent
OUTPUT = HERE.parents[2] / "src/data/site/web_slop_index.json"
SOURCES = {
    "hn": ("Hacker News comments", "https://news.ycombinator.com/"),
    "arxiv": ("arXiv cs.CL abstracts", "https://arxiv.org/list/cs.CL/recent"),
}
BASELINE_END = date(2023, 1, 2)  # 2022 week labels, including 2022-12-26
MANIFEST = "references.json"
REFERENCE_WEEKS = (REFERENCE_END - REFERENCE_START) // WEEK
GAP_LOOKBACK = 8
LIVE_GRACE = timedelta(days=2)  # The previous week becomes eligible Wednesday at 00:00 UTC.


def iso_day(value):
    parsed = date.fromisoformat(value)
    if value != parsed.isoformat():
        raise ValueError(f"expected YYYY-MM-DD, got {value!r}")
    return parsed


def utc_stamp(now):
    return now.isoformat(timespec="seconds").replace("+00:00", "Z")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def json_bytes(data):
    return (json.dumps(data, indent=2, ensure_ascii=False, allow_nan=False) + "\n").encode("utf-8")


def ref_file(source):
    return f"reference-{source}.txt.gz"


def build_references(directory, cache):
    require(not (directory / MANIFEST).exists(), "references already frozen; use the checked-in files")
    dates = list(weeks(REFERENCE_START, REFERENCE_END))
    manifest = {"schema_version": 1, "start": str(REFERENCE_START), "end": str(REFERENCE_END), "sources": {}}
    payloads = {}
    for source in SOURCES:
        records, failures = collect(source, dates, cache)
        require(not failures and sorted(records) == dates, f"{source}: cannot freeze an incomplete reference")
        known, counts = reference_pairs(source, (row for day in dates for row in records[day]))
        require(known, f"{source}: empty reference")
        payload = gzip_bytes(("\n".join(sorted(known)) + "\n").encode("utf-8"))
        payloads[source] = payload
        manifest["sources"][source] = {"weeks": REFERENCE_WEEKS, **counts, "sha256": sha256(payload).hexdigest()}
    for source, payload in payloads.items():
        atomic_bytes(directory / ref_file(source), payload)
    atomic_bytes(directory / MANIFEST, json_bytes(manifest))


def read_references(directory):
    manifest = json.loads((directory / MANIFEST).read_bytes())
    require(isinstance(manifest, dict) and type(manifest.get("schema_version")) is int and manifest["schema_version"] == 1
            and manifest.get("start") == str(REFERENCE_START) and manifest.get("end") == str(REFERENCE_END)
            and isinstance(manifest.get("sources"), dict) and set(manifest["sources"]) == set(SOURCES),
            "unexpected reference manifest")
    references = {}
    for source in SOURCES:
        info = manifest["sources"][source]
        payload = (directory / ref_file(source)).read_bytes()
        require(isinstance(info, dict) and sha256(payload).hexdigest() == info.get("sha256"),
                f"{source}: frozen reference checksum mismatch")
        fields = ("weeks", "texts", "words", "pairs", "distinct_pairs")
        require(all(type(info.get(field)) is int and info[field] > 0 for field in fields)
                and info["weeks"] == REFERENCE_WEEKS
                and info["distinct_pairs"] <= info["pairs"] <= info["words"] - info["texts"],
                f"{source}: invalid frozen reference metadata")
        text = gzip.decompress(payload).decode("utf-8")
        lines = text.splitlines()
        unique = set(lines)
        require(text.endswith("\n") and len(lines) == len(unique) == info["distinct_pairs"] and lines == sorted(unique)
                and all(len(tokens := pair.split(" ")) == 2 and all(WORD.fullmatch(token) for token in tokens) for pair in lines),
                f"{source}: invalid frozen reference pairs")
        references[source] = unique
    return references


def build_snapshot(series, generated_at):
    output = {
        "schema_version": 1,
        "generated_at": generated_at,
        "start": str(START),
        "through": str(max(max(observations) for observations in series.values() if observations)),
        "markers": list(MARKERS),
        "sources": [],
    }
    for source, (name, url) in SOURCES.items():
        observations = series[source]
        baseline = pooled([counts for day, counts in observations.items() if START <= day < BASELINE_END])
        require(baseline["matches"] > 0 and baseline["words"] > 0, f"{source}: need a positive pooled 2022 baseline")
        rows = []
        for day, counts in sorted(observations.items()):
            four = [observations.get(day - offset * WEEK) for offset in range(4)]
            rows.append({
                "week": str(day),
                **with_rates(counts, baseline),
                "rolling": with_rates(pooled(four), baseline) if all(row is not None for row in four) else None,
                "term_counts": counts["term_counts"],
            })
        output["sources"].append({
            "id": source,
            "name": name,
            "url": url,
            "baseline_rate": round(10000 * baseline["matches"] / baseline["words"], 9),
            "reference_start": str(REFERENCE_START),
            "reference_end": str(REFERENCE_END),
            "weeks": rows,
        })
    return output


def validate_counts(row, label):
    require(all(type(row.get(field)) is int and row[field] >= 0 for field in COUNT_FIELDS), f"{label}: invalid counts")
    require(0 < row["texts"] <= row["words"] and 0 < row["pairs"] <= row["words"] - row["texts"]
            and row["matches"] <= row["words"] and row["unseen"] <= row["pairs"], f"{label}: impossible counts")
    for field in ("rate", "index", "unseen_rate"):
        value = row.get(field)
        require(type(value) in (int, float) and 0 <= value and math.isfinite(value), f"{label}: invalid {field}")


def validate_snapshot(data):
    require(isinstance(data, dict) and type(data.get("schema_version")) is int and data["schema_version"] == 1,
            "invalid snapshot schema")
    stamp = data.get("generated_at")
    require(isinstance(stamp, str) and stamp.endswith("Z"), "invalid snapshot UTC timestamp")
    generated = datetime.fromisoformat(stamp.replace("Z", "+00:00"))
    require(utc_stamp(generated) == stamp, "invalid snapshot UTC timestamp")
    closed_before = week_start(generated.date())
    entries = data.get("sources")
    require(isinstance(entries, list) and len(entries) == len(SOURCES), "invalid snapshot source list")
    series = {}
    for source, entry in zip(SOURCES, entries):
        require(isinstance(entry, dict) and entry.get("id") == source and isinstance(entry.get("weeks"), list)
                and entry["weeks"], f"{source}: expected a nonempty source")
        observations = {}
        previous = START - WEEK
        for row in entry["weeks"]:
            require(isinstance(row, dict) and isinstance(row.get("week"), str), f"{source}: invalid week")
            day = iso_day(row["week"])
            label = f"{source} {day}"
            require(previous < day < closed_before and day == week_start(day), f"{label}: unordered, unclosed or invalid week")
            previous = day
            validate_counts(row, label)
            rolling = row.get("rolling")
            if rolling is not None:
                require(isinstance(rolling, dict), f"{label}: invalid rolling window")
                validate_counts(rolling, f"{label} rolling")
            terms = row.get("term_counts")
            require(isinstance(terms, dict) and terms.keys() <= MARKER_SET
                    and all(type(count) is int and count > 0 for count in terms.values())
                    and sum(terms.values()) == row["matches"], f"{label}: invalid term counts")
            observations[day] = {field: row[field] for field in (*COUNT_FIELDS, "term_counts")}
        series[source] = observations
    require(build_snapshot(series, stamp) == data, "snapshot metadata, rates or rolling windows do not match raw counts")
    return series


def missing_weeks(observations, closed_before, backfill):
    if backfill or not observations:
        start = START
    else:
        start = max(START, min(max(observations) + WEEK, closed_before - GAP_LOOKBACK * WEEK))
    return [day for day in weeks(start, closed_before) if day not in observations]


def observation_cutoff(as_of, now):
    if as_of is None:
        as_of = (now - LIVE_GRACE).date()
    require(as_of <= now.date(), "--as-of cannot be in the future (UTC)")
    return week_start(as_of)


def update(output, references, cache, as_of, backfill, now):
    if output.exists():
        old = json.loads(output.read_bytes())
        series = validate_snapshot(old)
    else:
        old = None
        series = {source: {} for source in SOURCES}
    closed_before = observation_cutoff(as_of, now)
    require(closed_before > START, "--as-of must be on or after 2022-01-10 to include a closed week")
    require(as_of is None or not old or iso_day(old["through"]) < closed_before,
            "--as-of precedes the existing snapshot; choose a different --output to reconstruct history")
    added = issue_count = 0
    for source, observations in series.items():
        pending = missing_weeks(observations, closed_before, backfill)
        if not pending:
            continue
        rows, failures = collect(source, pending, cache)
        issue_count += len(failures)
        for day, records in rows.items():
            counts = measure(source, records, references[source])
            if not counts["pairs"]:
                print(f"{source} {day}: no usable adjacent word pairs", file=sys.stderr)
                issue_count += 1
                continue
            observations[day] = counts
            added += 1
    if not added:
        require(not issue_count, f"no new observations ({issue_count} unavailable source-weeks)")
        print(f"Snapshot unchanged through {old['through']}.")
        return
    require(all(series.values()), "cannot publish without observations from both sources")
    new = build_snapshot(series, utc_stamp(now))
    validate_snapshot(new)
    atomic_bytes(output, json_bytes(new))
    print(f"Added {added} source-weeks; snapshot through {new['through']}.")
    if issue_count:
        print(f"Omitted {issue_count} unavailable source-weeks; rerun to retry.", file=sys.stderr)


def cli(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--as-of", type=iso_day, help="UTC cutoff date; bypass the default two-day release grace")
    parser.add_argument("--backfill", action="store_true", help="fill all missing weeks, not just recent gaps and new weeks")
    parser.add_argument("--check", action="store_true", help="validate the snapshot and frozen references offline")
    parser.add_argument("--build-reference", action="store_true", help="initialize missing frozen reference files (bootstrap only)")
    parser.add_argument("--cache-dir", type=Path, help="local directory for resumable downloaded samples")
    parser.add_argument("--output", type=Path, default=OUTPUT, help="snapshot path (default: src/data/site/web_slop_index.json)")
    args = parser.parse_args(argv)
    if args.check and (args.backfill or args.build_reference or args.cache_dir or args.as_of):
        parser.error("--check only accepts --output")
    try:
        if args.check:
            read_references(HERE)
            state = json.loads(args.output.read_bytes())
            validate_snapshot(state)
            print(f"Validated snapshot and frozen references through {state['through']}.")
            return 0
        now = datetime.now(UTC)
        observation_cutoff(args.as_of, now)
        if args.build_reference:
            build_references(HERE, args.cache_dir)
        update(args.output, read_references(HERE), args.cache_dir, args.as_of, args.backfill, now)
        return 0
    except (OSError, ValueError, OverflowError, EOFError) as error:
        print(f"Web Slop Index: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(cli())
