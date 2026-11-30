/* Registration starts after the page's first load, outside its rendering work. */
(() => {
  if (!('serviceWorker' in navigator)) return;

  function register() {
    const update = () => navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
      .catch(() => {});
    if ('requestIdleCallback' in window) window.requestIdleCallback(update, { timeout: 2000 });
    else window.setTimeout(update, 1000);
  }

  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
})();
