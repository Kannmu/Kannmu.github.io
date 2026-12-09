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

本项目基于 [Jekyll](https://jekyllrb.com/) 构建。博客首页与学术主页使用绿色 2D 版式，文章和其他目录页按文档流排版。

- `docs/`：Jekyll 发布根。工具、游戏、训练场依次位于 [`docs/tools/`](docs/tools/)、[`docs/games/`](docs/games/)、[`docs/gyms/`](docs/gyms/)；三类均按页面 ID 归档。站点文章和共用内容保存在 `_posts/`、`_data/`、`_includes/` 与 `_layouts/`。
- `scripts/`：可复用的开发与验收。按 [`tools`](scripts/tools/README.md)、[`games`](scripts/games/README.md)、[`gyms`](scripts/gyms/README.md) 和页面 ID 查找专项脚本。站点预览、校验、搜索与页面测试归 `scripts/site/`；集成脚本归 `scripts/integrations/`。
- `local/`：不纳入站点 Git 的本地源码。同样按 `tools/`、`games/`、`gyms/` 和页面 ID 放置；作品集开发工程放 `local/site/portfolio/`，发布包仍在 [`docs/portfolio/dist/`](docs/portfolio/dist/)。临时截图、日志和预览写系统 TEMP，不写工作区。
- 从 [AGENTS.md](AGENTS.md) 查阅各类型开发与交付规则。新增通用能力前查[站点复用库](.agents/guides/reuse-library.md)；从仓库根执行 `node scripts/site/reuse/reuse.mjs find <关键词>` 定位正式入口、示例和回归测试。

---

## 🚀 快速开始

如果你想在本地运行这个博客：

1. **安装环境**: 确保已安装 Ruby 和 Bundler。
2. **安装依赖**:

   ```bash
   cd docs
   bundle install
   ```

3. **启动预览**:

   ```bash
   bundle exec jekyll serve --config _config.yml,../scripts/site/preview/jekyll.yml
   ```

   然后访问 `http://localhost:4000`。预览配置不请求广告。

> 本机若因 `wdm` gem 缺失导致 `bundle exec` 失败，可直接用全局 Jekyll 构建：
> `JEKYLL_NO_BUNDLER_REQUIRE=true jekyll build --config _config.yml,../scripts/site/preview/jekyll.yml`。

---

## 发布前校验

修改共享样式或脚本后，从仓库根目录运行 `python -B scripts/site/release/asset-versions.py --write`，更新 Liquid 引用的内容指纹。用 `python -B scripts/site/release/check-site.py <构建目录>` 验证索引和语言链接，再用 `python -B scripts/site/release/repository-budget.py --site <构建目录>` 检查部署包是否误带源码、构建清单或缓存。[站点回归工作流](.github/workflows/site-discovery.yml)会在 Chromium 验证导航、目录、论文更新和工具。工具页面的公用组件见[工具开发与发布](scripts/tools/README.md)。

CI 按改动范围运行工具与游戏检查。页面和公共组件变动会触发基础浏览器回归；可在 Actions 手动运行 **Check site discovery** 并开启 **Run the extended browser suite** 验证更多工具流程。[游戏 GPU 检查](scripts/games/README.md)在有可用显卡的环境单独运行，不占用日常发布队列。

## ✍️ 更新内容（无需改 HTML）

站点把「内容」和「呈现」分开了。日常维护可编辑 `_data/` 下的文件：

| 文件 | 作用 |
| :--- | :--- |
| `docs/_data/profile.yml` | 姓名、简介、研究方向、动态、教育/经历、荣誉、技能、联系方式 |
| `docs/_data/publications.yml` | 论文列表（标题、作者、期刊、卷期页、DOI、引用数、摘要） |
| [`docs/_data/tools.json`](docs/_data/tools.json) | 工具分类、目录、首页最新工具和旧入口配置 |
| [`docs/_data/games.yml`](docs/_data/games.yml) | 游戏分类与目录 |
| [`docs/_data/gyms.yml`](docs/_data/gyms.yml) | 训练场目录、分类和机器可读入口 |

摄影页从独立 Cloudflare Pages Free 项目的公开 `catalog.json` 实时更新照片列表；新增或排除照片时重新部署完整媒体目录即可，不需要重建主站。导入、隐私状态与删除步骤见[图库维护说明](scripts/site/portfolio/README.md)。Cloudflare Pages Free 每项目最多 20,000 个文件、每个文件最多 25 MiB；官方没有另列项目总 GB 配额。当前大图和缩略图两文件/照片的布局约可放 9,999 张，实际取决于图片文件数。

页面结构：

- `/` — 首页（博客简介、最近文章、最新工具、浏览器游戏）
- `/about/` — 学术主页（研究主题、论文与引用数、筛选、摘要展开、BibTeX 复制、履历）
- `/Portfolio/` — 作品集（原型、专利、摄影）
- `/archive/` — 全部文章，按年份分组 + 主题标签筛选
- [`/tools/`](https://kannmu.com/tools/) — 工具箱：分类、搜索和各工具的独立入口。新增或更新独立工具请参阅[工具开发与发布](scripts/tools/README.md)。
- [`/games/`](https://kannmu.com/games/) — 浏览器小游戏：按分类浏览与搜索。[游戏目录 JSON](https://kannmu.com/games/catalog.json)
- [`/gyms/`](https://kannmu.com/gyms/) · [训练场](https://kannmu.com/zh/gyms/) — 可复现的 AI 评测环境。[训练场目录 JSON](https://kannmu.com/gyms/catalog.json)

首页、学术主页、作品集、归档页、游戏目录及双语工具可用导航栏的语言链接切换。手动选择保存在当前浏览器；未手动选择时，Cloudflare 判定为中国大陆的连接默认打开简体中文，其他连接默认英语。已有的中文直链和 `?lang=` 链接仍可直接打开。

---

### 如何写中英双语

为中英页面设置相同的 `translation_key`，分别指定 `lang: en` 和 `lang: zh-CN`。共享模板会生成切换链接和互相指向的 `hreflang`。以 `?lang=` 切换的独立工具在发布时复用同一份偏好脚本。

### 如何添加小游戏

将可直接访问的游戏页面发布在 `docs/games/<id>/`，再把条目加到[游戏清单](docs/_data/games.yml)的 `games` 列表。`group` 和 `subgroup` 使用清单中定义的分类 ID；分类没有游戏时不会显示。下面是条目格式示例：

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

默认入口是 `/games/<id>/`。双语 Jekyll 游戏页可用 `game_id` 与 `lang` 匹配中文版，或用 `localized_urls` 指定语言入口。静态入口页可声明 `sitemap: true` 以进入站点地图。已在工具箱收录的游戏用 `tool_id` 复用原有文案、更新时间和入口，不需要复制应用。

### 论文数据自动同步

论文数据有两条自动更新通道，都不需要服务器：

1. **按需检查**（[`academic-sync.js`](docs/js/academic-sync.js)）
   `/about/` 打开时先显示已发布的论文数据，不访问论文 API。点击「检查更新」才查询 ORCID 和 Crossref；成功结果在本机缓存 12 小时。
2. **定时任务回写仓库**（`.github/workflows/sync-academic.yml`）
   每天定时运行 `scripts/site/about/sync_academic.py`，更新 `_data/publications.yml`
   的引用数与新增条目，并生成 `_data/metrics.yml`。数据自动提交后，工作流向 GitHub Pages 请求重新构建。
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
