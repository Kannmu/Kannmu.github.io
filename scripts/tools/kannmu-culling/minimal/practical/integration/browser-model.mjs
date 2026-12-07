// Same-origin private scorer. The graph has exactly one raw RGB input and one score.
const BUNDLE = new URL('./runtime/ort/', import.meta.url);
const WASM = Object.freeze({ file: 'ort-wasm-simd-threaded.wasm', bytes: 14_848_852,
  sha256: '4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d' });

const hex = /^[a-f0-9]{64}$/u;
const SIMPLE = { credentials: 'omit', cache: 'no-store', mode: 'same-origin', redirect: 'error' };
const get = url => fetch(url, { ...SIMPLE, signal: AbortSignal.timeout(30_000) });

async function getBytes(url, { bytes, sha256 }) {
  const res = await get(url);
  if (!res.ok || !res.body) throw new Error('Private ranking asset unavailable');
  const output = new Uint8Array(bytes);
  let used = 0;
  const reader = res.body.getReader();
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (used + value.byteLength > bytes) { await reader.cancel(); throw new Error('Unexpected ranking asset length'); }
      output.set(value, used); used += value.byteLength;
    }
  } finally { reader.releaseLock(); }
  const actual = new Uint8Array(await crypto.subtle.digest('SHA-256', output));
  if (used !== bytes || Array.from(actual, v => v.toString(16).padStart(2, '0')).join('') !== sha256) {
    throw new Error('Private ranking asset fingerprint mismatch');
  }
  return output;
}

function check(meta) {
  if (meta?.schema !== 'culling-practical-browser/1' || meta.side !== 192 ||
      JSON.stringify(meta.padding_rgb) !== '[124,116,104]' || meta.mode !== 'native-webcodecs' ||
      !hex.test(meta.sha256) || !hex.test(meta.codec_sha256) || meta.backend !== 'wasm' ||
      !['high', 'medium'].includes(meta.canvas_quality) || meta.asset !== `private-${meta.sha256}.onnx` ||
      !Number.isSafeInteger(meta.bytes) || meta.bytes < 1 || meta.bytes > 32*1024*1024) {
    throw new Error('Invalid private model manifest');
  }
  return meta;
}

function tensor(meta, name, type, shape) {
  return meta.length === 1 && meta[0].name === name && meta[0].type === type && meta[0].isTensor &&
    meta[0].shape.length === shape.length && shape.every((size, i) => size === meta[0].shape[i]);
}

async function open() {
  const url = new URL('./model.json', import.meta.url);
  const reply = await get(url);
  if (!reply.ok) throw new Error('Private model manifest unavailable');
  const m = check(await reply.json());
  const [ort, raw, wasm] = await Promise.all([
    import('./runtime/ort/ort.wasm.min.mjs'), getBytes(new URL(m.asset, url), m), getBytes(new URL(WASM.file, BUNDLE), WASM),
  ]);
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  ort.env.wasm.wasmPaths = { mjs: new URL('ort-wasm-simd-threaded.mjs', BUNDLE) };
  ort.env.wasm.wasmBinary = wasm.buffer;
  let session;
  try { session = await ort.InferenceSession.create(raw, { executionProviders: ['wasm'] }); }
  finally { delete ort.env.wasm.wasmBinary; }
  if (!tensor(session.inputMetadata, 'input', 'uint8', ['N', m.side, m.side, 3]) ||
      !tensor(session.outputMetadata, 'score', 'float32', ['N'])) {
    await session.release();
    throw new Error('Invalid practical scoring graph');
  }
  return Object.freeze({ version: m.sha256, viewSide: m.side, padding: m.padding_rgb, mode: m.mode,
    details: Object.freeze({ backend: 'wasm', requestedBackend: 'wasm', executionProviders: ['wasm'],
      numThreads: ort.env.wasm.numThreads, proxy: ort.env.wasm.proxy, modelSha256: m.sha256,
      codecSha256: m.codec_sha256, resizeSha256: m.codec_sha256,
      canvasQuality: m.canvas_quality, ortVersion: ort.env.versions.web }),
    async scoreView(rgb) {
      if (!(rgb instanceof Uint8Array) || rgb.length !== m.side * m.side * 3) throw new TypeError('Invalid RGB bytes');
      const input = new ort.Tensor('uint8', rgb, [1, m.side, m.side, 3]);
      let output;
      try {
        ({ score: output } = await session.run({ input }));
        const score = output?.data[0];
        if (output?.type !== 'float32' || output.dims.length !== 1 || output.dims[0] !== 1 ||
            !Number.isFinite(score) || score < 0 || score > 100) throw new Error('Invalid practical score');
        return score;
      } finally { output?.dispose(); input.dispose(); }
    },
  });
}

let instance;
export function loadScorer() {
  instance ??= open().catch(error => { instance = undefined; throw error; });
  return instance;
}
