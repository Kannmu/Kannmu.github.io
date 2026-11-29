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
