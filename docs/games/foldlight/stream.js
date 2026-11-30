import { WIDTH, coord, makeSurface, applyEdits } from './land.js';

export class Stream {
  constructor(seed, land, view, onError) {
    Object.assign(this,{seed,land,view,onError});
    this.wanted=new Map(); this.busy=new Set(); this.ready=[]; this.pool=[];
    this.version=0; this.fallback=false; this.dead=false;
    const count=matchMedia('(pointer:coarse)').matches ? 1 : Math.min(2, Math.max(1,(navigator.hardwareConcurrency || 4)-1));
    try {
      for (let i=0;i<count;i++) {
        const worker=new Worker(new URL('./stone.worker.js',import.meta.url),{type:'module'});
        const slot={worker,job:null}; this.pool.push(slot);
        worker.onmessage=({data})=>this.receive(slot,data);
        worker.onerror=e=>{e.preventDefault();this.useFallback();};
      }
    } catch { this.useFallback(); }
  }
  useFallback() {
    for (const s of this.pool) { s.worker.terminate(); if (s.job) this.busy.delete(s.job.key); }
    this.pool=[]; this.fallback=true;
  }
  focus(x,z,radius=2) {
    const cx=Math.floor(x/WIDTH),cz=Math.floor(z/WIDTH), next=`${cx},${cz},${radius}`;
    if (this.center===next) return;
    this.center=next;
    const jobs=[];
    for(let dz=-radius;dz<=radius;dz++) for(let dx=-radius;dx<=radius;dx++) jobs.push({key:coord(cx+dx,cz+dz),cx:cx+dx,cz:cz+dz,d:dx*dx+dz*dz});
    this.wanted=new Map(jobs.sort((a,b)=>a.d-b.d).map(j=>[j.key,j]));
    for(const [key,chunk] of this.land.chunks) if(!this.wanted.has(key)) {
      this.view.drop(chunk); this.land.chunks.delete(key);
    }
  }
  receive(slot,data) {
    if (this.dead || !slot.job) return;
    const job=slot.job; slot.job=null;
    if(data.error) { this.onError(new Error(data.error)); return; }
    this.ready.push({job,data});
  }
  pump() {
    if(this.dead || (!this.ready.length && this.land.chunks.size===this.wanted.size))return;
    // Commit whole, batched chunks under a small per-frame deadline. Workers
    // never schedule more work on their own while the game is paused.
    const until=performance.now()+2.5;
    while(this.ready.length && performance.now()<until) {
      const {job,data}=this.ready.shift(); this.busy.delete(job.key);
      if(!this.wanted.has(job.key)) continue;
      if(job.version!==this.version) {
        data.masks=applyEdits(data.base,data.cx,data.cz,this.land.edits);
        Object.assign(data,makeSurface(data.masks));
      }
      const chunk={cx:data.cx,cz:data.cz,masks:data.masks};
      this.land.chunks.set(job.key,chunk);this.view.install(chunk,data);
    }
    const take=()=>{
      for(const [key,j] of this.wanted) if(!this.land.chunks.has(key)&&!this.busy.has(key)) {
        this.busy.add(key);return {...j,version:this.version};
      }
    };
    const request=j=>({seed:this.seed,cx:j.cx,cz:j.cz,edits:[...this.land.edits]});
    for(const s of this.pool) if(!s.job) {
      const j=take(); if(!j) break;
      s.job=j; s.worker.postMessage(request(j));
    }
    if(this.fallback && !this.localBusy) {
      const j=take(); if(!j) return;
      this.localBusy=true;
      import('./generator.js').then(({generate})=>{
        if(!this.dead) this.receive({job:j},generate(request(j)));
      }).catch(this.onError).finally(()=>{this.localBusy=false;});
    }
  }
  dispose() { this.dead=true; this.pool.forEach(s=>s.worker.terminate()); this.ready.length=0; }
}
