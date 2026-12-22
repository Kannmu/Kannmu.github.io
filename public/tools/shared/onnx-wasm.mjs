import { sha256Hex } from './sha256.mjs';

// Reuse the published, licensed ORT distribution at its original URLs.
const root = new URL('../kannmu-culling/runtime/ort/', import.meta.url);
export const wasmBytes = 14_848_852;
const wasm = { bytes: wasmBytes, sha256: '4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d' };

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

// Load once per inference worker. The caller owns session lifetime and can
// drop env.wasm.wasmBinary once the first session has initialized.
export async function loadOnnxWasm(options) {
  const [ort, binary] = await Promise.all([
    import('../kannmu-culling/runtime/ort/ort.wasm.min.mjs'),
    verifiedBytes(new URL('ort-wasm-simd-threaded.wasm', root), wasm, 'ONNX WASM runtime', options),
  ]);
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  ort.env.wasm.wasmPaths = { mjs: new URL('ort-wasm-simd-threaded.mjs', root) };
  ort.env.wasm.wasmBinary = binary.buffer;
  return ort;
}
