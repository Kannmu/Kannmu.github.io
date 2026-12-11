import { entriesOf, escapeHtml } from '../../lib/format.js';
export default function renderResearchPaperStatusLookupHtml({ page, site } = {}) {
  let paper_head, paper_preview, paper_zh;
  let output = '';
  paper_preview = site.data?.research?.['paper-status-lookup'];
  paper_zh = false;
  if (page.lang === 'zh-CN') {
    paper_zh = true;
  }
  paper_head = '';
  paper_head += `<thead><tr>
  <th scope="col">${paper_zh ? `论文` : `Paper`}</th>
  <th scope="col">${paper_zh ? `更新通知` : `Update notice`}</th>
</tr></thead>`;
  output += `<div data-paper-status>
  <form class="research-controls" data-paper-form hidden>
    <div>
      <label class="kt-label" for="paper-status-query">${paper_zh ? `论文 DOI、PMID 或标题` : `Paper DOI, PMID, or title`}</label>
      <input class="kt-field" id="paper-status-query" type="search" name="query" required autocomplete="off" maxlength="1024" spellcheck="false" enterkeyhint="search" placeholder="${paper_zh ? `可粘贴 DOI 或 PubMed 链接` : `Paste a DOI or PubMed link`}">
    </div>
    <button class="kt-button" type="submit"><svg aria-hidden="true"><use href="${site.tool_icon_path ?? ''}#search"></use></svg>${paper_zh ? `查询` : `Search`}</button>
  </form>
  <p class="kt-status" data-paper-status-message role="status" aria-atomic="true" hidden></p>
  <section aria-labelledby="paper-status-results" data-paper-results hidden>
    <h2 id="paper-status-results" tabindex="-1">${paper_zh ? `匹配的通知` : `Matching notices`}</h2>
    <div class="research-table-wrap" role="region" tabindex="0" aria-labelledby="paper-status-results">
      <table class="research-table">
        ${paper_head ?? ''}
        <tbody data-paper-rows></tbody>
      </table>
    </div>
    <div class="kt-actions" data-paper-pagination hidden>
      <button class="kt-button" type="button" data-paper-prev>${paper_zh ? `上一页` : `Previous`}</button>
      <button class="kt-button" type="button" data-paper-next>${paper_zh ? `下一页` : `Next`}</button>
    </div>
  </section>
  <section aria-labelledby="paper-status-examples" data-paper-preview>
    <h2 id="paper-status-examples">${paper_zh ? `各类通知的近期示例` : `Recent examples by update type`}</h2>
    <div class="research-table-wrap" role="region" tabindex="0" aria-labelledby="paper-status-examples">
      <table class="research-table">
        ${paper_head ?? ''}
        <tbody>
          `;
  const items1 = entriesOf(paper_preview?.preview);
  for (const example of items1) {
    output += `
            <tr>
              <th scope="row">${escapeHtml(example?.title)}<br><span class="research-fine">${escapeHtml(example?.journal)}</span></th>
              <td>
                <strong>`;
    if (paper_zh) {
      switch (example?.update_type) {
        case 'Retraction':
          output += `撤稿`;
          break;
        case 'Correction':
          output += `更正`;
          break;
        case 'Expression of concern':
          output += `关注声明`;
          break;
        case 'Reinstatement':
          output += `恢复发表`;
      }
    } else {
      output += `${escapeHtml(example?.update_type)}`;
    }
    output += `</strong><br>
                <time datetime="${escapeHtml(example?.notice_date)}">${escapeHtml(example?.notice_date)}</time>
                ${example?.notice_doi_url || example?.notice_pmid_url ? `<span class="research-fine"> · ${paper_zh ? `原始通知` : `Original notice`} </span>` : ''}
                ${example?.notice_doi_url ? `<a href="${escapeHtml(example?.notice_doi_url)}" aria-label="${paper_zh ? `通过 DOI 查看原始通知` : `Open the original notice via DOI`}">DOI</a>` : ''}
                ${example?.notice_doi_url && example?.notice_pmid_url ? ` · ` : ''}
                ${example?.notice_pmid_url ? `<a href="${escapeHtml(example?.notice_pmid_url)}" aria-label="${paper_zh ? `在 PubMed 查看通知记录` : `Open the notice record in PubMed`}">PubMed</a>` : ''}
              </td>
            </tr>
          `;
  }
  output += `
        </tbody>
      </table>
    </div>
  </section>
</div>
`;
  return output;
}
