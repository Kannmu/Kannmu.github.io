import {ATRIUM,FACE,CELL,FLOOR,horizontal,stateOf,fieldAt,waves,hash,isWalkPort} from './sdf-lattice.js';
import { walkComponents, cellCoordinates as coords } from './sdf-world-routes.js';
import { assembleRows } from './sdf-assembly.js';
const key=p=>p.join(',');
export const pageSlot=p=>{const a=p.map(v=>(v%7+7)%7);return a[0]+7*a[1]+49*a[2];};
const indexOf=(x,y,z)=>(x&7)+8*(y&7)+64*(z&7);
const pageOf=cell=>cell.map(v=>Math.floor(v/8));
const adjacent=(p,f)=>p.map((v,k)=>v+FACE[f][k]);

// Dispatch sends complete faces in FACE order; within each face, the last
// cyclic axis varies fastest. Position uses world cells, including negatives.
function borderOffset(position,face,borders){
  if(!borders?.faces[face])return -1;
  const axis=face>>1,local=position.map(v=>v&7);
  if(local[axis]!==((face&1)?0:7))return -1;
  let offset=8*local[(axis+1)%3]+local[(axis+2)%3];
  for(let f=0;f<face;f++)offset+=borders.faces[f];
  return offset;
}

export function entryOnPage(chunk,page,field,seed,well=false){
  let best=null,highest=-Infinity;
  for(const component of walkComponents(chunk)){
    const {cells,stairs,forks}=component;
    if(stairs<1||forks<2||cells.length<24)continue;
    for(const j of cells){
      const state=stateOf(chunk[j]);
      const isRing=state.ports[3]===ATRIUM;
      if(well?!isRing:!(state.family==='bridge'||state.family==='porch'))continue;
      const degree=state.ports.filter(isWalkPort).length;
      if(degree<2)continue;
      const cell=coords(j).map((v,k)=>v+page[k]*8);
      for(const f of horizontal){
        const face=FACE[f];
        if(well){
          if(!isWalkPort(state.ports[f],f))continue;
          const score=Math.log(cells.length)+.9*(state.ports[2]===ATRIUM)+.05*stairs+(hash(j,f,6,seed)&255)/3000;
          if(score<=highest)continue;
          highest=score;
          // Stand on the upper ring deck and look inward across its guard.
          best={x:(cell[0]+.5)*CELL+face[0]*2.34,y:(cell[1]+.5)*CELL+FLOOR+1.647,
            z:(cell[2]+.5)*CELL+face[2]*2.34,yaw:Math.atan2(face[0],face[2]),pitch:-.32};
          continue;
        }
        const dx=face[0]+.37*face[2],dz=face[2]-.37*face[0];
        let score=0;
        for(const depth of [1,2,4,8,15,24]){
          for(const spread of [-.38,0,.38]){
            const tx=Math.round(cell[0]+depth*(dx+spread*dz));
            const tz=Math.round(cell[2]+depth*(dz-spread*dx));
            const ty=Math.round(cell[1]-.19*depth);
            const solid=fieldAt(field,tx,ty,tz).density;
            score+=(solid<0?1:-1)*Math.min(1.6,3/depth)-.4*solid;
          }
        }
        // A deep view also needs negative space below the observer.
        for(const depth of [1,2,4])score+=fieldAt(field,cell[0]+dx*depth,cell[1]-depth,cell[2]+dz*depth).density<0?.65:-.65;
        score+=.10*degree+(hash(j,f,9,seed)&255)/3000;
        if(score<=highest)continue;
        highest=score;
        best={x:(cell[0]+.5)*CELL,y:(cell[1]+.5)*CELL+FLOOR+1.647,z:(cell[2]+.5)*CELL,yaw:Math.atan2(-dx,-dz),pitch:-.105};
      }
    }
  }
  return best;
}
export class Pages {
  #observations=new WeakMap();
  #counts={completed:0,discarded:0,evicted:0,canceled:0,failed:0};

