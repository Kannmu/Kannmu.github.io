# Kannmu Dial

通用要求见[游戏开发与发布](../../../scripts/games/README.md)。唯一的本地创作工程位于 `local/games/kannmu-dial/`，工程清单为 `game.json`；不要在 Tool 目录下创建副本。两种语言的入口共用[应用模块](../../../public/games/kannmu-dial/app/app.js)和 Service Worker。

## 工程与回归

从仓库根目录执行确定性转盘与物理反馈测试：

```sh
node --test scripts/games/kannmu-dial/kannmu-dial.test.mjs
```

构建 Astro 后，在安装 Python Playwright 与 Chromium 的环境中运行真实浏览器回归：

```sh
python -B scripts/games/kannmu-dial/kannmu-dial-smoke.py <构建目录>
```

验收脚本接受构建目录或站点 URL。它会验证英中入口、320–1280 像素布局、键盘转动、自定义选项和权重、保存和分享。清空浏览器 HTTP 缓存后，脚本还会断网重开分享链接、切换语言并执行站内搜索。
