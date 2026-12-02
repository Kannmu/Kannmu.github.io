import { BAND_LEVELS, coord } from './grid.js';
import { generateDistrictSteps } from './world.js';
import { buildGeometrySteps, lampSitesForCell } from './kit.js';
import { buildWorldLight } from './world-light.js';
import { prepareChunkSteps } from './spatial.js';
import { partitionGradeMesh } from './mesh-sections.js';

// A blueprint is independent of mesh detail and read-only after solving. Keep
// a small per-worker LRU; transferred mesh/collision buffers are never cached.
export class BlueprintCache {
  entries = new Map();
  constructor(capacity = 12) { this.capacity = capacity; }

  *get(seed, cx, cz, cy) {
    const key = `${coord(cx, cz, cy)}/${seed}`;
    const hit = this.entries.get(key);
    if (hit) {
      this.entries.delete(key);
      this.entries.set(key, hit);
      return hit;
    }
    const district = yield* generateDistrictSteps(seed, cx, cz, cy);
    if (this.capacity > 0) {
      this.entries.set(key, district);
      if (this.entries.size > this.capacity) this.entries.delete(this.entries.keys().next().value);
    }
    return district;
  }
}

const cache = new BlueprintCache();

export function* generateSteps({ seed, cx, cz, cy = 0, detail, skyline = false }, blueprints = cache) {
  const district = yield* blueprints.get(seed, cx, cz, cy);
  const { cells, spawn, solve, landmarkCell } = district;
  const light = buildWorldLight(district, lampSitesForCell, !skyline);
  const geometry = yield* buildGeometrySteps(district, { detail, skyline, collision: detail, packed: true, light });
  // The skyline is beyond the local plan, never the source of player collision.
  const chunk = skyline ? { cx, cz, cy, detail: false, skyline, map: new Map() } :
    yield* prepareChunkSteps({ cx, cz, cy, detail, cells, spawn, geometry });
  if (!skyline) {
    chunk.solve = solve;
    chunk.environment = light.environment;
    if (landmarkCell) chunk.landmarkCell = { ...landmarkCell, y: cy * BAND_LEVELS + landmarkCell.y };
  }
  const { boxes, floors, ...mesh } = geometry;
  return { chunk, geometry: cy === 0 && !skyline ? yield* partitionGradeMesh(mesh) : mesh };
}

export function generate(job, blueprints) {
  const steps = generateSteps(job, blueprints);
  for (let step = steps.next(); ; step = steps.next()) if (step.done) return step.value;
}

export function packetBuffers({ geometry, chunk }) {
  const arrays = [...Object.values(geometry), ...Object.values(chunk.environment ?? {}),
    chunk.floors, chunk.boxes, chunk.floorBins, chunk.boxBins];
  for (const batch of geometry.instances ?? []) arrays.push(batch.transform, batch.appearance);
  return [...new Set(arrays.filter(ArrayBuffer.isView).map(value => value.buffer))];
}
