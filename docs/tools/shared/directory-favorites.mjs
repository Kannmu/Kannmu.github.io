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

  function notify() {
    const snapshot = new Set(favorites);
    for (const listener of listeners) listener(snapshot);
  }

  function onStorage(event) {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    favorites = event.key === null ? new Set() : parseFavorites(event.newValue);
    notify();
  }

  eventTarget?.addEventListener('storage', onStorage);

  function id(section, entry) {
    return `${section}:${entry}`;
  }

  function toggleId(value) {
    if (typeof value !== 'string' || !value) return false;
    favorites = readFavorites(storage) ?? favorites;
    if (favorites.has(value)) favorites.delete(value);
    else favorites.add(value);
    try { storage?.setItem(STORAGE_KEY, JSON.stringify([...favorites])); }
    catch { /* The in-memory state still works when storage is unavailable. */ }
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
