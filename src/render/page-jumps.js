import renderPageJumpLinkHtml from './page-jump-link.js';
export default function renderPageJumpsHtml({ document_lang } = {}) {
  return `<nav class="page-jumps" aria-label="${document_lang === 'zh-CN' ? `页面快捷跳转` : `Page shortcuts`}">
  ${renderPageJumpLinkHtml(
    {
      document_lang,
    },
    {
      direction: 'up',
    },
  )}
  ${renderPageJumpLinkHtml(
    {
      document_lang,
    },
    {
      direction: 'down',
    },
  )}
</nav>
`;
}
