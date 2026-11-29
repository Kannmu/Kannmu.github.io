"""Snapshot schema and publication rules for AI OSS Reality Check."""

from datetime import date, timedelta
import re

ISSUE_DAYS = 90
CATEGORIES = {"agents", "rag", "mcp", "infra"}
SOURCES = {"seed", "trending", "topic"}
REGISTRIES = {"pypi", "npm"}
REPO = re.compile(r"[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9_.-]{1,100}", re.ASCII)
PYPI_NAME = re.compile(r"[a-z0-9](?:[a-z0-9-]*[a-z0-9])?", re.ASCII)
NPM_NAME = re.compile(r"(?:@[a-z0-9][a-z0-9_.-]*/)?[a-z0-9][a-z0-9_.-]*", re.ASCII)


class InvalidSnapshot(ValueError):
    pass


def require(condition, context):
    if not condition:
        raise InvalidSnapshot(context)


def fields(value, names, path):
    require(isinstance(value, dict) and set(names.split()) <= value.keys(),
            f"{path}: missing required fields ({names})")


def repo_id(name):
    if isinstance(name, str) and REPO.fullmatch(name) and name.rsplit("/", 1)[1] not in {".", ".."}:
        return name.lower()
    return None


def package_name(registry, name):
    if not isinstance(name, str) or len(name) > 214:
        return None
    if registry == "pypi":
        candidate = re.sub(r"[-_.]+", "-", name.lower())
        return candidate if PYPI_NAME.fullmatch(candidate) else None
    if registry == "npm" and NPM_NAME.fullmatch(name):
        return name
    return None


def package_url(registry, name):
    return (f"https://pypi.org/project/{name}/" if registry == "pypi"
            else f"https://www.npmjs.com/package/{name}")


def natural(value):
    return type(value) is int and value >= 0


def number_matches(value, expected):
    return value is None if expected is None else type(value) in (int, float) and value == expected


def strict_date(value):
    # fromisoformat also accepts compact and ISO week dates in recent Python versions.
    try:
        parsed = date.fromisoformat(value)
    except (TypeError, ValueError):
        return None
    return parsed if parsed.isoformat() == value else None


def week_start(day):
    return day - timedelta(days=day.weekday())


def rating(stars, downloads):
    if downloads is None or stars + downloads == 0:
        return None, "unscored"
    score = round(100 * stars / (stars + downloads), 1)
    return score, "usage" if score <= 25 else "stars" if score >= 75 else "balanced"


def issue_result(status, opened=None, closed=None):
    return {"opened": opened, "closed": closed,
            "rate": round(100 * closed / opened, 1) if status == "available" else None,
            "status": status}


def summarize(projects):
    return {"tracked": len(projects),
            "scored": sum(p["gapScore"] is not None for p in projects),
            "usageLed": sum(p["signal"] == "usage" for p in projects),
            "starLed": sum(p["signal"] == "stars" for p in projects)}


def sort_projects(projects):
    projects.sort(key=lambda p: (p["gapScore"] is None, -(p["gapScore"] or 0), p["id"]))


def update_history(previous, week, stars, downloads):
    history = [point for point in previous if point["week"] < week.isoformat()]
    prior_week = (week - timedelta(weeks=1)).isoformat()
    change = stars - history[-1]["stars"] if history and history[-1]["week"] == prior_week else None
    history.append({"week": week.isoformat(), "stars": stars, "weeklyDownloads": downloads})
    return history[-26:], change


def validate_download(project, as_of, prefix):
    downloads = project["weeklyDownloads"]
    status, package = project["downloadStatus"], project["package"]
    if status == "available":
        require(natural(downloads) and package is not None, f"{prefix}: available download data missing")
    else:
        require(status in ("unmapped", "unavailable") and downloads is None,
                f"{prefix}: inconsistent download status")
    if status == "unmapped":
        require(package is None, f"{prefix}: unmapped download has a package")
    if package is None:
        return None
    fields(package, "registry name url weekStart weekEnd", f"{prefix}.package")
    registry, name = package["registry"], package["name"]
    require(registry in ("pypi", "npm") and name is not None and package_name(registry, name) == name,
            f"{prefix}: invalid package name or registry")
    require(package["url"] == package_url(registry, name), f"{prefix}: invalid package URL")
    start, end = package["weekStart"], package["weekEnd"]
    if start is not None or end is not None:
        start, end = strict_date(start), strict_date(end)
        require(status == "available" and start is not None and end is not None
                and (end - start).days == 6 and end <= as_of, f"{prefix}: invalid package dates")
    elif status == "available" and registry == "npm":
        raise InvalidSnapshot(f"{prefix}: measured npm package is missing dates")
    return registry, name


def validate_issues(issues, prefix):
    fields(issues, "opened closed rate status", f"{prefix}.issues")
    opened, closed, rate, status = (issues[key] for key in ("opened", "closed", "rate", "status"))
    if status == "available":
        require(natural(opened) and opened > 0 and natural(closed) and closed <= opened,
                f"{prefix}: invalid issue counts")
        require(number_matches(rate, issue_result(status, opened, closed)["rate"]),
                f"{prefix}: invalid issue rate")
    elif status == "empty":
        require(natural(opened) and natural(closed) and opened == closed == 0 and rate is None,
                f"{prefix}: empty issue sample must have zero counts and null rate")
    else:
        require(status in ("disabled", "unavailable") and opened is closed is rate is None,
                f"{prefix}: invalid issue status or values")


