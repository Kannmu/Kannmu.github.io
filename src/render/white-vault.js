import switchLocale from './locale-switch.js';
import localeAssets from './locale-control-assets.js';
import palette from './site-palette.js';
import uiIcon from './ui-icon.js';

export default function whiteVault(context) {
  const { page } = context;
  const zh = page.lang === 'zh-CN';
  const icon = (name) => uiIcon(context, { name, inline: true });
  return `${palette(context)}${localeAssets(context)}
    <main id="game">
      <canvas id="vault" tabindex="0" aria-label="${page.title}" aria-describedby="controls"></canvas>
      <dialog id="access" open aria-labelledby="title">
        <h1 id="title">${page.title}</h1>
        <div class="fallback"><p>${page.description}</p>
          <p>${zh ? '需要启用 JavaScript，并使用支持 WebGPU 的浏览器与 GPU。' : 'Requires JavaScript and a WebGPU-capable browser and GPU.'}</p>
        </div>
        <div class="actions">
          <button type="button" id="resume">${icon('play')}${zh ? '继续漫游' : 'Resume'}</button>
          <div class="level">
            <label for="volume">${zh ? '音量' : 'Volume'}</label>
            <input id="volume" type="range" min="0" max="100" value="65">
            <button type="button" id="sound" role="switch" aria-checked="true" aria-label="${zh ? '声音' : 'Sound'}"></button>
          </div>
          <p hidden id="silent">${zh ? '浏览器无法启动音频。' : 'Audio is unavailable in this browser.'}</p>
        </div>
        <div id="controls">
          <p>${zh ? 'WASD 或方向键移动，Shift 快走。单击后移动鼠标环顾。未锁定时可拖动或按 IJKL。Esc 暂停。' : 'Walk with WASD or arrows. Hold Shift to hurry. Click to lock the mouse and look around. When unlocked, drag or use IJKL. Esc to pause.'}</p>
          <p>${zh ? '左侧拖动行走，右侧滑动环顾。三指暂停。' : 'Drag on the left to walk, on the right to look. Tap with three fingers to pause.'}</p>
        </div>
        <nav class="site-header">
          <a href="${zh ? '/zh' : ''}/games/">${icon('arrow-left')}${zh ? '游戏目录' : 'Games'}</a>
          ${switchLocale(context, { inline: true })}
        </nav>
      </dialog>
    </main>`;
}
