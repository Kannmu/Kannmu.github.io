import switchLocale from './locale-switch.js';
import localeAssets from './locale-control-assets.js';
import palette from './site-palette.js';
import uiIcon from './ui-icon.js';

export default function interiors(context) {
  const {page,site}=context;
  const zh=page.lang==='zh-CN';
  const t=(a,b)=>zh?b:a;
  const icon=name=>uiIcon(context,{name,inline:true});
  const slider=(id,label,min,max,value)=>`<label>${label}<input id="${id}" type="range" min="${min}" max="${max}" value="${value}"></label>`;
  return `${palette(context)}${localeAssets(context)}
  <link rel="stylesheet" href="/css/site-transitions.css?v=${site.asset_versions.site_transitions_css}">
  <main id="game">
    <img id="poster" src="/games/skyrim-interiors/poster.webp?v=${site.asset_versions.skyrim_interiors_runtime}" alt="">
    <canvas id="world" tabindex="-1" aria-label="${page.title}" aria-describedby="help"></canvas>
    <dialog id="menu" aria-labelledby="title" open>
      <nav class="site-header"><a href="${zh?'/zh':''}/games/">${icon('arrow-left')}${t('Games','游戏目录')}</a>${switchLocale(context,{inline:true})}</nav>
      <h1 id="title">${page.title}</h1>
      <p>${t('Turn the rooms in your hands or step inside.','旋转微缩场景，或走进房间。')}</p>
      <select id="room" aria-label="${t('Scene','场景')}">
        <option value="WhiterunBanneredMare">${t('The Bannered Mare','母马横幅酒馆')}</option>
        <option value="WhiterunDragonsreach">${t('Dragonsreach','龙临堡')}</option>
        <option value="BleakFallsBarrow02">${t('Bleak Falls Sanctum','寒落山峰圣殿')}</option>
      </select>
      <div class="modes">
        <button type="button" id="orbit" aria-pressed="true">${t('Diorama','微缩观赏')}</button>
        <button type="button" id="walk" aria-pressed="false">${t('First person','第一人称')}</button>
      </div>
      <details><summary>${t('Controls and image','操控与画面')}</summary>
        ${slider('sensitivity',t('Sensitivity','灵敏度'),30,200,100)}
        ${slider('speed',t('Walk speed','步速'),40,200,100)}
        ${slider('exposure',t('Brightness','亮度'),60,170,100)}
        ${slider('opening',t('Cutaway','开口'),0,100,50)}
        ${slider('softness',t('Feather','羽化'),55,165,100)}
        <button id="reset" type="button">${t('Reset view and settings','重置视角与设置')}</button>
      </details>
      <p id="help">${t('Drag to orbit, scroll to zoom, right-drag to pan. Walk with WASD and look with the mouse. V switches views. Esc opens the menu.','拖动旋转，滚轮缩放，右键拖动平移。WASD 行走，鼠标环视。V 切换视角，Esc 打开菜单。')}</p>
      <button type="button" id="enter" disabled>${icon('play')}<span role="status">${t('Loading…','加载中…')}</span></button>
      <noscript>${t('Explore three interiors with JavaScript and WebGPU.','启用 JavaScript 和 WebGPU，探索三处室内场景。')}</noscript>
    </dialog>
  </main>`;
}
