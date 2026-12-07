"""Offline checks for ranking, exact identity, and last-good publication."""

from contextlib import redirect_stderr
from copy import deepcopy
from datetime import date
import io
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import refresh


TODAY = date(2026, 11, 29)
STAMP = "2026-11-22"


def arena_row(name, rating=1200, category="creative_writing", votes=100, **overrides):
    return {"category": category, "model_name": name, "organization": "openai",
            "leaderboard_publish_date": STAMP, "vote_count": votes, "rank": 1,
            "rating": rating, "rating_lower": rating - 10, "rating_upper": rating + 10, **overrides}


def offer(api_id, name, **overrides):
    return {"id": api_id, "name": name, "release_date": "2026-11-01", "reasoning": True,
            "reasoning_options": [{"type": "effort", "values": ["high", "xhigh"]}],
            "modalities": {"input": ["text"], "output": ["text"]},
            "cost": {"input": 0.6, "output": 2}, **overrides}


def price_catalog(*models):
    data = {key: {"id": key, "models": {}} for key in ("openai", "google", "anthropic")}
    data["openai"]["models"] = {model["id"]: model for model in models}
    return refresh.catalog_rows(data, TODAY)


def assemble(rows, catalog=None):
    boards = {axis: refresh.board(rows, category, TODAY) for axis, category in
              zip(refresh.AXES, ("creative_writing", "coding", "overall"))}
    return refresh.assemble(boards, catalog or {}, TODAY.isoformat())


def complete_snapshot():
    names = [f"Model {i:02}" for i in range(30)]
    return assemble([arena_row(name, 1700 - i, category=category) for i, name in enumerate(names)
                     for category in ("creative_writing", "coding", "overall")],
                    price_catalog(*(offer(refresh.key(name), name) for name in names)))


