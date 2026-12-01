import { prepareChunkSteps } from '../foldlight/spatial.js';
import { buildCastleSteps } from './world.js';
import { buildPalaceMesh } from './palace-mesh.js';

export function* buildDistrict({ seed, cx, cz, cy, detail }) {
  const { cells, spawn } = yield* buildCastleSteps(seed, cx, cz, cy);
  const geometry = yield* buildPalaceMesh(cells, detail);
  const chunk = yield* prepareChunkSteps({ cx, cz, cy, detail, cells: detail ? cells : [], spawn, geometry });
  const { boxes, floors, ...mesh } = geometry;
  return { chunk, geometry: mesh };
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = ({ data }) => {
    try {
      const steps = buildDistrict(data);
      let step;
      do step = steps.next(); while (!step.done);
      const { chunk, geometry } = step.value;
      const { boxes, floors, boxBins, floorBins } = chunk;
      const buffers = [...Object.values(geometry), boxes, floors, boxBins, floorBins].filter(ArrayBuffer.isView).map(a => a.buffer);
      self.postMessage(step.value, buffers);
    } catch (error) {
      self.postMessage({ error: String(error) });
    }
  };
}
