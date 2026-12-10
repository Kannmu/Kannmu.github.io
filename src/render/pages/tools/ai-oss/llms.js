import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsAiOssLlmsTxt({ page, site } = {}) {
  let snapshot;
  snapshot = site.data?.ai_oss;
  return `# AI OSS Reality Check

> Weekly public GitHub stars, PyPI/npm download counts and issue closure rates for open-source AI projects across agents, RAG, MCP and infrastructure.

## Resources

- [Structured snapshot](${new URL('/tools/ai-oss/data.json', site.url).href}): \`schemaVersion\` 1. Latest observation ${snapshot?.asOf ?? ''} (UTC week starting ${snapshot?.week ?? ''}); ${snapshot?.summary?.tracked ?? ''} repositories, ${snapshot?.summary?.scored ?? ''} scores.
- [English dashboard](${new URL('/tools/ai-oss/', site.url).href}): Interactive scatter plot, repository rankings and weekly history.
- [简体中文](${new URL('/tools/ai-oss/zh/', site.url).href}): 同一份数据的中文榜单。

## Field definitions

- \`stars\`: GitHub stargazers at observation time. \`starChange\`: difference from the immediately preceding observed UTC week when present. \`history\` contains only recorded weekly observations.
- \`weeklyDownloads\`: reported seven-day downloads for a single verified package. Use \`package.registry\`, \`package.name\`, \`package.weekStart\` and \`package.weekEnd\` when citing. \`downloadStatus\` distinguishes available, unmapped and temporarily unavailable observations.
- \`issues\`: GitHub issues opened in the last 90 days; \`rate\` is the percentage of that cohort currently closed. Pull requests are excluded. A null \`rate\` is not a recorded zero.
- \`gapScore\`: 100 × stars / (stars + weekly downloads), rounded to one decimal. 50 means the two counts are equal. Scores ≤25 are usage-led; scores ≥75 are star-heavy. Unavailable downloads produce a null score.
- \`source\`: \`seed\` for the watchlist, \`trending\` for GitHub Trending discoveries, and \`topic\` for GitHub topic discovery.

## Sources

- [GitHub Trending](https://github.com/trending?since=weekly) and [GitHub REST API](https://docs.github.com/en/rest).
- [PyPI Stats](https://pypistats.org/api/) and [npm Downloads API](https://github.com/npm/registry/blob/master/docs/download-counts.md).

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'ai-oss',
  },
)}
`;
}
