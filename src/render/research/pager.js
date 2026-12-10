import { escapeHtml } from '../../lib/format.js';
export default function renderResearchPagerHtml({ page } = {}, props = {}) {
  return `<nav class="kt-actions" data-pager aria-label="${escapeHtml(props.label)}" hidden>
  <button type="button" class="kt-button" data-prev>${page.lang === 'zh-CN' ? `上一页` : `Previous`}</button>
  <span data-page></span>
  <button type="button" class="kt-button" data-next>${page.lang === 'zh-CN' ? `下一页` : `Next`}</button>
</nav>
`;
}
