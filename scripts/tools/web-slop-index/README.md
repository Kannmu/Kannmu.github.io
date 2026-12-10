# Web Slop Index data

## Run

Python 3.10+; no packages or API keys required. From the repository root:

```shell
python scripts/tools/web-slop-index/refresh.py
python scripts/tools/web-slop-index/refresh.py --check
python -m unittest discover -s scripts/tools/web-slop-index
```

The first command appends closed UTC weeks to [the snapshot](../../../src/data/site/web_slop_index.json) and retries gaps in the last eight weeks. Each new week becomes eligible Wednesday at 00:00 UTC, two days after it closes, so weekend arXiv submissions have time to be announced. When no eligible weeks are missing, the refresh makes no network requests and does not change the file. `--check` checks the frozen reference checksums and recomputes published metrics offline.

Use `--backfill` to retry every missing week, `--as-of YYYY-MM-DD` to specify a UTC cutoff and bypass the two-day grace, or `--output PATH` to rebuild into a separate file. A week is closed when the following Monday starts in UTC. For example, an explicit as-of date of `2026-11-29` includes weeks through `2026-11-16`; `2026-11-30` also includes `2026-11-23`.

```shell
python scripts/tools/web-slop-index/refresh.py --backfill --as-of 2026-11-29 --cache-dir scripts/tools/web-slop-index/.cache
```

Use the optional ignored `.cache` directory to resume a backfill without refetching successful source-weeks. It contains downloaded comments and abstracts; only aggregate counts and reference pair lists go in Git. A failed source-week is absent, not a zero. If both sources are temporarily unavailable and there are pending weeks, the refresh exits nonzero without writing the snapshot. `--build-reference` initializes reference files only when the manifest is absent; regular updates use the existing frozen sets.

## Sampling

Weeks begin `2022-01-03`; a week label is its inclusive Monday UTC start.

- **Hacker News:** [Algolia HN Search API](https://hn.algolia.com/api), `search_by_date` for public comments, no keywords. The newest 100 or fewer entries from each one-hour UTC interval: Monday 00:00, Wednesday 06:00, Friday 12:00, Sunday 18:00. Count only comments with words after cleaning.
- **arXiv:** [arXiv API](https://info.arxiv.org/help/api/user-manual.html), `cat:cs.CL`, including cross-lists. Request up to four weeks at a time, page through the entire range, and separate results by original UTC submission week. Use up to 240 abstracts per week, ordered by the SHA-256 of `web-slop-index/v1/arxiv/<Monday>/<arXiv ID without version>` and then by ID. Use the abstract as returned by the API. Requests start at least three seconds apart, including retries.

## Measures

- **Index:** Count exact, case-folded matches to the 21 focal inflected word forms in [Juzek & Ward, COLING 2025, Appendix A, Table 2](https://aclanthology.org/2025.coling-main.426/). The panel is identical for both sources. `rate = 10,000 * matches / words`; `index = 100 * rate / baseline_rate`. The baseline pools the raw counts of all 2022-labeled weeks for that source. Rates use nine decimals; the index uses one decimal and is calculated from the unrounded counts. `term_counts` lists only forms with at least one occurrence in that week.
- **Unseen pairs:** The fraction of adjacent token pairs not seen in the corresponding frozen reference, counting occurrences rather than unique pairs (`unseen_rate = 100 * unseen / pairs`, six decimals). This adapts the unattested-pair measure from [arXiv:2610.29162v1, section 3.1](https://arxiv.org/html/2610.29162v1). Each reference uses the same sampling rules as its series, but only 13 weeks from `2021-10-04` inclusive to `2022-01-03` exclusive. The [reference manifest](references.json) records their sizes and digests; each gzip contains one sorted, unique UTF-8 pair per line.
- **Tokens:** Normalize with Unicode NFKC and case folding; match letter runs, keeping internal apostrophes. Strip URLs from both sources, HTML and code from HN comments, and delimited TeX math from arXiv abstracts. Do not count pairs across simple sentence, paragraph or document boundaries. Apply the same rules to each reference and its series.
- **Rolling:** Pool raw counts from the labeled week and its three immediately preceding weeks before computing rates. This is `null` when an observation is missing anywhere in the four weeks. `through` is the most recent observed week across the two sources.
