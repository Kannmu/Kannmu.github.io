# Ladder to the Moon / 用梯子登月

`/games/ladder-moon/`、`/games/ladder-moon/zh/` 共用 `src/render/ladder-moon.js`、`public/games/ladder-moon/app.mjs`，游戏内的站点 Dock 负责语言与主题。`guide/` 用 `src/render/ladder-moon-guide.js`；`src/content/articles/{en,zh}/ladder-moon.md` 通过 project notes 与游戏互链。全部游戏目录按[接入规范](../shared/incremental/README.md)从游戏清单读取卡片。

## 规则、存档与平衡

- `rules.mjs` 是唯一规则表。米数只增不减，建材余额等于向下取整的米数减去各队累计花费。每级单价为首价乘以 1.24 的当前等级次方再向上取整；批量买入与逐级等价，每十级整队翻倍。自动速度也影响每次垫高。彗星消耗完整充能，离线最多只需积分加速段与常速段，着陆时按精确抵达时间截断。
- 共享引擎负责时钟、8 小时离线上限、存储、校验、导入、导出与冲突保护。键 `kannmu-games:ladder-moon:save`，初始 schema 1，无更早的公开档。升级 schema 时须加旧档 fixture 与迁移。重爬清掉本轮高度、施工队、充能与本轮计时，继承总用时、离线时长、点击、彗星次数、最佳用时和成就；返航次数决定倍率。
- `rules.test.mjs` 用开局点 20 次、每 120 秒按高阶优先买到上限、不主动加速的策略跑两轮。首轮应在 3–4 小时内到达，能买齐十种施工队；二轮不超过首轮的 60%。实际时长随购买、点击与离线节奏改变。
- 画面由 `scene.mjs` 用 Canvas 2D 绘制；需要现代浏览器的 Path2D、roundRect、ResizeObserver、原生 dialog。天空以对数与线性高度混合定位，月面附近再留出着陆空间；下方分段进度条为线性。尊重减少动态效果偏好。页面隐藏即进入离线模式，Esc 关闭面板，不暂停生产。

## 素材和构建

场景、宇航员、设施线稿和文章图例皆为本游戏原创；控制图标来自站点 sprite。没有外链素材、服务器存档或 GPU 要求。分享图 `public/games/ladder-moon/cover.webp` 取自实际无 HUD 场景：在本地预览页使用 Chromium、1200 × 630、DPR 1、减少动态效果，给空白同源页面的全屏 canvas 调用 `scene(canvas)({height:200000, levels:[12,10,6,5,2,1], burn:0})`，等 ResizeObserver 后保存 PNG，用 Pillow `Image.open(...).save(..., quality=93)` 编码 WebP。目录图例经 `recipes.py` 中 `scene` 配方生成，仅复制审核后的 `ladder-moon.webp` 到 `src/assets/catalog/`。

在仓库根执行（Node 22.23.4+、Python 3.12、Pillow、PyYAML）：

```sh
npm ci
python -B scripts/site/catalog/covers.py --out "$TMPDIR" ladder-moon
python -B scripts/site/release/asset-versions.py --write
python -B scripts/site/release/asset-versions.py
node --test scripts/games/ladder-moon/rules.test.mjs
npm run check:covers
npm run check
node scripts/site/reuse/reuse.mjs check
python -B scripts/site/release/check-site.py dist --new-since origin/master
python -u -B scripts/site/preview/serve-site.py dist --port 0
```

另开终端将 `$ORIGIN` 设成打印的回环地址。`node scripts/games/ladder-moon/browser.mjs "$ORIGIN"` 使用 Playwright Chromium（也可用 `PLAYWRIGHT_MODULE` 指向 playwright-core 入口、`CHROME` 指向本机浏览器）。覆盖桌面键盘与 360px 触控、深浅主题、刷新与切换语言、页面挂起恢复、拒写、双标签冲突、导出清档导回、登月与取消返航。另跑 `python -B scripts/site/shell/directory-smoke.py "$ORIGIN"` 检查目录，必要时传 `--chromium`。
