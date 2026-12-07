# Kannmu-Site 项目开发规范

按任务查阅相应指南，不必通读全部。写入前先读[工作树隔离与交付](.agents/guides/git-workflow.md)。

新建 Tool / Game 必须复用站点外壳、设计变量和已有组件；动手前读对应通用指南，发布前完成其中的验收清单。

遇到任何性能回退、无法满足的约束、未实际验证项或代码妥协，必须在回复开头如实列出，严禁沉默绕过或擅自简化实现。

| 任务 | 按需阅读 |
| --- | --- |
| 开发或修改页面、工具、游戏 | [双受众原则（人类 + AI Agent）](.agents/guides/dual-audience.md) |
| 设计页面、写文章或教程、处理双语和免责声明 | [设计与内容](.agents/guides/design-and-content.md) |
| 新建或维护工具 | [工具通用指南](scripts/tools/README.md)，再读对应的 `docs/tools/<id>/README.md` |
| 新建或维护游戏 | [游戏通用指南](scripts/games/README.md)，再读对应的 `docs/games/<id>/README.md`；复用 `tool_id` 的游戏读对应工具 README |
| 新建或维护 AI 评测环境、验证模型成绩 | [Benchmarks 开发与发布](scripts/benchmarks/README.md) |
| 优化索引、SEO/GEO、传播或广告 | [流量增长与 Agent 发现](.agents/guides/agent-discovery.md) |
| 制作或发布小红书内容、连接 MCP | [小红书内容与发布](.agents/guides/xiaohongshu.md) |
| 配置子 Agent 或使用高性能 GPU 计算 | [Agent 配置与计算资源](.agents/guides/agents-and-compute.md) |
| 自动化更新、排查部署或优化 CDN | [自动化与运维](.agents/guides/operations.md) |
