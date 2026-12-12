import { entrancePage } from './court-world.js';
import { generateDistrictSteps } from './world-native.js';

function* survey(job) {
  const page=job.home?yield* entrancePage(job.seed,job.cx,job.cz):null;
  return yield* solve(page?{...job,...page}:job);
}

function* solve(job) {
  const { cx, cz, cy, detail, seed } = job;
  const steps = generateDistrictSteps(seed, cx, cz, cy, { home: job.home === true, debug: job.debug === true });
  return { ...yield* steps, detail };
}

export function generate(job) {
  const steps=survey(job);
  for(let r=steps.next();;r=steps.next()) if(r.done) return r.value;
}

// On browsers that cannot start a module worker, suspend the same iterator
// between solve slices. Cancellation never writes a partial district to land.
export async function generateCooperatively(job, alive=()=>true) {
  const steps=survey(job);
  while(alive()) {
    const end=performance.now()+4;
    do {const r=steps.next(); if(r.done) return r.value; if(!alive()){steps.return();return;}} while(performance.now()<end);
    if(globalThis.scheduler?.yield) await scheduler.yield();
    else await new Promise(resolve=>setTimeout(resolve,0));
  }
  steps.return();
}
