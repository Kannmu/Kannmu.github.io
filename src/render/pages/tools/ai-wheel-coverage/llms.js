import renderAiRadarCitationTxt from '../../../ai-radar-citation.js';
import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsAiWheelCoverageLlmsTxt({ page, site } = {}) {
  return `${renderAiRadarCitationTxt({
    page,
    site,
  })}

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'ai-wheel-coverage',
  },
)}
`;
}
