import localeAssets from './locale-control-assets.js';
import language from './locale-control.js';
import palette from './site-palette.js';

export default function understill({ page, site }) {
  const zh = page.lang === 'zh-CN';
  const hint = zh
    ? '洄昼。点击画面开启声音并用鼠标环视，也可以用 IJKL 转头。用 WASD 移动，按住 Shift 加速，按住 C 蹲下。按空格拍手，按 Esc 暂停。用触屏时，拖动左侧行走，拖动右侧环视，双击右侧拍手。'
    : 'Understill. Click the scene to turn on sound and look around with the mouse. You can also look around with IJKL. Use WASD to move, hold Shift to run, and hold C to crouch. Press Space to clap or Escape to pause. On a touch screen, drag on the left to walk and on the right to look around. Double tap on the right to clap.';
  const alternate = zh
    ? { lang: 'en', href: '/games/understill/' }
    : { lang: 'zh-CN', href: '/games/understill/zh/' };
  const problem = zh
    ? '水庭未能打开。请使用支持 WebGL 2 的浏览器，确认已启用 JavaScript 和硬件加速，然后重新载入页面。'
    : 'The bathhouse could not start. Use a browser that supports WebGL 2, make sure JavaScript and hardware acceleration are enabled, then reload the page.';
  return `${palette({site})}${localeAssets({site})}
    <main>
      <canvas id="understill" tabindex="0" aria-label="${hint}"></canvas>
      <section id="unavailable">
        <h1>${page.title}</h1>
        <p>${problem}</p>
        <a href="${zh ? '/zh/games/' : '/games/'}">${zh ? '回到游戏目录' : 'Back to Games'}</a>
        ${language({site}, alternate)}
      </section>
    </main>`;
}
