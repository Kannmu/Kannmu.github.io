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

* The sample covers ${snapshot?.coverage_start ?? ''} through ${snapshot?.coverage_end ?? ''} for ${sizeOf(snapshot?.cities) ?? ''} cities. The snapshot reference date is the last day included in the sample.
* To cite the data, use ${snapshot?.upstream?.project ?? ''}. The daily grid values come from ${snapshot?.upstream?.service ?? ''} ${snapshot?.upstream?.version ?? ''}, accessed ${snapshot?.upstream?.retrieved_on ?? ''}. The tool combines them into monthly averages. The source release lists CC BY 4.0.

## July example

`;
  const items1 = entriesOf(snapshot?.default_comparison?.cities);
  for (const id of items1) {
    city = (snapshot?.cities ?? []).filter((item) => item?.id === id)?.[0];
    row = (city?.months ?? []).filter((item) => item?.month === snapshot?.default_comparison?.month)?.[0];
    output += `* ${city?.name_en ?? ''} (${city?.name_zh ?? ''}): average daily high ${row?.high_c ?? ''} °C, average daily low ${row?.low_c ?? ''} °C, and ${row?.rain_days ?? ''} days with at least 1 mm of precipitation in an average July. [Original daily API query](<${city?.api_url ?? ''}>).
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
