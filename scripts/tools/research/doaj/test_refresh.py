"""Offline DOAJ refresh contract and failure cases."""

from copy import deepcopy
import csv
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import Request
import unittest

import refresh


def journal(index, **overrides):
    return {
        "title": f"Sample {index}", "alternate_title": " 样例\n二 ",
        "journal_url": "https://journals.example.org/published", "doaj_url": f"https://doaj.org/toc/{index:032x}",
        "print_issn": "1932-6203", "online_issn": "", "languages": "English, Chinese, English",
        "publisher": "Publisher", "publisher_country": "United Kingdom", "subjects": "Science: Biology | Science: Mathematics",
        "apc": "No", "apc_amounts": "", "apc_url": "https://journals.example.org/apcs",
        "has_other_fees": "Yes", "other_fees_url": "https://journals.example.org/fees",
        "has_waiver": "", "waiver_url": "", **overrides,
    }


def payload(*rows):
    output = StringIO()
    writer = csv.writer(output)
    writer.writerow(refresh.FIELDS.values())
    writer.writerows([row[key] for key in refresh.FIELDS] for row in rows)
    return output.getvalue().encode("utf-8-sig")


class RefreshTests(unittest.TestCase):
    def test_normalizes_both_tools_and_preserves_distinct_quotes_and_fees(self):
        rows = refresh.parse_csv(payload(journal(1), journal(2, apc="Yes", apc_amounts="2.50 GBP; 3 USD; 2 GBP; 3 USD"),
                                         journal(3, apc="Yes")))
        finder = rows[refresh.FINDER][0]
        self.assertEqual(finder["alternate_title"], "样例 二")
        self.assertEqual(finder["languages"], ["Chinese", "English"])
        self.assertEqual(finder["subjects"], ["Science: Biology", "Science: Mathematics"])
        self.assertIsNone(finder["online_issn"])
        none, priced, unknown = rows[refresh.COMPARE]
        self.assertEqual([r["apc_status"] for r in (none, priced, unknown)], ["none", "priced", "unknown"])
        self.assertIs(none["has_other_fees"], True)
        self.assertIsNone(none["has_waiver"])
        self.assertEqual(priced["apc_amounts"], [{"currency": "GBP", "amount": 2}, {"currency": "GBP", "amount": 2.5},
                                                 {"currency": "USD", "amount": 3}])

    def test_external_links_require_http_scheme_and_clean_absolute_hostname(self):
        for url in ("javascript:alert(1)", "Data:text/html,a", "//example.org/path", "https:///example.org/path",
                    "https://user@example.org/path", "https://foo@bar@example.org/path", " https://example.org",
                    "https://example.org\n/", "https://example.org\\x", "https://%65xample.org/", "https://example.org:0/",
                    "https://example.org:bad/", "https://example.org/\u202eabc", 'https://example.org/\"><svg>'):
            with self.subTest(url=url):
                self.assertIsNone(refresh.link(url))
        self.assertEqual(refresh.link("http://articles.example.org/a?x=1&y=2"), "http://articles.example.org/a?x=1&y=2")
        self.assertEqual(refresh.link("https://例子.中国/作者"), "https://例子.中国/作者")

    def test_official_download_redirect_is_limited_to_public_csv_bucket(self):
        handler = refresh.OfficialRedirect()
        signed = "https://doaj-live-journal-csv.s3.amazonaws.com/doaj_journalcsv_20261029_2320_utf8.csv?X-Amz-Signature=example"
        self.assertEqual(refresh.source_day_from_path("/doaj_journalcsv_20261029_2320_utf8.csv"), "2026-10-29")
        self.assertEqual(handler.redirect_request(Request(refresh.CSV_URL), None, 307, "", {}, signed).full_url, signed)
        for url in (signed.replace("https://", "http://"), signed.replace("amazonaws.com", "amazonaws.com.example.org"),
                    signed.replace("doaj_journalcsv_", "article_dump_"), "https://doaj.org/account/login"):
            with self.subTest(url=url), self.assertRaisesRegex(ValueError, "unexpected DOAJ download redirect"):
                handler.redirect_request(Request(refresh.CSV_URL), None, 307, "", {}, url)

    def test_invalid_sources_never_replace_existing_datasets(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            refresh.refresh(root, payload(journal(1), journal(2)), minimum=1)
            paths = [path for tool_id in refresh.TOOL_IDS for path in refresh.tool_paths(root, tool_id)]
            saved = [path.read_bytes() for path in paths]
            for csv_bytes in (b"", b"<html>Server error</html>", payload(), payload(journal(1)), payload(journal(1), journal(1)),
                              payload(journal(1), journal(2, apc_amounts="42 USD")), payload(journal(1), journal(2, apc="maybe")),
                              payload(journal(1), journal(2))[:-12]):
                with self.subTest(csv_bytes=csv_bytes[:40]), self.assertRaises(ValueError):
                    refresh.refresh(root, csv_bytes, minimum=1)
                self.assertEqual([path.read_bytes() for path in paths], saved)

    def test_reordered_unchanged_input_does_not_rewrite_or_advance_timestamp(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            a, b = journal(1), journal(2)
            self.assertEqual(refresh.refresh(root, payload(a, b), minimum=1, source_day="2026-10-29"), (2, True))
            paths = [path for tool_id in refresh.TOOL_IDS for path in refresh.tool_paths(root, tool_id)]
            saved = [(path.read_bytes(), path.stat().st_mtime_ns) for path in paths]
            self.assertEqual(refresh.refresh(root, payload(b, a), minimum=1, source_day="2026-11-29"), (2, False))
            self.assertEqual([(path.read_bytes(), path.stat().st_mtime_ns) for path in paths], saved)

    def test_check_validates_preview_summary_and_cross_tool_identity(self):
        rows = refresh.parse_csv(payload(journal(1), journal(2)))
        stamp = "2026-11-29T15:00:00Z"
        clean = {tool_id: refresh.build(tool_id, items, stamp) for tool_id, items in rows.items()}
        refresh.validate(clean, 1)
        snapshots = deepcopy(clean)
        snapshots[refresh.FINDER][1]["record_count"] += 1
        with self.assertRaisesRegex(ValueError, "data, stats, or preview disagree"):
            refresh.validate(snapshots, 1)
        rows[refresh.COMPARE][0]["alternate_title"] = "Changed"
        clean[refresh.COMPARE] = refresh.build(refresh.COMPARE, rows[refresh.COMPARE], stamp)
        with self.assertRaisesRegex(ValueError, "records disagree across tools"):
            refresh.validate(clean, 1)


if __name__ == "__main__":
    unittest.main()
