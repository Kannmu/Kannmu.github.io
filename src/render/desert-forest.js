import switchLocale from './locale-switch.js';
import localeAssets from './locale-control-assets.js';
import palette from './site-palette.js';
import themeToggle, { controlsRuntime } from './theme-toggle.js';
import uiIcon from './ui-icon.js';
import { equipment } from '../../public/games/desert-forest/forest.mjs';

// Miniature field equipment. General navigation and controls use the site's sprite.
const art = body => `<svg aria-hidden="true" viewBox="0 0 40 40" stroke="#493e33" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;
const seed = art('<path fill="#ffb836" d="M33 5C29 8 12 4 6 19c-6 16 15 21 23 10 5-6 4-16 4-24Z"/><path fill="none" stroke="#fff4a8" stroke-width="4" d="M11 21q1-6 10-9"/><path stroke="#aa531e" d="m9 32 14-13"/>');
const tree = art('<path fill="#bb7137" d="M18 37V22h5v15Z"/><path fill="#459349" d="M19 3q10 0 10 10c13 3 8 22-7 15C7 36-2 17 10 13Q10 3 19 3Z"/><path fill="#97c84a" stroke="none" d="M19 5q9 0 7 11 8 1 4 7-5-5-12-1-8 4-10-2-1-4 5-6 0-9 6-9Z"/><path fill="none" stroke="#e7f58e" d="M16 12q1-4 5-4"/>');
const sprout = art('<ellipse fill="#c78245" cx="20" cy="33" rx="14" ry="3"/><path fill="#57ac49" d="M20 24Q4 25 3 11q16-2 17 13Z"/><path fill="#a3cf41" d="M20 19Q20 4 37 4q-1 16-17 15Z"/><path fill="none" d="M20 32q-1-17 10-22M20 24l-9-7"/>');
const tools = [
  '<path fill="none" d="M6 17Q6 1 20 1t14 16"/><path fill="#e29143" d="M5 13h30l-5 21q-10 5-20 0Z"/><path stroke="#ffe49b" stroke-width="3" d="m11 18 3 13"/><path d="m26 17-2 17"/><ellipse cx="20" cy="13" rx="15" ry="5" fill="#5ad4e3"/><path stroke="#fff" d="M13 13h8"/>',
  '<path fill="#80adac" d="M3 9h20q10 0 10 10v5H21v-3H3Z"/><path fill="none" stroke="#e3fae7" d="M7 12h16q6 0 6 5"/><path fill="#e6a14c" d="M2 7h6v16H2ZM19 21h16v5H19ZM12 3h7v5h-7Z"/><path fill="#46cce1" d="M27 27q-9 11 0 11t0-11Z"/>',
  '<path fill="#93aa72" d="M2 25 10 5l8 13L28 4l10 23Z"/><path fill="#3fa5b7" d="M4 20q11-8 31-2v13H4Z"/><path stroke="#b6ffff" d="M14 18h7M8 22h7"/><path fill="#ddaf78" d="M3 20q13 9 34-1v13q-19 9-34 0Z"/><path fill="#287c9e" d="M15 38V28h10v10"/><path stroke="#70dce4" d="M20 30v7"/>',
  '<path fill="none" stroke-width="3" d="M2 8h12m12 0h12M8 9v8h24V9M13 19l-4 9m18-9 4 9"/><rect x="11" y="12" width="18" height="12" rx="4" fill="#ffeed3"/><path stroke="#d05f28" stroke-width="3" d="M17 18h6"/><path stroke="#9b551b" stroke-width="3" d="m17 28-2 3m7-2 2 3m-4 3v2"/>',
  '<path fill="#91c1da" d="M9 24C1 24 0 11 10 11 13-1 30-1 31 12 40 12 40 24 31 24Z"/><path stroke="#fffdf0" stroke-width="4" fill="none" d="M9 16h5q1-10 9-9"/><path stroke="#2386b4" stroke-width="3" d="m12 29-3 5m12-5-4 8m13-8-3 5"/>',
  '<path fill="#e2ac60" d="M4 15h32v21H4Z"/><path fill="#c75736" d="M1 15 20 2l19 13-2 3L20 8 3 18Z"/><path fill="#83502c" d="M11 36V23l9-5 9 5v13Z"/><path fill="#d5e654" d="M20 31q-9-1-8-8 8 0 8 8Zm0 0q1-9 8-8 0 7-8 8Z"/><path stroke="#cfd562" d="M20 31v4"/>',
];
export default function render(context) {
  const { page } = context;
  const zh = page.lang === 'zh-CN';
  const t = (en, cn) => zh ? cn : en;
  const icon = name => uiIcon(context, { name, inline: true });
  const key = (id, name, label) => `<button class="key" id="${id}" title="${label}" aria-label="${label}">${icon(name)}</button>`;
  const title = t('Tap or click the sand to plant a tree. With the sand focused, press Space to plant in the centre. Each tree gives you a seed. Spend 12 seeds on a pipe to start growing trees automatically.', '轻点或点击沙地可以种树。用 Tab 选中沙地后，按空格会把树种在中央。每长成一棵树就收一粒种子。花 12 粒种子买一根水管，就能自动种树。');
  const games = t('/games/', '/zh/games/');
  return `${palette(context)}${localeAssets(context)}
  <main id="game" class="incremental">
    <h1 class="sr">${page.title}</h1><p class="sr" id="intro">${title}</p>
    <button id="land" aria-label="${t('Plant a tree', '种树')}" aria-describedby="intro"><canvas aria-hidden="true"></canvas></button>
    <div id="start" aria-hidden="true">${sprout}</div>
    <header id="hud">
      ${key('menu','menu',t('Menu & saves','菜单与存档'))}
      <button id="meters" class="inc-resources" aria-label="${t('Field journal','绿洲手记')}">
        <span class="inc-resource">${tree}<b class="inc-value" id="count">0</b><span id="target"></span><small class="inc-rate" id="speed"></small></span>
        <span class="inc-resource">${seed}<b class="inc-value" id="balance">0</b><small class="inc-rate">${icon('hand')}<span id="power">+1</span></small></span>
      </button>
      ${key('view','focus',t('Hide or show controls','隐藏或显示控件'))}
    </header>
    <button id="sun" hidden>${art('<path fill="#ffc844" d="M20 2C17 12 6 18 6 25a14 13 0 0 0 28 0C34 18 23 12 20 2Z"/><path fill="none" stroke="#fff7c0" stroke-width="4" d="M13 26q0-5 4-7"/>')}<b></b></button>
    <div id="dock">
      <div id="tip" hidden></div>
      <div class="inc-grid" id="tools">${equipment.map((item, i) => `<div class="slot"><button class="inc-card" disabled aria-label="${t(item.en,item.zh)}"><span class="level">0</span>${art(tools[i])}<span class="cost">${seed}<b>${item.spent[1]}</b></span></button><span class="sr"></span></div>`).join('')}
      <button id="batch" class="key" aria-label="${t('Buy quantity', '购买数量')}">×1</button></div>
      <button class="inc-button" id="next" hidden>${sprout}${t('New desert','下一片沙漠')}${icon('arrow-up-right')}</button>
    </div>
    <div id="message" role="status" hidden></div><div id="warning" role="alert" hidden></div>
    <dialog aria-labelledby="heading" id="journal" class="inc-panel">
      <div class="row"><h2 id="heading">${page.title}</h2>${key('close','x',t('Close','关闭'))}</div>
      <nav class="site-header row">${themeToggle({}, { lang: page.lang, class: 'key' })}${switchLocale(context, {inline:true})}
        <a class="key" href="${page.permalink}guide/" aria-label="${t('Field guide','玩法指南')}" title="${t('Field guide','玩法指南')}">${icon('book-open')}</a>
      </nav>
      <div class="row tabs">${[['chart',t('Stats','统计')],['sparkles',t('Awards','成就')],['hard-drive',t('Save','存档')]].map(([glyph,label],i)=>`<button class="inc-button" aria-controls="page${i}">${icon(glyph)}${label}</button>`).join('')}</div>
      <section id="page0"><h3 id="terrain"></h3><progress class="inc-progress" aria-label="${t('Tree target','植树目标')}"></progress><dl class="inc-stats"></dl></section>
      <section id="page1" hidden><ul class="inc-achievements"></ul></section>
      <section id="page2" hidden><p>${t('The game saves your progress in this browser. Before switching devices, use Export to save a file you can import on the new device.', '进度会自动保存在当前浏览器。换设备前请点「导出」，再到新设备导入这个文件。')}</p>
        <div class="row"><button id="export" class="inc-button">${icon('download')}${t('Export','导出')}</button>
        <button id="import" class="inc-button">${icon('arrow-up-to-line')}${t('Import','导入')}</button><input id="file" type="file" accept=".json,application/json" hidden>
        <button id="reset" class="inc-button">${icon('trash')}${t('Reset','重置')}</button></div>
        <p id="result" role="status"></p></section>
      <footer class="row"><a href="${games}">${icon('gamepad-2')}${t('All games','全部游戏')}</a></footer>
    </dialog>
    <dialog id="crossing" class="inc-prestige" aria-labelledby="destination">
      <h2 id="destination"></h2><p>${t('You’ll start the next desert without the trees, seeds, sun drops or tools from this one. Your awards, lifetime totals and heirlooms carry over.', '前往下一片沙漠会清空本轮的树、种子、阳光露珠和工具。成就、累计统计和传家种会保留。')}</p>
      <p id="inherit">${t('The heirloom multiplies growth by 1.12 from now on. Choose a bonus for automatic growth or hand planting:', '获得传家种后，生长倍率会永久乘以 1.12。再选一项自动种植或手种加成：')}</p>
      <div class="row"><button class="inc-button inc-button--primary" id="root"></button><button class="inc-button inc-button--primary" id="leaf">${t('Tap +19%','手种 +19%')}</button></div>
      <button class="inc-button" id="stay">${t('Stay here', '留在这里')}</button>
    </dialog>
    <noscript><p>${title}</p><p>${t('Enable JavaScript to play. The field guide is available without it.', '开启 JavaScript 后就能游玩。玩法指南无需开启也能阅读。')}</p><a href="${page.permalink}guide/">${t('Guide','玩法指南')}</a> / <a href="${games}">${t('All games','全部游戏')}</a></noscript>
  </main>${controlsRuntime}`;
}
