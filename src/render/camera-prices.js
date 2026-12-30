import renderCopyFeedbackIconHtml from './copy-feedback-icon.js';
import renderToolGuideHtml from './tool-guide.js';
import { entriesOf, escapeHtml, sizeOf } from '../lib/format.js';
import { projectNotes } from '../lib/project-notes.js';

export default function renderCameraPricesHtml({ page, site } = {}) {
  let current,
    data_url,
    icons,
    initial,
    initial_archive,
    initial_kind,
    initial_label,
    initial_market,
    initial_model,
    kinds,
    labels,
    market_data,
    markets,
    model_count,
    models,
    photo,
    photo_source,
    pick,
    picks,
    tool_zh;
  let output = '';
  tool_zh = false;
  if (page.lang === 'zh-CN') {
    tool_zh = true;
  }
  labels = site.data?.camera_labels?.en;
  initial_market = 'us-sold';
  initial_model = 'fujifilm-x100vi';
  initial_label = 'Fujifilm X100VI';
  initial_kind = 'compact';
  if (tool_zh) {
    labels = site.data?.camera_labels?.zh;
    initial_market = 'cn-archive';
    initial_model = 'fujifilm-x-t30';
    initial_label = '富士 X-T30';
    initial_kind = 'mirrorless';
  }
  market_data = site.data?.camera_market;
  initial = market_data?.models?.[initial_model]?.['us-sold']?.at(-1);
  initial_archive = market_data?.archive?.series?.[initial_model];
  models = (site.data?.camera_models?.brands ?? []).map((item) => item?.models);
  model_count = 0;
  const items1 = entriesOf(models);
  for (const group of items1) {
    model_count = Number(model_count ?? 0) + Number(sizeOf(group) ?? 0);
  }
  icons = site.tool_icon_path;
  markets = 'us-sold,cn-sold,cn-ask,cn-archive'.split(',').filter(Boolean);
  kinds = 'compact,mirrorless,dslr,film,action'.split(',').filter(Boolean);
  data_url = '/tools/camera-prices/market.json';
  photo = '/tools/camera-prices/x100vi.jpg';
  photo_source = 'https://commons.wikimedia.org/wiki/File:Fujifilm_X100VI_25_may_2024b.jpg';
  picks = 'fujifilm-x100vi,ricoh-gr-iii,ricoh-gr-iiix,fujifilm-x-t30-ii,canon-g7x-mark-iii,sony-a7-iv'
    .split(',')
    .filter(Boolean);
  output += `<header class="cp-title">
  <h1>${escapeHtml(labels?.heading)}</h1>
  ${renderToolGuideHtml({
    page,
    site,
  })}
</header>
<div id="camera-tool" data-market-url="${data_url ?? ''}" data-initial-market="${initial_market ?? ''}" data-initial-model="${initial_model ?? ''}">
  <div class="cp-market" role="group" aria-label="${escapeHtml(labels?.markets)}" data-interactive hidden>
    `;
  const items2 = entriesOf(markets);
  for (const market of items2) {
    output += `
    <button class="kt-button" type="button" data-market="${market ?? ''}" aria-pressed="${initial_market === market ? `true` : `false`}">${escapeHtml(labels?.[market])}</button>
    `;
  }
  output += `
  </div>
  <p class="cp-feedback" data-load-status role="status">${escapeHtml(labels?.loading)}</p>
  <noscript><p><a href="${data_url ?? ''}">${escapeHtml(labels?.dataLink)}</a></p><style>.cp-feedback{display:none}</style></noscript>
  <div class="cp-workspace">
    <aside class="cp-browser" data-interactive hidden aria-labelledby="cp-browse-title">
      <h2 id="cp-browse-title">${escapeHtml(labels?.browse)}</h2>
      <label class="kt-visually-hidden" for="cp-search">${escapeHtml(labels?.search)}</label>
      <div class="cp-search">
        <svg aria-hidden="true"><use href="${icons ?? ''}#search"></use></svg>
        <input class="kt-field" id="cp-search" type="search" placeholder="${escapeHtml(labels?.placeholder)}" maxlength="100" autocomplete="off">
      </div>
      <div class="cp-filters">
        <label><span class="kt-visually-hidden">${escapeHtml(labels?.brand)}</span><select class="kt-field" id="cp-brand">
          <option value="">${escapeHtml(labels?.allBrands)}</option>
          `;
  const items3 = entriesOf(site.data?.camera_models?.brands);
  for (const brand of items3) {
    output += `<option value="${brand?.id ?? ''}">${tool_zh ? `${escapeHtml(brand?.zh)}` : `${escapeHtml(brand?.name)}`}</option>`;
  }
  output += `
        </select></label>
        <label><span class="kt-visually-hidden">${escapeHtml(labels?.type)}</span><select class="kt-field" id="cp-type">
          <option value="">${escapeHtml(labels?.allTypes)}</option>
          `;
  const items4 = entriesOf(kinds);
  for (const kind of items4) {
    output += `<option value="${kind ?? ''}">${escapeHtml(labels?.[kind])}</option>`;
  }
  output += `
        </select></label>
      </div>
      <label class="cp-covered-only"><input id="cp-covered-only" type="checkbox"> ${escapeHtml(labels?.coveredOnly)}</label>
      <div class="cp-list-head"><span data-model-count aria-live="polite">${model_count ?? ''}</span><button class="cp-text-button" data-clear-filters type="button" hidden>${escapeHtml(labels?.clearFilters)}</button></div>
      <div class="cp-model-list" role="listbox" aria-label="${escapeHtml(labels?.listGroup)}" data-model-list></div>
    </aside>
    <article id="cp-detail" class="cp-detail" aria-labelledby="cp-model-name" tabindex="-1">
      <header class="cp-model-header">
        <div class="cp-model-photo" data-photo${!(initial_model === 'fujifilm-x100vi') ? ` hidden` : ''}><img src="${photo ?? ''}" width="330" height="206" alt="" loading="lazy" decoding="async"></div>
        <div class="cp-model-icon" data-model-icon${initial_model === 'fujifilm-x100vi' ? ` hidden` : ''}><svg aria-hidden="true"><use href="${icons ?? ''}#camera"></use></svg></div>
        <div class="cp-model-heading">
          <p class="cp-model-meta"><span data-model-kind>${escapeHtml(labels?.[initial_kind])}</span> <span aria-hidden="true">·</span> <span data-currency>${tool_zh ? `CNY` : `USD`}</span></p>
          <h2 id="cp-model-name">${escapeHtml(initial_label)}</h2>
          <p class="cp-state" data-state data-tone="${tool_zh ? `archived` : `fresh`}">${tool_zh ? `${escapeHtml(labels?.archived)}` : `${escapeHtml(labels?.fresh)}`}</p>
        </div>
        <button class="kt-button cp-icon-button" data-copy type="button" title="${escapeHtml(labels?.share)}" aria-label="${escapeHtml(labels?.share)}" data-interactive hidden>${renderCopyFeedbackIconHtml(
          {
            site,
          },
        )}</button>
      </header>
      <p class="cp-copy-status" role="status" data-copy-status></p>
      <input class="kt-field cp-copy-field" aria-label="${escapeHtml(labels?.shareField)}" type="url" readonly hidden data-copy-field>

      <div class="cp-overview">
        <dl class="cp-metrics" data-metrics>
          ${
            tool_zh && initial_archive
              ? `
          <div><dt>${escapeHtml(labels?.lastArchive)}</dt><dd>¥${initial_archive?.at(-1) ?? ''}</dd></div>
          <div><dt>${escapeHtml(labels?.archivePoints)}</dt><dd>${sizeOf(initial_archive) ?? ''}</dd></div>
          <div><dt>${escapeHtml(labels?.archiveDate)}</dt><dd><time datetime="${market_data?.archive?.asOf ?? ''}">${market_data?.archive?.asOf ?? ''}</time></dd></div>
          `
              : initial
                ? `
          <div><dt>${escapeHtml(labels?.median)}</dt><dd>$${initial?.median ?? ''}</dd></div>
          <div><dt>${escapeHtml(labels?.middle)}</dt><dd>$${initial?.low ?? ''}–$${initial?.high ?? ''}</dd></div>
          <div><dt>${escapeHtml(labels?.sales)}</dt><dd>${initial?.count ?? ''}</dd></div>
          `
                : `<div><dt>${escapeHtml(labels?.missing)}</dt><dd>—</dd></div>`
          }
        </dl>
        <div class="cp-provenance" data-provenance>
          ${
            tool_zh
              ? `<p>${escapeHtml(labels?.archiveValue)}</p>
          `
              : initial
                ? `
            <p><a href="https://www.soldcomps.io">${escapeHtml(labels?.soldcomps)}</a> · ${escapeHtml(labels?.checked)} <time datetime="${initial?.date ?? ''}">${initial?.date ?? ''}</time></p>
          `
                : ''
          }
        </div>
      </div>

      <div class="cp-analysis" data-interactive hidden>
        <section class="cp-history" aria-labelledby="cp-history-title">
          <div class="cp-section-head">
            <h3 id="cp-history-title">${escapeHtml(labels?.history)}</h3>
            <div class="cp-period" data-period role="group" aria-label="${escapeHtml(labels?.range)}">
              <button class="kt-button" type="button" data-days="30" aria-pressed="false">${tool_zh ? `30天` : `30D`}</button>
              <button class="kt-button" type="button" data-days="90" aria-pressed="false">${tool_zh ? `90天` : `90D`}</button>
              <button class="kt-button" type="button" data-days="365" aria-pressed="false">${tool_zh ? `1年` : `1Y`}</button>
              <button class="kt-button" type="button" data-days="0" aria-pressed="true">${escapeHtml(labels?.all)}</button>
            </div>
          </div>
          <p class="cp-chart-note" data-chart-note></p>
          <div class="cp-chart" data-chart-wrap hidden><canvas data-chart role="img" aria-label="${escapeHtml(labels?.history)}" hidden></canvas></div>
          <p class="cp-chart-empty" data-chart-empty hidden></p>
          <div class="cp-history-foot">
            <details data-history-table hidden>
              <summary id="cp-history-table-title">${escapeHtml(labels?.historyTable)}</summary>
              <div class="kt-table-scroll" tabindex="0" role="region" aria-labelledby="cp-history-table-title">
                <table><caption class="kt-visually-hidden">${escapeHtml(labels?.history)}</caption><thead></thead><tbody></tbody></table>
              </div>
            </details>
            <button class="kt-button cp-icon-button" data-csv type="button" title="${escapeHtml(labels?.download)}" aria-label="${escapeHtml(labels?.download)}" hidden><svg aria-hidden="true"><use href="${icons ?? ''}#download"></use></svg></button>
          </div>
        </section>
        <section class="cp-quote" aria-labelledby="cp-quote-title">
          <h3 id="cp-quote-title">${escapeHtml(labels?.quote)}</h3>
          <div class="cp-quote-field" data-quote-field hidden>
            <label class="kt-label" for="cp-quote">${escapeHtml(labels?.askingQuote)}</label>
            <div class="cp-money-field"><span data-quote-currency aria-hidden="true"></span><input id="cp-quote" class="kt-field" inputmode="decimal" autocomplete="off" maxlength="12" aria-describedby="cp-quote-hint" placeholder="0.00"></div>
            <p id="cp-quote-hint">${escapeHtml(labels?.quoteHint)}</p>
          </div>
          <div class="cp-result" aria-live="polite" data-verdict></div>
          <a class="cp-market-link" data-market-link href="https://www.goofish.com/" rel="noopener" target="_blank">${escapeHtml(labels?.xianyu)} <svg aria-hidden="true"><use href="${icons ?? ''}#arrow-up-right"></use></svg></a>
        </section>
      </div>
    </article>
  </div>
  <div class="cp-popular" aria-label="${escapeHtml(labels?.popular)}">
    <strong>${escapeHtml(labels?.popular)}</strong>`;
  const items5 = entriesOf(picks);
  for (const id of items5) {
    const items6 = entriesOf(site.data?.camera_models?.brands);
    for (const brand of items6) {
      pick = (brand?.models ?? []).filter((item) => item?.id === id)?.[0];
      output += `${pick ? `<a href="${page.url ?? ''}?model=${id ?? ''}#cp-detail" data-pick="${id ?? ''}">${tool_zh ? `${escapeHtml(brand?.zh)}` : `${escapeHtml(brand?.name)}`} ${escapeHtml(pick?.name)}</a>` : ''}`;
    }
  }
  output += `</div>
</div>

<section class="cp-secondary">
  <h2 id="cp-covered-title">${escapeHtml(labels?.covered)} <span>USD</span></h2>
  <div class="kt-table-scroll" tabindex="0" role="region" aria-labelledby="cp-covered-title">
    <table class="cp-benchmark-table">
      <thead><tr><th scope="col">${escapeHtml(labels?.model)}</th><th scope="col">${escapeHtml(labels?.middle)}</th><th scope="col">${escapeHtml(labels?.sales)}</th><th scope="col">${escapeHtml(labels?.checked)}</th></tr></thead>
      <tbody>`;
  const items7 = entriesOf(site.data?.camera_models?.brands);
  for (const brand of items7) {
    const items8 = entriesOf(brand?.models);
    for (const model of items8) {
      current = market_data?.models?.[model?.id]?.['us-sold']?.at(-1);
      output += `${current?.source === 'soldcomps' ? `<tr><th scope="row"><a href="${page.url ?? ''}?market=us-sold&amp;model=${model?.id ?? ''}#cp-detail" data-pick="${model?.id ?? ''}" data-pick-market="us-sold">${tool_zh ? `${escapeHtml(brand?.zh)}` : `${escapeHtml(brand?.name)}`} ${escapeHtml(model?.name)}</a></th><td>$${current?.low ?? ''}–$${current?.high ?? ''}</td><td>${current?.count ?? ''}</td><td><time datetime="${current?.date ?? ''}">${current?.date ?? ''}</time></td></tr>` : ''}`;
    }
  }
  output += `</tbody>
    </table>
  </div>
  <p><a href="https://www.soldcomps.io">${escapeHtml(labels?.soldcomps)}</a></p>
</section>
${projectNotes({ page, site })}
<section class="cp-secondary cp-methods" aria-labelledby="cp-methods-title">
  <h2 id="cp-methods-title">${escapeHtml(labels?.methods)}</h2>
  <ul class="cp-source-links" role="list">
    <li><a href="https://www.soldcomps.io/comps">SoldComps.io</a></li>
    <li><a href="https://techafterlife.com/price-index/">Tech Afterlife</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>)</li>
    <li><a href="https://lastroll.co/prices/">lastroll</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>)</li>
    <li><a href="/Data/Data.json">${escapeHtml(labels?.['cn-archive'])}</a></li>
    <li><a href="${data_url ?? ''}">${escapeHtml(labels?.dataLink)}</a></li>
    <li><a href="${photo_source ?? ''}">${escapeHtml(labels?.photoCredit)}</a></li>
  </ul>
</section>
<script type="application/json" id="cp-catalog">${JSON.stringify(site.data?.camera_models ?? null) ?? ''}</script>
<script type="application/json" id="cp-labels">${JSON.stringify(labels ?? null) ?? ''}</script>
`;
  return output;
}
