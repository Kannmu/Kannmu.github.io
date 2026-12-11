import { entriesOf, escapeHtml } from '../../lib/format.js';
export default function renderResearchJournalOutputTrendsHtml({ page, site } = {}) {
  let count, jt_snapshot, jt_zh, year_index;
  let output = '';
  jt_snapshot = site.data?.research?.['journal-output-trends'];
  jt_zh = false;
  if (page.lang === 'zh-CN') {
    jt_zh = true;
  }
  output += `<dl class="research-kpis">
  <div><dt>${jt_zh ? `完整出版年份` : `Complete publication years`}</dt><dd>${jt_snapshot?.years?.[0] ?? ''}–${jt_snapshot?.years?.at(-1) ?? ''}</dd></div>
  <div><dt>${jt_zh ? `收录期刊` : `Journals in the selection`}</dt><dd>${jt_snapshot?.record_count ?? ''}</dd></div>
  <div><dt>${jt_zh ? `学科领域` : `Subject areas`}</dt><dd>${jt_snapshot?.field_count ?? ''}</dd></div>
</dl>

<section class="kt-panel" aria-labelledby="jt-heading" data-journal-trends data-snapshot-url="/tools/journal-output-trends/data.json">
  <h2 id="jt-heading">${jt_zh ? `期刊对比` : `Compare journals`}</h2>
  <div data-jt-controls hidden>
    <div class="research-controls">
      <div>
        <label class="kt-label" for="jt-search">${jt_zh ? `刊名或 ISSN` : `Journal name or ISSN`}</label>
        <input class="kt-field" id="jt-search" type="search" placeholder="${jt_zh ? `例如：Cell、0028-0836` : `e.g. Cell, 0028-0836`}" autocomplete="off" spellcheck="false" enterkeyhint="search" aria-controls="jt-journal-1 jt-journal-2 jt-journal-3">
      </div>
      `;
  const items1 = entriesOf([1, 2, 3]);
  for (const slot of items1) {
    output += `
      <div>
        <label class="kt-label" for="jt-journal-${slot ?? ''}">${jt_zh ? `期刊 ${slot ?? ''}` : `Journal ${slot ?? ''}`}</label>
        <select class="kt-field" id="jt-journal-${slot ?? ''}" data-jt-journal></select>
      </div>
      `;
  }
  output += `
      <div>
        <label class="kt-label" for="jt-range">${jt_zh ? `时间范围` : `Time range`}</label>
        <select class="kt-field" id="jt-range"></select>
      </div>
    </div>
    <p class="research-fine" data-jt-status role="status" aria-live="polite" aria-atomic="true"></p>
  </div>
  <p class="research-fine" data-jt-fallback role="status" hidden>${jt_zh ? `暂时无法载入完整列表。下方是快照中的三刊预览。` : `The full list could not be loaded. The table shows the three-journal snapshot preview.`}</p>
  <div data-jt-chart aria-hidden="true" hidden></div>
  <div class="research-table-wrap" role="region" aria-labelledby="jt-table-caption" tabindex="0">
    <table class="research-table" data-jt-table>
      <caption id="jt-table-caption">${jt_zh ? `各出版年 Crossref 期刊文章 DOI 数` : `Crossref journal-article DOI counts by publication year`}</caption>
      <thead><tr>
        <th scope="col">${jt_zh ? `出版年` : `Publication year`}</th>
        `;
  const items2 = entriesOf(jt_snapshot?.preview);
  for (const journal of items2) {
    output += `
        <th scope="col">${escapeHtml(journal?.title)}<br><small class="research-fine">${escapeHtml(journal?.query_issn)}</small></th>
        `;
  }
  output += `
      </tr></thead>
      <tbody>
        `;
  const items3 = entriesOf(jt_snapshot?.years);
  for (const [index3, year] of items3.entries()) {
    const loop3 = {
      index0: index3,
      index: index3 + 1,
      first: index3 === 0,
      last: index3 === items3.length - 1,
    };
    output += `
        `;
    year_index = loop3?.index0;
    output += `
        <tr>
          <th scope="row">${year ?? ''}</th>
          `;
    const items4 = entriesOf(jt_snapshot?.preview);
    for (const journal of items4) {
      count = journal?.counts?.[year_index];
      output += `
          <td>${count == null ? `${jt_zh ? `未知` : `Unknown`}` : `${count ?? ''}`}</td>
          `;
    }
    output += `
        </tr>
        `;
  }
  output += `
      </tbody>
    </table>
  </div>
</section>

<section class="research-meta" aria-labelledby="jt-method">
  ${
    jt_zh
      ? `
  <h2 id="jt-method">统计口径</h2>
  <p>按 Crossref 出版年（<code>published</code>）统计 <code>journal-article</code> 类型的 DOI 记录，覆盖最近六个完整日历年（UTC）。</p>
  <p>表头列出每刊唯一的查询 ISSN；其他印刷或电子 ISSN 用于搜索。<strong>0</strong> 表示没有匹配记录，<strong>未知</strong>表示没有经核实的数值。</p>
  `
      : `
  <h2 id="jt-method">How counts are defined</h2>
  <p>Counts cover Crossref DOI records of type <code>journal-article</code> by publication year (<code>published</code>) for the six most recent complete calendar years (UTC).</p>
  <p>Each column shows its single query ISSN. Other print or online ISSNs are searchable aliases. <strong>0</strong> means no matching records; <strong>Unknown</strong> means no count was verified.</p>
  `
  }
</section>
`;
  return output;
}
