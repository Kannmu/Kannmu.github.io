# 目录卡片封面：制作与验收

适用于 Tool、Game、Gym 和归档文章。**同一个项目共用一张封面；不同项目不拿同一张成品充数。** 先看[设计规范](../../../.agents/guides/design-and-content.md#工具游戏训练场和文章目录图例)，再从最接近的例子开始。首页、Dock、分类和操作按钮仍用各自的导航图形，不在这里制作。

## 新建一张卡片

1. 用 `node scripts/site/reuse/reuse.mjs show catalog-art` 查模块。先问：缩至手机卡片大小后，一眼能看出什么结果、体验或操作？有真实内容就优先展示它，不默认画通用图标。
2. 项目文章中、英文稿的 `project_page` 分别指向对应的正式项目页面。只要项目已登记封面，文章目录就自动复用，不再登记 `articles` 条目。独立文章或未登记项目封面的文章，才在[唯一映射表](../../../src/data/site/directory_illustrations.json)的 `articles` 下登记一张；ID 取中文稿文件名及 permalink 末段的小写形式，中英文共用。项目封面在 `tools`、`games` 或 `gyms` 下按稳定 ID 登记。值是 `名称.webp` 或不带扩展名的 SVG 键，名称用小写字母、数字和短横线。没有默认占位图。
3. 按下表实现，项目维护说明记录素材来源、裁切或取景条件和复现命令。改版时复核是否仍代表实际内容；替换或下架时删除不再使用的配方、素材和绘图定义。
4. 只通过 [CatalogIllustration](../../../src/components/CatalogIllustration.astro) 与 [CatalogCard](../../../src/components/CatalogCard.astro) 展示。组件通过 `sizes` 让浏览器按展示宽度和像素密度选取 200px 小图、展架的 280px 中图或 400px 原图。目录仅为默认展开的前三张卡片传入 `eager`，其余按需加载。不要拷贝组件、写单卡 CSS、引入客户端绘图库、外链、动图、文字标注或额外按钮。

正文需要引用已登记的 WebP 时，可以从 Markdown 用相对路径直接引用 `src/assets/catalog/` 里的原图，保留有意义的 `alt`，不在 `public/` 下复制一份。正文操作截图、解释性图示和专门的社交分享图不属于文章目录封面。

| 内容 | 复用入口 | 现成例子 |
| --- | --- | --- |
| 作品、模型、器物 | 透明主体 `exhibit`，等比缩放、居中 | `specimen`、`porcelain`、`hub` |
| 游戏空间、摄影、光影 | 无界面渲染层或作品局部 `scene` | `castle`、`skylight`、`jump` |
| 编辑、排版、筛选 | `tile` + `place` 合成一次关键操作 | `layout`、`reframe`、`edit` |
| 交互、探索任务 | [functional.mjs](../../../src/lib/catalog-art/functional.mjs) | `bezier`、`soundstage`、`atrium` |
| 数据关系 | [snapshots.mjs](../../../src/lib/catalog-art/snapshots.mjs) 构建时读取真实快照 | `price-history`、`coverage`、`annual` |
| 明确的基础操作 | 仅当符号更清楚时用 [symbols.mjs](../../../src/lib/catalog-art/symbols.mjs) | `merge`、`video` |

## 制作 WebP

在仓库根执行，使用 Python 3.10+ 和支持 WebP 的 Pillow（CI：11.3.0）。只有现场采集才需要 Python Playwright、Chromium 和相应的图形能力。构建与浏览网站无需安装制图工具。

- 在 [recipes.py](recipes.py) 按文件名去掉 `.webp` 添加一条配方。`LOCAL` 读仓库中的授权素材或公开快照；`FRAMES` 填画布选择器、实际帧宽高和构图函数，工具按映射表定位本地页面。业务选材和遮罩留在配方，共用能力扩展 [artwork.py](artwork.py)。
- 例如，已登记 `meadow.webp` 时，`LOCAL` 可填 `"meadow": lambda: scene(load(IMG / "meadow.jpg"), (20, 40, 836, 496)),`。裁切框为左、上、右、下像素；`grade` 依次调整饱和度、对比度、亮度。透明 PNG 用 `exhibit(load(...))`。场景画布可在 `FRAMES` 填 `"meadow": ("#world", (960, 576), lambda im: scene(im)),`。不要两处都填。
- 共用 480 × 288 工作画布，默认场景窗口 408 × 228、圆角 16，主体不拉伸。统一加柔和投影、下采样到 400 × 240 透明静态 WebP，限 40 KiB。主体距各边至少 8px，最长边至少 120px（按半透明阈值测量）。超限先简化构图。素材不得含个人信息、菜单、HUD、测试真值或虚构成绩。

```powershell
$qa = Join-Path $env:TEMP ('catalog-' + [guid]::NewGuid())
python -B scripts/site/catalog/covers.py --out $qa layout specimen  # 省略名称生成全部 LOCAL
# 另开终端启动本地站点，将 $origin 设为实际回环地址。新页面还缺封面时可先用 npm run dev 访问项目路由。
python -B scripts/site/catalog/covers.py --out $qa --origin $origin castle
# 或使用已选定的原始画帧 $frames/castle.png，不启动浏览器
python -B scripts/site/catalog/covers.py --out $qa --frames $frames castle
```

[采集命令](covers.py) 仅取本地 960 × 650 视口下的目标画布，不截整页；若文字绘制在 2D 画布内，优先使用应用无字导出，或参考 `LABEL_FREE` 仅在取景页去掉 `fillText`。传 `--origin` 或 `--frames` 时省略名称会生成全部配方。实时光照、视角、随机种子可能变化，须人工选帧。画布尺寸不符或空白时检查渲染、选择器和镜头，不用整页截图替代。只将审核过的 `.webp` 放入 [src/assets/catalog](../../../src/assets/catalog/)，由 Astro 指纹化、懒加载。原帧及试制品留在系统 TEMP，验收后清理。

## 制作 SVG

只在对应模块的对象里增加一个键，无需改解析器。复用 [svg.mjs](../../../src/lib/catalog-art/svg.mjs) 的 `p/r/c`（路径、矩形、圆）、`solid/faint`、`dot`、`ink/fill`。160 × 96 画布，由共享 CSS 提供线宽和主题色；一个视觉焦点，1–2 处信号色类。仅返回可信、本地、无文字的 SVG 片段，不直接插入外部字符串。

- `sparkline(series)` 适合至少两个连续观测；`columns(sample(values, 6))` 均匀取样并突出峰值；`bars(values, { percent: true })` 用 0–100 固定尺度，默认相对本组峰值。横条另配一个语义强调点，参考 `coverage`。
- 同组保持单位、对象和时间范围可比。空值不是零；缺样本时改用真实功能关系，不伪造趋势。图表在构建期计算，不把原始数据或项目运行时发给目录。

## 交付检查

```sh
npm ci
npm run check:covers
npm run build
python -B scripts/site/release/check-site.py dist
python -B scripts/site/preview/serve-site.py dist --port 0
# 另一终端，替换为上一步打印的地址
python -B scripts/site/shell/directory-smoke.py http://127.0.0.1:PORT
```

`check:covers` 检查映射、双语项目链接与封面复用、重复与孤立资源、SVG 和图表、WebP 实际解码、体积及留白，离线运行本地配方并用测试帧验证画布构图；CI 不启动 GPU 取景、不改写成品。发布前在中英文、深浅主题、桌面、360px 和单张横卡检查视觉重量、留白、边缘和收藏遮挡。先与相邻卡片一起看，再看单张原图。
