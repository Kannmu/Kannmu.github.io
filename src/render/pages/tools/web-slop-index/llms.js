import renderToolQueryContextTxt from '../../../tool-query-context.js';
import { entriesOf, sizeOf } from '../../../../lib/format.js';
export default function renderPagesToolsWebSlopIndexLlmsTxt({ page, site } = {}) {
  let base, snapshot;
  let output = '';
  snapshot = site.data?.web_slop_index;
  base = '/tools/web-slop-index/';
  output += `# The Web Slop Index

> Weekly measurements of AI-associated English wording in Hacker News comments and arXiv cs.CL abstracts, starting ${snapshot?.start ?? ''}. Latest published week starts ${snapshot?.through ?? ''} UTC.

## Cite or download

- [Interactive chart](${new URL(base ?? '', site.url).href}): English edition with 4-week rolling trends.
- [简体中文](${new URL(String(base ?? '') + 'zh/', site.url).href}): 中文版图表。
- [JSON time series](${new URL(String(base ?? '') + 'data.json', site.url).href}): Versioned weekly counts, rates, the exact marker list, and reference periods.
- [CSV time series](${new URL(String(base ?? '') + 'history.csv', site.url).href}): One row per source and observed UTC week starting Monday.

## Interpret the fields

- \`rate\`: occurrences of 21 tracked word forms per 10,000 tokens. \`index\`: 100 × this rate divided by the pooled 2022 rate for the same source.
- \`unseen_rate\`: percentage of adjacent word pairs absent from the frozen, source-matched sample collected from 2021-10-04 through 2022-01-02.
- \`rolling\`: counts pooled across four consecutive UTC weeks, ending with the labeled week. It is \`null\` when a full four-week window is missing.
`;
  const items1 = entriesOf(snapshot?.sources);
  for (const source of items1) {
    output += `- ${source?.name ?? ''} (\`${source?.id ?? ''}\`): ${sizeOf(source?.weeks) ?? ''} weekly observations. 2022 baseline: ${Number(Number(source?.baseline_rate ?? 0).toFixed(3)) ?? ''} matches per 10,000 words.
`;
  }
  output += `
## Sources and methods

- [Hacker News Algolia API](https://hn.algolia.com/api): Up to 100 comments in each of four fixed UTC time windows per week.
- [arXiv API](https://info.arxiv.org/help/api/): Up to 240 cs.CL abstracts sampled by stable arXiv ID hash each week, including cross-lists.
- [Juzek & Ward, COLING 2025](https://aclanthology.org/2025.coling-main.426/): Appendix A supplies the 21 tracked word forms.
- [Clark et al., arXiv:2610.29162](https://arxiv.org/abs/2610.29162): Section 3.1 motivates the unattested adjacent-word-pair metric.

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'web-slop-index',
  },
)}
`;
  return output;
}
