import renderLifeDataContextTxt from '../../../life-data/context.js';
import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsChinaPhotoLightLlmsTxt({ page, site } = {}) {
  let snapshot;
  snapshot = site.data?.china_photo_light;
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
    id: 'china-photo-light',
  },
)}
`;
}
