import renderLocaleControlHtml from './locale-control.js';
import renderThemeToggleHtml, { controlsRuntime } from './theme-toggle.js';
import renderUiIconHtml from './ui-icon.js';
import { entriesOf, escapeHtml, fallback } from '../lib/format.js';
// Immersive native tools can keep the same directory exit beside the title.
export function renderToolBackHtml({ page, site }, lang = page.lang) {
  const zh = lang === 'zh-CN';
  const href = (zh ? '/zh' : '') + (page.gym_id ? '/gyms/' : '/tools/');
  const label = page.gym_id ? (zh ? '全部训练场' : 'All gyms') : (zh ? '全部工具' : 'All tools');
  const locale = site.data?.[page.tool_locale_data]?.[lang];
  const arrow = renderUiIconHtml({ site }, { name: 'arrow-left', class: 'kt-directional' });
  return `<a class="kt-nav-link" href="${href}">${arrow}<span data-kt-copy="back">${escapeHtml(fallback(locale?.shell?.back, label))}</span></a>`;
}

export default function renderToolHeaderHtml({ page, site } = {}, props = {}) {
  let chrome_only,
    header_alt,
    header_alt_lang,
    header_base,
    header_brand,
    header_en,
    header_home,
    header_lang,
    header_locale,
    header_locales,
    header_nav,
    header_zh;
  let output = '';
  header_lang = fallback(fallback(props.lang, page.lang), 'en');
  header_base = String('/tools/' + String(page.tool_id ?? '')) + '/';
  header_en = fallback(props.en_url, header_base);
  header_zh = String(header_base ?? '') + 'zh/';
  header_zh = fallback(props.zh_url, header_zh);
  header_home = '/';
  header_brand = 'Kannmu';
  header_nav = 'Tool navigation';
  header_alt = header_zh;
  header_alt_lang = 'zh-CN';
  if (header_lang === 'zh-CN') {
    header_home = '/zh/';
    header_brand = '涵无';
    header_nav = '工具导航';
    header_alt = header_en;
    header_alt_lang = 'en';
  }
  if (page.gym_id) {
    header_nav = 'Gym';
    if (header_lang === 'zh-CN') {
      header_nav = '训练场';
    }
  }
  header_locales = site.data?.[page.tool_locale_data];
  header_locale = header_locales?.[header_lang];
  chrome_only = fallback(props.chrome_only, false);
  if (props.minimal && page.tool_id !== 'calcflow' && page.tool_id !== 'spatial-soundfield') {
    chrome_only = true;
  }
  output += `<header class="kt-header${chrome_only ? ` kt-header--site-theme` : ''}">
  <nav class="kt-shell" aria-label="${header_nav ?? ''}">
    ${renderToolBackHtml({ page, site }, header_lang)}
    <div class="kt-header-links">
      <a class="kt-brand" href="${header_home ?? ''}"><span aria-hidden="true">K</span><bdi data-kt-brand-label>${header_brand ?? ''}</bdi></a>
      ${renderThemeToggleHtml(
        {},
        {
          lang: header_lang,
          class: 'kt-theme-toggle',
          chrome_only: chrome_only,
        },
      )}
      `;
  if (header_locale && props.minimal !== true) {
    output += `
      <details class="kt-language-menu" data-kt-languages>
        <summary class="locale-control kt-language" aria-label="${escapeHtml(header_locale?.shell?.language)}" data-kt-label="language">${renderUiIconHtml(
          {
            site,
          },
          {
            name: 'globe',
          },
        )}<bdi data-kt-native>${escapeHtml(header_locale?.native)}</bdi>${renderUiIconHtml(
          {
            site,
          },
          {
            name: 'chevron-down',
          },
        )}</summary>
        <ul>
          `;
    const items1 = entriesOf(header_locales);
    for (const entry of items1) {
      output += `
          <li><a href="${String(header_base ?? '') + String(entry?.[1]?.path ?? '')}" data-tool-locale="${escapeHtml(entry?.[0])}" hreflang="${escapeHtml(entry?.[0])}" lang="${escapeHtml(entry?.[0])}" dir="${escapeHtml(entry?.[1]?.direction)}"${entry?.[0] === header_lang ? ` aria-current="page"` : ''}>${escapeHtml(entry?.[1]?.native)}</a></li>
          `;
    }
    output += `
        </ul>
      </details>
      `;
  } else
    output +=
      props.single_locale !== true
        ? `
      ${renderLocaleControlHtml(
        {
          site,
        },
        {
          href: header_alt,
          lang: header_alt_lang,
          class: 'kt-language',
          tool: true,
        },
      )}
      `
        : '';
  output += `
    </div>
  </nav>
</header>
${controlsRuntime}
`;
  return output;
}
