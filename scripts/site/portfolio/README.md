# 摄影图库：导入、预览、发布

浏览器打开 `/portfolio/` 或 `/zh/portfolio/` 时，会从 `https://photos.kannmu.com/catalog.json` 读取公开相册。清单读不到或 JavaScript 未启用时，站点用[仓库中的清单快照](../../../src/data/site/portfolio_photos.json)。日常更新 R2 后，浏览器下次打开相册就会读取新清单；要更新静态回退，仍需更新仓库快照并发布主站。原图、私有状态和审阅材料不进 Git，也不进公开上传目录。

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

## 发布到 R2

1. **先确认允许公开这批衍生图**。将 `$media\public` 中的 `catalog.json` 和清单列出的 `photos/<sha256>.webp` 同步到 `kannmu-photos-public`。保留相对于 `public` 的对象键，不加 `public/` 前缀。先上传图片，确认就绪后再更新清单。导入器生成的 `_headers` 是旧 Pages 用的，不上传到 R2。不要上传 `$media` 整个目录、原图、`private` 或审阅材料。
2. 上传时给图片设 `Content-Type: image/webp` 和 `Cache-Control: public, max-age=31536000, immutable`；给清单设 `Content-Type: application/json` 和 `Cache-Control: no-cache`。图片名是文件字节的 SHA-256；图片内容变了就用新名字，不覆盖同名图片来更新内容。公开桶的 CORS 允许 `https://kannmu.com` 和 `https://www.kannmu.com` 发出 GET、HEAD。
3. 用 `https://photos.kannmu.com` 验证：清单返回 200，内容和本地一致，类型和缓存头符合上一步。分别带两个允许的 `Origin` 请求清单，确认响应返回对应的 `Access-Control-Allow-Origin`。抽查大图和缩略图，确认返回 200、类型和缓存头正确、SHA-256 与文件名一致。确认不存在的对象返回 404。
4. 首次切换媒体域名或更改主站模板时，先做 Astro 生产构建，运行[站点检查](../release/check-site.py)、[站点外壳](../shell/site-chrome-smoke.py)和[加载回归](../shell/site-performance-smoke.py)（需 Playwright 和 PyYAML）。**媒体未就绪时不发布主站变更。** 旧 Pages 项目 `kannmu-photography` 暂留作回退，不再用于日常发布。

### 删除照片

在大图查看器中复制 `photo-…` 或 `bg-…` 编号；只有缩略图位置或文字描述时，先确认编号。把编号加入私有审核状态的 `exclude` 列表并重跑导入器。更新 R2 清单，再删除这张照片不再被其他条目引用的大图和缩略图对象；也要更新仓库的静态回退清单。

删除对象不会同时清掉 CDN 和浏览器缓存。撤回公开内容时，清除对应图片 URL 的 CDN 缓存，并检查旧 Pages 项目及其历史部署是否仍能访问这些图片。浏览器已缓存的图片可能保留一年，已下载的副本无法收回。

离线预览时，在临时项目副本的 `src/data/site.yml` 中把 `photography_media_origin` 设为 `""` 后构建。把 `$media\public` 中的 `catalog.json` 和 `photos` 复制到该副本的构建输出根目录，再用[本地服务器](../preview/serve-site.py)启动。

## 原图留存

原图用 [Windows 上传脚本](upload-originals.ps1)传到私有桶 `kannmu-photos-originals`，不传到公开桶，也不为私有桶绑定域名。先用 `-DryRun` 核对文件，再去掉它上传。请使用已登录的 `cf` CLI；脚本不保存凭据。

## 图库拼图

下方图库直接调用 [PhoLo 的布局 Worker](../../../public/js/pholo-layout.mjs)。[页面脚本](../../../public/js/site-portfolio.mjs)按可见照片的缩略图宽高分组，使用有序行和三联画，保留清单、键盘和大图浏览顺序。坐标按比例随容器缩放，跨屏宽档位、切换年份或更新清单时重新计算。单张、无脚本或 Worker 不可用时按原比例流式排列。无需重新导出图片。

重新构建 PhoLo 时同步检查 `layout.worker-*.js` 的文件名、[复用库](../reuse/catalog.json)和调用接口，更新站点指纹后运行下方浏览器验收。

## 三维展馆

两种语言共用 [模板](../../../src/render/site-content/portfolio.js)、[图库和大图查看器](../../../public/js/site-portfolio.mjs) 与 [展馆](../../../public/portfolio/gallery/)。浏览器只请求一次在线清单。顺序、图片链接和替代文字来自通过校验的图库，清单不可用时复用静态页面数据。图库年份筛选只影响下方网格。展馆始终可以选择整个相册的作品。

- 日常增删照片按上面的 R2 流程操作。改变开馆默认作品时，在 [hanging.json](../../../public/portfolio/gallery/hanging.json) 调整展位的 `photo`，保持 `ratio`，再更新资源指纹。访客用左右键或大图查看器的挂画按钮换图只对本次浏览生效。
- Cycles 烘焙的表面、受光、高光和投影数据不包含摄影作品。模型、材质或灯光变化时，从 `KANNMU_LOCAL_ROOT/site/portfolio/gallery` 运行本地烘焙并输出至任务工作树的 `public/portfolio/gallery`。仅提交浏览器需要的资产。无 WebGL 2 时保留空框海报、年份筛选和大图查看器，无脚本时依然可以通过普通链接看图。
- 运行 `python -B scripts/site/release/asset-versions.py --write` 后构建网站。用 `python -B scripts/site/portfolio/gallery-smoke.py http://127.0.0.1:4188 --channel msedge` 检查双语展馆、独立清单、旋转、八个展位、阅览桌、网格上墙和无 WebGL 回退。
