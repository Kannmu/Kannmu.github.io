import { SPAN, start } from './basins.mjs';

export const walker=()=>({...start, ix:0,iz:0, y:1.72, ground:.12, vx:0,vz:0, phase:0, bob:0});
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
export function look(p,dx,dy){
  p.yaw=(p.yaw+dx)%(Math.PI*2);
  p.pitch=clamp(p.pitch-dy,-1.47,1.47);
}

// A shoe can take a normal riser, or pull out of the water onto the coping.
const reach=y=>Math.max(.245,y+.214);
export function support(room,x,z,ground){
  let height=-Infinity;
  for(const f of room.floors){
    if(f.y<=height || f.y>reach(ground) || x<f.x0 || x>f.x1 || z<f.z0 || z>f.z1) continue;
    let left=false,right=false;
    for(let i=0;i<4;i++){
      const a=f.v[i],b=f.v[(i+1)%4];
      const k=(b[0]-a[0])*(z-a[2])-(b[2]-a[2])*(x-a[0]);
      if(k>1e-6) left=true;
      if(k< -1e-6) right=true;
    }
    if(!left || !right) height=f.y;
  }
  return height;
}
export function advance(p,rooms,dx,dz){
  let x=p.x+dx, z=p.z+dz;
  const a=Math.floor((x+15)/SPAN), b=Math.floor((z+15)/SPAN);
  const room=rooms.get(`${p.ix+a},${p.iz+b}`);
  if(!room?.mesh) return 0;
  x-=a*SPAN; z-=b*SPAN;
  const radius=.213;
  // Reproject against the nearest point of each intersected wall, not its
  // bounding box. Corners need a second pass after the first correction.
  for(let pass=0;pass<3;pass++){
    let hit=false;
    for(const wall of room.barriers){
      if(wall.hi<=reach(p.ground) || wall.lo>p.ground+1.68) continue;
      const vx=wall.X-wall.x,vz=wall.Z-wall.z;
      const t=clamp(((x-wall.x)*vx+(z-wall.z)*vz)/(vx*vx+vz*vz),0,1);
      const u=x-wall.x-vx*t,v=z-wall.z-vz*t, d2=u*u+v*v;
      if(d2>=radius*radius) continue;
      if(d2<1e-12) return 0;
      const m=radius/Math.sqrt(d2)-1;
      x+=u*m; z+=v*m; hit=true;
    }
    if(!hit) break;
  }
  const ground=support(room,x,z,p.ground);
  if(!Number.isFinite(ground)) return 0;
  const distance=Math.hypot(x+a*SPAN-p.x,z+b*SPAN-p.z);
  p.x=x; p.z=z; p.ix+=a; p.iz+=b; p.ground=ground;
  return distance;
}
export function walk(p,rooms,input,dt,step,sway=true){
  const {forward,side,turn,tilt,run}=input;
  look(p,turn*dt*1.77,-tilt*dt*1.43);
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw), wet=p.ground<0;
  const drag=wet?.91-.29*Math.min(1,-p.ground):1;
  const speed=(run?3.96:2.44)*drag/Math.max(1,Math.hypot(forward,side));
  const filter=1-Math.exp(-dt*13);
  p.vx+=(speed*(c*side+s*forward)-p.vx)*filter;
  p.vz+=(speed*(s*side-c*forward)-p.vz)*filter;
  let dist=0;
  const count=Math.ceil(dt*60);
  for(let i=0;i<count;i++) dist+=advance(p,rooms,p.vx*dt/count,p.vz*dt/count);
  p.phase+=dist/(run?1.12:wet?.77:.92);
  const entering=!wet && p.ground<0;
  if(p.phase>=1 || entering){
    p.phase=entering?0:p.phase-1;
    step(p,run);
  }
  p.bob+=((sway?Math.min(1,dist/(dt*1.54)):0)-p.bob)*filter;
  const eye=p.ground+1.6-.019*p.bob*Math.cos(p.phase*2*Math.PI);
  p.y+=clamp((eye-p.y)*(1-Math.exp(-dt*12)), -dt*5.4, dt*3.1);
}
