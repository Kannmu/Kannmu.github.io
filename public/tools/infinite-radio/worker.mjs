import { verifiedBytes } from '../shared/verified-bytes.mjs';

// Warm only the small modules on intent. A Worker has no document import map.
const jazz = new URL(location.href).searchParams.get('model') === 'jazz';
const base = new URL(jazz ? '../infinite-jazz/' : './', import.meta.url);
const manifest = import(base + 'model.mjs' + location.search);
const decoder = import(base + 'stream.mjs' + location.search);
Promise.all([manifest, decoder]).catch(() => {}); // load reports failures to the caller.

async function load(refresh) {
  const { default: model } = await manifest;
  const total = model.bytes + model.wasm.bytes;
  let received = 0, percent = -1;
  function onBytes(delta) {
    received += delta;
    const next = Math.floor(100 * received / total);
    if (next !== percent) postMessage({ percent: percent = next, received, total });
  }
  onBytes(0);
  const options = { onBytes, timeout: 150_000, cache: refresh ? 'reload' : 'default' };
  const fetchAsset = meta => verifiedBytes(new URL('assets/' + meta.file, base), meta, jazz ? 'Jazz' : 'Continuo', options);
  const [bytes, module, { unpack, bank, engine, createStream }] = await Promise.all([
    fetchAsset(model),
    fetchAsset(model.wasm).then(data => WebAssembly.compile(data)),
    decoder,
  ]);
  const weights = unpack(bytes.buffer);
  if ((jazz && (model.variant !== 'jazz' || weights.meta.variant !== 'jazz' || WebAssembly.Module.imports(module).length)) ||
      weights.meta.studio !== bank.sha256 || model.studio !== bank.sha256 ||
      weights.meta.step !== model.step || weights.payload.length !== model.payload) {
    throw Error('Model export mismatch');
  }
  // Release the download buffer after copying to WASM. A concurrent preview
  // can initialize a temporary heap directly from the resident weights.
  const primary = await engine(module, weights);
  return async (seed, isolated) => createStream(isolated ? await engine(module, primary) : primary, seed);
}

// Serialize calls. A preview may borrow the primary heap only before Play.
let live, open;
let requests = Promise.resolve();
self.onmessage = ({ data }) => {
  requests = requests.then(async () => {
    if (data.close) {
      live = open = undefined;
      self.close();
      return;
    }
    open ??= await load(data.refresh);
    if (!data.preview && data.seed !== undefined) live = await open(data.seed, false);
    const stream = data.preview ? await open(data.seed, !!live) : live;
    const batch = Array.from({ length: data.count }, () => stream.note());
    postMessage({ id: data.id, batch });
  }).catch(error => postMessage({ id: data.id, error: error.message || 'Inference failed' }));
};
