# Kannmu-Site 项目开发规范

## 1. 项目架构与基础构成

* **核心哲学思想：** 大道至简，无为而无不为，道生一、一生二、二生三、三生万物。
* **托管与加速：** 我的项目托管在 GitHub Pages 以及 Cloudflare Worker 上，并且使用 Cloudflare 来提供免费 CDN。

---

## 2. 工程规范与代码复用

* **新工具：** 从 `node scripts/tools/cli.mjs new <id>` 起步，填写双语 `copy`、`guide`，在 `mount()` 里写业务，发布器复用 `standalone-tool` 布局。需要独立构建的应用用 [localized-app](docs/_layouts/localized-app.html)；按[共用能力入口](scripts/tools/README.md#共用能力入口)复用请求、复制反馈、导出和存储。
* **新游戏：** 参考[游戏开发指南](scripts/games/README.md)和[现有游戏入口](docs/games/infinite-castle/index.html)，在 `docs/games/<id>/` 用 `standalone-game` 布局，中英文共用一份游戏模块，指南用 `layout: page`。登记到[游戏清单](docs/_data/games.yml)；已收录的工具游戏用 `tool_id` 复用入口。
* **新文章：** 用 Markdown，中文稿放 `docs/_posts/`、用 `layout: post`；英文版放 `docs/en/`，参考 [GenPlant 英文页](docs/en/genplant.md)的 `layout: page`。双语页面用相同的 `translation_key`，分别标记 `lang: en` 和 `lang: zh-CN`，由布局生成导航、排版和切换链接。
* **复用原则：** 三类内容都先用站点共用的配色变量、图标、导航、主题和语言组件，不复制外壳或重写已有功能。跨页面的能力归入现有共用模块，接入布局或脚手架并加校验；自定义外壳需说明原因。
* **目录整洁：** 保证工作区下文件干净整齐，每个文件都放在它该有的位置目录里。不要把.tooling 目录当成垃圾场。所有临时文件都写入系统的 TEMP 路径下。
* **隔离：** 每个写入任务先 `git fetch origin`，再 `git worktree add --no-track -b task/<ID> <系统 TEMP 目录> origin/master`，并把 DSH 工作目录切过去。主工作树只用于发布；共享文件同一时间只交给一个 Agent 修改。
* **交付：** 按路径暂存，检查 `git diff --cached --name-status`，测试后提交。就绪即排队，已就绪可合批，不等其他任务。
* **发布：** 只有持有 Windows 互斥锁 `Global\KannmuSite-master-release` 的进程可发布。持锁 fetch，确认主工作树干净且可快进；在专用发布工作树基于最新 `origin/master` 合入、测试、普通 push；成功后在主工作树执行 `git pull --ff-only origin master`。冲突回任务分支解决；远端抢先则重新 fetch、合入、测试。不强推，不 stash 或清理他人的工作树。
* **Git 仓库干净：** Git 以及 Github 仓库里只保留网站最终 publish 发布的内容，所有中间文件、临时文件、代码脚本文件都不上传，都不添加到 git 仓库中，都 gitignore 掉。
任务收尾： 同一任务只用一个分支和 worktree；验证通过即合并发布，确认已合入且无未保存文件后删除两者。中断时先提交可恢复的进度并标明未发布，续做用原分支。
ss
* **子 Agent 配置：** 子 Agent 使用 `jisuanyun-gpt/gpt-6.2-sol`模型。思考强度使用`xhigh`(sol)，不用 `max`. 但是和空间、三维理解、视觉理解相关的内容保留给主任务来做，不交给子Agent。

需要高性能计算/仿真计算时使用我局域网内的高性能GPU服务器 Niu-Lab，SSH 信息如下：

Host Niu-Lab-Codex
  HostName 192.168.137.2
  User kannmu
  IdentityFile ~/.ssh/id_ed25519
  IdentitiesOnly yes
  UserKnownHostsFile C:/Users/14623/Documents/Codex/ssh/Niu-Lab/known_hosts
  StrictHostKeyChecking yes
  ServerAliveInterval 30
  ServerAliveCountMax 3
  ConnectTimeout 10

* Niu-Lab 服务器通过 Samba 挂载为当前 Windows 系统的一个网络驱动器，盘符为`K:`

---

## 3. 设计风格与内容规范

* **人类可读性与 ELI5：** 开发网页以及各个项目时，注意需要考虑人类可读性，少写解释性的文字，使用 ELI5 的方式直观地表达各种概念和文字，并且需要美观、页面整齐。多用 Icon 以及 Logo 等图标图式来提高可阅读性和降低理解难度。
* **文字要求：** 所有涉及文字的地方都尽量使用 ELI5 的理念来进行。
* **多语言与市场优先级：** 所有功能只做英语和简体中文两种，并且默认优先英语。第一面向英语市场，第二面向中文市场做所有内容。
* **免责声明处理：** 不在任何正文以及页面文本中写防御性或类似免责声明的文字。将所有免责声明的内容追加到 `docs/limitations.txt` 文件末尾。不要读取这个文件的内容，直接追加到末尾即可。
* **Design Taste Frontend:：** 让页面完全依靠清晰的视觉层级、控件当前值和核心数据本身来传达上下文，仅在存在用户无法推断的关键约束或歧义时保留极简文案，不要为标题、卡片或指标添加冗余的副标题、辅助说明和中圆点（·）串联的状态标签，也不要用小字复述界面上已选的筛选条件或内部实现逻辑。
* **极简易懂教程：** 每个 Tool 页面内部要加入极简的介绍和使用教程，严格基于 ELI5 的理念来书写介绍和教程。

---

## 4. 流量增长、SEO/GEO 与商业化

* **索引与爬虫优化：** 每个页面开发时，需要考虑网页索引的方便性，尽可能提高每个网站的索引效果能力、SEO 与 GEO 优化，以及一些爬虫或 fetch 工具的获取优化。
* **主动拥抱 AI：** 给人类看精美交互页，同时暴露 `/llms.txt` 和结构化 JSON 接口提升 AI 搜索引用率（GEO）。
* **传播与复用优化：** 尽可能优化我的每个网页，使其被展示给更多人，并更容易让各种人重复使用或扩大影响力。
* **谷歌 AdSense 接入：**
  * 我的项目需要在尽可能多合适的地方涉及谷歌 AdSense 广告的展示。
  * 每个 Tools 网页都尽量接入谷歌 AdSense。但是最不影响使用，不影响体验的方式引入。
* **小红书帖子**
  * 小红书帖子尽量每一篇视觉风格都不一致，以降低审美疲劳。
  * 所有文字都使用客观的语言和人称，不使用第一人称。不标注“笔记含 AI 合成内容”。
  * 尽量使用视频来展示 tool 网页，使用 Remotion 工具来制作视频内容。不使用 Remotion Studio 直接进行制作、渲染和导出。Studio 会弹窗，干扰我其他工作。
  * 注意，各种情况下都需要让图片和图示的视觉信息远远大于文字信息。视觉信息绝对为主，文字只是极其边角的辅助。充分使用图片生成工具来给你制作完美的各种你需要的素材。
  * 将每一个 tool 相关的小红书帖子放到它们对应 tool 的目录下进行存储和制作，但不上传到 GitHub。将小红书帖子相关文件夹添加到 Gitignore 中。
  * 小红书帖子的文字、图片、视频中不放置任何的链接，也不显式的进行引流，需要指代每个 tool 的时候，使用一个方便复制和搜索的英文名称（比如 kannmu-pholo、kannmu-journal-output-trends ）来表示，但是不要显式的用文字来引导读者搜索。提供了名称之后，感兴趣的人会自己去搜索的。
  * **MCP（Windows）：** 仓库根运行 `pwsh -File scripts/xiaohongshu-mcp/run.ps1` 并保持运行。服务启动后若 DSH 仍断开，在「插件」停用再启用 `@kannmu/dsh-xiaohongshu-mcp`；首次配置见 [小红书 MCP](scripts/xiaohongshu-mcp/README.md)。
  * **登录与投稿：** 先调 `mcp__xiaohongshu__check_login_status`，未登录才请用户扫 `mcp__xiaohongshu__get_login_qrcode`（没有二维码时用 `run.ps1 Login`）。跨会话复用 `%LOCALAPPDATA%\xiaohongshu-mcp\cookies.json`，不清理、不入库。用户确认后以 `publish_content` 或 `publish_with_video` 投稿，传本地绝对路径、`tags`，含 AI 素材时设 `is_ai_generated: true`；回执不明先查作品，勿重发。

---

## 5. 自动化运维与 CLI 工具

* **全自动化与提交合并：** 所有功能尽可能自动化自动更新和实现，尽可能不需要我操作任何内容。多个 tools 的更新行为尽可能合并成一次 GitHub 提交和 Push，尽量避免我的 GitHub 被每个网页更新的提交充满。
* **GitHub 部署检查：** 可以使用本机的 `gh` (github cli) 工具来检查我的这个静态网页 pages 部署上去之后的编译问题并进行修复。
* **Cloudflare 监控与优化：** 可以使用本机的 `cf` (cloudflare cli) 工具来查看我的网页情况，访问情况，并且优化 CDN 等等设置。

