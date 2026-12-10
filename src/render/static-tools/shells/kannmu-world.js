import renderStaticToolsAppHeadHtml from '../app-head.js';
import renderToolHeaderHtml from '../../tool-header.js';
import renderToolNoScriptHtml from '../../tool-no-script.js';
import { escapeHtml } from '../../../lib/format.js';
export default function renderStaticToolsShellsKannmuWorldHtml({ app_en, app_zh, page, site } = {}) {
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
  ${renderStaticToolsAppHeadHtml({
    app_en,
    app_zh,
    page,
    site,
  })}
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#071016">
  <script type="module" crossorigin src="${String(app_en ?? '') + 'assets/index-BaiFM1K9.js'}"></script>
  <link rel="stylesheet" crossorigin href="${String(app_en ?? '') + 'assets/index-D6D7kqhu.css'}">
  <link rel="stylesheet" href="${String(app_en ?? '') + 'shell.css'}?v=${site.asset_versions?.kannmu_world_shell_css ?? ''}">
</head>
<body class="world-page world-site">
  <a class="skip-link" href="#app">${world_zh ? `跳到正文` : `Skip to content`}</a>
  <div class="world-site-chrome">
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
  </div>
  <main id="app" tabindex="-1">
    <canvas id="world-canvas" aria-label="${world_zh ? `程序生成的自然世界画面` : `Procedural natural world visualisation`}"></canvas>
    <section id="start-card" class="start-card" aria-labelledby="start-title">
      <div class="start-card__copy">
        <h1 id="start-title">Kannmu World</h1>
        <p class="lede">${world_zh ? `天空、水面与声音，生生不息。` : `A living world of sky, water and sound.`}</p>
        <button id="start" type="button" aria-keyshortcuts="Enter Space">${world_zh ? `进入世界` : `Enter the world`}</button>
        ${renderToolNoScriptHtml(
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
        <h2 id="unsupported-title">${world_zh ? `这里需要 WebGPU` : `WebGPU is needed here`}</h2>
        <p>${world_zh ? `天空、云和水面由浏览器 GPU 实时绘制。请使用较新的 Chrome、Edge 或 Firefox，并开启硬件加速。` : `This world uses your browser’s GPU for the sky, clouds and water. Try a recent Chrome, Edge or Firefox build with hardware acceleration enabled.`}</p>
      </div>
    </section>
    <div id="status" class="visually-hidden" role="status"></div>
    <div id="look-status" class="world-look-status" role="status" aria-live="polite"></div>
  </main>
  <button hidden id="audio-unlock" type="button">${world_zh ? `启用声音` : `Enable sound`}</button>
  <button hidden id="controls" type="button" aria-label="${world_zh ? `世界控制` : `World controls`}" aria-keyshortcuts="H">
    <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" aria-hidden="true"><path d="M4 6h7m4 0h5M4 12h3m4 0h9M4 18h11m4 0h1"/><circle cx="13" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/></svg>
  </button>
</body>
</html>
`;
  return output;
}
