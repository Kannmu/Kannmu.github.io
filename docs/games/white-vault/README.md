# 白穹 / White Vault

[English](/games/white-vault/) · [简体中文](/games/white-vault/zh/)

两种语言共用 `Game.astro` 和 `src/render/white-vault.js`。页面直接启动，无常驻界面。Tab 聚焦目录和语言链接。未启用脚本或 WebGL 2 时显示静态说明。WASD 或方向键移动，Shift 快走，IJKL、鼠标拖动或单击锁鼠后环顾。触屏左侧移动、右侧环顾。Esc 暂停，Enter 或触摸恢复。

## 世界与光照

`public/games/white-vault/app.mjs` 管理当前位置及四邻，复用 `shared/navigation.js`。`generate.mjs` 在模块 Worker 中调用 `world.mjs`，用共享 `mixUint32` 和整数坐标确定空间。每次跨区重置局部坐标，坐标相同即重建同一空间。64 米分区的公共边决定开口中心、宽度和哪一侧允许长视线。两侧分别生成折返廊、阶梯和可选侧院。`stone.mjs` 从同一组构件生成三角网、采光体素和碰撞实体。`walk.mjs` 按足底高度检索局部实体并分步移动，桥上与桥下有各自的支撑面。

`light.mjs` 为半米网格的石材边界建立漫反射传输关系。每个探针追踪 96 条固定方向的射线，求解六轮灰度漫反射，按法线把辐照度重建到网格顶点。`view.mjs` 缓存两张世界坐标固定的太阳深度图。`shaders.mjs` 计算直射、局部接触遮蔽、水面菲涅耳反射、折射与吸收。镜像相机重绘水面以上的实景，水纹来自周期波场的折射光线密度。手机和桌面使用相同着色器和设备像素比。

分区的漫反射场在暗处接合。细构件采光、屏幕空间折射、接触遮蔽和焦散均有近似。种子位数和建筑语汇有限，长时间探索可能遇到相似空间。画面无相机历史累积。原生分辨率的两个离屏目标和太阳深度图需要足够的显存。

## 构建与验收

在仓库根使用 Node 24、Python 3.12、PyYAML、Pillow 和 Playwright Chromium。站点构建直接发布模块。更新模块后刷新指纹，Worker 通过 URL 继承相同指纹。

```powershell
npm ci
python -B scripts/site/release/asset-versions.py --write
python -B scripts/site/release/asset-versions.py
node scripts/games/white-vault/paths.mjs 15
npm run build
npm run check:covers
$env:AGENT_DISCOVERY_SITE_DIR = (Resolve-Path dist).Path
node --test scripts/site/discovery/agent-discovery.test.mjs
python -B scripts/site/release/check-site.py dist --new-since origin/master
python -u -B scripts/site/preview/serve-site.py dist --port 0
```

`paths.mjs 15` 逐层搜索原点周围 31 × 31 个分区。用实际碰撞支撑函数检查四个出口、侧院中心、下水路径与相邻门位。另开终端把 `$origin` 设为预览服务打印的回环地址。计时与截图分两次采集。

```powershell
$qa = Join-Path $env:TEMP 'white-vault-frames'
python -B scripts/games/white-vault/smoke.py $origin
python -B scripts/games/white-vault/smoke.py $origin --frames $qa
```

脚本在导航前屏蔽原生锁鼠，观察最终渲染相机。桌面 1920 × 1080 从暗廊直行、涉水穿桥、离池左转后进入下一座厅。窄屏模拟 390 × 844、DPR 3 双指前进和转向。两种视口验证暂停恢复、双语切换与目录返回。帧间隔为浏览器动画回调时间。实测环境为 Windows、Chromium、ANGLE D3D11、RTX 3050 Ti Laptop。原生锁鼠在独立 VM 或 Linux 虚拟显示环境验收。手机热稳定性、触感和 GPU 帧耗时需在真机复测。

## 目录封面

使用真实入口水殿的一帧。960 × 650、DPR 1，沿初始朝向走到第一段水阶，局部位置约 `(0, 14.3)`，视高约 1.41 米，俯仰约 0.11 弧度。将 `#vault` 画布截图存为 `$qa/white-vault.png`。`scripts/site/catalog/recipes.py` 选取 `(0, 57, 960, 593)`。涟漪随时间变化，生成后检查取景再更新成品。

```powershell
python -B scripts/site/catalog/covers.py --frames $qa --out $qa white-vault
Copy-Item "$qa/white-vault.webp" src/assets/catalog/white-vault.webp
npm run check:covers
```
