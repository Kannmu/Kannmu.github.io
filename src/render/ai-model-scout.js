import renderDialogCloseHtml from './dialog-close.js';
import renderToolGuideHtml from './tool-guide.js';
import { entriesOf, escapeHtml, sizeOf } from '../lib/format.js';
export default function renderAiModelScoutHtml({ page, site } = {}) {
  let b,
    base,
    c,
    coding_url,
    dataset_url,
    icons,
    label,
    metric_key,
    modes,
    pricing_url,
    webdev_url,
    winner,
    winner_id,
    writing_models,
    writing_url;
  let output = '';
  b = site.data?.ai_model_scout;
  c = site.data?.ai_model_scout_copy?.[page.lang];
  base = '/tools/ai-model-scout/';
  icons = site.tool_icon_path;
  writing_url = 'https://arena.ai/leaderboard/chat/text/creative-writing';
  coding_url = 'https://arena.ai/leaderboard/chat/text/coding';
  webdev_url = 'https://arena.ai/leaderboard/code';
  pricing_url = 'https://models.dev/';
  dataset_url = 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset';
  modes = 'writing,coding,value'.split(',').filter(Boolean);
  writing_models = (b?.models ?? []).filter((row) => row?.writing != null);
  output += `<div class="ab" data-model-scout data-url="${String(base ?? '') + 'data.json'}">
  <header class="ab-heading">
    <h1>${escapeHtml(c?.name)}</h1>
    ${renderToolGuideHtml({
      page,
      site,
    })}
    <p class="ab-snapshot"><span>${sizeOf(b?.models) ?? ''} ${c?.models ?? ''}</span><a href="#sources">${c?.snapshot ?? ''} · <time datetime="${b?.dates?.writing ?? ''}">${b?.dates?.writing ?? ''}</time> <svg aria-hidden="true"><use href="${icons ?? ''}#arrow-up-right"></use></svg></a></p>
    <p class="ab-warning" role="status" data-stale hidden></p>
  </header>

  <div class="ab-picks">
    `;
  const items1 = entriesOf(modes);
  for (const mode of items1) {
    output += `
      `;
    winner_id = b?.leaders?.[mode];
    output += `
      `;
    winner = (b?.models ?? []).filter((item) => item?.id === winner_id)?.[0];
    output += `
      `;
    metric_key = String(mode ?? '') + '_metric';
    output += `
      <article class="ab-pick ab-pick--${mode ?? ''}">
        <h2><svg aria-hidden="true"><use href="${icons ?? ''}#`;
    switch (mode) {
      case 'writing':
        output += `pen-line`;
        break;
      case 'coding':
        output += `code`;
        break;
      default:
        output += `badge-dollar-sign`;
    }
    output += `"></use></svg>${c?.[mode] ?? ''}</h2>
        ${
          mode === 'value'
            ? `
          <a class="ab-pick-name" href="#rankings" data-pick="value"${!winner ? ` hidden` : ''}><span data-value-name>${escapeHtml(winner?.name)}</span><svg aria-hidden="true"><use href="${icons ?? ''}#arrow-up-right"></use></svg></a>
          <p data-value-stat${!winner ? ` hidden` : ''}><strong data-value-price>$${Number(Number(winner?.defaultCost ?? 0).toFixed(4)) ?? ''}</strong> ${c?.value_metric ?? ''}</p>
          <p data-value-empty${winner ? ` hidden` : ''}>${c?.no_data ?? ''}</p>
        `
            : winner
              ? `
          <a class="ab-pick-name" href="#rankings" data-pick="${mode ?? ''}">${escapeHtml(winner?.name)}<svg aria-hidden="true"><use href="${icons ?? ''}#arrow-up-right"></use></svg></a>
          <p><strong>${mode === 'writing' ? `${Number(Number(winner?.writing?.rating ?? 0).toFixed(1)) ?? ''}` : `${Number(Number(winner?.codingScore ?? 0).toFixed(1)) ?? ''}`}</strong> ${c?.[metric_key] ?? ''}</p>
        `
              : `
          <p>${c?.no_data ?? ''}</p>
        `
        }
      </article>
    `;
  }
  output += `
  </div>

  <section id="rankings" class="ab-rankings" aria-labelledby="ab-rankings-heading">
    <div class="ab-section-title">
      <h2 id="ab-rankings-heading">${c?.compare ?? ''}</h2>
      <button type="button" class="kt-button ab-icon-button" aria-label="${c?.csv ?? ''}" title="${c?.csv ?? ''}" data-export hidden><svg aria-hidden="true"><use href="${icons ?? ''}#download"></use></svg><span>CSV</span></button>
    </div>
    <div class="ab-toolbar" data-controls hidden>
      <div class="ab-modes" role="group" aria-label="${c?.modes ?? ''}">
        `;
  const items2 = entriesOf(modes);
  for (const mode of items2) {
    label = 'view_' + String(mode ?? '');
    output += `<button type="button" data-mode="${mode ?? ''}" aria-pressed="${mode === 'writing' ? `true` : `false`}">${c?.[label] ?? ''}</button>`;
  }
  output += `
      </div>
      <div class="ab-search">
        <svg aria-hidden="true"><use href="${icons ?? ''}#search"></use></svg>
        <label class="kt-visually-hidden" for="ab-search">${c?.search_label ?? ''}</label>
        <input id="ab-search" class="kt-field" type="search" placeholder="${c?.search_placeholder ?? ''}" maxlength="80" autocomplete="off" data-search>
      </div>
    </div>
    <fieldset class="ab-workload" data-workload hidden>
      <legend class="kt-visually-hidden">${c?.workload ?? ''}</legend>
      <label>${c?.input ?? ''}<input type="number" class="kt-field" value="10" min="1" max="1000" step="1" inputmode="numeric" data-input></label>
      <label>${c?.output ?? ''}<input type="number" class="kt-field" value="2" min="1" max="1000" step="1" inputmode="numeric" data-output></label>
      <label>${c?.gap ?? ''}<select class="kt-field" data-gap><option value="4">${c?.near ?? ''}</option><option value="8" selected>${c?.standard ?? ''}</option><option value="15">${c?.wide ?? ''}</option></select></label>
    </fieldset>
    <div class="ab-context">
      <p data-context>${c?.default_workload ?? ''}</p>
      <p data-token-help hidden>${page.lang === 'zh-CN' ? `Token 是模型读写的文字片段。1K 表示 1,000 个 token。` : `Tokens are chunks of text the model reads or writes. 1K means 1,000 tokens.`}</p>
      <p role="status" data-result hidden></p>
    </div>
    <p class="ab-warning" role="status" data-load-error hidden></p>
    <div class="kt-table-scroll ab-table-wrap" style="--kt-table-min: 22rem" tabindex="0" role="region" aria-label="${escapeHtml(c?.table_label)}">
      <table class="ab-table" aria-label="${escapeHtml(c?.table_label)}">
        <thead><tr>
          <th class="ab-rank" scope="col"><span aria-hidden="true">#</span><span class="kt-visually-hidden">${c?.rank ?? ''}</span></th>
          <th scope="col">${c?.model ?? ''}</th>
          <th scope="col" data-sort="writing" aria-sort="descending" title="${c?.writing_column ?? ''}">${c?.view_writing ?? ''}</th>
          <th scope="col" data-sort="coding" title="${c?.coding_column ?? ''}">${c?.view_coding ?? ''}</th>
          <th scope="col" data-sort="value" title="${c?.cost_column ?? ''}"><span class="ab-cost-full">${c?.cost ?? ''}</span><span class="ab-cost-short">${c?.cost_short ?? ''}</span></th>
        </tr></thead>
        <tbody data-results>
          `;
  const items3 = entriesOf(writing_models).slice(0, 18);
  for (const [index3, row] of items3.entries()) {
    const loop3 = {
      index0: index3,
      index: index3 + 1,
      first: index3 === 0,
      last: index3 === items3.length - 1,
    };
    output += `
            <tr>
              <td class="ab-rank">${loop3?.index ?? ''}</td>
              <th scope="row"><span class="ab-model-name">${escapeHtml(row?.name)}</span><span class="ab-maker">${escapeHtml(row?.maker)}</span></th>
              <td class="ab-number ab-writing-score">${Number(Number(row?.writing?.rating ?? 0).toFixed(0)) ?? ''}<span class="ab-score-track" aria-hidden="true"><span style="--score: ${row?.writing?.percentile ?? ''}%"></span></span></td>
              <td class="ab-number">${row?.codingScore != null ? `${Number(Number(row?.codingScore ?? 0).toFixed(1)) ?? ''}` : `<span class="ab-na" aria-label="${c?.no_data ?? ''}">–</span>`}</td>
              <td class="ab-number">${row?.defaultCost != null ? `$${Number(Number(row?.defaultCost ?? 0).toFixed(4)) ?? ''}` : `<span class="ab-na" aria-label="${c?.no_data ?? ''}">–</span>`}</td>
            </tr>
          `;
  }
  output += `
        </tbody>
      </table>
    </div>
    <p class="ab-empty" data-empty role="status"${sizeOf(writing_models) > 0 ? ` hidden` : ''}>${c?.no_data ?? ''}</p>
    <button type="button" class="kt-button ab-more" data-more hidden></button>
  </section>

  <section id="sources" class="ab-sources" aria-labelledby="ab-sources-heading">
    <h2 id="ab-sources-heading">${c?.sources_heading ?? ''}</h2>
    <div class="ab-method">
      <article>
        <h3>${c?.view_writing ?? ''}</h3>
        <p>${c?.writing_note ?? ''}</p>
        <a href="${writing_url ?? ''}">Arena ${c?.source_writing ?? ''}</a> <time datetime="${b?.dates?.writing ?? ''}">${b?.dates?.writing ?? ''}</time>
      </article>
      <article>
        <h3>${c?.view_coding ?? ''}</h3>
        <p>${c?.coding_note ?? ''}</p>
        <ul><li><a href="${coding_url ?? ''}">Arena ${c?.source_coding ?? ''}</a> <time datetime="${b?.dates?.coding ?? ''}">${b?.dates?.coding ?? ''}</time></li><li><a href="${webdev_url ?? ''}">Arena ${c?.source_webdev ?? ''}</a> <time datetime="${b?.dates?.webdev ?? ''}">${b?.dates?.webdev ?? ''}</time></li></ul>
      </article>
      <article>
        <h3>${c?.view_value ?? ''}</h3>
        <p>${c?.value_note ?? ''}</p>
        <p>${c?.prices_note ?? ''}</p>
        <a href="${pricing_url ?? ''}">${c?.source_price ?? ''}</a> <time datetime="${b?.dates?.pricing ?? ''}" title="${c?.price_read ?? ''}">${b?.dates?.pricing ?? ''}</time> · <a href="${String(base ?? '') + 'models-dev-license.txt'}">MIT</a>
      </article>
    </div>
    <p class="ab-credit">${c?.license_intro ?? ''} <a href="${dataset_url ?? ''}">${c?.dataset ?? ''}</a> ${c?.license_end ?? ''} <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>
    <p class="ab-credit">${c?.more_benchmarks ?? ''}: <a href="https://artificialanalysis.ai/leaderboards/models">Artificial Analysis</a></p>
  </section>

  <dialog class="site-dialog kt-panel ab-detail" aria-labelledby="ab-detail-name" data-detail>
    <div class="ab-detail-head"><div><p>${c?.evidence ?? ''}</p><h2 id="ab-detail-name" data-detail-name></h2></div>
      ${renderDialogCloseHtml(
        {
          site,
        },
        {
          label: c?.close,
          button_class: 'kt-button ab-icon-button',
          autofocus: true,
          tooltip: true,
        },
      )}
    </div>
    <dl class="ab-detail-grid" data-detail-body></dl>
  </dialog>
  <template id="ab-row">
    <tr><td class="ab-rank" data-cell="rank"></td><th scope="row"><button type="button" class="ab-model-name ab-model-link" data-cell="name" aria-haspopup="dialog"></button><span class="ab-maker" data-cell="maker"></span></th><td class="ab-number ab-writing-score" data-cell="writing"></td><td class="ab-number ab-coding-score" data-cell="coding"></td><td class="ab-number ab-cost-score" data-cell="cost"></td></tr>
  </template>
  <script type="application/json" id="ab-locales">{
    "text":${JSON.stringify(c?.client ?? null) ?? ''},"noData":${JSON.stringify(c?.no_data ?? null) ?? ''},"model":${JSON.stringify(c?.model ?? null) ?? ''},"rank":${JSON.stringify(c?.rank ?? null) ?? ''},"variant":${JSON.stringify(c?.variant ?? null) ?? ''},"range":${JSON.stringify(c?.range ?? null) ?? ''},"votes":${JSON.stringify(c?.votes ?? null) ?? ''},"inputRate":${JSON.stringify(c?.input_rate ?? null) ?? ''},"outputRate":${JSON.stringify(c?.output_rate ?? null) ?? ''},"writing":${JSON.stringify(c?.view_writing ?? null) ?? ''},"coding":${JSON.stringify(c?.view_coding ?? null) ?? ''},"cost":${JSON.stringify(c?.cost ?? null) ?? ''},
    "sources":{"writing":[${JSON.stringify(c?.source_writing ?? null) ?? ''},${JSON.stringify(writing_url ?? null) ?? ''}],"coding":[${JSON.stringify(c?.source_coding ?? null) ?? ''},${JSON.stringify(coding_url ?? null) ?? ''}],"webdev":[${JSON.stringify(c?.source_webdev ?? null) ?? ''},${JSON.stringify(webdev_url ?? null) ?? ''}]}
  }</script>
  <script type="application/ld+json">{"@context":"https://schema.org","@type":"WebApplication","name":${JSON.stringify(c?.name ?? null) ?? ''},"url":${JSON.stringify(new URL(page.url ?? '', site.url).href) ?? ''},"applicationCategory":"UtilitiesApplication","operatingSystem":"Any","inLanguage":${JSON.stringify(page.lang ?? null) ?? ''},"description":${JSON.stringify(c?.app_description ?? null) ?? ''},"offers":{"@type":"Offer","price":0,"priceCurrency":"USD"}}</script>
</div>
`;
  return output;
}
