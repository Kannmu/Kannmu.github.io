import { WIDTH,bandAt } from './legacy/grid.js';
import { hashAt,randomFrom,seedHash } from './legacy/world-grid.js';
import { castleFieldAt } from './castle-field.js';
import { packedSectors } from './macro-sector-atlas.js';
import { DIRECTIONS,OPPOSITE,SHAPES,constructParts,macroFrame,makeComposite,worldSize } from './macro-buildings.js';

export const MACRO_SIZE=4, MACRO_WIDTH=32, MACRO_HEIGHT=32;
export const MACRO_TYPES=Object.freeze([...new Set(SHAPES.map(s=>s.type))]);
// A solve sector contains 4^3 macrotiles, not 4^3 entire near districts.
export const SECTOR_SIZE=4;
const N=SECTOR_SIZE, COUNT=N**3, axis=[2,0,2,0,1,1], positive=[false,true,true,false,true,false];
const rootOf=seed=>typeof seed==='number'?seed>>>0:seedHash(seed);
const hash3=(seed,x,y,z,salt)=>hashAt(hashAt(seed,x,y,salt),z,0,salt^0xb7e15163);
const ix=(x,y,z)=>x+N*(z+N*y);
const cells=Array.from({length:COUNT},(_,i)=>[i%N,Math.floor(i/(N*N)),Math.floor(i/N)%N]);
const adjacent=cells.map(c=>DIRECTIONS.map(delta=>{
  const n=c.map((v,k)=>v+delta[k]);return n.every(v=>v>=0&&v<N)?ix(...n):-1;
}));
function remember(map,key,value,limit) {
  if(map.size>=limit) map.delete(map.keys().next().value);
  map.set(key,value);return value;
}
const plates=new Map(), sectors=new Map(), geometry=new WeakMap();
function gravityPlate(seed,sx,sy,sz) {
  // One equality-constrained orientation variable shared by every tile on a
  // plate. Tangential joints admit separate gravity transition sockets.
  const x=Math.floor(sx/2),y=Math.floor(sy/2),z=Math.floor(sz/2),key=`${seed}:${x},${y},${z}`;
  // The starting palace is a navigable, upright plate. Its atrium landmark
  // below remains a domain of legal placements, not a pre-drawn set of rooms.
  if(x===0 && y===0 && z===0) return 4;
  if(plates.has(key)) return plates.get(key);
  const f=castleFieldAt(seed,(x+.5)*256,(y+.5)*256,(z+.5)*256);
  const weights=DIRECTIONS.map(n=>Math.exp(2.7*n.reduce((v,a,i)=>v+a*f.axis[i],0)));
  let ticket=hash3(seed,x,y,z,0xa3489571)/4294967296*weights.reduce((a,b)=>a+b);
  let up=0;while(up<5 && (ticket-=weights[up])>=0) up++;
  return remember(plates,key,up,2048);
}
function crossingCell(seed,sc,face,up) {
  const a=axis[face];if(DIRECTIONS[up][a]) return -1;
  const neighbor=sc.map((v,k)=>v+DIRECTIONS[face][k]);
  const otherUp=gravityPlate(seed,...neighbor);
  if(DIRECTIONS[otherUp][a]) return -1;
  const plane=sc.slice();if(positive[face]) plane[a]++;
  const word=hash3(seed,...plane,0x60370953+a), other=[0,1,2].filter(k=>k!==a);
  if (otherUp!==up && (word>>>12)%5===0) return -1;
  const cell=[0,0,0];cell[a]=positive[face]?N-1:0;
  cell[other[0]]=1+(word&1);cell[other[1]]=1+(word>>>1&1);
  return ix(...cell);
}

function turnsGravity(seed, sc, face, up) {
  return face >= 0 && gravityPlate(seed, ...sc.map((v,k)=>v+DIRECTIONS[face][k])) !== up;
}

