export default function renderPagesToolsCameraPricesMarketJson({ site } = {}) {
  let data;
  data = site.data?.camera_market;
  return `{
  "schema": ${JSON.stringify(data?.schema ?? null) ?? ''},
  "catalogUrl": ${JSON.stringify(new URL('/tools/camera-prices/catalog.json', site.url).href) ?? ''},
  "citationGuide": ${JSON.stringify(new URL('/tools/camera-prices/llms.txt', site.url).href) ?? ''},
  "archiveUrl": ${JSON.stringify(new URL('/Data/Data.json', site.url).href) ?? ''},
  "markets": {
    "us-sold": { "marketplace": "eBay US", "currency": "USD", "kind": "reported-sold" },
    "cn-sold": { "marketplace": "Xianyu China", "currency": "CNY", "kind": "sold" },
    "cn-ask": { "marketplace": "Xianyu China", "currency": "CNY", "kind": "asking" },
    "cn-archive": { "marketplace": "Xianyu China", "currency": "CNY", "kind": "archived-asking-mean" }
  },
  "sourceInfo": ${JSON.stringify(site.data?.camera_sources ?? null) ?? ''},
  "sources": ${JSON.stringify(data?.sources ?? null) ?? ''},
  "models": ${JSON.stringify(data?.models ?? null) ?? ''},
  "archive": ${JSON.stringify(data?.archive ?? null) ?? ''}
}
`;
}
