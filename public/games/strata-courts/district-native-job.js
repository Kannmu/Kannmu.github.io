import { generateDistrictSteps } from './world-native.js';

function* survey(job) {
  const core=yield* solve(job);
  if (!job.home || core.spawn) return core;
  // Survey outward only when this page has no supported, dry viewpoint. The
  // search moves the camera to an existing page; it never edits a tile to make
  // an entrance. Stable XYZ tie-breaking makes worker and cooperative startup agree.
  const nearby=[];
  for(let y=-4;y<=4;y++)for(let z=-4;z<=4;z++)for(let x=-4;x<=4;x++){
    const d=x*x+y*y+z*z;
    if(d && d<=16)nearby.push({x,y,z,d});
  }
  nearby.sort((a,b)=>a.d-b.d || a.y-b.y || a.z-b.z || a.x-b.x);
  for(const {x,y,z} of nearby){
    const chunk=yield* solve({...job,cx:job.cx+x,cy:(job.cy??0)+y,cz:job.cz+z});
    if(chunk.spawn)return chunk;
  }
  throw new Error('No walkable home within four districts of the origin');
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
