import renderGameGuideBackHtml from './game-guide-back.js';
export default function renderStrataCourtsGuideHtml({ page, site }) {
  const zh = page.lang === 'zh-CN';
  return renderGameGuideBackHtml({ page, site }, {
    id: 'back-to-city', label: zh ? '返回 Strata Courts' : 'Back to Strata Courts', query: 'seed,no-pointer-lock',
  }) + (zh ? `<p>等画面加载好后点「进入」。想换一个布局，先暂停，再在「世界种子」中输入一个值，点「打开」。同一个种子会生成相同的建筑。</p>
<h2>键盘和鼠标</h2><p>用 <kbd>WASD</kbd> 或方向键移动，按住 <kbd>Shift</kbd> 快步走，按住 <kbd>C</kbd> 下蹲。鼠标锁定时，移动鼠标环顾四周。没锁定时可以拖动画面，也可以用 <kbd>IJKL</kbd> 转动视角。按 <kbd>Esc</kbd> 暂停。</p>
<h2>触屏和手柄</h2><p>在左半屏拖动手指来走路，在右半屏拖动来环顾。点右上角可以暂停。用手柄时，左摇杆管移动，右摇杆管视角。按下左摇杆可以快步走，按住 B 下蹲，按 Start 暂停或继续。</p>
<h2>画面和声音</h2><p>游戏需要支持 WebGPU 的浏览器。如果无法使用 WebGPU，可以检查浏览器是否开启了硬件加速，或换用支持 WebGPU 的浏览器。暂停后，在「渲染分辨率」可以选「原生」，或选一个固定短边像素数的尺寸。画面的宽高比始终与屏幕一致。</p>
<p>「曝光补偿」每增加 1 EV，送入显示曲线的光量就翻倍。转动视角会保留已经算好的墙面和地面光照。想听行走时的声音，可以在暂停菜单打开「脚步声」，再点「继续探索」。</p>` :
    `<p>Wait for the view to load and choose <strong>Enter</strong>. To change the layout, pause, enter a value in <strong>World seed</strong>, and choose <strong>Open</strong>. The same seed generates the same buildings.</p>
<h2>Keyboard and mouse</h2><p>Move with <kbd>WASD</kbd> or the arrow keys. Hold <kbd>Shift</kbd> to move faster or hold <kbd>C</kbd> to crouch. When the mouse is locked to the game, move it to look around. When it is unlocked, drag the scene or use <kbd>IJKL</kbd> to turn. Press <kbd>Esc</kbd> to pause.</p>
<h2>Touch and gamepad</h2><p>Drag on the left half of the screen to walk and on the right half to look around. Tap the top right to pause. On a gamepad, move with the left stick and look with the right stick. Press the left stick to move faster, hold B to crouch, and press Start to pause or resume.</p>
<h2>Display and sound</h2><p>The game needs a browser with WebGPU. If WebGPU is unavailable, check that hardware acceleration is enabled or try a browser that supports WebGPU. While paused, use <strong>Resolution</strong> to select <strong>Native</strong> or a size with a fixed number of pixels on its shorter edge. The picture keeps the screen’s aspect ratio.</p>
<p>Adding 1 EV to <strong>Exposure</strong> doubles the light value sent to the display curve. Turning keeps the light already calculated on walls and floors. To hear your steps, turn on <strong>Footsteps</strong> in the pause menu and choose <strong>Resume</strong>.</p>`);
}
