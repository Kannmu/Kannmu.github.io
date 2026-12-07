import {PLAYER_HEIGHT, PLAYER_RADIUS, raycast} from '../core/physics.js';
import {cameraFrame, markerBoxes, EYE_HEIGHT} from '../core/renderer.js';
import {navigationTargets, CHECKPOINT_RADIUS_M} from './registry.js';
import {anchor, angularError, cellFor, graphSearch, heading, nearAnchor, normDegrees, relative, round, seededChooser} from './generators.js';

// Primary-view pixel-center lattice: settle independently of channel requests,
// graphics hardware, and RGB noise. Use the configured camera aspect and FOV.
export const VERIFIER_SAMPLE_SIZE=Object.freeze([48,36]);
const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x));
const compare=(a,b)=>a<b ? -1 : a>b ? 1 : 0;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const xyz=([x,y,z])=>({x,y,z});
const asVector=point=>point ? [point.x || 0,point.y || 0,point.z || 0] : null;
const eye=pose=>({x:pose.x,y:pose.y+EYE_HEIGHT,z:pose.z});
const undirected=(a,b)=>a<b ? JSON.stringify([a,b]) : JSON.stringify([b,a]);
const endFor=(task)=>task.checkpoints.at(-1)?.anchor ?? task.start;
const actionOf=action=>action?.type;
function routeRemaining(nav,pose,targets) {
  let length=0;
  for(const target of targets) {
    const step=nav.distance(pose,[target]);
    if(!Number.isFinite(step)) return null;
    length+=step;pose=target;
  }
  return length;
}
function primaryTarget(task,state) {
  const at=navigationTargets(task,state)[0];
  if(!at) return null;
  const marker=task.markers.find(m=>m.cellId===at.cellId);
  return {at,marker,head:marker ? {x:marker.x,y:marker.y+(marker.shape==='arch'?1.68:1.39),z:marker.z} : eye(at)};
}
function markerBlockers(task,beacons) { return [...task.markers,...beacons].flatMap((marker,index)=>markerBoxes(marker,index)); }
function isOccluded(world,pose,head,marker,boxes) {
  const hit=raycast(world,eye(pose),head,boxes);
  return Boolean(hit && hit.instanceId!==marker?.instanceId && hit.distance<distance(eye(pose),head)-1e-5);
}
function visible(world,task,state,pose,beacons,config,action) {
  const [sampleWidth,sampleHeight]=VERIFIER_SAMPLE_SIZE;
  const lens=config.curriculum?.sensor ?? {};
  const [width,height]=lens.res ?? [320,240];
  const focus=primaryTarget(task,state), boxes=markerBlockers(task,beacons);
  const current=new Set(), offsets=actionOf(action)==='LOOK_AT' ? [0,...new Set(action.angles.filter(a=>a!==0))] : [0];
  let targetPixels=0;
  const views=[];
  if(focus?.marker) {
    focus.inFov=false;
    focus.los=!isOccluded(world,pose,focus.head,focus.marker,boxes);
  }
  for(const angle of offsets) {
    const {eye:origin,right,up,forward,slopeY,aspect,near,far}=cameraFrame(pose,{width,height,fov:lens.fov,angle});
    let inFov=null,pixels=0;
    if(focus?.marker) {
      const center=focus.head, toward=[center.x-origin[0],center.y-origin[1],center.z-origin[2]], f=dot(toward,forward);
      inFov=f>=near && f<=far && Math.abs(dot(toward,right))<=f*slopeY*aspect && Math.abs(dot(toward,up))<=f*slopeY;
      focus.inFov ||= inFov;
    }
    const pointAlong=(ray,t)=>({x:origin[0]+ray[0]*t,y:origin[1]+ray[1]*t,z:origin[2]+ray[2]*t});
    const boundaries=[6,18,far].filter(t=>t<=far && t>near);
    for(let y=0;y<sampleHeight;y++) {
      const v=(1-2*(y+.5)/sampleHeight)*slopeY;
      for(let x=0;x<sampleWidth;x++) {
        const u=(2*(x+.5)/sampleWidth-1)*slopeY*aspect;
        const ray=forward.map((f,i)=>f+right[i]*u+up[i]*v);
        let hit,begin=near;
        // Query short intervals first: most rays hit in the current room, so
        // distant world tiles need not even enter the broad phase.
        for(const end of boundaries) {
          hit=raycast(world,pointAlong(ray,begin),pointAlong(ray,end),boxes);
          if(hit) break;
          begin=end-.00001;
        }
        if(!hit) continue;
        if(hit.cellId!=null) current.add(hit.cellId);
        if(focus?.marker && hit.instanceId===focus.marker.instanceId) pixels++;
      }
    }
    targetPixels+=pixels;
    if(offsets.length>1) views.push({yaw_offset_deg:angle,target_in_fov:inFov,target_visible_pixels:focus?.marker ? pixels : null});
  }
  let newVisible=0;
  for(const id of current) if(!Object.hasOwn(state.seenCells,id)) {state.seenCells[id]=true;newVisible++;}
  const firstSighting=Boolean(targetPixels && !state.sightings[focus.marker.id]);
  if(firstSighting) state.sightings[focus.marker.id]=true;
  const count=sampleWidth*sampleHeight*offsets.length;
  return {target_in_los:focus?.los ?? null,target_in_fov:focus?.inFov ?? null,
    target_visible_pixel_ratio:focus?.marker ? targetPixels/count : null,
    target_visible_pixels:focus?.marker ? targetPixels : null,visibility_sample_count:count,
    first_sighting_this_step:firstSighting,visible_cells_count:current.size,new_visible_cells:newVisible,
    ...(views.length ? {views} : {})};
}
function area(cell) {
  // Project walkable floor polygons into X/Z: ramps do not inflate explored area.
  return (cell?.walk ?? []).reduce((total,face)=>{
    const vs=face.vertices ?? [];
    let twice=0;
    for(let i=0;i<vs.length;i++) {const a=vs[i],b=vs[(i+1)%vs.length];twice+=a.x*b.z-a.z*b.x;}
    return total+Math.abs(twice)/2;
  },0);
}
export function createVerifier(world,nav,task,config) {
  return {phase:task.initialPhase,completed:0,visits:{},seenCells:{},sightings:{},traversedEdges:{},lastCells:[],lastCell:null,
    revisitStreak:0,pathLength:0,phasePose:null,outboundLength:null,phaseStartLength:0,returnCompleted:false,answer:null};
}
function relocate(world,task,config,state,beacons) {
  const ids=Object.keys(state.visits).filter(id=>id!==task.start.cellId && world.cells.has(id)).sort(compare);
  const rng=seededChooser(`${config.seed}|${task.id}|relocate|${ids.join('|')}`);
  const cells=ids.map(id=>world.cells.get(id));
  const candidates=cells.filter(c=>!c.kind?.startsWith('ramp'));
  const sequence=candidates.length ? candidates : cells;
  const first=Math.floor(rng()*sequence.length);
  const occupied=(p,ranges)=>p.y+PLAYER_HEIGHT>ranges.minY && p.y<ranges.maxY &&
    Math.hypot(p.x-Math.min(ranges.maxX,Math.max(ranges.minX,p.x)),p.z-Math.min(ranges.maxZ,Math.max(ranges.minZ,p.z))) < PLAYER_RADIUS;
  const dynamic=beacons.map(({x,y,z,radius,height})=>({minX:x-radius,maxX:x+radius,minY:y,maxY:y+height,minZ:z-radius,maxZ:z+radius}));
  let landing;
  for(let i=0;i<sequence.length&&!landing;i++) {
    const cell=sequence[(first+i)%sequence.length], at=anchor(cell);
    for(const [dx,dz] of [[0,0],[.5,0],[0,.5],[-.5,0],[0,-.5]]) {
      const p=world.supportAt(at.x+dx,at.z+dz,at.y,cell.id);
      if(p?.cellId===cell.id && ![...cell.blockers,...dynamic].some(b=>occupied(p,b))) {landing=p;break;}
    }
  }
  if(!landing) return null;
  const {x,y,z,floor,cellId}=landing;
  return {x,y,z,floor,cellId,yaw:Math.floor(rng()*360)-180,pitch:Math.floor(rng()*21)-10};
}
function remainingTargets(task,state) {
  const targets=navigationTargets(task,state);
  if((task.id==='spatial_memory_return' && task.mode==='return' || task.id==='shortcut_discovery') && state.phase==='outbound') return [...targets,task.start];
  return targets;
}
function totalSubgoals(task) {
  if(task.id==='goal_navigation') return task.checkpoints.length;
  if(task.id==='shortcut_discovery') return task.checkpoints.length+1;
  if(task.id==='spatial_memory_return') return task.mode==='return' ? 2 : 1;
  return task.id==='visual_relocalization' ? (task.mode==='return' ? 2 : 1) : 0;
}
export function verifyStep({world,nav,task,config,state,pose,previousPose=pose,kinematics={},action=null,stepIndex=0,beacons=[],terminated=false,truncated=false}) {
  const requested=kinematics.requested_dist ?? kinematics.requested_dist_m ?? 0;
  const moved=kinematics.actual_dist ?? kinematics.actual_dist_m ?? 0;
  const before=remainingTargets(task,state);
  const beforeD=before.length ? routeRemaining(nav,previousPose,before) : null;
  const stepTravel=kinematics.travel3d ?? moved;
  const pathBefore=state.pathLength;
  state.pathLength+=stepTravel;
  const completedBefore=state.completed;
  const events=[];
  if(kinematics.collided) events.push('COLLISION');
  if(kinematics.floor_changed || pose.floor!==previousPose.floor) events.push('ENTERED_NEW_FLOOR');
  let newCells=0,newArea=0,closedLoop=false,oscillation=0;
  const reachedCell=cellFor(world,pose)?.id ?? pose.cellId;
  const entered=[...(kinematics.entered_cells ?? []),reachedCell];
  for(const cell of entered) {
    const id=typeof cell==='string' ? cell : cell?.id;
    if(!id || id===state.lastCell || !world.cells.has(id)) continue;
    const visited=Object.hasOwn(state.visits,id);
    const prev=state.lastCell;
    if(!visited) {newCells++;newArea+=area(world.cells.get(id));state.revisitStreak=0;}
    else state.revisitStreak++;
    if(prev && nav.adjacency.get(prev)?.has(id)) {
      const key=undirected(prev,id);
      if(visited && !state.traversedEdges[key]) closedLoop=true;
      state.traversedEdges[key]=true;
    }
    if(state.lastCells.at(-2)===id) oscillation++;
    state.lastCell=id;state.lastCells=[...state.lastCells.slice(-1),id];
    state.visits[id]=(state.visits[id] ?? 0)+1;
  }
  if(newCells) events.push('CELL_DISCOVERED');
  if(closedLoop) events.push('LOOP_CLOSED');
  if(oscillation) events.push('OSCILLATION');
  let teleport;
  if(state.phase==='outbound') {
    const samples=kinematics.walkedSamples?.length ? kinematics.walkedSamples : [{pose,travel3d:stepTravel}];
    for(const sample of samples) {
      const goal=task.checkpoints[state.completed]?.anchor;
      if(!goal || !nearAnchor(sample.pose,goal)) continue;
      state.completed++;events.push('SUBGOAL_COMPLETED');
      if(state.completed===task.checkpoints.length && ['spatial_memory_return','shortcut_discovery'].includes(task.id)) {
        state.phase=task.id==='shortcut_discovery' ? 'return' : task.mode;
        state.phasePose={...sample.pose};state.phaseStartLength=pathBefore+sample.travel3d;state.outboundLength=state.phaseStartLength;
        events.push('PHASE_CHANGED');
        break;
      }
    }
  } else if(task.id==='visual_relocalization' && state.phase==='explore' && Object.keys(state.visits).length>=task.minCells && !terminated && !truncated) {
    teleport=relocate(world,task,config,state,beacons) ?? undefined;
    if(teleport) {
      pose=teleport;
      state.phase=task.mode;state.completed++;state.phasePose={...teleport};state.phaseStartLength=state.pathLength;
      state.lastCell=teleport.cellId;state.lastCells=[teleport.cellId];state.revisitStreak=0;
      events.push('SUBGOAL_COMPLETED','PHASE_CHANGED','RELOCATED');
    }
  } else if(state.phase==='return' && !state.returnCompleted && nearAnchor(pose,task.start)) {
    state.completed++;state.returnCompleted=true;events.push('SUBGOAL_COMPLETED');
  }
  if(actionOf(action)==='SUBMIT') {state.answer=action.answer;events.push('SUBMITTED');}
  if(terminated) events.push('TERMINATED');
  if(truncated) events.push('TRUNCATED');
  const targets=remainingTargets(task,state), target=primaryTarget(task,state);
  const remaining=targets.length ? routeRemaining(nav,pose,targets) : (state.completed && task.id!=='perspective_reasoning' ? 0 : null);
  const optimal=(task.optimalLength ?? 0)+((task.id==='shortcut_discovery' || task.id==='spatial_memory_return' && task.mode==='return') ? (task.referenceReturn ?? routeRemaining(nav,endFor(task),[task.start]) ?? 0) : 0);
  const allVisited=Object.keys(state.visits), frontier=new Set();
  for(const id of allVisited) for(const [neighbor] of nav.adjacency.get(id) ?? []) if(!Object.hasOwn(state.visits,neighbor)) frontier.add(neighbor);
  const perception=visible(world,task,state,pose,beacons,config,action);
  if(perception.first_sighting_this_step) events.push('TARGET_SIGHTED');
  const telemetry={step_index:stepIndex,pose_gt:{x:pose.x,y:pose.y,z:pose.z,yaw:pose.yaw,pitch:pose.pitch,floor:pose.floor,cell_id:cellFor(world,pose)?.id ?? pose.cellId ?? null},
    kinematics:{requested_dist_m:round(requested),actual_dist_m:round(moved),efficiency_ratio:requested>0 ? round(clamp(moved/requested)) : null,
      collided:Boolean(kinematics.collided),collision_normal:asVector(kinematics.collision_normal),collision_point:asVector(kinematics.collision_point),
      floor_changed:Boolean(kinematics.floor_changed || pose.floor!==previousPose.floor && !teleport),entered_cells:kinematics.entered_cells ?? [],path_length_total_m:round(state.pathLength)},
    navigation:{geodesic_dist_m:round(remaining),geodesic_delta_m:beforeD!=null && remaining!=null ? round(beforeD-remaining) : null,
      euclidean_dist_m:target ? round(distance(pose,target.at)) : null,elevation_diff_m:target ? round(target.at.y-pose.y) : null,
      progress_ratio:remaining!=null && optimal>0 ? round(clamp(1-remaining/optimal)) : null,optimal_remaining_m:round(remaining)},
    perception,exploration:{new_cells_discovered:newCells,new_area_m2:round(newArea),total_unique_cells:allVisited.length,frontier_cells_remaining:frontier.size,
      revisit_streak:state.revisitStreak,oscillation_penalty:oscillation,loop_closed_this_step:closedLoop},
    events,subgoals:{completed:state.completed,total:totalSubgoals(task),just_completed:state.completed>completedBefore}};
  return {pose:teleport,telemetry};
}

