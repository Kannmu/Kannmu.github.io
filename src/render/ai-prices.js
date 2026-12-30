import { projectNotes } from '../lib/project-notes.js';
import renderToolGuideHtml from './tool-guide.js';
import { entriesOf, escapeHtml, fallback, sizeOf } from '../lib/format.js';
export default function renderAiPricesHtml({ page, site } = {}) {
  let channels,
    data,
    first,
    first_market,
    lang_key,
    market,
    median,
    mid_high,
    mid_low,
    namespace,
    quotes,
    rows,
    sprite,
    summary_count,
    ui;
  let output = '';
  data = site.data?.ai_prices;
  ui = site.data?.ai_prices_ui?.[page.lang];
  namespace = '/tools/ai-prices/';
  sprite = site.tool_icon_path;
  rows = (
    (
      ((data?.quotes ?? []).filter((item) => item?.plan === 'gemini-pro') ?? []).filter(
        (item) => item?.channel === 'web',
      ) ?? []
    ).filter((item) => item?.cycle === 'month') ?? []
  ).filter((item) => item?.rankable === true);
  first = rows?.[0];
  first_market = (data?.markets ?? []).filter((item) => item?.code === first?.market)?.[0];
  lang_key = 'en';
  if (page.lang === 'zh-CN') {
    lang_key = 'zh';
  }
  output += `<div class="ap" id="ai-prices" data-sprite="${sprite ?? ''}">
  <header class="ap-heading">
    <h1>${ui?.title ?? ''}</h1>
    ${data?.checkedAt ? `<p class="ap-date"><span>${ui?.checked ?? ''}</span> <time datetime="${data?.checkedAt ?? ''}">${String(String(data?.checkedAt ?? '').replaceAll('T', ' ') ?? '').replaceAll('Z', ' UTC') ?? ''}</time></p>` : ''}
  </header>
  ${renderToolGuideHtml({
    page,
    site,
  })}

  <div class="ap-provider-bar" role="group" aria-label="${ui?.provider ?? ''}" data-ap-live hidden>
    `;
  const items1 = entriesOf(data?.providers);
  for (const [index1, provider] of items1.entries()) {
    const loop1 = {
      index0: index1,
      index: index1 + 1,
      first: index1 === 0,
      last: index1 === items1.length - 1,
    };
    output += `
    <button type="button" class="ap-provider" data-ap-provider="${provider?.id ?? ''}" aria-pressed="${loop1.first ? `true` : `false`}">
      <span class="ap-provider-icon" aria-hidden="true"><svg><use href="${sprite ?? ''}#`;
    switch (provider?.id) {
      case 'gemini':
        output += `sparkles`;
        break;
      case 'claude':
        output += `activity`;
        break;
      default:
        output += `code`;
    }
    output += `"></use></svg></span>
      <span><strong>${provider?.name ?? ''}</strong><small>${provider?.company ?? ''}</small></span>
    </button>
    `;
  }
  output += `
  </div>

  <div class="ap-platforms" role="group" aria-label="${ui?.channel ?? ''}" data-ap-live hidden>
    `;
  channels = 'web,ios'.split(',').filter(Boolean);
  output += `
    `;
  const items2 = entriesOf(channels);
  for (const channel of items2) {
    output += `
    <button type="button" class="ap-platform" data-ap-channel="${channel ?? ''}" aria-pressed="false">
      <svg aria-hidden="true"><use href="${sprite ?? ''}#${channel === 'web' ? `globe` : `badge-dollar-sign`}"></use></svg>
      <span>${ui?.[channel] ?? ''}</span>
      <small></small>
    </button>
    `;
  }
  output += `
  </div>

  <div class="ap-filters" data-ap-live hidden>
    <label>${ui?.plan ?? ''}<select id="ap-plan" class="kt-field"></select></label>
    <label>${ui?.cycle ?? ''}<select id="ap-cycle" class="kt-field"></select></label>
    <label class="ap-currency">${ui?.currency ?? ''}<select id="ap-currency" class="kt-field"></select></label>
  </div>

  <dl class="ap-overview" id="ap-overview">
    <div class="ap-low"><dt id="ap-low-label">${ui?.lowest ?? ''}</dt><dd id="ap-low-value">${first ? `$${Number(Number(first?.usd ?? 0).toFixed(2)) ?? ''}` : `–`}</dd><dd class="ap-sub" id="ap-low-sub">${escapeHtml(first_market?.[lang_key])}</dd></div>
    `;
  mid_high = Math.floor(Number(sizeOf(rows) ?? 0) / Number(2));
  mid_low = Math.floor(Number(Number(sizeOf(rows) ?? 0) - Number(1)) / Number(2));
  output += `
    `;
  median = Number(Number(rows?.[mid_high]?.usd ?? 0) + Number(rows?.[mid_low]?.usd ?? 0)) / Number(2.0);
  output += `
    <div><dt>${ui?.median ?? ''}</dt><dd id="ap-mid-value">${sizeOf(rows) > 0 ? `$${Number(Number(median ?? 0).toFixed(2)) ?? ''}` : `–`}</dd></div>
    <div><dt>${ui?.coverage ?? ''}</dt><dd id="ap-count">${sizeOf(rows) ?? ''}</dd></div>
  </dl>

  <section class="ap-section" id="market-prices" aria-labelledby="ap-compare-heading">
    <div class="ap-section-head">
      <div><h2 id="ap-compare-heading">${ui?.compare ?? ''}</h2><p id="ap-note" hidden></p></div>
      <button id="ap-download" class="kt-button" type="button" data-ap-live hidden><svg aria-hidden="true"><use href="${sprite ?? ''}#download"></use></svg>${ui?.download ?? ''}</button>
    </div>
    <div class="ap-find" data-ap-live hidden>
      <label class="ap-search"><span class="kt-visually-hidden">${ui?.search ?? ''}</span><svg aria-hidden="true"><use href="${sprite ?? ''}#search"></use></svg><input id="ap-search" class="kt-field" type="search" autocomplete="off" placeholder="${escapeHtml(ui?.placeholder)}"></label>
      <label class="ap-sort"><span class="kt-visually-hidden">${ui?.sort ?? ''}</span><select id="ap-sort" class="kt-field"><option value="asc">${ui?.asc ?? ''}</option><option value="desc">${ui?.desc ?? ''}</option><option value="name">${ui?.name ?? ''}</option></select></label>
      <label class="ap-toggle"><input type="checkbox" id="ap-unpriced">${ui?.unpriced ?? ''}</label>
    </div>
    <div class="kt-table-scroll ap-table-wrap" tabindex="0" role="region" aria-labelledby="ap-compare-heading">
      <table class="ap-table" aria-labelledby="ap-compare-heading">
        <thead><tr><th scope="col">${ui?.rank ?? ''}</th><th scope="col">${ui?.market ?? ''}</th><th scope="col">${ui?.local ?? ''}</th><th scope="col" id="ap-fx-column">${ui?.converted ?? ''} USD</th><th scope="col">${ui?.source ?? ''}</th></tr></thead>
        <tbody id="ap-rows">
          `;
  const items3 = entriesOf(rows).slice(0, 12);
  for (const [index3, row] of items3.entries()) {
    const loop3 = {
      index0: index3,
      index: index3 + 1,
      first: index3 === 0,
      last: index3 === items3.length - 1,
    };
    market = (data?.markets ?? []).filter((item) => item?.code === row?.market)?.[0];
    output += `
          <tr><td>${loop3?.index ?? ''}</td><th scope="row">${escapeHtml(market?.[lang_key])} <small>${row?.market ?? ''}</small></th><td>${row?.amount ?? ''} ${row?.currency ?? ''}</td><td>$${Number(Number(row?.usd ?? 0).toFixed(2)) ?? ''}</td><td><a class="ap-source" href="${escapeHtml(row?.source)}" rel="noopener" target="_blank" title="${ui?.source ?? ''}: ${escapeHtml(market?.[lang_key])}"><svg aria-hidden="true"><use href="${sprite ?? ''}#arrow-up-right"></use></svg><span class="kt-visually-hidden">${ui?.source ?? ''}: ${escapeHtml(market?.[lang_key])}</span></a></td></tr>
          `;
  }
  output += `
        </tbody>
      </table>
    </div>
    <p class="ap-muted" id="ap-empty" role="status"${sizeOf(rows) > 0 ? ` hidden` : ''}>${ui?.noQuote ?? ''}</p>
    <div class="ap-table-foot"><span id="ap-results" aria-live="polite"></span><button id="ap-more" type="button" class="kt-button" hidden>${ui?.more ?? ''}</button></div>
  </section>

  <section class="ap-section" id="price-history" aria-labelledby="ap-history-heading">
    <div class="ap-section-head">
      <h2 id="ap-history-heading">${ui?.history ?? ''}</h2>
      <label class="ap-history-filter" data-ap-live hidden><span>${ui?.historyMarket ?? ''}</span><select id="ap-history-market" class="kt-field"></select></label>
    </div>
    <div id="ap-chart" class="ap-chart" hidden></div>
    <ol id="ap-events" class="ap-events"></ol>
    <p id="ap-history-empty" class="ap-muted" hidden>${ui?.historyEmpty ?? ''}</p>
    <noscript><a href="${String(namespace ?? '') + 'data.json'}">${ui?.json ?? ''}</a></noscript>
  </section>

  <section class="ap-section" id="all-plans" aria-labelledby="ap-plan-heading">
    <div class="ap-section-head"><h2 id="ap-plan-heading">${ui?.overview ?? ''}</h2></div>
    <div class="ap-plan-index">
      `;
  const items4 = entriesOf(data?.providers);
  for (const provider of items4) {
    output += `
      <section aria-labelledby="ap-plans-${provider?.id ?? ''}">
        <h3 id="ap-plans-${provider?.id ?? ''}">${provider?.name ?? ''} <a class="ap-source" href="${escapeHtml(provider?.url)}" rel="noopener" target="_blank" title="${ui?.listPrice ?? ''}"><svg aria-hidden="true"><use href="${sprite ?? ''}#arrow-up-right"></use></svg><span class="kt-visually-hidden">${ui?.listPrice ?? ''}</span></a></h3>
        <ul>
          `;
    const items5 = entriesOf(provider?.plans);
    for (const plan of items5) {
      output += `
          `;
      quotes = (
        ((data?.quotes ?? []).filter((item) => item?.plan === plan?.id) ?? []).filter(
          (item) => item?.channel === 'web',
        ) ?? []
      ).filter((item) => item?.currency === 'USD');
      output += `
          <li><span>${plan?.name ?? ''}</span><span>
            `;
      summary_count = 0;
      output += `
            `;
      const items6 = entriesOf(quotes);
      for (const quote of items6) {
        if (quote?.market === 'US' || quote?.market == null) {
          output += `
            ${summary_count > 0 ? `<br>` : ''}`;
          summary_count = Number(summary_count ?? 0) + Number(1);
          output += `
            <a href="${escapeHtml(quote?.source)}" rel="noopener" target="_blank">$${quote?.amount ?? ''}<small>${quote?.cycle === 'year' ? `${ui?.perYear ?? ''}` : `${ui?.perMonth ?? ''}`}</small></a>
            `;
        }
      }
      output += `
            ${summary_count === 0 ? `–` : ''}
          </span></li>
          `;
    }
    output += `
        </ul>
      </section>
      `;
  }
  output += `
    </div>
  </section>

  ${projectNotes({ page, site })}
  <section class="ap-section ap-method" id="sources" aria-labelledby="ap-sources-heading">
    <h2 id="ap-sources-heading">${ui?.methodology ?? ''}</h2>
    <ul><li><a href="${fallback(data?.fx?.source, 'https://frankfurter.dev/') ?? ''}">Frankfurter</a></li><li><a href="${String(namespace ?? '') + 'data.json'}">${ui?.json ?? ''}</a></li></ul>
  </section>
</div>

<script type="application/json" id="ap-data">${String(JSON.stringify(data ?? null) ?? '').replaceAll('<', '\\u003c') ?? ''}</script>
<script type="application/json" id="ap-language">${String(JSON.stringify(ui ?? null) ?? '').replaceAll('<', '\\u003c') ?? ''}</script>
<script type="application/ld+json">{
  "@context":"https://schema.org","@type":"Dataset",
  "name":${JSON.stringify(ui?.title ?? null) ?? ''},"description":${JSON.stringify(page.description ?? null) ?? ''},"inLanguage":${JSON.stringify(page.lang ?? null) ?? ''},
  "url":${JSON.stringify(new URL(page.url ?? '', site.url).href) ?? ''},"dateModified":${JSON.stringify(data?.checkedAt ?? null) ?? ''},"isAccessibleForFree":true,
  "keywords":["Gemini","Claude","ChatGPT","AI subscription pricing"],
  "distribution":[{"@type":"DataDownload","encodingFormat":"application/json","contentUrl":${JSON.stringify(new URL(String(namespace ?? '') + 'data.json', site.url).href) ?? ''}}]
}</script>
`;
  return output;
}
