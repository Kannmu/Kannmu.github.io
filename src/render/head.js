import { versioned } from '../lib/asset-url.js';
import { escapeHtml } from '../lib/format.js';
import renderAds from './ads.js';
import renderModuleFingerprints, { modulePreloads } from './module-fingerprints.js';
import renderSeo from './seo-head.js';
import renderChrome from './site-chrome-assets.js';
import renderIcons from './site-icons.js';
import renderLocale from './site-locale.js';
import renderPalette from './site-palette.js';
import renderTheme from './site-theme.js';
import renderVerification from './site-verification.js';
import renderIcon from './ui-icon.js';

const extraCssVersions = {
  '/css/about-page.css': 'about_page_css',
  '/games/shared/incremental/ui.css': 'incremental_ui_css',
};
const directoryModules = ['/js/catalog-directory.mjs', '/js/catalog-search.mjs', '/js/catalog-favorites.mjs'];
// Constrain wide article content even before the shared typography sheet arrives.
const readingFit = `<style id="reading-fit">
.rd-prose{min-inline-size:0;overflow-wrap:break-word}
.rd-prose :where(pre,.rd-tablewrap,div.highlighter-rouge>div.highlight,.katex-display){overflow-x:auto}
.rd-prose :where(img,iframe,video){max-inline-size:100%}
.rd-prose :where(img,video){height:auto}
</style>`;

export default function renderHead(context, { reading = false } = {}) {
  const { page, site } = context;
  const versions = site.asset_versions;
  const section = page['sp-page'] || page.sp_page || page.layout;
  const portfolio = reading && section === 'portfolio';
  const article = reading && ['post', 'page'].includes(page.layout);
  const style = (path, key) => `<link rel="stylesheet" href="${escapeHtml(versioned(path, versions[key]))}">`;
  return [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
    renderTheme(),
    reading && '<meta name="theme-color" content="#F2F1EB" media="(prefers-color-scheme: light)">',
    reading && '<meta name="theme-color" content="#131714" media="(prefers-color-scheme: dark)">',
    renderVerification(),
    renderSeo(context),
    renderAds(context),
    page.translation_key && renderLocale(context, { early: true }),
    '<link rel="manifest" href="/pwa/manifest.json">',
    renderIcons(),
    portfolio && site.photography_media_origin?.startsWith('https://') &&
      `<link rel="preconnect" href="${escapeHtml(site.photography_media_origin)}">`,
    reading ? style('/assets/space/css/space.css', 'space_css') : style('/css/site.css', 'site_css'),
    page.catalog_directory && style('/css/catalog-directory.css', 'catalog_directory_css'),
    (portfolio || (reading && section === 'error')) && style('/assets/space/css/pages.css', 'space_pages_css'),
    portfolio && style('/tools/shared/tool-keys.css', 'portfolio_viewer_css'),
    portfolio && style('/assets/space/css/portfolio-viewer.css', 'portfolio_viewer_css'),
    article && readingFit,
    article && style('/assets/space/css/prose.css', 'prose_css'),
    page.extra_css && style(page.extra_css, extraCssVersions[page.extra_css]),
    reading && style('/css/reading.css', 'reading_css'),
    style('/css/readability.css', 'readability_css'),
    page.catalog_directory && renderModuleFingerprints(context, {
      files: directoryModules, fingerprint: versions.catalog_directory_js, preload: true,
    }),
    renderChrome(context),
    renderPalette(context),
    portfolio && renderModuleFingerprints(context, {
      files: ['/portfolio/gallery/viewer.mjs', '/portfolio/gallery/scene.mjs', '/tools/shared/orbit-camera.mjs'],
      fingerprint: versions.portfolio_room,
    }),
    portfolio && modulePreloads(['/js/site-portfolio.mjs', '/js/pholo-layout.mjs', '/js/fetch-json.mjs', '/js/copy-feedback.mjs']
      .map(path => versioned(path, versions.portfolio_gallery_js))),
    article && page.layout === 'post' && !page['no-catalog'] && style('/assets/space/css/post-contents.css', 'post_contents_css'),
    article && `<template id="rd-heading-icon">${renderIcon(context, { name: 'link' })}</template>`,
    article && `<script data-cfasync="false" defer src="${versioned('/js/article-reader.js', versions.article_reader_js)}"></script>`,
  ].filter(Boolean).join('\n');
}
