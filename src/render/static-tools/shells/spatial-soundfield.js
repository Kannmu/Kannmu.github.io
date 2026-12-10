import renderSitePaletteHtml from '../../site-palette.js';
import renderStaticToolsAppHeadHtml from '../app-head.js';
import renderStaticToolsSpatialSoundfieldHtml from '../spatial-soundfield.js';
import renderToolGuideAssetsHtml from '../../tool-guide-assets.js';
import renderToolHeaderHtml from '../../tool-header.js';
import renderToolNoScriptHtml from '../../tool-no-script.js';
import { escapeHtml } from '../../../lib/format.js';
export default function renderStaticToolsShellsSpatialSoundfieldHtml({ app_en, app_zh, page, site } = {}) {
  return `<!doctype html>
<html lang="${escapeHtml(page.lang)}">
  <head>
    <meta charset="utf-8">
    ${renderStaticToolsAppHeadHtml({
      app_en,
      app_zh,
      page,
      site,
    })}
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#f3f6f4" media="(prefers-color-scheme: light)">
    <meta name="theme-color" content="#101914" media="(prefers-color-scheme: dark)">
    <link rel="alternate" type="application/json" href="${site.tool_catalog_path ?? ''}">
    <link rel="manifest" href="${String(app_en ?? '') + 'manifest.webmanifest'}">
    <link rel="icon" type="image/svg+xml" href="${String(app_en ?? '') + 'soundfield-mark.svg'}">
    <script type="application/ld+json">
      {"@context":"https://schema.org","@type":"WebApplication","name":"Spatial Soundfield","url":"${new URL(page.url ?? '', site.url).href}","applicationCategory":"MultimediaApplication","operatingSystem":"Any","inLanguage":"${page.lang ?? ''}","offers":{"@type":"Offer","price":"0","priceCurrency":"USD"}}
    </script>
    <link rel="stylesheet" href="/tools/shared/tool.css?v=${site.asset_versions?.tool_css ?? ''}">
    ${renderToolGuideAssetsHtml({})}
    <link rel="stylesheet" href="${String(app_en ?? '') + 'spatial-soundfield.css'}?v=11">
    <meta name="robots" content="max-image-preview:large">
    ${renderSitePaletteHtml({
      site,
    })}
  </head>
  <body class="kt soundfield-body">
    <div class="soundfield-shell" id="soundfield-app">
      ${renderToolHeaderHtml(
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
      )}
      <main class="soundfield-main" id="main" tabindex="-1">
        <div id="soundfield-root">
          <div class="soundfield-topline"><h1>${page.lang === 'zh-CN' ? `空间声场` : `Spatial Soundfield`}</h1></div>
        </div>
        ${renderToolNoScriptHtml({
          page,
          site,
        })}
      </main>
    </div>
    ${renderStaticToolsSpatialSoundfieldHtml({
      app_en,
      page,
      site,
    })}
    <script type="module" src="${String(app_en ?? '') + 'spatial-soundfield.js'}?v=12"></script>
  </body>
</html>
`;
}
