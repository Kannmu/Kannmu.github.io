// Keep weights and the WASM heap in one lazy worker across station changes.
export function createSource(progress, jazz = false) {
  let worker, sequence = 0, download, warm = false, retry = false;
  const pending = new Map();

  function close(error) {
    if (!worker) return;
    if (error || !warm) worker.terminate();
    else {
      const old = worker;
      old.postMessage({ close: true });
      setTimeout(() => old.terminate(), 1000);
    }
    worker = undefined;
    download = undefined;
    warm = false;
    retry = !!error;
    for (const { reject } of pending.values()) reject(error ?? new DOMException('Closed', 'AbortError'));
    pending.clear();
  }

  function connect() {
    const url = new URL('./worker.mjs', import.meta.url);
    url.search = new URL(import.meta.url).search;
    if (jazz) url.searchParams.set('model', 'jazz');
    const active = worker = new Worker(url, { type: 'module' });
    active.onerror = () => { if (worker === active) close(Error('Worker failed')); };
    active.onmessage = ({ data }) => {
      if (worker !== active) return;
      if (data.percent !== undefined) {
        download = data;
        return progress(data.percent);
      }
      const job = pending.get(data.id);
      if (data.error) {
        const error = Error(data.error);
        if (warm && job?.preview) job.reject(error);
        else close(error);
        return;
      }
      warm = true;
      job?.resolve(data.batch);
    };
  }

  function prepare() {
    if (!worker) connect();
  }

  async function pull({ seed, count, preview = false }, signal) {
    signal?.throwIfAborted();
    if (preview && [...pending.values()].some(job => job.preview)) throw Error('Preview in progress');
    prepare();
    const id = ++sequence;
    const job = Promise.withResolvers();
    pending.set(id, { ...job, preview });
    const abort = () => job.reject(signal.reason);
    signal?.addEventListener('abort', abort, { once: true });
    const timeout = setTimeout(() => close(Error('Inference timed out')), warm ? 30_000 : 180_000);
    try {
      worker.postMessage({ id, count, seed, preview, refresh: retry });
      return await job.promise;
    } finally {
      clearTimeout(timeout);
      pending.delete(id);
      signal?.removeEventListener('abort', abort);
      if (signal?.aborted && !warm && !pending.size) close();
    }
  }
  // A WebMCP preview can start or finish downloading before the first Play.
  return {
    prepare, pull, close,
    get percent() { return download?.percent ?? 0; },
    get download() { return download; },
  };
}
