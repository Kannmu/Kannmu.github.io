import renderAiRadarCitationTxt from '../../../ai-radar-citation.js';
import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsAiModalityMapLlmsTxt({ page, site } = {}) {
  return `${renderAiRadarCitationTxt({
    page,
    site,
  })}

## Reading the route table

Filter inputs and outputs separately. The chart counts routes once for each output type they declare in the full snapshot. Use the filtered table’s row count for the number of matching routes. The catalog can list \`tools\`, \`structured_outputs\` and \`response_format\` for each route. \`not_listed\` means the catalog lists no parameter for that field. This tool sends no inference requests.

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'ai-modality-map',
  },
)}
`;
}
