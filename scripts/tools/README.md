# 工具开发与发布

本指南维护所有工具共用的流程与契约。维护已有工具时，先读 `docs/tools/<id>/README.md`。新建工具或补写已有工具的专项说明时，在该目录创建或更新 `README.md`，记录该工具的源码入口、构建及发布命令、页面或数据契约、目录登记、兼容要求和专项验收。已有采集器或测试文档可以从该 README 链接过去，细节只维护一份。单个工具的名字、例外、命令和测试放在该工具目录，通用契约或共用模块的改动更新本指南。各工具根目录的维护 README 随 Git 跟踪，独立于 Astro 的公开资源目录。

## 新增轻量工具

在 `src/data/site/tools.json` 登记工具，在 `src/data/routes.json` 登记 `/tools/<id>/` 和 `/tools/<id>/zh/` 的元数据。两种语言共用 `standalone-tool` 布局、业务模块和静态资源。浏览器代码与资源放在 `public/tools/<id>/`。独立工程可继续在 `local/tools/<id>/` 构建，再将发布资源放入上述目录。

在仓库根目录运行 `npm ci`、`npm run dev`。发布前运行 `npm run build`、`npm test`，用 `npm run preview` 检查生产页面。

## 设计、界面与文案

- 遵循[设计与内容](../../.agents/guides/design-and-content.md)和[双受众原则](../../.agents/guides/dual-audience.md)。默认英语，提供简体中文。优先用清晰的视觉层级、控件当前值和核心数据表达页面状态，重点说明用户无法直接判断的约束。用 ELI5 撰写工具介绍和使用教程。
- [双语上手文案](../../src/data/site/tool_guides.yml)使用实际按钮名，一句用途加简短步骤。用 共用的 `src/render/tool-guide.js` 在标题或对应控件旁提供可收起指南。独立双语页用 `page.lang`，已有 `?lang=` 切换的工具传入 `tool_id` 和 `query=true`。
- **新工具必须接入站点外壳。** 默认用 `standalone-tool`；独立构建用 `localized-app`，外壳直接引用 [app-head](../../src/render/static-tools/app-head.js)、[tool-header](../../src/render/tool-header.js)和[站点配色入口](../../src/render/site-palette.js)。不可复制或另写站点页眉、返回导航、主题运行逻辑或语言选择器。业务需要专属画布或工作区时，只定制业务区，保留共享外壳。
- **使用站点的设计变量与控件。** 先复用[站点配色](../../public/css/site-palette.css)、[工具基础样式](../../public/tools/shared/tool.css)与[共用图标](../../src/render/ui-icon.js)，包括字体、间距、边框、焦点和按钮/表单/面板样式。用 `tool_shared_styles` 声明需要的公共样式（站内路径），双语页可在 [Astro 配置](../../src/data/site.yml)里统一声明。布局先加载公共样式，再加载 `tool_css`。新增样式限制在业务区，不全局覆盖共用组件。
- 用原生 `<button>` 执行动作、用 `<a>` 导航；表单控件需要可访问名称。用静态语义 HTML 表达页面主题、说明和跳转，不把导航或页面标题留给 JS 挂载。
- 工具按需加载自身代码。呈现表格时，`<tbody>` 只包含真实数据行，筛选或空状态在表格外反馈。宽表可用 [`.kt-table-scroll`](../../public/tools/shared/tool.css) 包裹，容器设 `tabindex="0"`、`role="region"` 和可访问名称。列宽不足时设置 `--kt-table-min`，表头使用合适的 `scope`。

## 目录图例（必需）

