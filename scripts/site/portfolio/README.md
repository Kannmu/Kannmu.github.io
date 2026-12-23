# 摄影图库：导入、预览、发布

站点保留[仓库中的清单快照](../../../src/data/site/portfolio_photos.json)作为无 JavaScript 回退；浏览器每次打开 `/portfolio/` 或 `/zh/portfolio/` 时，会从独立 Pages 项目的 `/catalog.json` 读取当前公开相册。更新媒体部署后刷新主站即可，不需要改 Git 或重建主站。相册 JSON、模板和维护代码在 Git；新增原图、私有状态与审阅材料不进 Git，也不放进上传目录。图片路径由 WebP 文件字节的 SHA-256 生成。

Cloudflare Pages Free 每个站点最多 **20,000 个文件**，单文件最多 **25 MiB**；[官方 Pages 限额](https://developers.cloudflare.com/pages/platform/limits/)没有列出额外的每站点 GB 总空间上限。相片各占大图和缩略图两个文件，因此按当前布局约可放 9,999 张（还要给清单和 `_headers` 留文件名额；重复哈希图共享同一文件）。本图库 282 张的 563 个 WebP 共约 143 MB，最大文件约 1.42 MiB。图片 URL 带内容 SHA-256，因此使用一年 `immutable` 缓存；目录清单保持 `no-cache`，删改照片后能立即发现新目录。此预估是文件数上限，不是承诺的存储容量。

## 导入下一批

需要 Python 3.10+ 与支持 WebP 的 Pillow。本机已有独立图库工作目录；使用原有 `private` 状态和清单，`--input-dir` 可以改成新一批 JPEG 的目录或重复传入。原图目录与 `public` 不能重叠。

```powershell
$media = Read-Host '图库本地工作目录（仓库外）'
$batch = Read-Host '新一批 JPEG 的目录'
$review = Join-Path $env:TEMP ('kannmu-photo-review-' + (Get-Date -Format yyyyMMdd-HHmmss))
python -B scripts/site/portfolio/portfolio-thumbnails.py `
  --input-dir $batch `
  --output-dir "$media\public\photos" `
  --manifest "$media\portfolio_photos.json" `
  --state "$media\private\portfolio-import-state.json" `
  --review-dir $review
```

- 处理 EXIF 方向和输入色彩空间；大图长边至多 **2400 px**，缩略图至多 **720 px**，不放大，也不复制 JPG、GPS、相机信息或拍摄时间到 WebP。清单仅保留能确定的拍摄**年份**和双语描述等显示字段。
- 原文件和归一化像素完全相同的只保留一份。相似构图只提示人工确认，不自动删。检查本地报告与对比图；`--review-decisions` 接受 `{ "replace_legacy": {"旧 id": "保留的 photo-… id"}, "exclude": ["photo-… id 或 bg-… 旧 id"] }`，以图库中的编号为准。决定保存在私有状态里，后续无需重传参数。未发布的衍生图留在私有 `.unlisted` 目录。
- 编写简洁、准确的 `alt.en` / `alt.zh`，只描述画面可见内容。已有描述随清单中的 ID 保留。确认没有误选、重复候选或损坏原图，再把生成清单复制到[站点清单](../../../src/data/site/portfolio_photos.json)。
- 备份私有状态、决定、旧图种子与最后一份清单。仅需要从零恢复这次迁移时，额外传 `--legacy-manifest "$media\private\legacy-seed.json"` 和 `--review-decisions "$media\private\review-decisions.json"`，并保证历史背景图和原批次可读。常规追加不读取历史原图。仅回放已保存状态时可省略 `--input-dir`。

离线导入测试：

```powershell
python -B -m unittest discover -s scripts/site/portfolio -p 'test_*.py'
```

## 发布顺序

1. **先确认允许公开这批衍生图**。只上传 `$media\public` 到独立的 Free Cloudflare Pages **Direct Upload** 项目。根目录只能有生成的 `_headers`、公开 `catalog.json` 和 `photos`；后者只能包含清单列出的 WebP。核对 Free 上限（20,000 个文件，每个 25 MiB）。不要传 `$media`、原图或 `private`，不要绑定 GitHub 或开通 R2。
2. 已确认项目名及权限后，首次创建用 `wrangler pages project create kannmu-photography --production-branch main`，上传用 `wrangler pages deploy "$media\public" --project-name kannmu-photography --branch main`。在上传目录外运行 Wrangler；认证交给 CLI，不把凭据写进仓库。
3. 核实 `catalog.json` 返回最新完整清单和 `Access-Control-Allow-Origin: *`；确认代表性大图与缩略图返回 200 `image/webp`、与文件名 SHA-256 相同，并按 `_headers` 返回一天缓存。检查坏路径返回 404。**媒体未就绪时不要发布主站变更。**
4. 只有首次接入或更改主站模板时才运行生产 Astro 构建、[站点检查](../release/check-site.py)、[站点外壳](../shell/site-chrome-smoke.py)和[加载回归](../shell/site-performance-smoke.py)，再按[站点发布流程](../../../.agents/guides/git-workflow.md)更新主站。后续日常加图/删图只需完整部署媒体目录，主站访客下一次打开相册时会拉取新清单。
5. 用户在放大查看时可复制稳定编号；请用“删除相册编号”并附上复制的 `photo-…` 或 `bg-…` 编号。若只按缩略图序号/描述提出，则先回问确认，不凭外观猜测。删除时把编号加入私有审核状态的 `exclude` 列表并重跑导入器，再部署整个 `public` 目录。重新发布后，主站实时清单与静态回退会在对应发布更新后排除照片。
6. 不要承诺删除即时清除所有已下载副本：媒体文件的浏览器缓存时长由当前 `_headers` 决定（现在线上部署为一天；启用一年策略后为一年）；旧的 Pages 部署版本仍可能由先前部署 URL 访问，用户设备也可能留有已保存照片。需要撤回公开内容时检查并单独处理旧部署和 CDN 缓存。

### 只更新现有照片的缓存头

现有照片已用 SHA-256 文件名，更新缓存策略不需要重编码图片。用保存的私有状态回放一次即可生成新 `_headers`；省略 `--input-dir`，不会重新处理原图：

```powershell
$media = Read-Host '图库本地工作目录（仓库外）'
$review = Join-Path $env:TEMP ('kannmu-photo-cache-' + (Get-Date -Format yyyyMMdd-HHmmss))
python -B scripts/site/portfolio/portfolio-thumbnails.py `
  --output-dir "$media\public\photos" `
  --manifest "$media\portfolio_photos.json" `
  --state "$media\private\portfolio-import-state.json" `
  --review-dir $review
```

核对输出后，按上面的 Direct Upload 命令重新部署整个 `$media\public`。部署前线上图片仍使用旧的一天缓存头；部署后新响应会使用一年 `immutable`，而 `catalog.json` 仍为 `no-cache`。

离线预览时用第二个 Astro 配置把 `photography_media_origin` 设为 `""`，在生成站点根目录复制 `public/catalog.json` 和 `public/photos`（只在临时预览目录），再用[本地服务器](../preview/serve-site.py)启动。

## 图库拼图

下方图库直接调用 [PhoLo 的布局 Worker](../../../public/js/pholo-layout.mjs)。[页面脚本](../../../public/js/site-portfolio.mjs)按可见照片的缩略图宽高分组，使用有序行和三联画，保留清单、键盘和大图浏览顺序。坐标按比例随容器缩放，跨屏宽档位、切换年份或更新清单时重新计算。单张、无脚本或 Worker 不可用时按原比例流式排列。无需重新导出图片。

重新构建 PhoLo 时同步检查 `layout.worker-*.js` 的文件名、[复用库](../reuse/catalog.json)和调用接口，更新站点指纹后运行下方浏览器验收。

## 三维展馆

两种语言共用 [模板](../../../src/render/site-content/portfolio.js)、[图库和大图查看器](../../../public/js/site-portfolio.mjs) 与 [展馆](../../../public/portfolio/gallery/)。浏览器只请求一次在线清单。顺序、图片链接和替代文字来自通过校验的图库，清单不可用时复用静态页面数据。图库年份筛选只影响下方网格。展馆始终可以选择整个相册的作品。

- 日常增删照片只需更新独立媒体站。改变开馆默认作品时，在 [hanging.json](../../../public/portfolio/gallery/hanging.json) 调整展位的 `photo`，保持 `ratio`，再更新资源指纹。访客用左右键或大图查看器的挂画按钮换图只对本次浏览生效。
- Cycles 烘焙的表面、受光、高光和投影数据不包含摄影作品。模型、材质或灯光变化时，从 `KANNMU_LOCAL_ROOT/site/portfolio/gallery` 运行本地烘焙并输出至任务工作树的 `public/portfolio/gallery`。仅提交浏览器需要的资产。无 WebGL 2 时保留空框海报、年份筛选和大图查看器，无脚本时依然可以通过普通链接看图。
- 运行 `python -B scripts/site/release/asset-versions.py --write` 后构建网站。用 `python -B scripts/site/portfolio/gallery-smoke.py http://127.0.0.1:4188 --channel msedge` 检查双语展馆、独立清单、旋转、八个展位、阅览桌、网格上墙和无 WebGL 回退。
