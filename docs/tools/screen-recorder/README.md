# 屏幕录制 / Screen Recorder

- 入口：`/tools/screen-recorder/`（英文）、`/tools/screen-recorder/zh/`（简体中文）。共用 `standalone-tool`、`boot.js`、站点主题、图标、按钮和视频下载运行时。
- 源码：主工作树的 `local/tools/screen-recorder/main.js`、`style.css`、`tool.json`；不依赖 npm 包或构建器。发布入口 [app.js](../../../public/tools/screen-recorder/app.js) 是 `main.js` 的原样复制。更新原生文件后同步到 `public/tools/screen-recorder/`，用 `npm run build` 生成发布页面。目录资料、双语教程和更新时间在站点清单维护；目录使用 `video` 操作符号，不截取录屏内容。
- 浏览器要求：请在 HTTPS 或 localhost 上打开录制页。桌面浏览器需要支持 `getDisplayMedia` 和 `MediaRecorder`，可分享哪些画面和声音取决于浏览器和系统。分辨率和帧率是请求的上限，工具不会拉伸或放大画面。如果无法手动选择录制格式，可以把「文件格式」设为「自动」，工具会先尝试 MP4。
- 共享实现：已有媒体流的录制、格式回退和混音复用 [media-stream-recording](../../../public/tools/shared/media-stream-recording.mjs)；WebM 封装的时长修补复用 [webm-duration](../../../public/tools/shared/webm-duration.mjs)。请求屏幕和麦克风权限、格式优先级、文件大小限制和界面状态由录屏工具决定。
- 数据保存：常规设置可以留在本机。工具不会保存设备 ID、媒体或共享权限，也不会上传录制内容。媒体片段暂存在当前页面，达到约 500 MB 会停止录制；浏览器可能延后交付最后一批片段。刷新后无法恢复。正式构建的双语录制页不执行第三方广告脚本。保存 WebM 时保留原有媒体分片，只有文件头里有合适的空间才会补写时长。整个过程不重新编码。
- 可操作接口：WebMCP 仅注册 `plan_screen_recording`，和 UI 共用纯预设计算。权限、录制和下载只能由人操作。使用 [机器参考](../../../public/tools/screen-recorder/llms.txt) 理解输入输出。

## 试录和下载

想只录讲解，可以勾选「麦克风」，让「共享声音」保持关闭。还要录标签页本身的声音时，再勾选「共享声音」，并在浏览器弹窗中打开「共享音频」（如果有这个选项）。两路声音都可用时，工具会把它们混合到录制流中，混合后的声音不会从扬声器放出来。

可以先试录几秒，点「停止」后回放，检查两路声音的音量。正式录制时，暂停不计入录制时长。如果系统在中途停止共享，页面会尝试保留已录部分。录完用「下载视频」保存文件，再刷新或离开页面。

## 验收

```sh
node --test scripts/tools/screen-recorder/plan.test.mjs scripts/site/reuse/media-stream-recording.test.mjs scripts/site/reuse/webm-duration.test.mjs
npm run build && npm test
python -B scripts/tools/screen-recorder/smoke.py http://127.0.0.1:PORT
python -B scripts/tools/screen-recorder/smoke.py http://127.0.0.1:PORT --mode native --cover-output TEMP_COVER.webp
```

先使用[站点预览](../../../scripts/site/preview/README.md)构建并运行本地服务。专项浏览器测试依赖 Python Playwright 与 Chromium，全部用无头模式，不打开窗口。真实模式使用完整的 Chromium，并自动选择无隐私的本地测试标签页，不访问真实桌面；浏览器测试输出仅用于本机验收，不作为目录图例。新建或改变目录图形时按[卡片封面指南](../../../scripts/tools/README.md#目录图例必需)登记 motif。需要验证实际设备时，单独在目标系统用一次性空白窗口或测试画面检查整个屏幕、应用窗口及系统音频权限。
