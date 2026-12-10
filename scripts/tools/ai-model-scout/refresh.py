"""Refresh Arena (CC BY 4.0) scores and Models.dev (MIT) prices with pyarrow==23.0.1."""

import argparse
from datetime import date, datetime, timezone
from decimal import Decimal
from email.utils import parsedate_to_datetime
import io
import json
import os
from pathlib import Path
import re
import sys
import tempfile
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen


ARENA = "https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset"
PRICES = "https://models.dev/api.json"
OUTPUT = Path(__file__).resolve().parents[3] / "src/data/site/ai_model_scout.json"
PARQUET = "latest-00000-of-00001.parquet"
AXES = ("writing", "coding", "webdev")
DATES = (*AXES, "pricing")
VOTES = 100
MAX_BYTES = 32 * 1024 * 1024
STRINGS = ("category", "leaderboard_publish_date", "model_name", "organization")
NUMBERS = ("rating", "rating_lower", "rating_upper", "vote_count", "rank")
SLUG = re.compile(r"[a-z0-9][a-z0-9._:-]*(?:/[a-z0-9][a-z0-9._:-]*)*", re.I | re.ASCII)
EFFORT = re.compile(r"(.+) \((none|minimal|low|medium|high|xhigh|max)\)", re.I)
DATED = re.compile(r"(.+) \((\d{8})\)")
SPECIAL_RATE = re.compile(r"(?:^|[-_.:/])(?:latest|promo|free|experimental|exp)(?:$|[-_.:/])", re.I)

# Exact Arena organizations and known first-party providers only. Values are
# (provider, canonical owner, display name). DeepSeek's listed rates can be off-peak.
PROVIDERS = {
    "alibaba": ("alibaba", "alibaba", "Alibaba"),
    "amazon": ("amazon-bedrock", "amazon", "Amazon"),
    "anthropic": ("anthropic", "anthropic", "Anthropic"),
    "arcee-ai": ("arcee", "arcee", "Arcee AI"),
    "bytedance": ("volcengine", "bytedance-seed", "ByteDance"),
    "cohere": ("cohere", "cohere", "Cohere"),
    "deepseek": (None, "deepseek", "DeepSeek"),
    "google": ("google", "google", "Google"),
    "ibm": ("watsonx", "ibm", "IBM"),
    "inception-ai": ("inception", "inception", "Inception Labs"),
    "meta": ("meta", "meta", "Meta"),
    "minimax": ("minimax", "minimax", "MiniMax"),
    "mistral": ("mistral", "mistral", "Mistral AI"),
    "moonshot": ("moonshotai", "moonshotai", "Moonshot AI"),
    "nvidia": ("nvidia", "nvidia", "NVIDIA"),
    "openai": ("openai", "openai", "OpenAI"),
    "reflection": ("reflection", "reflection", "Reflection AI"),
    "stepfun": ("stepfun-ai", "stepfun", "StepFun"),
    "tencent": ("tencent-tokenhub", "tencent", "Tencent"),
    "thinky": ("thinkingmachines", "thinkingmachines", "Thinking Machines"),
    "upstage": ("upstage", "upstage", "Upstage"),
    "xai": ("xai", "xai", "xAI"),
    "xiaomi": ("xiaomi", "xiaomi", "Xiaomi"),
    "zai": ("zai", "zhipuai", "Z.ai"),
}


def day(value, today, label):
    if isinstance(value, str):
        try:
            parsed = date.fromisoformat(value)
            if parsed.isoformat() == value and parsed <= today:
                return value
        except ValueError:
            pass
    raise ValueError(f"{label}: missing, invalid, or future date: {value!r}")


def finite(value):
    return type(value) in (int, float) and abs(value) <= sys.float_info.max


def text(value):
    return isinstance(value, str) and bool(value.strip()) and value == value.strip()


def slug_ok(value):
    return isinstance(value, str) and SLUG.fullmatch(value) is not None


