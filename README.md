# Kannmu Blog | 涵无的博客

> 这里是 @Kannmu 涵无 的个人博客 | 一个杂食者的精神角落

[![Website](https://img.shields.io/badge/Website-kannmu.com-blue?style=flat-square)](https://kannmu.com/)
[![GitHub](https://img.shields.io/github/stars/Kannmu?style=flat-square&label=GitHub)](https://github.com/Kannmu)

## Browser tools and data | 在线工具与数据

[Browse tools](https://kannmu.com/tools/) · [Data downloads](https://kannmu.com/tools/datasets/) · [简体中文](https://kannmu.com/zh/tools/datasets/)

| Question | Open the tool |
| --- | --- |
| How has AI-associated wording changed in Hacker News comments and arXiv abstracts since 2022? | [The Web Slop Index](https://kannmu.com/tools/web-slop-index/) · [weekly CSV](https://kannmu.com/tools/web-slop-index/history.csv) |
| How much disk space does a complete quantized model download take? | [GGUF Size Planner](https://kannmu.com/tools/gguf-size-planner/) |
| Which open-access journals do not charge article processing fees? | [Journal APC Compare](https://kannmu.com/tools/journal-apc-compare/) |

Use the [catalog JSON](https://kannmu.com/tools/catalog.json) to find tool IDs, language URLs and data sources in code.

---

## 👨‍💻 关于我

**范林涵 (Linhan Fan)**，网络 ID 为 **涵无 (Kannmu)**。
目前在 **东南大学 (Southeast University)** 攻读设计学博士学位。

- **研究方向**: 人机交互 (HCI)、人工智能 (AI)、眼动交互、脑机接口。
- **学术成果**: 曾在 *Nature Communications*、*Advanced Engineering Informatics*、*Displays* 等期刊发表论文。
- **技能树**: 硬件开发 (Robocon 经历)、深度学习、Unity 开发、交互设计、摄影。

---

## 📚 博客内容

本博客记录了我在学术研究、项目开发和日常生活中的点滴：

- **[学术研究](https://kannmu.com/archive/?tag=Paper-Summary)**: 论文研读笔记与学术思考。
- **[技术博客](https://kannmu.com/archive/?tag=TchBlog)**: Unity Shader、Python 效率、硬件 DIY、GPU 驱动修改等技术干货。
- **[个人项目](https://kannmu.com/archive/?tag=Personal-Project)**:
  - **CalcFlow**: 基于流程图的数学计算工具。
  - **GenPlant**: 参数化植物生成系统。
  - **Magnetic Light**: 磁吸交互灯光项目。
- **[作品集](https://kannmu.com/archive/?tag=Profolios)**: 摄影作品（建筑、艺术、生物）与机械/硬件设计展示。

---

## 🛠️ 项目结构

网站由 Astro 静态构建，默认语言为英文。公开地址与源码位置独立。

- `src/content/articles/{en,zh}/` 保存 Markdown 与 MDX 文章，`permalink` 保留历史链接。
- `src/pages/` 定义页面与 HTTP 文件端点，`src/layouts/` 与 `src/components/` 提供共用页面外壳。`src/render/` 存放生成工具首屏、机器文档和专用应用界面的服务端函数。
- `src/data/routes.json` 登记页面和端点，`src/data/site/` 保存目录、文案和自动更新的数据源。
- `public/` 中的文件按原名发布。`functions/` 存放 Cloudflare Pages Functions。`docs/`、`scripts/` 和 `local/` 分别保存维护说明、可复用脚本和本机独立源码。

## 本地开发与发布

使用 `.node-version` 指定的 Node 版本，在仓库根目录运行：

```sh
npm ci
npm run dev
```

纯单元检查用 `npm run test:unit`（无需构建）。生产构建和冒烟检查一起用 `npm run check`，再按需运行 `npm run preview`。已有最新构建时也可以直接运行 `npm test`。VM 安装、按需检查和排障见[轻量开发说明](docs/vm-dev.md)。

发布目录是 `dist/`。推送到 `master` 后会自动部署：GitHub Pages 由 Actions 验证并上传产物；Cloudflare Pages 在仓库根运行 `npm run build` 并部署同一目录。站点自己的资源指纹由 `python3 -B scripts/site/release/asset-versions.py --write` 更新。公开契约检查见[轻量开发说明](docs/vm-dev.md#按改动选择额外检查)。

## ✍️ 更新内容（无需改 HTML）

站点把「内容」和「呈现」分开了。日常维护可编辑 `src/data/site/` 下的文件：

| 文件 | 作用 |
| :--- | :--- |
| `src/data/site/profile.yml` | 姓名、简介、研究方向、动态、教育/经历、荣誉、技能、联系方式 |
| `src/data/site/publications.yml` | 论文列表（标题、作者、期刊、卷期页、DOI、引用数、摘要） |
| [`src/data/site/tools.json`](src/data/site/tools.json) | 工具分类、目录、首页最新工具和旧入口配置 |
| [`src/data/site/games.yml`](src/data/site/games.yml) | 游戏分类与目录 |
| [`src/data/site/gyms.yml`](src/data/site/gyms.yml) | 训练场目录、分类和机器可读入口 |

摄影页从独立 Cloudflare Pages Free 项目的公开 `catalog.json` 实时更新照片列表；新增或排除照片时重新部署完整媒体目录即可，不需要重建主站。导入、隐私状态与删除步骤见[图库维护说明](scripts/site/portfolio/README.md)。Cloudflare Pages Free 每项目最多 20,000 个文件、每个文件最多 25 MiB；官方没有另列项目总 GB 配额。当前大图和缩略图两文件/照片的布局约可放 9,999 张，实际取决于图片文件数。

页面结构：

- `/` — 首页（博客简介、最近文章、最新工具、浏览器游戏）
- `/about/` — 学术主页（研究主题、论文与引用数、筛选、摘要展开、BibTeX 复制、履历）
- `/portfolio/` — 作品集（原型、专利、摄影）
- `/archive/` — 全部文章，按年份分组 + 主题标签筛选
- [`/tools/`](https://kannmu.com/tools/) — 工具箱：分类、搜索和各工具的独立入口。新增或更新独立工具请参阅[工具开发与发布](scripts/tools/README.md)。
- [`/games/`](https://kannmu.com/games/) — 浏览器小游戏：按分类浏览与搜索。[游戏目录 JSON](https://kannmu.com/games/catalog.json)
- [`/gyms/`](https://kannmu.com/gyms/) · [训练场](https://kannmu.com/zh/gyms/) — 可复现的 AI 评测环境。[训练场目录 JSON](https://kannmu.com/gyms/catalog.json)

首页、学术主页、作品集、归档页、游戏目录及双语工具可用导航栏的语言链接切换。手动选择保存在当前浏览器；未手动选择时，Cloudflare 判定为中国大陆的连接默认打开简体中文，其他连接默认英语。已有的中文直链和 `?lang=` 链接仍可直接打开。

---

### 如何写中英双语

为中英页面设置相同的 `translation_key`，分别指定 `lang: en` 和 `lang: zh-CN`。共享模板会生成切换链接和互相指向的 `hreflang`。以 `?lang=` 切换的独立工具在发布时复用同一份偏好脚本。

### 如何添加小游戏

将可直接访问的游戏页面发布在 `public/games/<id>/`，再把条目加到[游戏清单](src/data/site/games.yml)的 `games` 列表。`group` 和 `subgroup` 使用清单中定义的分类 ID；分类没有游戏时不会显示。下面是条目格式示例：

```yaml
- id: example
  group: simulation
  subgroup: trading
  mark: EX
  tags: [trading, 交易]
  updated_at: "2026-11-30T00:00:00Z"
  copy:
    name: Example Game
    purpose: Trading practice
    description: Buy and sell before the market closes.
    access: Free to play
    zh:
      name: 示例游戏
      purpose: 交易练习
      description: 在收盘前练习买入和卖出。
      access: 免费游玩
```

默认入口是 `/games/<id>/`。双语游戏页可用 `game_id` 与 `lang` 匹配中文版，或用 `localized_urls` 指定语言入口。静态入口页可声明 `sitemap: true` 以进入站点地图。已在工具箱收录的游戏用 `tool_id` 复用原有文案、更新时间和入口，不需要复制应用。

### 论文数据自动同步

论文数据有两条自动更新通道，都不需要服务器：

1. **按需检查**（[`academic-sync.js`](public/js/academic-sync.js)）
   `/about/` 打开时先显示已发布的论文数据，不访问论文 API。点击「检查更新」才查询 ORCID 和 Crossref；成功结果在本机缓存 12 小时。
2. **定时任务回写仓库**（`.github/workflows/sync-academic.yml`）
   每天定时运行 `scripts/site/about/sync_academic.py`，更新 `src/data/site/publications.yml`
   的引用数与新增条目，并生成 `src/data/site/metrics.yml`。数据自动提交后，工作流向 GitHub Pages 请求重新构建。
   也可以在 Actions 页面手动触发，或在本地运行：

   ```bash
   python -B scripts/site/about/sync_academic.py
   ```

本机使用：[小红书 MCP 快速开始](scripts/integrations/xiaohongshu-mcp/README.md)。

---

## 📬 联系我

- **Email**: <Kannmu@163.com>
- **知乎**: [sk4-project](https://www.zhihu.com/people/sk4-project)
- **LinkedIn**: [林涵-范](https://www.linkedin.com/in/%E6%9E%97%E6%B6%B5-%E8%8C%83-578a47279)
- **GitHub**: [@Kannmu](https://github.com/Kannmu)

---

## 📄 License

Apache License 2.0.
Copyright (c) 2023-present Kannmu.
Derived from [Hux Blog](https://github.com/Huxpro/huxpro.github.io).
