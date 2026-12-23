import { firstHit } from './ray-index.mjs';

const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const ray=(v,n,t)=>v.map((a,i)=>a+n[i]*t);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const norm=v=>v.map(t=>t/Math.hypot(...v));

// Trace narrowband energy packets in metres. The escape of rays through
// openings removes energy alongside boundary absorption and molecular loss.
// Return a low/high RT60 and a distribution of local free paths, in seconds.
export function decayField(index, point, { count=96, order=6, absorption=()=>[.09,.22], speed=343 }={}) {
  const paths=[];
  let meters=0, low=0, high=0, escapes=0, rays=0;
  for(let i=0;i<count;i++) {
    const y=2*(i+.5)/count-1,r=Math.sqrt(1-y*y),a=2.39996323*i;
    let d=[r*Math.cos(a),y,r*Math.sin(a)],start=point;
    for(let j=0;j<order;j++) {
      const hit=firstHit(index,start,d);
      rays++;
      if(!hit){escapes++;break;}
      const {normal:n,distance:m}=hit;
      if(j<3)paths.push(m);
      meters+=m;
      const end=ray(start,d,m);
      const [a,b]=absorption(end,n);
      low-=Math.log(Math.max(.0001,1-a));
      high-=Math.log(Math.max(.0001,1-b));
      d=ray(d,n,-2*dot(d,n));
      start=ray(end,n,.0001);
    }
  }
  paths.sort((a,b)=>a-b);
  const lost=-Math.log(Math.max(.00001,1-escapes/rays))*(rays-escapes);
  const decay=(loss,air)=>meters?Math.log(1e6)*meters/(speed*(loss+lost+air*meters)):0;
  return {low:decay(low,.00055), high:decay(high,.006), escape:escapes/rays, paths:paths.map(v=>v/speed)};
}

// A sampled set of visible reflectors, deduplicated by supporting plane.
// Each image path must hit that plane first and have a clear second leg.
export function imagePaths(index,source,receiver,{count=64,limit=60}={}) {
  const paths=[], planes=new Set();
  for(let i=0;i<count;i++){
    const y=2*(i+.5)/count-1,r=Math.sqrt(1-y*y),a=2.39996323*i;
    const d=[r*Math.cos(a),y,r*Math.sin(a)];
    const wall=firstHit(index,receiver,d,limit);
    if(!wall)continue;
    const n=wall.normal,p=ray(receiver,d,wall.distance);
    const id=[...n,dot(n,p)].map(v=>Math.round(v*1000)).join('/');
    if(planes.has(id))continue;
    planes.add(id);
    const separation=dot(sub(source,p),n);
    if(separation<=0)continue;
    const delta=sub(ray(source,n,-2*separation),receiver),distance=Math.hypot(...delta);
    if(distance>limit)continue;
    const dir=norm(delta), hit=firstHit(index,receiver,dir,distance);
    if(!hit || dot(n,hit.normal)<.9999)continue;
    const point=ray(receiver,dir,hit.distance);
    if(Math.abs(dot(sub(point,p),n))>.001)continue;
    const remaining=sub(source,point);
    if(firstHit(index,point,norm(remaining),Math.hypot(...remaining)-.001,.001))continue;
    paths.push({point,distance,direction:dir,normal:n});
  }
  return paths.sort((a,b)=>a.distance-b.distance);
}
