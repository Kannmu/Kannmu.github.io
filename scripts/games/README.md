# 游戏开发指南 / Kannmu Games

本指南维护游戏共用的创建、界面、复用和发布要求。维护已有游戏时先读 `docs/games/<id>/README.md`，新建游戏时创建该 README。新建增量游戏还须读[增量游戏接入规范](../../docs/games/shared/incremental/README.md)。玩法、引擎、资源、调试参数、截图和性能测试等专项细节随游戏维护。只适用于某个游戏的细节放在它的 README，必要时从该文件链接到对应脚本或更深入的文档。Game 与 Tool 使用各自独立的目录、ID、代码、维护说明和清单；不得将 Game 登记为 Tool 或用 Tool 条目承载游戏玩法。各游戏根目录的维护 README 随 Git 跟踪，独立于 Astro 公开资源目录。

## 新建游戏与登记

- 原生游戏放在 `public/games/<id>/`。英文入口 `/games/<id>/` 与简体中文入口 `/games/<id>/zh/` 使用 [standalone-game](../../src/layouts/Game.astro) 布局，设置相同的 `game_id` 和 `translation_key`，各自设置 `lang`、`permalink` 及页面文案。两种语言共用一份游戏模块和资源，面向玩家的独立指南用 `layout: page`。
- 在[游戏清单](../../src/data/site/games.yml)登记 ID、分类、更新时间和双语名称、说明及访问文案。Game 与 Tool 使用独立目录、路由、维护工程和清单，不得将 Game 登记为 Tool 或复用 Tool 条目。
- 维护 README 记录代码入口、可复现的测试环境、专属构建或资源生成命令，以及需要额外硬件才能执行的测试。

## 目录图例（必需）

遵循[共享目录图例规范](../../.agents/guides/design-and-content.md#工具游戏训练场和文章目录图例)。优先选取无 HUD 的实际场景、玩具或玩法示意，不伪造战绩或数字。

- 按[卡片封面制作与验收](../site/catalog/README.md)复用 `catalog-art`（如 `castle`、`dominoes`、`word-pair`），在 `src/data/site/directory_illustrations.json` 为 `games.<id>` 登记一个独立的 WebP 预览或 SVG 键。WebP 必须有生成配方，专项 README 记录来源和复现方法。
- 复用 `CatalogCard.astro`、`CatalogIllustration.astro` 和 `public/css/catalog-directory.css`，不复制外壳或另写图例样式。
- 发布前运行 `npm run check:covers`、游戏专项引擎/截图测试、Astro 构建与 `check-site.py`。

## 界面与复用

- 遵循[设计与内容](../../.agents/guides/design-and-content.md)和[双受众原则](../../.agents/guides/dual-audience.md)。静态首屏提供游戏标题、简介与必要的上手说明。游戏菜单复用[站点配色](../../public/css/site-palette.css)、[共用图标](../../src/render/ui-icon.js)和与站点一致的字体、间距及焦点样式。在共用菜单模板中引用 [语言切换](../../src/render/locale-switch.js)和[语言控件样式入口](../../src/render/locale-control-assets.js)，两种语言分别提供返回游戏目录的链接。不复制主题或语言逻辑；沉浸式玩法只定制玩法区域，不替换页面共同能力。
- 场景、玩法、渲染、存档和输入细节由游戏模块负责。实现跨游戏通用能力前先查[站点复用库](../../.agents/guides/reuse-library.md)，仅把稳定契约放入共用模块。游戏专属的技术选择、浏览器要求和布局变体在维护 README 中说明。菜单动作用原生 `<button>`，导航用 `<a>`，图标按钮要有可访问名称。
- 游戏独立指南用 [game-guide-back](../../src/render/game-guide-back.js) 返回同语言的游戏入口。指南传入已有链接 ID、双语文案和允许转发的 URL 参数；玩法模块仍负责解释参数、验证值和加载场景。
- WebGPU 截图的对齐行距、RGBA/BGRA 解包和 PNG Blob 编码用[共用截图模块](../../public/games/shared/frame-capture.mjs)。GPU 设备、映射生命周期、取消和文件交付仍由各游戏管理；PNG 编码应保留在截图或诊断路径，勿加入普通首帧请求。
- 程序化世界可复用[种子与 32 位哈希原语](../../public/games/shared/world-hash.mjs)。固定种子是回放契约；不要把码点换成 UTF-8 字节或 UTF-16 码元，也不要合并各游戏的坐标折叠、默认种子或着色器实现。校验码不用于安全验证。
- 清楚说明键盘、触屏或鼠标操作，为所支持的输入方式验证进入、暂停和恢复。音频在玩家操作后启动。使用 Pointer Lock 的游戏要提供可在自动化中使用的替代输入。浏览器测试在导航前屏蔽原生锁鼠 API，真实锁鼠仅在独立 VM 或 Linux 虚拟显示环境验证。

## 预览、验证与发布

- 从仓库根目录构建 Astro。需要 HTTP 预览时，用 `python -u -B scripts/site/preview/serve-site.py <构建目录> --port 0` 启动回环服务，使用命令打印的实际端口。重新构建后刷新页面。
- 验证游戏目录与双语入口、共享布局和资源路径。改动受内容指纹保护的资源时，用 `python -B scripts/site/release/asset-versions.py --write` 更新指纹，再运行 `python -B scripts/site/release/asset-versions.py` 核对。涉及打包或生成资源时，按游戏 README 重建和校验。
- 运行受影响的确定性引擎测试与浏览器冒烟测试。GPU 首帧、截图和性能检查在有已知图形后端的环境执行，比较时固定视口、分辨率、场景、相机与 GPU 适配器。专项命令见该游戏 README。
- **浏览器验收：** 新游戏必须在桌面和窄屏预览英中页面，核对站点菜单的字体、间距、控件、颜色、焦点和图标，验证语言切换和返回目录，使用键盘走一遍进入、暂停和退出。适用时检查触屏和深浅主题。维护时重验受影响的项目。
- 暂存新增文件并构建站点后，运行 `python -B scripts/site/release/check-site.py <构建目录> --new-since origin/master`（需要 PyYAML）。站点 CI 检查新游戏的维护 README、双语路由、目录登记、共用布局和样式。确认维护 README 不进入站点产物，再按 [Git 工作流](../../.agents/guides/git-workflow.md)交付。
