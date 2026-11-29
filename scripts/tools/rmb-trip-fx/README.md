# RMB travel FX

Run from the repository root using Python 3.10+ and Node 20+:

```sh
python scripts/tools/rmb-trip-fx/refresh.py
python scripts/tools/rmb-trip-fx/refresh.py --check
python -B -m unittest discover -s scripts/tools/rmb-trip-fx -p 'test_*.py'
node --test scripts/tools/rmb-trip-fx/ui.test.mjs
```

The refresh checks the ECB daily XML before requesting the full ECB historical XML (gzip when offered). It expects both feeds to agree on the latest date and rates. The archive must reach before the 90-calendar-day cutoff so that the available window does not depend on the timing of a rolling download. Windows count back 29 or 89 calendar days from the latest ECB publication date, inclusive. They use actual published business-day observations without filling weekends or closing days.

The JSON snapshot keeps the original rates as decimal strings (local units per EUR), including a synthetic EUR identity of `1`. Derived CNY per local unit divides the source CNY/EUR by the destination units/EUR. Local units per CNY are the reciprocal. Both direction ranges are calculated from the same observations. Local meal and hotel amounts are fixed budgeting examples. The calculator uses the same snapshot as the HTML facts and the `data.json` and `llms.txt` endpoints.

An unchanged publication date leaves the file untouched. Regressed dates, disagreement, missing required rates or a failed download or validation stop the refresh. A changed snapshot is validated and published by a same-directory atomic replace. `--check` reads only the local snapshot and recomputes its metadata, conversions and ranges from its stored observations.

The [ECB copyright and reuse terms](https://www.ecb.europa.eu/services/using-our-site/disclaimer/html/index.en.html#c) permit free reuse with accurate data, attribution, and explicit notice of modifications. The tool attributes the ECB and identifies the CNY cross-rate calculations. Terms also require notice that ECB data is freely available if it is incorporated in a sold document; business or promotional links must open the ECB site outside a frame.