// A candidate is a particular member of an oriented compound tile. A welded
// face carries the placement's unique socket, its indexed peer is the ONLY
// possible support. A free face accepts only another free face. Precompute
// this fixed catalogue and the six directed arcs once per orientation.
const catalogues=new Map();
function catalogue(up,turn) {
  const key=up*4+turn;
  if(catalogues.has(key)) return catalogues.get(key);
  const basis=macroFrame(up,turn).basis, options=[], domains=cells.map(()=>[]), placements=[];
  for(const [shapeIndex,shape] of SHAPES.entries()) {
    const [w,h,d]=worldSize(shape.size,basis);
    for(let y=0;y<=N-h;y++) for(let z=0;z<=N-d;z++) for(let x=0;x<=N-w;x++) {
      const p={shapeIndex,origin:[x,y,z],members:[]}, start=options.length;
      for(let dy=0;dy<h;dy++) for(let dz=0;dz<d;dz++) for(let dx=0;dx<w;dx++) {
        const node=ix(x+dx,y+dy,z+dz), id=options.length;
        const peer=DIRECTIONS.map(([nx,ny,nz])=>{
          const a=dx+nx,b=dy+ny,c=dz+nz;
          return a<0||b<0||c<0||a>=w||b>=h||c>=d?-1:start+a+w*(c+d*b);
        });
        const free=peer.reduce((m,n,k)=>m|(n===-1?1<<k:0),0);
        options.push({node,peer,free,p});domains[node].push(id);p.members.push(id);
      }
      placements.push(p);
    }
  }
  const result={options,domains,placements};catalogues.set(key,result);return result;
}

