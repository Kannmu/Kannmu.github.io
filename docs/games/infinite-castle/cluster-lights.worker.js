import { buildClusters } from './cluster-grid.js';

self.onmessage = ({ data }) => {
  try {
    const result = buildClusters(data);
    const transfers = [result.ids.buffer, result.edges.buffer, result.data.buffer, result.origin.buffer];
    self.postMessage({ id: data.id, ...result }, transfers);
  } catch (error) {
    self.postMessage({ id: data.id, error: String(error) });
  }
};
