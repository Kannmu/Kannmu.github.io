# Spatial Soundfield / 空间声场

通用要求见[工具开发与发布](../../../scripts/tools/README.md)。双语入口共用[受管外壳](../../../src/render/static-tools/shells/spatial-soundfield.js)。

## 播放、分享与保存

打开「场景」选择一套预设。戴耳机时，在「声音设置」里把「输出方式」设为「耳机（3D）」。点一个声源可以打开它的设置，点「独奏」就能单独听这一路。拖动声源比较方向和距离时，可以在声场图上确认它相对于听者的位置。

「分享」链接只带内置声源和场景设置。导入的音频文件保存在当前浏览器里，输出方式和耳机校准也留在本机。「场景」里的「导出 JSON」可以保存当前声场和已保存的场景库；导出的文件只引用本地录音，不包含音频本身。

## 离线验收

站点构建会为[离线工作线程](../../../src/render/pages/tools/spatial-soundfield/sw.js)生成缓存标识。新增运行时模块时，将其请求路径列入预缓存清单。工具只会在播放时请求并缓存用到的内置录音。要在断网时打开场景，请先联网播放，并等双语页面和所需录音缓存完成。替换已发布的录音时使用新文件名，并更新声源映射和署名页。

用 HTTPS 或 localhost 打开已构建的站点。在安装 Playwright 和 Chromium 的环境中，从仓库根运行 `python -B scripts/tools/spatial-soundfield/spatial-soundfield-smoke.py http://127.0.0.1:4000`，可加 `--channel msedge` 使用本机 Edge。测试检查播放前不下载录音，再切断网络，从另一语言的页面恢复混音并验证录音解码与音轨输出。状态与音频处理的测试用 `node --test scripts/tools/spatial-soundfield/spatial-soundfield-state.test.mjs`。
