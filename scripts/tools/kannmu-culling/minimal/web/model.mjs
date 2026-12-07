// Loopback-only overlay for the released Culling UI. All scoring is in the graph.
import { SIDE } from './native-resize.mjs';

const MANIFEST = new URL('./model.json', import.meta.url);
const digestPattern = /^[a-f0-9]{64}$/u;
const ORT_ROOT = new URL('./runtime/ort/', import.meta.url);
const VARIANTS = {
  wasm: {
    load: () => import('./runtime/ort/ort.wasm.min.mjs'),
    mjs: 'ort-wasm-simd-threaded.mjs', wasm: 'ort-wasm-simd-threaded.wasm',
    bytes: 14_848_852, sha256: '4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d',
    providers: ['wasm'],
  },
  webgpu: {
    load: () => import('./runtime/ort/ort.webgpu.min.mjs'),
    mjs: 'ort-wasm-simd-threaded.jsep.mjs', wasm: 'ort-wasm-simd-threaded.jsep.wasm',
    bytes: 29_520_971, sha256: '5ab8361783822d02a57d1e97cf2514bceb451a628f2b29ae0d7b6e618201ff8f',
    providers: ['webgpu', 'wasm'],
  },
};

function request(url) {
  return fetch(url, { cache: 'no-store', mode: 'same-origin', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(30_000) });
}

async function verifiedBytes(url, { bytes, sha256 }, label) {
  const response = await request(url);
  if (!response.ok || !response.body) throw new Error(`${label} unavailable`);
  const result = new Uint8Array(bytes);
  const reader = response.body.getReader();
  let offset = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.byteLength > bytes - offset) {
        await reader.cancel();
        throw new Error(`Invalid ${label} size`);
      }
      result.set(value, offset);
      offset += value.byteLength;
    }
  } finally { reader.releaseLock(); }
  if (offset !== bytes) throw new Error(`Invalid ${label} size`);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', result));
  if (Array.from(hash, value => value.toString(16).padStart(2, '0')).join('') !== sha256) {
    throw new Error(`${label} fingerprint mismatch`);
  }
  return result;
}

function validManifest(meta) {
  if (meta?.schema !== 'culling-eva02-private/1' || meta.side !== SIDE ||
      !digestPattern.test(meta.sha256) || !digestPattern.test(meta.resize_sha256) ||
      meta.asset !== `private-${meta.sha256}.onnx` || !['wasm', 'webgpu'].includes(meta.backend) ||
      !['medium', 'high'].includes(meta.canvas_quality) ||
      !Number.isSafeInteger(meta.bytes) || meta.bytes < 1 || meta.bytes > 32_000_000) {
    throw new Error('Invalid private model manifest');
  }
  return meta;
}

function shapeMatches(actual, expected) {
  return Array.isArray(actual) && actual.length === expected.length &&
    expected.every((value, i) => value === actual[i]);
}

function signatureOK(metadata, name, type, axes) {
  const info = metadata?.[0];
  return metadata?.length === 1 && info.name === name && info.isTensor && info.type === type &&
    typeof info.shape?.[0] === 'string' && info.shape[0].length > 0 && shapeMatches(info.shape.slice(1), axes);
}

async function init(backend, raw) {
  const variant = VARIANTS[backend];
  const [ort, binary] = await Promise.all([
    variant.load(), verifiedBytes(new URL(variant.wasm, ORT_ROOT), variant, 'Culling WASM runtime'),
  ]);
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  ort.env.wasm.wasmPaths = { mjs: new URL(variant.mjs, ORT_ROOT) };
  ort.env.wasm.wasmBinary = binary.buffer;
  try {
    const session = await ort.InferenceSession.create(raw, { executionProviders: variant.providers });
    return { ort, session, backend, executionProviders: [...variant.providers] };
  } finally { delete ort.env.wasm.wasmBinary; }
}

async function open() {
  const requestManifest = await request(MANIFEST);
  if (!requestManifest.ok) throw new Error('Private model manifest unavailable');
  const meta = validManifest(await requestManifest.json());
  const raw = await verifiedBytes(new URL(meta.asset, MANIFEST), meta, 'Culling weights');
  let runtime, fallback;
  if (meta.backend === 'webgpu') {
    try {
      if (!(await globalThis.navigator?.gpu?.requestAdapter())) throw new Error('No WebGPU adapter');
      runtime = await init('webgpu', raw);
    } catch (error) { fallback = String(error?.message ?? error); }
  }
  runtime ??= await init('wasm', raw);
  const { ort, session, backend, executionProviders } = runtime;
  if (!signatureOK(session.inputMetadata, 'input', 'uint8', [SIDE, SIDE, 3]) ||
      !signatureOK(session.outputMetadata, 'score', 'float32', []) ||
      session.inputMetadata[0].shape[0] !== session.outputMetadata[0].shape[0]) {
    await session.release();
    throw new Error('Invalid Culling uint8[N,252,252,3] → float32[N] graph signature');
  }
  const details = Object.freeze({ backend, requestedBackend: meta.backend, executionProviders, fallback,
    numThreads: ort.env.wasm.numThreads, proxy: ort.env.wasm.proxy, modelSha256: meta.sha256,
    resizeSha256: meta.resize_sha256, canvasQuality: meta.canvas_quality, ortVersion: ort.env.versions.web });
  return Object.freeze({ version: meta.sha256, viewSide: SIDE, details,
    async scoreView(rgb) {
      if (!(rgb instanceof Uint8Array) || rgb.length !== SIDE * SIDE * 3) throw new TypeError('Invalid RGB bytes');
      const input = new ort.Tensor('uint8', rgb, [1, SIDE, SIDE, 3]);
      let output;
      try {
        ({ score: output } = await session.run({ input }));
        const score = output?.data[0];
        if (output?.type !== 'float32' || !shapeMatches(output.dims, [1]) ||
            !Number.isFinite(score) || score < 0 || score > 100) throw new Error('Invalid model score');
        return score;
      } finally { input.dispose(); output?.dispose(); }
    },
  });
}

let loaded;
export function loadScorer() {
  loaded ??= open().catch(error => { loaded = undefined; throw error; });
  return loaded;
}
