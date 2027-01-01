(() => {
  'use strict';
  if (document.documentElement.hasAttribute('data-article-frame')) return;
  const seen = new Set();
  let pending, timer;
  function cancel() {
    clearTimeout(timer);
    pending = undefined;
  }
  function leave(event) {
    if (pending?.contains(event.target) && !pending.contains(event.relatedTarget)) cancel();
  }
  function consider(event) {
    if (event.pointerType === 'touch' || event.buttons) return;
    const anchor = event.target?.closest?.('a[href]');
    if (anchor?.matches('.toolbox-open') && HTMLScriptElement.supports?.('speculationrules') && document.querySelector('script[type="speculationrules"]')) return;
    if (anchor === pending || seen.size >= 3) return;
    cancel();
    if (!anchor || (event.type === 'focusin' && !anchor.matches(':focus-visible')) || anchor.hasAttribute('download') || anchor.target && anchor.target !== '_self' || anchor.relList.contains('nofollow')) return;
    // Only warm public document routes. Never speculate about a query or file download.
    let url;
    try { url = new URL(anchor.href); } catch { return; }
    if (url.origin !== location.origin || !url.pathname.endsWith('/') || url.pathname === location.pathname || url.search) return;
    if (navigator.serviceWorker?.controller && anchor.matches('[data-site-language], [data-tool-locale]')) return;
    url.hash = '';
    if (seen.has(url.href)) return;
    pending = anchor;
    timer = setTimeout(() => {
      pending = undefined;
      const network = navigator.connection;
      if (document.hidden || navigator.onLine === false || network?.saveData || /(?:2|3)g$/.test(network?.effectiveType)) return;
      if (!anchor.isConnected || !anchor.getClientRects().length || anchor.href.split('#')[0] !== url.href) return;
      seen.add(url.href);
      const link = document.createElement('link');
      link.rel = 'prefetch'; link.as = 'document'; link.href = url.href; link.fetchPriority = 'low';
      document.head.append(link);
    }, event.type === 'focusin' ? 220 : 120);
  }
  document.addEventListener('pointerover', consider, { passive: true });
  document.addEventListener('pointerout', leave, { passive: true });
  document.addEventListener('focusin', consider);
  document.addEventListener('focusout', leave);
  document.addEventListener('click', cancel, true);
  document.addEventListener('visibilitychange', cancel);
  window.addEventListener('pagehide', cancel);
})();
