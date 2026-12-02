// Use the same versioned sprite URL as the page template for dynamically rendered icons.
export function createToolIcon(sprite, name) {
  const namespace = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(namespace, 'svg');
  const use = document.createElementNS(namespace, 'use');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  use.setAttribute('href', `${sprite}#${name}`);
  svg.append(use);
  return svg;
}

export async function copyText(text) {
  if (!navigator.clipboard) throw new Error('Clipboard is unavailable');
  await navigator.clipboard.writeText(String(text));
}

export function downloadFile(data, filename, type = 'text/plain;charset=utf-8') {
  const href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  const link = Object.assign(document.createElement('a'), { href, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

// Storage is optional and scoped by tool. Do not store secrets here.
export function toolStorage(id) {
  const keyFor = (key) => `kannmu-tools:${id}:${key}`;
  return Object.freeze({
    get(key, fallback = null) {
      try { return JSON.parse(localStorage.getItem(keyFor(key)) ?? 'null') ?? fallback; }
      catch { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(keyFor(key), JSON.stringify(value)); return true; }
      catch { return false; }
    },
    remove(key) {
      try { localStorage.removeItem(keyFor(key)); return true; }
      catch { return false; }
    },
  });
}

// Path-based language links should carry the tool's current state, not its current language.
export function syncToolLanguageLinks(stateURL, links = document.querySelectorAll('[data-tool-language]')) {
  for (const link of links) {
    const target = new URL(link.href);
    if (target.origin !== stateURL.origin || target.pathname === stateURL.pathname) continue;
    const explicitLanguage = target.searchParams.get('lang');
    target.search = stateURL.search;
    target.searchParams.delete('lang');
    if (explicitLanguage && explicitLanguage === link.hreflang) target.searchParams.set('lang', explicitLanguage);
    target.hash = stateURL.hash;
    link.href = target.href;
  }
}

function normalizeToolLanguage(value) {
  if (typeof value !== 'string') return null;
  const language = value.toLowerCase();
  if (language === 'zh-cn' || language === 'zh') return 'zh-CN';
  return language === 'en' ? 'en' : null;
}

// URL choices are shareable; changing language does not reload or reset the tool.
export function createToolLocale(id, { legacyStorageKey } = {}) {
  const storage = toolStorage(id);
  let legacy;
  try { if (legacyStorageKey) legacy = localStorage.getItem(legacyStorageKey); } catch { /* Optional storage. */ }
  const syncDocument = (language) => {
    if (typeof document !== 'undefined') document.documentElement.lang = language;
    return language;
  };
  const url = () => typeof location === 'undefined' ? null : new URL(location.href);
  let language = syncDocument(normalizeToolLanguage(url()?.searchParams.get('lang'))
    ?? normalizeToolLanguage(storage.get('language', legacy)) ?? 'en');
  return Object.freeze({
    get language() { return language; },
    set(value) {
      language = syncDocument(normalizeToolLanguage(value) ?? language);
      storage.set('language', language);
      try {
        const current = url();
        if (current) {
          current.searchParams.set('lang', language);
          history.replaceState(history.state, '', current);
        }
      } catch { /* The UI can still switch in embedded pages. */ }
      return language;
    },
  });
}
