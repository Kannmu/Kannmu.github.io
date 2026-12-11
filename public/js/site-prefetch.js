(() => {
  'use strict';
  const seen = new Set();
  const slow = navigator.connection?.saveData || /(^|-)2g$/.test(navigator.connection?.effectiveType ?? '');
  if (slow) return;
  function warm(event) {
    if (navigator.onLine === false) return;
    if (event.type === 'pointerover' && event.pointerType === 'touch') return;
    const anchor = event.target?.closest?.('a[href]');
    if (!anchor || anchor.hasAttribute('download') || anchor.target && anchor.target !== '_self' || anchor.relList.contains('nofollow')) return;
    // Offline tools and games already cache their translated pages.
    if (navigator.serviceWorker?.controller && anchor.matches('[data-site-language], [data-tool-locale]')) return;
    let url;
    try { url = new URL(anchor.href, location.href); } catch { return; }
    if (url.origin !== location.origin || !/^https?:$/.test(url.protocol) || url.pathname === location.pathname || /\.[a-z0-9]{2,6}$/i.test(url.pathname)) return;
    url.hash = '';
    const key = url.href;
    if (seen.has(key)) return;
    seen.add(key);
    const link = document.createElement('link');
    link.rel = 'prefetch'; link.as = 'document'; link.href = key; link.fetchPriority = 'low';
    document.head.append(link);
  }
  document.addEventListener('pointerover', warm, {passive:true});
  document.addEventListener('focusin', warm, {passive:true});
})();
