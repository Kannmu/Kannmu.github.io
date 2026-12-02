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
node scripts/tools/cli.mjs new interest-calc compound-calc --group visual --subgroup calculators
node scripts/tools/cli.mjs publish interest-calc compound-calc
node scripts/tools/cli.mjs check
```

在 `new` 和 `publish` 之间，填写各工具的 `tool.json`（尤其是 `name`、`description`、`tags`），在 `main.js` 的 `mount()` 写业务。可添加 `style.css` 和 `assets/`；小的其他 JS 模块也可以放在 `assets/` 并以相对路径导入。示例实现了可用的文本统计、复制和下载；换掉示例逻辑即可。发布前填写真实描述，避免草稿出现在目录中。

- 页面标题、说明、返回工具箱、SEO、移动端布局和错误提示由模板统一生成。
- `mount({ root, report, copyText, downloadFile, storage })` 能直接使用共用能力。`storage` 按工具 ID 隔离，适合记住选项，不得存放密钥。
- 通用交互和 CSS 放到 `docs/tools/shared/`；应用私有逻辑放在各自目录。工具按需加载自身代码，不从目录页拉取 Vue、Three.js 等大包。
- `groups` 按主题排列大类；`subgroups` 定义各大类下的二级分类。为公开工具指定所属 `group` 和 `subgroup`（都是 ID），`category` 仍只是卡片上的用途标签。空分类不会出现在页面目录里。
- 同一目录模板渲染工具与游戏。各类按更新时间挑出最近八项供「收起」控件使用；首次访问保留完整列表，站内筛选和浏览器查找都能看到所有条目。`tools` 仍按首次收录顺序排列，首页从末尾取最近发布的六项；重发已有工具不改变首次收录顺序。
- 更新时间从已提交的发布页面、各语言版本、专属数据和模板自动生成。非惯例命名的专属文件可以用 `update_paths` 补充。更新快照时，现有批量任务会在同一次提交中同步日期；手动推送的工具改动最迟由下一次每日批量刷新补齐。无需单独提交或账号。
- `unlisted` 中的工具不填 `group`，保留独立页面、旧入口和站点地图收录，但不出现在首页、工具目录和目录 JSON 中。
- 数据驱动、需要静态首屏和独立双语索引的工具可使用 [standalone-tool 布局](../../docs/_layouts/standalone-tool.html) 与 Jekyll 数据，仍在同一工具清单注册。例：[AI Benchmark Scout](ai-benchmark/README.md)。这类页面随 Jekyll 发布，不需要 `cli.mjs publish`。
- 用 `tool_shared_styles` 声明需要的公共样式（站内路径列表），可在 `docs/_config.yml` 为中英页面统一配置。布局先链接公共样式，再链接 `tool_css`，不用在 CSS 中写 `@import`。
- 对外公开的数据工具可在清单加 `machine`：包含英文 `summary`，以及工具目录内的 `context`（引用说明）与 `data`（结构化 JSON）。站点的 [llms.txt](../../docs/llms.txt) 会收录这些入口，独立双语布局也会添加页面的备用资源链接。

## 空间声场离线验收

更新声场模块或样式后，递增 [Service Worker](../../docs/tools/spatial-soundfield/sw.js) 的 `CACHE` 版本。新增运行时模块也需列入 `SHELL`；录音不放入该列表，只在实际播放时缓存。替换已发布的录音时使用新文件名，同时更新声源映射及署名页。

用 HTTPS 或 localhost 打开已构建的站点。在安装 Playwright 和 Chromium 的环境中执行 `python -B scripts/tools/spatial-soundfield-smoke.py http://127.0.0.1:4000`，也可加 `--channel msedge` 使用本机 Edge。测试会检查播放前不下载录音，再切断网络，从另一语言的页面恢复混音并验证录音解码与音轨输出。

## 公用复制反馈

独立工具使用 [`createCopyFeedback`](../../docs/tools/shared/copy-feedback.mjs)。传入常驻的 `role="status"` 节点和一个有无障碍名称、初始隐藏的只读文本框。按钮点击时调用 `feedback.copy(value)`，列表或筛选变化时调用 `feedback.reset()`。浏览器允许复制时保留原焦点；权限不可用时显示可选中的原文。链接反馈默认有中英文文案，其它用途可配置 `copied` 和 `manual`。可参考[会议论文集](../../docs/tools/conference-proceedings/app.mjs)和[开放获取期刊查找](../../docs/tools/oa-journal-finder/app.mjs)的用法。

## 公用宽表格样式

需要横向滚动的原生表格可用 [`.kt-table-scroll`](../../docs/tools/shared/tool.css) 包裹。给容器加 `tabindex="0"`、`role="region"`，并用 `aria-labelledby` 指向可见标题（没有合适标题时，用双语 `aria-label`）。只有列宽不足以阅读时才设置 `--kt-table-min`。表格仍用 `<th scope="col">` 和 `<th scope="row">` 保留表头关系，不需要滚动脚本。

## 更新原有应用

