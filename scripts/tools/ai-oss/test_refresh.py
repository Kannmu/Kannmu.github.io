import contextlib
from copy import deepcopy
from datetime import date
from io import StringIO
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import refresh
import snapshot
import upstream

AS_OF = date(2026, 5, 10)
FIRST_DAY = date(2026, 2, 10)
WEEK = date(2026, 5, 4)


class StubClient:
    def __init__(self, *responses):
        self.responses = iter(responses)
        self.calls = []

    def get(self, origin, path, params=None, *, text=False):
        self.calls.append((origin, path, params, text))
        data = next(self.responses)
        if isinstance(data, Exception):
            raise data
        return data if isinstance(data, tuple) else (data, {})


def repo(slug="Sample/Toolkit", ident=45, **changes):
    owner, name = slug.split("/")
    return {"full_name": slug, "owner": {"login": owner}, "name": name, "id": ident,
            "html_url": f"https://github.com/{slug}", "stargazers_count": 300,
            "license": {"spdx_id": "MIT"}, "private": False, "fork": False, "disabled": False,
            "archived": False, "has_issues": True, "description": "An AI agent toolkit", **changes}


def project(slug="sample/toolkit", download=900, registry="pypi"):
    name = slug.split("/")[1]
    score, signal = snapshot.rating(300, download)
    return {"id": slug, "name": slug, "url": f"https://github.com/{slug}", "category": "agents", "source": "seed",
            "stars": 300, "weeklyDownloads": download, "gapScore": score, "signal": signal, "starChange": None,
            "package": None if download is None else {"registry": registry, "name": name,
                "url": snapshot.package_url(registry, name), "weekStart": None, "weekEnd": None},
            "downloadStatus": "unmapped" if download is None else "available", "issues": snapshot.issue_result("empty", 0, 0),
            "history": [{"week": WEEK.isoformat(), "stars": 300, "weeklyDownloads": download}]}


def sample_snapshot(*projects):
    projects = list(projects) or [project()]
    return {"schemaVersion": 1, "asOf": AS_OF.isoformat(), "week": WEEK.isoformat(), "issueWindowDays": 90,
            "summary": snapshot.summarize(projects), "projects": projects}


def issue(ident, day="2026-05-08", state="open", pr=False):
    data = {"number": ident, "created_at": day + "T12:00:00Z", "state": state}
    if pr:
        data["pull_request"] = {}
    return data


class SnapshotTests(unittest.TestCase):
    def test_rating_thresholds_missing_and_real_zero(self):
        self.assertEqual(snapshot.rating(1, 3), (25.0, "usage"))
        self.assertEqual(snapshot.rating(3, 1), (75.0, "stars"))
        self.assertEqual(snapshot.rating(1, 1), (50.0, "balanced"))
        self.assertEqual(snapshot.rating(1, 0), (100.0, "stars"))
        self.assertEqual(snapshot.rating(0, 0), (None, "unscored"))
        self.assertEqual(snapshot.rating(1, None), (None, "unscored"))

    def test_history_replaces_same_week_and_skips_missing_weeks(self):
        past = [{"week": "2026-04-27", "stars": 30, "weeklyDownloads": 50}]
        first, change = snapshot.update_history(past, WEEK, 34, None)
        self.assertEqual(change, 4)
        same, change = snapshot.update_history(first, WEEK, 32, 0)
        self.assertEqual(len(same), 2)
        self.assertEqual(change, 2)
        self.assertEqual(same[-1]["weeklyDownloads"], 0)
        later, change = snapshot.update_history(same, date(2026, 5, 18), 40, 9)
        self.assertIsNone(change)
        self.assertEqual([point["week"] for point in later], ["2026-04-27", "2026-05-04", "2026-05-18"])

    def test_validation_and_sorted_nulls(self):
        rows = [project("sample/low"), project("sample/unknown", None), project("sample/high", 0)]
        snapshot.sort_projects(rows)
        self.assertEqual([p["id"] for p in rows], ["sample/high", "sample/low", "sample/unknown"])
        snapshot.validate(sample_snapshot(*rows))
        with self.assertRaisesRegex(snapshot.InvalidSnapshot, "sorted"):
            snapshot.validate(sample_snapshot(*reversed(rows)))

    def test_validation_rejects_inconsistent_data(self):
        correct = sample_snapshot()
        snapshot.validate(correct)
        for field, value, match in [
            ("gapScore", True, "gap score"), ("weeklyDownloads", None, "available download"),
            ("id", "Sample/Toolkit", "repository ID"), ("starChange", 0, "adjacent-week"),
            ("githubId", False, "GitHub ID"), ("source", [], "category or source"),
            ("issues", {"status": "empty", "opened": 0, "closed": 0, "rate": 0}, "empty issue"),
        ]:
            with self.subTest(field=field), self.assertRaisesRegex(snapshot.InvalidSnapshot, match):
                data = deepcopy(correct)
                data["projects"][0][field] = value
                snapshot.validate(data)
        old_p = project("sample/stale", 100, "npm")
        with self.assertRaisesRegex(snapshot.InvalidSnapshot, "missing dates"):
            snapshot.validate(sample_snapshot(old_p))


