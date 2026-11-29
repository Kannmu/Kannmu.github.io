# AdSense 接入与合规清单

内部文档（`_doc/` 下划线目录不会被 Jekyll 发布到站点）。

## 1. 代码里已经做了什么

| 位置 | 作用 |
| --- | --- |
| `_includes/ads.html` | 唯一的 AdSense 加载点。由 `head.html` 和 `space-head.html` 引用，因此**所有使用布局的页面**都会带上 `<meta name="google-adsense-account">`；只有允许投放的页面才输出 `adsbygoogle.js`，且只在生产构建输出。 |
| `_includes/ads-state.html` | 判断「这个页面能不能放广告」的唯一逻辑：默认开启，页面用 `ads: false` 关闭。 |
| `_includes/ad-unit.html` | 手动广告位组件，读取 `_config.yml` 的 `site.adsense_slots`。没填 slot ID 时生产构建什么都不输出；本地预览画虚线占位。 |
| `css/ads.css` | 广告位外壳：预留高度（避免 CLS）、标注「广告」、未填充时整块隐藏。 |
| `_layouts/space.html`、`_layouts/default.html` | 每页一个页尾广告位。 |
| `_layouts/post.html` | 长文（正文 > 3000 字符且有 ≥2 个 `##`）在第二个小标题之后插入一个文中广告位。 |
| [`tools/umh-lab/index.html`](../tools/umh-lab/index.html) | 独立工具，构建产物保留原有加载脚本。 |

### 让广告真正显示出来（目前还差这一步）

代码只负责「有资格显示」。具体显示多少、显示什么，由 AdSense 后台决定：

1. **Auto ads**：AdSense →「广告」→「按网站」→ 打开 Auto ads。标签已经就位，开启后 Google 会在页面里自动挑位置。
2. **手动广告位（可选）**：AdSense → 广告 → 按广告单元 → 新建「展示广告」→ 复制 `data-ad-slot` 的数值，填进 `_config.yml`：

   ```yaml
   adsense_slots:
     in_article: "1234567890"
     footer: "0987654321"
   ```

   填完后长文会有 2 个广告位，其余内容页 1 个。
3. **同意管理**：欧洲经济区／英国／瑞士的访客必须先在「隐私权和消息」里启用 Google 认证的 CMP，个性化广告才合规。没有 CMP 时 Google 只会给有限广告（收益明显偏低），但不会直接违规。

## 2. 页面分类

- **投放广告**：首页、About、Portfolio、Archive、Tools、Lab、23 篇正文、UMH Lab（`/tools/umh-lab/`）。
- **不投放**：`404.html`、`offline.html`（无内容页）、`privacy`（法律文本）、3 篇 700–1700 字符的短文、无说明正文的纯应用页和旧链接跳转页。
- 纯应用页如果以后要放广告，先像 CalcFlow／PhoLo 那样补一段 `#tool-notes` 正文再说。

## 3. 对照 AdSense 拒绝原因的自查

| 拒绝原因 | 站点现状 | 处理 |
| --- | --- | --- |
| 内容不足 | 23 篇正文 + About/Portfolio/Tools/Lab，总量足够；3 篇短文和纯应用页已排除投放 | 继续按主题写长文，不要用空模板页凑数 |
| 内容质量 | 均为原创技术笔记与项目记录；已修掉 7 个重复／损坏的工具入口页 | 引用他人截图时尽量换成自己的截图 |
| 语言不受支持 | 简体中文 + 英文，均受支持 | — |
| 流量来源 | 无付费流量、无诱导点击 | 不要买量 |
| 导航问题 | 顶部导航 + 页脚 + 归档 + 站内搜索 + sitemap；全站内部链接 0 死链；404／离线页补了 3 个出口 | 新增页面时记得接入导航 |
| 内容政策 | 无成人／赌博／武器内容 | 见下方「仍然需要注意」 |

## 4. 仍然需要注意

- `_posts/TchBlog/2024-08-25-Modified-GPU-Driver-Install.md`：涉及「魔改显卡 + 关闭驱动签名 + Easy Anti-Cheat」。已把「骗过驱动安装程序」「通过小蓝熊反作弊检验」改成中性表述，但仍是全站最接近「不当行为／绕过软件限制」政策的一篇。要彻底规避，建议只保留「自有硬件装驱动」，删掉与反作弊相关的段落。
- `_posts/…/GenPlant.md` 等文中存在指向 `p.sda1.dev`、`mspoweruser.com` 的外链图片。图床失效会留下破图，建议把关键截图放进 `docs/img/` 自托管。
