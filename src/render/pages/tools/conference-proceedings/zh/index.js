import renderResearchConferenceProceedingsHtml from '../../../../research/conference-proceedings.js';
import renderResearchToolHtml from '../../../../research/tool.js';
export default function renderPagesToolsConferenceProceedingsZhIndexHtml({ page, site } = {}) {
  let research_body;
  research_body = '';
  research_body += `${renderResearchConferenceProceedingsHtml({
    page,
    site,
  })}`;
  return `
${renderResearchToolHtml(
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
