import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsJournalApcCompareLlmsTxt({ page, site } = {}) {
  let ja;
  ja = site.data?.research?.['journal-apc-compare'];
  return `# Journal APC Compare

> Look up the article processing charges (APCs) reported by open access journals. Compare amounts in one quoted currency at a time, and check other fees and waiver policies in the shortlist.

- [Journal dataset](${new URL('/tools/journal-apc-compare/data.json', site.url).href}): schema version 1, ${ja?.record_count ?? ''} journal records, snapshot generated ${ja?.updated_at ?? ''}.
- [English](${new URL('/tools/journal-apc-compare/', site.url).href}) · [简体中文](${new URL('/tools/journal-apc-compare/zh/', site.url).href}) · [OA Journal Finder](${new URL('/tools/oa-journal-finder/', site.url).href})

## Fields and citation

- \`records[]\` includes DOAJ \`id\`, \`title\`, \`alternate_title\`, \`print_issn\`, \`online_issn\`, \`apc_status\`, \`apc_amounts[]\` (\`amount\`, \`currency\`), \`apc_url\`, \`has_other_fees\`, \`other_fees_url\`, \`has_waiver\` and \`waiver_url\`. Search accepts \`?q=1932-6203\`.
- \`none\` means DOAJ explicitly records no APC. \`priced\` means at least one amount is listed. \`unknown\` means the status or amount is missing. For budget filters and price sorting, use the highest amount listed in the selected original currency. Other fees and waiver policies have separate flags: \`true\`, \`false\`, or \`null\` for unknown.
- Cite the [DOAJ public Journal CSV](https://doaj.org/docs/journal-csv)${ja?.source_updated_on ? ` (DOAJ CSV release: ${ja?.source_updated_on ?? ''})` : ''}, [direct download](https://doaj.org/csv), journal metadata under [CC0 1.0](https://doaj.org/terms/#metadata), and the snapshot UTC timestamp above.

## 简体中文

可以按 ISSN 查文章处理费，也可以选定报价币种后按预算筛选或按价格排序。同一本期刊在该币种下有多个报价时，筛选和排序都用最高的一项。其他费用和减免政策各有单独的字段。引用时可注明 DOAJ CSV 版本和上面的 UTC 快照时间。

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
