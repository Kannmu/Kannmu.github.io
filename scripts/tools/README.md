# 工具开发与发布

这套目录与 Jekyll 博客共存。工具构建在本机完成，GitHub Pages 仍从 `docs/` 发布，不需要为工具安装 Node 依赖。

```text
KannmuSite/
├─ tool-workspace/              # Git 忽略；保留本地源码、依赖和调试环境
│  ├─ apps/<id>/                # 每个工具的工程，工具之间不共享 node_modules
│  └─ .stage/                   # 临时构建、迁移备份；不部署
├─ scripts/tools/               # 跟踪：零依赖构建命令、模板和测试
│  └─ templates/                # 独立工具外壳和可运行的 starter
└─ docs/                        # 保持原有博客的发布根目录
   ├─ _data/tools.json           # 分类、公开目录、不列入目录的工具和旧入口
   ├─ tools.html                 # Jekyll 生成 /tools/，模板循环渲染卡片
   ├─ tools/<id>/                # 只放浏览器可直接访问的产物
   ├─ tools/shared/              # 共用设计、图标、启动与下载/复制/存储模块
   └─ <旧路径>/index.html        # 兼容跳转，无重复应用产物
```

## 新增轻量工具

从仓库根目录运行（Node.js 22 或更新版本）：

```sh
node scripts/tools/cli.mjs new text-count json-format --group data
node scripts/tools/cli.mjs publish text-count json-format
node scripts/tools/cli.mjs check
```

在 `new` 和 `publish` 之间，填写各工具的 `tool.json`（尤其是 `name`、`description`、`tags`），在 `main.js` 的 `mount()` 写业务。可添加 `style.css` 和 `assets/`；小的其他 JS 模块也可以放在 `assets/` 并以相对路径导入。示例实现了可用的文本统计、复制和下载；换掉示例逻辑即可。发布前填写真实描述，避免草稿出现在目录中。

- 页面标题、说明、返回工具箱、SEO、移动端布局和错误提示由模板统一生成。
- `mount({ root, report, copyText, downloadFile, storage })` 能直接使用共用能力。`storage` 按工具 ID 隔离，适合记住选项，不得存放密钥。
- 通用交互和 CSS 放到 `docs/tools/shared/`；应用私有逻辑放在各自目录。工具按需加载自身代码，不从目录页拉取 Vue、Three.js 等大包。
- `groups` 决定目录的分类顺序；每组提供 `id`、中英文名称和 SVG 图标 ID。`tools` 按首次收录顺序排列，新工具追加到末尾（发布命令自动追加）。Jekyll 构建时从末尾取最新六项生成首页，不需要改 HTML；更新已有工具不改变顺序。
- `unlisted` 中的工具不填 `group`，保留独立页面、旧入口和站点地图收录，但不出现在首页、工具目录和目录 JSON 中。
- 数据驱动、需要静态首屏和独立双语索引的工具可使用 [standalone-tool 布局](../../docs/_layouts/standalone-tool.html) 与 Jekyll 数据，仍在同一工具清单注册。例：[AI Benchmark Scout](ai-benchmark/README.md)。这类页面随 Jekyll 发布，不需要 `cli.mjs publish`。
- 对外公开的数据工具可在清单加 `machine`：包含英文 `summary`，以及工具目录内的 `context`（引用说明）与 `data`（结构化 JSON）。站点的 [llms.txt](../../docs/llms.txt) 会收录这些入口，独立双语布局也会添加页面的备用资源链接。

## 更新原有应用

| 构建类型 | 本地工作目录 / 发布规则 |
|---|---|
| Vite | `calcflow`、`pholo`、`image-studio`、`genplant`、`zenmux-balance`、`t-sim`、`umh-display`。进入对应的 `apps/` 子目录执行 `npm ci` 安装依赖，原有 `npm run dev` 仍可开发。站点发布命令通过 `npm run build` 生成相对路径的静态产物。 |
| Tailwind 静态页 | `umh-lab` 的本地 `build.json` 设为 `{"driver":"tailwind-page"}`。编译 CSS 后，只发布页面、CSS 和图片。 |
| 已编译应用 | 当前站点只有 `umh-demo` 的编译结果；更新时，将新的静态包放到本地 `apps/umh-demo/dist/`。 |
| 博客内页面 | 声场实验台仍由 Jekyll 生成 `/lab/` 和 `/zh/lab/`，不列入工具目录。 |

发布可以指定一个、多个 ID，也可以 `publish --all`。批量命令只扫描本地 `apps/`，按工具逐个构建，并在成功后更新公开目录。未填写元数据的草稿请先排除在批量发布之外，或用显式 ID 发布其他工具。每轮只将产物和必要的目录/跳转数据写入 `docs/`，不会执行 Git 提交或推送。

适配已有 Vite 项目时，业务入口必须支持相对资源路径（Vite `base: './'`）。不支持 `--outDir` 的构建系统可先自行产出 `dist/`，再在该工具本地设置 `{"driver":"prebuilt"}`。迁移旧入口时在清单添加 `legacy`（目录名允许原始空格，不要写 `%20`），再运行 `redirects`。不要在 `docs/tools/` 下手放源码、依赖、单测、source map、部署脚本或私密配置。客户端变量和静态 bundle 一律视为公开，不能在其中写 API 密钥。

CalcFlow 和 PhoLo 共用各自的规范网址。清单的 `localized_urls["zh-CN"]` 为中文目录和 [目录 JSON](https://kannmu.top/tools/catalog.json) 提供 `?lang=zh-CN` 入口，不增加独立索引页。发布命令自动发现 `docs/_includes/static-tools/<id>.html`，由 Jekyll 将示例插入页面；清单明确设为 `ads: true` 时，复用站点的广告验证和示例下方的 `footer` 广告位。实际投放仍取决于 `adsense_serving_enabled` 和广告位配置。

## 校验与上线

1. 执行 `node --test scripts/tools/cli.test.mjs` 和 `node scripts/tools/cli.mjs check`。
2. 按博客的 Jekyll 预览流程确认 `/tools/`、工具入口和旧链接；涉及 Web Serial 的页面应在 HTTPS 或 localhost 使用，API 请求仍遵循原应用的凭证和代理配置。
3. 用 `git status --short` 检查迁移/发布差异。只提交公开产物、清单、兼容跳转和站点维护文件。GitHub Pages 继续使用原分支的 `/docs`，无需在 Actions 中构建应用。

**本地备份**：迁移后的独立工程不在站点仓库的新提交中；新机器只克隆本仓库即可预览和发布现有静态页面，但不能重编独立工具。另行备份 `tool-workspace/apps/` 的业务源码、锁文件和必要的数据（不必备份 `node_modules`）。CalcFlow 和 GenPlant 仍保有各自的 Git 历史与远程地址，已经从站点的子模块中解除。未改写既有 Git 历史。
