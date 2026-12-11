import renderMetaHtml from './meta.js';
import renderSiteEntityHtml from './site-entity.js';
import { entriesOf, escapeHtml, fallback } from '../lib/format.js';
export default function renderSeoHeadHtml({ page, site } = {}) {
  let content_entries, rss_feed, translations;
  let output = '';
  output += `
${renderMetaHtml({
  page,
  site,
})}
`;
  if (page.noindex) {
    output += `
<meta name="robots" content="noindex">
`;
  } else {
    output += `
<meta name="robots" content="max-image-preview:large">
`;
    if (page.translation_key) {
      output += `
  `;
      content_entries = (site.pages ?? []).concat(site.posts ?? []);
      output += `
  `;
      translations = (content_entries ?? []).filter((item) => item?.translation_key === page.translation_key);
      output += `
  `;
      const items1 = entriesOf(translations);
      for (const translation of items1) {
        output += `
    ${
      !translation?.noindex
        ? `
<link rel="alternate" hreflang="${escapeHtml(translation?.lang)}" href="${new URL(translation?.url ?? '', site.url).href}">
      ${
        translation?.lang === 'en'
          ? `
<link rel="alternate" hreflang="x-default" href="${new URL(translation?.url ?? '', site.url).href}">
      `
          : ''
      }
    `
        : ''
    }
  `;
      }
      output += `
`;
    }
    output += `
${
  page.translation_key === 'author'
    ? `
<link rel="alternate" type="application/json" title="${page.lang === 'zh-CN' ? `学术资料 JSON` : `Research profile JSON`}" href="${new URL('/about/profile.json', site.url).href}">
`
    : ''
}
${renderSiteEntityHtml({
  page,
  site,
})}
`;
  }
  output += `
`;
  if (site.RSS) {
    rss_feed = fallback(site.data?.feeds?.[page.lang], site.data?.feeds?.en);
    output += `<link rel="alternate" type="application/rss+xml" title="${escapeHtml(rss_feed?.title)}" href="${new URL(rss_feed?.xml ?? '', site.url).href}">`;
  }
  output += `
${page.translation_key === 'tools' || page.translation_key === 'tool-datasets' ? `<link rel="alternate" type="application/json" title="Kannmu Tools catalog" href="${new URL(site.tool_catalog_path ?? '', site.url).href}">` : ''}
${page.translation_key === 'gyms' ? `<link rel="alternate" type="application/json" title="Kannmu Gyms catalog" href="${new URL(site.gym_catalog_path ?? '', site.url).href}">` : ''}
${page.translation_key === 'games' ? `<link rel="alternate" type="application/json" title="Kannmu Games catalog" href="${new URL(site.game_catalog_path ?? '', site.url).href}">` : ''}
`;
  return output;
}
