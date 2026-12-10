# China holiday planner data

Run from the repository root:

```sh
node scripts/tools/china-holiday-planner/refresh.mjs
node scripts/tools/china-holiday-planner/refresh.mjs --check
node --test scripts/tools/china-holiday-planner/*.test.mjs
```

The default refresh uses a validated snapshot to reuse finished years and checks the current and next available national schedules. Run `--recheck-all` to compare every covered year against its sources. Unpublished years do not produce calendar data. A missing known year, non-404 fetch error, shorter/invalid notice or mismatched dates causes a nonzero exit and preserves the last snapshot. GitHub and gov.cn require no credentials. Where your machine requires an environment proxy, set `NODE_USE_ENV_PROXY=1` (Node.js 24+).

NateScarlet/holiday-cn publishes annual MIT-licensed calendar entries. The collector verifies each holiday/rest date and make-up day against the linked State Council notice on gov.cn, then stores normalized calendar facts and links, not the notice text. An official “off date” is any day in the announced break (including shifted rest days), not just the statutory days themselves. The latest notice publication date is `as_of`; successful unchanged runs do not rewrite the data. Both the browser and the static example generator use the same civil-date planner.

Keep `src/data/site/china_holiday_planner.json` checked in. Astro builds the two pages and exports `data.json` and `llms.txt` from it. Shape and parser checks are fail-closed; an upstream format change can require updating the parser. The collector discovers a new year after both upstream calendar JSON and the official notice are available.