class UpstreamTests(unittest.TestCase):
    def test_trending_only_extracts_repository_heading_links(self):
        body = '''<a href="/user/profile">profile</a><article class="Box-row class"><h2>
          <a href="/Owner/Repo">Repo</a></h2><a href="/ignore/fork">fork</a></article>
          <article class="Box-row"><h2><a href="/owner/repo">duplicate</a></h2></article>'''
        self.assertEqual(upstream.trending_repos(StubClient(body)), ["Owner/Repo"])
        with self.assertRaises(upstream.SourceError):
            upstream.trending_repos(StubClient("<html> temporarily unavailable </html>"))

    def test_exact_search_checks_identity_and_batches(self):
        targets = [f"Team/repo-{n}" for n in range(6)]
        results = [repo(slug, ident=100 + i) for i, slug in enumerate(targets)]
        client = StubClient({"items": [repo(), *reversed(results[:5])], "incomplete_results": False},
                            {"items": [results[-1]], "incomplete_results": False})
        self.assertEqual(list(upstream.exact_repos(client, targets)), list(zip(targets, results)))
        self.assertEqual(len(client.calls), 2)
        self.assertIn("repo:Team/repo-0", client.calls[0][2]["q"])
        self.assertTrue(upstream.public_oss(repo()))
        self.assertFalse(upstream.public_oss(repo(private=True)))
        needs_hint = repo(license={"spdx_id": "NOASSERTION"})
        self.assertFalse(upstream.public_oss(needs_hint))
        self.assertTrue(upstream.public_oss(needs_hint, "Apache-2.0"))

    def test_registry_requires_actual_owner_repository(self):
        self.assertEqual(upstream.linked_repo("git+ssh://git@github.com/Owner/Repo.git"), "owner/repo")
        self.assertEqual(upstream.linked_repo("https://github.com/Owner/Repo/tree/main/src"), "owner/repo")
        self.assertIsNone(upstream.linked_repo("https://github.com.evil.test/Owner/Repo"))
        self.assertIsNone(upstream.linked_repo("https://github.com@evil.test/Owner/Repo"))
        pypi = {"info": {"name": "some_pkg", "home_page": "https://github.com/sample/toolkit",
                         "project_urls": {"Source": "https://github.com/unrelated/toolkit"}}}
        self.assertFalse(upstream.registry_owns(StubClient(pypi), "sample/toolkit", "pypi", "some-pkg"))
        npm = {"name": "@scope/toolkit", "repository": {"url": "git+https://github.com/Sample/Toolkit.git"}}
        client = StubClient(npm)
        self.assertTrue(upstream.registry_owns(client, "sample/toolkit", "npm", "@scope/toolkit"))
        self.assertEqual(client.calls[0][1], "/@scope%2Ftoolkit/latest")

    def test_weekly_download_dates_and_nulls(self):
        pypi = {"package": "toolkit", "type": "recent_downloads", "data": {"last_week": 0}}
        self.assertEqual(upstream.weekly_downloads(StubClient(pypi), "pypi", "toolkit", AS_OF), (0, None, None))
        npm = {"package": "@scope/toolkit", "downloads": 1234, "start": "2026-05-03", "end": "2026-05-09"}
        client = StubClient(npm)
        self.assertEqual(upstream.weekly_downloads(client, "npm", "@scope/toolkit", AS_OF), (1234, "2026-05-03", "2026-05-09"))
        self.assertEqual(client.calls[0][1], "/downloads/point/last-week/@scope%2Ftoolkit")
        for changed in ({"downloads": True}, {"end": "2026-05-08"}, {"start": "2026-04-03", "end": "2026-04-09"}):
            with self.subTest(changed=changed), self.assertRaises(upstream.SourceError):
                upstream.weekly_downloads(StubClient({**npm, **changed}), "npm", "@scope/toolkit", AS_OF)

    def test_issues_are_current_state_of_creation_cohort_excluding_prs(self):
        client = StubClient([issue(6, day="2026-05-11"), issue(5, state="closed"), issue(4, state="closed", pr=True),
                             issue(3, day="2026-02-10"), issue(2, day="2026-02-09", state="closed")])
        self.assertEqual(upstream.collect_issues(client, repo(), FIRST_DAY, AS_OF), snapshot.issue_result("available", 2, 1))
        self.assertEqual(client.calls[0][2]["state"], "all")
        self.assertEqual(client.calls[0][2]["since"], "2026-02-09T23:59:59Z")
        self.assertEqual(upstream.collect_issues(StubClient([]), repo(), FIRST_DAY, AS_OF), snapshot.issue_result("empty", 0, 0))
        self.assertEqual(upstream.collect_issues(StubClient(), repo(has_issues=False), FIRST_DAY, AS_OF), snapshot.issue_result("disabled"))
        with self.assertLogs(level="WARNING"):
            result = upstream.collect_issues(StubClient(upstream.SourceError("fail", 500)), repo(), FIRST_DAY, AS_OF)
        self.assertEqual(result, snapshot.issue_result("unavailable"))

    def test_issue_search_replaces_partial_pagination(self):
        next_page = {"Link": '<https://api.github.com/next>; rel="next"'}
        client = StubClient(([issue(21)], next_page), ([issue(20)], next_page),
                            {"total_count": 300, "incomplete_results": False}, {"total_count": 80, "incomplete_results": False})
        self.assertEqual(upstream.collect_issues(client, repo(), FIRST_DAY, AS_OF), snapshot.issue_result("available", 300, 80))
        q = [call[2]["q"] for call in client.calls[-2:]]
        self.assertIn("is:issue created:2026-02-10..2026-05-10", q[0])
        self.assertTrue(q[1].endswith("is:closed"))
        client = StubClient(upstream.SourceError("blocked core", 429), {"total_count": 30, "incomplete_results": True})
        with self.assertLogs(level="WARNING"):
            result = upstream.collect_issues(client, repo(), FIRST_DAY, AS_OF)
        self.assertEqual(result, snapshot.issue_result("unavailable"))

    def test_client_suppresses_requests_during_server_retry_after(self):
        client = upstream.Client("action-token")
        client._rate_limit(f"{upstream.GITHUB}:search", {"Retry-After": "20"}, 429)
        with patch.object(client.opener, "open") as network:
            with self.assertRaisesRegex(upstream.SourceError, "rate-limited"):
                client.get(upstream.GITHUB, "/search/repositories")
            network.assert_not_called()
        self.assertEqual(client.requests, 0)


