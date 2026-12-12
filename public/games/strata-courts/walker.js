import {survey,RISE,PITCH} from './survey.js';

const radius=.18, standing=1.76, low=1.09;
const clampPitch=a=>Math.max(-1.55,Math.min(1.55,a));

export class Walker {
  constructor(seed) {
    this.seed=seed;
    this.i=this.j=this.travel=0;
    this.land=survey(seed);
    [this.x,this.z]=this.land.site(0,0).p;
    this.level=this.land.datum;
    this.y=standing-.13;
    this.yaw=Math.PI;this.pitch=.075;
    this.crouched=false;
  }
  get eye() {return [this.x,this.y,this.z];}
  look(dx,dy) {
    this.yaw=(this.yaw+dx)%(2*Math.PI);
    this.pitch=clampPitch(this.pitch-dy);
  }
  rebase(i,j) {
    this.x+=(this.i-i)*PITCH;this.z+=(this.j-j)*PITCH;
    const next=survey(this.seed,i,j);
    this.y+=(this.land.datum-next.datum)*RISE;
    this.land=next;this.i=i;this.j=j;
  }
  // The upper support and the lowest overhead obstruction of the cylinder.
  // The support can rise by one integral riser per horizontal substep.
  support(x,z,height) {
    let floor=-Infinity,roof=Infinity;
    this.land.footprint(x,z,radius,ys=>{
      for(let k=0;k<ys.length;k+=2) {
        if(ys[k+1]<=this.level+1) floor=Math.max(floor,ys[k+1]);
        else {roof=Math.min(roof,ys[k]);break;}
      }
    });
    return floor>=this.level-2 && (roof-floor)*RISE>=height ? floor : null;
  }
  move(dx,dz) {
    const x=this.x+dx,z=this.z+dz;
    const h=this.support(x,z,this.crouched?low:standing);
    if(h===null) return false;
    this.x=x;this.z=z;this.level=h;this.travel+=Math.hypot(dx,dz);
    return true;
  }
  update(dt,axes) {
    this.look(axes.turn*dt*2.15,-axes.tilt*dt*1.65);
    if(axes.crouch) this.crouched=true;
    else if(this.crouched && this.support(this.x,this.z,standing)!==null) this.crouched=false;
    const {side,forward}=axes;
    const scale=dt*(this.crouched?1.5:axes.run?4.6:2.75)/Math.max(1,Math.hypot(side,forward));
    const s=Math.sin(this.yaw),c=Math.cos(this.yaw);
    const n=Math.ceil(scale*Math.hypot(side,forward)/.055);
    if(n) {
      const dx=(c*side+s*forward)*scale/n,dz=(s*side-c*forward)*scale/n;
      for(let k=0;k<n;k++) {
        if(this.move(dx,dz)) continue;
        if(dx) this.move(dx,0);
        if(dz) this.move(0,dz);
      }
    }
    const floor=(this.level-this.land.datum)*RISE;
    const target=floor+(this.crouched?low:standing)-.13;
    this.y=target+(this.y-target)*Math.exp(-dt*15);
    this.y=Math.max(floor+.54,Math.min(this.y,target+.11));
    if(this.travel>.78){this.travel-=.78;this.onStep?.(this.crouched);}
    return n>0 || axes.turn || axes.tilt || Math.abs(this.y-target)>.00005;
  }
}
