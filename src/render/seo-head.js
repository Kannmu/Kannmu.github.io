import renderMeta from './meta.js';
import renderSiteEntity from './site-entity.js';
import { escapeHtml } from '../lib/format.js';
import { localizedPages } from '../lib/localized-pages.js';

export default function renderSeoHeadHtml({ page, site }) {
  const tags = [renderMeta({ page, site })];
  const alternate = (attributes, path) => tags.push(
    `<link rel="alternate" ${attributes} href="${escapeHtml(new URL(path, site.url).href)}">`);
  if (page.noindex) {
    tags.push('<meta name="robots" content="noindex">');
  } else {
    tags.push('<meta name="robots" content="max-image-preview:large">');
    if (page.translation_key) {
      for (const translation of localizedPages(site, page)) {
        if (translation.noindex) continue;
        alternate(`hreflang="${escapeHtml(translation.lang)}"`, translation.url);
        if (translation.lang === 'en') alternate('hreflang="x-default"', translation.url);
      }
    }
    if (page.translation_key === 'author') {
      alternate(`type="application/json" title="${page.lang === 'zh-CN' ? '学术资料 JSON' : 'Research profile JSON'}"`, '/about/profile.json');
    }
    tags.push(renderSiteEntity({ page, site }));
  }
  if (site.RSS) {
    const feed = site.data.feeds[page.lang] ?? site.data.feeds.en;
    alternate(`type="application/rss+xml" title="${escapeHtml(feed.title)}"`, feed.xml);
  }
  const catalog = page.translation_key === 'tool-datasets' ? 'tools' : page.translation_key;
  if (['tools', 'games', 'gyms'].includes(catalog)) {
    const title = catalog[0].toUpperCase() + catalog.slice(1);
    alternate(`type="application/json" title="Kannmu ${title} catalog"`, site[`${catalog.slice(0, -1)}_catalog_path`]);
  }
  return tags.join('\n');
}
