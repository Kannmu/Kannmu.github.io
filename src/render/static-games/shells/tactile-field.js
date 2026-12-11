import renderHeadHtml from '../../head.js';
import renderGameChromeHtml from '../../game-chrome.js';
import renderGameNoScriptHtml from '../../game-no-script.js';
import { escapeHtml } from '../../../lib/format.js';
export default function renderStaticGamesShellsTactileFieldHtml({ app_en, app_zh, page, site } = {}) {
  return `<!doctype html>
<html lang="${escapeHtml(page.lang)}">
<head>
  ${renderHeadHtml({page,site})}
  <meta name="theme-color" content="#eae9e2">
  <link rel="stylesheet" href="${String(app_en ?? '') + 'assets/index-CJN1ZO-b.css'}">
  <script type="module" src="${String(app_en ?? '') + 'assets/index-CmZFxSbL.js'}"></script>
</head>
<body>
  ${renderGameChromeHtml({page,site})}
  <div id="app" data-site-language="${page.lang ?? ''}" data-en-url="${app_en ?? ''}" data-zh-url="${app_zh ?? ''}" data-webmcp-url="${String(app_en ?? '') + 'webmcp.mjs?h=4023629b9f61'}"></div>
  <a id="tf-site-locale" hidden href="${page.lang === 'zh-CN' ? app_en : app_zh}" hreflang="${page.lang === 'zh-CN' ? 'en' : 'zh-CN'}" lang="${page.lang === 'zh-CN' ? 'en' : 'zh-CN'}" data-site-language></a>
  ${
    page.lang === 'zh-CN'
      ? `
    ${renderGameNoScriptHtml(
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
    ${renderGameNoScriptHtml(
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
</body>
</html>
`;
}
