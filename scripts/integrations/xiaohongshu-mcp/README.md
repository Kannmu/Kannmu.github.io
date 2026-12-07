# Xiaohongshu MCP | 小红书 MCP

**Sign in:** In DSH chat, ask “Show my Xiaohongshu login QR code.” Scan it with the Xiaohongshu app, then ask “Check my Xiaohongshu login.”

**扫码登录：** 在 DSH 对话里说「生成小红书登录二维码」。用小红书 App 扫码确认，再说「检查小红书登录状态」。

Try / 试用：`Use Xiaohongshu MCP to search for Nanjing photo spots. / 用小红书 MCP 搜索南京拍照机位。`

**Start after reboot / 重启后启动（Windows x64，PowerShell 7）**

```powershell
.\scripts\integrations\xiaohongshu-mcp\run.ps1
```

Run from the repo root before opening DSH and keep the terminal open. If the chat shows no QR image, run the same command with `Login` in another terminal. On a new DSH installation, add the absolute path of the [connector folder](dsh/) once via **Plugins → Add plugin**. If an existing installation points to the former path, update it to this folder.

打开 DSH 前，在仓库根目录运行并保持终端打开。对话里没显示二维码时，在另一终端给同一条命令加上 `Login`。新装 DSH 时，在 **插件 → 添加插件** 里填入 [连接配置目录](dsh/) 的绝对路径，只需添加一次。

[Upstream release / 上游版本](https://github.com/xpzouying/xiaohongshu-mcp/releases/tag/v2.7.6) · Local files / 本机数据：`%LOCALAPPDATA%\xiaohongshu-mcp`
