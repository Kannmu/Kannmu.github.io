import { loadOnnxWasm, verifiedBytes, wasmBytes } from '../shared/onnx-wasm.mjs';
import { hashSeedCodePoints, mixUint32 } from '../../games/shared/world-hash.mjs';

// The decoder and its graph manifest always travel together, including on an
// update: module workers don't inherit the page's versioned import map.
// Prepare the small module graph on intent, never the weights or WASM.
// Install onmessage synchronously so a quick click cannot race the import.
const decoder = import('./stream.mjs' + location.search);
decoder.catch(() => {}); // load() reports import errors to the requesting job.
async function load(refresh) {
  const { model, createState, notes } = await decoder;
  const total = model.bytes + wasmBytes;
  const parts = model.parts.map(({ file, bytes }) => ({ url: new URL(`assets/${file}`, import.meta.url), bytes }));
  let received = 0, percent = 0;
  function onBytes(delta) {
    received += delta;
    const next = Math.floor(100 * received / total);
    if (next !== percent) postMessage({ percent: percent = next, received, total });
  }
  const options = { onBytes, timeout: 150_000, cache: refresh ? 'reload' : 'default' };
  const [ort, graph] = await Promise.all([
    loadOnnxWasm(options), verifiedBytes(parts, model, 'JAZZ', options),
  ]);
  const session = await ort.InferenceSession.create(graph, { executionProviders: ['wasm'] });
  delete ort.env.wasm.wasmBinary;
  return { session, open };
  function open(seed) {
    let word = hashSeedCodePoints(seed);
    const random = () => mixUint32(word = (word + 0x9e3779b9) >>> 0) / 4294967296;
    return notes(createState(ort, session), undefined, undefined, random);
  }
}

// One live iterator and one outstanding inference. A preview gets a separate
// cache and RNG, never advances the station, and is released after its pull.
let live, engine;
let requests = Promise.resolve();
self.onmessage = ({ data }) => {
  requests = requests.then(async () => {
    if (data.close) {
      await live?.return();
      await engine?.session.release();
      self.close();
      return;
    }
    engine ??= await load(data.refresh);
    const { open } = engine;
    if (!data.preview && data.seed !== undefined) {
      await live?.return();
      live = open(data.seed);
    }
    const stream = data.preview ? open(data.seed) : live;
    const batch = [];
    try {
      while (batch.length < data.count) {
        const { value, done } = await stream.next();
        if (done) throw Error('Unexpected end of note stream');
        batch.push(value);
      }
    } finally { if (data.preview) await stream.return(); }
    postMessage({ id: data.id, batch });
  }).catch(error => postMessage({ id: data.id, error: error.message || 'Inference failed' }));
};