class ArenaTests(unittest.TestCase):
    def test_ranking_uses_rating_ties_and_votes(self):
        rows = [arena_row("Beta"), arena_row("Alpha"), arena_row("Low", 1000),
                arena_row("Ineligible", 1900, votes=99), arena_row("Unranked", 2000, rank=None),
                arena_row("Other", 9000, category="overall", leaderboard_publish_date="2026-11-25")]
        stamp, ranked = refresh.board(rows, "creative_writing", TODAY)
        self.assertEqual(stamp, STAMP)
        self.assertEqual({k: metric["percentile"] for k, (_, metric) in ranked.items()},
                         {"Alpha": 75.0, "Beta": 75.0, "Low": 0.0})
        only = refresh.board(rows[:1], "creative_writing", TODAY)[1]
        self.assertEqual(only["Beta"][1]["percentile"], 50.0)

    def test_duplicate_conflict_is_not_assigned_either_score(self):
        rows = [arena_row("Duplicate"), arena_row("Duplicate", 1000), arena_row("Clean"), arena_row("Clean")]
        with redirect_stderr(io.StringIO()) as log:
            _, ranked = refresh.board(rows, "creative_writing", TODAY)
        self.assertEqual(list(ranked), ["Clean"])
        self.assertIn("skipping conflicting Arena rows for 'Duplicate'", log.getvalue())

    def test_invalid_evidence_fails_instead_of_quietly_ranking(self):
        for changes in ({"rating": float("nan")}, {"rating_lower": 1400}, {"votes": 100.5},
                        {"leaderboard_publish_date": "2026-12-01"}, {"leaderboard_publish_date": "20261122"}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                refresh.board([arena_row("Model", **changes)], "creative_writing", TODAY)
        with self.assertRaisesRegex(ValueError, "single published date"):
            refresh.board([arena_row("Alpha"), arena_row("Beta", leaderboard_publish_date="2026-11-21")],
                          "creative_writing", TODAY)

    def test_parquet_reads_expected_types_and_rejects_missing_column(self):
        import pyarrow as arrow
        from pyarrow.parquet import write_table

        row = arena_row("Model", votes=123.0)
        for omit in (None, "rating"):
            with self.subTest(omit=omit):
                payload = io.BytesIO()
                write_table(arrow.Table.from_pylist([{k: v for k, v in row.items() if k != omit}]), payload)
                if omit:
                    with self.assertRaisesRegex(ValueError, "missing required Parquet column rating"):
                        refresh.parquet_rows(payload.getvalue())
                else:
                    self.assertEqual(refresh.parquet_rows(payload.getvalue()), [row])


class PricingTests(unittest.TestCase):
    def test_exact_names_and_verified_efforts_do_not_collapse_variants(self):
        book = price_catalog(offer("nova-7.2", "Nova 7.2"), offer("nova-7.2-pro", "Nova 7.2 Pro"))
        expected = {"input": 0.6, "output": 2, "slug": "openai/nova-7.2"}
        for name in ("Nova 7.2", "openai/nova-7.2", "Nova 7.2 (High)", "Nova 7.2 (xHigh)"):
            with self.subTest(name=name):
                self.assertEqual(refresh.model_price(name, "openai", STAMP, book), expected)
        for name in ("Nova 7.2 (Max)", "Nova 7.2 (High, 20261101)", "Nova 7.2 (Codex Harness)",
                     "Nova 7.2 Preview", "Nova 7.2 (20261101)", "Nova 72"):
            with self.subTest(name=name):
                self.assertIsNone(refresh.model_price(name, "openai", STAMP, book))
        self.assertIsNone(refresh.model_price("Nova 7.2", "google", STAMP, book))
        self.assertIsNone(refresh.model_price("openai/nova-7.2", "", STAMP, book))
        self.assertEqual(refresh.default_cost(expected), 1.0)

    def test_missing_cost_tiers_rollovers_and_ambiguous_aliases_remain_unpriced(self):
        book = price_catalog(
            offer("future", "Future", release_date="2026-11-24"),
            offer("rolling", "Rolling", canonical_model_id="openai/different-revision"),
            offer("third-party", "Third Party", canonical_model_id="somebody/third-party"),
            offer("no-cost", "No Cost", cost={"input": 0, "output": 0}),
            offer("tier-only", "Tier Only", cost={"tiers": [{"input": 0, "output": 2}]}),
            offer("unstable", "Unstable", status="beta"),
            offer("model-latest", "Model Latest"),
            offer("model-promo", "Model Promo"),
            offer("bad-rate", "Bad Rate", cost={"input": float("inf"), "output": 2}),
            offer("audio", "Audio", modalities={"input": ["text"], "output": ["audio"]}),
            offer("v1", "Same Name"), offer("v2", "Same Name", reasoning=False),
        )
        for name in ("Future", "Rolling", "Third Party", "No Cost", "Tier Only", "Unstable", "Model Latest",
                     "Model Promo", "Bad Rate", "Audio", "Same Name", "Same Name (High)"):
            with self.subTest(name=name):
                self.assertIsNone(refresh.model_price(name, "openai", STAMP, book))


class SnapshotTests(unittest.TestCase):
    def test_exact_id_union_preserves_missing_evidence_and_unpriced_leader(self):
        rows = [arena_row("Zulu", 1800), arena_row("Alpha", 1800),
                arena_row("Unpriced (High)", 1650, "coding"), arena_row("Unpriced (High)", 1600, "overall"),
                arena_row("Nova 7.2 (High)", 1500, "coding"), arena_row("Nova 7.2 (xHigh)", 1300, "overall")]
        snapshot = assemble(rows, price_catalog(offer("nova-7.2", "Nova 7.2")))
        self.assertEqual([m["id"] for m in snapshot["models"]],
                         ["Alpha", "Zulu", "Nova 7.2 (High)", "Nova 7.2 (xHigh)", "Unpriced (High)"])
        models = {m["id"]: m for m in snapshot["models"]}
        self.assertIsNone(models["Nova 7.2 (High)"]["codingScore"])
        self.assertIsNone(models["Nova 7.2 (xHigh)"]["codingScore"])
        self.assertEqual(models["Unpriced (High)"]["codingScore"], 100)
        self.assertIsNone(models["Unpriced (High)"]["price"])
        self.assertEqual(snapshot["leaders"], {"writing": "Alpha", "coding": "Unpriced (High)", "value": None})
        refresh.validate(snapshot, TODAY)

    def test_value_cutoff_uses_unpriced_best_and_exact_tiebreakers(self):
        models = [{"id": name, "writing": None, "codingScore": score, "defaultCost": cost}
                  for name, score, cost in [("Best", 99.38, None), ("Below", 91.37, 0.01), ("Boundary", 91.38, 2),
                                            ("Above Z", 93, 2), ("Above A", 93, 2), ("Too Expensive", 97, 3)]]
        self.assertEqual(refresh.leaders(models), {"writing": None, "coding": "Best", "value": "Above A"})
        self.assertEqual(refresh.leaders(models[:3])["value"], "Boundary")

    def test_publish_rejects_regression_join_drift_and_schema_drift(self):
        current = complete_snapshot()
        with TemporaryDirectory() as folder:
            output = Path(folder) / "snapshot.json"
            self.assertTrue(refresh.publish(output, current, TODAY))
            before = output.read_bytes()
            self.assertEqual(json.loads(before), current)
            self.assertEqual(len(before.splitlines()), 1)
            self.assertFalse(refresh.publish(output, current, TODAY))

            regression = deepcopy(current)
            regression["dates"]["webdev"] = "2026-11-21"
            drift = deepcopy(current)
            for model in drift["models"]:
                model["price"]["slug"] = f"replaced/{refresh.key(model['id'])}"
            wrong_schema = deepcopy(current)
            del wrong_schema["models"][0]["price"]
            for snapshot, message in ((regression, "date regressed"), (drift, "price join: join drift"),
                                      (wrong_schema, "invalid models")):
                with self.subTest(message=message), self.assertRaisesRegex(ValueError, message):
                    refresh.publish(output, snapshot, TODAY)
                self.assertEqual(output.read_bytes(), before)

    def test_atomic_replacement_failure_leaves_original_and_no_temp_file(self):
        current = complete_snapshot()
        with TemporaryDirectory() as folder:
            output = Path(folder) / "snapshot.json"
            self.assertTrue(refresh.publish(output, current, TODAY))
            before = output.read_bytes()
            updated = deepcopy(current)
            updated["dates"]["webdev"] = "2026-11-23"
            with patch.object(refresh.os, "replace", side_effect=OSError("write failed")) as replace:
                with self.assertRaisesRegex(OSError, "write failed"):
                    refresh.publish(output, updated, TODAY)
            self.assertEqual(replace.call_args.args[0].parent, output.parent)
            self.assertEqual(output.read_bytes(), before)
            self.assertEqual(list(output.parent.iterdir()), [output])
            self.assertTrue(refresh.publish(output, updated, TODAY))


if __name__ == "__main__":
    unittest.main()
