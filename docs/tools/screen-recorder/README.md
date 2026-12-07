# 屏幕录制 / Screen Recorder

- 入口：`/tools/screen-recorder/`（英文）、`/tools/screen-recorder/zh/`（简体中文）。共用 `standalone-tool`、`boot.js`、站点主题、图标、按钮和视频下载运行时。
- 源码：主工作树的 `local/tools/screen-recorder/main.js`、`style.css`、`tool.json`；不依赖 npm 包或构建器。发布入口 [app.js](app.js) 是 `main.js` 的原样复制。用 `KANNMU_LOCAL_ROOT` 指向主工作树的 `local/`，从任务工作树运行 `node scripts/tools/cli.mjs publish screen-recorder`。全面重发时，发布器会保留清单 `machine.context` 已登记的 [llms.txt](llms.txt)。如果构建提供了新的根级 `llms.txt`，以新文件为准。如果两处都缺失，发布会在替换旧目录前失败。只修改运行逻辑或样式时，可直接同步相应的原生文件。目录资料、双语教程和更新时间在站点清单维护；截取的目录封面和 alt 文本按工具通用指南登记。
- 媒体边界：HTTPS 或 localhost，桌面浏览器需要 `getDisplayMedia` 和 `MediaRecorder`。由浏览器决定可分享的画面及音频，控件选项只是偏好。分辨率和帧率是上限，且不会强行拉伸或放大。原生录制格式检测失败时可选自动格式；MP4 优先。双路音频只混到录制流，不回放到扬声器。暂停不计入录制计时；共享被系统结束时，页面尝试保存已有内容。
- 共享实现：已有媒体流的录制、格式回退和混音复用 [media-stream-recording](../shared/media-stream-recording.mjs)；WebM 封装的时长修补复用 [webm-duration](../shared/webm-duration.mjs)。请求屏幕和麦克风权限、格式优先级、文件大小限制和界面状态由录屏工具决定。
- 生命周期：常规设置可保存在本机；不保存设备 ID、媒体或权限。媒体片段留在当前页面，达到约 500 MB 就收尾（分片回调可能滞后），不支持跨刷新恢复。正式构建的双语录制页不执行第三方广告脚本。WebM 原样保留媒体分片；仅在可安全写入原有头空间时填充时长，不会拿未知封装冒险或重编码。
- 可操作接口：WebMCP 仅注册 `plan_screen_recording`，和 UI 共用纯预设计算。权限、录制和下载只能由人操作。使用 [机器参考](llms.txt) 理解输入输出。

## 验收

```sh
node --test scripts/tools/screen-recorder/plan.test.mjs scripts/site/reuse/media-stream-recording.test.mjs scripts/site/reuse/webm-duration.test.mjs
node scripts/tools/cli.mjs check
python -B scripts/tools/screen-recorder/smoke.py http://127.0.0.1:PORT
python -B scripts/tools/screen-recorder/smoke.py http://127.0.0.1:PORT --mode native --cover-output TEMP_COVER.webp
```

先使用[站点预览](../../../scripts/site/preview/README.md)构建并运行本地服务。专项浏览器测试依赖 Python Playwright 与 Chromium，全部用无头模式，不打开窗口。真实模式使用完整的 Chromium，并自动选择无隐私的本地测试标签页，不访问真实桌面；输出封面还需 Pillow。导出后再按[封面指南](../../../scripts/tools/README.md#目录封面必需)登记图片文件。需要验证实际设备时，单独在目标系统用一次性空白窗口或测试画面检查整个屏幕、应用窗口及系统音频权限。
