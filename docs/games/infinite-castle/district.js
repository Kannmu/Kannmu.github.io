import { prepareChunkSteps } from '../foldlight/spatial.js';
import { buildCastleSteps } from './world.js';
import { buildPalaceMesh } from './palace-mesh.js';
import { buildLightingPacket } from './district-light.js';
import { buildVistaPacket } from './vista-proxy.js';
import { buildCameraPacket } from './collision-packet.js';
import { buildMortonLBVH } from './ddgi-bvh.js';
import { macroEntry } from './macro-wfc.js';
import { WIDTH, BAND_HEIGHT } from '../foldlight/grid.js';
import { cleanSeed } from './seed.js';
import { seedHash } from '../foldlight/world-grid.js';

// Reuse a solved floor plan when an outline is promoted to a collision district.
const plans = new Map();
const PLAN_LIMIT = 32;

export function* buildDistrict({ seed, cx, cz, cy, detail, rayScene = false }) {
  const key = `${seed}\0${cx},${cz},${cy}`;
  let plan = plans.get(key);
  if (plan) plans.delete(key);
  else plan = yield* buildCastleSteps(seed, cx, cz, cy);
  plans.set(key, plan);
  if (plans.size > PLAN_LIMIT) plans.delete(plans.keys().next().value);
  const { cells, spawn } = plan;
  const geometry = yield* buildPalaceMesh(cells, detail, {
    parts: plan.macroParts, origin: [cx * WIDTH, cy * BAND_HEIGHT, cz * WIDTH],
  });
  const chunk = yield* prepareChunkSteps({ cx, cz, cy, detail, cells: [], spawn, geometry });
  if (plan.overlook) chunk.overlook = plan.overlook;
  const { boxes, floors, flightFaces, flightBins, flightSkip, macroBoxes, macroFaces, ...mesh } = geometry;
  if (detail) Object.assign(chunk, { flightFaces, flightBins, flightSkip });
  Object.assign(mesh, yield* buildLightingPacket(geometry, rayScene, cy));
  if (detail) Object.assign(chunk, yield* buildCameraPacket(geometry));
  if (mesh.lightTriangles?.length && mesh.lightMaterials?.length) {
    const bvh = yield* buildMortonLBVH(mesh.lightTriangles, mesh.lightMaterials);
    mesh.lightBVH = { nodes: bvh.nodes, triangles: bvh.triangles };
  }
  delete mesh.lightTriangles;
  delete mesh.lightMaterials;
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
      if (data.type === 'entry') {
        const entry = macroEntry(seedHash(cleanSeed(data.seed)), Boolean(data.well));
        self.postMessage({ id, entry });
        return;
      }
      if (data.vistaBatch) {
        const vistaPackets = data.vistaBatch.map(buildVistaPacket);
        self.postMessage({ id, vistaPackets }, vistaPackets.map(packet => packet.buffer));
        return;
      }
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
      const arrays = [...Object.values(geometry), ...Object.values(chunk),
        ...Object.values(geometry.lightBVH ?? {})].filter(ArrayBuffer.isView);
      const buffers = [...new Set(arrays.map(a => a.buffer))];
      self.postMessage({ id, ...step.value }, buffers);
    } catch (error) {
      self.postMessage({ id, error: String(error) });
    } finally {
      running.delete(id);
      cancelled.delete(id);
    }
  };
}
