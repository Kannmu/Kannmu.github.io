import { verifiedBytes } from './verified-bytes.mjs';
export { verifiedBytes, modelRequest } from './verified-bytes.mjs';

// Reuse the published, licensed ORT distribution at its original URLs.
const root = new URL('../kannmu-culling/runtime/ort/', import.meta.url);
export const wasmBytes = 14_848_852;
const wasm = { bytes: wasmBytes, sha256: '4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d' };

// Load once per inference worker. The caller owns session lifetime and can
// drop env.wasm.wasmBinary once the first session has initialized.
export async function loadOnnxWasm({ wasmLoader, ...options } = {}) {
  const [ort, binary] = await Promise.all([
    import('../kannmu-culling/runtime/ort/ort.wasm.min.mjs'),
    wasmLoader ? wasmLoader(wasm) : verifiedBytes(new URL('ort-wasm-simd-threaded.wasm', root), wasm, 'ONNX WASM runtime', options),
  ]);
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  ort.env.wasm.wasmPaths = { mjs: new URL('ort-wasm-simd-threaded.mjs', root) };
  ort.env.wasm.wasmBinary = binary.buffer;
  return ort;
}
