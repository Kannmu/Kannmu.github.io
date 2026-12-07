const MANIFEST = new URL('./model.json', import.meta.url);
const ORT_WASM = new URL('./runtime/ort/ort-wasm-simd-threaded.wasm', import.meta.url);
const WASM_BYTES = 14_848_852;
const WASM_SHA256 = '4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d';
const MAX_MODEL_BYTES = 16 * 1024 * 1024;
const INPUT = 'rgb_u8_nhwc';
const OUTPUT = 'logit';

function validateManifest(meta) {
  if (!meta || meta.schema !== 2 || meta.format !== 'kannmu-culling-pixel-v1' || meta.arch !== 'mobile' ||
      typeof meta.version !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(meta.version) ||
      !Number.isInteger(meta.viewSide) || meta.viewSide < 32 || meta.viewSide > 512 ||
      !Number.isInteger(meta.bytes) || meta.bytes < 1 || meta.bytes > MAX_MODEL_BYTES ||
      typeof meta.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(meta.sha256) ||
      meta.artifact !== `culling-${meta.sha256.slice(0, 12)}.onnx` ||
      !Number.isFinite(meta.calibration?.slope) || meta.calibration.slope <= 0 ||
      !Number.isFinite(meta.calibration?.intercept)) throw new Error('Invalid culling model manifest');
}

function request(url, cache) {
  return fetch(url, {
    cache, mode: 'same-origin', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(20_000),
  });
}

async function verifiedBytes(url, { bytes, sha256 }, label, cache) {
  const response = await request(url, cache);
  if (!response.ok || !response.body) throw new Error(`${label} unavailable`);
  const raw = new Uint8Array(bytes);
  const reader = response.body.getReader();
  let offset = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.byteLength > bytes) {
        await reader.cancel();
        throw new Error(`Invalid ${label} length`);
      }
      raw.set(value, offset);
      offset += value.byteLength;
    }
  } finally { reader.releaseLock(); }
  if (offset !== bytes) throw new Error(`Invalid ${label} length`);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', raw));
  if (Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('') !== sha256) {
    throw new Error(`${label} fingerprint mismatch`);
  }
  return raw;
}

let runtime;
function loadRuntime() {
  runtime ??= Promise.all([
    import('./runtime/ort/ort.wasm.min.mjs'),
    verifiedBytes(ORT_WASM, { bytes: WASM_BYTES, sha256: WASM_SHA256 }, 'Culling WASM runtime', 'default'),
  ]).then(([ort, wasm]) => {
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false; // The app already owns its worker; no nested proxy or isolation.
    ort.env.wasm.wasmPaths = { mjs: new URL('./runtime/ort/ort-wasm-simd-threaded.mjs', import.meta.url) };
    // Fetch/check the bytes before ORT's singleton initializes so a failed network
    // fetch or corrupt binary is retryable even in the document fallback.
    ort.env.wasm.wasmBinary = wasm.buffer;
    return ort;
  }).catch(error => { runtime = undefined; throw error; });
  return runtime;
}

function sameShape(actual, expected) {
  return actual.length === expected.length && expected.every((size, axis) => actual[axis] === size);
}

function isTensor(metadata, name, type, shape) {
  return metadata.length === 1 && metadata[0].name === name && metadata[0].isTensor &&
    metadata[0].type === type && sameShape(metadata[0].shape, shape);
}

async function getModel() {
  const description = await request(MANIFEST, 'no-cache');
  if (!description.ok) throw new Error('Culling model manifest unavailable');
  const meta = await description.json();
  validateManifest(meta);
  const raw = await verifiedBytes(new URL(meta.artifact, MANIFEST), meta, 'Culling model weights', 'default');
  const ort = await loadRuntime();
  let session;
  try {
    session = await ort.InferenceSession.create(raw, { executionProviders: ['wasm'] });
  } catch (error) {
    throw new Error('Cannot open culling ONNX model', { cause: error });
  } finally { delete ort.env.wasm.wasmBinary; }
  const { version, viewSide, calibration: { slope, intercept } } = meta;
  const shape = [1, viewSide, viewSide, 3];
  if (!isTensor(session.inputMetadata, INPUT, 'uint8', shape) ||
      !isTensor(session.outputMetadata, OUTPUT, 'float32', [1])) {
    await session.release();
    throw new Error('Invalid culling ONNX tensor contract');
  }
  return Object.freeze({ version, viewSide, async scoreView(rgb) {
    if (!(rgb instanceof Uint8Array || rgb instanceof Uint8ClampedArray) || rgb.length !== viewSide * viewSide * 3) {
      throw new TypeError('Invalid culling model RGB pixels');
    }
    const input = new ort.Tensor('uint8', new Uint8Array(rgb.buffer, rgb.byteOffset, rgb.byteLength), shape);
    let output;
    try {
      const result = await session.run({ [INPUT]: input });
      output = result[OUTPUT];
      const logit = output?.data[0];
      if (output?.type !== 'float32' || !sameShape(output.dims, [1]) || !Number.isFinite(logit)) {
        throw new Error('Invalid culling model logit');
      }
      // Rank on the unrounded model logit; the monotone score is presentation only.
      return { logit, score: 100 / (1 + Math.exp(-(slope * logit + intercept))) };
    } finally { input.dispose(); output?.dispose(); }
  } });
}

let loaded;
export function loadScorer() {
  loaded ??= getModel().catch(error => { loaded = undefined; throw error; });
  return loaded;
}
