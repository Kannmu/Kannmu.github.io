#!/usr/bin/env python3
"""Refresh the AI OSS Reality Check snapshot, or validate it offline."""

import argparse
from datetime import datetime, timedelta, timezone
import json
import logging
import os
from pathlib import Path
import tempfile

from snapshot import (CATEGORIES, ISSUE_DAYS, InvalidSnapshot, package_name, package_url,
                      rating, refuse_publication, repo_id, sort_projects, strict_date,
                      summarize, update_history, validate, week_start)
from upstream import (Client, OSS_LICENSES, SourceError, TOPICS, classify, collect_issues,
                      exact_repos, github_repo, public_oss, registry_owns, topic_repos,
                      trending_repos, weekly_downloads)

HERE = Path(__file__).resolve().parent
SEED_PATH = HERE / "seed.json"
SNAPSHOT_PATH = HERE.parents[2] / "docs" / "_data" / "ai_oss.json"
DISCOVERY_LIMIT = 5
TRENDING_LOOKUPS = 12


def read_json(path):
    def invalid_constant(value):
        raise ValueError(f"invalid JSON constant {value}")

    with path.open(encoding="utf-8") as file:
        return json.load(file, parse_constant=invalid_constant)


def read_seeds(path):
    data = read_json(path)
    if not isinstance(data, list) or not 1 <= len(data) <= 18:
        raise ValueError("seed.json must contain 1 to 18 curated repositories")
    repos, packages, seeds = set(), set(), []
    for seed in data:
        if not isinstance(seed, dict) or not {"repo", "category", "registry", "package"} <= seed.keys():
            raise ValueError("invalid seed entry")
        slug = repo_id(seed["repo"])
        registry, name = seed["registry"], package_name(seed["registry"], seed["package"])
        if (not slug or slug in repos or seed["category"] not in tuple(CATEGORIES)
                or not name or (registry, name) in packages):
            raise ValueError(f"invalid or duplicate seed: {seed['repo']}")
        license_hint = seed.get("license")
        if license_hint is not None and (not isinstance(license_hint, str) or license_hint not in OSS_LICENSES):
            raise ValueError(f"invalid seed license: {seed['repo']}")
        repos.add(slug)
        packages.add((registry, name))
        seeds.append((seed["repo"], seed["category"], (registry, name), license_hint))
    return seeds


def read_previous(path):
    try:
        snapshot = read_json(path)
    except FileNotFoundError:
        return None
    validate(snapshot)
    return snapshot


def select_repositories(client, seeds, previous):
    selected = []
    ids, github_ids, looked_up = set(), set(), set()

    def look_up(slugs):
        looked_up.update(slug.lower() for slug in slugs)
        for index, slug in enumerate(slugs):
            try:
                yield slug, github_repo(client, slug)
            except SourceError as error:
                if error.status in (403, 429):
                    logging.warning("GitHub core throttled; trying exact repository search: %s", error)
                    try:
                        yield from exact_repos(client, slugs[index:])
                    except SourceError as search_error:
                        logging.warning("Repository search unavailable: %s", search_error)
                    return
                logging.warning("Repository unavailable: %s", error)

    def add(repo, source, category=None, package=None, seed_license=None):
        if not public_oss(repo, seed_license):
            return False
        ident = repo["full_name"].lower()
        category = category or classify(repo)
        if not category or ident in ids or repo["id"] in github_ids:
            return False
        ids.add(ident)
        github_ids.add(repo["id"])
        selected.append((repo, source, category, package))
        return True

    seed_lookup = {slug.lower(): (category, package, license_hint) for slug, category, package, license_hint in seeds}
    for slug, repo in look_up([seed[0] for seed in seeds]):
        category, package, license_hint = seed_lookup[slug.lower()]
        if not isinstance(repo, dict) or repo_id(repo.get("full_name")) != slug.lower():
            license_hint = None
        if not add(repo, "seed", category, package, license_hint):
            logging.warning("Seed did not qualify as an active public OSS repository: %s", slug)
    found_seeds = len(selected)
    limit = found_seeds + DISCOVERY_LIMIT

    try:
        trending = trending_repos(client)
    except SourceError as error:
        logging.warning("Trending unavailable, falling back to GitHub topics: %s", error)
        trending = []
    trend_candidates = [slug for slug in trending if slug.lower() not in looked_up][:TRENDING_LOOKUPS]
    for _, repo in look_up(trend_candidates):
        add(repo, "trending")
        if len(selected) >= limit:
            break

    if len(selected) < limit:
        topic_lists = []
        for topic, category in TOPICS:
            try:
                topic_lists.append((topic_repos(client, topic), category))
            except SourceError as error:
                logging.warning("Topic %s unavailable: %s", topic, error)
        for rank in range(6):
            for repos, category in topic_lists:
                if len(selected) >= limit:
                    break
                if rank < len(repos) and isinstance(repos[rank], dict):
                    repo = repos[rank]
                    if repo_id(repo.get("full_name")):
                        looked_up.add(repo["full_name"].lower())
                    add(repo, "topic", classify(repo, category))
            if len(selected) >= limit:
                break

    # Keep already-discovered rows in spare slots during a partial discovery outage.
    if previous and len(selected) < limit:
        spares = {old["id"]: old for old in previous["projects"]
                  if old["source"] != "seed" and old["id"] not in ids and old["id"] not in looked_up}
        for slug, repo in look_up([old["name"] for old in spares.values()]):
            old = spares[slug.lower()]
            add(repo, old["source"], old["category"])
            if len(selected) >= limit:
                break
    return selected, found_seeds


