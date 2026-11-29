"""Bounded requests and parsers for the live GitHub and registry sources."""

from datetime import date, timedelta
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
import json
import logging
import re
import time
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from snapshot import CATEGORIES, issue_result, natural, package_name, repo_id, strict_date

GITHUB = "https://api.github.com"
TRENDING = "https://github.com/trending"
PYPI = "https://pypi.org"
PYPI_STATS = "https://pypistats.org"
NPM = "https://registry.npmjs.org"
NPM_STATS = "https://api.npmjs.org"
BODY_LIMIT = 8 * 1024 * 1024
OSS_LICENSES = {
    "0BSD", "AGPL-3.0", "AGPL-3.0-only", "AGPL-3.0-or-later", "Apache-2.0",
    "Artistic-2.0", "BSD-2-Clause", "BSD-3-Clause", "BSL-1.0", "ECL-2.0", "EPL-1.0",
    "EPL-2.0", "GPL-2.0", "GPL-2.0-only", "GPL-2.0-or-later", "GPL-3.0", "GPL-3.0-only",
    "GPL-3.0-or-later", "ISC", "LGPL-2.1", "LGPL-2.1-only", "LGPL-2.1-or-later", "LGPL-3.0",
    "LGPL-3.0-only", "LGPL-3.0-or-later", "MIT", "MPL-2.0", "MS-PL", "PostgreSQL",
    "Python-2.0", "Unlicense", "UPL-1.0", "Zlib",
}
TOPICS = (("ai-agents", "agents"), ("rag", "rag"), ("mcp", "mcp"), ("ai", "infra"))
CATEGORY_HINTS = {
    "mcp": re.compile(r"\b(?:mcp|model[ -]context[ -]protocol)\b", re.I),
    "rag": re.compile(r"\b(?:rag|retrieval[ -]augmented[ -]generation|vector[ -]database|vector[ -]search)\b", re.I),
    "agents": re.compile(r"\b(?:agentic|ai[ -]agents?|llm[ -]agents?|agents?|multi[ -]agent|ag[ -]ui)\b", re.I),
    "infra": re.compile(r"\b(?:artificial[ -]intelligence|generative[ -]ai|ai|llms?|large[ -]language[ -]models?|machine[ -]learning|inference)\b", re.I),
}


class SourceError(RuntimeError):
    def __init__(self, message, status=None):
        super().__init__(message)
        self.status = status


class SameOriginRedirect(HTTPRedirectHandler):
    max_redirections = 2
    max_repeats = 1

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        old, new = urlsplit(req.full_url), urlsplit(newurl)
        if new.scheme != "https" or old.netloc != new.netloc:
            raise HTTPError(req.full_url, code, "cross-origin redirect refused", headers, fp)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


