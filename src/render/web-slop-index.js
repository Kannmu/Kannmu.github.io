import renderToolGuideHtml from './tool-guide.js';
import { entriesOf, escapeHtml, formatDate, sizeOf } from '../lib/format.js';
export default function renderWebSlopIndexHtml({ page, site } = {}) {
  let base,
    c,
    citation_url,
    csv,
    icons,
    json,
    last_day,
    latest,
    marker_study,
    newest,
    pair_study,
    s,
    source_detail;
  let output = '';
  s = site.data?.web_slop_index;
  c = site.data?.web_slop_index_copy?.[page.lang];
  base = '/tools/web-slop-index/';
  csv = String(base ?? '') + 'history.csv';
  json = String(base ?? '') + 'data.json';
  citation_url = String(base ?? '') + 'llms.txt';
  icons = site.tool_icon_path;
  pair_study = 'https://arxiv.org/abs/2610.29162';
  marker_study = 'https://aclanthology.org/2025.coling-main.426/';
  output += `<div class="ws" data-web-slop data-url="${json ?? ''}">
  <header class="ws-heading">
    <p class="ws-kicker"><svg aria-hidden="true"><use href="${icons ?? ''}#activity"></use></svg>${c?.kicker ?? ''}</p>
    <h1>${c?.heading ?? ''}</h1>
    ${renderToolGuideHtml({
      page,
      site,
    })}
  </header>

  <div class="ws-readings">
    `;
  const items1 = entriesOf(s?.sources);
  for (const source of items1) {
    source_detail = String(source?.id ?? '') + '_detail';
    latest = (source?.weeks ?? []).filter((row) => row?.rolling != null)?.at(-1);
    output += `<section class="kt-panel ws-reading" data-source="${source?.id ?? ''}" aria-labelledby="ws-${source?.id ?? ''}">
      <h2 id="ws-${source?.id ?? ''}"><span class="ws-swatch" aria-hidden="true"></span>${c?.[source?.id] ?? ''}</h2>
      <p class="ws-source-detail">${c?.[source_detail] ?? ''}${latest && latest?.week !== s?.through ? ` · <time datetime="${latest?.week ?? ''}">${formatDate(latest?.week, c?.date_format)}</time>` : ''}</p>
      ${
        latest?.rolling
          ? `
      <div class="ws-number"><data value="${latest?.rolling?.index ?? ''}">${latest?.rolling?.index ?? ''}</data><span>${c?.current_index ?? ''}</span></div>
      <p class="ws-rate">${Number(Number(latest?.rolling?.rate ?? 0).toFixed(2)) ?? ''} ${c?.per_words ?? ''}</p>
      `
          : `
      <p class="ws-rate">${c?.no_reading ?? ''}</p>
      `
      }
    </section>
    `;
  }
  output += `
  </div>

  <section class="ws-trend kt-panel" id="trends" aria-labelledby="ws-trends">
    <div class="ws-chart-head">
      <div>
        <h2 id="ws-trends">${c?.history ?? ''}</h2>
        <p><a href="#ws-readings" data-readings-link>${escapeHtml(c?.table)}</a></p>
        ${s?.through ? `<p class="ws-fresh"><span>${c?.updated ?? ''}</span><span class="ws-dot" aria-hidden="true"></span><span>${c?.week_of ?? ''} <time datetime="${s?.through ?? ''}">${formatDate(s?.through, c?.date_format)}</time></span></p>` : ''}
      </div>
      <a href="${csv ?? ''}" class="kt-button ws-download" download title="${c?.read_csv ?? ''}" aria-label="${c?.read_csv ?? ''}"><svg aria-hidden="true"><use href="${icons ?? ''}#download"></use></svg>CSV</a>
    </div>
    <div class="ws-controls" data-controls inert>
      <div class="ws-segment" role="group" aria-label="${c?.metric_group ?? ''}">
        <button type="button" data-metric="index" aria-pressed="true">${c?.index ?? ''}</button>
        <button type="button" data-metric="unseen_rate" aria-pressed="false">${c?.unseen ?? ''}</button>
      </div>
      <div class="ws-segment ws-range" role="group" aria-label="${c?.range_group ?? ''}">
        <button type="button" data-range="26" aria-pressed="false">${c?.half_year ?? ''}</button>
        <button type="button" data-range="52" aria-pressed="false">${c?.year ?? ''}</button>
        <button type="button" data-range="all" aria-pressed="true">${c?.all ?? ''}</button>
      </div>
    </div>
    <p class="ws-unit" data-unit>${c?.client?.index_unit ?? ''}</p>
    <div class="ws-plot">
      <div class="ws-chart" data-chart role="img" aria-label="${c?.chart_label ?? ''}" aria-describedby="ws-chart-details"></div>
      <p class="ws-chart-status" data-chart-status role="status">${c?.loading ?? ''}</p>
      <noscript><p class="ws-chart-status">${c?.client?.no_chart ?? ''}</p><style>.ws-chart-status[data-chart-status], .ws-controls, .ws-unit, .ws-chart-foot { display: none; }.ws-plot { min-height: 5rem; }.ws-chart { height: 5rem; }</style></noscript>
    </div>
    <div class="ws-chart-foot" id="ws-chart-details">
      <div class="ws-legend" role="group" aria-label="${c?.corpus_group ?? ''}" data-legend inert>
        `;
  const items2 = entriesOf(s?.sources);
  for (const source of items2) {
    output += `
        <label data-source="${source?.id ?? ''}"><input type="checkbox" data-source-toggle="${source?.id ?? ''}" checked><span class="ws-swatch" aria-hidden="true"></span>${c?.[source?.id] ?? ''}</label>
        `;
  }
  output += `
      </div>
      <div class="ws-chart-meta"><span data-baseline>${c?.baseline ?? ''}</span><span>${c?.cadence ?? ''}</span></div>
    </div>
  </section>

  <section class="ws-section" id="method" aria-labelledby="ws-method">
    <h2 id="ws-method">${c?.method ?? ''}</h2>
    <div class="ws-method">
      <div><h3>${c?.sample_title ?? ''}</h3><p>${c?.sample_body ?? ''}</p></div>
      <div><h3>${c?.index_title ?? ''}</h3><p>${c?.index_body ?? ''}</p></div>
      <div><h3>${c?.pairs_title ?? ''}</h3><p>${c?.pairs_body ?? ''}</p></div>
    </div>
    <details class="ws-disclosure">
      <summary>${c?.markers ?? ''} <span>(${sizeOf(s?.markers) ?? ''})</span></summary>
      <ul class="ws-words" lang="en">`;
  const items3 = entriesOf(s?.markers);
  for (const marker of items3) {
    output += `<li>${escapeHtml(marker)}</li>`;
  }
  output += `</ul>
    </details>
  </section>

  <section class="ws-section" id="sources" aria-labelledby="ws-sources">
    <h2 id="ws-sources">${c?.data ?? ''}</h2>
    <ul class="ws-links">
      <li><a href="${csv ?? ''}" download><svg aria-hidden="true"><use href="${icons ?? ''}#download"></use></svg>${c?.read_csv ?? ''}</a></li>
      <li><a href="${json ?? ''}"><svg aria-hidden="true"><use href="${icons ?? ''}#code"></use></svg>${c?.read_json ?? ''}</a></li>
      <li><a href="${citation_url ?? ''}">${c?.cite ?? ''}</a></li>
    </ul>
    <details class="ws-disclosure" id="ws-readings">
      <summary>${c?.table ?? ''}</summary>
      <div class="ws-table-wrap" tabindex="0" role="region" aria-label="${c?.table ?? ''}">
        <table>
          <thead><tr><th scope="col">${c?.corpus ?? ''}</th><th scope="col">${c?.week ?? ''}</th><th scope="col">${c?.texts ?? ''}</th><th scope="col">${c?.words ?? ''}</th><th scope="col">${c?.marker_rate ?? ''}</th><th scope="col">${c?.index ?? ''}</th><th scope="col">${c?.unseen ?? ''}</th></tr></thead>
          <tbody>
            `;
  const items4 = entriesOf(s?.sources);
  for (const source of items4) {
    newest = [...(source?.weeks ?? [])].reverse();
    const items5 = entriesOf(newest).slice(0, 4);
    for (const row of items5) {
      output += `<tr><th scope="row">${c?.[source?.id] ?? ''}</th><td><time datetime="${row?.week ?? ''}">${row?.week ?? ''}</time></td><td>${row?.texts ?? ''}</td><td>${row?.words ?? ''}</td><td>${Number(Number(row?.rate ?? 0).toFixed(2)) ?? ''}</td><td>${row?.index ?? ''}</td><td>${Number(Number(row?.unseen_rate ?? 0).toFixed(2)) ?? ''}%</td></tr>`;
    }
  }
  output += `
          </tbody>
        </table>
      </div>
    </details>
    <ul class="ws-links ws-references">
      <li><a href="${pair_study ?? ''}">${c?.paper ?? ''}<svg aria-hidden="true"><use href="${icons ?? ''}#arrow-up-right"></use></svg></a></li>
      <li><a href="${marker_study ?? ''}">${c?.vocabulary ?? ''}<svg aria-hidden="true"><use href="${icons ?? ''}#arrow-up-right"></use></svg></a></li>
      <li><a href="https://hn.algolia.com/api">${c?.hn_api ?? ''}</a></li>
      <li><a href="https://info.arxiv.org/help/api/">${c?.arxiv_api ?? ''}</a></li>
    </ul>
  </section>
  <script type="application/json" data-locale>${JSON.stringify(c?.client ?? null) ?? ''}</script>
  `;
  if (s?.through) {
    last_day = formatDate(Number(formatDate(s?.through, '%s')) + Number(518400), '%Y-%m-%d');
    output += `<script type="application/ld+json">{
    "@context": "https://schema.org", "@type": "Dataset",
    "name": ${JSON.stringify(c?.heading ?? null) ?? ''}, "description": ${JSON.stringify(page.description ?? null) ?? ''},
    "url": ${JSON.stringify(new URL(page.url ?? '', site.url).href) ?? ''}, "inLanguage": "en",
    "temporalCoverage": ${JSON.stringify(String(String(s?.start ?? '') + '/') + String(last_day ?? '')) ?? ''}, "dateModified": ${JSON.stringify(s?.generated_at ?? null) ?? ''},
    "creator": {"@type": "Person", "name": ${JSON.stringify(site.author?.name ?? null) ?? ''}},
    "variableMeasured": ["Word count", "Tracked word matches per 10,000 words", "Marker index (2022 = 100)", "Share of unattested bigrams"],
    "citation": [${JSON.stringify(pair_study ?? null) ?? ''}, ${JSON.stringify(marker_study ?? null) ?? ''}],
    "distribution": [
      {"@type": "DataDownload", "encodingFormat": "application/json", "contentUrl": ${JSON.stringify(new URL(json ?? '', site.url).href) ?? ''}},
      {"@type": "DataDownload", "encodingFormat": "text/csv", "contentUrl": ${JSON.stringify(new URL(csv ?? '', site.url).href) ?? ''}}
    ]
  }</script>
  `;
  }
  output += `
</div>
`;
  return output;
}
