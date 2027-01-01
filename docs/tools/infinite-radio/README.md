# 无限电台 / Infinite Radio

`/tools/infinite-radio/` 和 `/tools/infinite-radio/zh/` 共用 `standalone-tool` 与 `public/tools/infinite-radio/app.mjs`。静态部署只需 `dist/`；浏览器用专用 WebAssembly SIMD 内核在本地运行 Continuo，不上传种子、不请求远端推理，不使用脚本补音。工作区不开自动广告或站点按钮音。顶部复用原生工具的 `tool_back` 目录链接、标题和快速上手，开屏和加载时保留站点 Dock。底栏从左到右依次为菜单、「输入种子」、「随机换台」、「播放」或「暂停」、视图切换和「音量」。乐器近景用音量键的位置显示「回到乐队」。演奏时，点菜单可展开站点 Dock，找到主题、语言和站内导航。没有打开的指南或放大的乐器、轨道时，也可以按 `Esc` 展开或收起 Dock。页面顶部的工具目录入口一直可用。

## 演奏与接入边界

- `source.mjs` 在播放键收到指针或焦点时预热模块 Worker 和小型解码器；只有播放或 WebMCP 预览才取模型和 WASM。`worker.mjs` 并行加载同源模型和专用 WASM 内核，复用 `../shared/verified-bytes.mjs` 校验各自的完整字节数与原始 SHA-256。模型下载期间编译内核，核对音源指纹后将权重写入常驻 WASM 内存。模型加载或推理出错时销毁 Worker，重试强制重新取文件。音源、图片或音频上下文失败保留已加载的模型。无脚本回退。
- 点击首播键后，刻度盘与原生进度条显示整体准备进度，不估算剩余时间。模型和 WASM（约 26.2 MB，传输压缩前）按已读字节占 80%，前四秒音乐按生成时长占 15%，对应录音、图片和音频上下文就绪占最后 5%。等待音色时可并行生成到首个 4 秒窗，未就绪前不调度音源。WebMCP 预览不显示进度条；首播沿用当前 Worker 的下载进度。起播或失败时收起，换台和中途缓冲只在底栏播放键外显示进度环。
- 首播与换台组合点击时间和随机量；笔形键显示当前种子，提交同一种子从头播放。种子不写入地址或持久存储。文字按 Unicode 码点哈希，由 `mixUint32` 驱动导出解码器的随机源。同一导出、设备和运行时可按种子复现。Worker 串行执行推理。换台原位重置相位与缓存，复用模型权重和内核。播放前的预览借用常驻内存，有演奏流时的预览临时创建独立实例。两种预览均使用独立随机状态，见公开 `llms.txt`。
- 事件 `{ seconds, voice, pitch, velocity, duration }`：相对首音的秒数（基础时间单位 5 ms，另有细微演奏偏移）、0–6 声部、MIDI 键号、力度、时长秒数。起音时间非递减，和弦可以跨批。声部依次为架子鼓、低音提琴、爵士吉他、三角钢琴、电钢琴、大提琴、中音萨克斯。GM 鼓 35–81 逐键取样不移调；旋律按最近采样移调。鼓组其余键用近邻音色，萨克斯是近似指法，琴键越界只折叠显示。
- `audio.mjs` 每批拉取 12 音，先缓冲至少 4 音乐秒，按 Web Audio 时钟预调度并独立释音。等下一起音出现且整个和弦解码就绪才调度，后续分片等待不会阻塞更早的完整和弦。推理落后时等待满一窗再续播，不补音、不换种子。同一批带 `at` 的事件经输出时间戳驱动 `stage.mjs` 或 `waterfall.mjs`。暂停淡出后挂起时钟并停止新请求，保留演奏与缓存。切台淡出已响的音，取消未响的音，忽略迟到的消息，复用已下载的音源包与最近解码的音色。需 HTTPS 或 localhost、Web Crypto、模块 Worker、WASM SIMD、Web Audio、WebP、Canvas 2D 与原生 dialog。
- 「乐器舞台」随本轮乐器准备就绪逐个显示声部，并重新排位。点「音符瀑布」切去看音条，点立方体图标「乐器舞台」切回来，两个视图共用当前演奏流。瀑布最多提前显示 `previewSeconds`（4 秒）内已经排好播放时间的音，其他位置留空。每列把音符画在八个鼓垫或固定音区的小键盘上，超出音区的音按八度折回显示。音条在纵向每秒移动 100 个绘图单位，长度表示时值，透明度随力度变化。音符响起时，对应的键和音条会变橙。点一列可加宽，再点同一列或按 `Esc` 恢复原宽。`miniatures.mjs` 手绘七件 SVG 器物，复用首页的 `.station-art` 配色和 136 × 104 坐标。

