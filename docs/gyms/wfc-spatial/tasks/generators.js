import {raycast} from '../core/physics.js';
import {CHECKPOINT_RADIUS_M, TASKS, publicTask} from './registry.js';
export {navigationTargets, publicTask} from './registry.js';

const palette=[['coral','single','coral square','珊瑚色方块'],['blue','double','blue double bars','蓝色双柱'],['amber','arch','amber arch','琥珀色拱门'],['violet','cross','violet cross','紫色十字'],['green','triple','green triple bars','绿色三柱'],['cyan','single','cyan square','青色方块'],['pink','double','pink double bars','粉色双柱'],['orange','cross','orange cross','橙色十字']];
const compare=(a,b)=>a<b ? -1 : a>b ? 1 : 0;
export const round=(n)=>Number.isFinite(n) ? Math.round(n*1e6)/1e6 || 0 : null;
export const heading=(from,to)=>(Math.atan2(to.x-from.x,from.z-to.z)*180/Math.PI+360)%360;
export const angularError=(a,b)=>Math.abs(((a-b+180)%360+360)%360-180);
export const normDegrees=(a)=>(a%360+360)%360;
export const relative=(origin,point)=>[point.x-origin.x,point.y-origin.y,point.z-origin.z].map(round);
export function seededChooser(seed) {
  let state=2166136261;
  for(const c of String(seed)) state=Math.imul(state^c.codePointAt(0),16777619);
  return ()=>{
    state=(state+0x9e3779b9)>>>0;
    let t=state;
    t=Math.imul(t^(t>>>16),0x21f0aaad);t=Math.imul(t^(t>>>15),0x735a2d97);
    return ((t^(t>>>15))>>>0)/4294967296;
  };
}
function pick(items,rng) { return items[Math.floor(rng()*items.length)]; }
export function anchor(cell) {
  const {x,y,z}=cell.center ?? cell;
  return {x,y,z,floor:cell.floor ?? cell.center?.floor ?? 0,cellId:cell.id};
}
export function cellFor(world,pose) {
  const result=world.cellAt(pose);
  return typeof result==='string' ? world.cells.get(result) : result;
}
export const nearAnchor=(pose,target)=>pose.floor===target.floor && Math.hypot(pose.x-target.x,pose.y-target.y,pose.z-target.z)<=CHECKPOINT_RADIUS_M;

