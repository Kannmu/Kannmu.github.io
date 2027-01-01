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

## Dates outside the monthly samples

* To open a daily calculation, set \`city\` to a city ID from \`cities\` and \`date\` to a valid \`YYYY-MM-DD\` on either language page. The form accepts ${snapshot?.calculation?.civil_date_range?.[0] ?? ''} through ${snapshot?.calculation?.civil_date_range?.[1] ?? ''}, inclusive.
* The browser calculates the daily results with SunCalc ${snapshot?.calculation?.version ?? ''}. The calculation uses the selected city’s fixed point and a level, clear horizon. It has no input for camera coordinates or local obstructions.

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
