import renderResearchOaJournalFinderHtml from '../../../../research/oa-journal-finder.js';
import renderResearchToolHtml from '../../../../research/tool.js';
export default function renderPagesToolsOaJournalFinderZhIndexHtml({ page, site } = {}) {
  let research_body;
  research_body = '';
  research_body += `${renderResearchOaJournalFinderHtml({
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
