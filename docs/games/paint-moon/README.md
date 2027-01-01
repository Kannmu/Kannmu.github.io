# 给月亮刷漆 / Paint the Moon

`/games/paint-moon/`、`/games/paint-moon/zh/` 共用 `src/render/paint-moon.js`、`public/games/paint-moon/app.mjs` 与站点 Game 布局。指南在各自路径后加 `guide/`。对应文章见 `src/content/articles/{en,zh}/paint-moon.md`。使用原生 Canvas 2D、Pointer Events、dialog 和模块导入映射，无 GPU、框架或后端要求。场景不拦截页面全局按键；按住或拖动连刷，月面聚焦时空格和回车也能单刷、摘星。关闭或切到后台由共享引擎接管。

## 规则与持久化

- `rules.mjs` 只保存累计上漆量和当前等级，从几何级数价格表求剩余预算。刷子负责手动输入，四种设备负责每秒产量；每五级提升整件工具的等级系数。金星只在每个 32 秒窗口的第 16 至 23 秒可采一次，额外时间不补发星星。离线和在线共用 `advance`，一次离线结算最多 8 小时，满月后不自动重刷。
- `surface.mjs` 在 640 × 640 月盘里按像素中心划出 321,696 格。用定长 12,800 个无符号 32 位字保存位图。手刷按倾斜椭圆向外摊开，溢出部分和自动产量按同一固定顺序推进。一次结算最多扫过整张图，与离线秒数无关。`art.mjs` 只在第一次读取月面材质，之后比较前后位图，增量提交变化的行。相同着色函数用于收藏和重刷预览。
- 共享引擎的 key 是 `kannmu-games:paint-moon:save`，初始 schema 为 1。保存的位图、自动前沿、累计量、等级、收藏和成就必须相容。改动月盘、落漆顺序、历史价格、成就或目标厚度时要提供迁移与真实旧档回归。导出 JSON 供恢复，PNG 只含玩家的月面，不含界面或存档。导入和重置须确认；另一页改档时不会静默覆盖。
- 每轮提升 30% 基础产出，刷子至少能填一格。目标厚度依次是 1、2、4、7、12、20、33、54、86、128 滴/格，十轮后不再上调，六色三图案可自由重刷。每次重刷清空装备、当轮计时、月面及预算，保留累计统计、成就和收藏。

## 构建和验收

从仓库根执行，使用站点 Node 版本、Python 3.10+、Pillow 和 PyYAML。浏览器测试另需可由 Node 解析的 `playwright-core`（可通过 `NODE_PATH` 指向仓库外安装）和 Chromium，`CHROMIUM` 可指定浏览器路径，`SHOTS` 可选指向已建好的临时截图目录。

```sh
npm ci
node --test scripts/games/paint-moon/game.test.mjs tests/incremental.test.mjs
node scripts/games/paint-moon/balance.mjs
python -B scripts/site/release/asset-versions.py --write
python -B scripts/site/release/asset-versions.py
npm run check
npm run check:covers
node --test scripts/games/paint-moon/site.test.mjs
node --test scripts/site/articles/project-notes.test.mjs
node scripts/site/reuse/reuse.mjs check
python -B scripts/site/release/check-site.py dist --new-since origin/master
python -u -B scripts/site/preview/serve-site.py dist --port 0
# 另开终端，把实际回环地址赋给 ORIGIN
node scripts/games/paint-moon/browser.mjs "$ORIGIN"
```

`balance.mjs` 每次按等待时间和回本时间选择下一件工具，不计摘星和操作延迟。每秒两笔的估算为首轮约 12 分钟、十轮约 3.5 小时、收齐十八款约 8.4 小时；这是调参基线，不是玩家实测。浏览器回归从真实按钮进入，测中英文切换、刷新、键盘、触控、360px、主题、导出清档导回、拒绝及冲突；用真实规则生成中后期快照，经导入流程测试满月与重刷。

## 原创素材与复现

`luna.webp` 为程序绘制的虚构月面，噪声、撞击坑、放射纹及照明见 `scripts/games/paint-moon/terrain.py`，重绘另需 NumPy 和 SciPy。五件刷具为原创内联矢量图，导航和弹窗复用站点图标。`cover.webp` 截自游戏材质和 52% 自动涂层，无 HUD。目录图使用共享 `scene` 配方，配套文章通过 `project_page` 复用游戏目录图。无需重新生成素材即可构建。

```sh
python -B scripts/games/paint-moon/terrain.py
# 重新构建、预览，使 ORIGIN 上的材质与渲染模块为最新
npm run build
node scripts/games/paint-moon/cover.mjs "$ORIGIN"
python -B scripts/site/catalog/covers.py --out "$TMPDIR" paint-moon
# 审核后复制 paint-moon.webp 到 src/assets/catalog/，再刷新指纹并重新验收
```
