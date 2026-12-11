import { copyText, createGameIcon, downloadFile, gameStorage, createCopyFeedback } from './game-runtime.mjs';

const root = document.querySelector('#game-app');
const status = document.querySelector('#game-status');
const lang = document.documentElement.lang;
const report = (message, tone = 'neutral') => {
  status.textContent = message;
  status.dataset.tone = tone;
};

try {
  const app = new URL(root.dataset.gameEntry || './app.js', document.baseURI);
  const id = root.dataset.gameId || app.pathname.split('/').at(-2);
  const { mount } = await import(app.href);
  await mount({
    root, lang, report, copyText, downloadFile, storage: gameStorage(id), createCopyFeedback,
    icon: (name) => createGameIcon(root.dataset.gameIcons || '/games/shared/game-icons.svg', name),
  });
  performance.mark(`kannmu-game:${id}:ready`);
} catch (error) {
  report(lang === 'zh-CN' ? '游戏加载失败，请刷新页面重试。' : 'The game could not load. Refresh to try again.', 'error');
  console.error(error);
}