// Deterministic shortest path tree in the static graph. An excluded edge
// provides a witness for an actual circuit, not just a long wandered route.
export function graphSearch(nav,source,excluded) {
  const dist=new Map([[source,0]]), previous=new Map(), ready=[[0,source]], done=new Set();
  while(ready.length) {
    ready.sort((a,b)=>b[0]-a[0] || compare(b[1],a[1]));
    const [cost,id]=ready.pop();
    if(done.has(id)) continue;
    done.add(id);
    for(const [next,weight] of nav.adjacency.get(id) ?? []) {
      if(excluded && (id===excluded[0] && next===excluded[1] || id===excluded[1] && next===excluded[0])) continue;
      if(!(weight>=0)) continue;
      const candidate=cost+weight;
      if(candidate>=(dist.get(next) ?? Infinity)-1e-8) continue;
      dist.set(next,candidate);previous.set(next,id);ready.push([candidate,next]);
    }
  }
  return {dist,previous};
}
function pathTo(previous,source,dest) {
  const path=[dest];
  while(path.at(-1)!==source && previous.has(path.at(-1))) path.push(previous.get(path.at(-1)));
  return path.at(-1)===source ? path.reverse() : [];
}
function isRamp(cell) { return cell.kind?.startsWith('ramp'); }
function markerSpot(world,at) {
  // The target anchor is the center of the cell; put the marker just off
  // that center to stay out of the walking line and the player's starting eye.
  for(const [dx,dz] of [[.85,.85],[-.85,.85],[.85,-.85],[-.85,-.85],[.9,0],[-.9,0],[0,.9],[0,-.9],[0,0]]) {
    const x=at.x+dx,z=at.z+dz;
    if(cellFor(world,{...at,x,z})?.id!==at.cellId) continue;
    if(![[0,0],[.31,.31],[-.31,.31],[.31,-.31],[-.31,-.31]].some(([u,v])=>raycast(world,{x:x+u,y:at.y+.02,z:z+v},{x:x+u,y:at.y+1.79,z:z+v}))) return [x,z];
  }
  return [at.x,at.z];
}
function makeMarker(world,at,index) {
  const [color,shape,label,label_zh]=palette[index%palette.length], [x,z]=markerSpot(world,at);
  return {id:`marker-${index+1}`,instanceId:0xE00000+index+1,kind:'marker',color,shape,label,label_zh,x,y:at.y,z,floor:at.floor,cellId:at.cellId};
}
function checkpoint(world,at,index) {
  const marker=makeMarker(world,at,index);
  return {anchor:at,marker};
}
function availableCells(world,start,nav) {
  const tree=graphSearch(nav,start.cellId);
  return [...world.cells.values()].filter(c=>c.id!==start.cellId && tree.dist.has(c.id))
    .sort((a,b)=>tree.dist.get(a.id)-tree.dist.get(b.id)||compare(a.id,b.id));
}
function select(cells,rng,portion=.35) {
  const room=cells.filter(c=>!isRamp(c));
  if(room.length) cells=room;
  if(!cells.length) return null;
  const index=Math.min(cells.length-1,Math.floor(cells.length*portion)), start=Math.max(0,index-2);
  return pick(cells.slice(start,Math.min(cells.length,index+3)),rng);
}
function routeDistance(nav,start,points) {
  let sum=0,from=start;
  for(const to of points) {
    const d=nav.distance(from,[to]);
    if(!Number.isFinite(d)) return Infinity;
    sum+=d;from=to;
  }
  return sum;
}
function circuitPlan(world,nav,starts,rng,config) {
  let best=null;
  const budget=typeof config.budget==='number' ? config.budget : 128;
  const maxRoute=Math.max(30,Math.min(70,budget*.62));
  const order=starts.map(s=>[rng(),s]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
  for(const start of order.slice(0,40)) {
    for(const [next] of nav.adjacency.get(start.cellId) ?? []) {
      const finish=world.cells.get(next);
      if(!finish || isRamp(finish)) continue;
      const alternate=graphSearch(nav,start.cellId,[start.cellId,next]);
      const path=pathTo(alternate.previous,start.cellId,next);
      if(path.length<4 || !((alternate.dist.get(next) ?? Infinity)<=maxRoute)) continue;
      // Room anchors are good guide locations; do not put guides on sloped links.
      const guides=path.slice(1).map(id=>world.cells.get(id)).filter(c=>c && !isRamp(c)).map(anchor);
      if(guides.length<2 || guides.length>=palette.length) continue;
      const outbound=routeDistance(nav,start,guides), direct=routeDistance(nav,guides.at(-1),[start]);
      if(!(direct>=2 && outbound-direct>=4 && direct/outbound<=.70 && outbound+direct<=maxRoute)) continue;
      const score=outbound-direct;
      if(!best || score>best.score) best={start,guides,outbound,direct,score};
    }
  }
  return best;
}
function startPoses(world) {
  const source=world.spawns?.length ? world.spawns : [world.spawn];
  return source.filter(Boolean).flatMap(p=>{
    const cell=cellFor(world,p);
    return cell ? [{...anchor(cell),x:p.x,y:p.y,z:p.z,pitch:0,yaw:0}] : [];
  }).sort((a,b)=>a.floor-b.floor||compare(a.cellId,b.cellId));
}

export function generateTask(world,nav,config) {
  const id=config.task;
  if(!Object.hasOwn(TASKS,id)) throw RangeError(`Unknown WFC-Spatial task: ${id}`);
  const rng=seededChooser(`${config.seed}|${id}|${JSON.stringify(config.task_options ?? {})}`);
  const starts=startPoses(world);
  if(!starts.length) throw Error('Generated world has no legal task spawn.');
  const lower=starts.filter(s=>s.floor===starts[0].floor);
  let start={...pick(lower,rng)};
  const mode=config.task_options?.mode ?? ({goal_navigation:'single',spatial_memory_return:'estimate',visual_relocalization:'estimate'}[id] ?? null);
  const task={id,mode,start,initialPhase:'outbound',checkpoints:[],markers:[]};
  let available=availableCells(world,start,nav);
  // Active mapping can still grade a one-cell district; other tasks need a destination or relocation location.
  if(available.length===0 && id!=='active_mapping') throw RangeError('This task requires at least two connected cells.');
  if(id==='goal_navigation') {
    if(mode==='atrium') {
      let higher=available.filter(c=>c.floor>start.floor);
      if(!higher.length) throw RangeError('Atrium navigation requires a connected higher floor.');
      const atrium=higher.filter(c=>/atrium|mezzanine|skybridge|split_level/.test(c.kind));
      if(atrium.length) higher=atrium;
      task.checkpoints=[checkpoint(world,anchor(select(higher,rng,.34)),0)];
    } else if(mode==='ordered') {
      const first=select(available,rng,.18);
      const nextAvailable=availableCells(world,anchor(first),nav).filter(c=>c.id!==start.cellId);
      if(!nextAvailable.length) throw RangeError('Ordered navigation requires at least three connected cells.');
      const second=select(nextAvailable,rng,.20);
      const nextNext=availableCells(world,anchor(second),nav).filter(c=>c.id!==start.cellId && c.id!==first.id);
      const third=select(nextNext,rng,.16);
      task.checkpoints=[first,second,...(third ? [third]:[])].map((c,i)=>checkpoint(world,anchor(c),i));
    } else task.checkpoints=[checkpoint(world,anchor(select(available,rng,.28)),0)];
    task.markers=task.checkpoints.map(x=>x.marker);
  } else if(id==='spatial_memory_return') {
    task.checkpoints=[checkpoint(world,anchor(select(available,rng,.24)),0)];
    task.markers=[task.checkpoints[0].marker,makeMarker(world,start,1)];
  } else if(id==='active_mapping') {
    task.initialPhase='explore';task.minCells=Math.min(6,available.length+1);
  } else if(id==='perspective_reasoning') {
    task.initialPhase='investigate';
    const targets=available.filter(c=>c.floor!==start.floor);
    const target=select(targets.length ? targets : available,rng,.14);
    const alternatives=availableCells(world,anchor(target),nav).filter(c=>c.id!==start.cellId);
    const other=select(alternatives,rng,.14);
    if(!other) throw RangeError('Perspective reasoning requires at least three connected cells.');
    const targetPoint=checkpoint(world,anchor(target),0), otherPoint=checkpoint(world,anchor(other),1);
    task.checkpoints=[targetPoint];task.other=otherPoint.anchor;
    task.start.yaw=Math.round(heading(start,targetPoint.anchor)/90)*90%360;
    task.markers=[targetPoint.marker,otherPoint.marker,makeMarker(world,start,2)];
  } else if(id==='visual_relocalization') {
    task.initialPhase='explore';task.minCells=Math.min(4,available.length+1);
    task.markers=[makeMarker(world,start,0)];
  } else if(id==='shortcut_discovery') {
    const circuit=circuitPlan(world,nav,lower,rng,config);
    if(circuit) {
      start=circuit.start;task.start=start;task.mode='shortcut';
      task.checkpoints=circuit.guides.map((at,i)=>checkpoint(world,at,i+1));
      task.referenceOutbound=circuit.outbound;task.referenceReturn=circuit.direct;
    } else {
      task.mode='route_retrace';
      const finish=select(available,rng,.08), at=anchor(finish);
      task.checkpoints=[checkpoint(world,at,1)];
      task.referenceOutbound=routeDistance(nav,start,[at]);task.referenceReturn=routeDistance(nav,at,[start]);
    }
    task.markers=[makeMarker(world,start,0),...task.checkpoints.map(x=>x.marker)];
  }
  task.optimalLength=round(routeDistance(nav,task.start,task.checkpoints.map(x=>x.anchor)));
  task.prompt=publicTask(task);
  return task;
}
