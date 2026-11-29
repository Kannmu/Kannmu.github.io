"""Deterministic weekly samples from public HN and arXiv APIs."""

from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, datetime, time as midnight, timedelta, timezone
from email.utils import parsedate_to_datetime
import gzip
from hashlib import sha256
import http.client
import io
import json
import os
from pathlib import Path
import re
import tempfile
from threading import Lock
import time
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET


START = date(2022, 1, 3)
REFERENCE_START = date(2021, 10, 4)
REFERENCE_END = START
WEEK = timedelta(days=7)
UTC = timezone.utc
HN_API = "https://hn.algolia.com/api/v1/search_by_date"
ARXIV_API = "https://export.arxiv.org/api/query"
HN_STRATA = ((0, 0), (2, 6), (4, 12), (6, 18))  # weekday (Mon=0), hour UTC
HN_PER_STRATUM = 100
ARXIV_SAMPLE = 240
ARXIV_BATCH_WEEKS = 4
ARXIV_PAGE = 1000
ARXIV_NS = {"a": "http://www.w3.org/2005/Atom", "o": "http://a9.com/-/spec/opensearch/1.1/"}
ARXIV_ID = re.compile(r"https?://arxiv\.org/abs/(.+?)v[0-9]+$")
MAX_RESPONSE_BYTES = 24 * 1024 * 1024
USER_AGENT = "KannmuSite-WebSlopIndex/1.0 (+https://github.com/Kannmu/KannmuSite)"


class SourceError(RuntimeError):
    """A failed request or incomplete source response; do not count it as a zero."""


def week_start(day):
    return day - timedelta(days=day.weekday())


def weeks(start, stop):
    while start < stop:
        yield start
        start += WEEK


def batches(days):
    batch = []
    for day in sorted(set(days)):
        if batch and (len(batch) == ARXIV_BATCH_WEEKS or day != batch[-1] + WEEK):
            yield batch
            batch = []
        batch.append(day)
    if batch:
        yield batch


def utc_at(day):
    return datetime.combine(day, midnight(), tzinfo=UTC)


class Pacer:
    def __init__(self, seconds):
        self.seconds = seconds
        self.next = 0
        self.lock = Lock()

    def wait(self):
        with self.lock:
            time.sleep(max(0, self.next - time.monotonic()))
            self.next = time.monotonic() + self.seconds


def retry_delay(error, attempt):
    value = error.headers.get("Retry-After") if isinstance(error, HTTPError) and error.headers else None
    if value:
        try:
            seconds = int(value) if value.isdecimal() else (parsedate_to_datetime(value) - datetime.now(UTC)).total_seconds()
            return max(2 ** attempt, seconds)
        except (ValueError, TypeError, OverflowError):
            pass
    return 2 ** attempt


def fetch(url, decode, label, pacer):
    request = Request(url, headers={"User-Agent": USER_AGENT})
    for attempt in range(4):
        pacer.wait()
        try:
            with urlopen(request, timeout=25) as response:
                if response.status != 200 or not response.geturl().startswith("https://"):
                    raise ValueError("expected a complete HTTPS response")
                payload = response.read(MAX_RESPONSE_BYTES + 1)
            if not 0 < len(payload) <= MAX_RESPONSE_BYTES:
                raise ValueError("empty or oversized response")
            return decode(payload)
        except (URLError, OSError, http.client.HTTPException, ValueError, ET.ParseError) as error:
            permanent = isinstance(error, HTTPError) and error.code < 500 and error.code not in (408, 429)
            delay = retry_delay(error, attempt)
            if permanent or attempt == 3 or delay > 90:
                raise SourceError(f"{label}: {error}") from error
            time.sleep(delay)


def hn_hits(payload, lower, upper):
    data = json.loads(payload)
    if not isinstance(data, dict) or not isinstance(data.get("hits"), list):
        raise ValueError("expected an Algolia hits list")
    hits, total = data["hits"], data.get("nbHits")
    if type(total) is not int or total < 0 or len(hits) != min(total, HN_PER_STRATUM):
        raise ValueError("incomplete Algolia response")
    out = {}
    for hit in hits:
        if not isinstance(hit, dict):
            raise ValueError("invalid Algolia record")
        identifier, timestamp, text = hit.get("objectID"), hit.get("created_at_i"), hit.get("comment_text")
        if not isinstance(identifier, str) or not identifier.isdecimal() or type(timestamp) is not int or not lower <= timestamp < upper:
            raise ValueError("invalid Algolia ID or out-of-window timestamp")
        if text is not None and not isinstance(text, str):
            raise ValueError("invalid Algolia comment text")
        if text and text.strip():
            out[identifier] = text
    return out


class HN:
    def __init__(self):
        self.pacer = Pacer(0.14)

    def sample(self, week):
        texts = {}
        for day, hour in HN_STRATA:
            lower = int((utc_at(week) + timedelta(days=day, hours=hour)).timestamp())
            upper = lower + 3600
            params = {
                "tags": "comment",
                "numericFilters": f"created_at_i>={lower},created_at_i<{upper}",
                "hitsPerPage": HN_PER_STRATUM,
                "attributesToRetrieve": "objectID,created_at_i,comment_text",
                "attributesToHighlight": "",
            }
            url = f"{HN_API}?{urlencode(params)}"
            texts.update(fetch(url, lambda b: hn_hits(b, lower, upper), f"HN {week} stratum {day}/{hour}", self.pacer))
        return sorted(texts.items())


