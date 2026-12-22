import { loadOnnxWasm, verifiedBytes, wasmBytes } from '../shared/onnx-wasm.mjs';
import { hashSeedCodePoints, mixUint32 } from '../../games/shared/world-hash.mjs';

// The decoder and its graph manifest always travel together, including on an
// update: module workers don't inherit the page's versioned import map.
async function load(refresh) {
  const { model, createStream, notes } = await import('./stream.mjs' + location.search);
  const parts = model.parts.map(({ file, bytes }) => ({ url: new URL(`assets/${file}`, import.meta.url), bytes }));
  let received = 0, percent = 0;
  function onBytes(delta) {
    received += delta;
    const next = Math.floor(100 * received / (model.bytes + wasmBytes));
    if (next !== percent) postMessage({ percent: percent = next });
  }
  const options = { onBytes, timeout: 150_000, cache: refresh ? 'reload' : 'default' };
  const [ort, graph] = await Promise.all([
    loadOnnxWasm(options), verifiedBytes(parts, model, 'JAZZ', options),
  ]);
  return async function* open(seed) {
    let word = hashSeedCodePoints(seed);
    const random = () => mixUint32(word = (word + 0x9e3779b9) >>> 0) / 4294967296;
    const session = await createStream(ort, graph);
    delete ort.env.wasm.wasmBinary;
    try {
      // Take temperature and Min-P from this export, not the player.
      yield* notes(session, undefined, undefined, random);
    } finally { await session.close(); }
  };
}

// One live iterator and one outstanding inference. A preview gets a separate
// cache and RNG, never advances the station, and is released after its pull.
let live, open;
let requests = Promise.resolve();
self.onmessage = ({ data }) => {
  requests = requests.then(async () => {
    if (data.close) {
      await live?.return();
      self.close();
      return;
    }
    open ??= await load(data.refresh);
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
