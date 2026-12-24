import csv
import io
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import refresh


def fixture(rows):
    output = io.StringIO(newline="")
    writer = csv.writer(output)
    writer.writerow((*refresh.COLUMNS, "Author", "Reason", ""))
    writer.writerows((*row, "Unneeded name", "Unneeded source detail", "") for row in rows)
    return output.getvalue().encode("utf-8-sig")


ROWS = (
    ("2", "A paper", "Some Journal", "Retraction", "7/24/2026 0:00", "10.1234/WORK", "123", "10.2345/NOTICE", "456"),
    ("1", "A paper", "Some Journal", "Expression of concern", "7/23/2026 0:00", "10.1234/work", "123", "", ""),
    ("3", "A paper", "Some Journal", "Correction", "", "10.1234/work", "123", "Unavailable", "0"),
    ("4", "A paper", "Some Journal", "Reinstatement", "2026-10-05", "10.1234/work", "123", "10.2345/again", ""),
)


class RefreshTests(unittest.TestCase):
    def test_preserves_all_notice_types_and_publishes_only_required_fields(self):
        journals, records = refresh.parse_csv(fixture(ROWS))
        self.assertEqual(journals, ["Some Journal"])
        self.assertEqual(refresh.counts(records), dict.fromkeys(refresh.TYPES, 1))
        self.assertEqual([row[3] for row in records], ["2026-10-05", "2026-07-24", "2026-07-23", None])
        self.assertEqual([row[4:6] for row in records], [["10.1234/work", 123]] * 4)
        self.assertEqual(records[1][6:], ["10.2345/notice", 456])
        self.assertEqual(records[3][6:], [None, None])
        encoded = refresh.encode_snapshot(refresh.snapshot(journals, records, "2026-11-29T15:58:07Z"))
        self.assertNotIn(b"Unneeded", encoded)

    def test_keeps_future_source_dates_but_chooses_an_already_dated_preview(self):
        records = (
            ("1", "Future date", "Journal", "Correction", "8/27/2027 0:00", "10.1234/work", "", "10.2345/update", ""),
            ("2", "Recent date", "Journal", "Correction", "8/27/2026 0:00", "10.1234/old", "", "10.2345/old-notice", ""),
        )
        journals, rows = refresh.parse_csv(fixture(records))
        data = refresh.snapshot(journals, rows, "2026-11-29T15:58:07Z")
        self.assertEqual(rows[0][3], "2027-08-27")
        self.assertEqual([row["notice_date"] for row in refresh.preview(data)["preview"]], ["2026-08-27"])

    def test_invalid_notice_DOI_does_not_remove_a_record_with_a_pubmed_link(self):
        journals, rows = refresh.parse_csv(fixture([
            ("1", "Paper", "Journal", "Correction", "1/2/2026 0:00", "10.1234/work", "123", "xxx10.1234/update", "456"),
        ]))
        self.assertEqual(len(rows), 1)
        data = refresh.snapshot(journals, rows, "2026-11-29T15:58:07Z")
        notice = refresh.preview(data)["preview"][0]
        self.assertIsNone(notice["notice_doi_url"])
        self.assertEqual(notice["notice_pmid_url"], "https://pubmed.ncbi.nlm.nih.gov/456/")

    def test_refresh_reuses_the_timestamp_and_checks_outputs_offline(self):
        with TemporaryDirectory() as directory, patch.object(refresh, "MIN_RECORDS", 4):
            data, preview = (Path(directory) / name for name in ("data.json.gz", "preview.json"))
            with patch.object(refresh, "fetch_csv", return_value=fixture(ROWS)):
                published, status = refresh.refresh(data, preview)
            self.assertEqual(status, "refreshed")
            previous_contents = (data.read_bytes(), preview.read_bytes())
            with patch.object(refresh, "fetch_csv", return_value=fixture(reversed(ROWS))):
                with patch.object(refresh, "datetime", wraps=refresh.datetime) as clock:
                    matched, status = refresh.refresh(data, preview)
                    clock.now.assert_not_called()
            self.assertEqual(status, "unchanged")
            self.assertEqual(matched["updated_at"], published["updated_at"])
            self.assertEqual((data.read_bytes(), preview.read_bytes()), previous_contents)
            with patch.object(refresh, "fetch_csv", side_effect=AssertionError("network should not be used")):
                self.assertEqual(refresh.check_outputs(data, preview), matched)
                preview.write_text("{}", encoding="utf-8")
                with self.assertRaisesRegex(ValueError, "preview does not match"):
                    refresh.check_outputs(data, preview)

    def test_failed_download_or_invalid_csv_does_not_replace_existing_outputs(self):
        with TemporaryDirectory() as directory, patch.object(refresh, "MIN_RECORDS", 4):
            data, preview = (Path(directory) / name for name in ("data.json.gz", "preview.json"))
            with patch.object(refresh, "fetch_csv", return_value=fixture(ROWS)):
                refresh.refresh(data, preview)
            previous_contents = (data.read_bytes(), preview.read_bytes())
            with patch.object(refresh, "fetch_csv", return_value=b"wrong,headers\nvalue,value\n"):
                with self.assertRaisesRegex(ValueError, "missing required columns"):
                    refresh.refresh(data, preview)
            with patch.object(refresh, "fetch_csv", side_effect=OSError("upstream unavailable")):
                with self.assertRaises(OSError):
                    refresh.refresh(data, preview)
            self.assertEqual((data.read_bytes(), preview.read_bytes()), previous_contents)

    def test_failure_on_second_replacement_rolls_back_first_output(self):
        with TemporaryDirectory() as directory:
            first, second = (Path(directory) / name for name in ("data.json.gz", "preview.json"))
            first.write_bytes(b"old data")
            second.write_bytes(b"old preview")
            replace = refresh.os.replace

            def fail_second(src, dest):
                if dest == second:
                    raise OSError("simulated write error")
                replace(src, dest)

            with patch.object(refresh.os, "replace", side_effect=fail_second):
                with self.assertRaisesRegex(OSError, "simulated write error"):
                    refresh.publish({first: b"new data", second: b"new preview"})
            self.assertEqual(first.read_bytes(), b"old data")
            self.assertEqual(second.read_bytes(), b"old preview")
            self.assertEqual(set(Path(directory).iterdir()), {first, second})


if __name__ == "__main__":
    unittest.main()
