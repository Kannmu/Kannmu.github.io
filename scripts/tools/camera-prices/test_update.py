import json
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import patch

import update

TODAY = date(2026, 11, 29)


class CameraPricesTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.models = update.model_catalog()

    def test_preserves_legacy_order_and_values(self):
        data = update.archive(self.models)
        original = update.read_json(update.ROOT / "public" / "Data" / "Data.json")
        self.assertEqual(data["asOf"], "2024-10-05")
        self.assertEqual(len(data["series"]), 36)
        self.assertEqual(sum(map(len, data["series"].values())), 756)
        self.assertEqual(data["series"]["fujifilm-x-t30"], original["富士"]["富士XT30"])

    def test_window_handles_year_rollover(self):
        self.assertEqual(update.window_dates("Dec 10–Feb 5, 2026"), ("2025-12-10", "2026-02-05"))
        self.assertEqual(update.window_dates("Aug 28 to Nov 25, 2026"), ("2026-08-28", "2026-11-25"))

    def test_film_midpoint_is_not_a_median(self):
        text = 'slug,currency,low,high,mid,sales,window,includes,checked_on\ncanon-ae-1,USD,120,190,155,58,"Aug 22 to Nov 20, 2026",with a 50mm lens,2026-11-26\n'
        slug, market, row = update.film(text, self.models, TODAY)[0]
        self.assertEqual((slug, market, row["scope"]), ("canon-ae-1", "us-sold", "lens50"))
        self.assertNotIn("median", row)

    def test_film_export_only_accepts_explicit_export_paths(self):
        html = '<a href="/prices/lastroll-used-prices-2026-q3.csv">Old</a><a href="https://other.example/prices/lastroll-used-prices-2050-q4.csv">Other host</a><a href="/prices/lastroll-used-prices-2026-q4.csv">Current</a>'
        self.assertEqual(update.film_export(html), "https://lastroll.co/prices/lastroll-used-prices-2026-q4.csv")

    def test_feed_separates_sold_and_asking(self):
        row = dict(model="ricoh-gr-iii", kind="sold", date="2026-11-29", median=6000, p25=5700, p75=6300,
                   count=31, scope="fixed", start="2026-11-28", end="2026-11-29", private="not published")
        data = dict(schema=1, market="xianyu-cn", currency="CNY", observations=[row, {**row, "kind": "ask"}])
        market = {"models": {}}
        records = update.xianyu(json.dumps(data), self.models, TODAY)
        update.merge(market, records)
        update.merge(market, records)
        self.assertEqual(set(market["models"]["ricoh-gr-iii"]), {"cn-sold", "cn-ask"})
        self.assertEqual(len(market["models"]["ricoh-gr-iii"]["cn-sold"]), 1)
        self.assertNotIn("private", str(market))
        data["currency"] = "USD"
        with self.assertRaises(ValueError):
            update.xianyu(json.dumps(data), self.models, TODAY)

    def test_invalid_dates_price_ranges_and_duplicates_rejected(self):
        for observed, low, high, count in [("2026-12-01", 900, 1100, 20), ("2026-11-28", 1500, 1100, 20),
                                            ("2026-11-28", 900, 1100, 20.5), ("2026-11-28", "NaN", 1100, 20)]:
            with self.subTest(observed=observed, low=low, high=high, count=count), self.assertRaises(ValueError):
                update.point("soldcomps", observed, low, high, count, "fixed", TODAY)
        record = ("ricoh-gr-iii", "us-sold", update.point("soldcomps", "2026-11-28", 900, 1100, 20, "fixed", TODAY))
        market = {"models": {}}
        with self.assertRaises(ValueError):
            update.merge(market, [record, record])
        self.assertEqual(market["models"], {})

    def test_outage_keeps_previous_observations(self):
        data = update.read_json(update.OUTPUT)
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "market.json"
            with patch.object(update, "OUTPUT", path), patch.object(update, "fetch_text", side_effect=ValueError("unreachable")), \
                    patch.dict(update.os.environ, {"XIANYU_CAMERA_FEED_URL": ""}):
                update.write_market(data)
                self.assertTrue(update.update(self.models, max(TODAY, date.today())))
                result = update.read_json(path)
        self.assertEqual(result["models"], data["models"])
        self.assertTrue(all(result["sources"][source]["status"] == "unavailable" for source in ("soldcomps", "retro", "film")))


if __name__ == "__main__":
    unittest.main()
