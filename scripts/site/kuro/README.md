# Kuro：固定半身像

`src/render/site-content/kuro.js` 只画一次海报，`intro.mjs` 在点击后才引入 `dock.mjs`。讲解页调用 `commentator(anchor, lines)`，返回的函数接收事件名、参数和可选的新宿主。文章以正文 Range 驱动字幕与跟读。使用宿主现有留白，不引入对话框。名字始终是 Kuro；普通话读音只在合成器内部处理。维护工具页见 `docs/tools/kuro/README.md`。

## 构建和换图

正常构建仅需 `npm ci`、`npm run build`。Astro 在 `dist/js/kuro/` 生成清单、许可文件和带指纹的资源。`build.mjs` 从 `KURO_MOVES` 指定的 ONNX 文件、系统临时缓存或上游按 SHA-256 校验获取 motion。若下载失败则只使用 Callable 口型，不做头部动作；完整验收要求清单中有 `moves`。模型权重、学习环境和原图不进 Git。站内绿豆引擎不随头像单独分发。许可及改动见 `public/js/kuro/CHANGES.md`。

换图才需离线学习。创建独立的 TEMP 工作目录，只放授权的 `kuro.webp`（1600²）和 `sheet.png`（1152 × 864，四列三行）。安装 Git、curl、Node、Python、Pillow、Playwright 与 Chromium。从该目录运行：

```text
python -B <仓库绝对路径>/scripts/site/kuro/rebuild.py
```

脚本校验 Pocket Avatar v1.7.1，下载离线学习所需子集，使用原图和配准后的 WIDE 重新编码；仅输入未变时复用本地 made。`atlas.ts` 用 Pen 烘焙开口和圆唇双轴，`finish.py` 将十格嘴型、歪头角度和强调眼神配回同一人物。改变构图先改 `expressions.py` 配准和 `finish.py` 遮罩，同时同步 `draw.mjs` 的 GPU/Canvas 坐标。检查 `poster.webp`、`blink.webp`、`tiles.webp`、`condition.json` 和目录封面，重新构建、检查后清理 TEMP。

## 验收

构建后开一个本地预览，另开终端测试。探针额外需要 psutil、ffprobe；可加 `--output` 指向 TEMP 中的 WebM。用真机另查 iOS 静音键和 Safari 会话，桌面模拟不算真机。

```text
python -B scripts/site/preview/serve-site.py dist
python -B scripts/site/kuro/smoke.py http://127.0.0.1:4188 --channel chrome
python -B scripts/site/kuro/probe.py http://127.0.0.1:4188 --channel chrome
python -B scripts/site/kuro/probe.py http://127.0.0.1:4188 --channel msedge
python -B scripts/site/kuro/probe.py http://127.0.0.1:4188 --cpu
```

Windows 本地回环、冷浏览器，普通话「你好，我是 Kuro。我们一起来听一段文章。」。时间为点击至软件开始播放及首张说话帧，非扬声器出声测量。fps 计合成提交，不计空 rAF；RSS 每约 100 ms 采样整个浏览器进程树，共享页可能重复，不是 Kuro 独占内存。CPU 档禁用 WebGPU，使用 WASM 推理与 Canvas 2D，未强制关闭浏览器的 2D 硬件加速。

|路径|开始播放 ms|首张说话帧 ms|fps|RSS 峰值 MB|
|---|---:|---:|---:|---:|
|Chrome WebGPU|708|712|55.5|829|
|Edge WebGPU|698|710|55.9|775|
|Chromium Canvas|668|678|60.0|588|

三次样片均为 92 帧，每帧间隔 40 ms。真实工具页分别用新浏览器上下文从点击至播放结束测得中文 10,805,824 B，英、日各 11,943,870 B（不含点击前页面）。下面是独立 Chrome 模块探针，包含静态海报、响应头及 Worker，不含导出专用 mux。响应头和换行会随服务器、平台变化。总计 **10,804,430 B**。

|资源|响应字节|
|---|---:|
|`js/kuro/assets/moves-7c9b233bda783c60.bin`|4283049|
|`js/kuro/assets/wasm-c3c9024ba5d62ee0.bin`|3827577|
|`js/kuro/assets/mouth-b3a31c87f217b859.bin`|2225412|
|`js/kuro/assets/atlas-b821f61d27f0de6f.webp`|171342|
|`js/tts/lvdou-89kb.lvd`|89366|
|`tools/kannmu-culling/runtime/ort/ort.wasm.min.mjs`|53926|
|`tools/kannmu-culling/runtime/ort/ort-wasm-simd-threaded.mjs`|24992|
|`js/kuro/assets/engine-0364796fa3b49a11.mjs`|21482|
|`js/tts/lvdou.wasm`|16309|
|`js/tts/g2p.wasm`|13262|
|`js/kuro/kuro.mjs`|12933|
|`js/kuro/poster.webp`|12153|
|`js/tts/g2p.zg2u`|10521|
|`js/tts/tts.mjs`|7403|
|`js/kuro/assets/config-e47f334b97bcc39e.bin`|7318|
|`js/kuro/worker.mjs`|6519|
|`js/kuro/draw.mjs`|5488|
|`tools/shared/runtime.js`|3593|
|`js/tts/engine.mjs`|3264|
|`js/kuro/manifest.json`|2086|
|`tools/shared/verified-bytes.mjs`|1907|
|`tools/shared/onnx-wasm.mjs`|1291|
|`js/fetch-json.mjs`|1131|
|`js/tts/worker.mjs`|943|
|`js/browser-utils.mjs`|754|
|`tools/shared/sha256.mjs`|409|
