import { copyText, downloadFile, toolStorage } from './runtime.js';

const root = document.querySelector('#tool-app');
const status = document.querySelector('#tool-status');
const report = (message, tone = 'neutral') => {
  status.textContent = message;
  status.dataset.tone = tone;
};
const app = new URL('./app.js', document.baseURI);
const id = app.pathname.split('/').at(-2);

try {
  const { mount } = await import(app.href);
  await mount({ root, report, copyText, downloadFile, storage: toolStorage(id) });
} catch (error) {
  report('工具加载失败，请刷新页面重试。', 'error');
  console.error(error);
}
