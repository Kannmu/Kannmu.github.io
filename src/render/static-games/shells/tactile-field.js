import { projectNotes } from '../../../lib/project-notes.js';
import gameNotesStyle from '../../game-notes-style.js';
import renderHeadHtml from '../../head.js';
import renderGameChromeHtml from '../../game-chrome.js';
import renderGameNoScriptHtml from '../../game-no-script.js';
import { escapeHtml } from '../../../lib/format.js';
export default function renderStaticGamesShellsTactileFieldHtml({ app_en, app_zh, page, site } = {}) {
  const notes = projectNotes({ page, site });
  return `<!doctype html>
<html lang="${escapeHtml(page.lang)}">
<head>
  ${renderHeadHtml({page,site})}
  <meta name="theme-color" content="#eae9e2">
  <link rel="stylesheet" crossorigin="anonymous" href="${String(app_en ?? '') + 'assets/index-DrgtB95D.css'}">
  <script data-cfasync="false" type="module" crossorigin="anonymous" src="${String(app_en ?? '') + 'assets/index-61037910.js'}"></script>
  ${notes ? gameNotesStyle : ''}
</head>
<body>
  ${renderGameChromeHtml({page,site})}
  <div id="app" data-site-language="${page.lang ?? ''}" data-en-url="${app_en ?? ''}" data-zh-url="${app_zh ?? ''}" data-webmcp-url="${String(app_en ?? '') + 'webmcp.mjs?h=4023629b9f61'}"></div>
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
  ${notes}
</body>
</html>
`;
}
