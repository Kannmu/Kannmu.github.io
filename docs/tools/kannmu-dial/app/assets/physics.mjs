// One rotary degree of freedom, unit inertia. Angles in radians, velocities in rad/s.
import {TAU,wrap,clamp} from './core.mjs';
export const DT=1/120;
const DRAG=1.08, DRY=1.2, K=5, MAX_RADIUS=.085;

// A boundary is a small rounded bump under the pawl, not an evenly spaced tooth.
// Neighbours cannot overlap. U = K*r²*(1-z²)², z = signed pointer distance / r.
// Scaling energy with r² bounds stiffness even for a very narrow weighted slice.
export function trackFor(arcs){return arcs.map((arc,i)=>{
  const prev=arcs[(i+arcs.length-1)%arcs.length];
  return {start:arc.start,end:arc.end,r:Math.min(MAX_RADIUS,.26*(arc.end-arc.start),.26*(prev.end-prev.start))};
});}
function indexAt(track,p){let lo=0,hi=track.length-1;while(lo<hi){const m=(lo+hi)>>1;if(p<track[m].end)hi=m;else lo=m+1;}return lo;}
function flank(track,angle){const p=wrap(-angle),i=indexAt(track,p),arc=track[i],right=track[(i+1)%track.length];
  const l=p-arc.start,r=p-arc.end;if(l<arc.r)return [l,arc.r];if(-r<right.r)return [r,right.r];return null;
}
export function potential(track,angle){const f=flank(track,angle);if(!f)return 0;const [d,r]=f;return K*r*r*(1-(d/r)**2)**2;}
export function torque(track,angle){const f=flank(track,angle);if(!f)return 0;const [d,r]=f;
  // p=-angle, hence torque = -dU/dangle = +dU/dp.
  return -4*K*d*(1-(d/r)**2);
}
// Signed boundary count. Correct even when one time step traverses several tiny slices.
export function crossings(track,from,to){const rank=a=>{const p=-a,turn=Math.floor(p/TAU);return turn*track.length+indexAt(track,wrap(p));};return rank(from)-rank(to);}
// Semi-implicit Euler. Reaction torque both resists the climb and releases energy
// after the crest; static friction is stronger than the largest possible bump torque.
export function nextSpeed(track,angle,v){if(!v)return 0;const sign=Math.sign(v);return sign*Math.max(0,Math.abs(v)*(1-DRAG*DT)+(sign*torque(track,angle)-DRY)*DT);}
export function restingAngle(track,start,v){let a=start;for(let i=0;i<1400&&v!==0;i++){v=nextSpeed(track,a,v);a+=v*DT;}return a;}

// Draw an independent uniform *angle*, not a slice index. A thin interior guard
// only changes the landing point WITHIN its original slice, never its probability.
// Shoot against the same integrator as real-time play. A continuous bracket needs
// neither a monotonic derivative nor a random retry; no outcome is discarded.
export function buttonLaunch(track,start,u=Math.random(),direction=1){
  const raw=clamp(u,0,1-Number.EPSILON)*TAU, index=indexAt(track,raw),s=track[index];
  const guard=Math.min(.01,(s.end-s.start)*.08),point=clamp(raw,s.start+guard,s.end-guard);
  const sign=direction<0?-1:1, goal=start+sign*(TAU*1.5+wrap(sign*(-point-start)-TAU*1.5));
  let lo=0,hi=44,speed=0,land=start;
  const tol=Math.min(.000002,guard*.05);
  for(let i=0;i<55;i++){speed=(lo+hi)/2;land=restingAngle(track,start,sign*speed);if(Math.abs(land-goal)<=tol && indexAt(track,wrap(-land))===index)break;if(sign*(land-goal)<0)lo=speed;else hi=speed;}
  return {speed:sign*speed,index,goal,land};
}
