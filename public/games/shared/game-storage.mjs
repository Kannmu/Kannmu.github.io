export const gameStorageKey = (id, key) => `kannmu-games:${id}:${key}`;

// Local Game preferences use a separate namespace; migrate older Dial settings once.
export function gameStorage(id) {
  const keyFor = (key) => gameStorageKey(id, key);
  const oldKeyFor = (key) => `kannmu-tools:${id}:${key}`;
  return Object.freeze({
    get(key, fallback = null) {
      try {
        const current = localStorage.getItem(keyFor(key));
        if (current !== null) return JSON.parse(current) ?? fallback;
        const previous = localStorage.getItem(oldKeyFor(key));
        if (previous === null) return fallback;
        localStorage.setItem(keyFor(key), previous);
        localStorage.removeItem(oldKeyFor(key));
        return JSON.parse(previous) ?? fallback;
      } catch { return fallback; }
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
