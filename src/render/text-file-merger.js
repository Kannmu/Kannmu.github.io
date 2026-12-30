import { projectNotes } from '../lib/project-notes.js';
import renderToolGuideHtml from './tool-guide.js';
import renderUiIconHtml from './ui-icon.js';
import { sizeOf } from '../lib/format.js';
export default function renderTextFileMergerHtml({ page, site } = {}) {
  let ui;
  ui = page.ui;
  return `
<header class="kt-title tm-title">
  <h1>${page.title ?? ''}</h1>
  <div class="tm-privacy">
    <span>${renderUiIconHtml(
      {
        site,
      },
      {
        name: 'shield',
      },
    )}${ui?.local ?? ''}</span>
    <button class="kt-button" type="button" id="tfm-offline-enable" hidden>${ui?.offline ?? ''}</button>
    <button class="kt-button" type="button" id="tfm-offline-install" hidden>${ui?.install ?? ''}</button>
    <span id="tfm-offline-status" role="status"></span>
  </div>
</header>
<section class="tm-summary" aria-labelledby="tm-summary-title">
  <h2 id="tm-summary-title">${ui?.summary ?? ''}</h2>
  <dl class="tm-metrics">
    <div><dt>${ui?.files ?? ''}</dt><dd id="tm-count">0</dd></div>
    <div><dt>${ui?.words ?? ''}</dt><dd id="tm-total-words">0</dd></div>
    <div><dt>${ui?.lines ?? ''}</dt><dd id="tm-total-lines">0</dd></div>
    <div><dt>${sizeOf(ui) ?? ''}</dt><dd id="tm-total-size">0 B</dd></div>
  </dl>
  <details class="tm-tree" id="tm-tree" hidden><summary>${ui?.tree ?? ''} <span id="tm-tree-count"></span></summary><div id="tm-tree-items"></div></details>
</section>
<div class="tm-workspace">
  <section id="tm-board" aria-labelledby="tm-order">
    <header class="tm-bar">
      <h2 id="tm-order">${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'layout-grid',
        },
      )}${ui?.order ?? ''}</h2>
      <button id="tm-clear" class="kt-button tm-clear" type="button" disabled>${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'x',
        },
      )}${ui?.clear ?? ''}</button>
    </header>
    <div id="tm-drop">
      <span class="tm-stack" aria-hidden="true"><span></span></span>
      <strong>${ui?.drop ?? ''}</strong>
      <div class="tm-import">
        <input id="tm-files" class="kt-visually-hidden" type="file" multiple>
        <label class="kt-button tm-choose" for="tm-files">${renderUiIconHtml(
          {
            site,
          },
          {
            name: 'plus',
          },
        )}${ui?.choose ?? ''}</label>
        <input id="tm-folder" class="kt-visually-hidden" type="file" webkitdirectory multiple hidden>
        <label class="kt-button tm-choose" for="tm-folder" id="tm-folder-label" hidden>${ui?.folder ?? ''}</label>
        <button id="tm-paste" class="kt-button" type="button" aria-haspopup="dialog">${ui?.paste ?? ''}</button>
      </div>
    </div>
    <ol id="tm-list" aria-labelledby="tm-order"></ol>
    <p id="tm-errors" role="status" hidden></p>
    <p id="tm-status" class="kt-visually-hidden" role="status"></p>
  </section>
  <form id="tm-export" aria-labelledby="tm-settings">
    <header class="tm-bar"><h2 id="tm-settings">${renderUiIconHtml(
      {
        site,
      },
      {
        name: 'download',
      },
    )}${ui?.export ?? ''}</h2></header>
    <div class="tm-field">
      <label for="tm-format">${ui?.format ?? ''}</label>
      <select id="tm-format" name="format"><option value="md">Markdown (.md)</option><option value="txt">TXT (.txt)</option><option value="docx">Word (.docx)</option><option value="json">JSON (.json)</option><option value="jsonl">JSON Lines (.jsonl)</option></select>
    </div>
    <p id="tm-structured" class="tm-note" hidden>${ui?.structured ?? ''}</p>
    <div id="tm-text-options">
      <div class="tm-field">
        <label for="tm-heading">${ui?.heading ?? ''}</label>
        <select id="tm-heading" name="heading"><option value="0">${ui?.none ?? ''}</option><option value="1">H1</option><option value="2" selected>H2</option><option value="3">H3</option></select>
        <span id="tm-plain-heading" class="tm-note" hidden>${ui?.plain_heading ?? ''}</span>
      </div>
      <div class="tm-field">
        <label for="tm-separator">${ui?.separator ?? ''}</label>
        <select id="tm-separator" name="separator"><option value="blank">${ui?.blank ?? ''}</option><option value="none">${ui?.none ?? ''}</option><option value="filename">${ui?.filename_rule ?? ''}</option><option value="comment">${ui?.comment_rule ?? ''}</option><option value="fence">${ui?.fence_rule ?? ''}</option><option value="custom">${ui?.custom ?? ''}</option></select>
      </div>
      <div class="tm-field" id="tm-custom-field" hidden>
        <label for="tm-template">${ui?.template ?? ''}</label>
        <textarea id="tm-template" name="template" rows="2" aria-describedby="tm-tokens" spellcheck="false">--- {name} ---</textarea>
        <span id="tm-tokens" class="tm-note">${ui?.tokens ?? ''} <code>{name} {path} {index} {ext} {lang}</code></span>
      </div>
      <div class="tm-check" id="tm-normalize-row"><input id="tm-normalize" name="normalize" type="checkbox" checked><label for="tm-normalize">${ui?.normalize ?? ''}</label></div>
      <div class="tm-check" id="tm-smart-row"><input id="tm-smart" name="smart" type="checkbox" checked><label for="tm-smart">${ui?.smart ?? ''}</label></div>
    </div>
    <details class="tm-advanced">
      <summary>${ui?.encoding_settings ?? ''}</summary>
      <div class="tm-field">
        <label for="tm-encoding">${ui?.input_encoding ?? ''}</label>
        <select id="tm-encoding" name="encoding" aria-describedby="tm-encoding-help"><option value="auto">${ui?.auto ?? ''}</option><option value="utf-8">UTF-8</option><option value="utf-16le">UTF-16 LE</option><option value="utf-16be">UTF-16 BE</option><option value="gb18030">GB18030</option><option value="big5">Big5</option><option value="windows-1252">Windows-1252</option></select>
        <p id="tm-encoding-help" class="tm-note">${ui?.encoding_help ?? ''}</p>
      </div>
      <div class="tm-field" id="tm-newline-row">
        <label for="tm-newline">${ui?.newline ?? ''}</label>
        <select id="tm-newline" name="newline"><option value="lf">LF</option><option value="crlf">CRLF</option></select>
      </div>
      <div class="tm-check" id="tm-bom-row"><input id="tm-bom" name="bom" type="checkbox"><label for="tm-bom">${ui?.bom ?? ''}</label></div>
    </details>
    <div class="tm-export-actions">
      <button id="tm-output" class="kt-button" type="button" aria-haspopup="dialog" disabled>${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'code',
        },
      )}${ui?.preview ?? ''}</button>
      <button id="tm-download" class="kt-button kt-button--primary" type="submit" disabled>${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'download',
        },
      )}${ui?.download ?? ''} <span id="tm-ext">.md</span></button>
    </div>
  </form>
</div>
<dialog id="tm-viewer" class="tm-dialog tm-viewer" closedby="any" aria-labelledby="tm-view-title">
  <header class="tm-dialog-head">
    <div class="tm-dialog-name"><h1 id="tm-view-title" dir="auto"></h1><span id="tm-view-meta"></span></div>
    <div class="tm-dialog-actions">
      <button id="tm-wrap" class="kt-button" type="button" aria-pressed="false">${ui?.wrap ?? ''}</button>
      <button id="tm-copy" class="kt-button" type="button">${ui?.copy ?? ''}</button>
      <form method="dialog"><button class="kt-button" type="submit" autofocus aria-label="${ui?.close ?? ''}" title="${ui?.close ?? ''}">${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'x',
        },
      )}</button></form>
    </div>
  </header>
  <div id="tm-screen" tabindex="0" role="region" aria-label="${ui?.content ?? ''}"></div>
  <span id="tm-view-status" class="kt-visually-hidden" role="status"></span>
</dialog>
<dialog id="tm-paste-dialog" class="tm-dialog tm-compose" aria-labelledby="tm-paste-title">
  <form id="tm-paste-form" method="dialog">
    <header class="tm-dialog-head"><h1 id="tm-paste-title">${ui?.paste ?? ''}</h1><button class="kt-button" id="tm-paste-close" type="button" aria-label="${ui?.close ?? ''}" title="${ui?.close ?? ''}">${renderUiIconHtml(
      {
        site,
      },
      {
        name: 'x',
      },
    )}</button></header>
    <div class="tm-compose-body">
      <div class="tm-field"><label for="tm-paste-name">${ui?.paste_name ?? ''}</label><input id="tm-paste-name" name="filename" autocomplete="off" spellcheck="false" maxlength="255" placeholder="notes.txt"></div>
      <div class="tm-field"><label for="tm-paste-text">${ui?.content ?? ''}</label><textarea id="tm-paste-text" name="content" rows="8" required autofocus></textarea></div>
      <p id="tm-paste-error" role="status" class="tm-note" hidden></p>
      <div class="tm-dialog-actions"><button id="tm-clipboard" class="kt-button" type="button">${ui?.clipboard ?? ''}</button><button class="kt-button kt-button--primary" type="submit">${ui?.add ?? ''}</button></div>
    </div>
  </form>
</dialog>
<template id="tm-card-template">
  <li class="tm-card">
    <div class="tm-handle" title="${ui?.drag ?? ''}"><span class="tm-pos"></span><span class="tm-type"></span><span class="tm-grip" aria-hidden="true">⠿</span></div>
    <button type="button" class="tm-open" data-action="preview" aria-haspopup="dialog" title="${ui?.open_file ?? ''}"><span class="tm-card-title"><strong class="tm-name" dir="auto"></strong>${renderUiIconHtml(
      {
        site,
      },
      {
        name: 'code',
      },
    )}</span><span class="tm-snippet" aria-hidden="true" dir="auto"></span></button>
    <div class="tm-card-stats"></div>
    <div class="tm-actions">
      <button type="button" data-action="earlier" title="${ui?.earlier ?? ''}">${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'arrow-left',
        },
      )}</button>
      <button type="button" data-action="later" title="${ui?.later ?? ''}">${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'arrow-left',
          class: 'tm-flip',
        },
      )}</button>
      <button type="button" data-action="remove" title="${ui?.remove ?? ''}">${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'x',
        },
      )}</button>
    </div>
  </li>
</template>
${projectNotes({ page, site })}
${renderToolGuideHtml({
  page,
  site,
})}
`;
}
