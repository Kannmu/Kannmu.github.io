# Gyms 开发与发布

Gyms 是站点一级栏目。双语目录为 `/gyms/`、`/zh/gyms/`，机器目录为 `/gyms/catalog.json`；Astro 构建产物位于 `dist/`。目录复用站点配色、搜索、语言导航及可键盘访问的卡片。新增通用功能前先查[站点复用库](../../.agents/guides/reuse-library.md)。

## 目录图例（必需）

遵循[共享目录图例规范](../../.agents/guides/design-and-content.md#工具游戏训练场和文章目录图例)。展示任务或空间关系，不放隐私、测试真值或模型成绩。

- 按[卡片封面制作与验收](../site/catalog/README.md)复用 `catalog-art`（如 `atrium` 的空间关系和目标），在 `src/data/site/directory_illustrations.json` 为 `gyms.<id>` 登记一个独立的 WebP 预览或 SVG 键。WebP 必须有生成配方，专项 README 记录来源和复现方法。
- 复用 `CatalogCard.astro`、`CatalogIllustration.astro` 和 `public/css/catalog-directory.css`，不复制外壳或另写图例样式。
- 发布前运行 `npm run check:covers`、Gym 浏览器冒烟测试、Astro 构建和 `check-site.py`。

## 增加一个环境

1. 在 [清单](../../src/data/site/gyms.yml) 登记稳定 `id`、分组、UTC `updated_at`、双语文案、检索词和 `machine.context/data`。首页、搜索、目录与根 Agent 索引读取该清单。
2. 在 `public/gyms/<id>/` 提供英文 `index.html`、中文 `zh/index.html`，共用 `translation_key`、`gym_id` 与 `layout: gym`。同一物理、任务及判分实现供人类、全局 API 和 WebMCP 使用。将不依赖 Astro 的静态自动化入口放在同一目录，不联网加载纹理或训练依赖。
3. 发布 `llms.txt`、唯一 `spec/schema.json` 与可复现测试，明确字段单位、种子表示、指标分母、可见性和错误语义。禁止把墙钟或 `Math.random()` 当成生成或裁判输入。将模型可见 observation 和训练者 telemetry 分开；在外部 harness 限制盲测策略权限，不把浏览器内源码当成权限隔离。

## WFC-Spatial

- 静态启动：仓库根执行 `python -m http.server 8000 --bind 127.0.0.1 --directory dist`。人类打开 `/gyms/wfc-spatial/`，脚本打开 `/gyms/wfc-spatial/runner.html`。点击视口漫游，`?inspect=1` 打开训练诊断。[快速上手](../../docs/gyms/wfc-spatial/README.md)、[协议](../../public/gyms/wfc-spatial/llms.txt)。
- 部署不打包应用：Astro 的英、中、runner 三个入口复用静态文档；构建时用原生 import map 为完整模块图（含动态导入）绑定同一内容指纹，英文和中文 HTML 从同一份模板生成，不必再请求另一种语言的页面。修改模块或入口后运行 `python -B scripts/site/release/asset-versions.py --write`。在构建目录运行 `python -B scripts/gyms/wfc-spatial/cache_upgrade.py <构建目录>` 验证旧浏览器缓存升级。`npm run build`；`python scripts/site/preview/serve-site.py <临时目录>` 可预览。无 WebGL2 不伪造图像；`sensors: []` 仍能运行物理、任务及判分。
- 回归：`node --test scripts/gyms/wfc-spatial/*.test.mjs`；`python -B scripts/gyms/wfc-spatial/smoke.py <已构建站点 URL>`。全站另跑 `node --test scripts/site/discovery/agent-discovery.test.mjs`（`AGENT_DISCOVERY_SITE_DIR` 指向构建产物）及 `python -B scripts/site/release/check-site.py <构建目录>`。发布采用[隔离工作树与互斥锁](../../.agents/guides/git-workflow.md)。
- 发布检查：sitemap 含双语页面，根 Agent 索引、站内搜索、目录 JSON 与页面 alternate 指向同一协议。站点搜索 JSON 不等于外部爬虫已收录。
