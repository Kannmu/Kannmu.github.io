# 停潮 · Still Tide

第一人称、无终点的步行探索。中文入口 `/games/still-tide/zh/`，英文入口 `/games/still-tide/`。使用站点独立游戏页面和本地 Three.js，需 WebGL 2、模块 Worker。正常游戏仅显示画布，不挂载菜单、准星、摇杆或音乐播放器。画布中的说明与返回链接仅供加载失败时使用。

点击画面激活音频并请求锁定鼠标，Esc 释放；拒绝锁定时可拖动。WASD / 方向键行走，Shift 加快，IJKL 环视。触屏左侧滑动行走、右侧滑动环视。跟随系统的减少动态效果偏好关闭步行起伏。重新载入从入口池沿开始。

## 实现与边界

运行时位于 `public/games/still-tide/`，无需单独打包或下载场景资源。

- `basins.mjs`：以米为单位。坐标决定建筑与气候，30 米区块共用边界处的门洞和 −0.4 米的过渡踏步，水面始终为零。相邻区块可合并为三段式长厅或四分圆庭。远处的缓变场同时控制房高、列距、开口与天光宽度。修改房型时同时检查逆向通行和上方净空。
- `app.mjs`、`walk.mjs`：按距离异步预取，整组释放远处建筑。角色在当前区块局部坐标中运动。墙面生成水平碰撞线段；可站立面按当前脚底高度过滤，使桥面和桥下能分别通行。
- `kiln.mjs`：Worker 按建筑合并网格，用 `shared/quad-radiosity.mjs` 计算天空、日照与灯带照明及六次漫反射。门外入射光来自邻室的低分辨率求解，按开口面积交换一次。静态间接光写入顶点，不是逐帧路径追踪。
- `lens.mjs`、`shaders.mjs`：门洞视域裁剪、直射光阴影、镜像相机、水面折射近似、随步伐扩展的涟漪与明暗适应。在可能时使用浮点渲染目标，依据连续多帧耗时调整分辨率。
- `acoustics.mjs`：合成干脚步、水花与滴水。用相同墙面和水面追踪遮挡、镜像声源与传播时延。96 条探测射线估计散逸、反射路径长度及两频段衰减，驱动 Web Audio HRTF 与八路反馈延迟网络。保留上一空间的余响；这不是全波声学仿真。

## 复测

```sh
node --test scripts/games/still-tide/*.test.mjs scripts/site/reuse/quad-radiosity.test.mjs
python -B scripts/site/release/asset-versions.py --write
npm run build
npm test
npm run check:covers
```

用 `npm run preview` 打开两个入口。朝正前方走下阶梯穿过第一道拱门，检查水花、回身倒影和跨门亮度。继续穿过折廊，在竖井旁停步听尾音。再从起点反向进入高架长厅，分别走桥面和水路。确认退出鼠标锁、切换标签页、恢复音频和双指移动时没有残留输入。更新入口构图时重新采集 `preview.jpg` 与目录截图，卡片配方键为 `still-tide`。