遵循[共享目录图例规范](../../.agents/guides/design-and-content.md#工具游戏训练场和文章目录图例)。优先展示工具产物、关键操作或由数据快照生成的微型图表；基础操作可直接使用简明符号。

- 按[卡片封面制作与验收](../site/catalog/README.md)复用 `catalog-art`（如 `layout`、`bezier`、`annual`），在 `src/data/site/directory_illustrations.json` 为 `tools.<id>` 登记一个独立的 WebP 预览或 SVG 键。WebP 必须有生成配方，专项 README 记录来源和复现方法。
- 复用 `CatalogCard.astro`、`CatalogIllustration.astro` 和 `public/css/catalog-directory.css`，不复制外壳或另写图例样式。
- 发布前运行 `npm run check:covers`、目录浏览器测试与站点构建检查。

## 共用能力入口

新写通用能力前按[复用工作流](../../.agents/guides/reuse-library.md)查询全站复用库；以下是原生工具常用入口。

| 要做的事 | 优先复用 | 留在业务模块 |
| --- | --- | --- |
| 布局、主题、语言、返回与键盘导航 | [工具布局](../../src/layouts/Tool.astro)、[外壳资源入口](../../src/render/tool-shell-assets.js)、[语言控件](../../src/render/locale-control.js) | 编辑器、画布、沉浸模式等布局变体 |
| 三维视角与投影 | [轨道相机](../../public/tools/shared/orbit-camera.mjs) | 取景范围、按键和手势、场景模型与渲染 |
| 复制、导出、浏览器偏好 | [复制反馈](../../public/tools/shared/copy-feedback.mjs)、[工具运行时](../../public/tools/shared/runtime.js) | 导出格式、字段校验、旧存储键迁移 |
| 读取 JSON、分享 URL、限流 | [JSON 请求](../../public/js/fetch-json.mjs)、[语言链接状态](../../public/tools/shared/runtime.js#L46)、[请求预算](../../public/tools/shared/request-budget.mjs) | 数据结构校验、允许分享的参数、特定服务的限流策略 |
| 校验公历日期 | [严格日期校验](../../public/tools/shared/civil-date.mjs) | 支持的年份范围、显示时区和当地零点 |
| CSV 导出 | [CSV 序列化](../../public/tools/shared/csv-export.mjs)、[下载](../../public/tools/shared/runtime.js#L18) | 列、排序、数值类型、BOM、末尾换行；输出到电子表格的外部文本明确使用 `protectCsvText`，字段引号本身不防公式 |
| 校验 WebAssembly 和模型字节指纹 | [SHA-256 指纹](../../public/tools/shared/sha256.mjs) | 文件读取、manifest 约束、格式解析、错误和重试策略仍归具体加载器；该 helper 不签名或认证发布者 |
| 本地文件选择与拖放 | [文件入口](../../public/tools/shared/file-intake.mjs) | 允许的格式和容量、文件夹递归、导入和取消策略 |
| 文档输入输出 | [文档读取](../../public/tools/shared/document-text.mjs)、[Word 导出](../../public/tools/shared/document-word-output.mjs) | 格式识别提示、编辑规则、业务序列化 |
| 媒体流录制、格式回退与混音 | [媒体流录制](../../public/tools/shared/media-stream-recording.mjs)、[WebM 时长补齐](../../public/tools/shared/webm-duration.mjs) | 请求权限、选择来源、设定停止条件与保存策略 |

原生工具的 `mount({ root, lang, report, copyText, createCopyFeedback, downloadFile, storage, icon })` 直接使用这些能力。`storage` 按工具 ID 隔离，只存普通偏好。使用 `createCopyFeedback` 时，传入常驻的 `role="status"` 节点和有无障碍名称、初始隐藏的只读文本框。点击时调用 `feedback.copy(value)`，列表或筛选变化时调用 `feedback.reset()`。可复制时保留焦点，权限不可用时显示可选中的原文。链接反馈默认提供中英文文案，其他用途可配置 `copied` 和 `manual`。

[JSON 请求](../../public/js/fetch-json.mjs)默认限制响应及读取响应体共 8 秒；迁移已有无应用层时限的快照时可显式传 `timeout: null`，保留原请求缓存策略和失败回退。响应大小限制、数据校验和重试不由此 helper 管理。

公共模块只承载多个页面需要的稳定契约。将站点级通用交互和 CSS 放入适当的共享模块，不要将 Game 玩法、Game 清单或 Game 页面实现登记为 Tool；按 `src/data/site/directory_illustrations.json` 维护各目录自己的图例。修改共用模块时保留调用方兼容性并补相应校验，离线工具要核对预缓存和断网重载。

## 目录与更新时间

- 在[工具清单](../../src/data/site/tools.json)维护 `group` 和 `subgroup`（使用所属分类 ID），`category` 是卡片用途标签。`unlisted` 中的工具不填 `group`，保留独立页面、旧入口与站点地图收录。公开工具按首次收录顺序记录，重发不改变首次收录顺序。
- 首次收录时，按路径暂存工具产物，运行 `node scripts/tools/directory-dates.mjs --staged-at <本次发布的整秒UTC时间>` 并一并暂存日期。更新时间从已提交的发布页面、各语言版本、专属数据和模板自动生成，非惯例命名的专属文件用 `update_paths` 补充。站点公开的 `updated_at` 须有有效 UTC 时间。仅修改维护 README 不计入工具更新时间。
- 在清单 `machine` 中登记英文 `summary`、本地 `context`（`llms.txt`）；公开数据另加 `data`，体积超过约 100 KB 或超过 200 条记录时另加 `overview`（`summary.json`）。[公开数据契约表](../../src/data/site/tool_query.json)和[查询模板](../../src/render/tool-query-context.js)负责说明版本、UTC 日期、记录数、来源、许可、参数和未知值。目录、页面与[站点发现入口](../../src/render/pages/llms.js)共用登记数据。对原本已经发布的静态来源，更新后运行 `node scripts/site/discovery/catalog-static-overviews.mjs --write` 并校验摘要；定期刷新的 Astro 摘要直接读取快照，无需单独重跑。
- 只有可独立执行的纯查询或计算才用 [WebMCP 共享注册器](../../public/tools/shared/webmcp.mjs)暴露。输入、输出声明 `schema(properties, required)`；结果分页并投影到必要字段。让界面调用同一业务函数，不把本地文件、密钥、下载或付费请求接进自动执行链。检查 API 不存在时界面正常、取消信号能撤销注册，最后运行 `node --test scripts/site/discovery/site-webmcp.test.mjs scripts/site/discovery/data-webmcp.test.mjs`。

## 构建与维护

AI 订阅价格、DeepSeek 价格和 AI 政策采集器共用 `scripts/tools/package-lock.json`。在根目录执行一次 `npm ci --prefix scripts/tools --ignore-scripts`，无需给每个采集器单独安装。

- Vite 或预构建应用使用 [localized-app](../../src/layouts/LocalizedApp.astro)。从各自的本地 `local/tools/<id>/` 运行 `npm ci`，沿用项目的开发、预览及构建命令。Vite 构建须支持相对资源路径（`base: './'`）。不支持 `--outDir` 的构建系统可自行生成 `dist/`，再在本地声明 `{"driver":"prebuilt"}`。已有特殊外壳按该工具 README 维护，不能作为新工具绕过站点外壳的模板。
- 受管 Astro 外壳的应用先将业务构建输出到系统临时目录，再一起更新发布资源与 [Astro 外壳](../../src/render/static-tools/shells/)的引用。保留 `html[lang]` 作为语言来源，从资源自身位置解析数据路径。原有语言直链和旧链接保持可用。受管工具按其 README 更新。
- 旧工具地址登记在工具清单的 `legacy`；跨栏目别名登记在 `src/data/site/route_aliases.json`。Astro 同时生成静态跳转页和 Cloudflare `_redirects`。
- 在工具清单中登记公开的 `llms.txt`、数据和摘要。发布前对 `dist/` 运行站点契约检查。
- 发布目录中的静态资源、客户端变量和 bundle 均视为公开，源码工程、密钥、私有数据、依赖、source map、测试和部署脚本留在站点发布目录之外。单独备份 `local/tools/` 的业务源码、锁文件与必要数据。小红书原稿放在 `local/tools/<id>/_xiaohongshu/`，不加入站点 Git。

## 校验与上线

新建工具必须完成以下检查；维护时按改动范围重跑受影响的项目。发现问题先修复再发布，不能把未验证的视觉或交互项记为通过。

1. 从仓库根目录运行 `node --test scripts/tools/directory-dates.test.mjs` 和 `npm test`。暂存新增文件后，运行 `npm run build` 并运行 `python -B scripts/site/release/check-site.py <构建目录> --new-since origin/master`（需要 PyYAML）。站点 CI 对新页面检查维护 README、双语路由、目录登记、共用外壳与样式。设置 `AGENT_DISCOVERY_SITE_DIR` 后运行 `node --test scripts/site/discovery/agent-discovery.test.mjs`。
2. **浏览器验收：** 在桌面和窄屏预览英中页面及深浅主题，对照站点现有页面核对字体、间距、颜色、控件状态和图标。只用键盘走一遍主流程，查看焦点是否可见、是否能退出弹层，以及空状态、错误和反馈是否可读。验证语言切换、返回目录和旧链接。安装 Playwright、Chromium 后可运行 [目录冒烟测试](../site/shell/directory-smoke.py)，另需 PyYAML 的[指南冒烟测试](../site/shell/guide-smoke.py)核对双语文案。测试脚本接收预览地址。浏览器专属 API 按能力要求使用 HTTPS 或 localhost，外部请求遵循已有凭证与代理配置。
3. 按工具 README 执行相应的专项测试。离线工具在 HTTPS 或 localhost 上验证安装、缓存更新、断网重载与双语切换。按 [Git 工作流](../../.agents/guides/git-workflow.md)交付，经检查的变更应限于发布产物、清单、兼容跳转和维护文件。
