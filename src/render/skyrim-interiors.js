import { projectNotes } from '../lib/project-notes.js';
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
  const query='?v='+site.asset_versions.skyrim_interiors_runtime;
  const modules=page.game_versioned_imports.map(path=>
    `<link rel="modulepreload" href="${path}${query}">`).join('');
  return `${modules}
  <link rel="preload" as="fetch" crossorigin href="/games/skyrim-interiors/WhiterunBanneredMare/preview0.bin${query}">
  <link rel="preload" as="fetch" crossorigin href="/games/skyrim-interiors/order.wasm${query}">
  ${palette(context)}${localeAssets(context)}
  <main id="game">
    <img id="poster" src="/games/skyrim-interiors/poster.webp${query}" alt="">
    <canvas id="world" tabindex="-1" aria-label="${page.title}" aria-describedby="help"></canvas>
    <dialog id="menu" aria-labelledby="title" open>
      <nav class="site-header"><a href="${zh?'/zh':''}/games/">${icon('arrow-left')}${t('Games','游戏目录')}</a>${switchLocale(context,{inline:true})}</nav>
      <h1 id="title">${page.title}</h1>
      <p>${t('Choose a scene and a view, then click Explore when the preview is ready.','选好场景和视角，等预览准备好后点「进入场景」。')}</p>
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
        ${slider('music',t('Music','音乐音量'),0,100,45)}
        ${slider('sensitivity',t('Sensitivity','灵敏度'),30,200,100)}
        ${slider('speed',t('Walk speed','步速'),40,200,100)}
        ${slider('exposure',t('Brightness','亮度'),60,170,100)}
        ${slider('opening',t('Cutaway','开口'),0,100,50)}
        ${slider('softness',t('Feather','羽化'),55,165,100)}
        <button id="reset" type="button">${t('Reset view and settings','重置视角与设置')}</button>
      </details>
      <p id="help">${t('In Diorama, drag with the left mouse button to rotate, drag with the right button to pan, and scroll to zoom. In First person, use WASD to walk, the mouse to look around, and Space to jump. Press V to switch views or Esc to open the menu.','在「微缩观赏」中，按住鼠标左键拖动可旋转，按住右键拖动可平移，滚动滚轮可缩放。在「第一人称」中，用 WASD 行走，鼠标环视，空格跳跃。按 V 切换视角，按 Esc 打开菜单。')}</p>
      <button type="button" id="retry" hidden>${t('Retry HD download','重新加载高清场景')}</button>
      <button type="button" id="enter" disabled>${icon('play')}<span role="status">${t('Loading…','加载中…')}</span></button>
      <noscript>${t('Enable JavaScript and reload to enter a scene. Your browser also needs WebGL 2, WebAssembly and module Workers.','请启用 JavaScript 并刷新页面，再进入场景。浏览器还需支持 WebGL 2、WebAssembly 和模块 Worker。')}</noscript>
      ${projectNotes({ page, site })}
    </dialog>
  </main>`;
}
