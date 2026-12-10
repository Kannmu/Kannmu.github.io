import renderToolGuideHtml from '../tool-guide.js';
export default function renderStaticToolsCalcflowHtml({ page, site } = {}) {
  return `<section class="tool-editorial tool-editorial--calcflow kt-shell">
  ${renderToolGuideHtml(
    {
      page,
      site,
    },
    {
      tool_id: 'calcflow',
      anchor: 'tool-notes',
    },
  )}
  ${
    page.lang === 'zh-CN'
      ? `
  <nav aria-label="CalcFlow 相关链接">
    <a class="kt-button calc-editorial-link" href="#calc-main">返回计算器</a>
    <a class="kt-button calc-editorial-link" href="/zh/tools/">全部工具</a>
  </nav>
  `
      : `
  <nav aria-label="CalcFlow links">
    <a class="kt-button calc-editorial-link" href="#calc-main">Back to the calculator</a>
    <a class="kt-button calc-editorial-link" href="/tools/">All tools</a>
  </nav>
  `
  }
</section>
`;
}
