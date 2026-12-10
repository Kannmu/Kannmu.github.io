import renderResearchJournalApcCompareHtml from '../../../../research/journal-apc-compare.js';
import renderResearchToolHtml from '../../../../research/tool.js';
export default function renderPagesToolsJournalApcCompareZhIndexHtml({ page, site } = {}) {
  let research_body;
  research_body = '';
  research_body += `${renderResearchJournalApcCompareHtml({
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
