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
          <p>${zh ? '请启用 JavaScript，并使用支持 WebGPU 的浏览器和 GPU。' : 'Enable JavaScript and use a browser and GPU that support WebGPU.'}</p>
        </div>
        <div class="actions">
          <button type="button" id="resume">${icon('play')}${zh ? '继续漫游' : 'Resume'}</button>
          <div class="level">
            <label for="volume">${zh ? '音量' : 'Volume'}</label>
            <input id="volume" type="range" min="0" max="100" value="65">
            <button type="button" id="sound" role="switch" aria-checked="true" aria-label="${zh ? '声音' : 'Sound'}"></button>
          </div>
          <p hidden id="silent">${zh ? '浏览器无法启动声音，仍可继续漫游。' : 'The browser could not start audio. You can keep exploring without sound.'}</p>
        </div>
        <div id="controls">
          <p>${zh ? '按 WASD 或方向键行走，按住 Shift 快走。点击画面后移动鼠标可以环顾。如果鼠标没有锁定，可以在画面里拖动或按 IJKL 环顾。按 Esc 暂停。' : 'Use WASD or the arrow keys to walk. Hold Shift to walk faster. Click the view, then move the mouse to look around. If the pointer is unlocked, drag in the view or use IJKL to look around. Press Esc to pause.'}</p>
        </div>
        <nav class="site-header">
          <a href="${zh ? '/zh' : ''}/games/">${icon('arrow-left')}${zh ? '游戏目录' : 'Games'}</a>
          ${switchLocale(context, { inline: true })}
        </nav>
      </dialog>
    </main>`;
}
