import { copyText, createToolIcon, downloadFile, toolStorage } from './runtime.js';
import { createCopyFeedback } from './copy-feedback.mjs';

const root = document.querySelector('#tool-app');
const status = document.querySelector('#tool-status');
const lang = document.documentElement.lang;
let toast;
const report = (message, tone = 'neutral') => {
  if (status) { status.textContent = message; status.dataset.tone = tone; return; }
  const host = document.querySelector('[data-tool-toast]');
  if (host) void import('./toast.mjs').then(({ createToast }) => {
    (toast ??= createToast(host)).show(message, { tone, duration: 4500 });
  });
};

try {
  // The Astro layout emits one entry, shared by / and /zh/.
  const app = new URL(root.dataset.toolEntry || './app.js', document.baseURI);
  const id = root.dataset.toolId || app.pathname.split('/').at(-2);
  const { mount } = await import(app.href);
  await mount({
    root, lang, report, copyText, downloadFile, storage: toolStorage(id), createCopyFeedback,
    icon: (name) => createToolIcon(root.dataset.toolIcons || '../shared/icons.svg', name),
  });
  performance.mark(`kannmu:${id}:ready`);
} catch (error) {
  report(lang === 'zh-CN' ? '工具加载失败，请刷新页面重试。' : 'The tool could not load. Refresh to try again.', 'error');
  console.error(error);
}
