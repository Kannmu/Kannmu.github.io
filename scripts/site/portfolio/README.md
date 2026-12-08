# 摄影图库：导入、预览、发布

站点从[公开清单](../../../docs/_data/portfolio_photos.json)渲染 `/portfolio/` 和 `/zh/portfolio/`。Git 只保存清单、模板和维护代码，不保存新照片。图片路径由 **WebP 文件字节的 SHA-256** 生成，媒体域名单独配置在[站点配置](../../../docs/_config.yml)。不要把清单、原图、审阅材料或私有状态放在上传目录里。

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
- 原文件和归一化像素完全相同的只保留一份。相似构图只提示人工确认，不自动删。检查本地报告与对比图；`--review-decisions` 接受 `{ "replace_legacy": {"旧 id": "保留的 photo-… id"}, "exclude": ["不发布的 photo-… id"] }`，以私有对照表里的实际 ID 为准。决定保存在私有状态里，后续无需重传参数。未发布的衍生图留在私有 `.unlisted` 目录。
- 编写简洁、准确的 `alt.en` / `alt.zh`，只描述画面可见内容。已有描述随清单中的 ID 保留。确认没有误选、重复候选或损坏原图，再把生成清单复制到[站点清单](../../../docs/_data/portfolio_photos.json)。
- 备份私有状态、决定、旧图种子与最后一份清单。仅需要从零恢复这次迁移时，额外传 `--legacy-manifest "$media\private\legacy-seed.json"` 和 `--review-decisions "$media\private\review-decisions.json"`，并保证历史背景图和原批次可读。常规追加不读取历史原图。仅回放已保存状态时可省略 `--input-dir`。

离线导入测试：

```powershell
python -B -m unittest discover -s scripts/site/portfolio -p 'test_*.py'
```

## 发布顺序

1. **先确认允许公开这批衍生图**。只上传 `$media\public` 到独立的 Free Cloudflare Pages **Direct Upload** 项目。根目录只能有生成的 `_headers` 和 `photos`，后者只能包含清单列出的 WebP。核对 Free 上限（20,000 个文件，每个 25 MiB）。不要传 `$media`、原图或 `private`，不要绑定 GitHub 或开通 R2。
2. 已确认项目名及权限后，首次创建用 `wrangler pages project create kannmu-photography --production-branch main`，上传用 `wrangler pages deploy "$media\public" --project-name kannmu-photography --branch main`。在上传目录外运行 Wrangler；认证交给 CLI，不把凭据写进仓库。
3. 核实生产媒体域和清单路径一致，确认代表性大图与缩略图返回 200 `image/webp`、与文件名 SHA-256 相同，并按 `_headers` 返回长期 immutable 缓存。检查坏路径返回 404。**媒体未就绪时不要发布主站变更。**
4. 运行生产 Jekyll 构建、[站点检查](../release/check-site.py)、[站点外壳](../shell/site-chrome-smoke.py)和[加载回归](../shell/site-performance-smoke.py)，按[站点发布流程](../../../.agents/guides/git-workflow.md)更新主站。上线后验证两种语言、首图、首尾缩略与大图查看。
5. 追加图片时先上传包含此前现用资源的完整根目录，再更新主站清单。替换旧 URL 前考虑 HTTP 缓存中的旧页面。涉及撤回公开照片时，先停发并单独确认 CDN 和历史部署处理；长时间缓存不等同于可以即时撤回。

离线预览时用第二个 Jekyll 配置把 `photography_media_origin` 设为 `""`，在生成站点下链接或复制 `public/photos`（只在临时预览目录），再用[本地服务器](../preview/serve-site.py)启动。
