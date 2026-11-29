import copy
from datetime import date, timedelta
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import refresh as weather


def series(start, end, values=(20, 10, 0)):
    keys = [weather.compact(start + timedelta(days=i)) for i in range((end - start).days + 1)]
    return {metric: dict.fromkeys(keys, value) for metric, value in zip(weather.PARAMETERS, values)}


def response(city, start, end):
    return {
        "type": "Feature", "geometry": {"type": "Point", "coordinates": [city[4], city[3], 0]},
        "header": {"api": {"name": weather.API_NAME, "version": "v2.10.5"}, "sources": ["MERRA2", "POWER"],
                   "time_standard": "LST", "fill_value": -999, "start": weather.compact(start), "end": weather.compact(end)},
        "parameters": {key: {"units": unit} for key, unit in weather.PARAMETERS.items()},
        "properties": {"parameter": series(start, end)},
    }


class DailyTest(unittest.TestCase):
    def setUp(self):
        self.start = date(2024, 1, 1)
        self.end = date(2024, 1, 3)
        self.daily = series(self.start, self.end)

    def test_daily_extreme_means_and_inclusive_rain_threshold(self):
        self.daily["T2M_MAX"].update({"20240102": 22, "20240103": 24})
        self.daily["T2M_MIN"].update({"20240102": 12, "20240103": 14})
        self.daily["PRECTOTCORR"].update({"20240101": 0.99, "20240102": 1, "20240103": 3})
        self.assertEqual(weather.monthly(self.daily, self.start, self.end, -999), [
            {"month": 1, "high_c": 22, "low_c": 12, "rain_days": 2},
        ])

    def test_leap_day_in_february_mean_and_count_per_year(self):
        start, end = date(2023, 1, 1), date(2024, 12, 31)
        daily = series(start, end)
        daily["T2M_MAX"]["20240229"] = 50
        daily["PRECTOTCORR"]["20240229"] = 1
        rows = weather.monthly(daily, start, end, -999)
        self.assertEqual(len(rows), 12)
        self.assertEqual(rows[1], {"month": 2, "high_c": 20.5, "low_c": 10, "rain_days": 0.5})

    def test_reject_fill_null_missing_day_and_invalid_number(self):
        for value, error in [(-999, "missing"), (None, "missing"), (-1, "invalid"),
                             (float("nan"), "invalid"), (True, "invalid")]:
            with self.subTest(value=value), self.assertRaisesRegex(ValueError, error):
                case = copy.deepcopy(self.daily)
                case["PRECTOTCORR"]["20240102"] = value
                weather.monthly(case, self.start, self.end, -999)
        del self.daily["PRECTOTCORR"]["20240102"]
        with self.assertRaisesRegex(ValueError, "missing 20240102"):
            weather.monthly(self.daily, self.start, self.end, -999)

    def test_reject_provisional_source_wrong_units_point_or_period(self):
        city = weather.CITIES[0]
        payload = response(city, self.start, self.end)
        self.assertEqual(weather.city_record(payload, city, self.start, self.end)[0]["id"], city[0])
        for change in [
            lambda p: p["header"]["sources"].append("GEOS-IT"),
            lambda p: p["parameters"]["PRECTOTCORR"].update(units="mm/month"),
            lambda p: p["header"].update(time_standard="UTC"),
            lambda p: p["header"].update(end="20240102"),
            lambda p: p["geometry"]["coordinates"].__setitem__(0, 99),
        ]:
            with self.subTest(change=change), self.assertRaisesRegex(ValueError, "unexpected POWER metadata"):
                case = copy.deepcopy(payload)
                change(case)
                weather.city_record(case, city, self.start, self.end)


class SnapshotTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.seed = json.loads(weather.SNAPSHOT.read_text(encoding="utf-8"))
        cls.end = date.fromisoformat(cls.seed["coverage_end"])

    def test_year_rolls_on_july_first(self):
        self.assertEqual(weather.window(date(2026, 6, 30)), (date(2015, 1, 1), date(2024, 12, 31)))
        self.assertEqual(weather.window(date(2026, 7, 1)), (date(2016, 1, 1), date(2025, 12, 31)))

    def test_validate_real_seed_and_reject_corrupt_metrics(self):
        self.assertEqual(weather.validate(self.seed), self.end)
        for key, value in [("rain_days", 32), ("low_c", 80), ("month", 13)]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                case = copy.deepcopy(self.seed)
                case["cities"][0]["months"][0][key] = value
                weather.validate(case)
        case = copy.deepcopy(self.seed)
        case["as_of"] = case["upstream"]["retrieved_on"]
        with self.assertRaises(ValueError):
            weather.validate(case)

    def test_check_and_current_snapshot_do_not_collect(self):
        def unexpected(*_):
            self.fail("check and fresh snapshots must not access the network")

        current = date(self.end.year + 1, 7, 1)
        self.assertIn("Validated", weather.refresh(weather.SNAPSHOT, current, check=True, collector=unexpected))
        self.assertIn("no network", weather.refresh(weather.SNAPSHOT, current, collector=unexpected))

    def test_failure_retains_existing_snapshot_bytes(self):
        def bad_source(start, end, today):
            city = weather.CITIES[0]
            invalid = response(city, start, end)
            invalid["header"]["sources"] = ["GEOS-IT"]
            with patch.object(weather, "CITIES", (city,)):
                return weather.collect(start, end, today, fetch=lambda _: invalid)

        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / "snapshot.json"
            initial = weather.SNAPSHOT.read_bytes()
            path.write_bytes(initial)
            due = date(self.end.year + 2, 7, 1)
            with self.assertRaisesRegex(ValueError, "unexpected POWER metadata"):
                weather.refresh(path, due, collector=bad_source)
            self.assertEqual(path.read_bytes(), initial)


if __name__ == "__main__":
    unittest.main()
