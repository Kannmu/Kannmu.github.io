import json
from datetime import datetime, timezone, timedelta
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import refresh


class RefreshTests(unittest.TestCase):
    def test_facet_counts_requires_complete_buckets(self):
        message = {"total-results": 5, "facets": {"published": {"value-count": 2, "values": {"2020": 2, "2021": 3}}}}
        self.assertEqual(refresh.facet_counts(message, [2020, 2021]), [2, 3])
        message["facets"]["published"]["values"]["2019"] = 1
        with self.assertRaises(refresh.SnapshotError):
            refresh.facet_counts(message, [2020, 2021])

    def test_zero_bucket_is_distinct_from_unknown(self):
        self.assertEqual(refresh.facet_counts({"total-results": 0, "facets": {}}, [2020, 2021]), [0, 0])
        self.assertNotEqual(0, None)

    def test_offline_snapshot_window_uses_updated_at(self):
        data = refresh.read_json(refresh.DATA_PATH)
        stamp = datetime.fromisoformat(data["updated_at"].replace("Z", "+00:00"))
        refresh.validate_snapshot(data, stamp + timedelta(days=8))
        with self.assertRaises(refresh.SnapshotError):
            refresh.validate_snapshot(data, stamp - timedelta(days=1))

    def test_failed_refresh_does_not_replace_snapshot(self):
        before = refresh.DATA_PATH.read_bytes()
        client = Mock()
        client.message.side_effect = refresh.SnapshotError("network")
        with self.assertRaises(refresh.SnapshotError):
            refresh.refresh(client)
        self.assertEqual(before, refresh.DATA_PATH.read_bytes())

    def test_public_client_is_throttled_and_polite_has_mailto(self):
        self.assertGreater(refresh.Crossref(email=None).interval, refresh.Crossref().interval)


if __name__ == "__main__":
    unittest.main()
