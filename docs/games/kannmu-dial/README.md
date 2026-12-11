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

浏览器回归验证英中页面、站点语言入口、转盘键盘操作、设置和声音切换，以及 320–1280 像素宽度下无横向溢出。主流程与 PWA 离线恢复继续由构建站点的专门验收覆盖；不要将 Game 放回 Tool 目录或复用 Tool 清单。
