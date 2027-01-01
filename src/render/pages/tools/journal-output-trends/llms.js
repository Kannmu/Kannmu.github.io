import renderToolQueryContextTxt from '../../../tool-query-context.js';
import { entriesOf } from '../../../../lib/format.js';
export default function renderPagesToolsJournalOutputTrendsLlmsTxt({ page, site } = {}) {
  let snapshot;
  let output = '';
  snapshot = site.data?.research?.['journal-output-trends'];
  output += `# Journal Output Trends

> Compare selected journals by the number of Crossref DOI records of type \`journal-article\` in each publication year.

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

Use \`https://api.crossref.org/journals/{query_issn}/works\` with \`rows=0\`, \`facet=published:*\`, \`type:journal-article\`, and inclusive \`from-pub-date\`/\`until-pub-date\` bounds. At each refresh, use the six most recent complete calendar years in UTC. Query one ISSN per journal. The other ISSNs help identify the title in search and are left out of the count.

Group records by their Crossref publication year and use the work type in Crossref. The deposit year and the publisher's article categories are outside this definition. Zero means the query succeeded and Crossref returned no matches for that year. A null count means the count is unknown. The collector publishes only fully verified snapshots. A late deposit or a date correction can change an earlier year's count.

## Dataset

- Updated: ${snapshot?.updated_at ?? ''}
- Coverage: ${snapshot?.years?.[0] ?? ''}–${snapshot?.years?.at(-1) ?? ''}, ${snapshot?.record_count ?? ''} selected journals in ${snapshot?.field_count ?? ''} fields, ${snapshot?.journal_year_count ?? ''} journal-year counts. The catalog is a fixed editorial selection and is not a ranking.
- \`years\` is in ascending order; \`journals[].counts\` follows the same positions. \`journals[].query_issn\` identifies the source row. \`journals[].issns\` holds Crossref search aliases; \`journals[].aliases\` holds common journal names or abbreviations. \`journals[].field\` maps to \`fields[].id\`.

## 期刊发文趋势

对所选期刊，只查 Crossref 中类型为 \`journal-article\` 的 DOI 记录，并按出版年计数。每刊只查一个 ISSN，其他刊号用来搜索。每次更新使用最近六个完整日历年，以 UTC 为准。0 表示查询成功且该年没有匹配记录，null 表示计数未知。后来补录记录或更正出版日期，也可能改变旧年份的数字。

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