class Client:
    def __init__(self, token=None, max_requests=145, max_seconds=150, timeout=7):
        self.token = token
        self.max_requests = max_requests
        self.timeout = timeout
        self.deadline = time.monotonic() + max_seconds
        self.requests = 0
        self.opener = build_opener(SameOriginRedirect())
        self.last_request = {}
        self.blocked_until = {}

    def _rate_limit(self, key, headers, status):
        now = time.time()
        until = now
        delay = headers.get("Retry-After", "")
        if delay:
            try:
                until = now + int(delay)
            except ValueError:
                try:
                    until = parsedate_to_datetime(delay).timestamp()
                except (TypeError, ValueError, OverflowError):
                    pass
        if headers.get("X-RateLimit-Remaining") == "0":
            try:
                until = max(until, int(headers.get("X-RateLimit-Reset", "")))
            except ValueError:
                until = max(until, now + 60)
        if status == 429 or (status == 403 and key.startswith(f"{GITHUB}:")):
            until = max(now + 1, until) if until > now else now + 60
        if until > now:
            self.blocked_until[key] = until

    def get(self, origin, path, params=None, *, text=False):
        url = origin + path + ("?" + urlencode(params) if params else "")
        key = f"{origin}:{'search' if path.startswith('/search/') else 'core'}" if origin == GITHUB else origin
        if self.blocked_until.get(key, 0) > time.time():
            raise SourceError(f"{origin}{path}: temporarily rate-limited", 429)
        if self.requests >= self.max_requests or time.monotonic() >= self.deadline:
            raise SourceError("request budget exhausted")
        interval = 3.0 if origin == PYPI_STATS else 0.25
        wait = self.last_request.get(origin, 0) + interval - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        self.last_request[origin] = time.monotonic()
        self.requests += 1
        headers = {"User-Agent": "AI-OSS-Reality-Check/1.0", "Accept": "text/html" if text else "application/json"}
        if origin == GITHUB:
            headers["Accept"] = "application/vnd.github+json"
            if self.token:
                headers["Authorization"] = f"Bearer {self.token}"
        deadline = min(self.deadline, time.monotonic() + self.timeout)
        try:
            with self.opener.open(Request(url, headers=headers), timeout=self.timeout) as response:
                response_headers = response.headers
                self._rate_limit(key, response_headers, response.status)
                body = bytearray()
                while True:
                    if time.monotonic() > deadline:
                        raise SourceError(f"{origin}{path}: response timed out")
                    chunk = response.read1(65536)
                    if not chunk:
                        break
                    body.extend(chunk)
                    if len(body) > BODY_LIMIT:
                        raise SourceError(f"{origin}{path}: oversized response")
            return (body.decode("utf-8") if text else json.loads(body), response_headers)
        except HTTPError as error:
            self._rate_limit(key, error.headers, error.code)
            error.close()
            raise SourceError(f"{origin}{path}: HTTP {error.code}", error.code) from error
        except (URLError, OSError, UnicodeError, ValueError) as error:
            raise SourceError(f"{origin}{path}: {error}") from error


class TrendingParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_row = False
        self.in_heading = False
        self.repositories = []
        self.seen = set()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "article":
            self.in_row = "Box-row" in (attrs.get("class") or "").split()
        elif self.in_row and tag == "h2":
            self.in_heading = True
        elif self.in_heading and tag == "a":
            href = attrs.get("href") or ""
            if href.startswith("/") and repo_id(href[1:]) and href[1:].lower() not in self.seen:
                self.repositories.append(href[1:])
                self.seen.add(href[1:].lower())

    def handle_endtag(self, tag):
        if tag == "h2":
            self.in_heading = False
        elif tag == "article":
            self.in_row = self.in_heading = False


def trending_repos(client):
    page, _ = client.get("https://github.com", "/trending", {"since": "weekly"}, text=True)
    parser = TrendingParser()
    parser.feed(page)
    parser.close()
    if not parser.repositories:
        raise SourceError(f"{TRENDING}: no repository rows parsed")
    return parser.repositories


def topic_repos(client, topic):
    response, _ = client.get(GITHUB, "/search/repositories", {
        "q": f"topic:{topic} is:public archived:false fork:false stars:>=100",
        "sort": "stars", "order": "desc", "per_page": 6,
    })
    if not isinstance(response, dict) or response.get("incomplete_results") is not False or not isinstance(response.get("items"), list):
        raise SourceError(f"GitHub topic {topic}: incomplete or invalid data")
    return response["items"][:6]


def github_repo(client, slug):
    data, _ = client.get(GITHUB, f"/repos/{quote(slug, safe='/')}")
    return data


def exact_repos(client, slugs):
    """Use the separately limited GitHub search API if core lookups are throttled."""
    batch = []
    for slug in slugs:
        term = f"repo:{slug}"
        if batch and (len(batch) == 5 or sum(map(len, batch)) + len(batch) + len(term) > 238):
            yield from search_batch(client, batch)
            batch = []
        batch.append(term)
    if batch:
        yield from search_batch(client, batch)


