"""Offline tests for sampling, arithmetic and snapshot refresh."""

from copy import deepcopy
from datetime import date, datetime
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch
from urllib.error import URLError
from urllib.parse import parse_qs, urlsplit

import metrics
import refresh
import sample
from sample import START, UTC, WEEK


def observed(matches=1, words=100, unseen=25):
    return {"texts": 5, "words": words, "matches": matches, "pairs": words - 10, "unseen": unseen,
            "term_counts": {"delve": matches} if matches else {}}


def records(source):
    return [("1", "We delve into an intricate topic." if source == "hn" else "This abstract underscores a result.")]


class MetricsTests(unittest.TestCase):
    def test_normalization_and_boundaries(self):
        hn = "<p>DELVE &amp; showcases!<p>Don&#8217;t go <code>realm</code> too far.<br>www.example.com"
        arxiv = "Ｃareful work $\\alpha derivation$ is useful.\nNext sentence."
        self.assertEqual(list(metrics.token_segments("hn", hn)), [["delve", "showcases"], ["don't", "go", "too", "far"]])
        self.assertEqual(list(metrics.token_segments("arxiv", arxiv)), [["careful", "work", "is", "useful"], ["next", "sentence"]])
        self.assertEqual(list(metrics.token_segments("hn", "<p>under<b>score</b> this<p>example")), [["underscore", "this"], ["example"]])

    def test_reference_pairs_and_repeated_unseen_occurrences(self):
        known, info = metrics.reference_pairs("hn", [("1", "Known pair. Another line."), ("2", "KNOWN pair.")])
        self.assertEqual(known, {"known pair", "another line"})
        self.assertEqual(info, {"texts": 2, "words": 6, "pairs": 3, "distinct_pairs": 2})
        counts = metrics.measure("hn", [("a", "Known pair. New pair."), ("b", "New pair! DELVE"), ("c", "<pre>nothing</pre>")], known)
        self.assertEqual(counts, {"texts": 2, "words": 7, "matches": 1, "pairs": 3, "unseen": 2, "term_counts": {"delve": 1}})

    def test_fixed_exact_word_forms(self):
        counts = metrics.measure("arxiv", [("a", "Delve delve delved delving delver showcased emphasizing emphasising")], set())
        self.assertEqual(counts["term_counts"], {"delve": 2, "delved": 1, "delving": 1, "emphasizing": 1})
        self.assertEqual(len(metrics.MARKERS), 21)