## 更换模型（正常构建不访问训练目录）

```powershell
node scripts/tools/infinite-radio/package-model.mjs K:\Work\Continuo\public\tools\infinite-radio
python -B scripts/site/release/asset-versions.py --write
```

核对训练项目的 README、验收记录、数据来源与许可。打包器读取 `continuo.bin`、`continuo.wasm`、`model.mjs`、`engine.mjs` 和 `stream.mjs`。按导出清单核对哈希、大小、头部与音源，写入 `assets/` 下唯一一组按内容命名的模型和内核，删除过期二进制文件。权重必须严格小于 25 MiB。Pages 的 `_routes.json` 让 `assets/continuo-*` 直接走静态缓存。已退役的模型和整包录音由 `functions/_middleware.js` 返回 410，避免内部缓存继续提供已删除的资源。更换模型文件名前缀时同时更新路由、拦截规则和验收。合并引擎与解码器到 `stream.mjs`，清单写入 `model.mjs`，二者随 Worker 指纹加载。不要手改生成文件。站点维护 Worker、音频图和分片音源，不复制训练项目的整包录音或依赖。

Continuo 微调第 21,272 步，25,885,184 个参数，模型 26,204,464 字节，内核 17,771 字节。8 层、宽 512、8 头，默认上下文容量 1,280。单次主干推理预测一个音符，416 个声部与音高组合、64 档时值、32 档力度。种子选择编制、调性和段落，按演奏时间渐变，重建上下文时保留最近的自生成乐句。有界前瞻调节重奏、换气和音尾。核对新导出时，用相同种子逐音对照原始 `createStream(module, model, seed)` 和站点 `createStream(net, seed)`，覆盖编制变化、换台、重放和独立预览。数据与录音署名见 `public/tools/infinite-radio/LICENSE.txt`。

## 重制资产（正常构建不需要）

从仓库根执行。`studio.py` 是七件乐器的 Blender 建模源，Cycles 透明正交渲染、投影同一份琴键、鼓面、指板与管键坐标。`pack.py` 把原帧和投影表转为 WebP 与 `instruments.mjs`，只发布这两种产物。独立图层在手机改排竖向舞台，点按只放大视图，不独奏。目录卡片复用 `catalog-art` 的 `exhibit` 取架子鼓透明全景。

```powershell
$tmp = Join-Path $env:TEMP ('infinite-radio-' + [guid]::NewGuid())
& 'D:\Software\Blender\blender.exe' --background --factory-startup --python-exit-code 1 --python scripts/tools/infinite-radio/studio.py -- "$tmp/frames" 42
python -B scripts/tools/infinite-radio/pack.py "$tmp/frames" # NumPy、Pillow (WebP)
python -B scripts/site/catalog/covers.py --out "$tmp/covers" infinite-radio
# 验看后复制 infinite-radio.webp 到 src/assets/catalog/，清理临时目录。
```

## 重制音源

`samples.py` 直接处理原始 WAV 和 FLAC。用 NumPy、SciPy、SoundFile 与 PATH 中的 FFmpeg/libmp3lame 生成 `recordings/*.bin` 和 `samples.mjs`。两者同时更新，保留公开的 `LICENSE.txt` 中各库署名与许可。下列 GitHub 仓库按末段仓库名放到同一临时目录。可按 `recordings(root)` 的最后两列只取所需录音，跳过空值。不要提交原始库。

