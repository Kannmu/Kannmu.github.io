import { projectNotes } from '../lib/project-notes.js';
import renderToolGuideHtml from './tool-guide.js';
import renderUiIconHtml from './ui-icon.js';
export default function renderLivecropHtml({ page, site } = {}) {
  let t;
  t = site.data?.livecrop_copy?.[page.lang];
  return `
<div id="lc-app">
  <header class="lc-heading"><h1>LiveCrop <span>Lite</span></h1>
    <a href="/tools/livecrop/livecrop-auto.pdf" type="application/pdf">${renderUiIconHtml(
      {
        site,
      },
      {
        name: 'book-open',
      },
    )}${t?.paper ?? ''}</a>
  </header>
  ${renderToolGuideHtml({
    page,
    site,
  })}
  <div class="lc-toolbar">
    <span class="lc-local">${renderUiIconHtml(
      {
        site,
      },
      {
        name: 'shield',
      },
    )}${t?.local ?? ''}</span>
    <button type="button" id="lc-add" class="kt-button" hidden>${renderUiIconHtml(
      {
        site,
      },
      {
        name: 'plus',
      },
    )}${t?.add ?? ''}</button>
    <button id="lc-clear" class="kt-button lc-icon" title="${t?.clear ?? ''}" aria-label="${t?.clear ?? ''}" hidden>${renderUiIconHtml(
      {
        site,
      },
      {
        name: 'x',
      },
    )}</button>
    <button id="lc-stop" class="kt-button" hidden>${t?.cancel ?? ''}</button>
  </div>
  <input id="lc-input" class="kt-visually-hidden" type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" multiple tabindex="-1" aria-label="${t?.choose ?? ''}">
  <div id="lc-empty" class="lc-empty">
    <div class="lc-drop"><span class="lc-drop-icon">${renderUiIconHtml(
      {
        site,
      },
      {
        name: 'images',
      },
    )}</span>
      <h2>${t?.drop ?? ''}</h2><p>${t?.formats ?? ''}</p><button type="button" id="lc-choose" class="kt-button kt-button--primary">${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'plus',
        },
      )}${t?.choose ?? ''}</button></div>
    <button id="lc-example" class="lc-example"><img width="320" height="199" src="/tools/livecrop/stream-preview.webp" alt="${t?.exampleAlt ?? ''}"><span>${t?.example ?? ''} ${renderUiIconHtml(
      {
        site,
      },
      {
        name: 'arrow-up-right',
      },
    )}</span></button>
  </div>
  <div class="lc-progress"><output id="lc-status" role="status" aria-live="polite"></output><progress id="lc-progress" hidden></progress></div>
  <ul id="lc-errors" hidden></ul>
  <section id="lc-results" hidden>
    <div class="lc-work-heading"><h2 id="lc-name"></h2></div>
    <div class="lc-choices" id="lc-choices" role="group" aria-label="${t?.options ?? ''}"></div>
    <div class="lc-exports">
      <button id="lc-save" class="kt-button kt-button--primary">${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'download',
        },
      )}${t?.save ?? ''}</button>
      <button id="lc-copy-img" class="kt-button">${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'copy',
        },
      )}${t?.copyImage ?? ''}</button>
    </div>
    <div class="lc-batch-head"><h2>${t?.results ?? ''} <span id="lc-count"></span></h2></div>
    <div id="lc-list" class="lc-list" role="group" aria-label="${t?.results ?? ''}"></div>
    <div class="lc-exports lc-bulk"><button id="lc-zip" class="kt-button">${renderUiIconHtml(
      {
        site,
      },
      {
        name: 'download',
      },
    )}${t?.zip ?? ''}</button></div>
  </section>
</div>
${projectNotes({ page, site })}
<script type="application/json" id="lc-copy">${JSON.stringify(t?.js ?? null) ?? ''}</script>
`;
}
