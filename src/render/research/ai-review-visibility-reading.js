export default function renderResearchAiReviewVisibilityReadingHtml({ page } = {}) {
  return `<p class="ai-radar__quiet">
  ${
    page.lang === 'zh-CN'
      ? `同一会议和年份有多个网站时，样本数和有 DOI 的论文数会在每行重复；这两列按会议和年份统计。
  `
      : `When a conference year has several websites, each row repeats the same sample and DOI totals for that conference year.`
  }
</p>
`;
}
