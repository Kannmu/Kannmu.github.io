# 小红书内容与发布

## 内容制作

- 小红书帖子尽量每一篇视觉风格都不一致，以降低审美疲劳。
- 所有文字都使用客观的语言和人称，不使用第一人称。不标注“笔记含 AI 合成内容”。
- 尽量使用视频展示 tool 网页，使用 Remotion 工具制作视频内容。不使用 Remotion Studio 直接进行制作、渲染和导出；Studio 会弹窗，干扰其他工作。
- 各种情况下都需要让图片和图示的视觉信息远远大于文字信息。视觉信息绝对为主，文字只是极其边角的辅助。充分使用图片生成工具制作所需素材。
- 每个工具的小红书原稿放在 `local/tools/<id>/_xiaohongshu/`，不加入站点 Git。渲染过程的缓存和临时文件放系统 TEMP。
- 帖子的文字、图片、视频中不放置任何链接，也不显式引流。指代 tool 时使用方便复制和搜索的英文名称（例如 `kannmu-pholo`、`kannmu-journal-output-trends`），但不要显式用文字引导读者搜索。

## Windows MCP

仓库根运行 `pwsh -File scripts/integrations/xiaohongshu-mcp/run.ps1` 并保持运行。服务启动后若 DSH 仍断开，在「插件」停用再启用 `@kannmu/dsh-xiaohongshu-mcp`；首次配置见[小红书 MCP 指南](../../scripts/integrations/xiaohongshu-mcp/README.md)。

## 登录与投稿

- 先调 `mcp__xiaohongshu__check_login_status`。未登录时才请用户扫描 `mcp__xiaohongshu__get_login_qrcode`（没有二维码时用 `run.ps1 Login`）。
- 跨会话复用 `%LOCALAPPDATA%\xiaohongshu-mcp\cookies.json`，不清理、不入库。
- 用户确认后以 `publish_content` 或 `publish_with_video` 投稿，传本地绝对路径和 `tags`。含 AI 素材时设置 `is_ai_generated: true`。
- 回执不明时先查作品，勿重发。
