const status = document.querySelector('[data-zen-status]');
const app = document.querySelector('#app');

status.hidden = false;
try {
  await import('./assets/index-FuMY9UIK.js');
  if (!app.hasChildNodes()) throw new Error('ZenMux dashboard did not mount');
  status.hidden = true;
} catch (error) {
  status.textContent = status.dataset.failure;
  console.error(error);
}