def search_batch(client, terms):
    slugs = [term.removeprefix("repo:") for term in terms]
    response, _ = client.get(GITHUB, "/search/repositories", {
        "q": " ".join([*terms, "is:public"]), "per_page": len(terms),
    })
    if not isinstance(response, dict) or response.get("incomplete_results") is not False or not isinstance(response.get("items"), list):
        raise SourceError("GitHub exact repository search: incomplete or invalid data")
    repos = {repo_id(item.get("full_name")): item for item in response["items"] if isinstance(item, dict)}
    for slug in slugs:
        yield slug, repos.get(slug.lower())


def public_oss(repo, seed_license=None):
    if not isinstance(repo, dict) or not repo_id(repo.get("full_name")):
        return False
    owner, name = repo["full_name"].split("/")
    license_info, owner_info = repo.get("license"), repo.get("owner")
    spdx = license_info.get("spdx_id") if isinstance(license_info, dict) else None
    licensed = isinstance(spdx, str) and (spdx in OSS_LICENSES or (spdx == "NOASSERTION" and seed_license in OSS_LICENSES))
    return (licensed and isinstance(owner_info, dict) and owner_info.get("login") == owner and repo.get("name") == name
            and repo.get("html_url") == f"https://github.com/{repo['full_name']}"
            and all(repo.get(flag) is False for flag in ("private", "fork", "archived", "disabled"))
            and natural(repo.get("id")) and repo["id"] > 0 and natural(repo.get("stargazers_count")))


def classify(repo, fallback=None):
    topics = repo.get("topics")
    text = " ".join(str(piece or "") for piece in (repo.get("name"), repo.get("description")))
    if isinstance(topics, list):
        text += " " + " ".join(topic for topic in topics if isinstance(topic, str))
    for category, pattern in CATEGORY_HINTS.items():
        if pattern.search(text):
            return category
    return fallback if fallback in CATEGORIES else None


def linked_repo(url):
    """Read only repository identity from common GitHub Git/HTTP metadata URLs."""
    if not isinstance(url, str):
        return None
    url = url.strip().removeprefix("git+")
    if url.startswith("git@github.com:"):
        url = "ssh://git@github.com/" + url.removeprefix("git@github.com:")
    try:
        origin = urlsplit(url)
    except ValueError:
        return None
    if (origin.scheme not in {"https", "http", "git", "ssh"}
            or origin.netloc.lower() not in ({"git@github.com", "github.com"} if origin.scheme == "ssh" else {"github.com"})):
        return None
    parts = origin.path.split("/")
    if len(parts) < 3 or parts[0] or not parts[1] or not parts[2]:
        return None
    return repo_id(f"{parts[1]}/{parts[2].removesuffix('.git')}")


def pypi_repository(info):
    urls = info.get("project_urls")
    if not isinstance(urls, dict):
        urls = {}
    source_labels = {"repository", "repo", "source", "source code", "code", "github", "github repo", "github repository", "github source"}
    source_urls = [url for label, url in urls.items() if re.sub(r"[^a-z]+", " ", label.lower()).strip() in source_labels]
    if source_urls:
        return {repo for url in source_urls if (repo := linked_repo(url))}
    home_urls = [info.get("home_page")] + [url for label, url in urls.items() if label.lower() == "homepage"]
    return {repo for url in home_urls if (repo := linked_repo(url))}


def registry_owns(client, ident, registry, name):
    try:
        if registry == "pypi":
            data, _ = client.get(PYPI, f"/pypi/{quote(name)}/json")
            info = data.get("info") if isinstance(data, dict) else None
            if not isinstance(info, dict) or package_name(registry, info.get("name")) != name:
                raise SourceError(f"PyPI {name}: invalid package metadata")
            return pypi_repository(info) == {ident}
        data, _ = client.get(NPM, f"/{quote(name, safe='@')}/latest")
        if not isinstance(data, dict) or data.get("name") != name:
            raise SourceError(f"npm {name}: invalid package metadata")
        repository = data.get("repository")
        if isinstance(repository, dict):
            repository = repository.get("url")
        return linked_repo(repository) == ident
    except SourceError as error:
        if error.status == 404:
            return False
        raise


