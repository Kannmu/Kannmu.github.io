(() => {
  'use strict';
  const search = document.getElementById('searchPage');
  if (search?.dataset.searchModule) {
    const retry = search.querySelector('[data-search-retry]');
    const status = search.querySelector('#search-status');
    let attempts = 0;
    async function load() {
      search.removeEventListener('site-search:open', load);
      retry.removeEventListener('click', load);
      if (search.hasAttribute('data-search-ready')) return;
      if (!retry.hidden) search.querySelector('input').focus();
      retry.hidden = true;
      status.textContent = '';
      const url = new URL(search.dataset.searchModule, location.href);
      // Browsers can remember a failed module fetch for the life of the document.
      if (attempts++) url.searchParams.set('retry', attempts);
      try {
        await import(url.href);
      } catch {
        status.textContent = document.documentElement.lang === 'zh-CN' ? '暂时无法搜索。' : 'Search is temporarily unavailable.';
        retry.hidden = false;
        retry.addEventListener('click', load);
        search.addEventListener('site-search:open', load);
      }
    }
    if (search.open) load();
    else search.addEventListener('site-search:open', load);
  }

  // These full-screen dialogs fill the viewport, so their blank surface is not ::backdrop.
  for (const dialog of document.querySelectorAll('dialog[data-surface-dismiss]')) {
    let pressedOnSurface = false;
    dialog.addEventListener('pointerdown', (event) => {
      if (event.isPrimary) pressedOnSurface = event.button === 0 && event.target === dialog;
    });
    dialog.addEventListener('pointercancel', (event) => {
      if (event.isPrimary) pressedOnSurface = false;
    });
    dialog.addEventListener('click', (event) => {
      const dismiss = pressedOnSurface && event.detail > 0 && event.target === dialog &&
        document.elementFromPoint(event.clientX, event.clientY) === dialog;
      pressedOnSurface = false;
      if (dismiss) dialog.close();
    });
  }
})();
