import renderToolGuideHtml from './tool-guide.js';
import { escapeHtml } from '../lib/format.js';
import { projectNotes } from '../lib/project-notes.js';
export default function renderZenmuxBalanceHtml({ page, site } = {}) {
  let zen_zh;
  zen_zh = false;
  if (page.lang === 'zh-CN') {
    zen_zh = true;
  }
  return `<header class="kt-title zen-title">
  <h1>${escapeHtml(page.title)}</h1>
  ${renderToolGuideHtml({
    page,
    site,
  })}
</header>
<section class="zen-dashboard" aria-label="${zen_zh ? `ZenMux 用量面板` : `ZenMux usage dashboard`}">
  <p data-zen-status role="status" data-failure="${zen_zh ? `面板未能加载，请刷新页面重试。` : `The dashboard couldn’t load. Reload the page to try again.`}" hidden>${zen_zh ? `正在加载用量面板…` : `Loading the usage dashboard…`}</p>
  <div id="app"></div>
</section>
${projectNotes({ page, site })}
`;
}
