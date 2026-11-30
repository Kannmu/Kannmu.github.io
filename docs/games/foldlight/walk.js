import { EYE, TILE, WIDTH, N } from './land.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function spawn(land, cx=0, cz=0) {
  let best,score=-Infinity;
  // Look for a real ledge overlooking a lower space. No platform, corridor or
  // opening is inserted to make a start point.
  for(let iz=1;iz<N-1;iz++) for(let ix=1;ix<N-1;ix++) {
    const x=cx*WIDTH+(ix+.47)*TILE,z=cz*WIDTH+(iz+.53)*TILE,y=land.floor(x,z);
    if(y===undefined || !land.canStand(x,y,z)) continue;
    for(let i=0;i<16;i++) {
      const yaw=i*Math.PI/8, dx=-Math.sin(yaw), dz=-Math.cos(yaw);
      const sample=d=>land.floor(x+dx*d,z+dz*d)??y;
      const near=sample(4),mid=sample(11),far=sample(22),sky=sample(33);
      if(near>y+1.5)continue;
      const s=-Math.abs(y-7.8)*.28 + Math.min(6,y-mid)*.8 + Math.min(9,far-mid)*.65 + Math.min(8,sky-mid)*.12 - Math.hypot(ix-3,iz-3)*.1;
      if(s>score){score=s;best={x,y:y+EYE,z,yaw,pitch:-.11};}
    }
  }
  if(best)return best;
  const x=(cx+.5)*WIDTH,z=(cz+.5)*WIDTH;
  return {x,y:(land.floor(x,z)??0)+EYE,z,yaw:0,pitch:-.09};
}

export class Walker {
  constructor(land,point){this.land=land;this.place(point);}
  place(point){Object.assign(this,point);this.stop();this.grounded=false;}
  stop(){this.vx=this.vz=this.vy=this.lag=this.jumpBuffer=this.coyote=0;}
  moveLook(dx,dy){this.yaw=(this.yaw-dx)%(Math.PI*2);this.pitch=clamp(this.pitch-dy,-1.45,1.45);}
  jump(){this.jumpBuffer=.15;}
  update(dt, axis){
    if(this.grounded&&!this.jumpBuffer&&!axis.forward&&!axis.side&&!axis.turn&&!axis.tilt&&Math.abs(this.vx)+Math.abs(this.vz)<.001){this.vx=this.vz=0;return;}
    this.lag=Math.min(.12,this.lag+dt);
    while(this.lag>=1/90){this.step(1/90,axis);this.lag-=1/90;}
  }
  step(dt,a){
    this.moveLook(a.turn*dt*1.68,-a.tilt*dt*1.4);
    const mag=Math.max(1,Math.hypot(a.side,a.forward)),speed=(a.run?7.1:4.45)/mag;
    const sn=Math.sin(this.yaw),cs=Math.cos(this.yaw), blend=1-Math.exp(-dt*(this.grounded?14:7));
    this.vx+=((a.side*cs-a.forward*sn)*speed-this.vx)*blend;
    this.vz+=((-a.forward*cs-a.side*sn)*speed-this.vz)*blend;
    this.horizontal(this.vx*dt,0);this.horizontal(0,this.vz*dt);
    this.coyote=this.grounded ? .09 : Math.max(0,this.coyote-dt);
    if(this.jumpBuffer>0 && this.coyote>0){this.vy=6.05;this.coyote=this.jumpBuffer=0;this.grounded=false;}
    this.jumpBuffer=Math.max(0,this.jumpBuffer-dt);
    this.vy-=16.8*dt;
    const foot=this.y-EYE, floor=this.land.floor(this.x,this.z,foot+.06)??foot;
    let next=foot+this.vy*dt;
    if(this.vy>0 && !this.land.canStand(this.x,next,this.z)){this.vy=0;next=foot;}
    if(this.vy<=0 && next<=floor+.014){next=floor;this.vy=0;this.grounded=true;}else{this.grounded=false;}
    this.y=next+EYE;
  }
  horizontal(dx,dz){
    if(Math.abs(dx)+Math.abs(dz)<.00001)return;
    const x=this.x+dx,z=this.z+dz,foot=this.y-EYE;
    const floor=this.land.floor(x,z,foot+.37);
    if(floor===undefined)return;
    const next=this.grounded&&floor>=foot-.36?floor:foot;
    if(this.land.canStand(x,next,z)){this.x=x;this.z=z;this.y=next+EYE;}
  }
}
