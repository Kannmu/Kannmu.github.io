# 织霞 · Skyloom

单键飞行游戏。[英文入口](https://kannmu.com/games/skyloom/)与[简中入口](https://kannmu.com/games/skyloom/zh/)由 `src/data/routes.json` 登记，共用 `Game.astro`、`src/render/skyloom.js` 和 `public/games/skyloom/`。目录条目见 `src/data/site/games.yml`。

## 玩法与实现

点「启程」或按 Enter 开始。按住空格键、↑、W、鼠标左键或触屏可以上升，松开就会俯冲。按 Esc、P 或点「暂停」可以停下，切到别的窗口也会自动暂停。暂停后可以点「继续」「重新飞行」或「返回标题」。

一局有三段，每段 12 道环。环逐段缩小，间隔逐段缩短，后两段还会随节拍起伏。游戏在龙头越过环心所在竖线时检查飞行高度。穿过 20 道就达到了日出的条件，仍要飞完最后一道环并等收尾结束，才会显示日出或长夜结局。

普通穿环得 100 分、蓄一格，正中内圈得 200 分、蓄两格。蓄力时错过一环，已经攒下的格数会清零。蓄满五格后变成金龙，接下来三道环的外圈加宽，命中时分数翻倍，内圈大小保持不变。36 道环全部正中可得 10,800 分。

结算时，如果站点声音已开、浏览器支持 Web Audio，并且这局至少穿过一道环，可以点「回听这段飞行」。主旋律以六倍速播放，漏环处休止，正中内圈时多一个装饰音。「保存画卷」会下载一张 1920 × 1080 PNG，图中有本局按 20 Hz 采样的轨迹和每道环的判定。轨迹不会上传或写入浏览器存储。

`flight.mjs` 以 120 Hz 固定步长模拟一局 54.7 秒的飞行。`app.mjs` 管理输入、飞行状态和站点声音开关，并通过共享 `gameStorage` 保存最高分。`music.mjs` 在玩家操作后用 Web Audio 合成五声音阶与泛音。`scroll.mjs` 用共享 `mixUint32` 生成四层山景和纸纹，`dragon.mjs` 在飞行中沿轨迹绘制龙身，`stage.mjs` 负责 Canvas 2D 场景、特效和画卷绘制。画卷用共享 `downloadFile` 下载。游戏不需要外置模型、音轨或专用 GPU。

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
