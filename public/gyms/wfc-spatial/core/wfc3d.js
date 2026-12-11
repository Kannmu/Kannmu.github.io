import { createRng, hash32 } from './rng.js';

// Order is also the public map contract: east, south, west, north, zenith, nadir.
export const UNIT = 5, FLOOR_H = 3.8;
export const SOCKETS = Object.freeze(['SOLID','OPEN','ARCH','COLONNADE','PARAPET','BRIDGE','SLAB','VOID','RAMP_UP','RAMP_DOWN','SKYLIGHT']);
const [S,O,A,C,P,B,D,V,U,N,K] = SOCKETS.map((_, i) => i);
const opposite = [2,3,0,1,5,4], mate = [S,O,A,C,P,B,D,V,N,U,K];
const DX = [1,0,-1,0,0,0], DZ = [0,1,0,-1,0,0], DY = [0,0,0,0,1,-1];
const rot = (s,d,r) => s[(d-r+4)%4];
const motifs = [[O,O,O,O],[A,O,A,O],[C,O,C,O],[C,C,C,C],[A,A,O,C],[A,A,A,A],[S,A,O,A],[S,S,O,A],[S,O,S,O],[S,A,A,C],[C,S,O,C],[S,S,A,S],[A,C,C,O]];
const mix = (a,b) => Math.imul(a ^ b, 0x45d9f3b) >>> 0;
const pass = s => [O,A,C,B].includes(s);
export function compatible(a,b) { return mate[SOCKETS.indexOf(a)] === SOCKETS.indexOf(b) && SOCKETS.includes(a); }

