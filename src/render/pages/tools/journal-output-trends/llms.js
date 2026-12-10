import renderToolQueryContextTxt from '../../../tool-query-context.js';
import { entriesOf } from '../../../../lib/format.js';
export default function renderPagesToolsJournalOutputTrendsLlmsTxt({ page, site } = {}) {
  let snapshot;
  let output = '';
  snapshot = site.data?.research?.['journal-output-trends'];
  output += `# Journal Output Trends

> Annual counts of Crossref DOI records of type \`journal-article\` for a curated set of journals, grouped by Crossref publication year.

- [English tool](${new URL('/tools/journal-output-trends/', site.url).href})
- [简体中文](${new URL('/tools/journal-output-trends/zh/', site.url).href})
- [Dataset (JSON)](${new URL('/tools/journal-output-trends/data.json', site.url).href})
`;
  const items1 = entriesOf(snapshot?.sources);
  for (const source of items1) {
    output += `- [${source?.name ?? ''}](${source?.url ?? ''}); [${source?.license ?? ''}](${source?.license_url ?? ''})
`;
  }
  output += `- [Crossref publication-date filters](https://www.crossref.org/documentation/retrieve-metadata/rest-api/rest-api-filters/#75201)

## Definition

Use \`https://api.crossref.org/journals/{query_issn}/works\` with \`rows=0\`, \`facet=published:*\`, \`type:journal-article\`, and inclusive \`from-pub-date\`/\`until-pub-date\` bounds. The window is the six most recent complete calendar years in UTC at refresh. Each journal uses one query ISSN; other ISSNs identify the same title for search and are not added to the counts.

Counts follow Crossref's publication year and work type, rather than deposit year or publisher-defined article categories. A zero is an empty Crossref publication-year bucket verified in a successful response; a null count denotes unknown. The collector publishes only fully verified snapshots. Metadata deposits and date corrections can change prior years.

## Dataset

- Updated: ${snapshot?.updated_at ?? ''}
- Coverage: ${snapshot?.years?.[0] ?? ''}–${snapshot?.years?.at(-1) ?? ''}, ${snapshot?.record_count ?? ''} selected journals in ${snapshot?.field_count ?? ''} fields, ${snapshot?.journal_year_count ?? ''} journal-year counts. The catalog is a fixed editorial selection and is not a ranking.
- \`years\` is in ascending order; \`journals[].counts\` follows the same positions. \`journals[].query_issn\` identifies the source row. \`journals[].issns\` holds Crossref search aliases; \`journals[].aliases\` holds common journal names or abbreviations. \`journals[].field\` maps to \`fields[].id\`.

## 期刊发文趋势

按 Crossref 的出版年统计所选期刊中类型为 \`journal-article\` 的 DOI 记录。每刊只查一个 ISSN，其他 ISSN 用于搜索，不累加。覆盖最近六个完整日历年（UTC）；0 表示确认未检索到记录，null 表示未知。出版元数据可补录或修正。

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'journal-output-trends',
  },
)}
`;
  return output;
}
