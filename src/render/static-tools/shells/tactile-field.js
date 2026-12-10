import renderAdsHtml from '../../ads.js';
import renderLocaleControlAssetsHtml from '../../locale-control-assets.js';
import renderToolHeaderHtml from '../../tool-header.js';
import renderToolMachineHeadHtml from '../../tool-machine-head.js';
import renderToolNoScriptHtml from '../../tool-no-script.js';
import { escapeHtml } from '../../../lib/format.js';
export default function renderStaticToolsShellsTactileFieldHtml({ app_en, app_zh, page, site } = {}) {
  return `<!doctype html>
<html lang="${escapeHtml(page.lang)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="color-scheme" content="light">
  <meta name="theme-color" content="#eae9e2">
  <script type="module" src="/js/site-sound.mjs?v=${site.asset_versions?.site_sound_js ?? ''}"></script>
  <title>${escapeHtml(page.title)}</title>
  <meta name="description" content="${escapeHtml(page.description)}">
  <link rel="canonical" href="${new URL(page.url ?? '', site.url).href}">
  <link rel="alternate" hreflang="en" href="${new URL(app_en ?? '', site.url).href}">
  <link rel="alternate" hreflang="zh-CN" href="${new URL(app_zh ?? '', site.url).href}">
  <link rel="alternate" hreflang="x-default" href="${new URL(app_en ?? '', site.url).href}">
  ${renderToolMachineHeadHtml({
    page,
    site,
  })}
  ${renderLocaleControlAssetsHtml({
    site,
  })}
  ${renderAdsHtml({
    page,
    site,
  })}
  <link rel="stylesheet" href="/tools/shared/tool-header.css?v=${site.asset_versions?.tool_header_css ?? ''}">
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%23ece6db'/%3E%3Ccircle cx='32' cy='32' r='19' fill='none' stroke='%23352d26' stroke-width='3'/%3E%3Ccircle cx='32' cy='32' r='6' fill='%23a65234'/%3E%3Cpath d='M32 13v8m0 22v8M13 32h8m22 0h8' stroke='%23352d26' stroke-width='3'/%3E%3C/svg%3E">
  <script type="application/ld+json">{"@context":"https://schema.org","@type":"WebApplication","name":${JSON.stringify(page.title ?? null) ?? ''},"description":${JSON.stringify(page.description ?? null) ?? ''},"url":${JSON.stringify(new URL(page.url ?? '', site.url).href) ?? ''},"applicationCategory":"EntertainmentApplication","operatingSystem":"Any","inLanguage":${JSON.stringify(page.lang ?? null) ?? ''},"offers":{"@type":"Offer","price":"0","priceCurrency":"USD"}}</script>
  <link rel="stylesheet" href="${String(app_en ?? '') + 'assets/index-CSobJkiR.css'}">
  <script type="module" src="${String(app_en ?? '') + 'assets/index-Ct5dwj8s.js'}"></script>
</head>
<body>
  <div id="app" data-site-language="${page.lang ?? ''}" data-en-url="${app_en ?? ''}" data-zh-url="${app_zh ?? ''}" data-tools="/tools/" data-zh-tools="/zh/tools/" data-home="/" data-zh-home="/zh/" data-webmcp-url="${String(app_en ?? '') + 'webmcp.mjs?h=4023629b9f61'}"></div>
  <div id="tf-site-nav" hidden>${renderToolHeaderHtml(
    {
      page,
      site,
    },
    {
      lang: page.lang,
      en_url: app_en,
      zh_url: app_zh,
      minimal: true,
    },
  )}</div>
  ${
    page.lang === 'zh-CN'
      ? `
    ${renderToolNoScriptHtml(
      {
        page,
        site,
      },
      {
        landmark: true,
        heading: '触场',
        guide: true,
        hide: '#app',
      },
    )}
  `
      : `
    ${renderToolNoScriptHtml(
      {
        page,
        site,
      },
      {
        landmark: true,
        heading: 'Tactile Field',
        guide: true,
        hide: '#app',
      },
    )}
  `
  }
  <noscript><style>#tf-site-nav[hidden]{display:block !important}</style></noscript>
</body>
</html>
`;
}
