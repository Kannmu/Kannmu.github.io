import {CELL,local,unit,unpack} from './sdf-lattice.js';
import {moduleDistance} from './sdf-shape.js';
import {orientations} from './sdf-assembly.js';
import {cameraFrame} from './sdf-pages.js';
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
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
export class Traveller {
  constructor(pages,spawn){Object.assign(this,spawn,{pages,spawn:{...spawn},fly:false,v:0,onGround:false});}
  look(dx,dy){this.yaw=(this.yaw-dx)%(2*Math.PI);this.pitch=clamp(this.pitch-dy,-1.52,1.52);}
  stop(){this.v=0;}
  setFly(flag){if(!flag&&this.body([this.x,this.y,this.z],false)<-.015)return;this.fly=flag;this.stop();}
  body(p,fly=this.fly){
    const radius=.245;
    if(fly)return clearance(this.pages,p,radius+.12)-radius;
    const span=this.crouch?.92:1.48,n=Math.ceil(span/.21),sample=[...p];let nearest=.12;
    for(let i=0;i<=n;i++){
      sample[1]=p[1]+.08-span*i/n;
      nearest=Math.min(nearest,clearance(this.pages,sample,radius+nearest)-radius);
    }
    return nearest;
  }
  move(p,delta){
    const count=Math.max(1,Math.ceil(Math.hypot(...delta)/.15));
    for(let i=0;i<count;i++){
      let q=p.map((v,k)=>v+delta[k]/count),depth=this.body(q);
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
    this.onGround=false;p=this.move(p,right.map((v,i)=>(scale*(v*side+flat[i]*fw)+(i===1?this.v:0))*dt));
    [this.x,this.y,this.z]=p;
  }
}
