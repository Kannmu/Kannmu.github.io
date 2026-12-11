import renderLocaleControlHtml from './locale-control.js';
import renderUiIconHtml from './ui-icon.js';
import { entriesOf, escapeHtml, fallback } from '../lib/format.js';

export default function renderLocaleSwitchHtml({ page, site } = {}, props = {}) {
  const current = fallback(page.lang, site.lang);
  const candidates = [...(site.pages ?? []), ...(site.posts ?? [])].filter((item) => {
    if (!item?.lang) return false;
    if (page.translation_key) return item.translation_key === page.translation_key;
    if (page.tool_id) return item.tool_id === page.tool_id;
    if (page.game_id) return item.game_id === page.game_id;
    if (page.gym_id) return item.gym_id === page.gym_id;
    return false;
  });
  if (!candidates.some((item) => item.lang !== current)) return '';

  if (page.tool_locale_data) {
    const locales = site.data?.[page.tool_locale_data];
    const entries = entriesOf(locales);
    if (entries.length > 2) {
      const copy = locales?.[current]?.shell ?? {};
      const options = entries.map(([language, locale]) => {
        const target = candidates.find((item) => item.lang === language);
        if (!target) return '';
        return `<li><a href="${escapeHtml(target.url)}" data-tool-locale="${escapeHtml(language)}" hreflang="${escapeHtml(language)}" lang="${escapeHtml(language)}"${language === current ? ' aria-current="page"' : ''}>${escapeHtml(locale.native)}</a></li>`;
      }).join('');
      return `<details class="site-locale-menu" data-kt-languages><summary class="locale-control" aria-label="${escapeHtml(copy.language ?? 'Language')}">${renderUiIconHtml({ site }, { name: 'globe', inline: props.inline })}<span>${escapeHtml(copy.language ?? 'Language')}</span></summary><ul>${options}</ul></details>`;
    }
  }

  const target = candidates.find((item) => item.lang !== current);
  return target ? renderLocaleControlHtml({ site }, {
    inline: props.inline,
    href: target.url,
    lang: target.lang,
    tool: Boolean(page.tool_id),
    id: page.gym_id ? 'language' : undefined,
  }) : '';
}