def arxiv_page(payload, lower, upper, offset):
    root = ET.fromstring(payload)
    if root.tag != f"{{{ARXIV_NS['a']}}}feed":
        raise ValueError("expected an arXiv Atom feed")
    total = int(root.findtext("o:totalResults", default="-1", namespaces=ARXIV_NS))
    start = int(root.findtext("o:startIndex", default="-1", namespaces=ARXIV_NS))
    entries = root.findall("a:entry", ARXIV_NS)
    if total < 0 or start != offset or len(entries) != min(ARXIV_PAGE, max(0, total - offset)):
        raise ValueError("incomplete arXiv page")
    rows = []
    for entry in entries:
        text = entry.findtext("a:summary", default="", namespaces=ARXIV_NS).strip()
        url = entry.findtext("a:id", default="", namespaces=ARXIV_NS)
        matched = ARXIV_ID.fullmatch(url)
        stamp = datetime.fromisoformat(entry.findtext("a:published", default="", namespaces=ARXIV_NS).replace("Z", "+00:00"))
        categories = {node.get("term") for node in entry.findall("a:category", ARXIV_NS)}
        if not matched or stamp.utcoffset() != timedelta(0) or not utc_at(lower) <= stamp < utc_at(upper) or "cs.CL" not in categories:
            raise ValueError("invalid arXiv entry or out-of-window submission")
        if text:
            rows.append((week_start(stamp.date()), matched[1], text))
    return total, rows


def arxiv_rank(week, identifier):
    return (sha256(f"web-slop-index/v1/arxiv/{week}/{identifier}".encode("ascii")).digest(), identifier)


class Arxiv:
    def __init__(self):
        self.pacer = Pacer(3.0)

    def sample(self, days):
        lower, upper = days[0], days[-1] + WEEK
        last_minute = utc_at(upper) - timedelta(minutes=1)
        search = f"cat:cs.CL AND submittedDate:[{utc_at(lower):%Y%m%d%H%M} TO {last_minute:%Y%m%d%H%M}]"
        by_week = defaultdict(dict)
        totals = set()
        offset = 0
        while True:
            params = {
                "search_query": search,
                "max_results": ARXIV_PAGE,
                "start": offset,
                "sortBy": "submittedDate",
                "sortOrder": "ascending",
            }
            url = f"{ARXIV_API}?{urlencode(params, quote_via=quote)}"
            total, rows = fetch(url, lambda b: arxiv_page(b, lower, upper, offset), f"arXiv {lower}/{upper} offset {offset}", self.pacer)
            totals.add(total)
            for day, identifier, text in rows:
                if identifier in by_week[day]:
                    raise SourceError(f"arXiv {lower}/{upper}: duplicate paper across Atom results")
                by_week[day][identifier] = text
            offset += ARXIV_PAGE
            if offset >= total:
                break
        if len(totals) != 1:
            raise SourceError(f"arXiv {lower}/{upper}: changing pagination totals")
        return {
            day: sorted(by_week[day].items(), key=lambda row: arxiv_rank(day, row[0]))[:ARXIV_SAMPLE]
            for day in days
        }


def atomic_bytes(path, payload):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, prefix=f".{path.name}.", delete=False) as handle:
        temporary = Path(handle.name)
    try:
        temporary.write_bytes(payload)
        os.replace(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)


def gzip_bytes(payload):
    data = io.BytesIO()
    with gzip.GzipFile(filename="", fileobj=data, mode="wb", mtime=0) as handle:
        handle.write(payload)
    return data.getvalue()


def cache_path(directory, source, week):
    return directory / f"{source}-{week}.json.gz"


def report(message):
    print(message, flush=True)


def collect(source, dates, cache=None, progress=report):
    """Return complete sample responses and failures, optionally reusing a local cache."""
    observed, failures = {}, {}
    days = []
    for day in sorted(set(dates)):
        if cache is not None and (path := cache_path(cache, source, day)).is_file():
            rows = json.loads(gzip.decompress(path.read_bytes()))
            if (not isinstance(rows, list) or not rows or
                    any(not isinstance(row, list) or len(row) != 2 or
                        any(not isinstance(v, str) or not v.strip() for v in row) for row in rows) or
                    len({row[0] for row in rows}) != len(rows)):
                raise ValueError(f"invalid cached sample: {path}")
            observed[day] = rows
        else:
            days.append(day)

    def save(day, rows):
        if not rows:
            failures[day] = "source returned no usable texts"
            progress(f"{source} {day}: {failures[day]}")
            return
        if cache is not None:
            data = json.dumps(rows, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
            atomic_bytes(cache_path(cache, source, day), gzip_bytes(data))
        observed[day] = rows

    def failed(day, error):
        failures[day] = str(error)
        progress(f"{source} {day}: {error}")

    if source == "hn":
        api = HN()
        with ThreadPoolExecutor(max_workers=5) as pool:
            pending = {pool.submit(api.sample, day): day for day in days}
            for step, future in enumerate(as_completed(pending), start=1):
                day = pending[future]
                try:
                    save(day, future.result())
                except SourceError as error:
                    failed(day, error)
                if step % 20 == 0 or step == len(days):
                    progress(f"{source}: sampled {step}/{len(days)} requested weeks")
    elif source == "arxiv":
        api = Arxiv()
        pending = list(batches(days))
        for batch in pending:
            # If a large range cannot be paginated, fall back to individual weeks.
            try:
                sampled = api.sample(batch)
            except SourceError as error:
                if len(batch) == 1:
                    failed(batch[0], error)
                    continue
                progress(f"arxiv {batch[0]}/{batch[-1]}: {error}; retrying by week")
                sampled = {}
                for day in batch:
                    try:
                        sampled.update(api.sample([day]))
                    except SourceError as week_error:
                        failed(day, week_error)
            for day, rows in sampled.items():
                save(day, rows)
            progress(f"{source}: sampled through {batch[-1]}")
    else:
        raise ValueError(f"unknown sample source: {source}")
    return observed, failures
