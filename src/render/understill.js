import localeAssets from './locale-control-assets.js';
import language from './locale-control.js';
import palette from './site-palette.js';

export default function understill({ page, site }) {
  const zh = page.lang === 'zh-CN';
  const hint = zh
    ? '洄昼。点击开启空间声和鼠标环视。用 WASD 移动，Shift 加速，C 蹲下，空格拍手，Esc 暂停。触屏左侧移动，右侧环视，双击右侧拍手。'
    : 'Understill. Click for spatial audio and mouse look. Move with WASD, hold Shift to run or C to crouch. Space claps, Escape pauses. On touch, move on the left, look on the right and double-tap the right to clap.';
  const alternate = zh
    ? { lang: 'en', href: '/games/understill/' }
    : { lang: 'zh-CN', href: '/games/understill/zh/' };
  const problem = zh
    ? '浏览器无法启动水庭。请启用 JavaScript 和 WebGL 2，并开启硬件加速后重新载入。'
    : 'The bathhouse could not start. Enable JavaScript, WebGL 2 and hardware acceleration, then reload.';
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
