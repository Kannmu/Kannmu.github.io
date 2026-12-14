# 白穹 / White Vault

[English](/games/white-vault/) · [简体中文](/games/white-vault/zh/)

两种语言共用 `Game.astro` 和 `src/render/white-vault.js`，进入后直接漫游，无常驻界面。WASD 或方向键移动，Shift 快走。IJKL、拖动鼠标或单击锁鼠后环顾。触屏左右分别控制行走与视角。Esc、Tab 或三指触屏打开暂停菜单并释放锁鼠；菜单提供继续、音量、静音、操作说明、目录和语言切换。首次交互才启用声音。无 JavaScript 或 WebGL 2 时显示静态说明和导航。

## 世界与光照

`public/games/white-vault/app.mjs` 使用 `shared/navigation.js`，保留当前位置及四邻。`generate.mjs` 在模块 Worker 中一次构建一个分区。`world.mjs` 根据共享 `mixUint32` 和整数坐标重建石构。64 米分区的公共边决定跨数、拱径、标高及采光井，两岸各自展开梯厅、侧院与连拱，可沿轴线望进下一座大厅。标高是带起伏的连续坡向场，绕行一圈高度闭合。跨区时相机与脚底一起换原点。`stone.mjs` 用同一批构件生成三角网、照明体积、碰撞实体和声学边界。`walk.mjs` 按足底高度检索附近实体，分步推进并平滑视高，桥上与桥下有各自的支撑面。

`light.mjs` 为半米网格的石材边界建立漫反射传输关系，采样域向四邻各延伸 9 米。每个探针追踪 96 条固定方向的射线，求解六轮灰度漫反射，按法线把辐照度重建到网格顶点。`view.mjs` 对齐共享剖面的有序顶点辐照度。每区缓存太阳深度和水面回射遮挡，逐个可见水面裁出镜像相机的绘制区域。`shaders.mjs` 计算直射、接触遮蔽、菲涅耳反射、折射与吸收。焦散沿折射或反射方向找实际水面交点，按入射能量、遮挡和波场射线密度调制。GPU 在合成后的图像上取 24 × 16 个亮度样本，用加权对数均值驱动明暗适应；不混合前后帧的场景颜色。

## 空间声学

`shared/ray-index.mjs` 将原始石面建成可转移的三角形包围盒树。`sound.mjs` 在相机所在区和四邻查询石面和水平水面。脚步由移动距离、步速和涉水深度触发，池水声从实际岸边选点，每次单独产生一段有限时长的声音，无循环或配乐。镜像声源法校验反射两段的可见性。水声直达受阻时搜索一条可通过开口的双段路径，按超额路程衰减高频；找不到则不播放。96 条方向各追踪至多三跳，用实测自由程分布和逸散率估算双频段衰减。`shared/diffuse-tail.mjs` 将八个声程转为正交散射反馈延迟网络，在音频线程生成立体声尾音。旧网络在余音衰减后断开。暂停时挂起 AudioContext。冒烟测试还用 OfflineAudioContext 检查双声道脉冲响应的起始时间和能量衰减。

## 边界

这是按需生成的水平邻接图，沿途可持续升降，不是同一平面位置上任意多层的三维体积。建筑语汇和种子有限。加载中的相邻剖面暂不可跨越，超出驻留区或远裁剪面的景物不绘制。半米体积、多次漫反射、固定分辨率阴影、屏幕空间折射与接触遮蔽、周期波场光密度均有采样误差，并非逐像素路径追踪。声音是程序合成与几何声学近似，不是完整波动方程、实录或个体化耳机响应。桌面和手机使用同一套求解、着色器、声学和原生设备像素比；离屏目标、三角网和深度图占用显存，真机性能受 GPU 和散热限制。

## 构建与验收

在仓库根使用 Node 24、Python 3.12、PyYAML、Pillow 和 Playwright Chromium。站点构建直接发布模块。更新模块后刷新指纹，Worker 通过 URL 继承相同指纹。

```powershell
npm ci
python -B scripts/site/release/asset-versions.py --write
python -B scripts/site/release/asset-versions.py
node scripts/games/white-vault/paths.mjs 15
node --test scripts/games/white-vault/transport.test.mjs
node scripts/site/reuse/reuse.mjs check
node --test scripts/site/reuse/*.test.mjs
npm run build
npm run check:covers
$env:AGENT_DISCOVERY_SITE_DIR = (Resolve-Path dist).Path
node --test scripts/site/discovery/agent-discovery.test.mjs
python -B scripts/site/release/check-site.py dist --new-since origin/master
python -u -B scripts/site/preview/serve-site.py dist --port 0
```

`paths.mjs 15` 逐层搜索原点周围 31 × 31 个分区。用实际碰撞支撑函数检查四个出口、侧院中心、各池下水路径与相邻门位。`transport.test.mjs` 调用实际生成器，检查公共剖面上的采样点、天窗逸散、回声、衰减和岸边遮挡。另开终端把 `$origin` 设为预览服务打印的回环地址。计时与截图分两次采集。

```powershell
$qa = Join-Path $env:TEMP 'white-vault-frames'
python -B scripts/games/white-vault/smoke.py $origin
python -B scripts/games/white-vault/smoke.py $origin --frames $qa
```

脚本在导航前屏蔽原生锁鼠，观察最终渲染相机。桌面 1920 × 1080 从暗廊直行、涉水穿桥、离池过连拱，绕开正对入口的石柱进入下一座厅。窄屏模拟 390 × 844、DPR 3 双指前进和转向。两种视口验证音频输出、暂停恢复、音量、双语切换与目录返回。仅截图时回读单像素曝光缓冲区。帧间隔是浏览器动画回调时间，不是 GPU 计时。环境为 Windows、Chromium、ANGLE D3D11、RTX 3050 Ti Laptop。原生锁鼠在独立 VM 或 Linux 虚拟显示环境验收。手机热稳定性、触感和 GPU 帧耗时需在真机复测；输出峰值检查不代替耳机试听。

## 目录封面

使用真实入口水殿的一帧。960 × 650、DPR 1，沿初始朝向走到第一段水阶，局部位置约 `(0, 14.37)`，视高约 1.41 米，俯仰 0.095 弧度。将 `#vault` 画布截图存为 `$qa/white-vault.png`。`scripts/site/catalog/recipes.py` 选取 `(0, 57, 960, 593)`。涟漪随时间变化，生成后检查取景再更新成品。

```powershell
python -B scripts/site/catalog/covers.py --frames $qa --out $qa white-vault
Copy-Item "$qa/white-vault.webp" src/assets/catalog/white-vault.webp
npm run check:covers
```
