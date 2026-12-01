import { prepareChunkSteps } from '../foldlight/spatial.js';
import { buildCastleSteps } from './world.js';
import { buildPalaceMesh } from './palace-mesh.js';

// Reuse a solved floor plan when an outline is promoted to a collision district.
const plans = new Map();
const PLAN_LIMIT = 12;

export function* buildDistrict({ seed, cx, cz, cy, detail }) {
  const key = `${seed}\0${cx},${cz},${cy}`;
  let plan = plans.get(key);
  if (plan) plans.delete(key);
  else plan = yield* buildCastleSteps(seed, cx, cz, cy);
  plans.set(key, plan);
  if (plans.size > PLAN_LIMIT) plans.delete(plans.keys().next().value);
  const { cells, spawn } = plan;
  const geometry = yield* buildPalaceMesh(cells, detail);
  const chunk = yield* prepareChunkSteps({ cx, cz, cy, detail, cells: [], spawn, geometry });
  const { boxes, floors, ...mesh } = geometry;
  return { chunk, geometry: mesh };
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  const cancelled = new Set(), running = new Set();
  self.onmessage = async ({ data }) => {
    if (data.cancel !== undefined) {
      if (running.has(data.cancel)) cancelled.add(data.cancel);
      return;
    }
    const { id } = data;
    running.add(id);
    try {
      const steps = buildDistrict(data);
      let step, deadline = performance.now() + 6;
      while (!step?.done) {
        if (cancelled.has(id)) { self.postMessage({ id, cancelled: true }); return; }
        step = steps.next();
        if (!step.done && performance.now() >= deadline) {
          await new Promise(resolve => setTimeout(resolve, 0));
          deadline = performance.now() + 6;
        }
      }
      if (cancelled.has(id)) { self.postMessage({ id, cancelled: true }); return; }
      const { chunk, geometry } = step.value;
      const { boxes, floors, boxBins, floorBins } = chunk;
      const buffers = [...Object.values(geometry), boxes, floors, boxBins, floorBins].filter(ArrayBuffer.isView).map(a => a.buffer);
      self.postMessage({ id, ...step.value }, buffers);
    } catch (error) {
      self.postMessage({ id, error: String(error) });
    } finally {
      running.delete(id);
      cancelled.delete(id);
    }
  };
}
