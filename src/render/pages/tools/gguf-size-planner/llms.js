import renderAiRadarCitationTxt from '../../../ai-radar-citation.js';
import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsGgufSizePlannerLlmsTxt({ page, site } = {}) {
  return `${renderAiRadarCitationTxt({
    page,
    site,
  })}

## Check disk space for a download

Find the row for the repository and variant you want. Use \`total_bytes\` for the whole download, \`files\` to check the file count, and \`largest_shard_bytes\` for the size of the largest file. Get the full set from the revision listed in that row. If your loader also needs a vision projector, include the bytes from its separate row. Check runtime memory separately in your loader's documentation.

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'gguf-size-planner',
  },
)}
`;
}
