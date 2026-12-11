# AI 订阅比价

[英文页](https://kannmu.com/tools/ai-prices/)和[简中页](https://kannmu.com/tools/ai-prices/zh/)共用 [Astro 价格表](../../../src/render/ai-prices.js)、[样式](../../../public/tools/ai-prices/style.css)和[交互模块](../../../public/tools/ai-prices/app.js)。默认排行在禁用 JavaScript 时仍可读取，筛选和价格历史由同一发布快照驱动。

采集口径、刷新与离线校验命令见[价格采集器指南](../../../scripts/tools/ai-prices/README.md)。修改样式或交互模块后，在仓库根目录运行 `python -B scripts/site/release/asset-versions.py --write`；构建站点并运行 `python -B scripts/site/shell/site-chrome-smoke.py <local-site-origin> --channel chromium`。检查两种语言在 320px 和桌面视口的 UTC 核验时间、价格表横向范围及来源链接名称。
