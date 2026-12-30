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
          <p id="intro">${t('Cross the causeway. Follow the light into the flooded halls.','走过长桥，循着天光深入城堡的水厅。')}</p>
          <div id="choices">
            <button id="enter" type="button">${icon('play')}<span>${t('Enter the island','登岛探索')}</span></button>
          </div>
          <p id="controls">${t('Walk with WASD, run with Shift. Look with the mouse or IJKL. Press Esc to pause. On touchscreens, drag the left side to walk and the right to look.','WASD 行走，Shift 疾走，鼠标或 IJKL 环视，Esc 暂停。触屏左侧滑动行走，右侧拖动环视。')}</p>
          <noscript>${t('Enable JavaScript and WebGL 2 for this first-person island walk.','启用 JavaScript 和 WebGL 2 即可第一人称探索岛堡。')}</noscript>
          ${projectNotes({ page, site })}
        </div>
      </section>
      <p id="status" role="status" hidden></p>
    </main>`;
}
