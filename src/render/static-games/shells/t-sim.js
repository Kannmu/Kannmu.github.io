import { projectNotes } from '../../../lib/project-notes.js';
import gameNotesStyle from '../../game-notes-style.js';
import renderStaticGamesAppHeadHtml from '../app-head.js';
import renderStaticToolsTSimHeaderHtml from '../t-sim-header.js';
import renderGameGuideAssetsHtml from '../../game-guide-assets.js';
import renderGameChromeHtml from '../../game-chrome.js';
import renderGameNoScriptHtml from '../../game-no-script.js';
import { escapeHtml } from '../../../lib/format.js';
export default function renderStaticToolsShellsTSimHtml({ app_en, app_zh, page, site } = {}) {
  const notes = projectNotes({ page, site });
  return `<!doctype html>
<html lang="${escapeHtml(page.lang)}">
  <head>
    ${renderStaticGamesAppHeadHtml({
      app_en,
      app_zh,
      page,
      site,
    })}
    <link rel="icon" type="image/svg+xml" href="${String(app_en ?? '') + 't-sim.svg'}" />
    <meta name="theme-color" content="#090c11" />

    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />

    <script data-cfasync="false" type="module" crossorigin src="${String(app_en ?? '') + 'assets/index-126cd25c.js'}"></script>
    <link rel="stylesheet" crossorigin href="${String(app_en ?? '') + 'assets/index-DIdLOsD1.css'}">
    ${renderGameGuideAssetsHtml({site})}
    <link rel="stylesheet" href="${String(app_en ?? '') + 'readability.css'}">
    ${notes ? gameNotesStyle : ''}
  </head>
  <body>
    ${renderGameChromeHtml({page,site})}
    ${renderStaticToolsTSimHeaderHtml({
      page,
      site,
    })}
    <div id="app" tabindex="-1" data-webmcp-url="${String(app_en ?? '') + 'webmcp.mjs'}"></div>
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
    ${notes}
  </body>
</html>
`;
}
