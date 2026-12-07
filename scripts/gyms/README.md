# Gyms 开发与发布

Gyms 是站点一级栏目。双语目录为 `/gyms/`、`/zh/gyms/`，机器目录为 `/gyms/catalog.json`；Jekyll 发布根目录为 `docs/`。目录复用站点配色、搜索、语言导航及可键盘访问的卡片。新增通用功能前先查[站点复用库](../../.agents/guides/reuse-library.md)。

## 目录封面（必需）

每个公开 Gym 都必须在 Gyms 目录中带有该环境的实际画面或真实界面封面。Gym Agent 在环境与页面实现期间同时产出封面和双语 alt，不允许用虚构跑分或隐藏真值装饰封面。

- 文件放在 `docs/img/catalog/gyms/<id>.webp`，输出 960 × 540、16:9 WebP，单张不超过 110 KiB；优先截取真实环境的视角、可交互任务或公开榜单/规则界面，避免站点导航、测试夹具真值、模型隐私或鉴权结果。
- 把 `docs/_data/directory_covers.json` 的 `gyms.<id>` 中英文 alt 写成画面摘要。如果真实 3D 场景无法运行，只呈现已发布的真实 Gym 界面并如实说明可见状态；不要画出不存在的场景。
- 统一复用共享 `tool-card.html` 与 `directory.css`，卡片在宽屏突出一张 Gym 封面，在窄屏自然堆叠；不要在 Gym 内另造目录卡片模板。
- 发布前运行 `python -B scripts/site/catalog/check-covers.py`、Gyms 浏览器冒烟测试、Jekyll 构建和 `check-site.py`。

## 增加一个环境

1. 在 [清单](../../docs/_data/gyms.yml) 登记稳定 `id`、分组、UTC `updated_at`、双语文案、检索词和 `machine.context/data`。首页、搜索、目录与根 Agent 索引读取该清单。
2. 在 `docs/gyms/<id>/` 提供英文 `index.html`、中文 `zh/index.html`，共用 `translation_key`、`gym_id` 与 `layout: gym`。同一物理、任务及判分实现供人类、全局 API 和 WebMCP 使用。将不依赖 Jekyll 的静态自动化入口放在同一目录，不联网加载纹理或训练依赖。
3. 发布 `llms.txt`、唯一 `spec/schema.json` 与可复现测试，明确字段单位、种子表示、指标分母、可见性和错误语义。禁止把墙钟或 `Math.random()` 当成生成或裁判输入。将模型可见 observation 和训练者 telemetry 分开；在外部 harness 限制盲测策略权限，不把浏览器内源码当成权限隔离。

## WFC-Spatial

- 静态启动：仓库根执行 `python -m http.server 8000 --bind 127.0.0.1 --directory docs`。人类打开 `/gyms/wfc-spatial/`，脚本打开 `/gyms/wfc-spatial/runner.html`。点击视口漫游，`?inspect=1` 打开训练诊断。[快速上手](../../docs/gyms/wfc-spatial/README.md)、[协议](../../docs/gyms/wfc-spatial/llms.txt)。
- 部署不打包应用：Jekyll 的英、中、runner 三个入口复用静态文档；构建时用原生 import map 为完整模块图（含动态导入）绑定同一内容指纹，中文页面复用的英文 DOM 也携带该指纹。修改模块或入口后运行 `python -B scripts/site/release/asset-versions.py --write`。在构建目录运行 `python -B scripts/gyms/wfc-spatial/cache_upgrade.py <构建目录>` 验证旧浏览器缓存升级。`jekyll build --source docs --destination <临时目录> --disable-disk-cache`；`python scripts/site/preview/serve-site.py <临时目录>` 可预览。无 WebGL2 不伪造图像；`sensors: []` 仍能运行物理、任务及判分。
- 回归：`node --test scripts/gyms/wfc-spatial/*.test.mjs`；`python -B scripts/gyms/wfc-spatial/smoke.py <已构建站点 URL>`。全站另跑 `node --test scripts/site/discovery/agent-discovery.test.mjs`（`AGENT_DISCOVERY_SITE_DIR` 指向构建产物）及 `python -B scripts/site/release/check-site.py <构建目录>`。发布采用[隔离工作树与互斥锁](../../.agents/guides/git-workflow.md)。
- 发布检查：sitemap 含双语页面，根 Agent 索引、站内搜索、目录 JSON 与页面 alternate 指向同一协议。站点搜索 JSON 不等于外部爬虫已收录。
