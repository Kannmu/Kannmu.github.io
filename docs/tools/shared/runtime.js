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
