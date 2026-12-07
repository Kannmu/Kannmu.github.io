const MANIFEST = new URL('./model.json', import.meta.url);
const ORT_WASM = new URL('./runtime/ort/ort-wasm-simd-threaded.wasm', import.meta.url);
const WASM_BYTES = 14_848_852;
const WASM_SHA256 = '4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d';
const FORMAT = 'kannmu-culling-practical-v1';
const MAX_MODEL_BYTES = 16 * 1024 * 1024;

// The graph owns normalization and the monotone 0–100 mapping. One raw RGB
// input keeps the browser and training-time pixel contract identical.
function validateManifest(meta) {
  if (!meta || meta.schema !== 3 || meta.format !== FORMAT || meta.arch !== 'mobilenetv4-conv-small' ||
      meta.input !== 'input' || meta.output !== 'score' || meta.preprocess !== 'native-webcodecs' ||
      typeof meta.version !== 'string' || !/^[a-z0-9][a-z0-9.-]{0,63}$/.test(meta.version) ||
      !Number.isInteger(meta.viewSide) || meta.viewSide < 32 || meta.viewSide > 512 ||
      !Array.isArray(meta.padding) || meta.padding.length !== 3 ||
      meta.padding.some(channel => !Number.isInteger(channel) || channel < 0 || channel > 255) ||
      !Number.isInteger(meta.bytes) || meta.bytes < 1 || meta.bytes > MAX_MODEL_BYTES ||
      typeof meta.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(meta.sha256) ||
      meta.artifact !== `culling-${meta.sha256.slice(0, 12)}.onnx`) throw new Error('Invalid culling model manifest');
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
  return actual.length === expected.length && expected.every((size, axis) => size === null
    ? actual[axis] === 1 || actual[axis] === -1 || actual[axis] === 'N' || actual[axis] === 'batch'
    : actual[axis] === size);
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
  const { version, viewSide, padding, input: inputName, output: outputName } = meta;
  const shape = [1, viewSide, viewSide, 3];
  // The batch axis may be exported as dynamic; every call still sends exactly one photo.
  if (!isTensor(session.inputMetadata, inputName, 'uint8', [null, viewSide, viewSide, 3]) ||
      !isTensor(session.outputMetadata, outputName, 'float32', [null])) {
    await session.release();
    throw new Error('Invalid culling ONNX tensor contract');
  }
  return Object.freeze({ version, viewSide, padding, mode: meta.preprocess, async scoreView(rgb) {
    if (!(rgb instanceof Uint8Array || rgb instanceof Uint8ClampedArray) || rgb.length !== viewSide * viewSide * 3) {
      throw new TypeError('Invalid culling model RGB pixels');
    }
    const input = new ort.Tensor('uint8', new Uint8Array(rgb.buffer, rgb.byteOffset, rgb.byteLength), shape);
    let output;
    try {
      const result = await session.run({ [inputName]: input });
      output = result[outputName];
      const score = output?.data[0];
      if (output?.type !== 'float32' || !sameShape(output.dims, [1]) || !Number.isFinite(score) ||
          score < 0 || score > 100) {
        throw new Error('Invalid culling model score');
      }
      // The exported graph already applies the learned monotone map. Ranking
      // uses this same unrounded value; the display number is its rounding.
      return { logit: score, score };
    } finally { input.dispose(); output?.dispose(); }
  } });
}

let loaded;
export function loadScorer() {
  loaded ??= getModel().catch(error => { loaded = undefined; throw error; });
  return loaded;
}
