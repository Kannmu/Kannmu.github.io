import renderLifeDataContextTxt from '../../../life-data/context.js';
import renderToolQueryContextTxt from '../../../tool-query-context.js';
import { entriesOf } from '../../../../lib/format.js';
export default function renderPagesToolsRmbTripFxLlmsTxt({ page, site } = {}) {
  let snapshot;
  let output = '';
  snapshot = site.data?.rmb_trip_fx;
  output += `${renderLifeDataContextTxt(
    {
      page,
      site,
    },
    {
      snapshot: snapshot,
    },
  )}

## Windows and examples

`;
  const items1 = entriesOf(snapshot?.windows);
  for (const window of items1) {
    output += `- ${window?.[0] ?? ''} calendar days: ${window?.[1]?.start ?? ''} to ${window?.[1]?.end ?? ''} inclusive; ${window?.[1]?.observation_count ?? ''} ECB observations.
`;
  }
  output += `
`;
  const items2 = entriesOf(snapshot?.currencies);
  for (const row of items2) {
    output += `${
      row?.code === 'JPY' || row?.code === 'USD'
        ? `- ${row?.sample?.meal?.local ?? ''} ${row?.code ?? ''} = ${row?.sample?.meal?.cny ?? ''} CNY for the meal example. ${row?.sample?.hotel?.local ?? ''} ${row?.code ?? ''} = ${row?.sample?.hotel?.cny ?? ''} CNY for the hotel-night example, at the ${snapshot?.as_of ?? ''} reference rate.
`
        : ''
    }`;
  }
  output += `
- [ECB reuse terms](${snapshot?.license_url ?? ''})

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'rmb-trip-fx',
  },
)}
`;
  return output;
}
