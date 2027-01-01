import { projectNotes } from '../../../lib/project-notes.js';
import gameNotesStyle from '../../game-notes-style.js';
import renderStaticGamesAppHeadHtml from '../app-head.js';
import renderGameChromeHtml from '../../game-chrome.js';
import renderGameNoScriptHtml from '../../game-no-script.js';
import { escapeHtml } from '../../../lib/format.js';
export default function renderStaticToolsShellsKannmuWorldHtml({ app_en, app_zh, page, site } = {}) {
  const notes = projectNotes({ page, site }, { viewport: true });
  let world_zh;
  let output = '';
  output += `<!doctype html>
`;
  world_zh = false;
  if (page.lang === 'zh-CN') {
    world_zh = true;
  }
  output += `
<html lang="${escapeHtml(page.lang)}">
<head>
  <meta charset="utf-8">
  <link rel="icon" href="data:,">
  ${renderStaticGamesAppHeadHtml({
    app_en,
    app_zh,
    page,
    site,
  })}
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#071016">
  <script data-cfasync="false" type="module" crossorigin="anonymous" src="${String(app_en ?? '') + 'assets/index-d372e369.js'}"></script>
  <link rel="stylesheet" crossorigin href="${String(app_en ?? '') + 'assets/index-D6D7kqhu.css'}">
  <link rel="stylesheet" href="${String(app_en ?? '') + 'shell.css'}?v=${site.asset_versions?.kannmu_world_shell_css ?? ''}">
  ${notes ? gameNotesStyle : ''}
</head>
<body class="world-page world-site">

  ${renderGameChromeHtml({page,site})}
  <main id="app" tabindex="-1">
    <canvas id="world-canvas" aria-label="${world_zh ? `程序生成的自然世界画面` : `Procedural natural world visualisation`}"></canvas>
    <section id="start-card" class="start-card" aria-labelledby="start-title">
      <div class="start-card__copy">
        <h1 id="start-title">Kannmu World</h1>
        <button id="start" type="button" aria-keyshortcuts="Enter Space">${world_zh ? `进入世界` : `Enter the world`}</button>
        ${renderGameNoScriptHtml(
          {
            page,
            site,
          },
          {
            hide: '#start',
            force: true,
          },
        )}
      </div>
    </section>
    <section id="unsupported" class="message-card" hidden tabindex="-1" aria-labelledby="unsupported-title">
      <div class="message-card__copy">
        <h2 id="unsupported-title">${world_zh ? `无法启动 WebGPU` : `Could not start WebGPU`}</h2>
        <p>${world_zh ? `游戏需要 WebGPU 来实时绘制天空、云和水面。请用较新版本的 Chrome、Edge 或 Firefox，确认已开启硬件加速，再重新打开页面。` : `The game uses WebGPU to draw the sky, clouds and water in real time. Try a recent version of Chrome, Edge or Firefox. Check that hardware acceleration is on, then reopen the page.`}</p>
      </div>
    </section>
    <div id="status" class="visually-hidden" role="status"></div>
    <div id="look-status" class="world-look-status" role="status" aria-live="polite"></div>
  </main>
  <button hidden id="audio-unlock" type="button">${world_zh ? `启用声音` : `Enable sound`}</button>
  <button hidden id="controls" type="button" aria-label="${world_zh ? `世界控制` : `World controls`}" aria-keyshortcuts="H">
    <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" aria-hidden="true"><path d="M4 6h7m4 0h5M4 12h3m4 0h9M4 18h11m4 0h1"/><circle cx="13" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/></svg>
  </button>
  ${notes}
</body>
</html>
`;
  return output;
}
