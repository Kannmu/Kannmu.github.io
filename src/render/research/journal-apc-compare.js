import renderResearchPagerHtml from './pager.js';
import { entriesOf, escapeHtml, fallback } from '../../lib/format.js';
export default function renderResearchJournalApcCompareHtml({ page, site } = {}) {
  let ja, ja_find_path, ja_issn, ja_pager_label;
  let output = '';
  ja = site.data?.research?.['journal-apc-compare'];
  output += `
`;
  ja_find_path = '/tools/oa-journal-finder/';
  output += `
`;
  if (page.lang === 'zh-CN') {
    ja_find_path = '/tools/oa-journal-finder/zh/';
  }
  output += `
<section data-journal-apc aria-labelledby="ja-heading">
  <dl class="research-kpis">
    <div><dt>${page.lang === 'zh-CN' ? `无 APC` : `No APC`}</dt><dd>${ja?.stats?.apc_status?.none ?? ''}</dd></div>
    <div><dt>${page.lang === 'zh-CN' ? `已列 APC 金额` : `APC price listed`}</dt><dd>${ja?.stats?.apc_status?.priced ?? ''}</dd></div>
    <div><dt>${page.lang === 'zh-CN' ? `APC 金额未知` : `APC price unknown`}</dt><dd>${ja?.stats?.apc_status?.unknown ?? ''}</dd></div>
    <div><dt>${page.lang === 'zh-CN' ? `报价币种` : `Quoted currencies`}</dt><dd>${ja?.stats?.currency_count ?? ''}</dd></div>
  </dl>
  ${ja?.source_updated_on ? `<p class="research-fine">${page.lang === 'zh-CN' ? `DOAJ CSV 版本` : `DOAJ CSV release`}: <time datetime="${escapeHtml(ja?.source_updated_on)}">${escapeHtml(ja?.source_updated_on)}</time></p>` : ''}
  <div class="kt-actions" data-launch hidden>
    <button class="kt-button" type="button" data-open><svg aria-hidden="true"><use href="${site.tool_icon_path ?? ''}#badge-dollar-sign"></use></svg>${page.lang === 'zh-CN' ? `筛选期刊费用` : `Compare journal charges`}</button>
  </div>
  <form class="research-controls kt-panel" data-filters aria-labelledby="ja-heading" hidden>
    <label><span class="kt-label">${page.lang === 'zh-CN' ? `APC 状态` : `APC status`}</span><select class="kt-field" name="apc">
      <option value="">${page.lang === 'zh-CN' ? `所有状态` : `All statuses`}</option>
      <option value="none">${page.lang === 'zh-CN' ? `无 APC` : `No APC`}</option>
      <option value="priced">${page.lang === 'zh-CN' ? `已列 APC 金额` : `APC price listed`}</option>
      <option value="unknown">${page.lang === 'zh-CN' ? `APC 金额未知` : `APC price unknown`}</option>
    </select></label>
    <label><span class="kt-label">${page.lang === 'zh-CN' ? `报价币种` : `Quoted currency`}</span><select class="kt-field" name="currency"><option value="">${page.lang === 'zh-CN' ? `所有币种` : `All currencies`}</option></select></label>
    <label><span class="kt-label">${page.lang === 'zh-CN' ? `最低 APC` : `Min APC`}</span><input class="kt-field" type="number" inputmode="decimal" name="min" min="0" step="any" placeholder="0" disabled></label>
    <label><span class="kt-label">${page.lang === 'zh-CN' ? `最高 APC` : `Max APC`}</span><input class="kt-field" type="number" inputmode="decimal" name="max" min="0" step="any" placeholder="1000" disabled></label>
    <label><span class="kt-label">${page.lang === 'zh-CN' ? `排序` : `Sort`}</span><select class="kt-field" name="sort">
      <option value="title">${page.lang === 'zh-CN' ? `刊名` : `Journal title`}</option>
      <option value="asc" disabled>${page.lang === 'zh-CN' ? `APC：从低到高` : `APC: low to high`}</option>
      <option value="desc" disabled>${page.lang === 'zh-CN' ? `APC：从高到低` : `APC: high to low`}</option>
    </select></label>
    <label><span class="kt-label">${page.lang === 'zh-CN' ? `刊名或 ISSN` : `Title or ISSN`}</span><input class="kt-field" type="search" name="q" placeholder="PLOS ONE / 1932-6203" maxlength="180" autocomplete="off"></label>
    <div class="kt-actions"><button class="kt-button" type="reset"><svg aria-hidden="true"><use href="${site.tool_icon_path ?? ''}#x"></use></svg>${page.lang === 'zh-CN' ? `清除筛选` : `Clear filters`}</button></div>
  </form>
  <p class="research-fine">${page.lang === 'zh-CN' ? `要填预算或按价格排序，请先选「报价币种」。如果一本期刊在这个币种下有多个 APC 报价，筛选和排序都用最高的一项。` : `To set a budget or sort by price, first pick a quoted currency. If a journal lists several APC amounts in that currency, both the filter and the sort use the highest one.`}</p>
  <section data-shortlist aria-labelledby="ja-shortlist" hidden>
    <h2 id="ja-shortlist" tabindex="-1">${page.lang === 'zh-CN' ? `比较清单` : `Comparison shortlist`}</h2>
    <p class="research-fine" data-saved-message role="status"></p>
    <div class="research-table-wrap" data-saved-table role="region" aria-labelledby="ja-shortlist" tabindex="0" hidden>
      <table class="research-table">
        <thead><tr>
          <th scope="col">${page.lang === 'zh-CN' ? `期刊` : `Journal`}</th>
          <th scope="col">APC</th>
          <th scope="col">${page.lang === 'zh-CN' ? `其他费用` : `Other fees`}</th>
          <th scope="col">${page.lang === 'zh-CN' ? `减免政策` : `Waiver policy`}</th>
          <th scope="col"><span class="kt-visually-hidden">${page.lang === 'zh-CN' ? `清单操作` : `Shortlist actions`}</span></th>
        </tr></thead>
        <tbody data-saved-rows></tbody>
      </table>
    </div>
  </section>
  <h2 id="ja-heading" tabindex="-1">${page.lang === 'zh-CN' ? `期刊费用` : `Journal charges`}</h2>
  <p class="research-fine" data-preview>${page.lang === 'zh-CN' ? `DOAJ 快照示例 · 共 ${ja?.record_count ?? ''} 本期刊` : `Examples from the DOAJ snapshot · ${ja?.record_count ?? ''} journals in total`}</p>
  <p class="research-fine" data-status role="status" hidden></p>
  <div class="research-table-wrap" data-table role="region" aria-labelledby="ja-heading" tabindex="0">
    <table class="research-table">
      <thead><tr>
        <th scope="col">${page.lang === 'zh-CN' ? `期刊` : `Journal`}</th>
        <th scope="col">APC</th>
        <th scope="col">${page.lang === 'zh-CN' ? `其他费用` : `Other fees`}</th>
        <th scope="col">${page.lang === 'zh-CN' ? `减免政策` : `Waiver policy`}</th>
        <th scope="col" data-action-heading hidden><span class="kt-visually-hidden">${page.lang === 'zh-CN' ? `清单操作` : `Shortlist actions`}</span></th>
      </tr></thead>
      <tbody data-rows>
      `;
  const items1 = entriesOf(ja?.preview);
  for (const j of items1) {
    output += `
        `;
    ja_issn = fallback(j?.online_issn, j?.print_issn);
    output += `
        <tr>
          <th scope="row"><a href="https://doaj.org/toc/${escapeHtml(j?.id)}"><bdi>${escapeHtml(j?.title)}</bdi></a>
            <div class="research-fine"><a href="${ja_find_path ?? ''}?q=${encodeURIComponent(ja_issn ?? '') ?? ''}">${escapeHtml(ja_issn)}</a>${j?.print_issn && j?.online_issn && j?.print_issn !== j?.online_issn ? ` · ${escapeHtml(j?.print_issn)}` : ''}</div>
          </th>
          <td>
            `;
    if (j?.apc_status === 'priced') {
      output += `
              `;
      const items2 = entriesOf(j?.apc_amounts);
      for (const [index2, price] of items2.entries()) {
        const loop2 = {
          index0: index2,
          index: index2 + 1,
          first: index2 === 0,
          last: index2 === items2.length - 1,
        };
        output += `${!loop2.first ? `<br>` : ''}${price?.amount ?? ''} ${escapeHtml(price?.currency)}`;
      }
      output += `
            `;
    } else
      output +=
        j?.apc_status === 'none'
          ? `${page.lang === 'zh-CN' ? `无 APC` : `No APC`}
            `
          : `${page.lang === 'zh-CN' ? `APC 金额未知` : `APC price unknown`}`;
    output += `
            ${j?.apc_url ? `<div class="research-fine"><a href="${escapeHtml(j?.apc_url)}">${page.lang === 'zh-CN' ? `APC 详情` : `APC details`}</a></div>` : ''}
          </td>
          <td>
            ${
              page.lang === 'zh-CN'
                ? `${j?.has_other_fees === true ? `有` : j?.has_other_fees === false ? `无` : `未知`}
            `
                : `${j?.has_other_fees === true ? `Yes` : j?.has_other_fees === false ? `No` : `Unknown`}`
            }
            ${j?.other_fees_url ? `<div class="research-fine"><a href="${escapeHtml(j?.other_fees_url)}">${page.lang === 'zh-CN' ? `费用详情` : `Fee details`}</a></div>` : ''}
          </td>
          <td>
            ${
              page.lang === 'zh-CN'
                ? `${j?.has_waiver === true ? `有` : j?.has_waiver === false ? `无` : `未知`}
            `
                : `${j?.has_waiver === true ? `Yes` : j?.has_waiver === false ? `No` : `Unknown`}`
            }
            ${j?.waiver_url ? `<div class="research-fine"><a href="${escapeHtml(j?.waiver_url)}">${page.lang === 'zh-CN' ? `减免详情` : `Waiver details`}</a></div>` : ''}
          </td>
        </tr>
      `;
  }
  output += `
      </tbody>
    </table>
  </div>
  `;
  ja_pager_label = '';
  ja_pager_label += `${page.lang === 'zh-CN' ? `期刊费用分页` : `Charge results pages`}`;
  output += `
  ${renderResearchPagerHtml(
    {
      page,
    },
    {
      label: ja_pager_label,
    },
  )}
</section>
`;
  return output;
}
