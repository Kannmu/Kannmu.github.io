import renderAiRadarCitationTxt from '../../../ai-radar-citation.js';
import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsEvaluationDatasetAuditLlmsTxt({ page, site } = {}) {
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
    id: 'evaluation-dataset-audit',
  },
)}
`;
}
