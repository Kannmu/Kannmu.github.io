import switchLocale from './locale-switch.js';
import localeAssets from './locale-control-assets.js';
import palette from './site-palette.js';

export default function whiteVault(context) {
  const { page } = context;
  const zh = page.lang === 'zh-CN';
  const controls = zh
    ? 'WASD 移动，Shift 快走。拖动或单击锁定鼠标环顾，IJKL 也可转向。触屏左侧拖动移动，右侧滑动环顾。Esc 暂停，按 Enter 或轻触继续。'
    : 'Walk with WASD. Hold Shift to move faster. Drag to look, click for mouse lock, or look with IJKL. On touch screens drag left to move and right to look. Esc pauses. Enter or tap to resume.';
  return `${palette(context)}${localeAssets(context)}
    <main id="game">
      <canvas id="vault" tabindex="0" aria-label="${page.title}" aria-describedby="controls"></canvas>
      <section id="access">
        <h1>${page.title}</h1>
        <p>${page.description}</p><p id="controls">${controls}</p>
        <p>${zh ? '需要启用 JavaScript 和 WebGL 2。' : 'Requires JavaScript and WebGL 2.'}</p>
        <a href="${zh ? '/zh' : ''}/games/">${zh ? '游戏目录' : 'Games'}</a>
        ${switchLocale(context)}
      </section>
    </main>`;
}
