# 白穹 / White Vault

[English](/games/white-vault/) · [简体中文](/games/white-vault/zh/)

两种语言共用 `Game.astro` 和 `src/render/white-vault.js`。在安全上下文（HTTPS 或 localhost）启用 JavaScript 和 WebGPU，进入后直接漫游，无常驻界面。浏览器不支持 WebGPU 或设备丢失时显示要求及双语导航，不切换渲染器。首次交互才启用声音。公开入口面向桌面 PC，保留键盘、鼠标和标准 Pointer Lock 路径。

WASD 或方向键移动，Shift 快走。单击锁鼠后环顾；未锁定时可拖动或按 IJKL。Esc 或 Tab 打开暂停菜单并释放锁鼠；菜单提供继续、音量、静音、操作说明、目录和语言切换。

`app.mjs` 使用 `shared/navigation.js`。鼠标主键在 `pointerdown` 捕获阶段立即请求标准锁定，不等抬起、不判断拖动距离，不用 CSS 隐藏指针。“继续”点击同步发起请求。Chrome 在用户用 Esc 退出后会短暂拒绝重新锁定；仅在刚刚解锁又收到 `SecurityError` 时，允许在解锁 1.35 秒后、同一用户激活仍有效且画布有焦点时重试一次。失焦、再次暂停或锁定会取消重试；权限拒绝不重试。

## 世界与光照

`public/games/white-vault/world.mjs` 继续生成精确石构实体，同时从 `topology.mjs` 生成三维空气单元和门户图。门户图包含跨层楼梯、桥体和闭环，并为静态辐照度页提供低频边界条件。`implicit.mjs` 为同一窗口生成紧凑距离页，供 SDF 采样、净空验证和流式剔除使用。出生点只选 `court(0, 3)` 南面的街道和朝向，向下求交找踏面。`buildWorld` 按行生成移动窗口，原点吸附到 19.2 米的倍数；新窗口光场就绪前沿用完整旧窗口。

`field.mjs` 的 `blocks` 是实体本身。每件石构以 16 个数描述包围盒、圆柱、斜切平面或从石块减去的一至两个二次曲面。水平水域也在表内。4.8 米空间索引只存候选编号，不量化表面。每格同一串编号的前段用于精确射线，包含外圈的整串用于足盘、太阳光锥和邻面互照。CPU 和 WGSL 都求射线与实体的区间交，穿过拱洞时把入点推至负体积出口。平行射线显式判断闭合区间，WGSL 为曲面出口和端面交点留出随距离变化的浮点容差。

`walk.mjs` 在同一表上查询半径 0.22 米足盘的垂直剖面，按步高和净空选支撑面，平滑眼高而非抹平台阶。街廊的 N 级高差由两端平台及 N−1 块中间踏步构成。阶梯两侧各有独立的承重带，水平承台托住整个柱脚，斜栏只连接相邻承台的端面。改造实体时一起核对 `section`、`top`、`intersect`、`filled` 和太阳光束的 `covers`。

`view.mjs` 和 `shaders.mjs` 在 WebGPU 上计算光传输。`radiance.mjs` 为门户图生成 32×32 低频辐照度页，运行时将其均值写入相机传输参数，作为窗口光场的稳定边界校正。现有探针求解仍负责几何细节和动态水面反射。

- 近、远两层世界空间方向辐照度缓存共 256,000 个采样位置。有效位置各追踪 128 条确定性射线，记录通向天空、石面或经平均水面的光路，执行 10 轮白石漫反射传输。只在可互见的采样点间平滑，保留中心方向梯度。两层依次复用光路缓冲，换区的连接、散射、平滑分帧提交，上一批完成后才继续。在当前交点上过渡新旧辐照度，不混合历史画面。
- 每个内部像素追踪主射线。近处对 1.2 米内的邻面估算有限面形状因子，按被遮方向扣除入射量，补回邻面的漫反射和经遮挡检验的直射反弹。踏步只在露出的阳角修正法线。直射沿太阳方向求遮挡；单个矩形投影边缘用解析距离估算半影，曲边和重叠轮廓共用 16 位固定日盘覆盖掩码，取并集，不因候选溢出重走整条光路。没有阴影贴图、顶点光照或屏幕空间遮蔽。
- 水面反射、折射和焦散共用坡度谱。两条视线分别求交，按菲涅耳项合成；日光入水至池底和池底返回水面分别计算吸收。焦散检查入射与接收路径，以波面映射的面积变化调制直射。HDR 画面取 1,024 个亮度样本，曝光限制在 0.84–1.68，暗适应慢于明适应；最后做高光压缩和当帧边缘滤波。

## 空间声学

`acoustic.mjs` 在模块 Worker 里复用 `field.mjs` 的 `trace` 和 `inStone`。只在换区时传送渲染器已打包的同一批实体和索引；此后移动超过 0.48 米才重测，最多一条请求在途。96 个方向各追踪至多三跳，由自由程分布与逸散率估算双频段衰减。脚步的镜像声源校验反射两段的可见性。岸边选点排除被石头覆盖的水面。直达受阻时搜索经开口的双段路径，按超额路程衰减高频；找不到路径则淡出。

