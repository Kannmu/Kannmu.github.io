const revision = new URL(import.meta.url).search;
let engine;

// Install onmessage synchronously. Cold requests queue on the same promise,
// including the very first one, while the module and voice data load.
async function loadEngine() {
  const { createEngine } = await import('./engine.mjs' + revision);
  return createEngine();
}

self.onmessage = async ({ data: { id, text, rate } }) => {
  try {
    engine ??= loadEngine().catch(error => { engine = undefined; throw error; });
    const voice = await engine;
    const pcm = text === undefined ? null : voice.synthesize(text, rate);
    self.postMessage({ id, pcm }, pcm ? [pcm.buffer] : []);
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
};
