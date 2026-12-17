// Static, same-site assets only. Preserve existing parameters and fragments.
export function versioned(path, fingerprint) {
  if (!path || !fingerprint) return path;
  const [url, hash] = path.split(/#(.*)/s);
  return `${url}${url.includes('?') ? '&' : '?'}v=${encodeURIComponent(fingerprint)}${hash === undefined ? '' : `#${hash}`}`;
}
