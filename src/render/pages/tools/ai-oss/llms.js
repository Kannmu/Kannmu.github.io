import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsAiOssLlmsTxt({ page, site } = {}) {
  let snapshot;
  snapshot = site.data?.ai_oss;
  return `# AI OSS Reality Check

> Weekly snapshots of GitHub stars, PyPI and npm download counts, and issue closure rates for open source AI projects in agents, RAG, MCP and infrastructure.

## Resources

- [Structured snapshot](${new URL('/tools/ai-oss/data.json', site.url).href}): \`schemaVersion\` 1. Latest observation ${snapshot?.asOf ?? ''} (UTC week starting ${snapshot?.week ?? ''}); ${snapshot?.summary?.tracked ?? ''} repositories, ${snapshot?.summary?.scored ?? ''} scores.
- [English dashboard](${new URL('/tools/ai-oss/', site.url).href}): Interactive scatter plot, repository rankings and weekly history.
- [简体中文](${new URL('/tools/ai-oss/zh/', site.url).href}): 同一份数据的中文榜单。

## Field definitions

- \`stars\`: GitHub stargazers at observation time. \`starChange\`: difference from the immediately preceding observed UTC week when present. \`history\` contains only recorded weekly observations.
- \`weeklyDownloads\`: downloads over seven days for at most one verified package. A confirmed zero is \`0\`; a missing count is \`null\`. \`downloadStatus\` distinguishes available, unmapped and temporarily unavailable observations. Include \`package.registry\` and \`package.name\` when citing. Use \`package.weekStart\` and \`package.weekEnd\` when present. npm reports both dates; the PyPI Stats response has neither.
- \`issues\`: Issues opened on the observation date and the previous 89 UTC dates, excluding pull requests. \`rate\` is the percentage of those issues that were closed at collection time. A \`null\` rate means no percentage was calculated.
- \`gapScore\`: 100 × stars / (stars + weekly downloads), rounded to one decimal. A score of 50 means the counts are equal. Scores of 25 or lower are labeled Hidden gems, and scores of 75 or higher are labeled Star-heavy. The score is \`null\` if downloads are missing or the two counts add up to zero.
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
