import { projectNotes } from '../lib/project-notes.js';
import renderCopyFeedbackIconHtml from './copy-feedback-icon.js';
import renderToolGuideHtml from './tool-guide.js';
import { entriesOf, escapeHtml } from '../lib/format.js';
export default function renderReadingFrictionHtml({ page, site } = {}) {
  let c, desc, first, first_example, icons, model;
  let output = '';
  c = site.data?.reading_friction_copy?.[page.lang];
  model = site.data?.reading_friction;
  icons = site.tool_icon_path;
  first = model?.rules?.[0];
  first_example = first?.example;
  output += `<header class="rf-head">
  <div><p class="rf-subject"><svg aria-hidden="true"><use href="${icons ?? ''}#pen-line"></use></svg>${c?.subject ?? ''}</p><h1>${c?.title ?? ''}</h1></div>
  <span class="rf-local"><i aria-hidden="true"></i>${c?.local ?? ''}</span>
</header>
${renderToolGuideHtml({
  page,
  site,
})}
<div class="rf-workspace" id="rf-workspace">
  <section class="rf-sheet" aria-label="${c?.input ?? ''}">
    <div class="rf-toolbar">
      <div class="rf-tabs" role="tablist" aria-label="${c?.input ?? ''}">
        <button type="button" id="rf-draft-tab" role="tab" aria-selected="true" aria-controls="rf-draft-pane"><svg aria-hidden="true"><use href="${icons ?? ''}#pen-line"></use></svg>${c?.draft ?? ''}</button>
        <button type="button" id="rf-review-tab" role="tab" aria-selected="false" aria-controls="rf-review-pane" tabindex="-1" disabled><svg aria-hidden="true"><use href="${icons ?? ''}#book-open"></use></svg>${c?.highlights ?? ''}<span id="rf-badge" hidden></span></button>
      </div>
      <button type="button" class="rf-link" id="rf-sample">${c?.sample ?? ''}</button>
    </div>
    <div id="rf-draft-pane" role="tabpanel" aria-labelledby="rf-draft-tab">
      <label class="rf-input-label rf-kicker" for="rf-input">${c?.input ?? ''}</label>
      <textarea id="rf-input" lang="en" placeholder="${escapeHtml(c?.placeholder)}" spellcheck="false" rows="9"></textarea>
      <div class="rf-file-line"><button class="rf-link" id="rf-import" type="button"><svg aria-hidden="true"><use href="${icons ?? ''}#download"></use></svg>${c?.import ?? ''}</button><small id="rf-filename">${c?.formats ?? ''}</small><input id="rf-file" type="file" accept=".txt,.text,.md,.markdown,.docx" hidden></div>
    </div>
    <div id="rf-review-pane" role="tabpanel" aria-labelledby="rf-review-tab" hidden>
      <div id="rf-preview" class="rf-prose" dir="auto"></div>
      <div class="rf-page" id="rf-pages" hidden><button type="button" id="rf-prev-page" class="rf-icon" aria-label="${c?.previousPage ?? ''}" title="${c?.previousPage ?? ''}"><svg aria-hidden="true"><use href="${icons ?? ''}#arrow-left"></use></svg></button><span id="rf-page"></span><button type="button" id="rf-next-page" class="rf-icon" aria-label="${c?.nextPage ?? ''}" title="${c?.nextPage ?? ''}"><svg class="rf-forward" aria-hidden="true"><use href="${icons ?? ''}#arrow-left"></use></svg></button></div>
    </div>
    <div class="rf-status" id="rf-status" role="status" aria-live="polite"></div>
    <div class="rf-bottom">
      <div class="rf-count"><span id="rf-length">0</span> ${c?.chars ?? ''}<button id="rf-clear" type="button" class="rf-icon" aria-label="${c?.clear ?? ''}" title="${c?.clear ?? ''}" disabled><svg aria-hidden="true"><use href="${icons ?? ''}#x"></use></svg></button></div>
      <button type="button" id="rf-run" class="kt-button kt-button--primary" disabled><svg aria-hidden="true"><use href="${icons ?? ''}#search"></use></svg>${c?.check ?? ''}</button>
      <button type="button" id="rf-download" class="kt-button" hidden><svg aria-hidden="true"><use href="${icons ?? ''}#download"></use></svg>${c?.report ?? ''}</button>
    </div>
    <div id="rf-export" class="rf-export" hidden>
      <div class="rf-copy-actions" role="group" aria-label="${c?.promptGroup ?? ''}" aria-describedby="rf-copy-hint">
        <button type="button" id="rf-prompt-en" class="kt-button" command="--copy-en" commandfor="rf-prompt-text" lang="en">${renderCopyFeedbackIconHtml(
          {
            site,
          },
        )}${c?.copyEnglish ?? ''}</button>
        <button type="button" id="rf-prompt-zh" class="kt-button" command="--copy-zh" commandfor="rf-prompt-text" lang="zh-CN">${renderCopyFeedbackIconHtml(
          {
            site,
          },
        )}${c?.copyChinese ?? ''}</button>
      </div>
      <p class="rf-copy-hint" id="rf-copy-hint">${escapeHtml(c?.promptHint)}</p>
      <div id="rf-copy-feedback" class="rf-status rf-copy-feedback" role="status"></div>
      <div id="rf-manual" hidden>
        <label for="rf-prompt-text">${c?.manualPrompt ?? ''}</label>
        <textarea id="rf-prompt-text" rows="5" readonly></textarea>
      </div>
    </div>
  </section>
  <aside class="rf-margin" aria-label="${c?.margin ?? ''}">
    <div class="rf-note" id="rf-note" data-kind="stack">
      <div class="rf-note-bar"><span class="rf-kicker" id="rf-note-kicker">${c?.exampleLabel ?? ''}</span><div class="rf-steps" id="rf-steps" hidden><button type="button" id="rf-prev" class="rf-icon" aria-label="${c?.previous ?? ''}" title="${c?.previous ?? ''}"><svg aria-hidden="true"><use href="${icons ?? ''}#arrow-left"></use></svg></button><span id="rf-position"></span><button type="button" id="rf-next" class="rf-icon" aria-label="${c?.next ?? ''}" title="${c?.next ?? ''}"><svg class="rf-forward" aria-hidden="true"><use href="${icons ?? ''}#arrow-left"></use></svg></button></div></div>
      <h2 id="rf-note-title">${first?.[page.lang]?.name ?? ''}</h2><blockquote id="rf-quote" lang="en">${first_example?.[0] ?? ''}</blockquote>
      <p id="rf-why" hidden></p><p class="rf-kicker" id="rf-tip-label">${c?.rewrite ?? ''}</p><p id="rf-tip" lang="en">${first_example?.[1] ?? ''}</p><p id="rf-rewrite" hidden></p>
      <div id="rf-overlaps" hidden></div><button type="button" id="rf-edit" class="rf-link" hidden><svg aria-hidden="true"><use href="${icons ?? ''}#pen-line"></use></svg>${c?.edit ?? ''}</button>
    </div>
    <div class="rf-patterns" id="rf-patterns" hidden><h2>${c?.patternList ?? ''}</h2><div id="rf-filters" role="group" aria-label="${c?.patternList ?? ''}"></div></div>
  </aside>
</div>
<section class="rf-guide" id="tool-notes" aria-labelledby="rf-guide-title">
  <div class="rf-guide-head"><h2 id="rf-guide-title">${c?.guide ?? ''}</h2><a href="${model?.paper?.features ?? ''}">${c?.paper ?? ''}<svg aria-hidden="true"><use href="${icons ?? ''}#arrow-up-right"></use></svg></a></div>
  <p>${c?.scope ?? ''}</p><div class="rf-rule-grid">
  `;
  const items1 = entriesOf(model?.rules);
  for (const [index1, rule] of items1.entries()) {
    const loop1 = {
      index0: index1,
      index: index1 + 1,
      first: index1 === 0,
      last: index1 === items1.length - 1,
    };
    desc = rule?.[page.lang];
    output += `
    <details class="rf-rule" data-kind="${rule?.id ?? ''}"><summary><span class="rf-rule-number" aria-hidden="true">0${loop1?.index ?? ''}</span><span>${desc?.name ?? ''}</span><svg aria-hidden="true"><use href="${icons ?? ''}#chevron-down"></use></svg></summary><div class="rf-rule-body"><p>${desc?.why ?? ''}</p><dl><dt>${c?.before ?? ''}</dt><dd lang="en">${rule?.example?.[0] ?? ''}</dd><dt>${c?.after ?? ''}</dt><dd lang="en">${rule?.example?.[1] ?? ''}</dd></dl></div></details>
  `;
  }
  output += `</div>
  <div class="rf-research"><p>${c?.study ?? ''} ${c?.pairMethod ?? ''}</p><p><a href="${model?.paper?.url ?? ''}">${model?.paper?.id ?? ''}</a> / <a href="/tools/reading-friction/evidence-sources.txt">${c?.reference ?? ''}</a></p></div>
</section>
${projectNotes({ page, site })}
<script id="rf-copy" type="application/json">${JSON.stringify(c ?? null) ?? ''}</script>
<script id="rf-rules" type="application/json">${JSON.stringify(model?.rules ?? null) ?? ''}</script>
`;
  return output;
}