function assertion(id,value,target,error,tolerance,score,passed=score===1) {
  return {id,passed,value:value ?? null,target:target ?? null,error:round(error),tolerance:tolerance ?? null,score_0_1:round(clamp(score))};
}
function truth(id,passed,value=passed,target=true) {return assertion(id,value,target,null,null,Number(passed),passed);}
function numeric(id,value,target,tolerance,error=typeof value==='number' && typeof target==='number' ? Math.abs(value-target) : null) {
  const passed=error!=null && error<=tolerance;
  return assertion(id,value,target,error,tolerance,passed ? 1 : error==null ? 0 : clamp(1-(error-tolerance)/(3*tolerance || 1)),passed);
}
function circular(id,value,target,tolerance) {return numeric(id,value,target,tolerance,Number.isFinite(value)&&Number.isFinite(target)?angularError(value,target):null);}
function vector(id,value,target,tolerance) {
  const error=value && target ? Math.hypot(...target.map((x,i)=>value[i]-x)) : null;
  return numeric(id,value,target,tolerance,error);
}
function exact(id,value,target) {return truth(id,value!=null&&value===target,value,target);}

const MAP_TOLERANCE=.75;
const yawPosition=(p,c,s)=>[p[0]*c-p[2]*s,p[1],p[0]*s+p[2]*c];
const shifted=(p,t)=>p.map((x,i)=>x+t[i]);
const gridKey=p=>p.map(x=>Math.floor(x/MAP_TOLERANCE)).join(',');
const f1=(hit,submitted,expected)=>submitted+expected ? 2*hit/(submitted+expected) : 1;
function graphTruth(world,nav,task,state) {
  const ids=Object.keys(state.visits).filter(id=>world.cells.has(id)).sort(compare), known=new Set(ids);
  const shapeOnly=world.curriculum?.visual?.aliasing===1;
  const nodes=ids.map(id=>{
    const c=world.cells.get(id), landmark=c.landmark;
    return {id,position:relative(task.start,anchor(c)),type:c.kind,landmark:landmark ? (shapeOnly ? landmark.shape : `${landmark.color} ${landmark.shape}`) : null};
  });
  const edges=[];
  for(const from of ids) for(const [to] of nav.adjacency.get(from) ?? []) if(from<to && known.has(to)) edges.push({from,to,vertical:world.cells.get(from).floor!==world.cells.get(to).floor});
  return {nodes,edges};
}
function scoreGraph(raw,actual) {
  const submitted=raw?.nodes ?? [], submittedEdges=raw?.edges ?? [], actualNodes=actual.nodes;
  const grid=new Map(), measures=new Map(), nodeById=new Map(actualNodes.map(n=>[n.id,n]));
  for(const a of actualNodes) {
    const key=gridKey(a.position);
    if(!grid.has(key)) grid.set(key,[]);
    grid.get(key).push(a);
  }
  const edgeByKey=new Map(actual.edges.map(e=>[undirected(e.from,e.to),e]));
  function matching(transform,nodes) {
    const proposals=[];
    for(const entry of nodes) {
      const p=shifted(yawPosition(entry.position,transform.c,transform.s),transform.t), indices=p.map(x=>Math.floor(x/MAP_TOLERANCE));
      for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++) {
        const bucket=grid.get([indices[0]+dx,indices[1]+dy,indices[2]+dz].join(','));
        if(!bucket) continue;
        for(const target of bucket) {
          const error=Math.hypot(...target.position.map((x,i)=>x-p[i]));
          if(error<=MAP_TOLERANCE) proposals.push({entry,target,error});
        }
      }
    }
    proposals.sort((a,b)=>a.error-b.error||compare(a.entry.id,b.entry.id)||compare(a.target.id,b.target.id));
    const chosen=new Map(), used=new Set();
    for(const p of proposals) if(!chosen.has(p.entry.id)&&!used.has(p.target.id)) {chosen.set(p.entry.id,p);used.add(p.target.id);}
    return chosen;
  }
  function measure(matches) {
    let types=0, landmarks=0, coordinateError=0, edges=0, vertical=0;
    const hits=new Set();
    for(const {entry,target,error} of matches.values()) {
      coordinateError+=error;
      if(entry.type===target.type) types++;
      if(target.landmark && entry.landmark?.toLowerCase().trim()===target.landmark) landmarks++;
    }
    for(const edge of submittedEdges) {
      const from=matches.get(edge.from)?.target.id,to=matches.get(edge.to)?.target.id;
      if(!from||!to) continue;
      const key=undirected(from,to), expected=edgeByKey.get(key);
      if(!expected||hits.has(key)) continue;
      hits.add(key);edges++;
      if(expected.vertical && edge.vertical) vertical++;
    }
    return {types,landmarks,coordinateError,edges,vertical,matches:matches.size};
  }
  function candidate(angle,a,b) {
    const c=Math.cos(angle),s=Math.sin(angle),p=yawPosition(a,c,s),t=b.map((x,i)=>x-p[i]);
    const key=[Math.round(c*500),Math.round(s*500),...t.map(x=>Math.round(x*4))].join(',');
    if(!measures.has(key)) measures.set(key,{c,s,t,votes:0});
    measures.get(key).votes++;
  }
  candidate(0,[0,0,0],[0,0,0]);
  // Seed with cardinal hypotheses from a few stable anchors. Long correspondences
  // also recover arbitrary yaw; voting bounds the full nearest-neighbor work.
  const pivot=submitted.slice(0,Math.min(5,submitted.length));
  for(const p of pivot) for(const q of actualNodes) for(let k=0;k<4;k++) candidate(k*Math.PI/2,p.position,q.position);
  const pairs=[];
  for(const p of pivot.slice(0,3)) {
    const others=submitted.map(q=>({q,d:Math.hypot(q.position[0]-p.position[0],q.position[2]-p.position[2])})).sort((a,b)=>b.d-a.d);
    for(const {q,d} of others.slice(0,2)) if(d>1) pairs.push({p:p.position,q:q.position,d});
  }
  for(const {p,q,d} of pairs) {
    const phi=Math.atan2(q[2]-p[2],q[0]-p[0]), height=q[1]-p[1];
    for(const a of actualNodes) for(const b of actualNodes) {
      const dx=b.position[0]-a.position[0],dz=b.position[2]-a.position[2];
      if(Math.abs(Math.hypot(dx,dz)-d)>1.2 || Math.abs(b.position[1]-a.position[1]-height)>1.2) continue;
      candidate(Math.atan2(dz,dx)-phi,p,a.position);
    }
  }
  const sample=submitted.filter((_,i)=>i%Math.max(1,Math.floor(submitted.length/14))===0).slice(0,18);
  const candidates=[...measures.values()].map(transform=>({transform,sample:matching(transform,sample).size}));
  candidates.sort((a,b)=>b.sample-a.sample||b.transform.votes-a.transform.votes);
  let best=measure(new Map()), bestKey=-Infinity, transform;
  for(const {transform:t} of candidates.slice(0,32)) {
    const matches=matching(t,submitted);
    const centers=[...matches.values()].map(p=>p.target.position.map((x,i)=>x-yawPosition(p.entry.position,t.c,t.s)[i]));
    const refined=centers.length ? {...t,t:t.t.map((_,i)=>centers.reduce((sum,c)=>sum+c[i],0)/centers.length)} : t;
    for(const variant of [t,refined]) {
      const score=measure(variant===t ? matches : matching(variant,submitted));
      const key=score.matches*100000 + score.edges*100 + score.types*10 + score.landmarks*5 + score.vertical - score.coordinateError/100;
      if(key>bestKey) {bestKey=key;best=score;transform=variant;}
    }
  }
  const nodeF1=f1(best.matches,submitted.length,actualNodes.length), edgeF1=f1(best.edges,submittedEdges.length,actual.edges.length);
  return {nodeF1,edgeF1,types:f1(best.types,submitted.length,actualNodes.length),
    vertical:f1(best.vertical,submittedEdges.filter(e=>e.vertical).length,actual.edges.filter(e=>e.vertical).length),
    landmarks:f1(best.landmarks,submitted.filter(n=>n.landmark).length,actualNodes.filter(n=>n.landmark).length),
    meanError:best.matches?best.coordinateError/best.matches:null,
    alignment:transform ? {yaw_deg:round(Math.atan2(transform.s,transform.c)*180/Math.PI),translation:transform.t.map(round)} : null};
}

