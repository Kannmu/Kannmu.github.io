import icon from './ui-icon.js';
import closeButton from './dialog-close.js';

// Silhouettes specific to the five painting tools. All navigation uses the site sprite.
const glyph = body => `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const drop = glyph('<path fill="currentColor" stroke="none" d="M16 2C14 7 6 15 6 20a10 10 0 0 0 20 0C26 15 18 7 16 2Z"/><path stroke="white" d="M10 20q0 4 4 5"/>');
const tools = [
  '<g transform="rotate(40 16 16)"><path d="M9 5h14v11H9zM9 16v4h5v7a2 2 0 0 0 4 0v-7h5v-4M13 5v4m5-4v7"/><path class="paint" d="M9 5h14v4l-3 2-4-2-4 3-3-1Z"/></g>',
  '<rect class="paint" x="3" y="4" width="21" height="9" rx="2"/><path d="M24 8h4v8l-12 3v3M14 22h4v7h-4zM7 14v4m5-5v2"/>',
  '<path d="M12 12h15v6h-6l3 10h-6l-3-10h-3zM10 13v4M16 19v3"/><path class="paint" d="M15 4h11v5l-3 3h-5l-3-3z"/><path d="M3 11l3 1M2 15h4m-3 4 3-1"/>',
  '<path d="M2 7h10m8 0h10M7 7v5l4 4m14-9v5l-4 4M9 20l-3 4m17-4 3 4M3 11h7m12 0h7"/><path class="paint" d="M9 14h14l-2 6H11z"/><path d="M16 24v4m-4-5-2 3m10-3 2 3"/>',
  '<path class="paint" d="M8 19a6 6 0 1 1 2-12c4-7 14-4 14 3a5 5 0 1 1 0 10Z"/><path d="m9 23-2 4m10-4-2 5m10-5-2 4"/>',
].map(glyph);

export default function paintMoon({ page, site }) {
  const zh = page.lang === 'zh-CN';
  const t = (en, cn) => zh ? cn : en;
  const ui = name => icon({ site }, { name, inline: true });
  const dismiss = closeButton({ site }, { label: t('Close', '关闭'), button_class: 'inc-button compact' });
  const dialog = (id, name, body) => `<dialog id="${id}" aria-labelledby="${id}-heading">
    <header class="inc-heading"><h2 id="${id}-heading">${name}</h2>${dismiss}</header>${body}</dialog>`;
  const nav = (href, key, label) => `<a class="inc-button" href="${href}">${ui(key)}${label}</a>`;
  const action = (id, key, label) => `<button class="inc-button compact" id="${id}" title="${label}" aria-label="${label}" aria-haspopup="dialog">${ui(key)}</button>`;
  const guide = t('Field guide', '玩法指南');
  const stats = t('Logbook', '月面日志'), saves = t('Save & settings', '存档与设置');
  const first = t('Tap the moon for one stroke, or hold to keep painting.', '轻点月亮刷一笔，按住可以连刷。');
  const progress = t('Coverage', '覆盖率');
  const resource = (id, glyph, name) => `<div class="inc-resource" title="${name}">${glyph}<span class="sr">${name}</span><b id="${id}">0</b></div>`;
  const texture = `/games/paint-moon/luna.webp?v=${site.asset_versions.paint_moon_runtime}`;
  return `<main class="incremental" id="game">
    <canvas id="sky" aria-hidden="true" width="2200" height="1500"></canvas>
    <header class="top">
      <h1>${page.title}</h1>
      <nav><a class="inc-button compact" href="${page.url}guide/" aria-label="${guide}" title="${guide}">${ui('book-open')}</a>
        ${action('show-log', 'chart', stats)}${action('show-save', 'hard-drive', saves)}</nav>
    </header>
    <section class="studio" aria-label="${page.title}">
      <div class="meters">
        <div class="readout"><strong class="inc-value" id="percent">0%</strong>
        <progress class="inc-progress" id="meter" aria-label="${progress}" max="1" value="0"></progress></div>
        <div class="inc-resources">
          ${resource('wallet', drop, t('Drops to spend', '可用漆滴'))}
          ${resource('stroke', tools[0], t('Drops per stroke', '每笔漆滴'))}
          ${resource('speed', ui('clock'), t('Automatic drops per second', '每秒自动漆滴'))}
        </div>
      </div>
      <div class="orbit">
        <button type="button" id="moon" aria-label="${first}" disabled>
          <img id="terrain" src="${texture}" alt="" draggable="false" width="1280" height="1280" fetchpriority="high">
          <canvas width="640" height="640" id="coat" aria-hidden="true"></canvas>
          <span id="weather" aria-hidden="true" hidden></span>
          <span id="crew" aria-hidden="true" hidden>${tools.slice(1, 4).join('')}</span>
          <span id="target" aria-hidden="true" hidden>✦</span>
        </button>
        <span id="splash" aria-hidden="true"></span>
        <div id="hint">${tools[0]}${first}</div>
        <button class="inc-button" id="next" aria-haspopup="dialog" hidden>${ui('palette')}${t('New coat', '换色重刷')}</button>
      </div>
      <div class="inc-grid rack" role="group" aria-label="${t('Equipment', '升级装备')}">
        ${tools.map((art, i) => `<div class="slot"><button class="inc-card inc-button" disabled data-buy="${i}">
          <span class="tool inc-icon">${art}<b>0</b></span><span class="inc-rate"></span><span class="cost">${drop}<span></span></span>
        </button><span class="sr" id="why-${i}"></span></div>`).join('')}
      </div>
    </section>
    <div id="notice" role="status" hidden></div><p id="problem" role="alert" hidden></p>
    <noscript>${page.description} ${t('Painting and local saves require JavaScript.', '刷漆和本地存档需要启用 JavaScript。')}</noscript>
    ${dialog('log', stats, `<div class="inc-panel"><dl class="inc-stats"></dl></div>
      <h3>${t('Collection', '收藏册')} <span id="total"></span></h3><div id="gallery"></div>
      <h3>${t('Achievements', '成就')} <span id="badges"></span></h3><ul class="inc-achievements"></ul>`)}
    ${dialog('save', saves, `<div class="inc-panel">
      <p class="inc-note">${t('The game saves automatically in this browser. Use Export save before switching devices. A PNG cannot restore progress.', '游戏会在当前浏览器自动保存进度。换设备前请用「导出存档」备份。PNG 图片不能恢复进度。')}</p>
      <button class="inc-button" id="export">${ui('download')}${t('Export save', '导出存档')}</button>
      <button class="inc-button" id="import">${ui('arrow-up-to-line')}${t('Import save', '导入存档')}</button>
      <input type="file" id="file" accept=".json,application/json" hidden>
      <button class="inc-button" id="photo" disabled>${ui('camera')}${t('Save moon as PNG', '保存月亮图片')}</button>
      <button class="inc-button" id="reset">${ui('trash')}${t('Reset game', '清除进度')}</button>
      <p id="result" role="status"></p></div>
      <nav>${nav(zh ? '/zh/games/' : '/games/', 'gamepad-2', t('All games', '全部游戏'))}</nav>`)}
    ${dialog('palette', t('One more moon', '再刷一轮'), `<div class="inc-prestige">
      <div id="choices"></div><p id="design"></p><p id="reward"></p>
      <p class="inc-note">${t('Select Confirm new coat to clear the surface, balance and equipment. You keep your collection, achievements and lifetime stats.', '点「确认重刷」才会清空月面、余额和装备。收藏、成就和累计统计都会保留。')}</p>
      <button class="inc-button inc-button--primary" id="confirm-coat">${ui('refresh-cw')}${t('Confirm new coat', '确认重刷')}</button></div>`)}
  </main>`;
}