def arena_base(value):
    url = urlsplit(value)
    if url.scheme != "https" or not url.hostname or url.username is not None or url.query or url.fragment:
        raise argparse.ArgumentTypeError("expected an HTTPS dataset base without credentials, query, or fragment")
    return value.rstrip("/")


def fetch(url, label):
    req = Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; KannmuSite/1.0)"})
    try:
        with urlopen(req, timeout=30) as response:
            if response.status != 200 or urlsplit(response.geturl()).scheme != "https":
                raise ValueError(f"{label}: expected a complete HTTPS response")
            raw = response.read(MAX_BYTES + 1)
            stamp = response.headers.get("Last-Modified") or response.headers.get("Date")
    except HTTPError as exc:
        raise ValueError(f"{label}: HTTP {exc.code}") from exc
    except (OSError, URLError) as exc:
        raise ValueError(f"{label}: download failed ({type(exc).__name__})") from exc
    if not 0 < len(raw) <= MAX_BYTES:
        raise ValueError(f"{label}: empty or oversized source")
    return raw, stamp


def parquet_rows(raw):
    try:
        from pyarrow import types
        from pyarrow.parquet import ParquetFile
    except ImportError as exc:
        raise ValueError("install the Parquet reader: python -m pip install pyarrow==23.0.1") from exc
    source = ParquetFile(io.BytesIO(raw))
    schema = source.schema_arrow
    for key in (*STRINGS, *NUMBERS):
        if key not in schema.names:
            raise ValueError(f"Arena: missing required Parquet column {key}")
        kind = schema.field(key).type
        if key in STRINGS:
            acceptable = types.is_string(kind) or types.is_large_string(kind)
        else:
            acceptable = types.is_integer(kind) or (key != "rank" and types.is_floating(kind))
        if not acceptable:
            raise ValueError(f"Arena: invalid Parquet column {key}: {kind}")
    if not 0 < source.metadata.num_rows <= 1_000_000:
        raise ValueError("Arena: invalid Parquet row count")
    return source.read(columns=(*STRINGS, *NUMBERS)).to_pylist()


def percentiles(ranked):
    scores = sorted((score for _, score in ranked.values()), key=lambda score: -score["rating"])
    start, size = 0, len(scores)
    while start < size:
        end = start + 1
        while end < size and scores[end]["rating"] == scores[start]["rating"]:
            end += 1
        midpoint = (start + end - 1) / 2
        percentile = (size - 1 - midpoint) * 100 / (size - 1) if size > 1 else 50.0
        for score in scores[start:end]:
            score["percentile"] = percentile
        start = end


def board(rows, category, today):
    dates, ranked, conflicts = set(), {}, set()
    for row in rows:
        if row["category"] != category:
            continue
        dates.add(day(row["leaderboard_publish_date"], today, category))
        name, org, votes, rank = (row[k] for k in ("model_name", "organization", "vote_count", "rank"))
        if not text(name) or (org not in (None, "") and not text(org)):
            raise ValueError(f"{category}: invalid Arena model or organization")
        if not finite(votes) or votes < 0 or votes != int(votes):
            raise ValueError(f"{category}: invalid vote count for {name!r}")
        if rank is not None and (type(rank) is not int or rank < 1):
            raise ValueError(f"{category}: invalid rank for {name!r}")
        if votes < VOTES or rank is None:
            continue
        rating, low, high = (row[key] for key in NUMBERS[:3])
        if not all(map(finite, (rating, low, high))) or not 0 < low <= rating <= high:
            raise ValueError(f"{category}: invalid Arena rating or bounds for {name!r}")
        record = (org or "", {"rating": rating, "low": low, "high": high, "votes": int(votes)})
        if name in ranked and ranked[name] != record:
            conflicts.add(name)
        ranked[name] = record
    if len(dates) != 1:
        raise ValueError(f"{category}: expected a single published date, found {sorted(dates)}")
    for name in sorted(conflicts):
        del ranked[name]
        print(f"{category}: skipping conflicting Arena rows for {name!r}", file=sys.stderr)
    percentiles(ranked)
    return dates.pop(), ranked