| 构建类型 | 本地工作目录 / 发布规则 |
|---|---|
| Vite | `calcflow`、`pholo`、`image-studio`、`genplant`、`zenmux-balance`、`t-sim`、`umh-display`。进入对应的 `apps/` 子目录执行 `npm ci` 安装依赖，原有 `npm run dev` 仍可开发。站点发布命令通过 `npm run build` 生成相对路径的静态产物。 |
| 已编译应用 | 当前站点只有 `umh-demo` 的编译结果；更新时，将新的静态包放到本地 `apps/umh-demo/dist/`。 |

发布可以指定一个、多个 ID，也可以 `publish --all`。批量命令只扫描本地 `apps/`，按工具逐个构建，并在成功后更新公开目录。未填写元数据的草稿请先排除在批量发布之外，或用显式 ID 发布其他工具。每轮只将产物和必要的目录/跳转数据写入 `docs/`，不会执行 Git 提交或推送。

适配已有 Vite 项目时，业务入口必须支持相对资源路径（Vite `base: './'`）。不支持 `--outDir` 的构建系统可先自行产出 `dist/`，再在该工具本地设置 `{"driver":"prebuilt"}`。迁移旧入口时在清单添加 `legacy`（目录名允许原始空格，不要写 `%20`），再运行 `redirects`。不要在 `docs/tools/` 下手放源码、依赖、单测、source map、部署脚本或私密配置。客户端变量和静态 bundle 一律视为公开，不能在其中写 API 密钥。

该命令同时生成 Cloudflare Pages 的 `_redirects`（旧目录、无尾斜杠和 `index.html` 均一步 301），以及 GitHub Pages 的静态跳转页。只修改清单，不手改生成文件。

CalcFlow、PhoLo、Image Studio、GenPlant、T-Sim 和 UMH Display 使用 [localized-app 布局](../../docs/_layouts/localized-app.html)，英文 `/tools/<id>/`、简体中文 `/tools/<id>/zh/` 共用同一套资源。旧 `?lang=zh-CN` 链接仍可打开中文版。更新这些应用时，先把业务构建输出放在系统临时目录，再更新发布用的资源和 [Jekyll 外壳](../../docs/_includes/static-tools/shells/) 中对应的资源引用。保留 `html[lang]` 作为应用语言来源、移除旧语言开关，并从资源自身的位置解析数据路径。`publish` 会拒绝直接覆盖这些外壳；只发布其他应用时，请用显式 ID。

其他工具的发布命令仍可把 `docs/_includes/static-tools/<id>-header.html` 放在应用前、`docs/_includes/static-tools/<id>.html` 放在应用后（两处均可选）。有说明且目录保留旧 `ads: true` 标记时，只复用站点验证标签。发布命令不向独立应用加入广告位或投放脚本。

### 同步卧底词对工坊

先在 SPS-DC 仓库生成词库并编译论文，再从站点根目录运行：

```sh
node scripts/tools/undercover-pair-release.mjs "<SPS-DC 项目目录>"
node --test scripts/tools/undercover-pair-lab.test.mjs
```

脚本将同一份双语词库、12 轮示例和编译后的 PDF 发布到 [Undercover Pair Lab](../../docs/tools/undercover-pair-lab/index.html)。Jekyll 同步渲染中英文页面、工具目录和游戏目录。数据字段和嵌入方法见[引用与接口说明](../../docs/tools/undercover-pair-lab/llms.txt)。

## 快速上手

只为需要上手指引的工具添加 [双语文案](../../docs/_data/tool_guides.yml)：一句用途、两三步，使用页面上的按钮名。用 `{% include tool-guide.html %}` 在标题或对应控件旁放置默认展开、可手动收起的指南。独立双语页用 `page.lang` 渲染当前语言；通过 `?lang=` 切换的工具传入 `tool_id` 和 `query=true`。纯展示页和普通搜索、筛选表无需添加。

## 校验与上线

1. 执行 `node --test scripts/tools/cli.test.mjs` 和 `node scripts/tools/cli.mjs check`。
2. 按博客的 Jekyll 预览流程确认 `/tools/`、工具入口和旧链接。已安装 Playwright 和 Chromium 时，可运行 `python -B scripts/tools/directory-smoke.py http://127.0.0.1:4000` 检查目录；再装 PyYAML 后，可运行 `python -B scripts/tools/guide-smoke.py http://127.0.0.1:4000` 核对工具的双语指南。涉及 Web Serial 的页面应在 HTTPS 或 localhost 使用，API 请求仍遵循原应用的凭证和代理配置。
3. 用 `git status --short` 检查迁移/发布差异。只提交公开产物、清单、兼容跳转和站点维护文件。GitHub Pages 继续使用原分支的 `/docs`，无需在 Actions 中构建应用。

**本地备份**：工具重发会保留原目录下的 `_xiaohongshu/`；Git 与站点构建都排除该目录。迁移后的独立工程不在站点仓库的新提交中；新机器只克隆本仓库即可预览和发布现有静态页面，但不能重编独立工具。另行备份 `tool-workspace/apps/` 的业务源码、锁文件和必要的数据（不必备份 `node_modules`）。CalcFlow 和 GenPlant 仍保有各自的 Git 历史与远程地址，已经从站点的子模块中解除。未改写既有 Git 历史。
