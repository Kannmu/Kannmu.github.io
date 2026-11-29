# AI Policy & Prompt Diff

The English and Simplified Chinese pages, site catalog, and JSON feed use the same published data. The shared refresh workflow checks the sources every six hours and stages normalized text and the JSON together only when they change.

## Maintain the sources

- [sources.json](sources.json) defines official public documents, fetch endpoints, body selectors and content checks. Published documents link to the human-readable sources, even when the collector uses official Markdown or Zendesk JSON.
- [history.json](history.json) pairs dated official versions with reviewed English and Simplified Chinese summaries. For Anthropic, the importer compares the same model and the same prompt variant. Historical dates belong to the publisher; observed dates are UTC capture times.
- `snapshots/` contains the latest normalized text per document. Git stores older snapshots. A new document establishes a baseline; subsequent text diffs create timeline entries. Failed or unexpectedly short responses leave the prior version untouched.

With Node 22+ and curl installed, run from the repo root:

```sh
npm ci --prefix scripts/tools/ai-policy-diff --ignore-scripts
node --test scripts/tools/ai-policy-diff/*.test.mjs
node scripts/tools/ai-policy-diff/refresh.mjs
node scripts/tools/ai-policy-diff/refresh.mjs --check
```

To import new records from the archive manifest, run `node scripts/tools/ai-policy-diff/refresh.mjs --seed-history`. Anthropic's first-party documentation feed can supply those versions if a per-page Markdown endpoint is unavailable. An already downloaded copy of that feed can be supplied through `CLAUDE_DOCS_FEED_PATH` for this manual import.

## Optional summaries

No API key is needed. The collector makes a bilingual summary from the changed text by default. Set the GitHub Actions secret `AI_POLICY_SUMMARY_API_KEY` to enable OpenAI one-sentence summaries. The optional Actions variable `AI_POLICY_SUMMARY_MODEL` overrides `gpt-5-nano`. Only newly changed text excerpts are submitted, with up to four calls per run. Invalid or unavailable API responses fall back to the local summary.