// A spatial brief, not a maze carved one storey at a time. It reserves continuous volumes,
// sight lines and landings; the wave still decides apertures, enclosure, roof and lightwells.
function brief(seed, complexity, cx, cz, unbounded) {
  const width=7+complexity, depth=width, floors=[0,2,3,3,4,4][complexity], area=width*depth;
  const originX=cx*width*UNIT, originZ=cz*depth*UNIT, rng=createRng(seed,cx,cz,'brief');
  const idx=(x,z,f) => x<0||x>=width||z<0||z>=depth||f<0||f>=floors ? -1 : (f*depth+z)*width+x;
  const cells=Array.from({length:area*floors},(_,i)=>{const x=i%width,z=Math.floor(i/width)%depth,f=Math.floor(i/area);return {i,x,z,f,id:`${cx*width+x},${f},${cz*depth+z}`,kind:'room',walkable:true,zone:'annex'};});
  const at=(x,z,f)=>cells[idx(x,z,f)], mid=Math.floor(width/2), mz=Math.floor(depth/2);
  const near=Array.from(cells,c=>DX.map((dx,d)=>idx(c.x+dx,c.z+DZ[d],c.f+DY[d])));
  // Keep the frame dimension shared by every chunk, not the footprint within it.
  const setback=()=>complexity>1&&rng.int(3)!==0?1:0;
  const x0=2+setback(), z0=2+setback(), x1=Math.max(x0+3,width-3-setback()), z1=Math.max(z0+3,depth-3-setback());
  const flipX=rng.int(2),flipZ=rng.int(2),hx=flipX?x0:x1,hz=flipZ?z0:z1,tx=flipX?x1:x0,tz=flipZ?z1:z0;
  const composition={home:[hx,hz],m1:[tx,tz],awayZ:Math.sign(hz-tz)};
  const bridgeLines=[],firstBridge=rng.int(2), liftAxis=rng.int(2)?'x':'z',liftPhase=rng.int(2), liftHand=rng.int(2)?1:-1;
  for(let f=0;f<floors;f++) {
    const axis=(f+firstBridge)%2?'x':'z';
    const line=axis==='x'?z0+1+rng.int(z1-z0-1):x0+1+rng.int(x1-x0-1);
    if(f) bridgeLines.push({f,axis,line});
    for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
      const c=at(x,z,f); c.zone='court';
      if(!f)c.kind='forum';
      else if((axis==='x'?z:x)===line){c.kind='skybridge';c.axis=axis;}
      else {c.kind='void';c.walkable=false;}
    }
    for(const c of cells.slice(f*area,(f+1)*area)) if(c.zone==='annex' && (c.x>=1&&c.x<=width-2&&c.z>=1&&c.z<=depth-2)){c.zone='gallery';c.kind='gallery';}
  }
  // Two independent inclined promenades per interface: a genuine cycle has two distinct
  // ascents/descent points. Stagger the next flight so there is never a slab across a ramp.
  // Reserved belvederes are actual walkable extensions of the gallery. The first
  // obelisk can be seen from below, but never reached by simply walking straight to it.
  const terrace=(x,z,f)=>Object.assign(at(x,z,f),{kind:'belvedere',walkable:true});
  terrace(tx,tz,1);
  const mx=hx,mz2=tz,mf=floors-1;terrace(mx,mz2,mf);composition.m2=[mx,mz2,mf];
  const ramps=[];
  for(let f=0;f<floors-1;f++)for(let lane=0;lane<2;lane++){
    const alongX=liftAxis==='x',dim=alongX?width:depth;
    const side=lane?(alongX?depth:width)-2:1, start=(f+liftPhase)%2===0?2:dim-4;
    const x=alongX?start:side,z=alongX?side:start,sign=(lane?1:-1)*(f%2?-1:1)*liftHand;
    const r={x,z,f,axis:liftAxis,sign,length:2,kind:'ramp',lowY:f*FLOOR_H,highY:(f+1)*FLOOR_H};ramps.push(r);
    for(let k=0;k<2;k++)for(let j=0;j<2;j++){
      const c=at(x+(alongX?k:0),z+(alongX?0:k),f+j);c.ramp=r;c.kind=j?'ramp_upper':'ramp_lower';
      c.walkable=(j===0)===(sign===1?k===0:k===1);
    }
  }
  // The depressed reading court is mirrored together with the entrance composition.
  const sign=Math.sign(tx-hx),sinkX=hx+sign,sinkZ=tz,basin=at(hx,tz,0),slope=at(sinkX,sinkZ,0);
  const sunken={x:sinkX,z:sinkZ,f:0,axis:'x',sign,length:1,kind:'sunken_ramp',lowY:-FLOOR_H/2,highY:0};
  slope.kind='sunken_ramp';slope.ramp=sunken;basin.kind='sunken';basin.openDir=sign>0?0:2;ramps.push(sunken);
  // A bridge terminates on FULL landings at both ends, never against a ramp balustrade.
  for(const entry of bridgeLines){
    const {f}=entry;for(const c of cells.slice(f*area,(f+1)*area))if(c.kind==='skybridge'){c.kind='void';c.walkable=false;delete c.axis;}
    for(const axis of [entry.axis,entry.axis==='x'?'z':'x']){
      const alongX=axis==='x',lo=alongX?z0:x0,hi=alongX?z1:x1;
      const lines=rng.shuffle(Array.from({length:hi-lo-1},(_,i)=>lo+i+1));
      const line=lines.find(k=>[alongX?at(x0-1,k,f):at(k,z0-1,f),alongX?at(x1+1,k,f):at(k,z1+1,f)].every(c=>!c.ramp));
      if(line===undefined)continue;
      Object.assign(entry,{axis,line});for(let k=alongX?x0:z0;k<=(alongX?x1:z1);k++)Object.assign(alongX?at(k,line,f):at(line,k,f),{kind:'skybridge',walkable:true,axis});break;
    }
  }
  // One shell owns each seam. Exterior portals are stable functions of edge orientation,
  // independent of generation order, including negative chunk coordinates.
  function seam(c,d){return unbounded&&c.f===0&&(d%2===0?c.z===mz:c.x===mid);}
  function horizontal(c,b,d){
    if(!b)return [seam(c,d)?O:(c.zone==='court'?P:S)];
    const order=[[c,d],[b,opposite[d]]];
    const priority=a=>a.kind==='sunken'?0:a.kind==='sunken_ramp'?1:a.ramp?2:3;
    order.sort(([a],[b])=>priority(a)-priority(b)||a.i-b.i);
    for(const [a,dir] of order) {
      if(a.kind==='sunken')return [dir===a.openDir?O:P];
      if(a.kind==='sunken_ramp')return [dir%2===0?O:P];
      if(a.ramp){
        if((a===c?b:c).ramp===a.ramp)return [O];
        const offset=a.ramp.axis==='x'?0:1;
        if(dir%2!==offset)return [P];
        const highEnd=dir===offset+(a.ramp.sign===1?0:2);
        return [(a.kind==='ramp_upper')===highEnd?O:P];
      }
    }
    if(c.kind==='void'&&b.kind==='void')return [O];
    if(c.kind==='skybridge'||b.kind==='skybridge'){
      const a=c.kind==='skybridge'?c:b;
      return [(d%2===0)===(a.axis==='x')?B:P];
    }
    if(c.kind==='void'||b.kind==='void')return [P];
    if(c.zone==='court'&&b.zone==='court')return [O];
    if(c.zone==='court'||b.zone==='court')return [O,C];
    if(c.zone==='gallery'&&b.zone==='gallery')return [O,C,A];
    // Exterior rooms open toward the gallery; corners retain a guaranteed escape.
    const alongOuter=(d%2===0?(c.z===0||c.z===depth-1):(c.x===0||c.x===width-1));
    const corner=t=>(t.x===0||t.x===width-1)&&(t.z===0||t.z===depth-1);
    return alongOuter&&!corner(c)&&!corner(b)?[A,O,C,S]:[O,A,C];
  }
  function vertical(lower,upper){
    if(!lower)return [D]; if(!upper)return lower.zone==='court'?[K]:(unbounded&&(lower.x===0||lower.z===0||lower.x===width-1||lower.z===depth-1)?[D]:[D,K]);
    if(lower.ramp&&lower.ramp===upper.ramp)return [U];
    if(upper.kind==='belvedere')return [D];
    if(upper.zone==='court')return [V];
    // The wave can open offset clerestories right through neighbouring floor constraints.
    if(upper.zone==='annex'&&!upper.ramp&&!lower.ramp&&(upper.x+upper.z)%3===1)return [D,V];
    return [D];
  }
  const choices=cells.map(c=>near[c.i].map((j,d)=>d<4?horizontal(c,cells[j],d):d===4?vertical(c,cells[j]):vertical(cells[j],c).map(v=>mate[v])));
  // Protect access to annexes bordering a stair shaft. Start with the already cyclic
  // SIX-direction circulation network; only connect components lacking ANY way out.
  const parent=cells.map(c=>c.i),root=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
  const join=(i,j)=>{const a=root(i),b=root(j);if(a===b)return false;parent[a]=b;return true;};
  const candidates=[];
  for(const c of cells)if(c.walkable)for(let d=0;d<2;d++){
    const j=near[c.i][d],b=cells[j],opt=choices[c.i][d];if(!b?.walkable)continue;
    if(opt.every(pass))join(c.i,j);else if(opt.some(pass))candidates.push([c.i,j,d]);
  }
  for(const r of ramps.filter(r=>r.kind==='ramp'))join(...risePair(r,width,depth));
  for(const [i,j,d] of rng.shuffle(candidates))if(join(i,j)){
    choices[i][d]=choices[i][d].filter(pass);choices[j][opposite[d]]=choices[i][d];
  }
  return {seed,complexity,chunkX:cx,chunkZ:cz,unbounded,width,depth,floors,unit:UNIT,floorHeight:FLOOR_H,originX,originZ,cells,ramps,composition,bridgeLines,court:{x0,x1,z0,z1},near,choices};
}
function risePair(r,width,depth){const ax=r.axis==='x',idx=(k,f)=>(f*depth+r.z+(ax?0:k))*width+r.x+(ax?k:0);return [idx(r.sign<0?1:0,r.f),idx(r.sign>0?1:0,r.f+1)];}

