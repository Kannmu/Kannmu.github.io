# AI OSS Reality Check collector

Run from the repository root with Python 3.9 or newer. The collector uses only the standard library.

```sh
python scripts/tools/ai-oss/refresh.py
python scripts/tools/ai-oss/refresh.py --check
python -m unittest discover -s scripts/tools/ai-oss
```

The first command refreshes the [snapshot](../../../src/data/site/ai_oss.json); `--check` validates it without network access or writes. Set `GH_TOKEN` in GitHub Actions for authenticated GitHub REST requests. The token is sent only to `api.github.com`. Without it, requests use the public quota.

## What gets collected

- **Repositories:** Active public OSS projects from the explicit [seed list](seed.json) plus up to five discoveries. The collector parses [GitHub Trending](https://github.com/trending?since=weekly), then fills spare slots from GitHub searches for `ai-agents`, `rag`, `mcp` and `ai`. `source` records how each repo entered the list. Repository metadata comes from GitHub REST; an exact, bounded repository search can verify names during a core API limit.
- **Packages:** Each row has at most one main package; a package can belong to only one row. Seed entries pin the main package for multi-package repos. A discovered repo's basename is a candidate, not proof: PyPI source/home metadata or the npm `repository` field must link to the exact GitHub owner and repo.
- **Downloads:** [PyPI Stats](https://pypistats.org/api/#apipackagespackagerecent) provides `recent.data.last_week` without explicit dates, so its `weekStart` and `weekEnd` are `null`. The [npm downloads API](https://github.com/npm/registry/blob/master/docs/download-counts.md) provides `last-week` counts and the inclusive dates. A verified zero remains `0`; missing numbers remain `null`. `unmapped` means no package link was confirmed; `unavailable` means a lookup or measurement failed.
- **Issue closure:** `opened` counts issues created on `asOf` and the previous 89 UTC dates; `closed` counts how many of those are closed at collection time. Pull requests never count. `rate` is a percentage, rounded to one decimal. After two API pages the collector switches to GitHub's `is:issue` search totals rather than reporting a partial sample. `empty` has zero counts and a `null` rate; `disabled` and `unavailable` have `null` counts and rate.
- **Score and history:** `gapScore` is `round(100 * stars / (stars + weeklyDownloads), 1)` where the denominator is positive and downloads were measured. Scores at or below 25 are `usage`; scores at or above 75 are `stars`. The snapshot week starts on Monday UTC. A refresh replaces that week's point, keeps up to 26 observed points, and only computes `starChange` across adjacent weeks. No earlier weeks are synthesized.

The collector limits request counts, page depth, response sizes and elapsed time, and observes rate-limit headers. A refresh exits nonzero without replacing the previous snapshot if at most half of the curated seeds have usable repo or download data, failed downloads outnumber or match measured ones, or repo/download coverage drops to half the previous snapshot or less. Individual failed lookups can still be recorded as `unavailable`.

To add a seed, use the canonical GitHub slug, one of `agents`, `rag`, `mcp` or `infra`, the registry, and the one package whose metadata links back. The optional `license` entry is only for an explicitly reviewed repo when GitHub reports `NOASSERTION`; the two entries refer to the upstream [Vercel AI license](https://github.com/vercel/ai/blob/main/LICENSE) and [MCP TypeScript SDK license](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/LICENSE).

## 中文速查

在项目根目录运行第一条命令刷新；第二条离线校验，第三条运行单测。GitHub Actions 使用 `GH_TOKEN`。周键为 UTC 周一；Issue 关闭率衡量最近 90 个 UTC 日期内创建的 Issue 中当前已关闭的比例，不计 Pull Request。下载或仓库覆盖大面积下降时保留旧快照。
