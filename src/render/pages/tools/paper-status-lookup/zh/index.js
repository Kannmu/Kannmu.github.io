import renderResearchPaperStatusLookupHtml from '../../../../research/paper-status-lookup.js';
import renderResearchToolHtml from '../../../../research/tool.js';
export default function renderPagesToolsPaperStatusLookupZhIndexHtml({ page, site } = {}) {
  let research_body;
  research_body = '';
  research_body += `${renderResearchPaperStatusLookupHtml({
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