// Compact, cell-local dictionaries of physically producible rotated modules. Mandatory
// macro interfaces project the same rotated prototype onto adjoining reserved volumes.
function library(choices) {
  const patterns=[], seen=new Set();
  function add(faces,r){const key=faces.join(',');if(!seen.has(key)){seen.add(key);patterns.push({faces,r});}}
  const vertical=[];for(const top of choices[4])for(const bottom of choices[5])vertical.push([top,bottom]);
  for(let m=0;m<motifs.length;m++)for(let r=0;r<4;r++){
    const side=choices.slice(0,4).map((allowed,d)=>{const a=rot(motifs[m],d,r);return allowed.includes(a)?a:allowed[0];});
    for(const [t,b] of vertical)add([...side,t,b],r);
  }
  return patterns;
}
function solve(w, rng){
  const catalog=new Map(), types=w.choices.map(ch=>{const key=ch.map(row=>row.join('.')).join('/');if(!catalog.has(key))catalog.set(key,library(ch));return catalog.get(key);});
  const wave=types.map(list=>list.map((_,i)=>i)), trail=[], frames=[];
  const priority=w.cells.map(()=>rng.next()); let revisions=0,backtracks=0,collapses=0,verticalRevisions=0;
  function restrict(i,next,record){if(record)trail.push([i,wave[i]]);wave[i]=next;}
  function propagate(initial,record){
    const queue=[...initial], queued=new Uint8Array(wave.length);for(const i of queue)queued[i]=1;
    for(let head=0;head<queue.length;head++){
      const i=queue[head];queued[i]=0;const sideMasks=[0,0,0,0,0,0];
      for(const k of wave[i]){const fs=types[i][k].faces;for(let d=0;d<6;d++)sideMasks[d]|=1<<mate[fs[d]];}
      for(let d=0;d<6;d++){
        const j=w.near[i][d];if(j<0)continue;const mask=sideMasks[d],q=opposite[d],list=wave[j];
        if(!list.some(k=>!(mask & 1<<types[j][k].faces[q])))continue;
        const keep=list.filter(k=>mask & 1<<types[j][k].faces[q]);restrict(j,keep,record);revisions++;if(d>=4)verticalRevisions++;
        if(!keep.length)return false;if(!queued[j]){queue.push(j);queued[j]=1;}
      }
    }return true;
  }
  if(!propagate(w.cells.map(c=>c.i),false))return null;
  for(;;){
    let best=-1,n=Infinity,tie=2; // Equal-weight Shannon entropy is log(|domain|).
    for(let i=0;i<wave.length;i++){const l=wave[i].length;if(l>1&&(l<n||l===n&&priority[i]<tie)){best=i;n=l;tie=priority[i];}}
    if(best<0)break;
    frames.push({i:best,mark:trail.length,options:rng.shuffle(wave[best])});collapses++;
    let ok=false;
    while(frames.length){const frame=frames.at(-1);while(trail.length>frame.mark){const [i,old]=trail.pop();wave[i]=old;}
      if(!frame.options.length){frames.pop();if(++backtracks>12000)return null;continue;}
      restrict(frame.i,[frame.options.pop()],true);if(propagate([frame.i],true)){ok=true;break;}backtracks++;
    }if(!ok)return null;
  }
  w.cells.forEach((c,i)=>{const {faces,r}=types[i][wave[i][0]];c.sockets=faces.map(v=>SOCKETS[v]);c.rotation=r*90;
    if(c.kind==='room')c.kind=c.sockets[5]==='VOID'?'lightwell':faces.slice(0,4).includes(C)?'colonnade':faces.slice(0,4).includes(S)?'chamber':'hall';});
  return {collapses,revisions,verticalRevisions,backtracks,librarySize:[...catalog.values()].reduce((s,a)=>s+a.length,0)};
}
function topology(w){
  const edges=[],neighbors=w.cells.map(()=>[]);let verticalTransitions=0;
  function link(i,j){if(i<0||j<0||i===j||neighbors[i].includes(j))return;edges.push([i,j]);neighbors[i].push(j);neighbors[j].push(i);}
  for(const c of w.cells)if(c.walkable){for(let d=0;d<2;d++){const j=w.near[c.i][d],b=w.cells[j];if(b?.walkable&&pass(SOCKETS.indexOf(c.sockets[d])))link(c.i,j);}}
  for(const r of w.ramps.filter(r=>r.kind==='ramp')){
    link(...risePair(r,w.width,w.depth));verticalTransitions++;
  }
  const first=w.cells.find(c=>c.walkable),queue=[first.i],seen=new Set(queue);
  for(let k=0;k<queue.length;k++)for(const j of neighbors[queue[k]])if(!seen.has(j)){seen.add(j);queue.push(j);}
  const count=w.cells.filter(c=>c.walkable).length;
  return {edges,stats:{walkCells:count,connected:seen.size,connectedRatio:seen.size/count,loops:edges.length-count+1,verticalTransitions,verticalLoops:verticalTransitions-(w.floors-1)}};
}
export function generateWorld(config={},chunkX=0,chunkZ=0){
  if(!Number.isSafeInteger(chunkX)||!Number.isSafeInteger(chunkZ))throw new TypeError('Integer chunk coordinates required');
  const seed=String(config.seed??'42'), complexity=config.complexity??2;
  if(!Number.isInteger(complexity)||complexity<1||complexity>5)throw new RangeError('complexity must be 1..5');
  const phase=config.generationAttempt??0;
  if(!Number.isInteger(phase)||phase<0||phase>4)throw new RangeError('generationAttempt must be 0..4');
  for(let attempt=0;attempt<4;attempt++){
    // Last resort is a validated circulation brief for this complexity/extent, not
    // another lottery. Construct it locally and translate the finished assembly. All
    // ten terminal forms are exercised against the physical goal regions in regression.
    const safe=phase===4||attempt===3, planSeed=safe?'42':phase||attempt?`${seed}|retry:${phase}:${attempt}`:seed;
    const cx=safe?0:chunkX,cz=safe?0:chunkZ;
    const w=brief(planSeed,complexity,cx,cz,!!config.unbounded),stats=solve(w,createRng(planSeed,cx,cz,0,'wave'));
    if(!stats)continue;const graph=topology(w);if(graph.stats.connectedRatio!==1||graph.stats.verticalLoops<1)continue;
    w.seed=seed;w.chunkX=chunkX;w.chunkZ=chunkZ;w.originX=chunkX*w.width*UNIT;w.originZ=chunkZ*w.depth*UNIT;
    if(safe)for(const c of w.cells)c.id=`${chunkX*w.width+c.x},${c.f},${chunkZ*w.depth+c.z}`;
    w.edges=graph.edges;w.stats={...stats,...graph.stats,attempts:attempt+1,generationAttempt:phase,safetyBrief:safe};w.signature=w.cells.reduce((h,c)=>c.sockets.reduce((v,s)=>mix(v,SOCKETS.indexOf(s)),h),hash32(seed,chunkX,chunkZ)).toString(16);
    delete w.near;delete w.choices;return w;
  }throw new Error('Invalid canonical circulation brief');
}
