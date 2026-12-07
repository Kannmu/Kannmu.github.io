const workerUrl = new URL('./worker.mjs', import.meta.url);
const knownIssues = new Set(['type', 'size', 'animated', 'decode']);

// One in-flight image per processor. A separate gallery processor can be
// aborted on page changes without affecting a rank call from an agent.
function remoteProcessor(signal) {
  const worker = new Worker(workerUrl, { type: 'module', name: 'kannmu-culling' });
  let pending;
  let closed = false;
  const fail = code => Object.assign(new Error('Photo processing failed'), { code });

  function close(reason = fail('processor')) {
    if (closed) return;
    closed = true;
    worker.terminate();
    pending?.reject(reason);
    pending = undefined;
    signal?.removeEventListener('abort', abort);
  }
  function abort() { close(signal.reason); }
  signal?.addEventListener('abort', abort, { once: true });
  worker.onmessage = ({ data }) => {
    const request = pending;
    pending = undefined;
    if (data.error) request?.reject(fail(data.error));
    else request?.resolve(data.result);
  };
  worker.onerror = event => { event.preventDefault(); close(); };
  worker.onmessageerror = () => close();

  return {
    run(method, blob) {
      signal?.throwIfAborted();
      if (closed || pending) throw fail('processor');
      return new Promise((resolve, reject) => {
        pending = { resolve, reject };
        try { worker.postMessage({ method, blob }); }
        catch (error) { pending = undefined; reject(error); }
      });
    }, close,
  };
}

export async function openProcessor(signal) {
  signal?.throwIfAborted();
  if (typeof Worker === 'function' && typeof OffscreenCanvas === 'function') {
    let remote, timer;
    try {
      remote = remoteProcessor(signal);
      await Promise.race([remote.run('ready'), new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Photo worker did not start')), 5_000);
      })]);
      return remote;
    } catch {
      remote?.close();
      signal?.throwIfAborted();
    } finally { clearTimeout(timer); }
  }
  const { createPhotoOperations } = await import('./photo-ops.mjs');
  const operations = createPhotoOperations({ offscreen: false });
  return {
    async run(method, blob) {
      signal?.throwIfAborted();
      const value = await operations[method](blob);
      signal?.throwIfAborted();
      if (method !== 'load') {
        if (typeof globalThis.scheduler?.yield === 'function') await globalThis.scheduler.yield();
        else await new Promise(resolve => setTimeout(resolve, 0));
        signal?.throwIfAborted();
      }
      return value;
    },
    close() {},
  };
}

export function compareScores(a, b) { return b.logit - a.logit || a.index - b.index; }

export async function scorePhoto(processor, { id, index, blob }) {
  try {
    const result = await processor.run('score', blob);
    if (!Number.isFinite(result.logit) || !Number.isFinite(result.score)) throw new Error('Invalid model result');
    return { id, index, ...result };
  } catch (error) {
    if (!knownIssues.has(error?.code)) throw error;
    return { id, index, reason: error.code };
  }
}

export async function rankPhotos(entries, { signal, onProgress = () => {}, onReady = () => {} } = {}) {
  const ranked = [], issues = [];
  let version, processor;
  try {
    processor = await openProcessor(signal);
    version = await processor.run('load');
    onReady(version);
    for (let index = 0; index < entries.length; ++index) {
      signal?.throwIfAborted();
      const result = await scorePhoto(processor, { ...entries[index], index });
      (result.reason ? issues : ranked).push(result);
      onProgress(index + 1);
    }
  } catch (error) {
    if (!signal?.aborted) throw error;
  } finally { processor?.close(); }
  return { version, ranked: ranked.sort(compareScores), issues, cancelled: !!signal?.aborted };
}

export function rankingCSV({ version, ranked, issues }) {
  function field(text) {
    let value = String(text);
    // Quote every text cell and neutralize spreadsheet formula prefixes.
    if (/^(?:\s*[-+=@＝＋－＠]|[\t\r\n])/u.test(value)) value = `'${value}`;
    return `"${value.replaceAll('"', '""')}"`;
  }
  const rows = ['rank,photo,score,model_version,issue'];
  ranked.forEach(({ id, score }, i) => rows.push(`${i + 1},${field(id)},${score.toFixed(2)},${field(version)},`));
  for (const { id, reason } of issues) rows.push(`,${field(id)},,${field(version)},${field(reason)}`);
  return '\uFEFF' + rows.join('\r\n') + '\r\n';
}
