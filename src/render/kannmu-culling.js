import { projectNotes } from '../lib/project-notes.js';
import renderToolGuideHtml from './tool-guide.js';
import renderUiIconHtml from './ui-icon.js';
import { escapeHtml } from '../lib/format.js';
export default function renderKannmuCullingHtml({ page, site } = {}) {
  let culling;
  culling = site.data?.kannmu_culling_ui?.[page.lang];
  return `
<header class="kt-title">
  <h1>${escapeHtml(page.title)}</h1>
</header>
${renderToolGuideHtml({
  page,
  site,
})}
<section class="cull-work" data-cull hidden aria-label="${escapeHtml(culling?.workspace)}">
  <div class="kt-panel cull-intake" data-cull-drop>
    <span class="cull-mark">${renderUiIconHtml(
      {
        site,
      },
      {
        name: 'images',
      },
    )}</span>
    <h2>${escapeHtml(culling?.choose_title)}</h2>
    <p class="cull-drop-hint">${escapeHtml(culling?.drop_hint)}</p>
    <div class="cull-import-actions">
      <button class="kt-button kt-button--primary" type="button" data-cull-pick>${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'images',
        },
      )}${escapeHtml(culling?.files)}</button>
      <button class="kt-button" type="button" data-cull-folder>${escapeHtml(culling?.folder)}</button>
      <button class="kt-button" type="button" data-cull-clear hidden>${escapeHtml(culling?.clear)}</button>
      <input type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.jfif,.png,.webp" multiple data-cull-files hidden>
      <input type="file" webkitdirectory multiple data-cull-directory hidden>
    </div>
    <p class="cull-formats">${escapeHtml(culling?.formats)}</p>
    <p class="cull-private">${renderUiIconHtml(
      {
        site,
      },
      {
        name: 'shield',
      },
    )}${escapeHtml(culling?.private)}</p>
  </div>
  <div class="kt-panel cull-progress" data-cull-progress-panel hidden>
    <label class="kt-visually-hidden" for="culling-progress">${escapeHtml(culling?.progress)}</label>
    <progress id="culling-progress" data-cull-progress max="1" value="0"></progress>
    <span data-cull-count aria-hidden="true"></span>
    <button class="kt-button" type="button" data-cull-stop>${escapeHtml(culling?.stop)}</button>
  </div>
  <div class="cull-feedback">
    <p class="kt-status cull-status" role="status" data-cull-status></p>
    <button class="kt-button" type="button" data-cull-retry hidden><span data-cull-retry-label>${escapeHtml(culling?.runtime?.retry)}</span></button>
  </div>
  <section class="cull-results" data-cull-results hidden aria-labelledby="cull-results-title">
    <div class="cull-toolbar">
      <div>
        <h2 id="cull-results-title" data-cull-results-title tabindex="-1">${escapeHtml(culling?.results)}</h2>
        <p>${escapeHtml(culling?.score)}</p>
      </div>
      <div class="cull-actions">
        <span data-cull-selection-count></span>
        <button class="kt-button" type="button" data-cull-delete aria-keyshortcuts="Delete" aria-describedby="cull-remove-hint">${renderUiIconHtml(
          {
            site,
          },
          {
            name: 'x',
          },
        )}${escapeHtml(culling?.remove)}</button>
        <button class="kt-button" type="button" data-cull-csv>${renderUiIconHtml(
          {
            site,
          },
          {
            name: 'download',
          },
        )}${escapeHtml(culling?.csv)}</button>
      </div>
    </div>
    <p id="cull-remove-hint" class="cull-selection-hint">${escapeHtml(culling?.selection_hint)}</p>
    <p class="kt-visually-hidden" role="status" data-cull-selection-status></p>
    <nav class="cull-pagination" data-cull-pagination aria-label="${escapeHtml(culling?.pages)}" hidden>
      <button type="button" class="kt-button" data-cull-prev>${escapeHtml(culling?.prev)}</button>
      <span data-cull-page></span>
      <button type="button" class="kt-button" data-cull-next>${escapeHtml(culling?.next)}</button>
    </nav>
    <div class="cull-surface" data-cull-surface role="group" aria-labelledby="cull-results-title" tabindex="-1">
      <ol class="cull-gallery" role="list" data-cull-gallery></ol>
      <div class="kt-marquee-overlay" data-cull-overlay aria-hidden="true" hidden></div>
    </div>
    <details class="kt-panel cull-issues" data-cull-issues hidden>
      <summary>${escapeHtml(culling?.skipped)}</summary>
      <ul></ul>
      <p data-cull-more-issues hidden></p>
    </details>
  </section>
  <template data-cull-card>
    <li class="cull-card">
      <button type="button" aria-haspopup="dialog" class="cull-photo">
        <span class="cull-frame"><img alt="" decoding="async" draggable="false" width="440" height="330" hidden></span>
        <span class="cull-label">
          <span class="cull-name"></span>
          <span class="cull-card-rank" data-rank></span>
          <strong data-score></strong>
        </span>
      </button>
      <label class="cull-select" data-marquee-ignore><input type="checkbox" data-cull-select></label>
    </li>
  </template>
  <dialog class="kt-panel cull-preview" data-cull-preview aria-labelledby="cull-preview-title">
    <div class="cull-preview-header">
      <h1 id="cull-preview-title"></h1>
      <form method="dialog"><button type="submit" class="kt-button" autofocus>${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'x',
        },
      )}${escapeHtml(culling?.close)}</button></form>
    </div>
    <img alt="" decoding="async">
    <p role="status" hidden></p>
  </dialog>
</section>
${projectNotes({ page, site })}
<ul class="cull-resources">
  <li><a href="/tools/kannmu-culling/llms.txt">${escapeHtml(culling?.method)}</a></li>
  <li><a href="/tools/kannmu-culling/model-license.txt" rel="license">${escapeHtml(culling?.model_license)}</a></li>
  <li><a href="https://github.com/Kannmu/Kannmu.github.io/tree/master/docs/tools/kannmu-culling">${escapeHtml(culling?.model_source)}</a></li>
</ul>
<script type="application/json" id="cull-copy">${JSON.stringify(culling?.runtime ?? null) ?? ''}</script>
`;
}