`sound.mjs` 按路程触发足音，脚跟、前掌与鞋底摩擦分别使用宽带随机压力包络，按速度和水深混入短促水花。声源位置取玩家身体投影下的脚底中心，左右脚只改变接触包络，不再制造左右交替声像。`water-state.mjs` 用局部浅水状态接收同一个脚步事件，推进低频波面；`water.mjs` 的 AudioWorklet 在音频线程连续生成微澜与阻尼气泡。没有固定录音循环、配乐或环境铺底。直达声和脚步早期反射使用 HRTF，听者随视角逐帧转动。`shared/diffuse-tail.mjs` 将八个声程转为反馈延迟网络；换室时渐变送入量，让旧尾音自然衰减后再断开。暂停时挂起 AudioContext。

## 边界

街网可以水平延伸，门户图支持多个垂直层，但当前公开版本仍以局部窗口为单位生成。空间索引覆盖 288 × 48 × 288 米，主射线最远 124 米。边缘微倒角是着色法线，不改变支撑面。间接光是有限采样、角度压缩的灰度传输，非逐像素离线路径追踪；探针插值、小尺度互照、远处消隐和受限焦散增益均有近似。声音是几何声学和立体声合成，非波动方程或个体化耳机响应。公开入口面向桌面 PC，内部画面上限约 150 万像素。光路工作缓冲约 87.5 MiB，另需场景表、辐照度缓存、距离页和 HDR 画面。

## 构建与验收

在仓库根使用 Node 24、Python 3.12、PyYAML、Pillow 和 Playwright Chromium。站点构建直接发布模块。更新模块后刷新指纹，新增运行时依赖需同步两条路由的 `game_versioned_imports`。

```powershell
npm ci
python -B scripts/site/release/asset-versions.py --write
python -B scripts/site/release/asset-versions.py
node scripts/games/white-vault/paths.mjs 15
node --test scripts/games/white-vault/transport.test.mjs
node --test scripts/games/white-vault/architecture.test.mjs
node --test scripts/games/strata-courts/strata-courts-input.test.mjs
node scripts/site/reuse/reuse.mjs check
node --test scripts/site/reuse/*.test.mjs
npm run build
npm run check:covers
$env:AGENT_DISCOVERY_SITE_DIR = (Resolve-Path dist).Path
node --test scripts/site/discovery/agent-discovery.test.mjs
python -B scripts/site/release/check-site.py dist --new-since origin/master
python -u -B scripts/site/preview/serve-site.py dist --port 0
```

`paths.mjs 15` 遍历原点周围 31 × 31 座殿。沿双向路线每 10 厘米检查支撑面，覆盖水阶、相邻门位、侧浴庭、桥上桥下和下沉水庭，另查柱脚四角下方 1 毫米的承重实体和拱口上缘净空。`transport.test.mjs` 检查拱缝掠射、曲面和斜墙求交、换原点、连续行走、天窗逸散、回声和岸边遮挡。另开终端把 `$origin` 设为预览服务打印的回环地址。计时与截图分两次采集。

```powershell
$qa = Join-Path $env:TEMP 'white-vault-frames'
python -B scripts/games/white-vault/smoke.py $origin
python -B scripts/games/white-vault/smoke.py $origin --pools
python -B scripts/games/white-vault/smoke.py $origin --frames $qa
python -B scripts/games/white-vault/smoke.py $origin --pools --frames $qa
```

脚本在导航前替换原生锁鼠，观察提交给 WebGPU 的最终相机。桌面 1920 × 1080 从拱廊涉水，沿暗阶进入下一座殿，穿桥后折返，从侧阶登桥。验证音频输出、双声道脉冲衰减、暂停恢复、音量、双语切换与目录返回。`--pools` 仅在测试请求中把起点移至 `court(11, -13)` 的双池中轴，快走入水并连续转向。仅截图时回读曝光缓冲区。计时是相邻画面 `GPUQueue.onSubmittedWorkDone()` 回调的间隔，含浏览器调度，不是单独的着色器耗时。输出峰值检查不代替耳机试听。

原生锁鼠只在独立 VM 或 Linux 虚拟显示环境验收，禁止在 Windows 桌面自动化中调用。在隔离的 Xvfb 中用 Chrome 打开实际页面，按下主键，移动 4 像素再松开；检查 `document.pointerLockElement === vault`、松手后移动仍有相对位移、Esc 解锁并聚焦继续按钮。分别在退出后 0.4 秒和 2 秒点击继续，确认只需一次点击，冷却结束后锁定恢复；再次 Esc 确认解锁。浏览器仍可因权限、频率限制或用户激活失效拒绝请求。

## 目录封面

使用真实入口水殿的一帧。960 × 650、DPR 1，沿初始朝向走到 `court(0, 3)` 的局部位置 `(0, 17)`，眼高为殿堂标高加 1.58 米，偏航 0，俯仰 0.144 弧度。将 `#vault` 画布截图存为 `$qa/white-vault.png`。`scripts/site/catalog/recipes.py` 选取 `(0, 57, 960, 593)`。涟漪随时间变化，生成后检查取景再更新成品。

```powershell
python -B scripts/site/catalog/covers.py --frames $qa --out $qa white-vault
Copy-Item "$qa/white-vault.webp" src/assets/catalog/white-vault.webp
npm run check:covers
```
