# 无限电台 / Infinite Radio

`/tools/infinite-radio/` 和 `/tools/infinite-radio/zh/` 共用 `standalone-tool` 与 `public/tools/infinite-radio/app.mjs`。这是**脚本演奏**，不是模型试听：没有模型文件、推理运行库、推理服务或录音上传。静态部署只需 `dist/`。工作区不开自动广告或站点按钮音。首次只显示播放键，播放后左上角菜单或 Esc 可回到共享外壳、指南、主题、语言和工具目录。

## 演奏与接入边界

- `score.mjs` 的 `openStream(seed)` 生成可复现的排练；`worker.mjs` 每次换台只建一个迭代器，串行拉取完整音符。首播与换台组合点击时间和随机量；笔形键显示当前种子，提交同一种子从头播放。种子不写入地址或持久存储。`infinite_radio_preview` 只读预览复用相同脚本，见公开 `llms.txt`。
- 事件 `{ seconds, voice, pitch, velocity, duration }`：首音相对零点的绝对秒数（5 ms 精度）、0–6 声部、MIDI 键号、力度、时长秒数。同刻按声部、键号递增，和弦可以跨批。声部依次为架子鼓、低音提琴、爵士吉他、三角钢琴、电钢琴、大提琴、中音萨克斯。GM 鼓 35–81 逐键取样不移调；旋律按最近采样移调。鼓组其余键用近邻音色，萨克斯是近似指法，琴键越界只折叠显示。
- `audio.mjs` 用 Web Audio 预调度并独立释音；同一批带 `at` 的事件经输出时间戳驱动 `stage.mjs` 或 `waterfall.mjs`。暂停淡出后挂起时钟，不重建乐谱。切台销毁旧 Worker，忽略迟到的消息，复用解码后的音色。模块 Worker、Web Audio、WebP、Canvas 2D 和原生 dialog 需现代浏览器。用 HTTP(S) 访问，不支持直接双击 HTML。
- 右上角瀑布键与立方体键切换视图，不新建演奏流。瀑布预看 `previewSeconds`（4 秒），只画已调度的音，流供应不足时不补假音。各轨独立映射到八个鼓垫或固定音区的小键盘，超出音区按八度折回。纵向 100 单位/秒，长度表示时值，深浅随力度变化，发声时键和音条变橙。点轨道可加宽，再点或按 Esc 复原。`miniatures.mjs` 手绘七件 SVG 器物，复用首页的 `.station-art` 配色和 136 × 104 坐标。
- 后续接模型时对照训练项目的 `CONTRACT.md`，只在 Worker 的生产端适配异步迭代器，按种子注入采样随机源，`return()` 释放会话。切勿在窗口线程的 WebMCP 预览里初始化模型；接入时同时更新预览、指南、元数据与许可声明。实测输出密度、延时、内存、权重下载与播出授权后才能替换。当前不读取训练目录。

## 重制资产（正常构建不需要）

从仓库根执行。`studio.py` 是七件乐器的 Blender 建模源，Cycles 透明正交渲染、投影同一份琴键、鼓面、指板与管键坐标。`pack.py` 把原帧和投影表转为 WebP 与 `instruments.mjs`，只发布这两种产物。独立图层在手机改排竖向舞台，点按只放大视图，不独奏。目录卡片复用 `catalog-art` 的 `exhibit` 取架子鼓透明全景。

```powershell
$tmp = Join-Path $env:TEMP ('infinite-radio-' + [guid]::NewGuid())
& 'D:\Software\Blender\blender.exe' --background --factory-startup --python-exit-code 1 --python scripts/tools/infinite-radio/studio.py -- "$tmp/frames" 42
python -B scripts/tools/infinite-radio/pack.py "$tmp/frames" # NumPy、Pillow (WebP)
python -B scripts/site/catalog/covers.py --out "$tmp/covers" infinite-radio
# 验看后复制 infinite-radio.webp 到 src/assets/catalog/，清理临时目录。
```

`samples.py` 使用 MIT 授权的 FluidR3 GM（Debian `fluid-soundfont-gm`，脚本核对原文件摘要）、FluidSynth 动态库、NumPy 和 PATH 中的 FFmpeg/libmp3lame。在本地渲染单音，生成 `studio.mp3` 和 `samples.mjs`，两者必须成对更新。保留 `public/tools/infinite-radio/LICENSE.txt` 中的原始版权和许可。不要提交原始音色库或动态库。

```powershell
python -B scripts/tools/infinite-radio/samples.py $fluidSynthLibrary $fluidR3GmSf2
```

## 登记与验收

双语路由在 `src/data/routes.json`；`src/data/site/` 中 `tools.json` 的 `generative / music`、`directory_illustrations.json`、`tool_guides.yml`、`tool_interfaces.yml`、`infinite_radio_runtime.json` 和 `tool_updates.json` 分管目录、预览、文案、运行清单与时间。改资源后更新指纹，按[工具通用流程](../../../scripts/tools/README.md)暂存、生成 UTC 日期、验收，按[发布流程](../../../.agents/guides/git-workflow.md)合入 master。

```powershell
npm ci
python -B scripts/site/release/asset-versions.py --write
node --test scripts/tools/infinite-radio/radio.test.mjs scripts/tools/directory-dates.test.mjs
npm run check:covers
npm run build
npm test
python -B scripts/site/release/check-site.py dist --new-since origin/master
python -B scripts/site/release/check-auto-ads.py dist
npm run preview -- --host 127.0.0.1 --port 4321
# 另一个终端，Python Playwright + Chromium
python -B scripts/tools/infinite-radio/browser-smoke.py http://127.0.0.1:4321
python -B scripts/site/shell/directory-smoke.py http://127.0.0.1:4321
```

专项测试检查长流、重播、采样与几何对应，实测解码后的非静音输出、七层动作、瀑布预告与发声时刻、跨视图暂停、连续换台、音量、资源失败重试、键盘与手机导航。人工对照浅深主题、横竖屏和近景，重点看和弦落键、弓弦接触、鼓点位置和换台淡入淡出。