class RefreshTests(unittest.TestCase):
    def test_download_never_scores_unverified_or_duplicate_mapping(self):
        false_metadata = {"info": {"name": "toolkit", "home_page": "https://github.com/somewhere/else"}}
        explicit = ("pypi", "toolkit")
        with self.assertLogs(level="WARNING"):
            self.assertEqual(refresh.download_data(StubClient(false_metadata), repo(), explicit, AS_OF, set()),
                             (None, None, "unmapped"))
        with self.assertLogs(level="WARNING"):
            self.assertEqual(refresh.download_data(StubClient(), repo(), explicit, AS_OF, {explicit}),
                             (None, None, "unmapped"))
        correct_metadata = {"info": {"name": "toolkit", "home_page": "https://github.com/Sample/Toolkit"}}
        with self.assertLogs(level="WARNING"):
            count, package, status = refresh.download_data(StubClient(correct_metadata, upstream.SourceError("429", 429)),
                                                           repo(), explicit, AS_OF, set())
        self.assertEqual((count, package["name"], status), (None, "toolkit", "unavailable"))

    def test_trending_failure_falls_back_to_topics_without_double_counting(self):
        seed = repo()
        discovered = repo("Team/Protocol", ident=51, topics=["mcp"])
        client = StubClient(seed, upstream.SourceError("blocked", 503),
                            *([{"incomplete_results": False, "items": [seed, discovered]}] * 4))
        seeds = [("Sample/Toolkit", "agents", ("pypi", "toolkit"), None)]
        with self.assertLogs(level="WARNING"):
            selected, found = refresh.select_repositories(client, seeds, previous=None)
        self.assertEqual(found, 1)
        self.assertEqual([(data["full_name"], source, cat) for data, source, cat, _ in selected],
                         [("Sample/Toolkit", "seed", "agents"), ("Team/Protocol", "topic", "mcp")])

    def test_guard_keeps_old_snapshot_when_downloads_collapse(self):
        old = sample_snapshot()
        with tempfile.TemporaryDirectory(dir=refresh.HERE) as directory:
            target = Path(directory) / "sample.json"
            self.assertTrue(refresh.replace_snapshot(target, old))
            self.assertFalse(refresh.replace_snapshot(target, old))
            before = target.read_bytes()
            selected = [(repo(), "seed", "agents", ("pypi", "toolkit"))]
            with patch.object(refresh, "select_repositories", return_value=(selected, 1)), \
                    patch.object(refresh, "read_seeds", return_value=[None]), \
                    patch.object(refresh, "download_data", return_value=(None, None, "unavailable")), \
                    self.assertRaisesRegex(upstream.SourceError, "download coverage"):
                refresh.refresh(path=target, client=StubClient(), as_of=AS_OF)
            self.assertEqual(target.read_bytes(), before)
        self.assertIn("repository coverage", snapshot.refuse_publication({"projects": []}, old, 4, 0))

    def test_check_is_offline_and_does_not_write(self):
        with patch.object(refresh, "read_previous", return_value=sample_snapshot()), \
                patch.object(refresh, "Client") as client, patch.object(refresh, "replace_snapshot") as writer, \
                contextlib.redirect_stdout(StringIO()) as output:
            self.assertEqual(refresh.main(["--check"]), 0)
        client.assert_not_called()
        writer.assert_not_called()
        self.assertIn("Validated", output.getvalue())


if __name__ == "__main__":
    unittest.main()