function minimumTurns(world,nav,from,to) {
  const tree=graphSearch(nav,from.cellId), bestByDirection=new Map([[from.cellId,new Map([[from.yaw,0]])]]);
  const ordered=[...tree.dist].sort((a,b)=>a[1]-b[1]||compare(a[0],b[0]));
  for(const [id,d] of ordered) {
    const states=bestByDirection.get(id);
    if(!states || id===to.cellId) continue;
    for(const [next,edge] of nav.adjacency.get(id) ?? []) {
      if(Math.abs((tree.dist.get(next) ?? Infinity)-d-edge)>1e-5 || next===id) continue;
      const a=anchor(world.cells.get(id)),b=anchor(world.cells.get(next));
      const direction=Math.hypot(b.x-a.x,b.z-a.z)>1e-6 ? Math.round(heading(a,b)*1000)/1000 : null;
      if(!bestByDirection.has(next)) bestByDirection.set(next,new Map());
      const result=bestByDirection.get(next);
      for(const [prior,turns] of states) {
        const nextAngle=direction ?? prior, candidate=turns+Number(angularError(nextAngle,prior)>1);
        if(candidate<(result.get(nextAngle) ?? Infinity)) result.set(nextAngle,candidate);
      }
    }
  }
  return round(Math.min(...(bestByDirection.get(to.cellId)?.values() ?? [])));
}
export function taskTruth({world,nav,task,state}) {
  if(task.id==='active_mapping') return graphTruth(world,nav,task,state);
  if(task.id==='spatial_memory_return' && state.phasePose) {
    const p=state.phasePose,t=task.start;
    return {vector:relative(p,t),bearing_deg:round(heading(p,t)),elevation_deg:round(Math.atan2(t.y-p.y,Math.hypot(t.x-p.x,t.z-p.z))*180/Math.PI),floor:t.floor};
  }
  if(task.id==='visual_relocalization' && state.phasePose) return {position:relative(task.start,state.phasePose),yaw:state.phasePose.yaw,pitch:state.phasePose.pitch};
  if(task.id==='perspective_reasoning') {
    const from=task.start,to=task.checkpoints[0].anchor,m=task.markers[0],h={x:m.x,y:m.y+1.39,z:m.z};
    const boxes=markerBlockers(task,[]);
    return {occluded:isOccluded(world,from,h,m,boxes),elevation_m:round(to.y-from.y),bearing_deg:round(normDegrees(heading(from,to)-from.yaw)),
      geodesic_m:round(routeRemaining(nav,from,[to])),turns:minimumTurns(world,nav,from,to),
      other_view_bearing_deg:round(heading(task.other,to)),other_view_occluded:isOccluded(world,task.other,h,m,boxes)};
  }
  return null;
}
export function verifyTerminal(ctx) {
  const {task,state,pose,action,terminated,truncated,nav}=ctx;
  if(!terminated && !truncated) return [];
  const stopped=actionOf(action)==='STOP';
  const submitted=actionOf(action)==='SUBMIT';
  const raw=submitted ? state.answer : null;
  const actual=taskTruth(ctx);
  const atGoal=(target)=>stopped && nearAnchor(pose,target);
  const location=(id,target)=>assertion(id,round(distance(pose,target)),0,distance(pose,target),CHECKPOINT_RADIUS_M,Number(atGoal(target)),atGoal(target));
  if(task.id==='goal_navigation') {
    const complete=state.completed===task.checkpoints.length;
    return [truth('ordered_checkpoints',complete,state.completed,task.checkpoints.length),location('stop_at_goal',endFor(task)),
      ...(task.mode==='atrium' ? [truth('higher_floor',stopped && pose.floor>task.start.floor,pose.floor,endFor(task).floor)] : [])];
  }
  if(task.id==='spatial_memory_return') {
    const arrived=truth('target_inspected',Boolean(state.phasePose));
    if(task.mode==='return') return [arrived,location('stop_at_start',task.start)];
    return [arrived,vector('return_vector',raw?.vector,actual?.vector,1.25),circular('return_bearing',raw?.bearing_deg,actual?.bearing_deg,12),
      numeric('return_elevation',raw?.elevation_deg,actual?.elevation_deg,8),exact('starting_floor',raw?.floor,actual?.floor)];
  }
  if(task.id==='visual_relocalization') {
    const relocated=truth('relocated_after_exploring',Boolean(state.phasePose));
    if(task.mode==='return') return [relocated,location('stop_at_anchor',task.start)];
    return [relocated,vector('landing_position',raw?.position,actual?.position,1.25),circular('landing_yaw',raw?.yaw,actual?.yaw,15),numeric('landing_pitch',raw?.pitch,actual?.pitch,8)];
  }
  if(task.id==='perspective_reasoning') return [exact('occluded',raw?.occluded,actual.occluded),numeric('elevation_m',raw?.elevation_m,actual.elevation_m,.5),
    circular('bearing_deg',raw?.bearing_deg,actual.bearing_deg,12),numeric('geodesic_m',raw?.geodesic_m,actual.geodesic_m,Math.max(1,actual.geodesic_m*.10)),
    exact('turns',raw?.turns,actual.turns),circular('other_view_bearing_deg',raw?.other_view_bearing_deg,actual.other_view_bearing_deg,12),
    exact('other_view_occluded',raw?.other_view_occluded,actual.other_view_occluded)];
  if(task.id==='active_mapping') {
    const numCells=Object.keys(state.visits).length;
    const grade=raw ? scoreGraph(raw,actual) : {};
    const metric=(id,score)=>assertion(id,round(score),1,score!=null?1-score:null,0,score ?? 0);
    return [truth('explored_minimum_cells',numCells>=task.minCells,numCells,task.minCells),
      metric('node_f1',grade.nodeF1),metric('edge_f1',grade.edgeF1),metric('room_type_f1',grade.types),metric('vertical_edge_f1',grade.vertical),metric('landmark_f1',grade.landmarks),
      assertion('coordinate_error_m',round(grade.meanError),0,grade.meanError,MAP_TOLERANCE,grade.meanError!=null ? grade.nodeF1*clamp(1-grade.meanError/MAP_TOLERANCE) : 0,grade.meanError!=null && grade.meanError<=MAP_TOLERANCE && grade.nodeF1===1)];
  }
  if(task.id==='shortcut_discovery') {
    const back=state.outboundLength==null ? null : state.pathLength-state.outboundLength;
    const reference=state.phasePose ? routeRemaining(nav,state.phasePose,[task.start]) : task.referenceReturn;
    const baseline=Math.min(state.outboundLength ?? Infinity,task.referenceOutbound ?? Infinity);
    const limit=task.mode==='shortcut' ? Math.min(baseline*.75,baseline-3) : (reference ?? 0)*1.25+1.8;
    const achieved=atGoal(task.start) && state.outboundLength!=null && Number.isFinite(limit) && back<=limit;
    return [truth('guided_outbound_completed',state.outboundLength!=null,Math.min(state.completed,task.checkpoints.length),task.checkpoints.length),location('stop_at_anchor',task.start),
      assertion(task.mode==='shortcut' ? 'shorter_return_m' : 'efficient_retrace_m',round(back),round(limit),back!=null?Math.max(0,back-limit):null,0,achieved ? 1 : atGoal(task.start)&&back>0&&limit>0 ? limit/back : 0,achieved)];
  }
  return [];
}
