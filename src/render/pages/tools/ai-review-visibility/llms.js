import renderAiRadarCitationTxt from '../../../ai-radar-citation.js';
import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsAiReviewVisibilityLlmsTxt({ page, site } = {}) {
  return `${renderAiRadarCitationTxt({
    page,
    site,
  })}

## Read a conference row

Here, \`rows[].url\` opens the DBLP search for the row's conference and year. A paper can count toward more than one \`domain\`. The \`sampled\` and \`doi_records\` totals apply to the whole conference-year group and repeat on each of its rows. \`doi_records\` counts explicit DOI fields in DBLP. The snapshot reports indexed links and does not check whether reviews are public.

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'ai-review-visibility',
  },
)}
`;
}
