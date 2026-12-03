import {FACE,ROT,CELL,modules,global,dot,cross,unit,unpack,hash} from './sdf-lattice.js';
const key=p=>p.join(',');
export const pageSlot=p=>{const a=p.map(v=>(v%7+7)%7);return a[0]+7*a[1]+49*a[2];};
export class Pages {
  constructor(seed,onPage,onWake,onError){Object.assign(this,{seed,onPage,onWake,onError});this.pending=[];this.jobs=new Map();this.cache=new Map();this.workers=Array.from({length:Math.min(4,Math.max(1,(navigator.hardwareConcurrency||4)-1))},()=>{
    const w=new Worker(new URL('./sdf-sector.worker.js',import.meta.url),{type:'module'});w.onmessage=({data})=>{w.busy=false;const job=this.jobs.get(data.id);if(!job||this.closed)return;
      this.jobs.delete(data.id);if(data.error){job.reject(Error(data.error));this.onError(Error(data.error));return;}
      if(!this.center||this.inRange(data.p)){this.cache.set(data.id,data.chunk);this.onPage(data.p,data.chunk);}
      job.resolve(data.chunk);this.pump();this.onWake();};w.onerror=e=>{const err=Error(e.message||'World worker stopped');this.dispose(err);onError(err);};return w;});}
  inRange(p){return p.every((v,i)=>Math.abs(v-this.center[i])<=3);}
  get(p){const id=key(p);if(this.cache.has(id))return Promise.resolve(this.cache.get(id));if(this.jobs.has(id))return this.jobs.get(id).promise;
    let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});const job={p,id,resolve,reject,promise};this.jobs.set(id,job);this.pending.push(job);this.pump();return promise;}
  pump(){if(this.paused||this.closed)return;for(const w of this.workers){if(w.busy)continue;const job=this.pending.shift();if(!job)break;w.busy=true;w.postMessage({seed:this.seed,p:job.p,id:job.id});}}
  focus(pos){const c=pos.map(v=>Math.floor(v/48));if(this.center&&key(c)===key(this.center))return;this.center=c;
    for(const id of this.cache.keys())if(!this.inRange(id.split(',').map(Number)))this.cache.delete(id);
    this.pending=this.pending.filter(j=>{if(this.inRange(j.p))return true;this.jobs.delete(j.id);j.resolve(null);return false;});
    const queue=[];for(let z=-3;z<=3;z++)for(let y=-3;y<=3;y++)for(let x=-3;x<=3;x++)queue.push([x+c[0],y+c[1],z+c[2]]);
    const colour=p=>(p[0]&1)+2*(p[1]&1)+4*(p[2]&1);const rank=p=>Math.max(...p.map((v,i)=>Math.abs(v-c[i])))*16+colour(p);
    queue.sort((a,b)=>rank(a)-rank(b));for(const p of queue)this.get(p).catch(()=>{});
  }
  word(x,y,z){const chunk=this.cache.get(`${x>>3},${y>>3},${z>>3}`);return chunk?.[(x&7)+8*(y&7)+64*(z&7)];}
  async entry(well){const {waves,fieldAt}=await import('./sdf-lattice.js');const field=waves(this.seed);
    // Choose the observation point, never alter the world to suit the entrance.
    const candidates=[];for(let bz=-2;bz<=2;bz++)for(let by=-2;by<=2;by++)for(let bx=-2;bx<=2;bx++){
      const p=[bx,by,bz],c=p.map(v=>8*v+4),here=fieldAt(field,...c);let grade=-10;
      for(let f=0;f<6;f++){if((f>>1)===(here.up>>1))continue;const d=FACE[f];const ahead=t=>fieldAt(field,...c.map((v,k)=>v+d[k]*t)).density;
        grade=Math.max(grade,.75*Math.min(.55,ahead(-5))-.6*ahead(4)-1.4*ahead(10)-ahead(17)+.25*ahead(32)-.25*Math.abs(here.density-.21));}
      candidates.push({p,grade:grade-.012*Math.hypot(...p)});
    }candidates.sort((a,b)=>b.grade-a.grade);
    if(!well)candidates.unshift({p:[0,0,0]});
    for(let j=0;j<candidates.length;j++){const p=candidates[j].p;const a=await this.get(p);let best,score=-Infinity;
    for(let i=0;i<512;i++){const {id,rot}=unpack(a[i]);if(!id||id>=36)continue;const b=ROT[rot],cell=[(i&7)+8*p[0],((i>>3)&7)+8*p[1],(i>>6)+8*p[2]], up=b[1];
      for(const [f] of modules[id].ports){const forward=global(b,FACE[f]),next=cell.map((v,k)=>v+forward[k]);const frame=basisFor(up),heading=unit(forward.map((v,k)=>v+(well?.88:.51)*cross(forward,up)[k]));
        const outlook=[3,7,13,22].reduce((v,t)=>v+fieldAt(field,...cell.map((c,k)=>c+heading[k]*t)).density,0);
        const s=(this.word(...next)>0?1:0)+modules[id].ports.length*.09+((id<=5||id>=11&&id<=15)?1.7:0)-1.9*outlook+(hash(i,f,9,this.seed)&255)/768;
        if(s<=score)continue;score=s;const centre=cell.map((v,k)=>(v+.5)*CELL+up[k]*.13);
        best={x:centre[0],y:centre[1],z:centre[2],up:[...up],yaw:Math.atan2(-dot(heading,frame[0]),dot(heading,frame[1])),pitch:well?-.21:.015};}
    }if(best){this.focus([best.x,best.y,best.z]);return best;}this.cache.delete(key(p));}throw Error('No open landing found');}
  dispose(err=Error('World closed')){this.closed=true;for(const w of this.workers)w.terminate();for(const j of this.jobs.values())j.reject(err);this.jobs.clear();this.cache.clear();this.pending=[];}
}
export function basisFor(up){const r=Math.abs(up[2])<.9?unit(cross(up,[0,0,1])):unit(cross(up,[0,1,0]));return [r,cross(up,r)];}
export function cameraFrame(p){const up=p.up||[0,1,0], [a,b]=p.frame||basisFor(up),c=Math.cos(p.yaw),s=Math.sin(p.yaw),t=Math.cos(p.pitch),u=Math.sin(p.pitch);
 const right=a.map((v,i)=>v*c+b[i]*s),flat=b.map((v,i)=>v*c-a[i]*s),forward=flat.map((v,i)=>v*t+up[i]*u);return {right,forward,top:cross(right,forward),flat};}
