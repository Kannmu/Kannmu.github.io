import renderGameGuideBackHtml from './game-guide-back.js';
export default function renderStrataCourtsGuideHtml({ page, site }) {
  const zh = page.lang === 'zh-CN';
  return renderGameGuideBackHtml({ page, site }, {
    id: 'back-to-city', label: zh ? '返回 Strata Courts' : 'Back to Strata Courts', query: 'seed,no-pointer-lock',
  }) + (zh ? `<p>点击画面进入。暂停时可以更换种子，同一种子会重建相同的建筑。</p>
<h2>键鼠</h2><p><kbd>WASD</kbd> 或方向键移动，按住 <kbd>Shift</kbd> 快步，<kbd>C</kbd> 下蹲。移动鼠标、拖动画面或按 <kbd>IJKL</kbd> 转动视角。按 <kbd>Esc</kbd> 暂停。</p>
<h2>触屏和手柄</h2><p>左半屏拖动行走，右半屏滑动环视，轻点右上角暂停。手柄左右摇杆分别控制移动和视角，按下左摇杆快步，按住 B 下蹲，按 Start 暂停或继续。</p>
<h2>画面</h2><p>需要支持 WebGPU 的浏览器。暂停时可选原生分辨率或固定短边像素数，画面始终保持屏幕比例。曝光每增加 1 EV，送入显示曲线的光量翻倍。转动视角会保留已计算的表面光照。</p>` :
    `<p>Click the scene to enter. Pause to change the seed. The same seed rebuilds the same architecture.</p>
<h2>Keyboard and mouse</h2><p>Move with <kbd>WASD</kbd> or the arrow keys. Hold <kbd>Shift</kbd> to hurry or <kbd>C</kbd> to crouch. Look around with the mouse, drag on the scene or use <kbd>IJKL</kbd>. Press <kbd>Esc</kbd> to pause.</p>
<h2>Touch and gamepad</h2><p>Drag on the left to walk and on the right to look. Tap the top right to pause. On a gamepad use the left stick to walk and the right stick to look. Press the left stick to hurry, hold B to crouch and press Start to pause or resume.</p>
<h2>Display</h2><p>Requires WebGPU. Pause to select native resolution or a fixed short edge in pixels. The aspect ratio follows the screen. Adding 1 EV doubles the exposure before tone mapping. Turning preserves the light already computed on each surface.</p>`);
}
