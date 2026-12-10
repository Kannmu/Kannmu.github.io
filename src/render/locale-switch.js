import renderLocaleControlHtml from './locale-control.js';
import { entriesOf, fallback } from '../lib/format.js';
export default function renderLocaleSwitchHtml({ page, site } = {}, props = {}) {
  let lang_here, language_entries, language_pages;
  let output = '';
  lang_here = fallback(page.lang, site.lang);
  if (page.translation_key) {
    language_entries = (site.pages ?? []).concat(site.posts ?? []);
    language_pages = (language_entries ?? []).filter((item) => item?.translation_key === page.translation_key);
    const items1 = entriesOf(language_pages);
    for (const language_page of items1) {
      output += `${
        language_page?.lang !== lang_here
          ? `${renderLocaleControlHtml(
              {
                site,
              },
              {
                href: language_page?.url,
                lang: language_page?.lang,
                class: props.class,
              },
            )}`
          : ''
      }`;
    }
  }
  return output;
}
