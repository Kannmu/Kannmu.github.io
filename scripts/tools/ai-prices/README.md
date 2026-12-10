# AI 订阅比价

[英文页](../../../public/tools/ai-prices/index.html)和[简中页](../../../public/tools/ai-prices/zh/index.html)共用站点工具布局。Astro 用同一份[价格快照](../../../src/data/site/ai_prices.json)渲染默认排行、各档位参考价和[公开 JSON](../../../public/tools/ai-prices/data.json)。发布不需要常驻后端、API 密钥或登录。

## 自动刷新

[共享 GitHub Actions](../../../.github/workflows/refresh-tool-data.yml)每 6 小时检查公开来源；每天第一轮同时处理 AI 基准和相机行情。报价、汇率或核验状态有变化时发布，无变化时保留每日一次快照。成功的工具快照合为一次提交，再请求一次 GitHub Pages 构建。工作流合入默认分支后计划生效，需要仓库允许 Actions 运行、工作流令牌写入默认分支及调用 Pages 构建 API。GitHub 的定时任务可能延迟。网络、地区回退或结构变化导致某条报价无法核验时，保留上一条并移出排行；全部来源失败时不覆盖快照。页面超过 3 天未核验的报价也不再排名。

## 本地校验

```sh
npm ci --prefix scripts/tools/ai-prices --ignore-scripts
node --test scripts/tools/ai-prices/prices.test.mjs
node scripts/tools/ai-prices/refresh.mjs --check
node scripts/tools/ai-prices/refresh.mjs --dry-run
```

去掉 `--dry-run` 才会写入新快照。Node 22.21+ / 24 可在 `HTTPS_PROXY` 已设置时用 `node --use-env-proxy` 运行。来源更换页面结构或发布新档位时，更新[来源清单](catalog.mjs)和[解析器](adapters.mjs)，再检查真实采集。新增的可信历史资料需要提供官方链接与日期；不回填估算价格。

## 比较口径

- Google Gemini：目标页面、页面的地区旗标和币种要一致；同一 Ultra 卡片以明确标注的 5×、20× 原价为准，而不是「起价」。
- Claude：官网帮助中心/定价页与 Apple 各区 iOS 独立采集。Claude Pro 的公开帮助页确认美国月费；英国发布价仅保留为历史公告。
- ChatGPT：追踪 Go、Plus 和 Pro 个人档位。公开 USD 价是参考价，不归为某国；App Store 商品账期未标注时只展示原币，不参与换算、排序或排名。原有 `codex-*` 计划 ID 保留，兼容已经分享的链接和数据接口。
- 平台按钮显示当前档位各平台已核验的地区数，按地区去重、不计美元参考价。从服务按钮进入时默认打开地区覆盖较多的平台；分享链接保留平台，未注明平台的旧链接仍打开官网。
- 仅比较同档位、同平台、同账期且有近期汇率的地区。所有 ISO 国家/地区可搜索；实际结账价和数据边界见[数据限制说明](../../../docs/limitations.txt)。
