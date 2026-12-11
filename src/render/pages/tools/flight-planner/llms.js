import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsFlightPlannerLlmsTxt({ page, site } = {}) {
  return `# Flight Planner

> A route planner with city and airport-code search and an airport map. Exact matches use the selected airports or city airport groups; the nearby tab uses an alternate airport at either or both ends.

- [English flight planner](https://kannmu.com/tools/flight-planner/)
- [全球机票规划器](https://kannmu.com/tools/flight-planner/zh/)
- [Airport data JSON](https://kannmu.com/tools/flight-planner/airports.json)
- [OurAirports public-domain input](https://ourairports.com/data/)
- [Natural Earth map data](https://www.naturalearthdata.com/)

## Dataset schema

The \`airports\` array contains rows \`[IATA, name, municipality, latitude, longitude, ISO country or territory, tier]\`. Coordinates are decimal degrees; tiers \`1\`, \`2\`, and \`3\` are small, medium, and large airports. The snapshot includes 4,008 airports marked as providing scheduled service.

## Route matching

An exact airport selection means one IATA code. An exact city selection includes the airports assigned to that city. Nearby candidates use a 100, 200, or 350 km straight-line radius around each selection. Up to eight airports per side are considered, with preference for larger airports. Exact pairs are excluded from the nearby list. Flight searches open directly in the visitor's browser; entered fare totals are ranked independently in each group and kept in browser storage.

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'flight-planner',
  },
)}
`;
}
