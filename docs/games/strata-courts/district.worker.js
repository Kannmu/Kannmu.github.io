import { generate } from './district-native-job.js';
export { generate, generateCooperatively } from './district-native-job.js';

// Also importable as the no-Worker fallback. Each message completes one chunk;
// consumers reject stale jobs by id, so workers never sleep mid-collapse.
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = ({ data }) => {
    try {
      const chunk = generate(data);
      self.postMessage({ id: data.id, chunk }, [chunk.tiles.buffer, chunk.indices.buffer, chunk.heads.buffer, chunk.rows.buffer, chunk.wetCells.buffer]);
    } catch (error) {
      self.postMessage({ id: data.id, error: String(error) });
    }
  };
}
