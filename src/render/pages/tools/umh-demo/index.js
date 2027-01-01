import { projectNotes } from '../../../../lib/project-notes.js';
import renderAdsHtml from '../../../ads.js';
import renderSiteThemeRuntimeHtml from '../../../site-theme-runtime.js';
import renderSiteThemeHtml from '../../../site-theme.js';
import renderToolGuideHtml from '../../../tool-guide.js';
import renderToolHeaderHtml from '../../../tool-header.js';
import renderToolMachineHeadHtml from '../../../tool-machine-head.js';
import renderToolNoScriptHtml from '../../../tool-no-script.js';
export default function renderPagesToolsUmhDemoIndexHtml({ page, site } = {}) {
  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    ${renderSiteThemeHtml(
      {},
      {
        chrome_only: true,
        scheme: 'normal',
      },
    )}
    ${renderSiteThemeRuntimeHtml({
      site,
    })}
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="theme-color" content="#fafafa" />
    <meta
      name="description"
      content="UMH Demo v3.0.0 是 UMH v7 超声相控阵的网页演示。用 84 路 40 kHz 阵列演示聚焦触觉（50 至 4000 Hz，支持单向锯齿 ULM）和定向音频。浏览器通过 Web Serial 连接控制器，无需安装应用。"
    />
    <title>UMH Demo · 超声触觉与定向音频演示台 | Kannmu Tools</title>
    <link
      rel="icon"
      href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%23171717'/%3E%3Ccircle cx='32' cy='32' r='6' fill='%23ffb648'/%3E%3Ccircle cx='32' cy='32' r='13' fill='none' stroke='%23ffb648' stroke-opacity='.55' stroke-width='2'/%3E%3Ccircle cx='32' cy='32' r='20' fill='none' stroke='%2363d9e8' stroke-opacity='.45' stroke-width='2' stroke-dasharray='3 6'/%3E%3C/svg%3E"
    />
    <style>
      html,
      body {
        margin: 0;
        background: #fafafa;
      }
      .demo-guide {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        gap: 0 .75rem;
        padding-inline: 1rem;
      }
      .demo-notes { max-inline-size: 70ch; margin-inline: auto; padding: 1rem; }
      .demo-notes h2 { font-size: 1.2rem; font-weight: 650; }
      .demo-notes p { margin-block: .6rem; }
      .demo-notes a { text-decoration: underline; }
      #boot {
        position: fixed;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        font: 500 13px/1.6 ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif;
        color: #a3a3a3;
        letter-spacing: 0.16em;
        text-transform: uppercase;
      }
      @media (max-width: 440px) {
        #root > div > header > div { height: auto; min-height: 4rem; flex-wrap: wrap; padding-block: .5rem; gap: .5rem; }
        #root > div > header nav { flex-wrap: wrap; }
      }
    </style>
    <script data-cfasync="false" type="module" crossorigin="anonymous" src="./assets/index-cad7557d.js"></script>
    <link rel="stylesheet" crossorigin href="./assets/index-BHd0Tdi7.css">
    <link rel="stylesheet" href="../shared/tool-guide.css">
    <link rel="stylesheet" href="/tools/shared/tool-header.css?v=${site.asset_versions?.tool_header_css ?? ''}">
    <link rel="canonical" href="${new URL(page.url ?? '', site.url).href}">
    ${renderToolMachineHeadHtml({
      page,
      site,
    })}
    ${renderAdsHtml({
      page,
      site,
    })}
  </head>
  <body>
    ${renderToolHeaderHtml(
      {
        page,
        site,
      },
      {
        single_locale: true,
        chrome_only: true,
      },
    )}
    <div class="demo-guide">
      ${renderToolGuideHtml(
        {
          page,
          site,
        },
        {
          tool_id: 'umh-demo',
          lang: 'en',
        },
      )}
      ${renderToolGuideHtml(
        {
          page,
          site,
        },
        {
          tool_id: 'umh-demo',
          lang: 'zh-CN',
        },
      )}
    </div>
    <div id="root"><div id="boot">UMH DEMO · 正在加载</div></div>
    <div class="demo-notes">
      ${projectNotes({ page, site })}
      ${projectNotes({ page, site }, { lang: 'en' })}
    </div>
    ${renderToolNoScriptHtml(
      {
        page,
        site,
      },
      {
        heading: 'UMH Demo',
        hide: '#boot',
      },
    )}
  </body>
</html>
`;
}
