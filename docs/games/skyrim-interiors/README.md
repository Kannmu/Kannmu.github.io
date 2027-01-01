# Skyrim Interiors / 天际室内漫游

中文入口 `/games/skyrim-interiors/zh/` 和英文入口 `/games/skyrim-interiors/` 共用场景资源。桌面浏览器需支持 WebGL 2、WebAssembly 和模块 Worker，最大纹理边长至少为 7168 像素。

选好场景，等预览准备好后点「进入场景」。在「微缩观赏」中，按住左键拖动可旋转，按住右键拖动可平移，滚动滚轮可缩放。按 V 切到「第一人称」，用 WASD 行走，按空格跳跃。如果鼠标没有锁住，按住左键拖动即可环视。按 Esc 打开菜单，可以在「操控与画面」里调节音乐音量、亮度、开口和羽化。

## 资产与加载

- 仅发布三个 CELL 的静态结果。独立源码库位于 `local/games/skyrim-interiors`，制作说明见其中的 `scripts/splats/production.md`。游戏目录和 Blender 工程只读，所有训练中间件留在站点以外。
- 预加载酒馆预览、解码器与模块。预览包含当前场景的 `metadata.json`、`collision.glb`、`light.bin` 和 `preview0.bin`。进入后再按最多三片并发读取本场高清点与图集。换场取消请求、终止 Worker 并释放 GL 资源。下载失败可在菜单重试，预览仍可行走。
- `sort.mjs` 在 Worker 内使用 `order.wasm` 解码 rANS、恢复差分，按视锥和透明剖面剔除后做深度计数排序。主线程按每页 2048 点管理 GPU 驻留。预览与高清共用排序，40 个绘制帧平滑交接。七片单通道局部纹理承载 8×8 或 4×4 亮度细节，颜色含一阶球谐。着色器按预乘透明度合成，微缩视角的近壳和边界均平滑淡出，第一人称关闭剖面。
- 米制右手坐标。相机到世界的行主序矩阵最后一列为眼位，第三列反向为视线，水平视角用度。唯一的网格是不可见 Recast 导航面。共享 `navmesh.mjs` 沿邻接边移动，跳跃水平路径仍受导航约束。眼高 1.60 米，起跳速度 3.75 m/s，重力 12 m/s²。
- 原版场景播放列表各取首曲，依次为 MUS_Tavern_03、MUS_Castle_Imperial_01、MUS_Dungeon_01。用户进入后播放并循环。Web Audio 控制淡入、换场淡出和暂停降音，初始音量为零时无需下载。
- 用下方回归输出的 `entrance-spawn.png` 经 ImageMagick `-quality 84` 生成 `poster.webp`。运行 `python -B scripts/site/catalog/covers.py --out <TEMP任务目录> skyrim-interiors`，审核后将同名 WebP 放到 `src/assets/catalog/`。

## 2026-12-24 本机验收

Windows Chrome，RTX 3050 Ti Laptop，1280×720。资源按 Git LF 字节计，每行含场景自身、共用模块、WASM、样式、海报和两份共享导航脚本。高清总量包括音乐。首屏计当前场景，直接打开网页时默认加载酒馆。时间基于本机回环服务，从本场最早资源请求到预览检查点、从进入到高清及音频就绪。帧率是短程提交频率，GL 分配只统计显式纹理和缓冲，不含驱动、画布和浏览器开销。

|场景|首屏 B|总计 B|预览 / 高清 ms|行走 / 切换 FPS|GL MB|入口 PSNR dB|
|---|---:|---:|---:|---:|---:|---:|
|酒馆|2,806,699|61,192,025|474 / 2076|59.9 / 55.0|130.36|27.19|
|龙临堡|2,805,601|59,901,665|162 / 1978|56.0 / 46.4|137.27|28.52|
|圣殿|2,534,460|54,414,118|271 / 2436|60.0 / 60.0|112.20|24.71|

入口比较使用既有 Cycles 对照图左侧原图。酒馆入口与先前认可的高清浏览器画面为 47.81 dB。未进行全域盲测复验，不能据此认定全域达标。近看岩石、陈设有软化，龙临堡后梯上段贴墙很暗，视角过渡及龙临堡行走会低于 60 FPS。旧线上单个 SPZ 约 24–25 MB，高清总下载量增加，首次可交互所需下载量下降。

## 回归

需要 Python Playwright、NumPy、Pillow、Chrome 和 Node。脚本以拖动模式测试，避免锁住宿主鼠标。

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

导航测试覆盖 35 条楼梯往返路线、全部连通边和跳跃。浏览器检查语言切换、窄屏、预览请求、相机、音轨、跳跃、行走高度和换场后 GL 资源回落。人工检查截图的近墙、天花、软边、光影和台阶。
