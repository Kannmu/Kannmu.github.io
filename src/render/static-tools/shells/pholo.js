import renderStaticToolsAppHeadHtml from '../app-head.js';
import renderStaticToolsPholoHtml from '../pholo.js';
import renderHeaderHtml from '../../header.js';
import renderToolNoScriptHtml from '../../tool-no-script.js';
import { escapeHtml } from '../../../lib/format.js';
export default function renderStaticToolsShellsPholoHtml({ app_en, app_zh, page, site } = {}) {
  return `<!doctype html>
<html lang="${escapeHtml(page.lang)}" data-pholo-localized>
  <head>

    <meta charset="UTF-8" />
    ${renderStaticToolsAppHeadHtml({
      app_en,
      app_zh,
      page,
      site,
    })}
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="icon" type="image/svg+xml" href="${String(app_en ?? '') + 'pholo-mark.svg'}" />
    <meta name="theme-color" content="#f5f5f3" />

    <link rel="alternate" type="application/json" href="${site.tool_catalog_path ?? ''}" />
    <script type="application/ld+json">
      {"@context":"https://schema.org","@type":"WebApplication","name":"PhoLo","url":"${new URL(page.url ?? '', site.url).href}","applicationCategory":"MultimediaApplication","operatingSystem":"Any","inLanguage":"${page.lang ?? ''}","offers":{"@type":"Offer","price":"0","priceCurrency":"USD"}}
    </script>
    <script data-cfasync="false" type="module" crossorigin="anonymous" src="${String(app_en ?? '') + 'assets/index-mcp-fa25a19d.js'}"></script>
    <script data-cfasync="false" type="module" src="/js/local-pipeline-bridge.mjs"></script>
    <link rel="stylesheet" crossorigin href="${String(app_en ?? '') + 'assets/index-CT4VMoqN.css'}">

  <meta name="robots" content="max-image-preview:large">
  <link rel="stylesheet" href="/tools/shared/editorial.css">
</head>
  <body>
  ${renderHeaderHtml({ document_lang: page.lang, page, site }, { main_id: 'pholo-workspace' })}
  <main class="pholo-viewport" id="pholo-workspace" tabindex="-1">
    <h1>PhoLo</h1>
    <div id="app"></div>
    ${renderToolNoScriptHtml(
      {
        page,
        site,
      },
      {
        hide: '.pholo-viewport > #app',
        guide: true,
      },
    )}
  </main>
    ${renderStaticToolsPholoHtml({
      page,
      site,
    })}
</body>
</html>
`;
}