class SamplingTests(unittest.TestCase):
    def test_utc_weeks_and_batches(self):
        self.assertEqual(sample.week_start(date(2026, 11, 29)) - WEEK, date(2026, 11, 16))
        self.assertEqual(sample.week_start(date(2026, 11, 30)) - WEEK, date(2026, 11, 23))
        days = list(sample.weeks(START, START + 7 * WEEK))
        self.assertEqual(list(sample.batches([*days[:5], days[6]])), [days[:4], days[4:5], days[6:]])

    def test_live_grace_starts_on_wednesday_and_explicit_as_of_bypasses_it(self):
        previous_monday, monday = date(2026, 11, 23), date(2026, 11, 30)
        self.assertEqual(refresh.observation_cutoff(None, datetime(2026, 11, 30, tzinfo=UTC)), previous_monday)
        self.assertEqual(refresh.observation_cutoff(None, datetime(2026, 12, 1, 23, 59, tzinfo=UTC)), previous_monday)
        self.assertEqual(refresh.observation_cutoff(None, datetime(2026, 12, 2, tzinfo=UTC)), monday)
        self.assertEqual(refresh.observation_cutoff(monday, datetime(2026, 11, 30, tzinfo=UTC)), monday)
        with self.assertRaisesRegex(ValueError, "future"):
            refresh.observation_cutoff(monday + WEEK, datetime(2026, 11, 30, tzinfo=UTC))

    def test_hn_queries_include_only_timestamps_and_comments(self):
        windows = []

        def fake_fetch(url, decode, label, pacer):
            params = parse_qs(urlsplit(url).query)
            lower, upper = [int(field.split("=")[-1].split("<")[-1]) for field in params["numericFilters"][0].split(",")]
            self.assertEqual(params["tags"], ["comment"])
            self.assertNotIn("query", params)
            self.assertEqual(upper - lower, 3600)
            windows.append(datetime.fromtimestamp(lower, UTC))
            return decode(json.dumps({"nbHits": 1, "hits": [{"objectID": str(lower), "created_at_i": lower,
                                                              "comment_text": "one comment"}]}).encode())

        with patch.object(sample, "fetch", side_effect=fake_fetch):
            self.assertEqual(len(sample.HN().sample(START)), 4)
        self.assertEqual([(stamp.weekday(), stamp.hour) for stamp in windows], list(sample.HN_STRATA))

    def test_hn_rejects_incomplete_or_out_of_window_results(self):
        bad = {"nbHits": 2, "hits": [{"objectID": "1", "created_at_i": 5, "comment_text": "hello"}]}
        with self.assertRaisesRegex(ValueError, "incomplete"):
            sample.hn_hits(json.dumps(bad), 0, 10)
        bad["nbHits"] = 1
        with self.assertRaisesRegex(ValueError, "out-of-window"):
            sample.hn_hits(json.dumps(bad), 0, 5)

    def test_arxiv_parses_and_paginates_complete_batches(self):
        pages = {
            0: [("2201.00020v1", "2022-01-03T23:10:00Z"), ("2201.00021v2", "2022-01-09T23:59:45Z")],
            2: [("2201.00100v3", "2022-01-10T00:00:00Z")],
        }

        def fake_fetch(url, decode, label, pacer):
            query = parse_qs(urlsplit(url).query)
            self.assertEqual(pacer.seconds, 3.0)
            self.assertEqual(query["search_query"], ["cat:cs.CL AND submittedDate:[202201030000 TO 202201162359]"])
            start = int(query["start"][0])
            entries = "".join(f"<entry><id>http://arxiv.org/abs/{ident}</id><published>{stamp}</published>"
                              '<summary>Actual summary text</summary><category term="cs.LG"/><category term="cs.CL"/></entry>'
                              for ident, stamp in pages[start])
            xml = ('<feed xmlns="http://www.w3.org/2005/Atom" xmlns:o="http://a9.com/-/spec/opensearch/1.1/">'
                   f'<o:totalResults>3</o:totalResults><o:startIndex>{start}</o:startIndex>{entries}</feed>')
            return decode(xml)

        # An October publication/version time is not used to pick its identity or week.
        with patch.object(sample, "fetch", side_effect=fake_fetch) as fetch, patch.object(sample, "ARXIV_PAGE", 2), \
                patch.object(sample, "ARXIV_SAMPLE", 1):
            rows = sample.Arxiv().sample([START, START + WEEK])
        self.assertEqual(fetch.call_count, 2)
        self.assertEqual(rows[START][0][0], min(("2201.00020", "2201.00021"), key=lambda ident: sample.arxiv_rank(START, ident)))
        self.assertEqual(rows[START + WEEK], [("2201.00100", "Actual summary text")])

    def test_fetch_retries_timeout_with_pacing(self):
        response = Mock()
        response.__enter__ = Mock(return_value=response)
        response.__exit__ = Mock(return_value=False)
        response.status = 200
        response.geturl.return_value = "https://example.org/"
        response.read.return_value = b"{}"
        pacer = Mock()
        with patch.object(sample, "urlopen", side_effect=[URLError("timeout"), response]), patch.object(sample.time, "sleep"):
            self.assertEqual(sample.fetch("https://example.org/", json.loads, "sample", pacer), {})
        self.assertEqual(pacer.wait.call_count, 2)


