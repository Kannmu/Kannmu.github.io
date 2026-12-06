// An agent call gets its own worker, so cancelling it never cancels a human run.
export function runToolWorker(url, input, signal, transfer = []) {
  signal.throwIfAborted();
  if (typeof Worker !== 'function') throw new Error('Workers are not available in this browser.');
  return new Promise((resolve, reject) => {
    const worker = new Worker(url, { type: 'module' });
    const done = (error, value) => {
      signal.removeEventListener('abort', abort);
      worker.terminate();
      if (error) reject(error);
      else resolve(value);
    };
    const abort = () => done(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
    worker.onmessage = ({ data }) => data.error ? done(new Error('The local tool worker could not finish.')) : done(null, data);
    worker.onerror = worker.onmessageerror = () => done(new Error('The local tool worker is unavailable.'));
    try { worker.postMessage(input, transfer); }
    catch (error) { done(error); }
  });
}
