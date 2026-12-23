// PhoLo's worker accepts one active search. Queue the spreads in reading order.
export function layoutSpreads(spreads, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const worker = new Worker('/tools/pholo/assets/layout.worker-Dk5caGeU.js', { type: 'module' });
    const results = [];
    const abort = () => finish(signal.reason);
    function finish(error) {
      worker.terminate();
      signal.removeEventListener('abort', abort);
      if (error) reject(error);
      else resolve(results);
    }
    function next() {
      const requestId = results.length;
      if (requestId === spreads.length) return finish();
      const { images, config } = spreads[requestId];
      try {
        worker.postMessage({ type: 'search', requestId, images, config });
      } catch (error) {
        finish(error);
      }
    }
    signal.addEventListener('abort', abort, { once: true });
    worker.onerror = event => finish(new Error(event.message || 'PhoLo worker unavailable'));
    worker.onmessage = ({ data }) => {
      if (data.type === 'error') return finish(new Error(data.message));
      if (data.type !== 'complete') return;
      results.push(data.result);
      next();
    };
    next();
  });
}