  constructor(seed,onPage,onWake,onError){
    Object.assign(this,{seed,onPage,onWake,onError});this.pending=[];this.jobs=new Map();this.cache=new Map();
    this.workers=Array.from({length:Math.min(4,Math.max(1,(navigator.hardwareConcurrency||4)-1))},()=>{
      const worker=new Worker(new URL('./sdf-sector.worker.js',import.meta.url),{type:'module'});
      worker.onmessage=({data})=>{
        worker.busy=false;const job=this.jobs.get(data.id);
        if(!job||this.closed)return;
        this.jobs.delete(data.id);
        if(data.error){
          this.#counts.failed++;
          const error=Error(data.error);job.reject(error);this.dispose(error);onError(error);return;
        }
        if(!this.center||this.inRange(data.p)){
          this.#counts.completed++;
          this.#observations.set(data.chunk,{
            solveMs:data.solveMs,roundTripMs:performance.now()-job.startedAt,
            borders:job.borders,...data.observation,
          });
          this.accept(data.p,data.chunk);
        }else this.#counts.discarded++;
        job.resolve(data.chunk);this.pump();onWake();
      };
      worker.onerror=e=>{
        if(this.closed)return;
        this.#counts.failed++;
        const error=Error(e.message||'World worker stopped');this.dispose(error);onError(error);
      };
      return worker;
    });
  }
  inRange(p){return p.every((v,i)=>Math.abs(v-this.center[i])<=3);}
  accept(p,chunk){
    this.cache.set(key(p),chunk);
    chunk.assembly=assembleRows(chunk);
    this.onPage(p,chunk);
  }
  get(p){
    const id=key(p);if(this.cache.has(id))return Promise.resolve(this.cache.get(id));
    if(this.jobs.has(id))return this.jobs.get(id).promise;
        const job={p,id,...Promise.withResolvers()};
    this.jobs.set(id,job);this.pending.push(job);this.pump();return job.promise;
  }
  pump(){
    if(this.paused||this.closed)return;
    for(const worker of this.workers){
      if(worker.busy)continue;
      const job=this.pending.shift();if(!job)break;
      const borders=[],faces=Array(6).fill(0);
      for(let f=0;f<6;f++){
        const axis=f>>1,step=FACE[f][axis];
        const neighbor=this.cache.get(key(adjacent(job.p,f)));if(!neighbor)continue;
        faces[f]=64;
        for(let u=0;u<8;u++)for(let v=0;v<8;v++){
          const q=[0,0,0];q[axis]=step>0?7:0;q[(axis+1)%3]=u;q[(axis+2)%3]=v;
          const i=indexOf(...q);q[axis]=7-q[axis];borders.push([i,f,neighbor[indexOf(...q)]]);
        }
      }
      job.borders={total:borders.length,faces};job.borderRows=borders;
      worker.busy=true;job.startedAt=performance.now();worker.postMessage({seed:this.seed,p:job.p,id:job.id,borders});
    }
  }
  #evict(id){if(this.cache.delete(id))this.#counts.evicted++;}
  focus(pos){
    const c=pos.map(v=>Math.floor(v/48));if(this.center&&key(c)===key(this.center))return;
    this.center=c;
    for(const id of this.cache.keys())if(!this.inRange(id.split(',').map(Number)))this.#evict(id);
    this.pending=this.pending.filter(j=>{
      if(this.inRange(j.p))return true;
      this.#counts.canceled++;this.jobs.delete(j.id);j.resolve(null);return false;
    });
    const queue=[];
    for(let z=-3;z<=3;z++)for(let y=-3;y<=3;y++)for(let x=-3;x<=3;x++)queue.push([x+c[0],y+c[1],z+c[2]]);
    const rank=p=>Math.max(...p.map((v,i)=>Math.abs(v-c[i])))*16+Math.hypot(...p.map((v,i)=>v-c[i]));
    queue.sort((a,b)=>rank(a)-rank(b));for(const p of queue)this.get(p).catch(()=>{});
  }
  word(x,y,z){return this.cache.get(`${x>>3},${y>>3},${z>>3}`)?.[indexOf(x,y,z)];}
  geometry(x,y,z){return this.cache.get(`${x>>3},${y>>3},${z>>3}`)?.assembly?.[2*indexOf(x,y,z)];}
  #state(id){
    if(this.cache.has(id))return 'resident';
    const job=this.jobs.get(id);
    return !job?'unavailable':job.startedAt===undefined?'queued':'working';
  }
  #debugCell(position){
    const id=key(pageOf(position)),chunk=this.cache.get(id),i=indexOf(...position);
    const observation=chunk&&this.#observations.get(chunk),job=this.jobs.get(id);
    const word=chunk?.[i]??null,state=word===null?null:stateOf(word);
    const neighbors=FACE.map((_,face)=>{
      const p=adjacent(position,face),other=this.cache.get(key(pageOf(p))),j=indexOf(...p);
      const otherWord=other?.[j]??null,otherState=otherWord===null?null:stateOf(otherWord);
      const port=state?.ports[face]??null,oppositePort=otherState?.ports[face^1]??null;
      const offset=borderOffset(position,face,observation?.borders??job?.borders);
      const input=job?.borderRows?.[offset];
      const borderSocket=observation?.borderSockets?.[offset]??(input?stateOf(input[2]).ports[face^1]:null);
      const expected=observation?.expectedSockets?.[i*FACE.length+face];
      const expectedSocket=expected===255?null:expected??null;
      return {face,position:p,word:otherWord,geometry:other?.assembly?.[2*j]??null,family:otherState?.family??null,
        port,oppositePort,status:port===null||oppositePort===null?'unavailable':port===oppositePort?'match':'mismatch',borderSocket,expectedSocket};
    });
    return {position:[...position],word,geometry:chunk?.assembly?.[2*i]??null,family:state?.family??null,
      ports:state?.ports.slice()??null,neighbors};
  }
  /**
   * Detached, read-only-in-effect diagnostics (no requests or generation).
   * Pages use page coordinates; position/neighbor inputs use integer world cells.
   * The 7x7 slice is at center Y, increasing X first, then Z. Null means missing
   * data; 0 is a real void word or closed socket, not an unavailable cell.
   * All stream counters are totals for this Pages lifetime: accepted results,
   * out-of-range results, cache evictions and queued focus cancellations. Failed
   * counts terminal worker errors; shutdown itself is not a streaming event.
   * Times are elapsed milliseconds: solveMs around solveChunk in the worker;
   * roundTripMs from dispatch to receipt on the main thread (before packet preparation).
   * Expected sockets are generated from world coordinates. Observed border
   * sockets record the resident neighbor used for an assertion at dispatch.
   */
  debugSnapshot(position=null){
    if(position!==null&&(!Array.isArray(position)||position.length!==3||![...position].every(Number.isSafeInteger))){
      throw new TypeError('Expected three integer world cell coordinates');
    }
    const center=this.center?.slice()??null,selected=position?pageOf(position):center;
    const queued=this.pending.length;
    const stream={center,resident:this.cache.size,queued,working:this.jobs.size-queued,
      workers:this.closed?0:this.workers.length,...this.#counts};
    let page=null;
    if(selected){
      const id=key(selected),chunk=this.cache.get(id),observation=chunk&&this.#observations.get(chunk),job=this.jobs.get(id);
      page={position:selected.slice(),state:this.#state(id),solveMs:observation?.solveMs??null,
        roundTripMs:observation?.roundTripMs??null,...structuredClone({borders:observation?.borders??job?.borders??null,
          wfc:observation?.wfc??null})};
    }
    const origin=center?[center[0]-3,center[1],center[2]-3]:null,cells=[];
    if(origin)for(let z=0;z<7;z++)for(let x=0;x<7;x++)cells.push(this.#state(`${origin[0]+x},${origin[1]},${origin[2]+z}`));
    return {stream,page,slice:{origin,side:7,cells},cell:position?this.#debugCell(position):null};
  }
  async entry(well){
    const field=waves(this.seed),candidates=[];
    for(let z=-2;z<=2;z++)for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++){
      const p=[x,y,z],c=p.map(v=>v*8+4),d=fieldAt(field,...c).density;
      candidates.push({p,score:Math.abs(d-(well?.30:.18))+Math.hypot(x,y,z)*(well?.018:.035)});
    }
    candidates.sort((a,b)=>a.score-b.score);
    for(const {p} of candidates){
      const spawn=entryOnPage(await this.get(p),p,field,this.seed,well);
      if(spawn){this.focus([spawn.x,spawn.y,spawn.z]);return spawn;}
      this.#evict(key(p));
    }
    throw Error('No connected entrance with stairs found');
  }
  dispose(err=Error('World closed')){this.closed=true;for(const w of this.workers)w.terminate();for(const j of this.jobs.values())j.reject(err);this.jobs.clear();this.cache.clear();this.pending=[];}
}
export function cameraFrame({yaw,pitch}){
  const c=Math.cos(yaw),s=Math.sin(yaw),t=Math.cos(pitch),u=Math.sin(pitch);
  return {right:[c,0,-s],flat:[-s,0,-c],forward:[-s*t,u,-c*t],top:[s*u,t,c*u]};
}
