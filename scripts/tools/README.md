# 工具开发与发布

本指南维护所有工具共用的流程与契约。维护已有工具时，先读 `docs/tools/<id>/README.md`。新建工具或补写已有工具的专项说明时，在该目录创建或更新 `README.md`，记录该工具的源码入口、构建及发布命令、页面或数据契约、目录登记、兼容要求和专项验收。已有采集器或测试文档可以从该 README 链接过去，细节只维护一份。单个工具的名字、例外、命令和测试放在该工具目录，通用契约或共用模块的改动更新本指南。各工具根目录的维护 README 随 Git 跟踪，由 Jekyll 排除，重发工具时由 CLI 保留。

## 新增轻量工具

从仓库根目录运行（Node.js 22 或更新版本）：

```sh
node scripts/tools/cli.mjs new <id> --group <group-id> --subgroup <subgroup-id>
node scripts/tools/cli.mjs publish <id>
node scripts/tools/cli.mjs check
```

在 `new` 和 `publish` 之间，在 `local/tools/<id>/tool.json` 填写中英文 `copy`（名称和说明）和 `guide`（一句用途、一至三步），在 `main.js` 的 `mount()` 写业务。可添加 `style.css` 和 `assets/`，小模块可放在 `assets/` 并以相对路径导入。工具之间不共享 `node_modules`。本地源码与依赖放 `local/tools/<id>/`，发布物放 `docs/tools/<id>/`。独立工作树可用 `KANNMU_LOCAL_ROOT` 指向主工作树的 `local/`；发布器在当前工作树的 `local/.stage/` 短暂暂存以支持同盘原子重命名，完成后清理。GitHub Pages 从 `docs/` 发布，无需安装工具的 Node 依赖。

- 默认生成英文 `/tools/<id>/` 和中文 `/tools/<id>/zh/`，共用 [standalone-tool](../../docs/_layouts/standalone-tool.html) 和一份业务模块。语言、主题、键盘跳转、SEO 与指南由共享布局处理。
- 数据驱动的工具可使用 `standalone-tool` 布局和 Jekyll 数据渲染双语静态首屏，仍在同一工具清单注册，随 Jekyll 构建发布。
- 原生工具需要离线安装时，在本地 `build.json` 声明 `{"driver":"native","offline":true}`，提供 `assets/install-192.png` 与 `assets/install-512.png`。发布器把应用放在 `app/`，保留相对导入，生成双语 manifest 和限定本工具路径的 Service Worker。用 `offlineShared` 列出应用直接和间接依赖的共享模块文件名，如 `["file-intake.mjs"]`；这些文件会一同预缓存，其内容变更在重新发布时刷新离线缓存指纹。新增共享外壳依赖时，同步检查 [离线模板](templates/native-offline.js)。

## 设计、界面与文案

- 遵循[设计与内容](../../.agents/guides/design-and-content.md)和[双受众原则](../../.agents/guides/dual-audience.md)。默认英语，提供简体中文。优先用清晰的视觉层级、控件当前值和核心数据表达页面状态，重点说明用户无法直接判断的约束。用 ELI5 撰写工具介绍和使用教程。
- [双语上手文案](../../docs/_data/tool_guides.yml)使用实际按钮名，一句用途加简短步骤。用 `{% include tool-guide.html %}` 在标题或对应控件旁提供可收起指南。独立双语页用 `page.lang`，已有 `?lang=` 切换的工具传入 `tool_id` 和 `query=true`。
- **新工具必须接入站点外壳。** 默认用 `standalone-tool`；独立构建用 `localized-app`，外壳直接引用 [app-head](../../docs/_includes/static-tools/app-head.html)、[tool-header](../../docs/_includes/tool-header.html)和[站点配色入口](../../docs/_includes/site-palette.html)。不可复制或另写站点页眉、返回导航、主题运行逻辑或语言选择器。业务需要专属画布或工作区时，只定制业务区，保留共享外壳。
- **使用站点的设计变量与控件。** 先复用[站点配色](../../docs/css/site-palette.css)、[工具基础样式](../../docs/tools/shared/tool.css)与[共用图标](../../docs/_includes/ui-icon.html)，包括字体、间距、边框、焦点和按钮/表单/面板样式。用 `tool_shared_styles` 声明需要的公共样式（站内路径），双语页可在 [Jekyll 配置](../../docs/_config.yml)里统一声明。布局先加载公共样式，再加载 `tool_css`。新增样式限制在业务区，不全局覆盖共用组件。
- 用原生 `<button>` 执行动作、用 `<a>` 导航；表单控件需要可访问名称。用静态语义 HTML 表达页面主题、说明和跳转，不把导航或页面标题留给 JS 挂载。
- 工具按需加载自身代码。呈现表格时，`<tbody>` 只包含真实数据行，筛选或空状态在表格外反馈。宽表可用 [`.kt-table-scroll`](../../docs/tools/shared/tool.css) 包裹，容器设 `tabindex="0"`、`role="region"` 和可访问名称。列宽不足时设置 `--kt-table-min`，表头使用合适的 `scope`。

