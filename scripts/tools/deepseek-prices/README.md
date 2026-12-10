# DeepSeek V4.1 Flash 1017 prices

The snapshot combines public model catalogs, rate cards, and subscription guides. The request ID or a provider's current model evidence must identify 1017. No provider API key is needed.

| Provider | Checkpoint and pricing source |
| --- | --- |
| DeepSeek API | [USD pricing](https://api-docs.deepseek.com/quick_start/pricing/) and [CNY pricing](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/) model/version columns and peak/off-peak rows |
| OpenRouter | [Live endpoints](https://openrouter.ai/api/v1/models/deepseek/deepseek-v4.1-flash-1017/endpoints) and [batch endpoints](https://openrouter.ai/api/v1/models/deepseek/deepseek-v4.1-flash-1017:batch/endpoints), one complete price tuple per active route |
| ZenMux | [Model catalog](https://zenmux.ai/api/v1/models) and [published prices by provider](https://zenmux.ai/deepseek/deepseek-v4.1-flash), with both sources checked for the release |
| OpenCode Go | [Canonical model ID and allowances](https://opencode.ai/inference/go/v1/models), [plan prices](https://opencode.ai/console/go), and [seat minimum](https://opencode.ai/docs/console/go/) |
| OpenDesign Go | [Checkpoint and credit rules](https://open-design.ai/model-credits/#allowances), [request model](https://go.open-design.ai/models/deepseek-v4-1-flash/) and [plan prices](https://open-design.ai/pricing/) |
| DeepInfra | [Exact model rate card](https://deepinfra.com/deepseek-ai/DeepSeek-V4.1-Flash-1017) and [model-list JSON](https://api.deepinfra.com/models/list) |
| Cloudflare Workers AI | [Exact request ID, unit prices, and paid access](https://developers.cloudflare.com/workers-ai/models/deepseek-v4.1-flash-1017/) |
| Together AI | [Serverless model prices](https://docs.together.ai/docs/serverless/models) and [exact model page](https://www.together.ai/models/deepseek-v4-1-flash-1017) |
| Fireworks AI | [Serverless rate card](https://docs.fireworks.ai/serverless/pricing), with a versioned model ID |
| Sail Research | [Native inference rates](https://docs.sailresearch.com/inference-pricing) |
| Alibaba Cloud | [Singapore Token Plan models and monthly prices](https://www.alibabacloud.com/help/en/model-studio/token-plan-personal-overview) |
| Tencent Cloud | [General Token Plan models and monthly prices](https://cloud.tencent.com/document/product/1823/130060) |
| Huawei Cloud | [MaaS Token Plan rate card](https://support.huaweicloud.com/price-maas/price-maas-0035.html) |
| Volcengine | [1017 announcement on the Ark Agent Plan page](https://www.volcengine.com/activity/agentplan), [tier access and monthly fees](https://docs.volcengine.com/docs/ark/agent-plan-personal-plan-overview?lang=zh), and [intro offer](https://docs.volcengine.com/docs/ark/agent-plan-personal-universal-promotion?lang=zh) |

Run from the repository root with Node 22 or later:

```sh
npm ci --prefix scripts/tools/deepseek-prices --ignore-scripts
node --test scripts/tools/deepseek-prices/*.test.mjs
node scripts/tools/deepseek-prices/refresh.mjs
node scripts/tools/deepseek-prices/refresh.mjs --check
```

The shared [refresh workflow](../../../.github/workflows/refresh-tool-data.yml) checks at 05:41, 11:41, 17:41 and 23:41 UTC, and also supports manual dispatch. The collector validates and atomically replaces [one snapshot](../../../src/data/site/deepseek_prices.json) only when published content changes. A source that cannot be read is listed without ranked prices; an all-source failure leaves the published snapshot intact. A route that cannot be compared on the published text rates is not ranked. The site publishes [HTML](https://kannmu.com/tools/deepseek-prices/), [JSON](https://kannmu.com/tools/deepseek-prices/data.json) and a [citation guide](https://kannmu.com/tools/deepseek-prices/llms.txt) from that snapshot.

To smoke-test a local Astro build, run `python -B scripts/tools/deepseek-prices/smoke.py http://127.0.0.1:4000` with Playwright and Chromium installed. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to use an existing Chrome or Edge installation.

The page uses the DeepSeek mark from its [official API documentation](https://api-docs.deepseek.com/img/logo-mark-light.svg) to identify the model.
