import { escapeHtml } from '../lib/format.js';
import palette from './site-palette.js';
import localeAssets from './locale-control-assets.js';
import localeSwitch from './locale-switch.js';

export default function tide(context) {
  const { page } = context;
  const zh = page.lang === 'zh-CN';
  const label = zh
    ? '停潮。点击开启声音，用 WASD 或方向键行走，用鼠标或 IJKL 环视。按 Esc 放开鼠标。用触屏时，在左侧滑动可行走，在右侧滑动可环视。'
    : 'Still Tide. Click to turn on sound. Use WASD or the arrow keys to walk and the mouse or IJKL to look around. Press Esc to release the mouse. On a touchscreen, drag on the left to walk and on the right to look around.';
  // Canvas fallback is only displayed if the 3D scene cannot start.
  return `${palette(context)}${localeAssets(context)}<main>
    <canvas id="tide" tabindex="0" aria-label="${label}">
      <section>
        <h1>${escapeHtml(page.title)}</h1>
        <p>${escapeHtml(page.description)}</p>
        <p>${zh ? '场景没有加载成功。请用支持 WebGL 2 和模块 Worker 的浏览器，确认已启用 JavaScript，再刷新页面。' : 'The scene did not load. Use a browser that supports WebGL 2 and module Workers, make sure JavaScript is enabled, and reload.'}</p>
        <nav><a href="${zh ? '/zh/games/' : '/games/'}">${zh ? '游戏目录' : 'Games'}</a> ${localeSwitch(context)}</nav>
      </section>
    </canvas>
  </main>`;
}
