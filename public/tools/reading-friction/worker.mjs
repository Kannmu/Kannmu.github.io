import { analyze } from './analyzer.mjs';
import { makeEvidence } from './evidence.mjs';

let evidencePromise;
async function loadAsset(name) {
  const response = await fetch(new URL(`./evidence-${name}.v1.json.gz`, import.meta.url), {
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`English ${name} evidence unavailable`);
  if (/\bgzip\b/i.test(response.headers.get('content-encoding') || '')) return response.json();
  if (!('DecompressionStream' in self)) throw new Error('Gzip decompression is unavailable');
  const json = response.body.pipeThrough(new DecompressionStream('gzip'));
  return new Response(json).json();
}

async function loadEvidence() {
  if (!evidencePromise) {
    evidencePromise = Promise.all([loadAsset('words'), loadAsset('phrases')])
      .then(([words, phrases]) => makeEvidence(words, phrases))
      .catch(error => { evidencePromise = null; throw error; });
  }
  return evidencePromise;
}

self.onmessage = async ({ data: { id, text } }) => {
  try {
    let partial = false, evidence = null;
    if (/[a-z]/i.test(text)) {
      try { evidence = await loadEvidence(); }
      catch { partial = true; }
    }
    self.postMessage({ id, ...analyze(text, evidence), partial });
  } catch { self.postMessage({ id, error: true }); }
};
