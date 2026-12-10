import renderGameGuideBackHtml from './game-guide-back.js';
export default function renderStrataCourtsGuideHtml({ page, site } = {}) {
  let strata_back;
  strata_back = '';
  strata_back += `${page.lang === 'zh-CN' ? `返回 Strata Courts` : `Back to Strata Courts`}`;
  return `${renderGameGuideBackHtml(
    {
      page,
      site,
    },
    {
      id: 'back-to-city',
      label: strata_back,
      query: 'seed,debug,inspect,no-pointer-lock',
    },
  )}${
    page.lang === 'zh-CN'
      ? `<p>点击实时画面进入。暂停后可调整声音、输入新的世界种子或查看表面法线。</p>
<h2>键盘和鼠标</h2>
<p><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> 或方向键移动。按住 <kbd>Shift</kbd> 快步，按住 <kbd>C</kbd> 下蹲。移动鼠标转动视角，无法锁定鼠标时可拖动画面。按 <kbd>Esc</kbd> 暂停。</p>
<h2>手柄</h2>
<p>左摇杆移动，右摇杆转动视角。按下左摇杆快步，按 <kbd>B</kbd> 下蹲，按 <kbd>Start</kbd> 暂停。</p>
<h2>触屏</h2>
<p>在左半屏拖动以行走，在右半屏滑动以转动视角。轻点右上角的暂停按钮。</p>
<h2>平面图</h2>
<p>暂停后开启<strong>诊断面板</strong>，回到游戏按 <kbd>M</kbd> 或轻点平面图按钮。要查看其他层位，可暂停后选择<strong>平面图层位</strong>。</p>
<h2>诊断</h2>
<p>暂停后打开<strong>渲染视图</strong>，按图例查看模型接缝、区块覆盖或光照。游玩时按 <kbd>B</kbd> 或 <kbd>Shift</kbd> + <kbd>B</kbd> 切换视图，按 <kbd>V</kbd> 在最近的检视视图和世界光照之间对照。</p>
<p>开启<strong>诊断面板</strong>（也可用 <code>?seed=sun-court&amp;debug=1</code>）。先把准星对准可疑表面，再暂停并选择<strong>取样画面中心</strong>。<strong>导出 JSON</strong>保存这次命中、区块审计和当前相机位置。想测出生区块的构建用时，从带 <code>debug=1</code> 的链接进入。</p>
<p>选<strong>单帧原始间接光</strong>查看未经降噪的路径样本；用<strong>间接光方差</strong>判断亮度是否收敛，再切回<strong>世界光照</strong>对照。<strong>表面辐射缓存</strong>显示一米空间内按表面朝向分开的反弹光。</p>
<p>取样一根柱子后，打开<strong>柱体</strong>查看它属于哪个单元、柱身有多粗、柱顶有多高。<strong>世界</strong>会分别核对已加载单元的共享面、楼梯与挑高空间配对及垂直承重关系。</p>`
      : `<p>Click the live scene to enter. Pause to change the sound, enter a new world seed, or inspect surface normals.</p>
<h2>Keyboard and mouse</h2>
<p>Move with <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> or the arrow keys. Hold <kbd>Shift</kbd> to walk quickly and <kbd>C</kbd> to crouch. Move the mouse to look around, or drag if pointer lock is unavailable. Press <kbd>Esc</kbd> to pause.</p>
<h2>Gamepad</h2>
<p>Move with the left stick and look with the right. Press the left stick to walk quickly, <kbd>B</kbd> to crouch, and <kbd>Start</kbd> to pause.</p>
<h2>Touch</h2>
<p>Drag on the left to walk and on the right to look. Tap the pause button in the top-right corner.</p>
<h2>Plan</h2>
<p>Pause and turn on <strong>Diagnostics</strong>. Resume and press <kbd>M</kbd> or tap the Plan button. To see another floor, pause and choose a <strong>Plan level</strong>.</p>
<h2>Diagnostics</h2>
<p>Pause and choose a <strong>Render view</strong>. Use the color key to read joints, district coverage, or lighting. Press <kbd>B</kbd> or <kbd>Shift</kbd> + <kbd>B</kbd> while playing to cycle views. Press <kbd>V</kbd> to compare the last inspection view with normal lighting.</p>
<p>Enable <strong>Diagnostics</strong> in Pause or enter with <code>?seed=sun-court&amp;debug=1</code>. Aim at a surface, pause, then select <strong>Sample center</strong>. <strong>Export JSON</strong> saves the hit, district audit, and camera pose. Enter with <code>debug=1</code> to time the spawn district.</p>
<p>Compare <strong>Unfiltered indirect light</strong> with <strong>Indirect light variance</strong> to see which surfaces have converged. <strong>Surface radiance cache</strong> shows the bounce lighting stored for each metre and surface orientation.</p>
<p>Sample a column and open <strong>Columns</strong> to see its owner cell, radius, and height. <strong>World</strong> checks shared faces, stair and tall-bay pairs, and vertical support between loaded cells.</p>`
  }
`;
}