class SnapshotTests(unittest.TestCase):
    def setUp(self):
        self.stamp = "2022-03-01T00:00:00Z"
        self.series = {source: {START + i * WEEK: observed(i, 100 * (i + 1)) for i in range(4)} for source in refresh.SOURCES}

    def test_pooled_rates_and_rolling_counts(self):
        data = refresh.build_snapshot(self.series, self.stamp)
        self.assertEqual(refresh.validate_snapshot(data), self.series)
        rows = data["sources"][0]["weeks"]
        self.assertEqual([r["rolling"] is None for r in rows], [True, True, True, False])
        self.assertEqual(data["sources"][0]["baseline_rate"], 60)
        self.assertEqual(rows[3]["index"], 125)
        self.assertEqual(rows[3]["rolling"], {"texts": 20, "words": 1000, "matches": 6, "pairs": 960, "unseen": 100,
                                             "rate": 60, "index": 100, "unseen_rate": 10.416667})

    def test_missing_week_breaks_rolling(self):
        expected = self.series["hn"].pop(START + WEEK)
        self.series["hn"][START + 4 * WEEK] = expected
        self.series["hn"][START + 5 * WEEK] = expected
        data = refresh.build_snapshot(self.series, self.stamp)
        hn = data["sources"][0]["weeks"]
        self.assertIsNone(hn[-2]["rolling"])
        self.assertIsNotNone(hn[-1]["rolling"])

    def test_validation_rejects_wrong_math_count_dates_and_metadata(self):
        data = refresh.build_snapshot(self.series, self.stamp)
        for key, value in (("rate", 999), ("matches", True), ("week", "2022-03-07"), ("unseen", -1), ("rolling", {})):
            with self.subTest(key=key):
                tampered = deepcopy(data)
                tampered["sources"][0]["weeks"][0][key] = value
                with self.assertRaises(ValueError):
                    refresh.validate_snapshot(tampered)
        data["through"] = "2022-02-28"
        with self.assertRaisesRegex(ValueError, "metadata"):
            refresh.validate_snapshot(data)

    def test_backfill_retries_older_gaps(self):
        through = START + 15 * WEEK
        observations = {through: observed()}
        self.assertNotIn(START, refresh.missing_weeks(observations, through + WEEK, False))
        self.assertIn(START, refresh.missing_weeks(observations, through + WEEK, True))

    def test_refresh_is_idempotent_and_recovers_partial_fetch(self):
        with TemporaryDirectory() as directory:
            output = Path(directory) / "snapshot.json"
            references = {"hn": set(), "arxiv": set()}
            as_of = START + WEEK
            now = datetime(2022, 3, 1, tzinfo=UTC)

            def good_collect(source, days, cache):
                return {day: records(source) for day in days}, {}

            with patch.object(refresh, "collect", side_effect=good_collect):
                refresh.update(output, references, None, as_of, False, now)
            first_bytes = output.read_bytes()
            with patch.object(refresh, "collect") as collect:
                refresh.update(output, references, None, as_of, False, now)
                collect.assert_not_called()
            self.assertEqual(first_bytes, output.read_bytes())

            def partial_collect(source, days, cache):
                return good_collect(source, days, cache) if source == "hn" else ({}, {days[0]: "timeout"})

            with patch.object(refresh, "collect", side_effect=partial_collect):
                refresh.update(output, references, None, as_of + WEEK, False, now)
            partial = refresh.validate_snapshot(json.loads(output.read_bytes()))
            self.assertEqual([len(rows) for rows in partial.values()], [2, 1])
            with patch.object(refresh, "collect", side_effect=good_collect) as collect:
                refresh.update(output, references, None, as_of + WEEK, False, now)
                collect.assert_called_once_with("arxiv", [as_of], None)
            final = refresh.validate_snapshot(json.loads(output.read_bytes()))
            self.assertEqual([len(rows) for rows in final.values()], [2, 2])

    def test_reference_bundle_is_frozen_and_integrity_checked(self):
        with TemporaryDirectory() as directory:
            path = Path(directory)
            with patch.object(refresh, "collect", side_effect=lambda source, days, cache: ({d: records(source) for d in days}, {})):
                refresh.build_references(path, None)
            known = refresh.read_references(path)
            self.assertIn("we delve", known["hn"])
            self.assertNotIn("we delve", known["arxiv"])
            with self.assertRaisesRegex(ValueError, "already frozen"):
                refresh.build_references(path, None)
            (path / refresh.ref_file("hn")).write_bytes(b"changed")
            with self.assertRaisesRegex(ValueError, "checksum"):
                refresh.read_references(path)


if __name__ == "__main__":
    unittest.main()
