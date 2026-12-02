import { generateDistrictSteps } from './world-native.js';

export function generate(job) {
  if (!job.home) return solve(job);
  // Search for a naturally walkable home, not another solution of the same block.
  for (let ring = 0; ring < 5; ring++) {
    for (let dz = -ring; dz <= ring; dz++) for (let dx = -ring; dx <= ring; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
      const chunk = solve({ ...job, cx: job.cx + dx, cz: job.cz + dz });
      if (chunk.spawn) return chunk;
    }
  }
  throw new Error('No walkable home within four districts of the origin');
}

function solve(job) {
  const { cx, cz, cy, detail, seed } = job;
  const steps = generateDistrictSteps(seed, cx, cz, cy, { home: job.home === true });
  let step;
  do step = steps.next(); while (!step.done);
  const { tiles, spawn, solve } = step.value;
  return { cx, cz, cy, detail, tiles, spawn, solve };
}
