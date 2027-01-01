import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsPaperStatusLookupLlmsTxt({ page, site } = {}) {
  let paper_data;
  paper_data = site.data?.research?.['paper-status-lookup'];
  return `# Paper Retraction & Correction Lookup

> To check a paper before citing it, search this Crossref Retraction Watch snapshot by the original paper’s DOI, PMID, or title. The snapshot has one record per notice. A paper can have several notices.

- [English tool](${new URL('/tools/paper-status-lookup/', site.url).href})
- [简体中文工具](${new URL('/tools/paper-status-lookup/zh/', site.url).href})
- [JSON data](${new URL('/tools/paper-status-lookup/data.json', site.url).href})
- [Retraction Watch CSV and README](https://gitlab.com/crossref/retraction-watch-data): Crossref distributes the public CSV and Retraction Watch updates it each working day.
- [Crossref field documentation](https://www.crossref.org/documentation/retrieve-metadata/retraction-watch/)
- [Crossref's license statement](https://www.crossref.org/documentation/retrieve-metadata/#73020): CC0 for the Retraction Watch database.

## Snapshot fields

- \`schema_version\`: 1. \`tool_id\`: \`paper-status-lookup\`.
- \`updated_at\`: UTC time when the projected data last changed. Current snapshot: ${paper_data?.updated_at ?? ''}.
- \`sources\`: attribution and license. \`record_count\`: ${paper_data?.record_count ?? ''} notices.
- \`record_fields\`: ordered field names for each array in \`records\`.
- \`title\`: original paper title. \`journal_index\`: zero-based index into \`journals\`, the source publication names.
- \`update_type_index\`: zero-based index into \`update_types\`: Retraction, Correction, Expression of concern, Reinstatement. \`counts_by_type\`: notice totals for each category.
- \`notice_date\`: notice publication date (YYYY-MM-DD), or null if unavailable.
- \`paper_doi\` / \`paper_pmid\`: original paper's DOI / numeric PubMed identifier, or null.
- \`notice_doi\` / \`notice_pmid\`: update notice's DOI / numeric PubMed identifier, or null. Resolve them through https://doi.org/ or https://pubmed.ncbi.nlm.nih.gov/ respectively.

\`records\` are sorted by notice date, newest first. For an exact identifier search, match the original paper fields and return all matching notices. If the snapshot has no match, check the journal’s page for updates the snapshot may not include.

## 中文

用原论文的 DOI、PMID 或标题查询。每条记录对应一份通知，日期是通知的发布日期。同一篇论文有多份通知时，会分别列出。快照里没有匹配记录时，可以再到期刊网站查看更新。

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'paper-status-lookup',
  },
)}
`;
}
