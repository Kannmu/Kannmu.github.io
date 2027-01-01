import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsFlightPlannerLlmsTxt({ page, site } = {}) {
  return `# Flight Planner

> Find airport pairs by entering a city or IATA code, or by selecting an airport on the map. The planner uses an airport snapshot and opens Skyscanner for current flights and fares.

- [English flight planner](https://kannmu.com/tools/flight-planner/)
- [全球机票规划器](https://kannmu.com/tools/flight-planner/zh/)
- [Airport data JSON](https://kannmu.com/tools/flight-planner/airports.json)
- [OurAirports public-domain input](https://ourairports.com/data/)
- [Natural Earth map data](https://www.naturalearthdata.com/)

## Dataset schema

The \`airports\` array contains rows \`[IATA, name, municipality, latitude, longitude, ISO country or territory, tier]\`. Coordinates are decimal degrees; tiers \`1\`, \`2\`, and \`3\` are small, medium, and large airports. The snapshot includes 4,008 airports marked as providing scheduled service.

## Route matching

An airport selection matches one IATA code. A city selection matches the airports assigned to the city. Use a radius of 0 for exact matches alone, or use 100, 200, or 350 km to consider alternatives within that distance in a straight line. The planner considers up to eight airports per side, keeps exact airports first, and favors larger airports when choosing alternatives. The nearby list uses an alternative at one end or both and excludes exact pairs.

Fare links open Skyscanner in the browser. The planner keeps manually entered itinerary totals in this browser without fetching live fares. It stores totals separately by airport pair, travel dates, adult count, recording currency, and direct flight preference. Each group sorts its saved totals from lowest to highest.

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
