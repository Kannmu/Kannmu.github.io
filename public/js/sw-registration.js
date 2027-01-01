/* Registration starts after the page's first load, outside its rendering work. */
(() => {
  if (document.documentElement.hasAttribute('data-article-frame') || !('serviceWorker' in navigator)) return;
  const url = document.currentScript?.dataset.workerUrl || '/sw.js';

  function register() {
    const update = () => {
      if (navigator.onLine === false) return;
      return navigator.serviceWorker.register(url, { updateViaCache: 'none' }).catch(() => {});
    };
    if ('requestIdleCallback' in window) window.requestIdleCallback(update, { timeout: 2000 });
    else window.setTimeout(update, 1000);
  }

  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
})();
