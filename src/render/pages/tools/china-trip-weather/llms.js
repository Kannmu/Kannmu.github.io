import renderLifeDataContextTxt from '../../../life-data/context.js';
import renderToolQueryContextTxt from '../../../tool-query-context.js';
import { entriesOf, sizeOf } from '../../../../lib/format.js';
export default function renderPagesToolsChinaTripWeatherLlmsTxt({ page, site } = {}) {
  let city, row, snapshot;
  let output = '';
  snapshot = site.data?.china_trip_weather;
  output += `${renderLifeDataContextTxt(
    {
      page,
      site,
    },
    {
      snapshot: snapshot,
    },
  )}

## Coverage and citation

- Sample: ${snapshot?.coverage_start ?? ''} through ${snapshot?.coverage_end ?? ''}; ${sizeOf(snapshot?.cities) ?? ''} cities. The snapshot reference date is the sample end.
- Data: ${snapshot?.upstream?.project ?? ''}. ${snapshot?.upstream?.service ?? ''} ${snapshot?.upstream?.version ?? ''}, accessed ${snapshot?.upstream?.retrieved_on ?? ''}. Daily gridded inputs have been aggregated to monthly figures; source release lists CC BY 4.0.

## July example

`;
  const items1 = entriesOf(snapshot?.default_comparison?.cities);
  for (const id of items1) {
    city = (snapshot?.cities ?? []).filter((item) => item?.id === id)?.[0];
    row = (city?.months ?? []).filter((item) => item?.month === snapshot?.default_comparison?.month)?.[0];
    output += `- ${city?.name_en ?? ''} (${city?.name_zh ?? ''}): ${row?.high_c ?? ''} °C typical high, ${row?.low_c ?? ''} °C typical low, ${row?.rain_days ?? ''} rainy days per month. [Original daily API query](<${city?.api_url ?? ''}>).
`;
  }
  output += `

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'china-trip-weather',
  },
)}
`;
  return output;
}