def download_candidates(repo, explicit):
    if explicit is not None:
        return [explicit]
    # A matching basename is only a candidate. Registry metadata must link back to this repo.
    order = ("npm", "pypi") if repo.get("language") in ("TypeScript", "JavaScript") else ("pypi", "npm")
    result = []
    for registry in order:
        name = package_name(registry, repo["name"].lower())
        if name:
            result.append((registry, name))
    return result


def download_data(client, repo, explicit, as_of, claimed):
    ident = repo["full_name"].lower()
    uncertain = False
    for registry, name in download_candidates(repo, explicit):
        if (registry, name) in claimed:
            continue
        try:
            if not registry_owns(client, ident, registry, name):
                continue
        except SourceError as error:
            uncertain = True
            logging.warning("Package ownership unavailable for %s: %s", ident, error)
            continue
        claimed.add((registry, name))
        package = {"registry": registry, "name": name, "url": package_url(registry, name),
                   "weekStart": None, "weekEnd": None}
        try:
            downloads, package["weekStart"], package["weekEnd"] = weekly_downloads(client, registry, name, as_of)
        except SourceError as error:
            logging.warning("Downloads unavailable for %s: %s", ident, error)
            return None, package, "unavailable"
        return downloads, package, "available"
    if explicit and not uncertain:
        logging.warning("Seed package ownership could not be confirmed: %s (%s %s)", ident, *explicit)
    return None, None, "unavailable" if uncertain else "unmapped"


def build_snapshot(client, seeds, previous, as_of):
    repositories, found_seeds = select_repositories(client, seeds, previous)
    old_projects = previous["projects"] if previous else []
    by_id = {project["id"]: project for project in old_projects}
    by_github_id = {project["githubId"]: project for project in old_projects if "githubId" in project}
    week = week_start(as_of)
    first_day = as_of - timedelta(days=ISSUE_DAYS - 1)
    projects, claimed = [], set()
    for repo, source, category, explicit in repositories:
        name, stars = repo["full_name"], repo["stargazers_count"]
        ident = name.lower()
        previous_row = by_github_id.get(repo["id"]) or by_id.get(ident, {})
        previous_history = previous_row.get("history", []) if previous_row.get("githubId", repo["id"]) == repo["id"] else []
        downloads, package, status = download_data(client, repo, explicit, as_of, claimed)
        score, signal = rating(stars, downloads)
        history, change = update_history(previous_history, week, stars, downloads)
        projects.append({
            "id": ident, "githubId": repo["id"], "name": name, "url": repo["html_url"],
            "category": category, "source": source, "stars": stars, "weeklyDownloads": downloads,
            "gapScore": score, "signal": signal, "starChange": change, "package": package,
            "downloadStatus": status, "issues": None, "history": history,
        })
    sort_projects(projects)
    snapshot = {"schemaVersion": 1, "asOf": as_of.isoformat(), "week": week.isoformat(),
                "issueWindowDays": ISSUE_DAYS, "summary": summarize(projects), "projects": projects}
    reason = refuse_publication(snapshot, previous, len(seeds), found_seeds)
    if reason:
        raise SourceError(reason)
    # Run issues last so an issue outage cannot use up the downloads request budget.
    projects_by_id = {p["githubId"]: p for p in projects}
    for repo, _, _, _ in repositories:
        projects_by_id[repo["id"]]["issues"] = collect_issues(client, repo, first_day, as_of)
    return snapshot


def replace_snapshot(path, snapshot):
    validate(snapshot)
    encoded = json.dumps(snapshot, ensure_ascii=True, allow_nan=False, indent=2) + "\n"
    try:
        if path.read_bytes() == encoded.encode("utf-8"):
            return False
    except FileNotFoundError:
        pass
    temp_path = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", newline="\n", dir=HERE,
                                         prefix=".ai-oss-", suffix=".tmp", delete=False) as temp:
            temp_path = Path(temp.name)
            temp.write(encoded)
        os.replace(temp_path, path)
        return True
    finally:
        if temp_path is not None:
            temp_path.unlink(missing_ok=True)


def refresh(*, path=SNAPSHOT_PATH, seeds=SEED_PATH, client=None, as_of=None):
    previous = read_previous(path)
    as_of = as_of or datetime.now(timezone.utc).date()
    if previous and strict_date(previous["asOf"]) > as_of:
        raise SourceError("system UTC date is older than the current snapshot")
    client = client or Client(os.environ.get("GH_TOKEN"))
    snapshot = build_snapshot(client, read_seeds(seeds), previous, as_of)
    changed = replace_snapshot(path, snapshot)
    return snapshot, changed


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="verify the current snapshot without network or writes")
    args = parser.parse_args(argv)
    logging.basicConfig(format="%(levelname)s: %(message)s", level=logging.INFO)
    try:
        if args.check:
            snapshot = read_previous(SNAPSHOT_PATH)
            if snapshot is None:
                raise InvalidSnapshot("snapshot is absent")
            action = "Validated"
        else:
            snapshot, changed = refresh()
            action = "Refreshed" if changed else "Unchanged"
    except (OSError, ValueError, SourceError) as error:
        logging.error("%s: %s", "Validation failed" if args.check else "Snapshot not replaced", error)
        return 1
    summary = snapshot["summary"]
    print(f"{action} {snapshot['asOf']} snapshot: {summary['tracked']} projects, {summary['scored']} scored")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