def key(name):
    return name.lower().replace(" ", "-")


def quote(cost, slug):
    if not isinstance(cost, dict):
        return None
    rates = [cost.get(side) for side in ("input", "output")]
    if not all(finite(rate) and 0 <= rate <= 1_000_000 for rate in rates) or not any(rates):
        return None
    return {"input": rates[0], "output": rates[1], "slug": slug}


def catalog_rows(catalog, today):
    if not isinstance(catalog, dict) or not {"anthropic", "google", "openai"} <= catalog.keys():
        raise ValueError("pricing: expected the Models.dev provider catalog")
    result = {}
    for org, (provider, owner, _) in PROVIDERS.items():
        if provider is None or provider not in catalog:
            continue
        entry = catalog[provider]
        if not isinstance(entry, dict) or entry.get("id") != provider or not isinstance(entry.get("models"), dict):
            raise ValueError(f"pricing: invalid provider schema for {provider}")
        rows = result[org] = []
        for api_id, model in entry["models"].items():
            if not isinstance(model, dict) or model.get("id") != api_id or not text(model.get("name")):
                raise ValueError(f"pricing: invalid model schema for {provider}/{api_id}")
            if (not slug_ok(api_id) or SPECIAL_RATE.search(api_id)
                    or model.get("status") not in (None, "active", "stable")):
                continue
            slug = f"{provider}/{api_id}"
            canonical = model.get("canonical_model_id")
            # A different canonical tail can signal a rolling alias or special route.
            # Do not silently use its price for the original release or default route.
            if canonical is not None and (not slug_ok(canonical) or key(canonical) != key(f"{owner}/{api_id}")):
                continue
            try:
                released = day(model.get("release_date"), today, slug)
            except ValueError:
                continue
            modes = model.get("modalities")
            has_text = isinstance(modes, dict) and all(
                isinstance(modes.get(side), list) and "text" in modes[side] for side in ("input", "output")
            )
            options = model.get("reasoning_options")
            efforts = {
                value for option in options if isinstance(option, dict) and option.get("type") == "effort"
                and isinstance(option.get("values"), list) for value in option["values"] if isinstance(value, str)
            } if model.get("reasoning") is True and isinstance(options, list) else set()
            aliases = set(map(key, (api_id, slug, f"{owner}/{api_id}", model["name"])))
            rows.append((aliases, efforts, released, quote(model.get("cost"), slug) if has_text else None))
    return result


def model_price(name, org, earliest_board_date, catalog):
    offers = catalog.get(org, ())
    names = {key(name)}
    dated = DATED.fullmatch(name)
    if dated:
        names.add(f"{key(dated[1])}-{dated[2]}")
    hits = [offer for offer in offers if names & offer[0]]
    effort = EFFORT.fullmatch(name)
    if not hits and effort:
        # Treat supported inference settings as configurations of the same API
        # model, never as aliases for another model, model revision, or setting.
        hits = [offer for offer in offers if key(effort[1]) in offer[0]]
        if len(hits) != 1 or effort[2].lower() not in hits[0][1]:
            return None
    return hits[0][3] if len(hits) == 1 and hits[0][2] <= earliest_board_date else None


def coding_score(coding, webdev):
    if coding is None or webdev is None:
        return None
    return round((coding["percentile"] + webdev["percentile"]) / 2, 2)


def default_cost(price):
    if price is None:
        return None
    # 100 tasks x 10k input + 2k output, USD per million tokens.
    return float(Decimal(str(price["input"])) + Decimal(str(price["output"])) * Decimal("0.2"))


def writing_order(model):
    score = model["writing"]
    return (score is None, -score["rating"] if score else 0, model["id"])


