# 暂存台 / Kannmu Stash

暂存台使用共享 `standalone-tool` 外壳和原生 JavaScript。英文与简体中文页面在同源下共用一份 IndexedDB。需求见 [PRD](../../../scripts/tools/kannmu-stash/PRD.md)，面向用户与工具调用方的入口见 [llms.txt](../../../public/tools/kannmu-stash/llms.txt)。

## 开发与构建

可在忽略的 `local/tools/kannmu-stash/` 下维护原生源文件。以当前发布文件重建本地目录时，将 [app.js](../../../public/tools/kannmu-stash/app/app.js) 存为 `main.js`，将 [style.css](../../../public/tools/kannmu-stash/app/style.css) 和 [assets](../../../public/tools/kannmu-stash/app/assets) 保持原相对位置。清单 `tool.json` 取 [tools.json](../../../src/data/site/tools.json) 中相同 ID 的条目。运行时 ESM 与 CSS 入口统一登记于 [`src/data/site/stash_runtime.json`](../../../src/data/site/stash_runtime.json)；该文件驱动 Astro import map、依赖指纹、SVG 图标地址与离线缓存。增删模块、样式或图标时同步维护该清单、`src/render/pages/tools/kannmu-stash/sw.js` 和共享资源目录；更改布局或共享工具壳时同时验证普通工具页面。新增通用提示条、按键样式及 PNG 剪贴板写入时复用 `public/tools/shared/` 的正式入口与复用库目录。站点构建与预览参见 [通用指南](../../../scripts/tools/README.md)。

## 数据行为

- 录入按原始字节计算 SHA-256。重复粘贴会定位现有条目，手动新建的空白条目拥有独立 ID。搜索覆盖原件、修改态、表格、文件名与备注。
- 列表每批显示 36 条，从 `items_meta` 读取文本和缩略图。打开详情、复制、下载或备份时，从 `items_blobs` 读取原始文件。重新加载后，可以在同一条目里用「当前」查看最后保存的编辑状态，也可以切回「原件」。编辑历史只在打开这次详情期间有效。
- 删除后 5 秒内可以撤销。按时间清理时，会根据条目的最后使用时间判断并跳过收藏项。覆盖恢复会再次请求确认。应用先校验 ZIP，再用一个 IndexedDB 事务恢复数据。
- 单条文本最多 4 MiB，单个文件最多 64 MiB，单份备份最多 256 MiB。要编辑图片，文件须在 32 MiB 以内，长边不超过 8192 像素，总像素不超过 2400 万。SVG 图片编辑另有 2 MiB 的限制。超过图片编辑限制或无法解码的图片仍可作为普通文件保存，前提是符合文件大小限制。编辑动画时只用第一帧；下载原件和备份时保留原格式。导出 WebP 需要浏览器支持 WebP 编码。
- 图片裁切和打码只对编辑后的输出生效。要分享处理过的图片，切到「当前」点「下载」，然后检查下载的图片。备份保留完整原图。CSV 和 TSV 会保留单元格原文。把来源不可信的内容导入电子表格时，请按文本格式导入。
- HTTPS 或 localhost 启用剪贴板和离线安装。直接粘贴、拖放和选取本地文件可在剪贴板读取受限时继续录入。网页图片拖拽若只提供远程地址，保存为链接，不下载远程原图。链接仅在用户主动打开时跳转。浏览器清理站点数据可移除暂存内容。
- 文件与图片按原始字节保存在 IndexedDB；本地存储对 Blob/File 序列化不兼容的浏览器也使用 ArrayBuffer 持久化，并在读取时还原。隐私窗口仍可能在退出时清除数据。请在常规浏览器配置中保存重要内容，并定期导出备份。

## 验证

```sh
node scripts/site/reuse/reuse.mjs check
node --test scripts/site/reuse/*.test.mjs scripts/tools/cli.test.mjs scripts/tools/kannmu-stash/model.test.mjs
npm run build && npm test
python -B scripts/tools/kannmu-stash/smoke.py <Astro 构建目录> --strict-perf --native-clipboard --webkit-storage
```

完整浏览器验收需要 Playwright Chromium 与 WebKit，使用练习数据验证双语、剪贴板事件、索引、非破坏式编辑、ZIP 恢复和断网重载。`--strict-perf` 检查 500 条的交互就绪时间与 2,000 条的搜索延迟；该回归覆盖 SVG 安全白名单、图形/源码切换、PNG/JPG/SVG 分辨率与下载、真实 Chromium PNG 剪贴板、Toast 与撤销时效、桌面/窄屏/横屏/触控、运行时资源和双语离线切换。编辑器回归检查实时绘制、控制柄/裁剪、缩放、连续标注、Escape 分层返回以及保存后缩略图持久化。
