import presence from './site-content/kuro.js';
import renderUiIconHtml from './ui-icon.js';
import { entriesOf, escapeHtml, fallback } from '../lib/format.js';
export default function renderToolGuideHtml({ page, site } = {}, props = {}) {
  let guide, guide_id, guide_lang, guide_languages;
  let output = '';
  guide_id = fallback(props.tool_id, page.tool_id);
  guide = fallback(props.guide, site.data?.tool_guides?.[guide_id]);
  guide_lang = fallback(fallback(props.lang, page.lang), 'en');
  if (props.query) {
    guide_languages = 'en,zh-CN'.split(',').filter(Boolean);
    guide_lang = 'en';
  } else {
    guide_languages = String(guide_lang ?? '')
      .split(',')
      .filter(Boolean);
  }
  if (guide?.[guide_lang]) {
    output += `<details class="tool-guide${props.query ? ` tool-guide--query` : ''}" data-tool-guide="${escapeHtml(guide_id)}">
  <summary>
    ${renderUiIconHtml(
      {
        site,
      },
      {
        name: 'book-open',
      },
    )}
    `;
    const items1 = entriesOf(guide_languages);
    for (const lang of items1) {
      output += `<span lang="${lang ?? ''}" data-guide-lang="${lang ?? ''}">${lang === 'zh-CN' ? `快速上手` : `Quick start`}</span>
    `;
    }
    output += `${renderUiIconHtml(
      {
        site,
      },
      {
        name: 'chevron-down',
        class: 'tool-guide-chevron',
      },
    )}
  </summary>
  <div class="tool-guide-body"${props.anchor ? ` id="${escapeHtml(props.anchor)}" tabindex="-1"` : ''}>
    `;
    if(!['kuro','reading-friction','umh-demo'].includes(guide_id)) output+=presence('help',guide_lang==='zh-CN');
    const items2 = entriesOf(guide_languages);
    for (const lang of items2) {
      output += `<div lang="${lang ?? ''}" data-guide-lang="${lang ?? ''}">
      <p>${escapeHtml(guide?.[lang]?.intro)}</p>
      <ol>
        `;
      const items3 = entriesOf(guide?.[lang]?.steps);
      for (const step of items3) {
        output += `<li>${escapeHtml(step)}</li>
        `;
      }
      output += `</ol>
    </div>
    `;
    }
    output += `</div>
</details>`;
  }
  return output;
}
