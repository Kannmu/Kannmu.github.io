import { analyze, makePairIndex } from './analyzer.mjs';

let index;
self.onmessage = async ({ data: { id, text } }) => {
  try {
    let partial = false;
    if (!index && /[a-z]{4}/i.test(text)) {
      try {
        const response = await fetch(new URL('./pairs.json', import.meta.url), { signal: AbortSignal.timeout(12_000) });
        if (!response.ok) throw new Error('reference');
        index = makePairIndex(await response.json());
      } catch { partial = true; }
    }
    self.postMessage({ id, ...analyze(text, index), partial });
  } catch { self.postMessage({ id, error: true }); }
};
