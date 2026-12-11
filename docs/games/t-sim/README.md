# T-Sim

通用要求见[游戏开发与发布](../../../scripts/games/README.md)。英文与简体中文入口使用独立的 Game 路由，共用同一套 Vite 资源，并保留旧 `?lang=zh-CN` 链接。

本地工程位于 `local/games/t-sim/`。运行 `npm ci` 安装依赖，使用 `npm run dev` 开发，构建输出先放到系统临时目录。更新发布资源时同步更新[本游戏的外壳](../../../src/render/static-games/shells/t-sim.js)中的资源引用，并预览两种语言入口。
游戏目录通过独立的 `games.yml` 与 Games 路由登记。
