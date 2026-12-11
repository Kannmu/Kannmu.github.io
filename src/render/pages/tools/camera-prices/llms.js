import renderToolQueryContextTxt from '../../../tool-query-context.js';
import { entriesOf, sizeOf } from '../../../../lib/format.js';
export default function renderPagesToolsCameraPricesLlmsTxt({ page, site } = {}) {
  let data, model_count, models;
  data = site.data?.camera_market;
  models = (site.data?.camera_models?.brands ?? []).map((item) => item?.models);
  model_count = 0;
  const items1 = entriesOf(models);
  for (const group of items1) {
    model_count = Number(model_count ?? 0) + Number(sizeOf(group) ?? 0);
  }
  return `# Used Camera Prices

> A ${model_count ?? ''}-model catalog, dated used-price statistics and the 2024 Xianyu archive.

## Data

- [Price data (JSON)](${new URL('/tools/camera-prices/market.json', site.url).href}): schema 1. \`models[model_id][market]\` holds observations ordered by snapshot date. \`low\` and \`high\` are the 25th and 75th percentiles; \`count\` is the sample size. Published rows include item \`scope\`, \`source\`, and \`date\`, with optional \`median\`, \`start\`, and \`end\` fields.
- [Model catalog (JSON)](${new URL('/tools/camera-prices/catalog.json', site.url).href}): English and Chinese brand names, model IDs, generations, aliases and types.
- [English price tool](${new URL('/tools/camera-prices/', site.url).href}) · [简体中文](${new URL('/tools/camera-prices/zh/', site.url).href}).

## Markets

- \`us-sold\`: Reported eBay US sold prices in USD. Cite the marketplace, source, date, scope and count with each figure.
- \`cn-sold\` / \`cn-ask\`: Xianyu sold and asking prices in CNY, respectively. Current feed status: \`${data?.sources?.xianyu?.status ?? ''}\`.
- \`archive.series\`: Original Xianyu asking-price trimmed means in CNY, in stored order. Archive saved ${data?.archive?.asOf ?? ''}.


## Provenance

- [Sold data by SoldComps.io](https://www.soldcomps.io): selected modern digital and action cameras, under [its attribution terms](https://www.soldcomps.io/terms).
- [Tech Afterlife Retro Tech Price Index](https://techafterlife.com/price-index/): vintage digital compacts, CC BY 4.0.
- [lastroll Used Price Index](https://lastroll.co/prices/): used film cameras, CC BY 4.0. Publishes a price range without a transaction median.
- [2024 Xianyu archive](${new URL('/Data/Data.json', site.url).href}) · [Official Xianyu service-partner documentation](https://open.goofish.com/doc/development/dev/server.html).

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'camera-prices',
  },
)}
`;
}
