import renderResearchOaJournalPreviewLabelHtml from './oa-journal-preview-label.js';
import renderResearchPagerHtml from './pager.js';
import { entriesOf, escapeHtml, fallback } from '../../lib/format.js';
export default function renderResearchOaJournalFinderHtml({ page, site } = {}) {
  let jf, jf_apc_path, jf_issn, jf_pager_label, jf_zh_preview_languages, jf_zh_preview_subjects;
  let output = '';
  jf = site.data?.research?.['oa-journal-finder'];
  output += `
`;
  jf_apc_path = '/tools/journal-apc-compare/';
  output += `
`;
  if (page.lang === 'zh-CN') {
    jf_apc_path = '/tools/journal-apc-compare/zh/';
  }
  output += `
<section data-journal-finder aria-labelledby="jf-heading">
  <dl class="research-kpis">
    <div><dt>${page.lang === 'zh-CN' ? `收录期刊` : `Indexed journals`}</dt><dd>${jf?.record_count ?? ''}</dd></div>
    <div><dt>${page.lang === 'zh-CN' ? `无 APC` : `No APC`}</dt><dd>${jf?.stats?.apc_status?.none ?? ''}</dd></div>
    <div><dt>${page.lang === 'zh-CN' ? `投稿语言` : `Manuscript languages`}</dt><dd>${jf?.stats?.language_count ?? ''}</dd></div>
  </dl>
  ${jf?.source_updated_on ? `<p class="research-fine">${page.lang === 'zh-CN' ? `DOAJ CSV 版本` : `DOAJ CSV release`}: <time datetime="${escapeHtml(jf?.source_updated_on)}">${escapeHtml(jf?.source_updated_on)}</time></p>` : ''}
  <div class="kt-actions" data-launch hidden>
    <button class="kt-button" type="button" data-open><svg aria-hidden="true"><use href="${site.tool_icon_path ?? ''}#search"></use></svg>${page.lang === 'zh-CN' ? `搜索全部期刊` : `Search all journals`}</button>
  </div>
  <form class="research-controls kt-panel" data-filters role="search" aria-labelledby="jf-heading" hidden>
    <label><span class="kt-label">${page.lang === 'zh-CN' ? `刊名或 ISSN` : `Title or ISSN`}</span><input class="kt-field" type="search" name="q" placeholder="PLOS ONE / 1932-6203" maxlength="180" autocomplete="off"></label>
    <label><span class="kt-label">${page.lang === 'zh-CN' ? `学科` : `Subject`}</span><select class="kt-field" name="subject"><option value="">${page.lang === 'zh-CN' ? `所有学科` : `All subjects`}</option></select></label>
    <label><span class="kt-label">${page.lang === 'zh-CN' ? `投稿语言` : `Manuscript language`}</span><select class="kt-field" name="language"><option value="">${page.lang === 'zh-CN' ? `所有语言` : `All languages`}</option></select></label>
    <label><span class="kt-label">APC</span><select class="kt-field" name="apc">
      <option value="">${page.lang === 'zh-CN' ? `所有状态` : `All statuses`}</option>
      <option value="none">${page.lang === 'zh-CN' ? `无 APC` : `No APC`}</option>
      <option value="priced">${page.lang === 'zh-CN' ? `已列 APC 金额` : `APC price listed`}</option>
      <option value="unknown">${page.lang === 'zh-CN' ? `APC 金额未知` : `APC price unknown`}</option>
    </select></label>
    <div class="kt-actions"><button class="kt-button" type="reset"><svg aria-hidden="true"><use href="${site.tool_icon_path ?? ''}#x"></use></svg>${page.lang === 'zh-CN' ? `清除筛选` : `Clear filters`}</button></div>
  </form>
  <h2 id="jf-heading" tabindex="-1">${page.lang === 'zh-CN' ? `期刊目录` : `Journal directory`}</h2>
  <p class="research-fine" data-preview>${page.lang === 'zh-CN' ? `DOAJ 快照示例` : `Examples from the DOAJ snapshot`}</p>
  <p class="research-fine" data-status role="status" hidden></p>
  <div class="research-table-wrap" data-table role="region" aria-labelledby="jf-heading" tabindex="0">
    <table class="research-table">
      <thead><tr>
        <th scope="col">${page.lang === 'zh-CN' ? `期刊` : `Journal`}</th>
        <th scope="col">ISSN</th>
        <th scope="col">${page.lang === 'zh-CN' ? `学科` : `Subjects`}</th>
        <th scope="col">${page.lang === 'zh-CN' ? `投稿语言` : `Manuscript languages`}</th>
        <th scope="col">APC</th>
      </tr></thead>
      <tbody data-rows>
      `;
  jf_zh_preview_subjects =
    'Education|教育;Social Sciences: Social sciences (General)|社会科学：总论;Education: Education (General)|教育：总论;Social Sciences: Commerce: Business: Accounting. Bookkeeping|社会科学：商业、企业与会计;Language and Literature: Philology. Linguistics|语言文学：语文学与语言学;Geography. Anthropology. Recreation: Anthropology: Ethnology. Social and cultural anthropology|地理、人类学与休闲：民族学、社会与文化人类学;Law: Law in general. Comparative and uniform law. Jurisprudence|法律：法学总论、比较法与法理学;Philosophy. Psychology. Religion: Philosophy (General)|哲学、心理学与宗教：哲学总论'
      .split(';')
      .filter(Boolean);
  output += `
      `;
  jf_zh_preview_languages =
    'Catalan|加泰罗尼亚语;Chinese|中文;English|英语;French|法语;Italian|意大利语;Persian|波斯语;Portuguese|葡萄牙语;Russian|俄语;Spanish|西班牙语'
      .split(';')
      .filter(Boolean);
  output += `
      `;
  const items1 = entriesOf(jf?.preview);
  for (const j of items1) {
    output += `
        `;
    jf_issn = fallback(j?.online_issn, j?.print_issn);
    output += `
        <tr>
          <th scope="row"><a href="https://doaj.org/toc/${escapeHtml(j?.id)}"><bdi>${escapeHtml(j?.title)}</bdi></a>
            <div class="research-fine"><bdi>${escapeHtml(j?.publisher)}</bdi>${j?.journal_url ? ` · <a href="${escapeHtml(j?.journal_url)}">${page.lang === 'zh-CN' ? `期刊网站` : `Journal site`}</a>` : ''}</div>
          </th>
          <td><bdi>${escapeHtml(jf_issn)}</bdi>${j?.print_issn && j?.online_issn && j?.print_issn !== j?.online_issn ? `<br><bdi>${escapeHtml(j?.print_issn)}</bdi>` : ''}</td>
          <td>`;
    if (page.lang === 'zh-CN') {
      const items2 = entriesOf(j?.subjects);
      for (const [index2, value] of items2.entries()) {
        const loop2 = {
          index0: index2,
          index: index2 + 1,
          first: index2 === 0,
          last: index2 === items2.length - 1,
        };
        output += `${!loop2.first ? `；` : ''}${renderResearchOaJournalPreviewLabelHtml(
          {},
          {
            value: value,
            labels: jf_zh_preview_subjects,
          },
        )}`;
      }
    } else {
      output += `${escapeHtml((j?.subjects ?? []).join('; '))}`;
    }
    output += `</td>
          <td>`;
    if (page.lang === 'zh-CN') {
      const items3 = entriesOf(j?.languages);
      for (const [index3, value] of items3.entries()) {
        const loop3 = {
          index0: index3,
          index: index3 + 1,
          first: index3 === 0,
          last: index3 === items3.length - 1,
        };
        output += `${!loop3.first ? `、` : ''}${renderResearchOaJournalPreviewLabelHtml(
          {},
          {
            value: value,
            labels: jf_zh_preview_languages,
          },
        )}`;
      }
    } else {
      output += `${escapeHtml((j?.languages ?? []).join(', '))}`;
    }
    output += `</td>
          <td><a href="${jf_apc_path ?? ''}?q=${encodeURIComponent(jf_issn ?? '') ?? ''}">
            `;
    if (page.lang === 'zh-CN') {
      switch (j?.apc_status) {
        case 'none':
          output += `无 APC`;
          break;
        case 'priced':
          output += `已列 APC 金额`;
          break;
        default:
          output += `APC 金额未知`;
      }
      output += `
            `;
    } else {
      switch (j?.apc_status) {
        case 'none':
          output += `No APC`;
          break;
        case 'priced':
          output += `APC price listed`;
          break;
        default:
          output += `APC price unknown`;
      }
    }
    output += `
          </a></td>
        </tr>
      `;
  }
  output += `
      </tbody>
    </table>
  </div>
  `;
  jf_pager_label = '';
  jf_pager_label += `${page.lang === 'zh-CN' ? `期刊目录分页` : `Journal results pages`}`;
  output += `
  ${renderResearchPagerHtml(
    {
      page,
    },
    {
      label: jf_pager_label,
    },
  )}
</section>
`;
  return output;
}
