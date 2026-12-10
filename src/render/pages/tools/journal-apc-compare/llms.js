import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsJournalApcCompareLlmsTxt({ page, site } = {}) {
  let ja;
  ja = site.data?.research?.['journal-apc-compare'];
  return `# Journal APC Compare

> Compare open access article processing charges (APCs) in their quoted currencies. Compare other fees and waiver policies alongside APCs in a shortlist.

- [Journal dataset](${new URL('/tools/journal-apc-compare/data.json', site.url).href}): schema version 1, ${ja?.record_count ?? ''} journal records, snapshot generated ${ja?.updated_at ?? ''}.
- [English](${new URL('/tools/journal-apc-compare/', site.url).href}) · [简体中文](${new URL('/tools/journal-apc-compare/zh/', site.url).href}) · [OA Journal Finder](${new URL('/tools/oa-journal-finder/', site.url).href})

## Fields and citation

- \`records[]\` includes DOAJ \`id\`, \`title\`, \`alternate_title\`, \`print_issn\`, \`online_issn\`, \`apc_status\`, \`apc_amounts[]\` (\`amount\`, \`currency\`), \`apc_url\`, \`has_other_fees\`, \`other_fees_url\`, \`has_waiver\` and \`waiver_url\`. Search accepts \`?q=1932-6203\`.
- \`none\` means DOAJ explicitly records no APC; \`priced\` means one or more APC amounts are listed; \`unknown\` means no status or amount is stated. The budget and price order use the highest listed amount in the selected original currency. Other fees and waiver flags are independent of APC and indicate \`true\`, \`false\` or \`null\` for unknown.
- Cite the [DOAJ public Journal CSV](https://doaj.org/docs/journal-csv)${ja?.source_updated_on ? ` (DOAJ CSV release: ${ja?.source_updated_on ?? ''})` : ''}, [direct download](https://doaj.org/csv), journal metadata under [CC0 1.0](https://doaj.org/terms/#metadata), and the snapshot UTC timestamp above.

## 简体中文

按原币、预算或 ISSN 比较文章处理费。选择币种后，预算筛选和排序采用该币种所列最高 APC；其他费用和减免政策分别列出。引用时可注明 DOAJ CSV 版本与本站 UTC 快照时间。

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'journal-apc-compare',
  },
)}
`;
}
