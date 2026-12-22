import { escapeHtml } from '../lib/format.js';
import palette from './site-palette.js';
import localeAssets from './locale-control-assets.js';
import localeSwitch from './locale-switch.js';

export default function tide(context) {
  const { page } = context;
  const zh = page.lang === 'zh-CN';
  const label = zh
    ? '停潮。点击开启声音，WASD 或方向键行走，鼠标或 IJKL 环视。触屏左侧移动，右侧环视。'
    : 'Still Tide. Click for sound. Walk with WASD or arrows. Look with the mouse or IJKL. On touchscreens move on the left and look on the right.';
  // Canvas fallback is only displayed if the 3D scene cannot start.
  return `${palette(context)}${localeAssets(context)}<main>
    <canvas id="tide" tabindex="0" aria-label="${label}">
      <section>
        <h1>${escapeHtml(page.title)}</h1>
        <p>${escapeHtml(page.description)}</p>
        <p>${zh ? '无法打开场景。请确认浏览器已启用 JavaScript 和 WebGL 2，再刷新页面。' : 'The scene could not start. Enable JavaScript and WebGL 2, then reload.'}</p>
        <nav><a href="${zh ? '/zh/games/' : '/games/'}">${zh ? '游戏目录' : 'Games'}</a> ${localeSwitch(context)}</nav>
      </section>
    </canvas>
  </main>`;
}
