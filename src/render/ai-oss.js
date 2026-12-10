import renderToolGuideHtml from './tool-guide.js';
import { entriesOf, escapeHtml, fallback, sizeOf } from '../lib/format.js';
export default function renderAiOssHtml({ page, site } = {}) {
  let base, c, data_url, fields, first, icons, signals, snapshot, stat_key, stats, topics;
  let output = '';
  snapshot = site.data?.ai_oss;
  c = site.data?.ai_oss_copy?.[page.lang];
  base = '/tools/ai-oss/';
  icons = site.tool_icon_path;
  data_url = String(base ?? '') + 'data.json';
  topics = 'all,agents,rag,mcp,infra'.split(',').filter(Boolean);
  signals = 'usage,balanced,stars,unscored'.split(',').filter(Boolean);
  stats = 'tracked,scored,usage,stars'.split(',').filter(Boolean);
  fields = 'gap,stars_label,downloads,closed'.split(',').filter(Boolean);
  first = snapshot?.projects?.[0];
  output += `<div class="oss" data-oss data-source="${data_url ?? ''}">
  <header class="oss-heading">
    <div>
      <p class="oss-kicker"><svg aria-hidden="true"><use href="${icons ?? ''}#activity"></use></svg>${c?.kicker ?? ''}</p>
      <h1>${c?.heading ?? ''}</h1>
      ${renderToolGuideHtml({
        page,
        site,
      })}
    </div>
    <a class="oss-snapshot" href="#method">
      <span class="oss-snapshot-label"><i aria-hidden="true"></i>${c?.snapshot ?? ''}</span>
      <time datetime="${snapshot?.asOf ?? ''}">${fallback(String(String(snapshot?.asOf ?? '').replaceAll('T', ' ') ?? '').replaceAll('Z', ' UTC'), '—') ?? ''}</time>
      <svg aria-hidden="true"><use href="${icons ?? ''}#arrow-up-right"></use></svg>
    </a>
  </header>

  <dl class="oss-stats">
    `;
  const items1 = entriesOf(stats);
  for (const key of items1) {
    output += `
      `;
    stat_key = key;
    output += `
      `;
    if (key === 'usage') {
      stat_key = 'usageLed';
    } else if (key === 'stars') {
      stat_key = 'starLed';
    }
    output += `
      <div class="oss-stat" data-stat="${key ?? ''}"><dt>${c?.[key] ?? ''}</dt><dd>${fallback(snapshot?.summary?.[stat_key], 0) ?? ''}</dd></div>
    `;
  }
  output += `
  </dl>

  <div class="oss-toolbar" data-interactive hidden>
    <div class="oss-segments" role="group" aria-label="${c?.categories ?? ''}">
      `;
  const items2 = entriesOf(topics);
  for (const topic of items2) {
    output += `<button type="button" data-topic="${topic ?? ''}" aria-pressed="${topic === 'all' ? `true` : `false`}">${c?.[topic] ?? ''}</button>`;
  }
  output += `
    </div>
    <div class="oss-controls">
      <label class="oss-search">
        <svg aria-hidden="true"><use href="${icons ?? ''}#search"></use></svg>
        <span class="kt-visually-hidden">${c?.search ?? ''}</span>
        <input class="kt-field" type="search" placeholder="${c?.search ?? ''}" autocomplete="off" maxlength="100" data-search>
      </label>
      <label><span class="kt-visually-hidden">${c?.signal ?? ''}</span><select class="kt-field" data-signal>
        <option value="all">${c?.all_signals ?? ''}</option>
        `;
  const items3 = entriesOf(signals);
  for (const signal of items3) {
    output += `<option value="${signal ?? ''}">${c?.[signal] ?? ''}</option>`;
  }
  output += `
      </select></label>
    </div>
  </div>
  <p class="oss-error" data-load-error role="status" hidden>${c?.client?.load_failed ?? ''}</p>

  <section class="oss-explore" aria-label="${c?.chart ?? ''}" data-interactive hidden>
    <figure class="oss-scatter">
      <figcaption class="oss-section-head">
        <div><h2>${c?.chart ?? ''}</h2><p>${c?.scale ?? ''}</p></div>
        <span class="oss-mono oss-count" data-plotted></span>
      </figcaption>
      <div class="oss-plot" data-plot></div>
      <ul class="oss-legend" aria-label="${c?.legend ?? ''}">
        `;
  const items4 = entriesOf(signals).slice(0, 3);
  for (const signal of items4) {
    output += `<li><i class="oss-dot" data-tone="${signal ?? ''}" aria-hidden="true"></i>${c?.[signal] ?? ''}</li>`;
  }
  output += `
        <li><i class="oss-parity" aria-hidden="true"></i>${c?.parity ?? ''}</li>
      </ul>
    </figure>
    <aside class="oss-lens" id="project" aria-labelledby="oss-lens-heading">
      <div class="oss-lens-header">
        <h2 id="oss-lens-heading" class="oss-mono"><svg aria-hidden="true"><use href="${icons ?? ''}#activity"></use></svg>${c?.lens ?? ''}</h2>
        <a class="kt-button oss-repo-link" data-github hidden>GitHub<svg aria-hidden="true"><use href="${icons ?? ''}#arrow-up-right"></use></svg></a>
      </div>
      <div data-lens-live aria-live="polite" aria-atomic="true">
        <h3 class="oss-project-name" data-project-name>${escapeHtml(first?.name)}</h3>
        <div class="oss-project-meta" data-project-meta></div>
      </div>
      <dl class="oss-lens-metrics" data-detail-metrics>
        `;
  const items5 = entriesOf(fields);
  for (const key of items5) {
    output += `
        <div class="oss-metric" data-metric="${key ?? ''}">
          <dt>${c?.[key] ?? ''}</dt>
          <dd data-value>—</dd><dd class="oss-metric-note" data-note></dd>
        </div>
        `;
  }
  output += `
      </dl>
      <div class="oss-history" data-history>
        <div class="oss-history-head"><h3>${c?.history ?? ''}</h3><span class="oss-mono" data-observations></span></div>
        <div data-trends></div>
      </div>
    </aside>
  </section>

  <section class="oss-board" id="leaderboard" aria-labelledby="oss-board-heading">
    <div class="oss-section-head oss-board-head">
      <div><h2 id="oss-board-heading">${c?.table ?? ''}</h2><p role="status" data-result-count hidden></p></div>
      <div class="oss-board-actions">
        <button type="button" class="kt-button oss-action" data-export data-interactive hidden aria-label="${c?.export ?? ''}" title="${c?.export ?? ''}"><svg aria-hidden="true"><use href="${icons ?? ''}#download"></use></svg>CSV</button>
        <a class="kt-button oss-action" href="${data_url ?? ''}"><svg aria-hidden="true"><use href="${icons ?? ''}#code"></use></svg>${c?.data ?? ''}</a>
      </div>
    </div>
    <div class="kt-table-scroll oss-table-wrap" tabindex="0" role="region" aria-labelledby="oss-board-heading">
      <table class="oss-table">
        <thead><tr>
          <th scope="col" class="oss-rank"><span aria-hidden="true">#</span><span class="kt-visually-hidden">${c?.rank ?? ''}</span></th>
          <th scope="col">${c?.project ?? ''}</th>
          `;
  const items6 = entriesOf(fields);
  for (const key of items6) {
    output += `<th scope="col" data-sort="${key ?? ''}"${key === 'gap' ? ` aria-sort="descending"` : ''}>${c?.[key] ?? ''}</th>`;
  }
  output += `
        </tr></thead>
        <tbody data-rows>
          `;
  const items7 = entriesOf(snapshot?.projects);
  for (const [index7, row] of items7.entries()) {
    const loop7 = {
      index0: index7,
      index: index7 + 1,
      first: index7 === 0,
      last: index7 === items7.length - 1,
    };
    output += `
          <tr>
            <td class="oss-rank oss-mono">${loop7?.index ?? ''}</td>
            <th scope="row"><a class="oss-repo" href="${escapeHtml(row?.url)}">${escapeHtml(row?.name)}</a><small>${c?.[row?.category] ?? ''}${row?.package ? ` · ${escapeHtml(row?.package?.name)}` : ''}</small></th>
            <td data-tone="${row?.signal ?? ''}">${row?.gapScore != null ? `<strong>${Number(Number(row?.gapScore ?? 0).toFixed(1)) ?? ''}</strong>` : `<span aria-label="${c?.no_data ?? ''}">—</span>`}</td>
            <td>${row?.stars ?? ''}</td>
            <td>${row?.weeklyDownloads != null ? `${row?.weeklyDownloads ?? ''}` : `<span aria-label="${c?.no_data ?? ''}">—</span>`}</td>
            <td>${row?.issues?.rate != null ? `${row?.issues?.rate ?? ''}%` : `<span aria-label="${c?.no_data ?? ''}">—</span>`}</td>
          </tr>
          `;
  }
  output += `
        </tbody>
      </table>
    </div>
    <p class="oss-empty-row" data-oss-empty role="status"${sizeOf(snapshot?.projects) > 0 ? ` hidden` : ''}>${c?.no_snapshot ?? ''}</p>
  </section>

  <section class="oss-method" id="method" aria-labelledby="oss-method-heading">
    <h2 id="oss-method-heading">${c?.sources ?? ''}</h2>
    <div class="oss-method-grid">
      <article><h3>${c?.score_title ?? ''}</h3><p>${c?.score_text ?? ''}</p><p>${c?.signals_text ?? ''}</p></article>
      <article><h3>${c?.discovery_title ?? ''}</h3><p>${c?.discovery_text ?? ''}</p><p><a href="https://github.com/trending?since=weekly">GitHub Trending</a> · <a href="https://pypistats.org/api/">PyPI Stats</a> · <a href="https://github.com/npm/registry/blob/master/docs/download-counts.md">npm</a></p></article>
      <article><h3>${c?.issue_title ?? ''}</h3><p>${c?.issue_text ?? ''}</p><p><a href="https://docs.github.com/en/rest/search/search">GitHub REST API</a></p></article>
    </div>
  </section>
  <script type="application/json" data-copy>${JSON.stringify(c ?? null) ?? ''}</script>
  <script type="application/ld+json">{
    "@context":"https://schema.org","@type":"Dataset","name":${JSON.stringify(c?.name ?? null) ?? ''},"description":${JSON.stringify(page.description ?? null) ?? ''},"url":${JSON.stringify(new URL(page.url ?? '', site.url).href) ?? ''},"inLanguage":${JSON.stringify(page.lang ?? null) ?? ''},${snapshot?.asOf ? `"dateModified":${JSON.stringify(snapshot?.asOf ?? null) ?? ''},` : ''}
    "creator":{"@type":"Person","name":"Linhan Fan","url":${JSON.stringify(new URL('/about/', site.url).href) ?? ''}},"keywords":["Open-source AI","GitHub Stars","PyPI Downloads","npm Downloads","Agent","RAG","MCP"],"distribution":{"@type":"DataDownload","encodingFormat":"application/json","contentUrl":${JSON.stringify(new URL(data_url ?? '', site.url).href) ?? ''}}
  }</script>
</div>
`;
  return output;
}
