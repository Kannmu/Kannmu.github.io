const STORAGE_KEY = 'kannmu-directory-favorites';

function browserStorage() {
  try { return globalThis.localStorage; }
  catch { return null; }
}

function parseFavorites(value) {
  if (!value) return new Set();
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? new Set(parsed.filter(item => typeof item === 'string'))
      : new Set();
  } catch {
    return new Set();
  }
}

function readFavorites(storage) {
  if (!storage) return null;
  try { return parseFavorites(storage.getItem(STORAGE_KEY)); }
  catch { return null; }
}

export function createDirectoryFavorites({ storage = browserStorage(), eventTarget = globalThis.window } = {}) {
  let favorites = readFavorites(storage) ?? new Set();
  const listeners = new Set();
  // Keep local edits visible until storage accepts a write, including edits from other tabs.
  const pending = new Map();

  function refresh() {
    const stored = readFavorites(storage);
    if (!stored) return;
    for (const [key, saved] of pending) {
      if (saved) stored.add(key);
      else stored.delete(key);
    }
    favorites = stored;
  }

  function notify() {
    const snapshot = new Set(favorites);
    for (const listener of listeners) listener(snapshot);
  }

  function onStorage(event) {
    if (event.storageArea !== storage || (event.key !== STORAGE_KEY && event.key !== null)) return;
    refresh();
    notify();
  }

  eventTarget?.addEventListener('storage', onStorage);

  function id(section, entry) {
    return `${section}:${entry}`;
  }

  function toggleId(value) {
    if (typeof value !== 'string' || !value) return false;
    refresh();
    const saved = !favorites.has(value);
    if (saved) favorites.add(value);
    else favorites.delete(value);
    try {
      storage?.setItem(STORAGE_KEY, JSON.stringify([...favorites]));
      pending.clear();
    } catch {
      pending.set(value, saved);
    }
    notify();
    return favorites.has(value);
  }

  return {
    id,
    has: (section, entry) => favorites.has(id(section, entry)),
    list: (section) => {
      const prefix = `${section}:`;
      return [...favorites].filter(value => value.startsWith(prefix)).map(value => value.slice(prefix.length));
    },
    toggle: (section, entry) => toggleId(id(section, entry)),
    toggleId,
    subscribe(listener) {
      listeners.add(listener);
      listener(new Set(favorites));
      return () => listeners.delete(listener);
    },
    destroy() {
      eventTarget?.removeEventListener('storage', onStorage);
      listeners.clear();
    },
  };
}
