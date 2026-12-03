import {FACE,ROT,CELL,modules,local,global,dot,cross,unit,unpack} from './sdf-lattice.js';
import {Quaternion,Vector3} from '../../assets/vendor/three/rotation-r179.js';
import {moduleDistance} from './sdf-shape.js';
import {basisFor,cameraFrame} from './sdf-pages.js';
const add=(a,b,k)=>a.map((v,i)=>v+b[i]*k),clamp=(v,l,h)=>Math.max(l,Math.min(v,h));
// Query adjacent cells as well: the nearest railing can be on the other side
// of an empty cell. Unknown pages are walls until their worker packet arrives.
export function clearance(pages,p,limit=.65){
  const lo=p.map(v=>Math.floor((v-limit)/CELL)),hi=p.map(v=>Math.floor((v+limit)/CELL));let d=limit;
  for(let z=lo[2];z<=hi[2];z++)for(let y=lo[1];y<=hi[1];y++)for(let x=lo[0];x<=hi[0];x++){
    const w=pages.word(x,y,z);if(w===0)continue;const q=[p[0]-(x+.5)*CELL,p[1]-(y+.5)*CELL,p[2]-(z+.5)*CELL];
    const bound=Math.max(...q.map(v=>Math.abs(v)-CELL/2));if(bound>=d)continue;
    if(w===undefined){d=Math.min(d,bound);continue;}
    const {id,rot}=unpack(w);d=Math.min(d,moduleDistance(id,...local(ROT[rot],q)));
  }return d;
}
function gravity(pages,p,prior){const cell=p.map(v=>Math.floor(v/CELL)),w=pages.word(...cell);if(!w)return prior;
  const {id,rot}=unpack(w),b=ROT[rot];if(id<36)return b[1];const q=local(b,p.map((v,i)=>v-(cell[i]+.5)*CELL));
  const [a,c]=modules[id].ports,n0=FACE[a[1]],n1=FACE[c[1]],d0=FACE[a[0]],d1=FACE[c[0]];
  const t=clamp(.5+(dot(q,d1)-dot(q,d0))*.205,0,1),theta=dot(n0,n1)<-.9?Math.PI:Math.PI/2;
  const toward=theta===Math.PI?cross(d1,n0):n1;
  return unit(global(b,n0.map((v,k)=>v*Math.cos(theta*t)+toward[k]*Math.sin(theta*t))));}
export class Traveller {
  constructor(pages,spawn){Object.assign(this,spawn,{pages,spawn:{...spawn},fly:false,v:0,onGround:false});this.up=[...spawn.up];this.frame=basisFor(this.up);}
  look(dx,dy){this.yaw=(this.yaw-dx)%(2*Math.PI);this.pitch=clamp(this.pitch-dy,-1.52,1.52);}
  stop(){this.v=0;}
  setFly(flag){if(!flag&&this.body([this.x,this.y,this.z],false)<-.015)return;this.fly=flag;this.stop();}
  body(p,fly=this.fly){const u=this.up,r=.245;if(fly)return clearance(this.pages,p)-r;
    // Overlapping sphere samples along the capsule's axis; step size below
    // its radius prevents a thin wall passing between probes during motion.
    const span=this.crouch?.87:1.48,n=Math.ceil(span/.185);let d=.4;
    for(let i=0;i<=n;i++)d=Math.min(d,clearance(this.pages,add(p,u,.08-span*i/n),r+.15)-r);return d;}
  move(p,delta){const n=Math.max(1,Math.ceil(Math.hypot(...delta)/.15));
    for(let i=0;i<n;i++){let q=add(p,delta,1/n),ok=true;
      for(let j=0;j<4;j++){const d=this.body(q);if(d>=-.0005)break;const normal=unit([0,1,2].map(k=>{const a=q.slice(),b=q.slice();a[k]+=.003;b[k]-=.003;return this.body(a)-this.body(b);}));
        if(dot(normal,normal)<.5){ok=false;break;}q=add(q,normal,.001-d);
        if(dot(normal,this.up)>.57){this.onGround=true;this.v=Math.max(0,this.v);}else if(dot(normal,this.up)<-.65)this.v=Math.min(0,this.v);
      }if(ok&&this.body(q)>-.012)p=q;
    }return p;}
  update(dt,a={}){dt=clamp(dt,0,.065);let p=[this.x,this.y,this.z];this.look((a.turn||0)*dt*2.35,-(a.tilt||0)*dt*1.9);
    const g=gravity(this.pages,p,this.up),angle=Math.acos(clamp(dot(g,this.up),-1,1));
    if(angle>.001){let axis=cross(this.up,g);axis=Math.hypot(...axis)<.01?this.frame[0]:unit(axis);const spinQ=new Quaternion().setFromAxisAngle(new Vector3(...axis),Math.min(angle,dt*3.1));
      const spin=v=>new Vector3(...v).applyQuaternion(spinQ).normalize().toArray();this.up=spin(this.up);this.frame=this.frame.map(spin);}
    const {right,flat}=cameraFrame(this), speed=this.fly?(a.run?25:11):a.crouch?2:a.run?7:4.3;
    const side=a.side||0,fw=a.forward||0,scale=speed/Math.max(1,Math.hypot(side,fw));
    if(this.fly)this.v=(a.vertical||0)*speed;else{if(a.jump&&!this.jumpHeld&&this.onGround)this.v=5.1;this.v=Math.max(-28,this.v-15*dt);}
    this.jumpHeld=a.jump;const was=this.crouch;this.crouch=!!a.crouch&&!this.fly;if(was!==this.crouch){const next=add(p,this.up,this.crouch?-.56:.56);if(this.body(next)>=-.01)p=next;else this.crouch=was;}
    this.onGround=false;p=this.move(p,right.map((v,i)=>(scale*(v*side+flat[i]*fw)+this.up[i]*this.v)*dt));[this.x,this.y,this.z]=p;
  }
}
