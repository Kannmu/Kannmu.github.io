import { projectNotes } from '../lib/project-notes.js';
import renderCopyFeedbackIconHtml from './copy-feedback-icon.js';
import renderToolGuideHtml from './tool-guide.js';
import { entriesOf, escapeHtml } from '../lib/format.js';
export default function renderSeuChargingHtml({ page, site } = {}) {
  let config, digit, digits, icons, metrics, need_token, steps, t;
  let output = '';
  config = site.data?.seu_charging;
  t = site.data?.seu_charging_copy?.[page.lang];
  icons = site.tool_icon_path;
  metrics = 'free,busy,fault,unknown,total'.split(',').filter(Boolean);
  steps = '1,2,3,4'.split(',').filter(Boolean);
  digits = steps;
  if (page.lang === 'ar') {
    digits = '١,٢,٣,٤'.split(',').filter(Boolean);
  }
  output += `<div class="seu-board" data-charge-board data-icons="${icons ?? ''}">
  <header class="seu-titlebar">
    <div class="kt-title seu-heading">
      <p><svg aria-hidden="true"><use href="${icons ?? ''}#plug"></use></svg><span data-seu-text="eyebrow">${t?.eyebrow ?? ''}</span></p>
      <h1 data-seu-text="title">${t?.title ?? ''}</h1>
    </div>
    <div class="seu-refresh" data-toolbar hidden>
      <label class="seu-toggle"><input type="checkbox" data-auto><span data-seu-text="auto">${t?.auto ?? ''}</span></label>
      <button type="button" class="kt-button" data-refresh><svg aria-hidden="true"><use href="${icons ?? ''}#refresh-cw"></use></svg><span data-seu-text="refresh">${t?.refresh ?? ''}</span></button>
    </div>
  </header>
  ${renderToolGuideHtml(
    {
      page,
      site,
    },
    {
      query: true,
    },
  )}

  <div class="seu-context">
    <div class="seu-segments seu-campuses" role="group" aria-label="${t?.campus ?? ''}" data-seu-label="campus" data-campuses hidden>
      `;
  const items1 = entriesOf(config?.campuses);
  for (const [index1, campus] of items1.entries()) {
    const loop1 = {
      index0: index1,
      index: index1 + 1,
      first: index1 === 0,
      last: index1 === items1.length - 1,
    };
    output += `
        <button type="button" data-campus="${campus?.id ?? ''}" aria-pressed="${loop1.first ? `true` : `false`}">${escapeHtml(campus?.[page.lang])}</button>
      `;
  }
  output += `
    </div>
    <div class="seu-source-line">
      <span class="seu-read-state" data-freshness>${t?.waiting ?? ''}</span>
      <span data-timestamp hidden><span data-seu-text="last_update">${t?.last_update ?? ''}</span> <bdi><time data-time></time></bdi> <bdi class="seu-zone" dir="ltr">UTC+8</bdi></span>
      <span data-cooldown hidden></span>
      <span class="kt-visually-hidden" data-announce role="status"></span>
    </div>
  </div>

  <section class="seu-summary" aria-label="${t?.summary ?? ''}" data-seu-label="summary">
    <dl class="seu-metrics">
      `;
  const items2 = entriesOf(metrics);
  for (const metric of items2) {
    output += `
        <div data-tone="${metric ?? ''}"${metric === 'unknown' ? ` hidden` : ''}><dt data-seu-text="${metric ?? ''}">${t?.[metric] ?? ''}</dt><dd data-count="${metric ?? ''}">–</dd></div>
      `;
  }
  output += `
    </dl>
    <div class="seu-meter seu-campus-meter" aria-hidden="true" data-campus-meter></div>
  </section>
  <noscript><p><a href="${config?.source?.website ?? ''}">${t?.source_link ?? ''}</a></p></noscript>

  <section class="seu-plan" aria-labelledby="seu-needed" data-planner hidden>
    <div class="seu-need">
      <h2 id="seu-needed" data-seu-text="needed">${t?.needed ?? ''}</h2>
      <div class="seu-segments" role="group" aria-labelledby="seu-needed">
        `;
  need_token = '{value}';
  output += `
        `;
  const items3 = entriesOf(steps);
  for (const [index3, step] of items3.entries()) {
    const loop3 = {
      index0: index3,
      index: index3 + 1,
      first: index3 === 0,
      last: index3 === items3.length - 1,
    };
    output += `
          `;
    digit = digits?.[loop3?.index0];
    output += `
          <button type="button" data-need="${step ?? ''}" aria-label="${escapeHtml(String(t?.need_aria ?? '').replaceAll(need_token, digit))}" aria-pressed="${loop3.first ? `true` : `false`}">${digit ?? ''}</button>
        `;
  }
  output += `
      </div>
    </div>
    <div class="seu-pick">
      <svg class="seu-pick-icon" aria-hidden="true"><use href="${icons ?? ''}#circle-check"></use></svg>
      <div class="seu-pick-copy">
        <p data-pick-label>${t?.recommend ?? ''}</p>
        <strong data-pick-name>${t?.waiting ?? ''}</strong>
        <span data-pick-box hidden></span>
      </div>
    </div>
    <button type="button" class="kt-button seu-pick-action" data-pick-action hidden><span data-seu-text="view_sockets">${t?.view_sockets ?? ''}</span><svg aria-hidden="true" class="seu-forward"><use href="${icons ?? ''}#arrow-left"></use></svg></button>
  </section>

  <div class="seu-workspace" data-workspace hidden>
    <section class="seu-site-browser" aria-labelledby="seu-sites">
      <div class="seu-section-head"><h2 id="seu-sites" data-seu-text="sites" tabindex="-1">${t?.sites ?? ''}</h2><span data-match aria-live="polite"></span></div>
      <div class="seu-search">
        <svg aria-hidden="true"><use href="${icons ?? ''}#search"></use></svg>
        <label class="kt-visually-hidden" for="seu-search" data-seu-text="search">${t?.search ?? ''}</label>
        <input id="seu-search" class="kt-field" type="search" placeholder="${t?.search_hint ?? ''}" data-seu-placeholder="search_hint" maxlength="70" autocomplete="off" dir="auto" data-search>
      </div>
      <div class="seu-segments seu-filters" role="group" aria-label="${t?.filters_label ?? ''}" data-seu-label="filters_label">
        <button type="button" data-view="all" aria-pressed="true" data-seu-text="all_sites">${t?.all_sites ?? ''}</button>
        <button type="button" data-view="matching" aria-pressed="false" data-seu-text="matching_sites">${t?.matching_sites ?? ''}</button>
        <button type="button" data-view="saved" aria-pressed="false"><svg aria-hidden="true"><use href="${icons ?? ''}#bookmark"></use></svg><span data-seu-text="saved_sites">${t?.saved_sites ?? ''}</span></button>
      </div>
      <ul class="seu-site-list" role="list" data-sites></ul>
      <div class="seu-empty" data-sites-empty hidden>
        <p data-empty></p>
        <button type="button" class="kt-button" data-reset-filters data-seu-text="reset_filters">${t?.reset_filters ?? ''}</button>
      </div>
    </section>

    <section class="seu-detail" aria-labelledby="seu-detail" data-detail hidden>
      <button type="button" class="kt-button seu-mobile-back" data-back-to-sites><svg aria-hidden="true" class="kt-directional"><use href="${icons ?? ''}#arrow-left"></use></svg><span data-seu-text="back_to_sites">${t?.back_to_sites ?? ''}</span></button>
      <div class="seu-detail-head">
        <div>
          <h2 id="seu-detail" data-site-name tabindex="-1">${t?.detail ?? ''}</h2>
          <bdi lang="zh-CN" class="seu-local-name" data-site-original hidden></bdi>
        </div>
        <div class="seu-tools">
          <button type="button" class="kt-button seu-icon-button" data-save title="${t?.save ?? ''}" aria-label="${t?.save ?? ''}" aria-pressed="false"><svg aria-hidden="true"><use href="${icons ?? ''}#bookmark"></use></svg></button>
          <button type="button" class="kt-button seu-icon-button" data-share title="${t?.share ?? ''}" aria-label="${t?.share ?? ''}" data-seu-label="share" data-seu-title="share">${renderCopyFeedbackIconHtml(
            {
              site,
            },
            {
              name: 'link',
              done: 'circle-check',
            },
          )}</button>
        </div>
      </div>
      <div class="seu-share" data-share-panel hidden>
        <label for="seu-share-link" data-seu-text="copy_link">${t?.copy_link ?? ''}</label>
        <input id="seu-share-link" class="kt-field" type="url" readonly dir="ltr" data-share-link>
      </div>
      <span class="kt-visually-hidden" role="status" data-share-message></span>
      <h3 data-seu-text="box">${t?.box ?? ''}</h3>
      <ul class="seu-boxes" role="list" data-boxes></ul>
      <div class="seu-outlet-head">
        <h3><span data-seu-text="outlets">${t?.outlets ?? ''}</span> <bdi class="seu-selected-box" data-selected-box></bdi></h3>
        <span data-box-tally></span>
      </div>
      <div class="seu-free-strip" data-free-strip hidden>
        <svg aria-hidden="true"><use href="${icons ?? ''}#circle-check"></use></svg>
        <span data-seu-text="free_sockets">${t?.free_sockets ?? ''}</span>
        <bdi dir="ltr" data-free-numbers></bdi>
      </div>
      <ol class="seu-outlets" role="list" data-outlets></ol>
      <p class="seu-empty" data-detail-empty hidden></p>
      <a class="seu-external" data-box-qr href="${escapeHtml(config?.qr_reference?.url)}" rel="noopener noreferrer" target="_blank" hidden><svg aria-hidden="true"><use href="${icons ?? ''}#clock"></use></svg><span data-seu-text="qr_link">${t?.qr_link ?? ''}</span></a>
    </section>
  </div>

  ${projectNotes({ page, site })}
  <details class="seu-sources">
    <summary><svg aria-hidden="true"><use href="${icons ?? ''}#link"></use></svg><span data-seu-text="sources">${t?.sources ?? ''}</span><svg aria-hidden="true"><use href="${icons ?? ''}#chevron-down"></use></svg></summary>
    <ul role="list">
      <li><a href="${config?.source?.website ?? ''}" rel="noopener noreferrer" target="_blank" data-seu-text="source_link">${t?.source_link ?? ''}</a></li>
      <li><a href="${config?.source?.documentation ?? ''}" rel="noopener noreferrer" target="_blank" data-seu-text="api_link">${t?.api_link ?? ''}</a></li>
      <li><a href="${config?.source?.official_map_announcement ?? ''}" rel="noopener noreferrer" target="_blank" data-seu-text="university_link">${t?.university_link ?? ''}</a></li>
    </ul>
  </details>
  <script type="application/json" data-config>${String(JSON.stringify(config ?? null) ?? '').replaceAll('<', '\\u003c') ?? ''}</script>
  <script type="application/json" data-copy>${String(JSON.stringify(site.data?.seu_charging_copy ?? null) ?? '').replaceAll('<', '\\u003c') ?? ''}</script>
  <script type="application/json" data-places>${String(JSON.stringify(site.data?.seu_charge_places ?? null) ?? '').replaceAll('<', '\\u003c') ?? ''}</script>
</div>
`;
  return output;
}