function solveSector(seed,sx,sy,sz,library) {
  const sc=[sx,sy,sz], word=hash3(seed,sx,sy,sz,0x5d39e4a1), random=randomFrom(word);
  const up=library?4:gravityPlate(seed,sx,sy,sz),turn=library?0:up>=4?(word>>>24)&3:0;
  const {options,domains,placements}=catalogue(up,turn), world=cells.map(c=>c.map((v,k)=>v+sc[k]*N));
  const field=castleFieldAt(seed,(sx+.5)*128,(sy+.5)*128,(sz+.5)*128);
  const weights=SHAPES.map(shape=>{
    const prior=shape.type==='abyss'?.55+3*field.abyss:shape.role==='hall'||shape.role==='cluster'?.55+1.4*field.hall:
      shape.role==='span'||shape.role==='tower'?.6+1.6*field.spine:.8+.6*field.terrace;
    return shape.weight*prior;
  });
  const crossing=library?.crossing??new Int8Array(COUNT).fill(-1);
  if(!library) for(let f=0;f<6;f++) {const n=crossingCell(seed,sc,f,up);if(n>=0) crossing[n]=f;}
  const live=new Uint8Array(options.length), count=new Uint16Array(COUNT), mass=new Float64Array(COUNT),
    weightedLog=new Float64Array(COUNT), logs=weights.map(w=>w*Math.log(w));
  const entryNode=sx===0 && sy===0 && sz===0 ? ix(1,1,1) : -1;
  const stats={observations:0,reductions:0,backtracks:0,arcVisits:0};
  for(const p of placements) {
    const shape=SHAPES[p.shapeIndex];
    if(p.members.some(id=>{
      const n=options[id].node;
      return (crossing[n]>=0)!==(shape.role==='crossing');
    })) continue;
    for(const id of p.members) {
      const n=options[id].node;live[id]=1;count[n]++;mass[n]+=weights[p.shapeIndex];weightedLog[n]+=logs[p.shapeIndex];
    }
  }
  const jitter=Float64Array.from(count,()=>random()*1e-8), queue=[], pending=new Uint8Array(COUNT);
  function enqueue(n) {if(!pending[n]) {pending[n]=1;queue.push(n);}}
  function remove(id) {
    const {node,p}=options[id];live[id]=0;count[node]--;mass[node]-=weights[p.shapeIndex];weightedLog[node]-=logs[p.shapeIndex];
    stats.reductions++;enqueue(node);
  }
  function propagate() {
    while(queue.length) {
      const n=queue.pop();pending[n]=0;
      let free=0;for(const id of domains[n]) if(live[id]) free|=options[id].free;
      for(let f=0;f<6;f++) {
        const to=adjacent[n][f];if(to<0) continue;
        const back=OPPOSITE[f], publicFace=free&(1<<f);stats.arcVisits++;
        for(const id of domains[to]) if(live[id]) {
          const peer=options[id].peer[back];
          if(peer<0?!publicFace:!live[peer]) remove(id);
        }
      }
    }
  }
  // Observe the entry landmark's constrained domain first. In other sectors
  // the field may request a large opening; both court and canyon placements
  // compete for it, subject to all six neighbours and shared bridge landings.
  const entrySector=entryNode>=0;
  let featureNode=entryNode;
  if(!entrySector && (library ? library.landmark : (word&255)<42+field.abyss*106)) {
    const start=(word>>>10)%COUNT;
    for(let i=0;i<COUNT;i++) {
      const n=(start+i)%COUNT;
      if(domains[n].some(id=>live[id] && SHAPES[options[id].p.shapeIndex].role==='canyon')) {featureNode=n;break;}
    }
  }
  if(featureNode>=0) {
    for(const id of domains[featureNode]) if(live[id]) {
      const role=SHAPES[options[id].p.shapeIndex].role;
      if(role!=='atrium' && (entrySector || role!=='canyon')) remove(id);
    }
    propagate();
  }
  // Singleton air/gallery then guarantee an extension of each observation:
  // a compound consumes its whole footprint and cannot leave a partial tile.
  while(true) {
    let best=-1, entropy=Infinity;
    for(let n=0;n<COUNT;n++) {
      if(!count[n]) throw Error(`Macro contradiction at ${world[n]}`);
      if(count[n]===1) continue;
      const h=Math.log(mass[n])-weightedLog[n]/mass[n]+jitter[n];
      if(h<entropy) {entropy=h;best=n;}
    }
    if(featureNode>=0 && count[featureNode]>1) best=featureNode;
    if(best<0) break;
    let ticket=random()*mass[best], chosen=-1;
    for(const id of domains[best]) if(live[id]) {
      chosen=id;if((ticket-=weights[options[id].p.shapeIndex])<0) break;
    }
    for(const id of domains[best]) if(id!==chosen && live[id]) remove(id);
    stats.observations++;propagate();
  }
  const compositeMap=new Map(), owners=domains.map((d,n)=>{
    const p=options[d.find(id=>live[id])].p;
    if(!compositeMap.has(p)) {
      const origin=p.origin.map((v,k)=>v+sc[k]*N), shape=SHAPES[p.shapeIndex];
      compositeMap.set(p,makeComposite(seed,origin,shape,up,turn,hash3(seed,...origin,0x229f61c3),crossing[n],!library && turnsGravity(seed,sc,crossing[n],up)));
    }
    return compositeMap.get(p);
  });
  return {seed,up,owners,crossing,field,stats,plans:new Array(COUNT),parts:null};
}
// In the local gravity frame floor and ceiling are closed. Each of four
// side faces is closed or has one of four passage positions: 5^4 signatures.
const variants=8, rowBytes=37;
function portNode(face,slot) {
  const side=1+(slot&1),y=1+(slot>>1);
  return ix(face===1?3:face===3?0:side,y,face===0?0:face===2?3:side);
}
// Executable provenance of the published atlas. Rebuild whenever the tile
// grammar changes; the browser never runs this loop at startup.
export function bakeMacroSectors() {
  const rows=new Uint8Array(625*variants*rowBytes);
  for(let signature=0;signature<625;signature++) {
    const crossing=new Int8Array(COUNT).fill(-1);
    let digits=signature;
    for(let f=0;f<4;f++,digits=Math.floor(digits/5)) {
      const slot=digits%5-1;if(slot>=0) crossing[portNode(f,slot)]=f;
    }
    for(let v=0;v<variants;v++) {
      const seed=hashAt(0x71ac5283,signature,v,0x3179f1a3);
      const solved=solveSector(seed,1,1,1,{crossing,landmark:v<2});
      const offset=(signature*variants+v)*rowBytes;
      for(let n=0;n<COUNT;n++) {
        const c=solved.owners[n],origin=c.origin;
        const at=ix(origin[0]-4,origin[1]-4,origin[2]-4);
        const kind=at===n?SHAPES.findIndex(s=>s.role===c.role):15;
        rows[offset+(n>>1)]|=kind<<((n&1)*4);
      }
      const {observations,reductions,arcVisits}=solved.stats;
      rows.set([observations,reductions&255,reductions>>>8,arcVisits&255,arcVisits>>>8],offset+32);
    }
  }
  return rows;
}
let decodedAtlas;
function atlasData() {
  // Template-only renderers never decode (or retain) the simulation table.
  if(!decodedAtlas) {
    decodedAtlas=typeof Uint8Array.fromBase64==='function' ? Uint8Array.fromBase64(packedSectors) :
      Uint8Array.from(atob(packedSectors),ch=>ch.charCodeAt(0));
    if(decodedAtlas.length!==625*variants*rowBytes) throw Error('Invalid macro WFC atlas');
  }
  return decodedAtlas;
}
const frames=new Map();
function atlasFrame(up,turn) {
  const key=up*4+turn;
  if(frames.has(key)) return frames.get(key);
  const frame=macroFrame(up,turn), {basis}=frame;
  const mapOrigin=(p,size)=>[0,1,2].map(d=>{
    const a=basis.findIndex(col=>col[d]);return basis[a][d]>0?p[a]:N-p[a]-size[a];
  });
  const descriptors=new Array(16*COUNT),portDigit=new Uint16Array(COUNT);
  for(let n=0;n<COUNT;n++) for(let shapeIndex=0;shapeIndex<SHAPES.length;shapeIndex++) {
    const shape=SHAPES[shapeIndex],origin=mapOrigin(cells[n],shape.size),size=worldSize(shape.size,basis);
    if(origin.some((v,i)=>v<0 || v+size[i]>N)) continue;
    const crossingFace=shape.role!=='crossing'?-1:[0,1,2,3].find(f=>{
      const a=axis[f];return cells[n][a]===(positive[f]?3:0);
    });
    const worldFace=crossingFace==null||crossingFace<0?-1:DIRECTIONS.findIndex(dir=>{
      const a=axis[crossingFace],sign=positive[crossingFace]?1:-1;
      return dir.every((v,k)=>v===basis[a][k]*sign);
    });
    const members=[];
    for(let y=origin[1];y<origin[1]+size[1];y++) for(let z=origin[2];z<origin[2]+size[2];z++)
      for(let x=origin[0];x<origin[0]+size[0];x++) members.push(ix(x,y,z));
    descriptors[n*16+shapeIndex]={shape,origin,size,worldFace,members};
  }
  for(let f=0;f<4;f++) for(let slot=0;slot<4;slot++) {
    const node=portNode(f,slot), world=mapOrigin(cells[node],[1,1,1]);
    portDigit[ix(...world)]=(slot+1)*5**f;
  }
  const result={...frame,up,turn,portDigit,descriptors};frames.set(key,result);return result;
}
const packedCache=new Map();
function packedSector(seed,x,y,z) {
  const key=`${seed}:${x},${y},${z}`;
  let value=packedCache.get(key);if(value) return value;
  const word=hash3(seed,x,y,z,0x5d39e4a1),up=gravityPlate(seed,x,y,z),turn=up>=4?(word>>>24)&3:0;
  const frame=atlasFrame(up,turn),sc=[x,y,z];let signature=0;
  for(let f=0;f<6;f++) {
    const n=crossingCell(seed,sc,f,up);
    if(n>=0) signature+=frame.portDigit[n];
  }
  const field=castleFieldAt(seed,(x+.5)*128,(y+.5)*128,(z+.5)*128);
  const v=(word&255)<42+field.abyss*106 ? (word>>>9)&1 : 2+((word>>>10)%6);
  const row=(signature*variants+v)*rowBytes;
  value={row,signature,frame,field,x,y,z};return remember(packedCache,key,value,1024);
}
function forRow(s,visit) {
  const {row,frame}=s, atlasBytes=atlasData();
  for(let n=0;n<COUNT;n++) {
    const shape=(atlasBytes[row+(n>>1)]>>((n&1)*4))&15;
    if(shape!==15) visit(frame.descriptors[n*16+shape]);
  }
}
function unpackSector(seed,sx,sy,sz) {
  const s=packedSector(seed,sx,sy,sz),{frame,field,row}=s,atlasBytes=atlasData();
  const owners=new Array(COUNT),crossing=new Int8Array(COUNT).fill(-1);
  forRow(s,d=>{
    const origin=[4*sx+d.origin[0],4*sy+d.origin[1],4*sz+d.origin[2]];
    const c=makeComposite(seed,origin,d.shape,frame.up,frame.turn,hash3(seed,...origin,0x229f61c3),d.worldFace,turnsGravity(seed,[sx,sy,sz],d.worldFace,frame.up));
    for(const n of d.members) owners[n]=c;
    if(d.worldFace>=0) crossing[d.members[0]]=d.worldFace;
  });
  const stats={observations:atlasBytes[row+32],reductions:atlasBytes[row+33]+256*atlasBytes[row+34],
    arcVisits:atlasBytes[row+35]+256*atlasBytes[row+36],backtracks:0,precollapsed:true,signature:s.signature};
  return {seed,up:frame.up,owners,crossing,field,stats,plans:new Array(COUNT),parts:null};
}
// A vista needs only placement, frame and material word, not 64 near plans,
// their faces, string IDs or detailed building parts. Both paths decode the
// exact SAME row (the starting landmark is the one live-solved exception).
export function visitMacroPlacements(seedText,min,max,visit) {
  const seed=rootOf(seedText),lo=min.map(v=>Math.floor(v/128)),hi=max.map(v=>Math.ceil(v/128));
  for(let y=lo[1];y<hi[1];y++) for(let z=lo[2];z<hi[2];z++) for(let x=lo[0];x<hi[0];x++) {
    if(x===0 && y===0 && z===0) {
      for(const c of new Set(sectorAt(seed,x,y,z).owners)) if(c.type!=='abyss')
        visit(...c.origin,c,c.size,c,c.word,c.crossing,c.transition);
      continue;
    }
    const s=packedSector(seed,x,y,z);
    forRow(s,d=>{
      if(d.shape.type==='abyss') return;
      const ox=x*4+d.origin[0],oy=y*4+d.origin[1],oz=z*4+d.origin[2];
      visit(ox,oy,oz,d.shape,d.size,s.frame,hash3(seed,ox,oy,oz,0x229f61c3),d.worldFace,turnsGravity(seed,[x,y,z],d.worldFace,s.frame.up));
    });
  }
}
function sectorAt(seed,sx,sy,sz) {
  const key=`${seed}:${sx},${sy},${sz}`;
  let s=sectors.get(key);if(s) return s;
  s=sx===0 && sy===0 && sz===0 ? solveSector(seed,sx,sy,sz) : unpackSector(seed,sx,sy,sz);
  return remember(sectors,key,s,48);
}
function faceData(s,n,c,coord,f) {
  const neighbor=coord.map((v,k)=>v+DIRECTIONS[f][k]), to=adjacent[n][f];
  const joined=to>=0&&s.owners[to]===c, passage=s.crossing[n]===f;
  const kind=passage ? (c.transition ? 'turn' : 'bridge') :!joined||c.type==='abyss'?'void':c.role==='tower'?'shaft':c.role==='span'?'bridge':
    c.role==='stair'?'stair':c.role==='atrium'?'court':'hall';
  const plane=coord.slice();if(positive[f]) plane[axis[f]]++;
  const socketId=`${axis[f]}:${plane}`;
  // A shared hinge carries both frames, instead of assigning one gravity to both sides.
  const gravity = kind==='void'||kind==='turn' ? -1 : s.up;
  return {face:f,opposite:OPPOSITE[f],neighbor,kind,lanes:kind==='void'?[]:[2],gravity,
    socketId,compositeId:joined?c.id:null};
}
export function macroPlan(seedText,mx,my,mz) {
  const seed=rootOf(seedText), sc=[mx,my,mz].map(n=>Math.floor(n/N));
  const s=sectorAt(seed,...sc),n=ix(mx-sc[0]*N,my-sc[1]*N,mz-sc[2]*N);
  if(s.plans[n]) return s.plans[n];
  const c=s.owners[n], coord=[mx,my,mz], up=s.up;
  return s.plans[n]={seed,mx,my,mz,type:c.type,gravityFace:up,gravity:DIRECTIONS[OPPOSITE[up]],
    faces:DIRECTIONS.map((_,f)=>faceData(s,n,c,coord,f)),composites:[c],field:s.field,solve:s.stats};
}
export function macroFace(seed,mx,my,mz,face) {return macroPlan(seed,mx,my,mz).faces[face];}
export function macroAt(seed,x,y,z) {return macroPlan(seed,Math.floor(x/32),Math.floor(y/32),Math.floor(z/32));}
export function microContract(macro,x,y,z) {
  const local=[x,y,z], boundary=macro.faces.filter((_,f)=>Math.floor(local[axis[f]])===(positive[f]?3:0));
  return {gravityFace:macro.gravityFace,gravity:macro.gravity,boundary};
}
function structuralParts(c) {
  if(!geometry.has(c)) geometry.set(c,constructParts(c));
  return geometry.get(c);
}
export function macroParts(plan) {
  return structuralParts(plan.composites[0]).filter(p=>Math.floor(p.x/32)===plan.mx&&Math.floor(p.y/32)===plan.my&&Math.floor(p.z/32)===plan.mz);
}
function partsInBox(seedText,min,max,overlap) {
  if(max.some((v,i)=>v<=min[i])) return [];
  const seed=rootOf(seedText),lo=min.map(v=>Math.floor(v/128)),hi=max.map(v=>Math.ceil(v/128));
  const parts=[];
  for(let y=lo[1];y<hi[1];y++) for(let z=lo[2];z<hi[2];z++) for(let x=lo[0];x<hi[0];x++) {
    const s=sectorAt(seed,x,y,z);
    // All parts are contained in their parent footprint/sector, even if a part
    // crosses several macro, district, or proxy packet boundaries.
    s.parts??=[...new Set(s.owners)].flatMap(structuralParts);
    for(const p of s.parts) {
      const hit=overlap?p.max[0]>min[0]&&p.min[0]<max[0]&&p.max[1]>min[1]&&p.min[1]<max[1]&&p.max[2]>min[2]&&p.min[2]<max[2]:
        p.x>=min[0]&&p.x<max[0]&&p.y>=min[1]&&p.y<max[1]&&p.z>=min[2]&&p.z<max[2];
      if(hit) parts.push(p);
    }
  }
  return parts;
}
export function macroComposites(seedText,min,max) {
  const seed=rootOf(seedText),lo=min.map(v=>Math.floor(v/128)),hi=max.map(v=>Math.ceil(v/128));
  const out=[];
  for(let y=lo[1];y<hi[1];y++) for(let z=lo[2];z<hi[2];z++) for(let x=lo[0];x<hi[0];x++) {
    const s=sectorAt(seed,x,y,z);
    s.composites??=[...new Set(s.owners)];
    out.push(...s.composites);
  }
  return out;
}
export const macroPartsInBounds=(seed,min,max)=>partsInBox(seed,min,max,false);
export const macroVolumeParts=(seed,min,max)=>partsInBox(seed,min,max,true);

