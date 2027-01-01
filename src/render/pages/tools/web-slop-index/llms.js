import renderToolQueryContextTxt from '../../../tool-query-context.js';
import { entriesOf, sizeOf } from '../../../../lib/format.js';
export default function renderPagesToolsWebSlopIndexLlmsTxt({ page, site } = {}) {
  let base, snapshot;
  let output = '';
  snapshot = site.data?.web_slop_index;
  base = '/tools/web-slop-index/';
  output += `# The Web Slop Index

> The series tracks a fixed list of AI-associated English word forms and adjacent word pairs in weekly samples of Hacker News comments and arXiv cs.CL abstracts. The first week starts ${snapshot?.start ?? ''}. The latest published week starts ${snapshot?.through ?? ''} UTC.

## Cite or download

- [Interactive chart](${new URL(base ?? '', site.url).href}): View four-week trends in English.
- [简体中文](${new URL(String(base ?? '') + 'zh/', site.url).href}): 查看中文版的四周趋势图。
- [JSON time series](${new URL(String(base ?? '') + 'data.json', site.url).href}): The versioned data contains weekly counts and rates, the exact list of tracked forms, and the reference periods.
- [CSV time series](${new URL(String(base ?? '') + 'history.csv', site.url).href}): Each row covers one observed week for one source. Weeks start on Monday in UTC.

## Interpret the fields

- \`rate\` counts occurrences of the 21 tracked word forms per 10,000 tokens. To calculate \`index\`, divide this rate by the pooled 2022 rate for the same source and multiply by 100.
- \`unseen_rate\` gives the percentage of adjacent word pair occurrences absent from that source’s fixed reference sample, collected from 2021-10-04 through 2022-01-02. Each occurrence counts, including repeats.
- \`rolling\` adds the raw counts from the labeled UTC week and the three weeks before it, then calculates the rates from those totals. Its value is \`null\` if any of the four weeks is missing.
`;
  const items1 = entriesOf(snapshot?.sources);
  for (const source of items1) {
    output += `- ${source?.name ?? ''} (\`${source?.id ?? ''}\`): ${sizeOf(source?.weeks) ?? ''} weekly observations. 2022 baseline: ${Number(Number(source?.baseline_rate ?? 0).toFixed(3)) ?? ''} matches per 10,000 words.
`;
  }
  output += `
## Sources and methods

- [Hacker News Algolia API](https://hn.algolia.com/api): The sampler takes up to 100 comments in each of four fixed UTC windows per week.
- [arXiv API](https://info.arxiv.org/help/api/): The sampler takes up to 240 cs.CL abstracts per week using a stable hash of the arXiv IDs. It includes cross-listed submissions.
- [Juzek & Ward, COLING 2025](https://aclanthology.org/2025.coling-main.426/): The list of 21 tracked word forms comes from Appendix A.
- [Clark et al., arXiv:2610.29162](https://arxiv.org/abs/2610.29162): The measure for adjacent word pairs missing from the reference sample is based on Section 3.1.

These are sample frequencies. They do not identify authors or measure the share of text written by AI.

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