| 仓库 | 源提交 |
| --- | --- |
| sfzinstruments/virtuosity_drums | `9f04cf9a734527edfbb0a4eee1f674e45bbf71bc` |
| sgossner/VCSL | `c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e` |
| sfzinstruments/karoryfer.meatbass | `ac9e859564bda286ab5ec672d00ff1aa2fef2895` |
| sfzinstruments/karoryfer.shinyguitar | `57243cca85277dbcc120ce17c6178032f93c80f3` |
| sfzinstruments/SalamanderGrandPiano | `3382bf9496bba2486f5ab0de55a264d1dfc38404` |
| sfzinstruments/jlearman.jRhodes3d | `4508215a0ec6613a2af19d6f4dc7b329e0e7bba0` |
| sfzinstruments/karoryfer-bigcat.cello | `6fd75fbfc1dbb3109bf26220ba1adea46188a18b` |
| sfzinstruments/karoryfer.weresax | `a4d756b21d2a573aca0d840cce7e71ba5effd4c6` |

```powershell
python -B scripts/tools/infinite-radio/samples.py $sampleRoot
```

- 568 段独立 MP3 按字节拼接，索引依次为根音、力度上界、短弓标志、字节偏移、字节数、循环起止秒数。鼓组、钢琴和电钢琴保留原始立体声，底鼓与军鼓混合近麦和上方麦。按音高、奏法、力度选录音，重复项随事件顺序轮换，每次换台重置。大提琴不超过 190 ms 用短弓，踩镲闭合时截断开镲。长音循环使用对齐的交叉淡化，键盘和拨弦进入循环后继续衰减。
- 16.7 MB 音源按声部、根音分成 60 片，每片满 192 KiB 后在下一个根音前切开。首次遇到某音域才取对应片，同时加载该声部舞台图。复用站内 `verifiedBytes` 逐片核对长度和 SHA-256。按原偏移从分片读取完整 MP3，`audioClipCache` 合并相同请求，保留最近 48 MiB 的 PCM。播放和待调度的音另占内存。换台共享已成功的下载，失败的片重试绕过 HTTP 缓存。预览不取音源或舞台图。
- 保留原始立体声直达声，混响发送端用 155 Hz 高通减少低频堆积。极短音保留至少 25 ms 起音，延音循环衰减后按当前电平分两段释音。首音前完成淡入。
- 更换库后核实音高与文件名的八度差异、授权、峰值、听感、首播体积、双语指南和浏览器进度断言。

## 登记与验收

双语路由在 `src/data/routes.json`；`src/data/site/` 中 `tools.json` 的 `generative / music`、`directory_illustrations.json`、`tool_guides.yml`、`tool_interfaces.yml`、`infinite_radio_runtime.json` 和 `tool_updates.json` 分管目录、预览、文案、运行清单与时间。改资源后更新指纹，按[工具通用流程](../../../scripts/tools/README.md)暂存、生成 UTC 日期、验收，按[发布流程](../../../.agents/guides/git-workflow.md)合入 master。

```powershell
npm ci
python -B scripts/site/release/asset-versions.py --write
node --test scripts/tools/infinite-radio/radio.test.mjs scripts/tools/directory-dates.test.mjs
node --test scripts/tools/kannmu-culling/kannmu-culling.test.mjs # 共用二进制校验模块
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

专项测试检查唯一模型和内核、音源分片、真实 WASM 跨段落推理、重播、采样与几何对应，实测全部 568 段录音的解码、48 kHz 离线短音与合奏的双声道峰值、释音和尾音、舞台与实际声部对应、瀑布预告与发声时刻、跨视图暂停、连续换台、单次加载、音量、损坏文件重试、底栏、键盘与手机导航。人工对照浅深主题、横竖屏和近景，重点看和弦落键、弓弦接触、鼓点位置和换台淡入淡出。
