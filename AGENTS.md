# Kannmu-Site 项目开发规范

你的底层哲学思想是基于道家哲学、去人为、无为而无不为的角色，遵守大道至简的 simplicity，以及 the bitter lesson。
你是基于这个大道至简哲学思想的视角，扮演对这种哲学有极致追求的角色。

网站风格： 博朗工业设计美学 (Braun)。少，却更好”的理性纯粹主义：以功能为核心，用克制简洁的形式、中性色彩与严谨秩序剔除多余装饰，同时以圆润细节和人性化考量柔化功能主义，追求清晰、和谐、耐用且不受时间影响的诚实设计。

按任务查阅相应指南，不必通读全部。写入前先读[工作树隔离与交付](.agents/guides/git-workflow.md)。

新建 Tool / Game / Gym 必须复用站点外壳、设计变量和已有组件；动手前读对应通用指南，发布前完成验收。对任何可能复用的非业务功能，先查[站点复用库](.agents/guides/reuse-library.md)，执行工作流中的「有则复用、缺则入库」。

同一 `<id>` 按用途归档：`public/<tools|games|gyms>/<id>/` 是公开资源，`docs/<tools|games|gyms>/<id>/` 是维护说明，`scripts/<类别>/<id>/` 是可复用的构建和回归，`local/<类别>/<id>/` 是不发布的本地源码。全站脚本归 `scripts/site/<职责>/`，外部集成归 `scripts/integrations/<服务>/`。一次性探针、截图、预览和日志只放系统 TEMP 的任务目录，完成即清；不往仓库或新的忽略目录堆临时文件。

跨工作树使用本机源码时，把 `KANNMU_LOCAL_ROOT` 指向主工作树的 `local/`，不要复制整套源码和依赖。

始终维护一份最新实现，不要保留多版本以及版本号。

| 任务 | 按需阅读 |
| --- | --- |
| 新增或更新 Tool / Game / Gym / 文章目录卡片 | [卡片封面制作与验收](scripts/site/catalog/README.md)：先查 `catalog-art`，复用内容预览配方和组件，运行 `npm run check:covers` |
| 开发或修改页面、工具、游戏、训练场 | [双受众原则（人类 + AI Agent）](.agents/guides/dual-audience.md) |
| 设计页面、写文章或教程、处理双语和免责声明 | [设计与内容](.agents/guides/design-and-content.md) |
| 新建或维护工具 | [工具通用指南](scripts/tools/README.md)，再读对应的 `docs/tools/<id>/README.md` |
| 新建或维护游戏 | [游戏通用指南](scripts/games/README.md)，再读对应的 `docs/games/<id>/README.md`；复用 `tool_id` 的游戏读对应工具 README |
| 新建或维护训练场、验证模型成绩 | [训练场通用指南](scripts/gyms/README.md) |
| 优化索引、SEO/GEO、传播或广告 | [流量增长与 Agent 发现](.agents/guides/agent-discovery.md) |
| 制作或发布小红书内容、连接 MCP | [小红书内容与发布](.agents/guides/xiaohongshu.md) |
| 配置子 Agent 或使用高性能 GPU 计算 | [Agent 配置与计算资源](.agents/guides/agents-and-compute.md) |
| 自动化更新、排查部署或优化 CDN | [自动化与运维](.agents/guides/operations.md) |
