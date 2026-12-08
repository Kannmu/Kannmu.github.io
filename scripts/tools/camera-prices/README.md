# Used Camera Prices

English is the default at [/tools/camera-prices/](https://kannmu.com/tools/camera-prices/). The [Chinese version](https://kannmu.com/tools/camera-prices/zh/) has its own canonical URL. Both share the [tool layout](../../../docs/_layouts/standalone-tool.html), the [catalog](../../../docs/_data/camera_models.json), and a [validated aggregate file](../../../docs/_data/camera_market.json). Jekyll renders the first results even without JavaScript and publishes the [price JSON](https://kannmu.com/tools/camera-prices/market.json), [catalog JSON](https://kannmu.com/tools/camera-prices/catalog.json), and [citation guide](https://kannmu.com/tools/camera-prices/llms.txt).

## Automatic refresh

The [bundled refresh workflow](../../../.github/workflows/refresh-tool-data.yml) checks daily at **13:41 China time**; the [camera-price workflow](../../../.github/workflows/camera-prices.yml) can also be run manually. The jobs validate feeds, merge unique model/market/source/date observations, and push only changed aggregates. They then request a branch-based Pages rebuild using the repository's built-in `GITHUB_TOKEN`, matching [the academic sync](../../../.github/workflows/sync-academic.yml). The public feeds need no sign-in, subscription, or repository secret. This runs after the workflow is on the default branch with Actions and branch-based Pages enabled; repository rules must permit the bot's data commits.

- [SoldComps.io](https://www.soldcomps.io/comps): reported eBay US sold prices for selected models. The tool publishes only aggregates with the required “Sold data by SoldComps.io” attribution, not raw listings. Some accepted offers can retain the original list price.
- [Tech Afterlife Retro Tech Price Index](https://techafterlife.com/price-index/): used digital compact sales aggregates, CC BY 4.0.
- [lastroll Used Price Index](https://lastroll.co/prices/): working film cameras, CC BY 4.0. The midpoint of its range is not a sale median and is not published here as one.
- [Kannmu's original Xianyu dataset](../../../docs/Data/Data.json): CNY trimmed means of asking prices. The last archive revision was [October 5, 2024](https://github.com/Kannmu/Kannmu.github.io/commit/3c037e0); individual observation dates are unknown. Never used to judge a current offer.

Source dates and collection windows are stored separately. Missing or invalid snapshots preserve the previous data. The benchmark uses P25/P75 (the middle half) for recent comparable samples of at least 20. Freshness is measured from the sale-window end: 45 days for SoldComps.io, 110 for quarterly sources, and 14 for Xianyu. See [data notes](../../../docs/limitations.txt).

## Xianyu China

There is no configured current Xianyu feed. [Xianyu's service-partner documentation](https://open.goofish.com/doc/development/dev/server.html) describes seller/partner authorization and approved hosting for order access; it is not an open market-wide sold-price API. The site links to Xianyu for manual viewing. It does not use login cookies, bypass anti-bot protections, or republish individual orders.

An authorized provider that explicitly permits redistribution can publish aggregate JSON over HTTPS. Set repository variable `XIANYU_CAMERA_FEED_URL` and, if the endpoint requires Bearer authentication, secret `XIANYU_CAMERA_FEED_TOKEN`. The URL is fetched only by Actions; it is not shipped to the browser. An example schema (illustrative numbers, never seeded into site data):

```json
{
  "schema": 1,
  "market": "xianyu-cn",
  "currency": "CNY",
  "observations": [{
    "model": "ricoh-gr-iii",
    "kind": "sold",
    "date": "2026-11-29",
    "start": "2026-11-22",
    "end": "2026-11-28",
    "p25": 5300,
    "median": 5600,
    "p75": 5900,
    "count": 28,
    "scope": "fixed"
  }]
}
```

Use `ask` for live asking samples and `sold` only for completed transactions. Use catalog IDs and document like-for-like scopes. Supported scopes: `fixed`, `body`, `used`, `mixed`, `variant`, `lens50`, `lens90-127`, and `lens105`. No personal data should be sent. GitHub Actions cannot provide Xianyu authorization by itself.

## Local checks

```sh
python scripts/tools/camera-prices/update.py --check
python -m unittest discover -s scripts/tools/camera-prices -p 'test_*.py'
node --test scripts/tools/camera-prices/logic.test.mjs
node scripts/tools/cli.mjs check
```

`python scripts/tools/camera-prices/update.py` fetches and refreshes data locally without deploying. To also exercise the built pages with Playwright, point `python scripts/tools/camera-prices/smoke.py` at the local Jekyll preview URL.

## 中文说明

默认数据源不需密钥。工作流每天北京时间 10:43 检查三个公开来源，有新快照才提交并请求 Pages 重建。闲鱼旧档案是挂牌价，没保存逐条日期，不参与当前报价判断。接入闲鱼当前挂牌或成交需要可再发布的授权聚合数据；没有授权时页面会明确显示无数据，不用海外成交价冒充闲鱼价格。
