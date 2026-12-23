# Tidekeep / 潮堡

`src/render/tidekeep.js` 在共用 Game 布局输出菜单和语言入口。两种语言共用 `public/games/tidekeep/app.mjs`。海上起步，经码头、海桥和城门到主庭，分支通往拱廊、水厅和塔顶。拖动或 IJKL 环视，点击圆点或用 WASD 选择方向，触屏左侧摇杆也能选路。按 C 低头探看，H 隐藏路标，M 查看足迹，Esc 暂停。足迹和最后到访地点由 gameStorage 保存在本机。

## 编辑岛堡

- 主工作树的 `local/games/tidekeep/Tidekeep.blend` 是可编辑场景。几何位于八个分区，按源模块合并原有物件，共享重复构件的网格。世界采用米制，Z 向上，偏航从 +Y 顺时针增加。场景自定义属性 `inventory` 记录用量，`survey` 记录眼位、朝向、曝光补偿。发布素材不含源文件。
- `scripts/games/tidekeep/extract.py` 逐项核对 White Vault 的 manifest 和原生场景。kit 和 kit_1a 分别取 183 和 42 件，spaces、spaces_2a、spaces_2b 分别取 36、24、36 厅，world 的三组总装包含 48 个节点和 104 条连接。材料试验目录中的三座总装复用了同一套几何。读入 99,679 个网格、8,315,768 个原始面。每个组保留局部顶点、面环、平滑与用途，不导入源材质节点。进入主厅的校验封塞设为透明。
- `castle.py` 按模块定位，加入塔台、垛口、屋脊、海面、驳岸、船和植被。324 个源组共放置 398 次。修改摆放与材质时同步修改生成脚本，整场重建会覆盖本地 .blend。`surfaces.py` 构造 23 个材质和日照环境。
- `render.py` 在 Cycles OptiX 下对 33 个站位做 5120 × 2560 球面静帧，按站位最高 24 或 32 采样，3 次漫反射，最多 5 次反弹，OIDN 降噪和 AgX 输出。16 位 EXR 存径向深度。用 3072 × 1536、最高 48 采样渲染小船上的透视主图。`pack.py` 离线完成雾化、亮部扩散和印相锐化，输出 WebP 与 1024 × 512 的单通道 PNG。深度字节 b 对应 `2 ** (11*b/255-2)` 米。
- `routes.mjs` 管理分支和地名。`survey.json` 每条依次为 x、y、眼高坐标、水平和俯仰角度。共用 `depth-panorama.mjs` 用 WebGL 2 绘制实测深度三角网格，贴上烘好的颜色。一次解码当前站位，按需预取近邻，适配小纹理上限。漫游范围限于站位及其间的切换。微幅移动有视差，大步换位使用淡出淡入。深度只保存第一个可见表面，遮挡边缘可能有轻微拉伸。浏览器没有实时照明、反射计算或光线追踪。

## 重建与验收

Windows PowerShell 7、Blender 5.3.1、OptiX、Python 3.12+、NumPy、Pillow、支持 EXR 的 OpenCV、Playwright Chromium。已在 RTX 3050 Ti 上搭建和试拍，RTX 5080 上渲染全景。整站发布使用仓库内的 WebP、PNG、JSON，无需安装 Blender。拆分到渲染机时传递生成的 .blend 和 render.py，所有批次共用同一份场景。

在站点根运行以下命令，任务工作树先将 KANNMU_LOCAL_ROOT 指向主工作树 local。build.ps1 接受 -Blender 和 -Source 路径。封面配方为 scripts/site/catalog/recipes.py 中的 tidekeep，对无界面小船透视图用 scene 裁切并居中。

```powershell
pwsh -File scripts/games/tidekeep/build.ps1
node --test scripts/games/tidekeep/routes.test.mjs
node scripts/site/reuse/reuse.mjs check
python -B scripts/site/release/asset-versions.py
npm run check:covers
npm run build
python -B scripts/site/release/check-site.py dist --new-since origin/master
python -u -B scripts/site/preview/serve-site.py dist --port 0
```

在第二个终端把 $origin 设置为回环服务实际地址。

```powershell
python -B scripts/games/tidekeep/smoke.py $origin (Join-Path $env:TEMP 'tidekeep-qa') --survey
python -B scripts/site/shell/directory-smoke.py $origin
```

回归覆盖 1440、1280、390、360 像素的中英界面，验证键盘、触屏、路标开关、暂停、足迹、返回和切换语言。--survey 在 1120 × 700 的固定视口遍历实际 WebGL 帧。检查码头入口是否可见、转身后标记能否操作、室内光井与垛口是否通畅。
