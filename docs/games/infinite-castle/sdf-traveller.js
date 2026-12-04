import {CELL,local,unit,unpack} from './sdf-lattice.js';
import {moduleDistance} from './sdf-shape.js';
import {moduleCapsuleDistance} from './sdf-capsule.js';
import {orientations} from './sdf-assembly.js';
import {cameraFrame} from './sdf-pages.js';
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
const RADIUS=.245, STEP=.22;
const HALF=CELL*.5;
const verticalAxes=orientations.map(basis=>basis.findIndex(axis=>axis[1]!==0));
export function clearance(pages,p,limit=.65){
  const lo=p.map(v=>Math.floor((v-limit)/CELL)),hi=p.map(v=>Math.floor((v+limit)/CELL));
  let nearest=limit;
  for(let z=lo[2];z<=hi[2];z++)for(let y=lo[1];y<=hi[1];y++)for(let x=lo[0];x<=hi[0];x++){
    const word=pages.word(x,y,z);if(word===0)continue;
    const q=[p[0]-(x+.5)*CELL,p[1]-(y+.5)*CELL,p[2]-(z+.5)*CELL];
    const bound=Math.max(Math.abs(q[0]),Math.abs(q[1]),Math.abs(q[2]))-3;
    if(bound>=nearest)continue;
    if(word===undefined){nearest=Math.min(nearest,bound);continue;}
    const {id,rot,light}=unpack(word);
    const shape=pages.geometry?.(x,y,z)??(id|(rot<<16));
    nearest=moduleDistance(shape&65535,...local(orientations[(shape>>>16)&31],q),nearest,light!==0);
  }
  return nearest;
}
function capsuleClearance(pages,p,bottom,top,limit){
  const x0=Math.floor((p[0]-limit)/CELL),x1=Math.floor((p[0]+limit)/CELL);
  const y0=Math.floor((bottom-limit)/CELL),y1=Math.floor((top+limit)/CELL);
  const z0=Math.floor((p[2]-limit)/CELL),z1=Math.floor((p[2]+limit)/CELL);
  let nearest=limit;
  for(let z=z0;z<=z1;z++)for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const word=pages.word(x,y,z);if(word===0)continue;
    const cy=(y+.5)*CELL,cx=p[0]-(x+.5)*CELL,cz=p[2]-(z+.5)*CELL;
    const lo=bottom-cy,hi=top-cy;
    const bound=Math.max(Math.abs(cx)-HALF,Math.abs(cz)-HALF,lo-HALF,-HALF-hi);
    if(bound>=nearest)continue;
    if(word===undefined){nearest=bound;continue;}
    const {id,rot,light}=unpack(word);
    const shape=pages.geometry?.(x,y,z)??(id|(rot<<16));
    const turn=(shape>>>16)&31,basis=orientations[turn],axis=verticalAxes[turn];
    const q=local(basis,[cx,0,cz]),sign=basis[axis][1];
    nearest=moduleCapsuleDistance(shape&65535,q,axis,sign>0?lo:-hi,sign>0?hi:-lo,nearest,light!==0);
  }
  return nearest;
}
export class Traveller {
  constructor(pages,spawn){Object.assign(this,spawn,{pages,spawn:{...spawn},fly:false,v:0,onGround:false});}
  look(dx,dy){this.yaw=(this.yaw-dx)%(2*Math.PI);this.pitch=clamp(this.pitch-dy,-1.52,1.52);}
  stop(){this.v=0;}
  setFly(flag){if(!flag&&this.body([this.x,this.y,this.z],false)<-.015)return;this.fly=flag;this.stop();}
  body(p,fly=this.fly){
    const radius=RADIUS;
    if(fly)return clearance(this.pages,p,radius+.12)-radius;
    const top=p[1]+.08,span=this.crouch?.92:1.48;
    return capsuleClearance(this.pages,p,top-span,top,radius+.12)-radius;
  }
  // Sweep up, across and back down. This is a property of the traveller,
  // not a second invisible staircase: any low sill obeys the same rule.
  stepOver(from,goal){
    const up=[from[0],from[1],from[2]],over=[goal[0],from[1]+STEP,goal[2]];
    for(let i=1;i<=3;i++){up[1]=from[1]+STEP*i/3;if(this.body(up)<-.0004)return null;}
    if(this.body(over)<0)return null;
    let high=over[1],low=from[1]-.002;
    over[1]=low;if(this.body(over)>=0)return null;
    for(let i=0;i<9;i++){over[1]=(low+high)*.5;if(this.body(over)<0)low=over[1];else high=over[1];}
    over[1]=high+.0004;this.v=0;this.onGround=true;return over;
  }
  followFloor(p){
    // Let the foot follow a descending tread, but never snap through a gap
    // or stick to the side of a wall. Only a downward-facing sweep is needed.
    const foot=[p[0],p[1]+.08-(this.crouch?.92:1.48),p[2]],top=foot[1];
    const gap=drop=>{foot[1]=top-drop;return clearance(this.pages,foot,RADIUS+STEP)-RADIUS;};
    let lo=0,hi=STEP;
    const d=gap(0);if(d<-.002||d>STEP||gap(hi)>=0)return;
    for(let i=0;i<8;i++){const m=(lo+hi)*.5;if(gap(m)>=0)lo=m;else hi=m;}
    if(gap(lo-.002)-gap(lo+.002)<.0016)return;
    const target=[p[0],p[1]-lo+.0004,p[2]];
    if(this.body(target)>=-.002){p[1]=target[1];this.v=0;this.onGround=true;}
  }
  move(p,delta,grounded=this.onGround){
    const count=Math.max(1,Math.ceil(Math.hypot(...delta)/.15));
    for(let i=0;i<count;i++){
      let q=p.map((v,k)=>v+delta[k]/count),depth=this.body(q);
      if(depth<-.0004&&!this.fly&&grounded&&delta[1]<=0&&(delta[0]||delta[2])){
        // A flat floor needs only vertical projection. Lift a foot only if
        // the intended horizontal displacement actually enters an obstacle.
        if(this.body([q[0],p[1],q[2]])<-.0004){
          const stepped=this.stepOver(p,q);if(stepped){p=stepped;continue;}
        }
      }
      for(let j=0;j<4&&depth<-.0004;j++){
        const normal=unit([0,1,2].map(k=>{
          const a=q.slice(),b=q.slice();a[k]+=.002;b[k]-=.002;return this.body(a)-this.body(b);
        }));
        if(normal[1]>.58){
          this.onGround=true;this.v=Math.max(0,this.v);
          q[1]+=(.0006-depth)/normal[1];
        }else{
          if(normal[1]<-.6)this.v=Math.min(0,this.v);
          q=q.map((v,k)=>v+normal[k]*(.0006-depth));
        }
        depth=this.body(q);
      }
      if(depth>=-.004)p=q;
      if(!this.fly&&grounded&&!this.onGround&&delta[1]<=0)this.followFloor(p);
    }
    return p;
  }
  update(dt,a={}){
    dt=clamp(dt,0,.065);let p=[this.x,this.y,this.z];
    this.look((a.turn||0)*dt*2.35,-(a.tilt||0)*dt*1.9);
    if(!this.fly&&this.onGround&&!a.forward&&!a.side&&!a.jump&&!!a.crouch===!!this.crouch){
      this.jumpHeld=false;
      return;
    }
    const {right,flat}=cameraFrame(this), speed=this.fly?(a.run?25:11):a.crouch?2:a.run?7:4.3;
    const side=a.side||0,fw=a.forward||0,scale=speed/Math.max(1,Math.hypot(side,fw));
    if(this.fly)this.v=(a.vertical||0)*speed;
    else{if(a.jump&&!this.jumpHeld&&this.onGround)this.v=5.1;this.v=Math.max(-28,this.v-15*dt);}
    this.jumpHeld=a.jump;
    const was=!!this.crouch;this.crouch=!!a.crouch&&!this.fly;
    if(was!==this.crouch){const next=[p[0],p[1]+(this.crouch?-.56:.56),p[2]];if(this.body(next)>=-.01)p=next;else this.crouch=was;}
    const grounded=this.onGround;this.onGround=false;p=this.move(p,right.map((v,i)=>(scale*(v*side+flat[i]*fw)+(i===1?this.v:0))*dt),grounded);
    [this.x,this.y,this.z]=p;
  }
}
