# Tidekeep / 潮堡

从海岛南端的码头连续步行，穿过海桥和城门，沿 38 级台阶登上主庭。绕过圆池，两侧都能通往北门。主水厅的西侧楼梯通往双池厅和肋拱厅，北侧折返楼梯通往月门厅，再向东可到高池厅，向北可到海景露台。塔冠、远处城垣和海上的船是背景建筑与景物。地图有边界，没有跨区域传送。

## 玩家操作

- WASD 或方向键走动，Shift 加速，C 压低视角。鼠标环视，浏览器未捕获鼠标时可点击画面、拖动或按 IJKL。Esc 暂停。
- 触屏在左侧滑动移动，右侧拖动环视，右上角可切换疾走或暂停。标准手柄支持双摇杆、左摇杆按下加速和开始键。
- 两种语言共享 `gameStorage('tidekeep')` 的 walk 数据，依次存储脚底 x、y、z 和视线偏航、俯仰。读入时在碰撞网格中重新核对地面高度。无有效记录时从码头出发。
- `src/render/tidekeep.js` 生成两种语言通用的全屏菜单。运行入口为 `public/games/tidekeep/app.mjs`。需要 WebGL 2、4096 像素纹理、WebP、DecompressionStream。进入时读取约 24 MB 静态内容，硬件加速可改善帧率。

## 原生工程和烘焙

主工作树 `local/games/tidekeep/Tidekeep.blend` 保留原生几何、独立材质、内嵌贴图、照明和透视相机，八个分区共用米制坐标，Z 向上，零偏航朝 +Y。以下脚本位于 `scripts/games/tidekeep/`。

1. `extract.py` 只读白穹的八个原生几何库，对应 kit 183 件、kit_1a 42 件、spaces 36 厅、spaces_2a 24 厅、spaces_2b 36 厅和 W01 至 W03 三组总装。三组总装共 48 个节点、104 条连接。材料试验目录复用相同几何。读取 99,679 个网格、8,315,768 个面，按用途分配新材质，不导入原材质节点。
2. `maps.py` 生成 20 种可平铺的表面图，三个通道分别保存亮度、起伏和粗糙度。`surfaces.py` 在 Blender 内建立 31 个材质，包含独立的池底马赛克、墙面釉砖、瓷砖地面、蛇纹石柱、石灰抹面、石质压顶、金属和水。光井作为发光面，另有柔化日光、阴天环境和局部灯光。
3. `castle.py` 构建海岛，按实际门洞和标高衔接五座水厅，移除通路中的校验封塞。`audit.py` 回读工程并核对 324 组、398 次摆放和原始面数。`geometry.py` 导出网格，对远景做顶点合并。
4. `walkable.py` 在 10 厘米水平网格上栅格化墙体和楼板，校验身体净空与台阶高差，从码头洪泛得到连通层。当前可达约 7,483 平方米。共享的 `layered-floor.mjs` 按距离细分运动，分轴贴墙滑动并保持当前楼层。镜头平滑过渡台阶高度。
5. `visibility.py` 和 `sectors.py` 仅在构建机使用 Open3D 计算可见面和 10 米分区的可见批次，并保留邻区和近景。`atlas.py` 分配每个三角面的光照 UV，近处优先。`bake.py` 在 Cycles OptiX 下烘焙 384 采样的直接与间接漫射光，保留原场景的遮挡和材质反弹。接收面不参与阴影，最多五次反弹，其中漫反射最多四次。
6. `pack.py` 在每个 UV 区域内独立降噪、填边，输出 4096 × 4096 无损光照贴图。网格按空间批次量化、差分后 gzip 压缩，`island.json` 记录变换、可见批次与色板，`island.bin` 保存 1,995,000 个三角形，`ground.bin` 保存楼层。运行时 `view.mjs` 用 WebGL 2 光栅化真实网格，读取固定光照、材质图和分区，水面倒影用低分辨率镜像绘制。天空、远雾、光泽和水面为着色器近似，浏览器不做光线追踪。
7. `render.py` 输出 3072 × 1536、最高 96 采样、AgX 和 OIDN 的码头透视静帧。封面使用 `scripts/site/catalog/recipes.py` 的 tidekeep 配方，裁切无界面的 `poster.webp`。

## 复现与验收

整站构建只依赖已发布资源。重新生成素材使用 PowerShell 7、Blender 5.3.1、OptiX、Python、NumPy、Numba、SciPy、Open3D、OpenCV 和 Pillow。此次在本机生成几何及网格，RTX 5080 上渲染和烘焙。拆机运行时将 .blend、baker.npz 和烘焙脚本置于同一任务目录，回传 irradiance.npy 与 poster.png 后继续打包。工作树设置 KANNMU_LOCAL_ROOT 指向主工作树的 local。完整重建会就地更新原生工程和发布资源。

```powershell
pwsh -File scripts/games/tidekeep/build.ps1
node --test scripts/games/tidekeep/walk.test.mjs
node scripts/site/reuse/reuse.mjs check
python -B scripts/site/release/asset-versions.py
npm run check:covers
npm run build
python -B scripts/site/release/check-site.py dist --new-since origin/master
python -B scripts/site/release/check-auto-ads.py dist
python -u -B scripts/site/preview/serve-site.py dist --port 0
```

在第二个终端把 $origin 设置为实际回环地址。浏览器测试使用 Playwright Chromium，启动前屏蔽原生锁鼠，--gpu 选择 Windows D3D11，--walk 用连续按键走到主厅并观测真实相机位置。测试覆盖中英文、键盘、触屏、深浅主题、暂停、恢复、语言切换与返回目录。

```powershell
python -B scripts/games/tidekeep/smoke.py $origin (Join-Path $env:TEMP 'tidekeep-qa') --gpu --walk
python -B scripts/site/shell/directory-smoke.py $origin
```