def weekly_downloads(client, registry, name, as_of):
    if registry == "pypi":
        response, _ = client.get(PYPI_STATS, f"/api/packages/{quote(name)}/recent")
        data = response.get("data") if isinstance(response, dict) else None
        if (not isinstance(data, dict) or not natural(data.get("last_week"))
                or response.get("type") != "recent_downloads" or package_name(registry, response.get("package")) != name):
            raise SourceError(f"pypistats {name}: invalid recent downloads")
        return data["last_week"], None, None
    response, _ = client.get(NPM_STATS, f"/downloads/point/last-week/{quote(name, safe='@')}")
    if not isinstance(response, dict) or response.get("package") != name or not natural(response.get("downloads")):
        raise SourceError(f"npm {name}: invalid last-week downloads")
    start, end = strict_date(response.get("start")), strict_date(response.get("end"))
    if start is None or end is None or (end - start).days != 6 or not 0 <= (as_of - end).days <= 7:
        raise SourceError(f"npm {name}: invalid or stale last-week dates")
    return response["downloads"], start.isoformat(), end.isoformat()


def issue_counts_from_search(client, slug, first_day, as_of):
    query = f"repo:{slug} is:issue created:{first_day.isoformat()}..{as_of.isoformat()}"
    counts = []
    for qualifier in ("", " is:closed"):
        data, _ = client.get(GITHUB, "/search/issues", {"q": query + qualifier, "per_page": 1})
        if not isinstance(data, dict) or data.get("incomplete_results") is not False or not natural(data.get("total_count")):
            raise SourceError(f"{slug}: incomplete issue search results")
        counts.append(data["total_count"])
    if counts[1] > counts[0]:
        raise SourceError(f"{slug}: inconsistent issue search counts")
    return counts


def paged_issue_counts(client, slug, first_day, as_of):
    # GitHub's `since` is an update filter, so still check creation dates explicitly.
    since = (first_day - timedelta(days=1)).isoformat() + "T23:59:59Z"
    opened = closed = 0
    seen = set()
    previous_day = date.max
    for page in (1, 2):
        data, headers = client.get(GITHUB, f"/repos/{quote(slug, safe='/')}/issues", {
            "state": "all", "sort": "created", "direction": "desc", "since": since, "per_page": 100, "page": page,
        })
        if not isinstance(data, list) or len(data) > 100:
            raise SourceError(f"{slug}: invalid issue page")
        for item in data:
            created = item.get("created_at") if isinstance(item, dict) else None
            match = re.fullmatch(r"(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}:\d{2}Z", created) if isinstance(created, str) else None
            day = strict_date(match[1]) if match else None
            if day is None or day > previous_day or not natural(item.get("number")) or item["number"] in seen:
                raise SourceError(f"{slug}: invalid issue pagination")
            previous_day = day
            seen.add(item["number"])
            if day < first_day:
                return opened, closed
            if day > as_of or "pull_request" in item:
                continue
            if item.get("state") not in ("open", "closed"):
                raise SourceError(f"{slug}: invalid issue state")
            opened += 1
            closed += item["state"] == "closed"
        if not re.search(r'rel="next"', headers.get("Link", "")):
            return opened, closed
    return issue_counts_from_search(client, slug, first_day, as_of)


def collect_issues(client, repo, first_day, as_of):
    if repo.get("has_issues") is False:
        return issue_result("disabled")
    if repo.get("has_issues") is not True:
        return issue_result("unavailable")
    slug = repo["full_name"]
    try:
        opened, closed = paged_issue_counts(client, slug, first_day, as_of)
    except SourceError as error:
        if error.status not in (403, 429) or "/search/issues" in str(error):
            logging.warning("Issues unavailable: %s", error)
            return issue_result("unavailable")
        try:
            opened, closed = issue_counts_from_search(client, slug, first_day, as_of)
        except SourceError as search_error:
            logging.warning("Issues unavailable for %s: %s", slug, search_error)
            return issue_result("unavailable")
    return issue_result("available" if opened else "empty", opened, closed)
