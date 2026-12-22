# 织霞 · Skyloom

单键飞行游戏。[英文入口](https://kannmu.com/games/skyloom/)与[简中入口](https://kannmu.com/games/skyloom/zh/)由 `src/data/routes.json` 登记，共用 `Game.astro`、`src/render/skyloom.js` 和 `public/games/skyloom/`。目录条目见 `src/data/site/games.yml`。

## 玩法与实现

- 选择「启程」或按 Enter 开始。按住空格、↑、W、鼠标左键或触屏上升，松开俯冲。Esc、P 或暂停按钮暂停与继续；失焦自动暂停。暂停后可重飞或返回标题。
- `flight.mjs` 以 120 Hz 固定步长模拟，总时长 54.7 秒。三段各 12 环，逐段加速、缩小，后两段的环随节拍起伏。以龙头越过环心所在竖线时的高度判定。穿过 20 环即达标，最后一环后才进入日出或长夜结局。
- 普通穿环得 100 分、蓄一格，正中内圈得 200 分、蓄两格。失手清空蓄力；蓄满五格变金龙，接下来三道环外圈增宽，分数翻倍，内圈不变。全程正中得 10,800 分。
- `app.mjs` 管理输入、状态和站点声音开关。只通过共享 `gameStorage` 保存最高分。`music.mjs` 在玩家操作后用 Web Audio 合成五声音阶与泛音。开声且至少穿过一环时可以在结算页以六倍速回听主旋律，漏环处休止，正中带装饰音。
- `scroll.mjs` 用共享 `mixUint32` 生成四层山景和纸纹，`dragon.mjs` 沿轨迹绘制龙身，`stage.mjs` 组织 Canvas 2D 场景和特效。结算时将本局 20 Hz 采样轨迹及判定绘入独立 1920 × 1080 PNG，用共享 `downloadFile` 下载。轨迹不上传、不持久化。没有外置模型、音轨或专用 GPU 要求。

## 构建和验收

在仓库根执行。使用站点要求的 Node.js、Python 3.12、PyYAML、Pillow、Playwright 与 Chromium（`python -m playwright install chromium`）。没有单独的游戏打包步骤。修改 CSS 或模块后先用 `python -B scripts/site/release/asset-versions.py --write` 刷新指纹，新增模块需同步两条路由的 `game_versioned_imports`。

```powershell
npm ci
node --test scripts/games/skyloom/flight.test.mjs
python -B scripts/site/release/asset-versions.py
npm run check:covers
npm run build
$env:AGENT_DISCOVERY_SITE_DIR = (Resolve-Path dist).Path
node --test scripts/site/discovery/agent-discovery.test.mjs
python -B scripts/site/release/check-site.py dist --new-since origin/master
python -B scripts/site/release/check-auto-ads.py dist
python -u -B scripts/site/preview/serve-site.py dist --port 0
```

另开终端，将 `$origin` 设为服务打印的实际回环地址。烟测在 1280 × 800 与 360 × 800 的 Chromium 上检查首帧、控件、输入、语言切换和目录导航，再仅在测试页替换帧时钟，用按键事件跑完胜负两局，核对判定、合成音、回听、导出与重试。截图用于人工核对两种主题及布局。

```powershell
$qa = Join-Path $env:TEMP ('skyloom-' + [guid]::NewGuid())
python -B scripts/games/skyloom/smoke.py $origin --frames $qa
python -B scripts/site/shell/directory-smoke.py $origin
python -B scripts/site/catalog/covers.py --out $qa --origin $origin skyloom
```

封面取自标题页无 UI 的 `#scroll` 画布。`scripts/site/catalog/recipes.py` 的 `FRAMES` 配方以 960 × 650 取景，裁切 `(156, 110, 933, 544)`，复用 `scene`。动画相位会略有不同，确认龙首、日轮与远塔可辨后只替换 `src/assets/catalog/skyloom.webp`，重新构建并检查目录。
