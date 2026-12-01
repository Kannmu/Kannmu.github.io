import { generateDistrictSteps } from './world.js';
import { buildGeometrySteps } from './kit.js';
import { prepareChunkSteps } from './spatial.js';

export function* generateSteps({ seed, cx, cz, cy = 0, detail }) {
  const district = yield* generateDistrictSteps(seed, cx, cz, cy);
  const { cells, style, spawn, landmarkId, landmarkCell, focus } = district;
  const geometry = yield* buildGeometrySteps(district, { detail, collision: detail, packed: true });
  const chunk = yield* prepareChunkSteps({ cx, cz, cy, detail, cells, style, spawn, landmarkId, landmarkCell, focus, geometry });
  // Collision is owned by Land; the renderer never needs these arrays.
  const { boxes, floors, ...mesh } = geometry;
  return { chunk, geometry: mesh };
}

export function generate(job) {
  const steps = generateSteps(job);
  for (let step = steps.next(); ; step = steps.next()) if (step.done) return step.value;
}
