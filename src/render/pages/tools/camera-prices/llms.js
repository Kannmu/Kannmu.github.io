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

> Look up used camera prices in a catalog of ${model_count ?? ''} models. Choose a market to read dated price samples or the 2024 Xianyu archive.

## Data

* [Price data (JSON)](${new URL('/tools/camera-prices/market.json', site.url).href}): schema 1. Read \`models[model_id][market]\` for observations in snapshot date order. \`low\` and \`high\` are the 25th and 75th percentiles. \`count\` is the sample size. Each published row includes the item \`scope\`, \`source\`, and \`date\`. The row may also include \`median\` and the \`start\` and \`end\` dates of the sampling window.
* [Model catalog (JSON)](${new URL('/tools/camera-prices/catalog.json', site.url).href}) lists model IDs, generations, aliases, and types, as well as brand names in English and Chinese.
* [English price tool](${new URL('/tools/camera-prices/', site.url).href}) and [简体中文](${new URL('/tools/camera-prices/zh/', site.url).href}).

## Markets

* \`us-sold\` contains reported eBay US sale prices in USD. Cite the marketplace, source, date, item scope, and sample count with each figure.
* \`cn-sold\` contains Xianyu sale prices, and \`cn-ask\` contains Xianyu asking prices. Both use CNY. Current feed status: \`${data?.sources?.xianyu?.status ?? ''}\`.
* \`archive.series\` contains trimmed means of Xianyu asking prices in CNY. Values follow the stored sample order, and individual sample dates are unknown. The archive was last saved on ${data?.archive?.asOf ?? ''}.

## Check the sample before comparing prices

The quote check uses the middle 50% of a recent sample with at least 20 observations and a comparable item scope. It leaves out samples with mixed variants or kits and the Xianyu archive. To judge how recent a sample is, use the sampling window end when available. The snapshot date identifies the published observation.

## Provenance

* [Sold data by SoldComps.io](https://www.soldcomps.io) covers selected modern digital and action cameras. See [its attribution terms](https://www.soldcomps.io/terms).
* The [Tech Afterlife Retro Tech Price Index](https://techafterlife.com/price-index/) covers vintage digital compacts under CC BY 4.0.
* The [lastroll Used Price Index](https://lastroll.co/prices/) covers used film cameras under CC BY 4.0. It publishes a price range without a transaction median.
* See the [2024 Xianyu archive](${new URL('/Data/Data.json', site.url).href}) and the [official Xianyu service-partner documentation](https://open.goofish.com/doc/development/dev/server.html).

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
