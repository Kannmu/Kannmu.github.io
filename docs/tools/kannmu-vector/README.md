# Kannmu Vector

通用要求见[工具开发与发布](../../../scripts/tools/README.md)。两种语言的入口共用 [应用模块](../../../public/tools/kannmu-vector/app/app.js) 与 [Service Worker](../../../src/render/tool-studio-worker.js)。

## 本地创作工具验收

从仓库根目录执行 `node --test scripts/tools/shared/local-studio.test.mjs`，其中覆盖字形转曲、布尔、闭环填色、撤销及空间索引。构建 Astro 后，安装 Python Playwright 和 Chromium，再运行：

```sh
python -X utf8 -B scripts/tools/shared/local-studio-smoke.py <构建目录> --tools vector
```

测试启动临时回环 HTTP 服务，安装 PWA，清空浏览器 HTTP 缓存、断网并往返两个语言路由，用真实画布和 IndexedDB 检查恢复。完整包体积按双语 HTML、所有安装资源、公共外壳及 worker 逐文件 gzip 后相加。分别衡量首屏画布、挂载完成与稳态帧率。