def validate_history(project, week, prefix):
    history = project["history"]
    require(isinstance(history, list) and bool(history), f"{prefix}: missing history")
    last = None
    for point in history:
        fields(point, "week stars weeklyDownloads", f"{prefix}.history[]")
        point_week = strict_date(point["week"])
        require(point_week is not None and point_week == week_start(point_week) and point_week <= week
                and (last is None or point_week > last), f"{prefix}: unordered or invalid history weeks")
        require(natural(point["stars"]) and (point["weeklyDownloads"] is None or natural(point["weeklyDownloads"])),
                f"{prefix}: invalid history counts")
        last = point_week
    latest = history[-1]
    require(last == week and latest["stars"] == project["stars"]
            and latest["weeklyDownloads"] == project["weeklyDownloads"], f"{prefix}: history head does not match project")
    adjacent = len(history) > 1 and (week - strict_date(history[-2]["week"])).days == 7
    expected = project["stars"] - history[-2]["stars"] if adjacent else None
    change = project["starChange"]
    require(change == expected and (change is None or type(change) is int), f"{prefix}: invalid adjacent-week star change")


def validate(snapshot):
    fields(snapshot, "schemaVersion asOf week issueWindowDays summary projects", "snapshot")
    require(type(snapshot["schemaVersion"]) is int and snapshot["schemaVersion"] == 1, "unsupported schemaVersion")
    require(type(snapshot["issueWindowDays"]) is int and snapshot["issueWindowDays"] == ISSUE_DAYS,
            "issueWindowDays must be 90")
    as_of, week = strict_date(snapshot["asOf"]), strict_date(snapshot["week"])
    require(as_of is not None and week == week_start(as_of), "asOf must be a date and week its UTC Monday")
    projects = snapshot["projects"]
    require(isinstance(projects, list) and bool(projects), "snapshot must have at least one project")
    ids, github_ids, packages = set(), set(), set()
    scores = []
    for index, project in enumerate(projects):
        prefix = f"projects[{index}]"
        fields(project, "id name url category source stars weeklyDownloads gapScore signal starChange package downloadStatus issues history", prefix)
        name, ident = project["name"], project["id"]
        require(repo_id(name) is not None and ident == repo_id(name) and ident not in ids, f"{prefix}: bad or repeated repository ID")
        ids.add(ident)
        if "githubId" in project:
            github_id = project["githubId"]
            require(natural(github_id) and github_id > 0 and github_id not in github_ids,
                    f"{prefix}: invalid or duplicate GitHub ID")
            github_ids.add(github_id)
        require(project["url"] == f"https://github.com/{name}", f"{prefix}: invalid repository URL")
        require(project["category"] in tuple(CATEGORIES) and project["source"] in tuple(SOURCES),
                f"{prefix}: invalid category or source")
        require(natural(project["stars"]), f"{prefix}: invalid star count")
        package_key = validate_download(project, as_of, prefix)
        if package_key is not None:
            require(package_key not in packages, f"{prefix}: package already claimed by another repository")
            packages.add(package_key)
        expected, signal = rating(project["stars"], project["weeklyDownloads"])
        require(number_matches(project["gapScore"], expected) and project["signal"] == signal,
                f"{prefix}: gap score or signal does not match counts")
        scores.append(-1 if expected is None else expected)
        validate_issues(project["issues"], prefix)
        validate_history(project, week, prefix)
    require(scores == sorted(scores, reverse=True), "projects must be sorted by descending gapScore, with nulls last")
    summary = snapshot["summary"]
    expected_summary = summarize(projects)
    fields(summary, "tracked scored usageLed starLed", "summary")
    require(all(natural(summary[key]) and summary[key] == value for key, value in expected_summary.items()),
            "summary does not match the project rows")


def refuse_publication(snapshot, previous, expected_seeds, found_seeds):
    """Return a reason when this run lacks enough live data to publish."""
    tracked = len(snapshot["projects"])
    measured = sum(p["downloadStatus"] == "available" for p in snapshot["projects"])
    measured_seeds = sum(p["source"] == "seed" and p["downloadStatus"] == "available" for p in snapshot["projects"])
    trouble = sum(p["downloadStatus"] == "unavailable" for p in snapshot["projects"])
    if tracked == 0 or 2 * found_seeds <= expected_seeds:
        return f"repository coverage too low ({found_seeds}/{expected_seeds} seeds)"
    if 2 * measured_seeds <= expected_seeds or trouble >= measured:
        return f"download coverage too low ({measured_seeds}/{expected_seeds} seeds measured, {trouble} unavailable)"
    if previous:
        old_measured = sum(p["downloadStatus"] == "available" for p in previous["projects"])
        if 2 * measured <= old_measured:
            return f"measured downloads dropped from {old_measured} to {measured}"
        if 2 * tracked <= len(previous["projects"]):
            return f"repository coverage dropped from {len(previous['projects'])} to {tracked}"
    return None
