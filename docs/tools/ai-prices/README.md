# AI 订阅比价

[英文页](https://kannmu.com/tools/ai-prices/)和[简中页](https://kannmu.com/tools/ai-prices/zh/)共用 [Astro 价格表](../../../src/render/ai-prices.js)、[样式](../../../public/tools/ai-prices/style.css)和[交互模块](../../../public/tools/ai-prices/app.js)。关闭 JavaScript 后仍可读取默认排行。页面用同一份公开快照生成价格表和价格历史。

## 查看地区报价

先选服务、档位和平台，再选账期。比如要看同一款订阅的官网月费，可以在「账期」选「按月」，再用「换算币种」统一币种。如果商店没有注明账期，可以在「账期」里选「商店标价」，查看原币金额。想核对报价时，点那一行的「来源」链接。

## 维护和检查

采集口径、刷新与离线校验命令见[价格采集器指南](../../../scripts/tools/ai-prices/README.md)。修改样式或交互模块后，在仓库根目录运行 `python -B scripts/site/release/asset-versions.py --write`；构建站点并运行 `python -B scripts/site/shell/site-chrome-smoke.py <local-site-origin> --channel chromium`。检查两种语言在 320px 和桌面视口的 UTC 核验时间、价格表横向范围及来源链接名称。
