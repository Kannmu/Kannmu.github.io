# VM 轻量开发

在仓库根目录使用 `.node-version` 指定的 Node 24。日常构建和测试只需要 Node/npm；Python 3.12 用于按需的发布检查。无需安装浏览器、GPU 工具或 `scripts/tools/` 下的数据采集依赖。

```sh
npm ci             # 首次安装；锁文件变化后重跑
npm run dev        # 修改时用本地开发服务器
npm run test:unit  # 3 项源码检查，无需 dist/
npm run check      # 生产构建 + 全部 5 项根目录测试
npm run preview    # 可选：在本机预览 dist/，不用同时开 dev
```

`npm run build` 只生成 `dist/`；产物已是最新时，可用 `npm run test:smoke` 单独检查静态路由和文章输出，或用 `npm test` 跑单元和冒烟两组。没有 `dist/` 时请用 `npm run check`。本 VM 实测 Node v24.22.1 冷构建加测试约 41–42 秒，最高单个子进程 RSS 约 0.84–1.01 GiB，无需设置 `NODE_OPTIONS`。资源紧张时先停掉不用的 dev/preview，不要并行启动多个构建或浏览器回归。`node_modules/`、`dist/`、`.astro/` 和本地缓存均不入库。

日常用 `npm ci` 保持锁文件不变。仅在有意修改依赖时运行 `npm install`，建议使用 npm 11 并审查 `package-lock.json`；实测 VM 自带的 npm 10 会从锁文件移除部分平台的 `libc` 字段，而 npm 11 可正常安装并保留这些字段。

## 按改动选择额外检查

- 改公开路由、索引、站点地图或广告：先 `npm run check`，再运行 `python3 -B scripts/site/release/check-site.py dist` 和 `python3 -B scripts/site/release/check-auto-ads.py dist`。
- 改目录封面：按[封面制作说明](../scripts/site/catalog/README.md)运行 `npm run check:covers`。封面与上述发布脚本用到的 Python 包可在虚拟环境里安装（版本与 CI 一致）：

  ```sh
  python3 -m venv .venv
  . .venv/bin/activate
  python -m pip install PyYAML==6.0.3 Pillow==11.3.0
  ```

- 改资源、工具、游戏或训练场：按 [AGENTS.md](../AGENTS.md) 找领域指南和相应的 `scripts/` 测试。需要检查真实交互、性能或浏览器缓存时，优先让 [站点 CI](../.github/workflows/site-discovery.yml) 按改动运行 Chromium 回归；不要把 Playwright、GPU 验证或全量浏览器套件加进本机日常检查。

## 部署

本地构建不会发布。审查通过后按[发布流程](../.agents/guides/git-workflow.md)推送 `master`，GitHub Actions 和 Cloudflare Pages 会自动部署；两边的静态发布目录都是 `dist/`。在 GitHub Actions 和 Cloudflare Pages 分别确认状态，不提交本机生成的 `dist/`。
