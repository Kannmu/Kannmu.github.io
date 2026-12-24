# Skyrim Interiors / 天际室内漫游

英文入口 `/games/skyrim-interiors/`，简体中文入口 `/games/skyrim-interiors/zh/`。两者通过 `src/data/routes.json`、`src/render/skyrim-interiors.js` 和 Game 布局共用一套静态资源。需要 HTTPS 或回环地址、可用的 WebGPU、键盘和鼠标。窗口铺满画面，Esc 打开或关闭菜单，V 反向切换。原生锁鼠不可用时按住左键拖动观察。

## 资源和坐标

- 站点只接收三个 CELL 的 `scene.spz`、`metadata.json`、`collision.glb`，逐文件沿用本机 `local/games/skyrim-interiors/<CELL>/candidate/` 的内容。更新后运行导航测试核验两个二进制的哈希、运行总字节数和相机。原始工程、训练输入、评测图和报告留在本机。元数据的 status 反映离线训练验收，浏览器对照使用 SPZ 解码结果。
- `public/games/skyrim-interiors/renderer.mjs` 按选中场景加载，浏览器流式解压 gzip，GPU 解码固定的 SPZ v3、12 位小数、一阶球谐、RUB 坐标。世界单位为米。相机到世界的行主序矩阵最后一列为眼位，第三列的反向为视线。水平 FOV 使用度。导航网格已按角色半径与净空内缩。
- `walk.mjs` 读取这组 Recast GLB 的单一静态图元。共享 `navmesh.mjs` 只沿同索引边越过三角形，在外沿投影余下位移。每段最多 5 cm，按重心权重求高度，眼位加 1.60 m。行走与微缩视角分别保存。
- `app.mjs` 的 rooms 定义各场主体中心、软边范围与默认相机。微缩视角强调室内主体，外围长廊逐渐淡出。切换时镜头沿当前朝向靠近转动中心，中心同时移向脚下眼位。`splats.wgsl` 在投影前按归一化空间的方向和到焦点的距离淡化近壳，在轮廓叠加透明度加权的柔化层。第一人称关闭剖面。颜色在烘焙显示空间按预乘透明度合成，无二次 AgX 或 gamma。
- `sort.wgsl` 用四次四位稳定基数排序，每帧按对数深度绘制可见椭圆。半浮点合成目标最多约 207 万像素。静止后停绘，最多保留两帧待完成工作。换场先取消旧网络请求并在队列完成后销毁旧场景缓冲区。
- 目录封面来自酒馆 1280×720 初始第一人称画面。用下方回归输出的 `entrance-spawn.png` 经 ImageMagick `-quality 91` 写入 `public/games/skyrim-interiors/poster.webp`。运行 `python -B scripts/site/catalog/covers.py --out <TEMP任务目录> skyrim-interiors`，审核后将同名 WebP 放到 `src/assets/catalog/`。

## 回归

Windows 的 Chrome、RTX 3050 Ti、Python Playwright、NumPy 和 Pillow。浏览器脚本在导航前停用宿主锁鼠，在 Linux 虚拟显示环境单独确认原生锁定和 Esc 释放。网页不依赖 Python 或外部渲染库。

```powershell
node --test scripts/games/skyrim-interiors/walk.test.mjs
python -B scripts/site/release/asset-versions.py --write
python -B scripts/site/release/asset-versions.py
npm run check:covers
npm run build
python -B scripts/site/release/check-site.py dist
python -u -B scripts/site/preview/serve-site.py dist --port 0
```

另开终端，以实际回环地址为 `$origin`，线上可替换成生产域名。输出目录放系统 TEMP，每次现场重拍。没有本地评测图时省略 `--reference`。

```powershell
python -B scripts/games/skyrim-interiors/smoke.py $origin --out "$env:TEMP/skyrim-web" --reference local/games/skyrim-interiors
```

检查英中目录往返、窄屏、菜单、旋转平移缩放、切换时相机参数连续、静止画面稳定、龙临堡主阶梯与圣殿石阶、酒馆火坑旁通道、换场后 GPUBuffer 字节回落。手动复核截图的近墙、天花、软边、光影和台阶。PSNR 比较的是同机位网页与离线 SPZ 解码，不能用于推断训练结果对 Cycles 原图的还原率。
