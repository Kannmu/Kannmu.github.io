import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsOaJournalFinderLlmsTxt({ page, site } = {}) {
  let jf;
  jf = site.data?.research?.['oa-journal-finder'];
  return `# OA Journal Finder

> Find a journal for your manuscript by title, ISSN, DOAJ subject, manuscript language and article processing charge (APC) status.

- [Journal dataset](${new URL('/tools/oa-journal-finder/data.json', site.url).href}): schema version 1, ${jf?.record_count ?? ''} journal records, snapshot generated ${jf?.updated_at ?? ''}.
- [English](${new URL('/tools/oa-journal-finder/', site.url).href}) · [简体中文](${new URL('/tools/oa-journal-finder/zh/', site.url).href}) · [Journal APC Compare](${new URL('/tools/journal-apc-compare/', site.url).href})

## Fields and citation

- \`records[]\` contains the DOAJ record \`id\`, \`title\`, \`alternate_title\`, \`print_issn\`, \`online_issn\`, \`journal_url\`, \`publisher\`, \`publisher_country\`, \`languages\`, \`subjects\` and \`apc_status\`. DOAJ records link to \`https://doaj.org/toc/{id}\`. Search accepts \`?q=1932-6203\`.
- Subject filters use the top level of DOAJ’s subject hierarchy; languages are those accepted for manuscripts. \`apc_status\` is \`none\` for an explicit no APC, \`priced\` when a charge amount is listed, or \`unknown\` when there is no stated status or amount.
- Cite the [DOAJ public Journal CSV](https://doaj.org/docs/journal-csv)${jf?.source_updated_on ? ` (DOAJ CSV release: ${jf?.source_updated_on ?? ''})` : ''}, [direct download](https://doaj.org/csv), journal metadata under [CC0 1.0](https://doaj.org/terms/#metadata), and the snapshot UTC timestamp above.

## 简体中文

按期刊名、ISSN、学科、投稿语言及文章处理费状态筛选 DOAJ 期刊。学科筛选使用 DOAJ 学科的一级分类；投稿语言是期刊接受的稿件语言。引用时可注明 DOAJ CSV 版本与本站 UTC 快照时间。

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'oa-journal-finder',
  },
)}
`;
}
