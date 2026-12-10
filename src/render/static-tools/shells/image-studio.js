import renderStaticToolsAppHeadHtml from '../app-head.js';
import renderStaticToolsImageStudioHeaderHtml from '../image-studio-header.js';
import renderStaticToolsImageStudioHtml from '../image-studio.js';
import renderToolHeaderHtml from '../../tool-header.js';
import renderToolNoScriptHtml from '../../tool-no-script.js';
import { escapeHtml } from '../../../lib/format.js';
export default function renderStaticToolsShellsImageStudioHtml({ app_en, app_zh, page, site } = {}) {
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
    <link rel="icon" type="image/svg+xml" href="${String(app_en ?? '') + 'vite.svg'}" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />

    <script type="module" crossorigin src="${String(app_en ?? '') + 'assets/index-d0e12d27.js'}"></script>
    <link rel="stylesheet" crossorigin href="${String(app_en ?? '') + 'assets/index-ILOddSOu.css'}">

    <meta name="robots" content="max-image-preview:large">
    <link rel="stylesheet" href="/tools/shared/editorial.css">
    <link rel="stylesheet" href="${String(app_en ?? '') + 'readability.css'}">
  </head>
  <body>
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
    ${renderStaticToolsImageStudioHeaderHtml({
      page,
      site,
    })}
    <div id="app" tabindex="-1"></div>
    ${renderToolNoScriptHtml(
      {
        page,
        site,
      },
      {
        heading: 'Kannmu Image Studio',
      },
    )}
    ${renderStaticToolsImageStudioHtml({})}
  </body>
</html>
`;
}
