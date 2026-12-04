import { generateDistrictSteps } from './world-native.js';

export function generate(job) {
  if (!job.home) return solve(job);
  const core=solve(job);
  if(core.spawn) return core;
  // A rare sealed origin is surveyed by distance on equal XYZ terms.
  const nearby=[];
  for(let y=-4;y<=4;y++)for(let z=-4;z<=4;z++)for(let x=-4;x<=4;x++){
    const d=x*x+y*y+z*z;
    if(d && d<=16)nearby.push({x,y,z,d});
  }
  nearby.sort((a,b)=>a.d-b.d);
  for(const {x,y,z} of nearby){
    const chunk=solve({...job,cx:job.cx+x,cy:(job.cy??0)+y,cz:job.cz+z});
    if(chunk.spawn)return chunk;
  }
  throw new Error('No walkable home within four districts of the origin');
}

function solve(job) {
  const { cx, cz, cy, detail, seed } = job;
  const steps = generateDistrictSteps(seed, cx, cz, cy, { home: job.home === true, debug: job.debug === true });
  let step;
  do step = steps.next(); while (!step.done);
  return { ...step.value, detail };
}
