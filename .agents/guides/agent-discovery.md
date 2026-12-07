# Agent 发现、SEO/GEO 与公开接口

## 索引与传播

- **索引与爬虫优化：** 每个页面开发时，需要考虑网页索引的方便性，尽可能提高每个网站的索引效果能力、SEO 与 GEO 优化，以及一些爬虫或 fetch 工具的获取优化。
- **主动拥抱 AI：** 给人类看精美交互页，同时暴露 `/llms.txt` 和结构化 JSON 接口提升 AI 搜索引用率（GEO）。机器资源、WebMCP 和爬虫策略的具体契约见[双受众原则](dual-audience.md)。
- **传播与复用优化：** 尽可能优化我的每个网页，使其被展示给更多人，并更容易让各种人重复使用或扩大影响力。

## 谷歌 AdSense 接入

- 我的项目需要在尽可能多合适的地方涉及谷歌 AdSense 广告的展示。
- 每个 Tools 网页都尽量接入谷歌 AdSense。但是最不影响使用，不影响体验的方式引入。

## 发布验证

针对涉及 Agent 发现和网站索引的改动，运行站点发现与站点检查：

- `node --test scripts/site/discovery/agent-discovery.test.mjs`
- `python -B scripts/site/release/check-site.py <构建目录>`

根据改动范围也运行相关 SEO/GEO、工具目录或 WebMCP 测试。`agent-discovery` 测试需要构建目录时，设置 `AGENT_DISCOVERY_SITE_DIR` 指向该目录。未构建或未运行的检查应在交付说明中列为未验证项。
