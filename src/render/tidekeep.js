import { projectNotes } from '../lib/project-notes.js';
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
        <div id="tools">
          <button id="sprint" type="button" aria-pressed="false" hidden>${t('Run','疾走')}</button>
          <button id="pause" type="button" aria-label="${t('Pause','暂停')}">${icon('pause')}</button>
        </div>
        <div id="stick"><span></span></div>
      </div>
      <section id="menu" aria-labelledby="title">
        <nav class="site-header">
          <a id="back" href="${zh?'/zh':''}/games/">${icon('arrow-left')}${t('Games','游戏目录')}</a>
          ${switchLocale(context, { inline:true })}
        </nav>
        <div id="panel">
          <h1 id="title">${page.title}</h1>
          <p id="intro">${t('Walk from the pier across the causeway and through the castle’s five connected water halls.','从码头走过海桥，步行探索城堡里五座相连的水厅。')}</p>
          <div id="choices">
            <button id="enter" type="button">${icon('play')}<span>${t('Enter the island','登岛探索')}</span></button>
          </div>
          <p id="controls">${t('Use WASD or the arrow keys to walk, Shift to run, and C to lower your view. Look with the mouse or IJKL. Press Esc to pause. On a touchscreen, drag on the left to walk and on the right to look.','用 WASD 或方向键行走，按 Shift 疾走，按 C 压低视角。用鼠标或 IJKL 环视，按 Esc 暂停。触屏左侧滑动行走，右侧拖动环视。')}</p>
          <noscript>${t('The game needs JavaScript and a browser with WebGL 2. You can read the walking route below without starting the game.','游戏需要启用 JavaScript，并使用支持 WebGL 2 的浏览器。不启动游戏也可以阅读下方的路线。')}</noscript>
          ${projectNotes({ page, site })}
        </div>
      </section>
      <p id="status" role="status" hidden></p>
    </main>`;
}
