import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsPaperStatusLookupLlmsTxt({ page, site } = {}) {
  let paper_data;
  paper_data = site.data?.research?.['paper-status-lookup'];
  return `# Paper Retraction & Correction Lookup

> Search the snapshot of Crossref Retraction Watch by original paper DOI, PMID, or title before citing. One record represents one update notice, and the same paper may have several notices.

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

\`records\` are sorted by latest notice date first. For an exact identifier search, match the original paper fields and return all matching notices. An unmatched query means “Not listed in this snapshot.”

## 中文

快照按条记录论文发表后的通知。可用原论文 DOI、PMID 或标题查询；同一篇论文的多条通知分别列出。查询无匹配时显示“此快照未收录”。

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
