import { sha256Hex } from './sha256.mjs';

export function modelRequest(url, { cache = 'default', timeout = 20_000 } = {}) {
  return fetch(url, {
    cache, mode: 'same-origin', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(timeout),
  });
}

// The caller bounds the manifest. Stream the component files directly into
// disjoint slices of one allocation, then verify the entire original graph.
export async function verifiedBytes(source, { bytes, sha256 }, label, options = {}) {
  const parts = Array.isArray(source) ? source : [{ url: source, bytes }];
  if (parts.some(p => !Number.isSafeInteger(p.bytes) || p.bytes <= 0) ||
      parts.reduce((sum, p) => sum + p.bytes, 0) !== bytes) throw Error(`Invalid ${label} parts`);
  const raw = new Uint8Array(bytes);
  let start = 0;
  await Promise.all(parts.map(async part => {
    let offset = start;
    const end = start += part.bytes;
    const response = await modelRequest(part.url, options);
    if (!response.ok || !response.body) throw Error(`${label} unavailable`);
    const reader = response.body.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (offset + value.byteLength > end) {
          await reader.cancel();
          throw Error(`Invalid ${label} length`);
        }
        raw.set(value, offset);
        offset += value.byteLength;
        options.onBytes?.(value.byteLength);
      }
    } finally { reader.releaseLock(); }
    if (offset !== end) throw Error(`Invalid ${label} length`);
  }));
  if (await sha256Hex(raw) !== sha256) throw Error(`${label} fingerprint mismatch`);
  return raw;
}