// One solve locates both starts. Put the observer on the selected structural
// part's real top face (world feet), not at the centre of a guessed district.
const entries=new Map();
export function macroEntry(seedText,overlook=false) {
  const seed=rootOf(seedText), key=`${seed}:${Boolean(overlook)}`;
  if(entries.has(key)) return entries.get(key);
  const sector=sectorAt(seed,0,0,0), court=sector.owners[ix(1,1,1)];
  const center=court.origin.map((v,k)=>(v+court.size[k]/2)*32);
  const target=[center[0],court.origin[1]*32+1,center[2]];
  const galleries=structuralParts(court).filter(p=>p.role==='gallery');
  const floorY=overlook?Math.max(...galleries.map(p=>p.y)):Math.min(...galleries.map(p=>p.y));
  const rim=galleries.filter(p=>p.y===floorY), p=rim[(court.word>>>27)%rim.length];
  const y=p.max[1], dx=target[0]-p.x,dz=target[2]-p.z, horizontal=Math.hypot(dx,dz);
  // Stay a body's width away from the inner edge. The camera looks into the
  // 45m opening; all lower rings share the exact same opening.
  const x=p.x+dx/horizontal*1.6,z=p.z+dz/horizontal*1.6;
  return remember(entries,key,{cx:Math.floor(x/WIDTH),cy:bandAt(y),cz:Math.floor(z/WIDTH),x,y,z,
    yaw:Math.atan2(-dx,-dz),pitch:overlook?-.64:-.1,partId:p.id,compositeId:court.id,
    voidTarget:target,depth:y-target[1]},128);
}
