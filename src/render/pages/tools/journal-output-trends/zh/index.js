import renderResearchJournalOutputTrendsHtml from '../../../../research/journal-output-trends.js';
import renderResearchToolHtml from '../../../../research/tool.js';
export default function renderPagesToolsJournalOutputTrendsZhIndexHtml({ page, site } = {}) {
  let research_body;
  research_body = '';
  research_body += `${renderResearchJournalOutputTrendsHtml({
    page,
    site,
  })}`;
  return `${renderResearchToolHtml(
    {
      page,
      site,
    },
    {
      body: research_body,
    },
  )}
`;
}
