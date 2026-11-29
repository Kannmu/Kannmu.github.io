import contextlib
from datetime import date, timedelta
from decimal import Decimal
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import call, patch

import refresh


AS_OF = date(2026, 11, 27)
RATES = dict.fromkeys(sorted(refresh.SOURCE_CODES), "1") | {"CNY": "8", "JPY": "200"}


def archive(end=AS_OF, changes=None, length=100):
    changes = changes or {}
    return [
        (day, changes.get(day, RATES))
        for day in (end - timedelta(days=i) for i in range(length))
        if day.weekday() < 5
    ]


def feed(rows):
    days = "".join(
        f'<Cube time="{day}">'
        + "".join(f'<Cube currency="{code}" rate="{value}"/>' for code, value in rates.items())
        + "</Cube>"
        for day, rates in rows
    )
    return (
        '<gesmes:Envelope xmlns:gesmes="http://www.gesmes.org/xml/2002-08-01" '
        'xmlns="http://www.ecb.int/vocabulary/2002-08-01/eurofxref">'
        f"<Cube>{days}</Cube></gesmes:Envelope>"
    ).encode()


def sample_snapshot():
    return refresh.make_snapshot(feed(archive()), {"date": str(AS_OF), "rates": RATES | {"EUR": "1"}})


def currency(snapshot, code):
    return next(row for row in snapshot["currencies"] if row["code"] == code)


class CalculationTests(unittest.TestCase):
    def test_source_values_and_reciprocal_conversion(self):
        rates = RATES | {"EUR": "1"}
        self.assertEqual(refresh.cny_per_unit(rates, "JPY"), Decimal("0.04"))
        self.assertEqual(refresh.cny_per_unit(rates, "EUR"), Decimal("8"))
        snapshot = sample_snapshot()
        self.assertEqual(snapshot["observations"][-1]["rates"]["EUR"], "1")
        self.assertEqual(currency(snapshot, "JPY")["rate"], {"cny_per_unit": 0.04, "units_per_cny": 25.0})
        self.assertEqual(currency(snapshot, "EUR")["sample"]["meal"], {"local": 16, "cny": 128.0})

    def test_calendar_boundaries_and_reverse_range(self):
        cutoff = refresh.window_start(AS_OF, 30)
        changes = {cutoff: RATES | {"JPY": "100"}, cutoff - timedelta(days=1): RATES | {"JPY": "400"}}
        snapshot = refresh.make_snapshot(feed(archive(changes=changes)), {"date": str(AS_OF), "rates": RATES | {"EUR": "1"}})
        self.assertEqual(snapshot["windows"]["30"]["start"], str(cutoff))
        self.assertEqual(snapshot["windows"]["30"]["observation_count"], 22)
        self.assertEqual(snapshot["windows"]["90"]["start"], "2026-08-30")
        self.assertEqual(snapshot["coverage_start"], "2026-08-31")
        rates = currency(snapshot, "JPY")["windows"]
        self.assertEqual(rates["30"], {
            "min_cny_per_unit": 0.04, "max_cny_per_unit": 0.08,
            "min_units_per_cny": 12.5, "max_units_per_cny": 25.0,
        })
        self.assertEqual(rates["90"]["max_units_per_cny"], 50.0)
        self.assertEqual(rates["90"]["min_cny_per_unit"], 0.02)

    def test_missing_rates_and_short_or_disagreeing_archive(self):
        latest = {"date": str(AS_OF), "rates": RATES | {"EUR": "1"}}
        missing = {key: value for key, value in RATES.items() if key != "JPY"}
        changes = {AS_OF - timedelta(days=1): missing}
        with self.assertRaisesRegex(ValueError, "missing ECB rates.*JPY"):
            refresh.make_snapshot(feed(archive(changes=changes)), latest)
        with self.assertRaisesRegex(ValueError, "extend before the 90-day window"):
            refresh.make_snapshot(feed(archive(length=30)), latest)
        with self.assertRaisesRegex(ValueError, "rates disagree"):
            refresh.make_snapshot(feed(archive(changes={AS_OF: RATES | {"CNY": "9"}})), latest)

    def test_duplicate_date_and_invalid_rates_are_rejected(self):
        with self.assertRaisesRegex(ValueError, "duplicate ECB date"):
            refresh.date_rows(feed([(AS_OF, RATES), (AS_OF, RATES)]))
        for value in ("0", "-1", "NaN", "1e2"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                refresh.read_rate(value)


class PublicationTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.output = Path(directory.name) / "snapshot.json"

    def test_publish_new_snapshot_then_skip_same_date(self):
        daily = feed([(AS_OF, RATES)])
        history = feed(archive())
        with patch.object(refresh, "fetch_xml", side_effect=[daily, history, daily]) as fetch:
            self.assertIn("Updated", refresh.refresh(self.output))
            before = self.output.read_bytes()
            with patch.object(refresh, "write_snapshot") as write:
                self.assertIn("Unchanged", refresh.refresh(self.output))
                write.assert_not_called()
            self.assertEqual(fetch.call_args_list, [
                call(refresh.FEEDS["latest"]), call(refresh.FEEDS["history"]), call(refresh.FEEDS["latest"]),
            ])
            self.assertEqual(self.output.read_bytes(), before)

    def test_date_regression_or_fetch_failure_preserves_existing_file(self):
        refresh.write_snapshot(self.output, sample_snapshot())
        before = self.output.read_bytes()
        with patch.object(refresh, "fetch_xml", return_value=feed([(AS_OF - timedelta(days=1), RATES)])):
            with self.assertRaisesRegex(ValueError, "date regressed"):
                refresh.refresh(self.output)
        next_daily = feed([(AS_OF + timedelta(days=3), RATES)])
        with patch.object(refresh, "fetch_xml", side_effect=[next_daily, OSError("feed unavailable")]):
            with self.assertRaisesRegex(OSError, "feed unavailable"):
                refresh.refresh(self.output)
        self.assertEqual(self.output.read_bytes(), before)

    def test_invalid_payload_and_atomic_replace_failure_preserve_existing_file(self):
        original = sample_snapshot()
        refresh.write_snapshot(self.output, original)
        before = self.output.read_bytes()
        invalid = sample_snapshot()
        invalid["schema_version"] = True
        with self.assertRaisesRegex(ValueError, "metadata"):
            refresh.write_snapshot(self.output, invalid)
        with patch.object(refresh.os, "replace", side_effect=OSError("not writable")):
            with self.assertRaisesRegex(OSError, "not writable"):
                refresh.write_snapshot(self.output, original)
        self.assertEqual(self.output.read_bytes(), before)
        self.assertEqual(list(self.output.parent.iterdir()), [self.output])

    def test_check_is_local_and_recomputes_derived_fields(self):
        snapshot = sample_snapshot()
        refresh.write_snapshot(self.output, snapshot)
        with patch.object(refresh, "OUTPUT", self.output), patch.object(refresh, "urlopen") as network:
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(refresh.main(["--check"]), 0)
            snapshot["currencies"][0]["rate"]["cny_per_unit"] = 0.05
            self.output.write_text(json.dumps(snapshot), encoding="utf-8")
            with contextlib.redirect_stderr(io.StringIO()):
                self.assertEqual(refresh.main(["--check"]), 1)
            network.assert_not_called()


if __name__ == "__main__":
    unittest.main()
