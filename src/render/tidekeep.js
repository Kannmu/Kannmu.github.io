import switchLocale from './locale-switch.js';
import localeAssets from './locale-control-assets.js';
import palette from './site-palette.js';
import uiIcon from './ui-icon.js';

export default function tidekeep(context) {
  const { page, site } = context;
  const zh = page.lang === 'zh-CN';
  const t = (en, cn) => zh ? cn : en;
  const icon = name => uiIcon(context, { name, inline:true });
  const poster = '/games/tidekeep/poster.webp?v=' + site.asset_versions.tidekeep_runtime;
  return `${palette(context)}${localeAssets(context)}
    <main id="game">
      <img id="backdrop" src="${poster}" alt="" fetchpriority="high">
      <canvas id="island" tabindex="-1" aria-label="${page.title}" aria-describedby="controls"></canvas>
      <div id="hud" hidden>
        <div id="bearing"><span id="needle">${icon('compass')}</span><span id="where"></span></div>
        <div id="tools">
          <button id="hide" type="button" aria-pressed="false" aria-label="${t('Hide route markers','隐藏路标')}">${icon('focus')}</button>
          <button id="pause" type="button" aria-label="${t('Pause','暂停')}">${icon('pause')}</button>
        </div>
        <div id="markers"></div>
        <div id="stick"><span></span></div>
        <button type="button" id="turn" hidden>${icon('compass')} ${t('Face the next path','转向路标')}</button>
      </div>
      <section id="menu" aria-labelledby="title">
        <nav class="site-header">
          <a id="back" href="${zh?'/zh':''}/games/">${icon('arrow-left')}${t('Games','游戏目录')}</a>
          ${switchLocale(context, { inline:true })}
        </nav>
        <div id="panel">
          <h1 id="title">${page.title}</h1>
          <p id="intro">${t('Cross the sea bridge. Find the pool beneath the dome.','渡过海桥，寻找穹顶下的水池。')}</p>
          <div id="choices">
            <button id="enter" type="button">${icon('play')}<span>${t('Set sail','启航')}</span></button>
            <button id="log" type="button" hidden>${icon('map')}<span></span></button>
          </div>
          <p id="controls">${t('Look around by dragging on the right or using IJKL. Tap a marker or press WASD to travel. Esc pauses the game.','在右侧拖动或按 IJKL 环视。点选路标或按 WASD 移至下一处，Esc 暂停。')}</p>
          <noscript>${t('Enable JavaScript and WebGL 2 for this first-person island walk.','启用 JavaScript 和 WebGL 2 即可第一人称探索岛堡。')}</noscript>
        </div>
      </section>
      <dialog id="journal" aria-labelledby="journal-title">
        <div><h2 id="journal-title">${t('Visited places','足迹')}</h2>
        <button id="close" type="button" aria-label="${t('Close','关闭')}">${icon('x')}</button></div>
        <div id="stops"></div>
      </dialog>
      <p id="status" role="status" hidden></p>
    </main>`;
}
