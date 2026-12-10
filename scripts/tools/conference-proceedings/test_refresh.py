from copy import deepcopy
from datetime import datetime, timezone
from email.message import Message
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import MagicMock, patch
from urllib.parse import parse_qs, urlsplit

import refresh


NOW = datetime(2026, 11, 1, tzinfo=timezone.utc)
LATER = datetime(2026, 11, 2, tzinfo=timezone.utc)


def fixture():
    for year in range(2021, 2027):
        for series in refresh.SERIES:
            yield {name: {"type": kind, "value": value} for name, kind, value in (
                ("stream", "uri", f"{refresh.DBLP}/streams/conf/{series}"),
                ("seriesTitle", "literal", f"Conference {series}"),
                ("seriesPage", "uri", f"{refresh.DBLP}/db/conf/{series}/index"),
                ("volume", "uri", f"{refresh.DBLP}/rec/conf/{series}/{year}"),
                ("year", "literal", str(year)),
                ("toc", "uri", f"{refresh.DBLP}/db/conf/{series}/{year}"),
                ("volumeTitle", "literal", f"Proceedings {series} {year}"),
                ("indexed", "literal", "31"),
                ("sample", "uri", f"{refresh.DBLP}/rec/conf/{series}/sample{year}"),
                ("sampleTitle", "literal", "  A sample   paper.  "),
            )}


class RefreshTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.public, self.preview = (Path(temp.name) / name for name in ("data.json", "preview.json"))
        self.rows = list(fixture())

    def collect(self, now=NOW):
        with patch.object(refresh, "request_bindings", return_value=self.rows):
            return refresh.refresh(self.public, self.preview, now)

    def test_requests_single_official_batch(self):
        response = MagicMock()
        response.status = 200
        response.headers = Message()
        response.headers["Content-Type"] = "application/sparql-results+json; charset=utf-8"
        response.read.return_value = json.dumps({"results": {"bindings": self.rows}}).encode()
        opening = MagicMock()
        opening.__enter__.return_value = response
        with patch.object(refresh, "urlopen", return_value=opening) as request:
            self.assertEqual(refresh.request_bindings(2021, 2026), self.rows)
        request.assert_called_once()
        url = urlsplit(request.call_args.args[0].full_url)
        self.assertEqual((url.netloc, url.path), ("sparql.dblp.org", "/sparql"))
        query = parse_qs(url.query)["query"][0]
        for term in ('STR(?year) >= "2021"', 'STR(?year) <= "2026"', 'bibtex#Proceedings',
                     'publishedAsPartOf ?volume', 'COUNT(DISTINCT ?pub)', 'MIN(?pub)'):
            self.assertIn(term, query)
        response.status = 202
        with patch.object(refresh, "urlopen", return_value=opening), self.assertRaises(ValueError):
            refresh.request_bindings(2021, 2026)

    def test_fresh_snapshot_and_identical_refresh(self):
        original = self.collect()
        self.assertEqual(original["record_count"], 6 * len(refresh.SERIES))
        self.assertEqual(original["records"][0]["sample_title"], "A sample paper.")
        self.assertEqual(refresh.check(self.public, self.preview), original)
        previous = [path.stat().st_mtime_ns for path in (self.public, self.preview)]
        self.rows.reverse()
        self.rows.append(deepcopy(self.rows[-1]))
        self.assertEqual(self.collect(LATER), original)
        self.assertEqual(previous, [path.stat().st_mtime_ns for path in (self.public, self.preview)])

    def test_changed_content_regenerates_preview_and_utc(self):
        before = self.collect()
        self.rows[-1]["indexed"]["value"] = "102"
        after = self.collect(LATER)
        self.assertNotEqual(before, after)
        self.assertEqual(after["updated_at"], "2026-11-02T00:00:00Z")
        self.assertEqual(len(refresh.read_data(self.preview)["preview"]), len(refresh.AREAS))
        self.assertEqual(refresh.check(self.public, self.preview), after)

    def test_failures_leave_both_snapshots_unchanged(self):
        self.collect()
        original = self.public.read_bytes(), self.preview.read_bytes()
        with patch.object(refresh, "request_bindings", side_effect=TimeoutError):
            with self.assertRaises(TimeoutError):
                refresh.refresh(self.public, self.preview, LATER)
        self.rows.pop(0)
        with self.assertRaisesRegex(ValueError, "coverage"):
            self.collect(LATER)
        self.rows[0]["toc"]["value"] = "https://dblp.org.example/db/conf/false"
        with self.assertRaisesRegex(ValueError, "DBLP URL"):
            self.collect(LATER)
        self.assertEqual((self.public.read_bytes(), self.preview.read_bytes()), original)

    def test_partial_replace_rolls_back(self):
        self.collect()
        original = self.public.read_bytes(), self.preview.read_bytes()
        path_replace = Path.replace

        def fail_second(path, target):
            if target == self.preview:
                raise OSError("preview blocked")
            return path_replace(path, target)

        with patch.object(Path, "replace", fail_second), self.assertRaisesRegex(OSError, "preview blocked"):
            refresh.write_outputs({self.public: b"changed data", self.preview: b"changed preview"})
        self.assertEqual((self.public.read_bytes(), self.preview.read_bytes()), original)
        self.assertEqual(set(self.public.parent.iterdir()), {self.public, self.preview})

    def test_offline_check_handles_crlf_and_rejects_wrong_preview(self):
        self.collect()
        self.preview.write_bytes(self.preview.read_bytes().replace(b"\n", b"\r\n"))
        refresh.check(self.public, self.preview)
        self.preview.write_bytes(b"{}")
        with self.assertRaisesRegex(ValueError, "Astro preview"):
            refresh.check(self.public, self.preview)

    def test_committed_snapshots_are_canonical_and_have_real_cross_area_examples(self):
        with patch.object(refresh, "request_bindings", side_effect=AssertionError("Unexpected network request")):
            data = refresh.check(refresh.PUBLIC, refresh.PREVIEW)
        ne = next(row for row in data["records"] if row["toc_url"].endswith("/neurips2025"))
        self.assertEqual(ne["volume_url"], "https://dblp.org/rec/conf/nips/2025")
        self.assertGreater(ne["indexed_count"], 1000)
        self.assertEqual({item["area"] for item in data["series"]}, set(refresh.AREAS))


if __name__ == "__main__":
    unittest.main()