def leaders(models):
    writing = next((m for m in models if m["writing"] is not None), None)
    scored = [m for m in models if m["codingScore"] is not None]
    coding = min(scored, key=lambda m: (-m["codingScore"], m["id"]), default=None)
    value = None
    if coding is not None:
        cutoff = Decimal(str(coding["codingScore"])) - 8
        value = min(
            (m for m in scored if m["defaultCost"] is not None and Decimal(str(m["codingScore"])) >= cutoff),
            key=lambda m: (m["defaultCost"], -m["codingScore"], m["id"]), default=None,
        )
    return {name: m["id"] if m else None for name, m in (("writing", writing), ("coding", coding), ("value", value))}


def assemble(boards, catalog, price_date):
    dates = {axis: boards[axis][0] for axis in AXES}
    models = []
    for name in set().union(*(rows for _, rows in boards.values())):
        hits = {axis: rows[name] for axis, (_, rows) in boards.items() if name in rows}
        publishers = {org for org, _ in hits.values() if org}
        if len(publishers) > 1:
            raise ValueError(f"Arena: conflicting organizations for {name!r}")
        org = next(iter(publishers), "")
        maker = PROVIDERS[org][2] if org in PROVIDERS else (org.replace("-", " ").title() or "Unknown")
        scores = {axis: hits[axis][1] if axis in hits else None for axis in AXES}
        price = model_price(name, org, min(dates[axis] for axis in hits), catalog)
        models.append({"id": name, "name": name, "maker": maker, **scores,
                       "codingScore": coding_score(scores["coding"], scores["webdev"]),
                       "price": price, "defaultCost": default_cost(price)})
    models.sort(key=writing_order)
    return {"version": 1, "dates": {**dates, "pricing": price_date}, "leaders": leaders(models), "models": models}


def fields(value, *names):
    return isinstance(value, dict) and value.keys() == set(names)


def validate(snapshot, today):
    if (not fields(snapshot, "version", "dates", "leaders", "models") or type(snapshot["version"]) is not int
            or snapshot["version"] != 1 or not fields(snapshot["dates"], *DATES)):
        raise ValueError("snapshot: invalid version 1 schema or dates")
    for source, stamp in snapshot["dates"].items():
        day(stamp, today, source)
    models = snapshot["models"]
    if not isinstance(models, list) or not models:
        raise ValueError("snapshot: expected models")
    ids = set()
    for m in models:
        if (not fields(m, "id", "name", "maker", *AXES, "codingScore", "price", "defaultCost")
                or not all(text(m[k]) for k in ("id", "name", "maker"))
                or m["id"] in ids or not any(m[axis] is not None for axis in AXES)):
            raise ValueError("snapshot: invalid models or duplicate ID")
        ids.add(m["id"])
        for axis in AXES:
            s = m[axis]
            if s is not None and (
                not fields(s, "rating", "low", "high", "votes", "percentile")
                or not all(finite(s[k]) for k in ("rating", "low", "high", "percentile"))
                or not 0 < s["low"] <= s["rating"] <= s["high"] or not 0 <= s["percentile"] <= 100
                or type(s["votes"]) is not int or s["votes"] < VOTES
            ):
                raise ValueError(f"snapshot: invalid {axis} scores for {m['id']!r}")
        score, price, cost = (m[k] for k in ("codingScore", "price", "defaultCost"))
        if (score is not None and not finite(score)) or score != coding_score(m["coding"], m["webdev"]):
            raise ValueError(f"snapshot: invalid coding score for {m['id']!r}")
        if price is not None and (not fields(price, "input", "output", "slug") or not slug_ok(price["slug"])
                                  or "/" not in price["slug"] or quote(price, price["slug"]) is None):
            raise ValueError(f"snapshot: invalid price for {m['id']!r}")
        if (cost is not None and not finite(cost)) or cost != default_cost(price):
            raise ValueError(f"snapshot: invalid cost for {m['id']!r}")
    if models != sorted(models, key=writing_order) or snapshot["leaders"] != leaders(models):
        raise ValueError("snapshot: invalid model order or leaders")


