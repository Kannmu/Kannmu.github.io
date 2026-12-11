# Spatial Soundfield / 空间声场

通用要求见[工具开发与发布](../../../scripts/tools/README.md)。双语入口共用[受管外壳](../../../src/render/static-tools/shells/spatial-soundfield.js)。

## 离线验收

更新声场模块或样式后，递增 [Service Worker](../../../public/tools/spatial-soundfield/sw.js) 的 `CACHE` 版本。新增运行时模块也需列入 `SHELL`，录音只在实际播放时缓存。替换已发布的录音时使用新文件名，同时更新声源映射及署名页。

用 HTTPS 或 localhost 打开已构建的站点。在安装 Playwright 和 Chromium 的环境中，从仓库根运行 `python -B scripts/tools/spatial-soundfield/spatial-soundfield-smoke.py http://127.0.0.1:4000`，可加 `--channel msedge` 使用本机 Edge。测试检查播放前不下载录音，再切断网络，从另一语言的页面恢复混音并验证录音解码与音轨输出。状态与音频处理的测试用 `node --test scripts/tools/spatial-soundfield/spatial-soundfield-state.test.mjs`。
