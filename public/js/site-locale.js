/* Shared by translated pages and tools that select a language with ?lang=. */
(() => {
  'use strict';
  if (document.documentElement.hasAttribute('data-article-frame')) return;

  const script = document.currentScript;
  const queryTool = script.hasAttribute('data-locale-query');
  const endpoint = new URL(script.dataset.localeEndpoint || '/site-locale', location.href);
  const storageKey = 'kannmu:language';
  const detectedKey = 'kannmu:detected-language';
  const current = new URL(location.href);
  const pageLanguage = document.documentElement.lang;
  let switched = false;

  function normalize(value) {
    const code = value?.toLowerCase();
    if (code === 'zh' || code === 'zh-cn') return 'zh-CN';
    return code === 'en' ? 'en' : null;
  }

  function remember(language) {
    switched = true;
    try {
      localStorage.setItem(storageKey, language);
      return true;
    } catch {
      return false;
    }
  }

  function preference() {
    try { return normalize(localStorage.getItem(storageKey)); }
    catch { return null; }
  }

  function alternate(language) {
    const link = document.querySelector(`link[rel="alternate"][hreflang="${language}"]`);
    if (!link) return null;
    const target = new URL(link.href);
    if (!/^https?:$/.test(target.protocol)) return null;
    return target;
  }

  document.addEventListener('click', (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest?.('a[data-site-language], a[data-tool-language], a[data-tool-locale], a#tool-language');
    const language = normalize(link?.hreflang);
    if (!language) return;
    const target = new URL(link.href);
    if (target.origin !== current.origin) return;
    const stored = remember(language);
    const from = new URL(location.href);
    for (const name of new Set(from.searchParams.keys())) {
      if (target.searchParams.has(name)) continue;
      for (const value of from.searchParams.getAll(name)) target.searchParams.append(name, value);
    }
    if (!target.hash) target.hash = from.hash;
    if (queryTool || (!stored && language === 'en')) target.searchParams.set('lang', language);
    else target.searchParams.delete('lang');
    link.href = target.href;
  }, true);

  const requested = normalize(current.searchParams.get('lang'));
  if (queryTool) {
    // Some tool switches update both the URL and <html lang> in place.
    let previous = current.searchParams.get('lang');
    new MutationObserver(() => {
      const selected = new URL(location.href).searchParams.get('lang');
      if (selected === previous) return;
      previous = selected;
      const language = normalize(document.documentElement.lang);
      if (language && (normalize(selected) === language || (selected === null && language === 'en'))) remember(language);
    }).observe(document.documentElement, { attributeFilter: ['lang'] });
  }

  if (script.hasAttribute('data-locale-fixed')) return;
  if (requested) {
    if (!queryTool && requested !== pageLanguage) {
      const target = alternate(requested);
      if (target && target.pathname !== current.pathname) {
        current.pathname = target.pathname;
        if (requested === 'zh-CN') current.searchParams.delete('lang');
        location.replace(current.href);
      }
    }
    return;
  }

  // An explicitly localized URL stays available even when the visitor is abroad.
  if (pageLanguage !== 'en' || (!queryTool && !alternate('zh-CN'))) return;

  function select(language) {
    const url = new URL(location.href);
    if (switched || url.pathname !== current.pathname || normalize(url.searchParams.get('lang'))) return;
    if (queryTool) {
      url.searchParams.set('lang', language);
    } else {
      const target = alternate(language);
      if (!target || url.pathname === target.pathname) return;
      url.pathname = target.pathname;
    }
    location.replace(url.href);
  }

  const saved = preference();
  if (saved) {
    if (saved === 'zh-CN' || queryTool) select(saved);
    return;
  }

  // Local-first tools must not need a geography endpoint, even on their first visit.
  if (script.hasAttribute('data-locale-browser')) {
    const primary = navigator.languages?.[0] || navigator.language || 'en';
    if (/^zh(?:-|$)/i.test(primary)) select('zh-CN');
    return;
  }

  // Keep automatic detection separate from an explicit choice and reuse it in this tab.
  let detected;
  try { detected = normalize(sessionStorage.getItem(detectedKey)); } catch {}
  if (detected) {
    if (detected === 'zh-CN') select(detected);
    return;
  }

  if (navigator.onLine === false) return;

  // Cloudflare supplies the country of the connection. Static previews can stay in English.
  fetch(endpoint, {
    credentials: 'omit', cache: 'no-store', redirect: 'error',
    signal: typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(2000) : undefined,
  })
    .then((response) => {
      if (response.ok && response.headers.get('content-type')?.startsWith('application/json')) return response.json();
      return null;
    })
    .then((result) => {
      const language = normalize(result?.language);
      if (!language) return;
      try { sessionStorage.setItem(detectedKey, language); } catch {}
      if (language === 'zh-CN' && !preference()) select(language);
    })
    .catch(() => {});
})();