def coverage(snapshot):
    models = snapshot["models"]
    return {
        **{axis: {m["id"] for m in models if m[axis] is not None} for axis in AXES},
        "coding join": {m["id"] for m in models if m["codingScore"] is not None},
        "price join": {(m["id"], m["price"]["slug"]) for m in models if m["price"] is not None},
        "coding price join": {(m["id"], m["price"]["slug"]) for m in models
                              if m["codingScore"] is not None and m["price"] is not None},
    }


def guard(current, previous):
    minimums = {"writing": 25, "coding": 25, "webdev": 25, "coding join": 15,
                "price join": 10, "coding price join": 5}
    found = coverage(current)
    for label, floor in minimums.items():
        if len(found[label]) < floor:
            raise ValueError(f"{label}: insufficient coverage ({len(found[label])}/{floor})")
    if previous is not None:
        for source in DATES:
            if current["dates"][source] < previous["dates"][source]:
                raise ValueError(f"{source}: date regressed from {previous['dates'][source]} to {current['dates'][source]}")
        for label, prior in coverage(previous).items():
            retained = len(prior & found[label])
            if retained * 5 < len(prior) * 4:
                raise ValueError(f"{label}: join drift ({retained}/{len(prior)} retained, minimum 80%)")


def collect(base, today):
    raw, _ = fetch(f"{base}/resolve/main/text_style_control/{PARQUET}", "Arena text")
    text_rows = parquet_rows(raw)
    raw, _ = fetch(f"{base}/resolve/main/webdev/{PARQUET}", "Arena WebDev")
    boards = {"writing": board(text_rows, "creative_writing", today), "coding": board(text_rows, "coding", today),
              "webdev": board(parquet_rows(raw), "overall", today)}
    raw, stamp = fetch(PRICES, "Models.dev")
    catalog = catalog_rows(json.loads(raw), today)
    if sum(row[3] is not None for offers in catalog.values() for row in offers) < 50:
        raise ValueError("pricing: insufficient first-party text API prices")
    timestamp = parsedate_to_datetime(stamp) if stamp else None
    if timestamp is not None and timestamp.tzinfo is None:
        raise ValueError("pricing: invalid HTTP date")
    price_date = timestamp.astimezone(timezone.utc).date() if timestamp is not None else today
    return assemble(boards, catalog, day(price_date.isoformat(), today, "pricing"))


def publish(output, current, today):
    validate(current, today)
    previous = prior = None
    if output.exists():
        prior = output.read_bytes()
        previous = json.loads(prior)
        validate(previous, today)
    guard(current, previous)
    body = (json.dumps(current, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n").encode("utf-8")
    if body == prior:
        return False
    temp = None
    try:
        with tempfile.NamedTemporaryFile(dir=output.parent, prefix=f".{output.name}.", delete=False) as handle:
            temp = Path(handle.name)
            handle.write(body)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temp, output)
    finally:
        if temp is not None:
            temp.unlink(missing_ok=True)
    return True


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--arena-base", type=arena_base, default=ARENA, help="HTTPS Arena dataset base URL")
    parser.add_argument("--output", type=Path, default=OUTPUT, help="snapshot path (default: %(default)s)")
    args = parser.parse_args(argv)
    today = datetime.now(timezone.utc).date()
    try:
        snapshot = collect(args.arena_base, today)
        changed = publish(args.output, snapshot, today)
    except (OSError, ValueError) as exc:
        print(f"Refresh failed; snapshot was not replaced: {exc}", file=sys.stderr)
        return 1
    counts = ", ".join(f"{label}: {len(ids)}" for label, ids in coverage(snapshot).items())
    print(f"{'Published' if changed else 'Verified unchanged'} {len(snapshot['models'])} models ({counts})")
    print("Source dates:", json.dumps(snapshot["dates"]))
    print("Leaders:", json.dumps(snapshot["leaders"], ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
