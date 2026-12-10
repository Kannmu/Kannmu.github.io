import renderSitePaletteHtml from '../../site-palette.js';
import renderStaticToolsAppHeadHtml from '../app-head.js';
import renderStaticToolsCalcflowHtml from '../calcflow.js';
import renderToolHeaderHtml from '../../tool-header.js';
import renderToolNoScriptHtml from '../../tool-no-script.js';
import { escapeHtml } from '../../../lib/format.js';
export default function renderStaticToolsShellsCalcflowHtml({ app_en, app_zh, page, site } = {}) {
  return `<!doctype html>
<html lang="${escapeHtml(page.lang)}">
  <head>
    <meta charset="UTF-8" />
    ${renderStaticToolsAppHeadHtml({
      app_en,
      app_zh,
      page,
      site,
    })}
    <link rel="icon" type="image/svg+xml" href="${String(app_en ?? '') + 'calcflow.svg'}" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />

    <link rel="alternate" type="application/json" href="${site.tool_catalog_path ?? ''}" />
    <script type="application/ld+json">
      {"@context":"https://schema.org","@type":"WebApplication","name":"CalcFlow","url":"${new URL(page.url ?? '', site.url).href}","applicationCategory":"UtilitiesApplication","operatingSystem":"Any","inLanguage":"${page.lang ?? ''}","offers":{"@type":"Offer","price":"0","priceCurrency":"USD"}}
    </script>

    <script type="module" crossorigin src="${String(app_en ?? '') + 'assets/index-mcp-d2517e85.js'}"></script>
    <link rel="stylesheet" crossorigin href="${String(app_en ?? '') + 'assets/index-95e9a882.css'}">

  <meta name="robots" content="max-image-preview:large">
  <link rel="stylesheet" href="/tools/shared/editorial.css">
  ${renderSitePaletteHtml({
    site,
  })}
</head>
  <body class="kt kt-calcflow">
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
    <div id="app"></div>
    ${renderToolNoScriptHtml(
      {
        page,
        site,
      },
      {
        heading: 'CalcFlow',
      },
    )}
    ${renderStaticToolsCalcflowHtml({
      page,
      site,
    })}
</body>
</html>
`;
}
