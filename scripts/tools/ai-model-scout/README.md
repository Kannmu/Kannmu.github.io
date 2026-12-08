# AI Model Scout

- English: `/tools/ai-model-scout/`; Simplified Chinese: `/tools/ai-model-scout/zh/`.
- Jekyll renders the recommendations, leading writing results and sources from the checked-in snapshot. The browser fetches the same data as JSON to enable search, custom workloads, evidence details and CSV export. No visitor API key or external data request is needed.

## Refresh and publish

[Refresh AI model rankings](../../../.github/workflows/ai-model-scout-refresh.yml) runs daily at 05:41 UTC (13:41 in China) on the repository's default branch and can also be run from Actions. It validates input, pushes only the updated [data snapshot](../../../docs/_data/ai_model_scout.json), then requests a Pages build from `/docs`. Never use a force push. Upstream failures, schema changes and dated regressions retain the last good snapshot. If only the Pages build failed, dispatch the workflow with `rebuild_only` on the default branch to retry publication. The repository must allow Actions to write the default branch and request a Pages build.

Local refresh from the repository root (Python 3.12, Node 22+):

```sh
python -m pip install pyarrow==23.0.1
python -m unittest discover -s scripts/tools/ai-model-scout
python scripts/tools/ai-model-scout/refresh.py
node --test scripts/tools/ai-model-scout/ranking.test.mjs
node scripts/tools/cli.mjs check
```

The refresh uses the [official Arena leaderboard dataset](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset) (CC BY 4.0), `text_style_control/latest` for creative writing and text coding, and `webdev/latest` for web development. Writing is Arena's rating; coding averages the two per-board rank percentiles. All rated entries have at least 100 votes on the applicable benchmark. Only identical Arena configuration IDs are merged across benchmarks.

Rates are selected first-party input/output prices in USD per million text tokens from the [Models.dev catalog](https://models.dev/api.json) ([MIT notice](../../../docs/tools/ai-model-scout/models-dev-license.txt)). Rates must match a known model and supported reasoning configuration; missing or ambiguous matches aren't priced. Default coding value filters to models within eight points of the highest combined coding score and sorts by cost for 100 tasks (10K input + 2K output tokens each). A model may qualify for writing or coding with no price. Artificial Analysis is an external reference; its API data is not fetched or republished without permission.

The browser view uses [one reusable standalone layout](../../../docs/_layouts/standalone-tool.html), a shared [page partial](../../../docs/_includes/ai-model-scout.html) and a [bilingual copy dictionary](../../../docs/_data/ai_model_scout_copy.yml). Both language versions are canonical and in the Jekyll sitemap. The [site discovery index](../../../docs/llms.txt) and [catalog JSON](https://kannmu.com/tools/catalog.json) link to the benchmark's [citation guide](../../../docs/tools/ai-model-scout/llms.txt) and [snapshot API](../../../docs/tools/ai-model-scout/data.json). Use the Jekyll build, not `cli.mjs publish`, for this data-driven tool.
