# 让 Kuro 说一句话 / Let Kuro Speak

`/tools/kuro/`、`/tools/kuro/zh/` 共用 standalone-tool、`src/render/kuro.js`、`public/tools/kuro/`。登记见 `routes.json`、`tools.json`、`tool_guides.yml`、`tool_interfaces.yml`、`directory_illustrations.json`。本地 `llms.txt` 记录链接和隐私约定。封面取自提供的定稿头像，运行 `python -B scripts/site/catalog/covers.py --out src/assets/catalog kuro`。仅用户点击时合成或导出。分享链接只读 fragment，最多 200 个 UTF-16 码元。

`npm ci`，`npm run check:covers`，`npm run check`，`npm run preview`。在 Chrome 或 Edge 测试英文、普通话、日文，预填链接、键盘、手机宽度、明暗主题、导出及取消。WebCodecs VP8 + Opus 导出使用 48 kHz 单声道，浏览器不支持时保留播放和分享。数字人构建与冷启动测试见 `scripts/site/kuro/README.md`。已部署的中文朗读模块只在站内调用，不作为工具包对外分发。
