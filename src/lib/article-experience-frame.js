// Runs before the site chrome and the official app. Check both the query and
// the same-origin parent-owned frame; visiting a shared query URL is unchanged.
(() => {
  if (new URLSearchParams(location.search).get('article-embed') !== '1' ||
      !window.frameElement?.hasAttribute('data-article-experience-frame')) return;
  document.documentElement.setAttribute('data-article-frame', '');
  document.addEventListener('click', event => {
    const link = event.target.closest?.('a[href]');
    if (!link || link.hasAttribute('download') || link.target) return;
    const url = new URL(link.href, location.href);
    if (!/^https?:$/.test(url.protocol) || (url.origin === location.origin && url.pathname === location.pathname)) return;
    // An investigator can follow data or help links without replacing the live workspace.
    link.target = '_blank';
    link.relList.add('noopener');
  }, true);
})();
