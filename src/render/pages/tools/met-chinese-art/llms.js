import renderLifeDataContextTxt from '../../../life-data/context.js';
import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsMetChineseArtLlmsTxt({ page, site } = {}) {
  let snapshot;
  snapshot = site.data?.met_chinese_art;
  return `${renderLifeDataContextTxt(
    {
      page,
      site,
    },
    {
      snapshot: snapshot,
    },
  )}

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'met-chinese-art',
  },
)}
`;
}
