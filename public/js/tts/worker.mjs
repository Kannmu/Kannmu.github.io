const revision = new URL(import.meta.url).search;
const { createEngine } = await import('./engine.mjs' + revision);
let engine;

self.onmessage = async ({ data: { id, text, rate } }) => {
  try {
    engine ??= createEngine().catch(error => { engine = undefined; throw error; });
    const voice = await engine;
    const pcm = text === undefined ? null : voice.synthesize(text, rate);
    self.postMessage({ id, pcm }, pcm ? [pcm.buffer] : []);
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
};
