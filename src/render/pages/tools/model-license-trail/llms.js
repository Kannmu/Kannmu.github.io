import renderAiRadarCitationTxt from '../../../ai-radar-citation.js';
import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsModelLicenseTrailLlmsTxt({ page, site } = {}) {
  return `${renderAiRadarCitationTxt({
    page,
    site,
  })}

## Read a license comparison

Each row pairs a selected derived model with a direct base declared in Hugging Face metadata. \`comparison\` is \`changed-declaration\` when either the license ID or the custom name differs. \`derived_access\` and \`base_access\` describe download access at the time of the snapshot. To check terms for specific files, use the revisions in \`derived_revision\` and \`base_revision\` and consult any license files or card links listed in Sources.

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'model-license-trail',
  },
)}
`;
}
