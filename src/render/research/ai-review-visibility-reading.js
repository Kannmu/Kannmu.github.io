export default function renderResearchAiReviewVisibilityReadingHtml({ page } = {}) {
  return `<p class="ai-radar__quiet">
  ${
    page.lang === 'zh-CN'
      ? `「样本论文数」和「有 DOI 的论文数」按会议和年份统计。同一届会议如果有多个收录域名，每行都会显示相同的这两个数字。
  `
      : `Papers sampled and Papers with DOI are totals for a conference and year. If that edition has several indexed domains, each row repeats those two totals.`
  }
</p>
`;
}
