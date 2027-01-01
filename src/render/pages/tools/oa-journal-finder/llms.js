import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsOaJournalFinderLlmsTxt({ page, site } = {}) {
  let jf;
  jf = site.data?.research?.['oa-journal-finder'];
  return `# OA Journal Finder

> Search the Directory of Open Access Journals (DOAJ) by title or ISSN. Filter by subject, manuscript language or article processing charge (APC) status.

- [Journal dataset](${new URL('/tools/oa-journal-finder/data.json', site.url).href}): schema version 1, ${jf?.record_count ?? ''} journal records, snapshot generated ${jf?.updated_at ?? ''}.
- [English](${new URL('/tools/oa-journal-finder/', site.url).href}) · [简体中文](${new URL('/tools/oa-journal-finder/zh/', site.url).href}) · [Journal APC Compare](${new URL('/tools/journal-apc-compare/', site.url).href})

## Fields and citation

- \`records[]\` contains the DOAJ record \`id\`, \`title\`, \`alternate_title\`, \`print_issn\`, \`online_issn\`, \`journal_url\`, \`publisher\`, \`publisher_country\`, \`languages\`, \`subjects\` and \`apc_status\`. DOAJ records link to \`https://doaj.org/toc/{id}\`. Search accepts \`?q=1932-6203\`.
- Subject filters use the top level of DOAJ’s subject hierarchy. The language field lists languages accepted for manuscripts. \`apc_status\` is \`none\` when the directory explicitly reports no APC, \`priced\` when it lists an amount, and \`unknown\` when it gives neither an amount nor an explicit no APC.
- Cite the [DOAJ public Journal CSV](https://doaj.org/docs/journal-csv)${jf?.source_updated_on ? ` (DOAJ CSV release: ${jf?.source_updated_on ?? ''})` : ''}, [direct download](https://doaj.org/csv), journal metadata under [CC0 1.0](https://doaj.org/terms/#metadata), and the snapshot UTC timestamp above.

## 简体中文

可按刊名或 ISSN 查询 DOAJ 目录，也可以按学科、投稿语言或文章处理费状态筛选。学科用的是 DOAJ 一级分类，投稿语言是目录中登记的稿件语言。快照里的金额未知表示目录没有给出金额，也没有明确申报无 APC。引用时请注明 DOAJ CSV 版本和本站快照的 UTC 时间。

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