## 目录封面（必需）

每个公开工具都必须在 Tools 目录中展示真实内容截图；与 Tools 共列的游戏会复用此封面。AI Agent 新建或维护工具时必须在同一任务生成或更新封面，不能只交页面代码。

- 输出到 `docs/img/catalog/tools/<id>.webp`，尺寸为 960 × 540，16:9，WebP 不超过 110 KiB。使用真实页面的主要工作区、实际结果或经验证的本地数据；先填充能展示真实功能的示例状态。不要使用站点导航、页脚、空白导入页、启动页、假造数据或付费 API 结果。
- 将 `docs/_data/directory_covers.json` 的 `tools.<id>` 补齐 `en` 与 `zh` alt 文本，准确描述截图可见内容。
- 卡片由共享的 `tool-card.html` 与 `tools/shared/directory.css` 输出，工具不得另写目录卡片样式。封面按宽度保留 16:9、不拉伸并声明原始尺寸；只有首屏第一张使用高优先级，其他图片使用原生懒加载。
- 图片制作与发布检查见[目录封面规范](../../.agents/guides/design-and-content.md#目录封面与卡片)。发布前运行 `python -B scripts/site/catalog/check-covers.py`、目录浏览器测试与站点构建检查。

## 共用能力入口

新写通用能力前按[复用工作流](../../.agents/guides/reuse-library.md)查询全站复用库；以下是原生工具常用入口。

| 要做的事 | 优先复用 | 留在业务模块 |
| --- | --- | --- |
| 布局、主题、语言、返回与键盘导航 | [工具布局](../../docs/_layouts/standalone-tool.html)、[外壳资源入口](../../docs/_includes/tool-shell-assets.html)、[语言控件](../../docs/_includes/locale-control.html) | 编辑器、画布、沉浸模式等布局变体 |
| 复制、导出、浏览器偏好 | [复制反馈](../../docs/tools/shared/copy-feedback.mjs)、[工具运行时](../../docs/tools/shared/runtime.js) | 导出格式、字段校验、旧存储键迁移 |
| 读取 JSON、分享 URL、限流 | [JSON 请求](../../docs/js/fetch-json.mjs)、[语言链接状态](../../docs/tools/shared/runtime.js#L46)、[请求预算](../../docs/tools/shared/request-budget.mjs) | 数据结构校验、允许分享的参数、特定服务的限流策略 |
| 校验公历日期 | [严格日期校验](../../docs/tools/shared/civil-date.mjs) | 支持的年份范围、显示时区和当地零点 |
| CSV 导出 | [CSV 序列化](../../docs/tools/shared/csv-export.mjs)、[下载](../../docs/tools/shared/runtime.js#L18) | 列、排序、数值类型、BOM、末尾换行；输出到电子表格的外部文本明确使用 `protectCsvText`，字段引号本身不防公式 |
| 校验 WebAssembly 和模型字节指纹 | [SHA-256 指纹](../../docs/tools/shared/sha256.mjs) | 文件读取、manifest 约束、格式解析、错误和重试策略仍归具体加载器；该 helper 不签名或认证发布者 |
| 本地文件选择与拖放 | [文件入口](../../docs/tools/shared/file-intake.mjs) | 允许的格式和容量、文件夹递归、导入和取消策略 |
| 文档输入输出 | [文档读取](../../docs/tools/shared/document-text.mjs)、[Word 导出](../../docs/tools/shared/document-word-output.mjs) | 格式识别提示、编辑规则、业务序列化 |
| 媒体流录制、格式回退与混音 | [媒体流录制](../../docs/tools/shared/media-stream-recording.mjs)、[WebM 时长补齐](../../docs/tools/shared/webm-duration.mjs) | 请求权限、选择来源、设定停止条件与保存策略 |

原生工具的 `mount({ root, lang, report, copyText, createCopyFeedback, downloadFile, storage, icon })` 直接使用这些能力。`storage` 按工具 ID 隔离，只存普通偏好。使用 `createCopyFeedback` 时，传入常驻的 `role="status"` 节点和有无障碍名称、初始隐藏的只读文本框。点击时调用 `feedback.copy(value)`，列表或筛选变化时调用 `feedback.reset()`。可复制时保留焦点，权限不可用时显示可选中的原文。链接反馈默认提供中英文文案，其他用途可配置 `copied` 和 `manual`。

[JSON 请求](../../docs/js/fetch-json.mjs)默认限制响应及读取响应体共 8 秒；迁移已有无应用层时限的快照时可显式传 `timeout: null`，保留原请求缓存策略和失败回退。响应大小限制、数据校验和重试不由此 helper 管理。

公共模块只承载多个页面需要的稳定契约。将通用交互和 CSS 归入 `docs/tools/shared/`，通过参数传入页面文案、数据格式或允许保留的 URL 状态。修改共用模块时保留调用方兼容性并补相应校验，离线工具要核对预缓存和断网重载。

## 目录与更新时间

- 在[工具清单](../../docs/_data/tools.json)维护 `group` 和 `subgroup`（使用所属分类 ID），`category` 是卡片用途标签。`unlisted` 中的工具不填 `group`，保留独立页面、旧入口与站点地图收录。公开工具按首次收录顺序记录，重发不改变首次收录顺序。
- 首次收录时，按路径暂存工具产物，运行 `node scripts/tools/directory-dates.mjs --staged-at <本次发布的整秒UTC时间>` 并一并暂存日期。更新时间从已提交的发布页面、各语言版本、专属数据和模板自动生成，非惯例命名的专属文件用 `update_paths` 补充。站点公开的 `updated_at` 须有有效 UTC 时间。仅修改维护 README 不计入工具更新时间。
- 在清单 `machine` 中登记英文 `summary`、本地 `context`（`llms.txt`）；公开数据另加 `data`，体积超过约 100 KB 或超过 200 条记录时另加 `overview`（`summary.json`）。[公开数据契约表](../../docs/_data/tool_query.json)和[查询模板](../../docs/_includes/tool-query-context.txt)负责说明版本、UTC 日期、记录数、来源、许可、参数和未知值。目录、页面与[站点发现入口](../../docs/llms.txt)共用登记数据。对原本已经发布的静态来源，更新后运行 `node scripts/site/discovery/tool-static-overviews.mjs --write` 并校验摘要；定期刷新的 Liquid 摘要直接读取快照，无需单独重跑。
- 只有可独立执行的纯查询或计算才用 [WebMCP 共享注册器](../../docs/tools/shared/webmcp.mjs)暴露。输入、输出声明 `schema(properties, required)`；结果分页并投影到必要字段。让界面调用同一业务函数，不把本地文件、密钥、下载或付费请求接进自动执行链。检查 API 不存在时界面正常、取消信号能撤销注册，最后运行 `node --test scripts/site/discovery/site-webmcp.test.mjs scripts/site/discovery/data-webmcp.test.mjs`。

## 构建与维护

- Vite 或预构建应用使用 [localized-app](../../docs/_layouts/localized-app.html)。从各自的本地 `local/tools/<id>/` 运行 `npm ci`，沿用项目的开发、预览及构建命令。Vite 构建须支持相对资源路径（`base: './'`）。不支持 `--outDir` 的构建系统可自行生成 `dist/`，再在本地声明 `{"driver":"prebuilt"}`。已有特殊外壳按该工具 README 维护，不能作为新工具绕过站点外壳的模板。
- 受管 Jekyll 外壳的应用先将业务构建输出到系统临时目录，再一起更新发布资源与 [Jekyll 外壳](../../docs/_includes/static-tools/shells/)的引用。保留 `html[lang]` 作为语言来源，从资源自身位置解析数据路径。原有语言直链和旧链接保持可用。受管工具按其 README 更新，批量发布用显式 ID 排除受管外壳和未完成的草稿。
- `publish` 可指定一个或多个 ID，也可使用 `publish --all` 扫描本地 `local/tools/`。批量命令逐个构建，成功后更新产物、登记与跳转，不执行 Git 操作。迁移工具旧入口时，在清单添加 `legacy`（保留原始空格）；跨栏目的旧路由更改[站点路由别名](../../docs/_data/route_aliases.json)，`pages` 用语言生成边缘和静态 HTML 跳转，已有的仅边缘兼容路径用 `null` 保留策略。运行 `node scripts/tools/cli.mjs redirects` 生成跳转，不手改产物。
- 本次发布的清单声明 `machine.context` 时，值必须是工具根目录的 `llms.txt`。构建产出了该普通文件就用新文件，否则从旧发布根目录逐字节复制同名普通文件。已登记的 `machine.data` / `overview`（JSON）和 `csv`（CSV）只允许工具内相对路径，必须由新构建提供，不能从旧发布沿用。已登记的文件缺失或不是普通文件，整批在替换旧发布之前失败；`check` 也核对已登记的文件。
- 需要独立说明时，可在 `docs/_includes/static-tools/<id>-header.html` 或 `docs/_includes/static-tools/<id>.html` 复用发布器的前后内容槽。共享布局和 CLI 生成的页头统一接入 [AdSense 自动广告](../../docs/_doc/adsense.md)，不在工具源码、前置元数据或目录中配置广告位。
- 发布目录中的静态资源、客户端变量和 bundle 均视为公开，源码工程、密钥、私有数据、依赖、source map、测试和部署脚本留在站点发布目录之外。单独备份 `local/tools/` 的业务源码、锁文件与必要数据。小红书原稿放在 `local/tools/<id>/_xiaohongshu/`，不加入站点 Git。旧发布目录内的草稿在迁移前由发布器原样保留。

## 校验与上线

新建工具必须完成以下检查；维护时按改动范围重跑受影响的项目。发现问题先修复再发布，不能把未验证的视觉或交互项记为通过。

1. 从仓库根目录运行 `node --test scripts/tools/cli.test.mjs scripts/tools/directory-dates.test.mjs` 和 `node scripts/tools/cli.mjs check`。暂存新增文件后，构建 Jekyll 并运行 `python -B scripts/site/release/check-site.py <构建目录> --new-since origin/master`（需要 PyYAML）。站点 CI 对新页面检查维护 README、双语路由、目录登记、共用外壳与样式。设置 `AGENT_DISCOVERY_SITE_DIR` 后运行 `node --test scripts/site/discovery/agent-discovery.test.mjs`。
2. **浏览器验收：** 在桌面和窄屏预览英中页面及深浅主题，对照站点现有页面核对字体、间距、颜色、控件状态和图标。只用键盘走一遍主流程，查看焦点是否可见、是否能退出弹层，以及空状态、错误和反馈是否可读。验证语言切换、返回目录和旧链接。安装 Playwright、Chromium 后可运行 [目录冒烟测试](../site/shell/directory-smoke.py)，另需 PyYAML 的[指南冒烟测试](../site/shell/guide-smoke.py)核对双语文案。测试脚本接收预览地址。浏览器专属 API 按能力要求使用 HTTPS 或 localhost，外部请求遵循已有凭证与代理配置。
3. 按工具 README 执行相应的专项测试。离线工具在 HTTPS 或 localhost 上验证安装、缓存更新、断网重载与双语切换。按 [Git 工作流](../../.agents/guides/git-workflow.md)交付，经检查的变更应限于发布产物、清单、兼容跳转和维护文件。
