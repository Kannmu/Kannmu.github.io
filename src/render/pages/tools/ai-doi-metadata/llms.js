import renderAiRadarCitationTxt from '../../../ai-radar-citation.js';
import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsAiDoiMetadataLlmsTxt({ page, site } = {}) {
  return `${renderAiRadarCitationTxt({
    page,
    site,
  })}

## Read a coverage value

Each row uses the number of Crossref journal-article DOIs with a 2024 publication date for that ISSN as its denominator. The chart adds up the qualifying DOI counts across the selected journals and divides each count by the combined number of DOIs.

The ROR measure reads structured identifiers in the authors’ \`affiliation\` entries, under \`id\`. A value of 0% means none of the sampled records has a recognized ROR identifier in those entries. To check for affiliation names, open the row’s Crossref query or consult the papers.

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'ai-doi-metadata',
  },
)}
`;
}
