import renderStaticGamesAppHeadHtml from '../app-head.js';
import renderStaticToolsTSimHeaderHtml from '../t-sim-header.js';
import renderGameGuideAssetsHtml from '../../game-guide-assets.js';
import renderGameChromeHtml from '../../game-chrome.js';
import renderGameNoScriptHtml from '../../game-no-script.js';
import { escapeHtml } from '../../../lib/format.js';
export default function renderStaticToolsShellsTSimHtml({ app_en, app_zh, page, site } = {}) {
  return `<!doctype html>
<html lang="${escapeHtml(page.lang)}">
  <head>
    <meta charset="UTF-8" />
    ${renderStaticGamesAppHeadHtml({
      app_en,
      app_zh,
      page,
      site,
    })}
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <link rel="icon" type="image/svg+xml" href="${String(app_en ?? '') + 't-sim.svg'}" />
    <meta name="theme-color" content="#090c11" />

    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />

    <script type="module" crossorigin src="${String(app_en ?? '') + 'assets/index-mcp-c09d17ea.js'}"></script>
    <link rel="stylesheet" crossorigin href="${String(app_en ?? '') + 'assets/index-D6GW1KmA.css'}">
    ${renderGameGuideAssetsHtml({site})}
    <link rel="stylesheet" href="${String(app_en ?? '') + 'readability.css'}">

  </head>
  <body>
    ${renderGameChromeHtml({page,site})}
    ${renderStaticToolsTSimHeaderHtml({
      page,
      site,
    })}
    <div id="app"></div>
    ${
      page.lang === 'zh-CN'
        ? `${renderGameNoScriptHtml(
            {
              page,
              site,
            },
            {
              heading: 'T-Sim 做 T 训练场',
            },
          )}`
        : `${renderGameNoScriptHtml(
            {
              page,
              site,
            },
            {
              heading: 'T-Sim Trading Simulator',
            },
          )}`
    }
  </body>
</html>
`;
}
