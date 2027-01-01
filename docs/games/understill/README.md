# 洄昼 · Understill

入口为 `/games/understill/` 和 `/games/understill/zh/`。两种语言共用同一游戏和存档。正常游戏仅显示画布。JavaScript 停用或 WebGL 2 无法初始化时显示兼容性说明和返回链接。

## 游玩

用电脑时，点击画面开启声音并锁定鼠标，这样就能用鼠标转头。也可以用 IJKL 转头。用 WASD 行走，按住 Shift 加速，按住 C 降低视点，按 Esc 暂停。在池边按空格拍一下手，进折廊后再拍一次，可以听到回声的长短变化。

用触屏时，拖动左侧行走，拖动右侧环视，双击右侧拍手。游戏没有配乐、地图或任务提示。`gameStorage` 把房间、位置和朝向写在当前浏览器的 `understill` / `walk` 项中，重新打开页面会从保存的位置继续。

## 空间与传输

- `public/games/understill/basin.mjs` 从整数地址生成水庭、楼梯和折廊。每次东西移动都累积带方向的面积。原路折返抵消位移，绕行一个方格则更换空间层。相邻出口共享口径和转弯方向。
- `footing.mjs` 按楼层选取足下的四边形和侧墙。新增地形需保留外环通行净宽，螺旋踏面要标记 wedge。
- `transport.mjs` 在模块 Worker 中对新水庭求八次漫反射，单独积分窄面光源。`light.mjs` 与 `optics.mjs` 绘制太阳阴影、环境反射、动态水波、焦散、平面倒影与屏幕空间折射。当前房间和四个邻居留在缓存中。光照图在建室时计算，水面和视角相关部分逐帧更新。
- `sound.mjs` 合成接触声与气流，使用共享三角网格索引、镜像声源、双耳定位和双频延迟网络。拍手可对比高厅和折廊的衰减。采用几何声学近似，不模拟完整波动方程。

## 回归

从站点根目录执行以下命令。浏览器测试依赖可用的 Chromium、Playwright 和 WebGL 2，最后一行使用已启动的本机预览地址。

```sh
node --test scripts/games/understill/*.test.mjs scripts/site/reuse/room-response.test.mjs
python -B scripts/site/release/asset-versions.py --write
npm run build
python -B scripts/games/understill/smoke.py http://127.0.0.1:4321
```

手动复查起始池的水线、右侧跳台和救生圈。向西经两次转弯，到圆形天井绕行爬高，再走回原路检查存档、视点高度和回声。封面用 scripts/site/catalog/covers.py 的 understill 配方从实机画布生成。
