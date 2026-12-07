# Gyms 开发与发布

Gyms 是站点一级栏目，不是 Tool 或 Game 的别名。公开目录为 `/gyms/`、`/zh/gyms/`，机器目录为 `/gyms/catalog.json`。Jekyll 发布根目录为 `docs/`。目录复用工具的配色、搜索、分类、语言导航及可键盘访问的卡片。不要把测试用的真值、轨迹传到第三方。

## 增加一个环境

1. 在 `docs/_data/gyms.yml` 增加稳定的 `id`、已有或新增的 `group/subgroup`、`updated_at`（整秒 UTC）、双语 `copy`、检索词与 `machine.context/data`。首页、双语目录、站内搜索、目录 JSON 与根 `llms.txt` 均从此清单读数据。
2. 在 `docs/gyms/<id>/` 提供英文 `index.html`、中文 `zh/index.html`，共用一个 `translation_key`、`gym_id` 与 `layout: gym`；由共享头部提供返回栏目、主题与语言切换。训练场实验台通过自己的 CSS/JS 工作；布局要求同名 `style.css`、`app.js`。同一业务与判分实现供人类、全局 API 和 WebMCP 使用。将不依赖 Jekyll 的极简静态入口也放在此目录。
3. 发布 `llms.txt` 和 `spec/schema.json`：字段/单位/坐标、版本兼容、固定种子、去重方法、权限与异常、指标分母、数据来源与许可。让 HTML 在没有 JavaScript 时仍可读取方法、排行榜、机器契约与引用。除环境内的合成图像外使用站点共用图标/外壳；默认英文并提供完整简体中文。
4. 版本化生成器、传感器与裁判，禁止联网加载纹理或库。版本清单覆盖规则、几何和 schema 的原始 UTF-8/LF 字节。**发布后不原地修改规则**：新增版本目录、schema、hash 和路由选择，保留旧路由重放。对同一 `config + actions` 回归拓扑、位姿、传感器与评分。绘制与逻辑不要使用墙钟、动画帧或 `Math.random()`。
5. 私有真值只能在终止后打开；测试 RUNNING 时所有观察面和导出接口。浏览器内可读源码不等于沙箱。正式盲测由外部 harness 限定可见工具，独立生成动作；发布前由维护者重演验证，不接受浏览器上传分数。

## WFC-Spatial

- 快速离线测试（无构建）：仓库根执行 `python -m http.server 8000 --bind 127.0.0.1 --directory docs`，打开 `http://localhost:8000/gyms/wfc-spatial/runner.html`。打开 `spec/python-wrapper.py` 查看依赖安装与 JSONL 批测范例；断网集群先镜像 Python/Playwright 及 Chromium 软件包。WebGL2 不可用时应显示错误，不替换成仿造画面。
- 完整 UI：`jekyll build --source docs --destination <临时目录> --disable-disk-cache`，用 `python scripts/site/preview/serve-site.py <临时目录>` 提供正确的 JavaScript MIME，默认端口 4188。访问 `/gyms/wfc-spatial/`。复用相机、buffer/program；批测同页 configure 一次、循环 reset，不创建数百个浏览器上下文。
- 验收：`node --test scripts/gyms/wfc-spatial/*.test.mjs`；`python scripts/gyms/wfc-spatial/smoke.py <已构建站点 URL>`（Python Playwright + Chromium，含 500+ 次真实渲染、堆采样、回放、工具协议、双语表单）。全站运行 `node --test scripts/site/discovery/agent-discovery.test.mjs`（`AGENT_DISCOVERY_SITE_DIR` 指向构建产物），以及 `python -B scripts/site/release/check-site.py <构建目录>`。发布采用仓库的隔离工作树、互斥锁、普通 push 和线上检查。
- 排行榜只由站主维护。在运行前记录题集、预算、渠道、模型原始来源与型号、推理强度和完整提示词。2.0 榜单对六项 0–100 综合分等权平均；导航路径效率只在三类导航题中汇总，其他任务的原始诊断不跨任务平均。2.0 新榜只接受同一公开题集配置下的首次完整跑分；1.0 的两组公开试跑保留规范、原始记录和轨迹，归档展示。站点运行器仅支持 2.0。保存未修改的终局 JSONL 到 `results/`，以及模型/环境版本、提示词、尝试次数、分任务指标、浏览器及 harness 配置与轨迹校验值。2.0 记录另附 `benchmark_version: "2.0"`、`split: "six-task-v2"` 和 `ruleset_sha256`（新版 `spec/version-v2.json` 原始字节的 SHA-256）。执行 `node scripts/gyms/wfc-spatial/leaderboard.mjs --write`：它逐步重演 2.0 轨迹，比对图、位姿、动作指纹、指标和元数据，同时校验 1.0 存档的记录与指纹，验证后生成 `docs/_data/wfc_runs.json`；不带参数则只检查、不写文件。不要发布服务商、凭证、账户、机器路径或假想成绩。
- 可发现性：确认 sitemap 有双语页面，根 `llms.txt`、`/search.json`、目录 JSON、页面 alternate 互相连通。Cloudflare Search for Agents 的 Discover 抓取 sitemap 与站内链接；服务是否开启、何时索引由域名配置决定。上线后查询 `/.well-known/search?q=WFC-Spatial`，不要把本站搜索 JSON 当成 Cloudflare 已经收录的证据。

跨平台回归：Windows、macOS、Linux 的只读 CI 运行相同的 Node 拓扑测试，以及 `python scripts/gyms/wfc-spatial/cross-platform.py`。后者从原始 clone 启动回环服务器，用锁定的 Playwright/SwiftShader 对照每步位姿、拓扑、分数与裸 RGB（不比较含压缩器差异的 PNG 文件字节）。历史 v1 仅保留规范、记录和校验值；当前回归执行 v2。v2 的位姿、拓扑和分数使用跨平台共用的精确参考值；macOS Apple Silicon 的 SwiftShader 在一条参考轨迹上测得不同的 RGB 指纹，只对此平台和指定 Chromium 版本固定独立像素基线。不得放宽其他参考值或用重写旧 golden 消除失败。
