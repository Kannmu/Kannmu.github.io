import {canStand,raycast,supportAt} from '../core/physics.js';
import {inGoalRegion} from '../core/navgraph.js';
import {cameraFrame} from '../core/renderer.js';
import {activeTarget,ANGLE_TOLERANCE_DEG,chooseLanding,dist,POSITION_TOLERANCE_MM,relativePose,wrap} from './tasks.js';

// A deterministic CPU visibility lattice, independent of display resolution,
// GPU derivatives, antialiasing and which observation channels are requested.
export const VISIBILITY_GRID=Object.freeze([20,15]);
const clamp=x=>Math.min(1,Math.max(0,x));
const finite=x=>Number.isFinite(x)?x:null;
const pt=(a,d,t)=>({x:a[0]+d[0]*t,y:a[1]+d[1]*t,z:a[2]+d[2]*t});
function isTarget(hit,t) {
  if(!hit||!t)return false;
  return t.instanceId!=null&&hit.instanceId===t.instanceId;
}
function visibility(e,target,angles) {
  const {config,pose,scenes,state}=e;
  const [nx,ny]=VISIBILITY_GRID,seen=new Set(),views=[...new Set(angles)];
  const body=target?.body??target,head=body?{x:body.x,y:body.y+.015,z:body.z}:null;
  let hits=0,inFov=false,los=null;
  for(const angle of views) {
    const {eye,forward,right,up,slopeY,aspect,near,far}=cameraFrame(pose,{width:config.res[0],height:config.res[1],fov:config.fov,angle});
    const origin={x:eye[0],y:eye[1],z:eye[2]};
    if(head) {
      const v=[head.x-eye[0],head.y-eye[1],head.z-eye[2]],project=a=>a.reduce((s,n,i)=>s+n*v[i],0),z=project(forward);
      inFov ||= z>=near&&Math.hypot(...v)<=far&&Math.abs(project(right))<=z*slopeY*aspect&&Math.abs(project(up))<=z*slopeY;
      if(los===null){const hit=raycast(scenes,origin,head);los=!hit||isTarget(hit,target)||hit.distance>=dist(origin,head)-.025;}
    }
    for(let j=0;j<ny;j++) for(let i=0;i<nx;i++) {
      const sx=(2*(i+.5)/nx-1)*slopeY*aspect,sy=(1-2*(j+.5)/ny)*slopeY;
      const d=forward.map((n,k)=>n+sx*right[k]+sy*up[k]);
      const hit=raycast(scenes,pt(eye,d,near),pt(eye,d,far/Math.hypot(...d)));
      if(hit?.cellId!=null)seen.add(hit.cellId);
      if(isTarget(hit,target))hits++;
    }
  }
  let n=0; for(const id of seen)if(!state.seen[id]){state.seen[id]=true;n++;}
  const first=Boolean(hits&&!state.sightings[target.id]); if(first)state.sightings[target.id]=true;
  return {target_in_los:los,target_in_fov:target?inFov:null,target_visible_ratio:target?hits/(nx*ny*views.length):null,
    first_sighting:first,visible_cells_count:seen.size,new_visible_cells:n};
}
export function createVerifier(task,nav) {
  let optimal=0,from=task.spawn;
  if(task.id!=='relocalize')for(const goal of task.checkpoints){const leg=nav.route(from,goal);if(!Number.isFinite(leg.distance))throw new Error(`Unreachable goal ${goal.id}`);optimal+=leg.distance;from=leg.waypoints.at(-1)??goal;}
  return {phase:task.id==='relocalize'?'explore':'outbound',completed:0,path:0,optimal,legOptimal:null,outbound:null,visits:{},seen:{},sightings:{},edges:{},lastCells:[],streak:0,unique:0,relocated:false};
}
const assertion=(id,value,target,error,tolerance,passed,score=Number(passed))=>({id,passed,value,target,error,tolerance,score_0_1:clamp(score)});
export function verifyTerminal(e,action) {
  const {task,state,pose}=e,success=state.completed===task.total;
  const checks=[assertion('subgoals',state.completed,task.total,task.total-state.completed,0,success,state.completed/task.total)];
  if(task.id==='relocalize'&&action?.type==='SUBMIT') {
    const truth=relativePose(task.spawn,pose),v=action.answer;
    const mm=dist(v,truth)*1000,deg=Math.abs(wrap(v.yaw-truth.yaw));
    return [assertion('relocated',state.relocated,true,null,null,state.relocated),
      assertion('position_error_mm',mm,0,mm,POSITION_TOLERANCE_MM,state.relocated&&mm<=POSITION_TOLERANCE_MM,state.relocated?clamp(1-mm/(3*POSITION_TOLERANCE_MM)):0),
      assertion('yaw_error_deg',deg,0,deg,ANGLE_TOLERANCE_DEG,state.relocated&&deg<=ANGLE_TOLERANCE_DEG,state.relocated?clamp(1-deg/(3*ANGLE_TOLERANCE_DEG)):0)];
  }
  if(task.id==='relocalize')checks.push(assertion('relocated',state.relocated,true,null,null,state.relocated));
  const entry=state.finalEntry,final=task.checkpoints.at(-1),d=entry?Math.hypot(entry.x-final.x,entry.z-final.z):Math.hypot(pose.x-final.x,pose.z-final.z);
  checks.push(assertion('entered_final_ring',d,0,d,final.radius,Boolean(entry&&inGoalRegion(entry,final))));
  if(task.id==='return'){
    const length=state.finalLength!=null?state.finalLength-state.outbound:null;
    const spl=length!=null&&state.legOptimal>0?state.legOptimal/Math.max(state.legOptimal,length):0;
    // Efficiency is a continuous auxiliary assertion; completion remains a
    // separate binary outcome even when the path back is much longer.
    checks.push(assertion('return_spl',spl,1,1-spl,.25,success&&spl>=.75,spl));
  }
  return checks;
}
// Integrate checked physics substeps, not the chord between action endpoints:
// a sprint can enter and leave a ring in one action or cross several cells.
export function settle(e,{action=null,before=e.pose,samples=[],motion={},travel=0}={}) {
  const {task,state,nav,config}=e,events=[];
  const old=activeTarget(task,state),completed=state.completed;
  const startDist=old?nav.distance(before,old):null;
  const priorPath=state.path;
  let newCells=0,area=0,loop=false,osc=0;
  const visit=(p)=>{
    const id=p.cellId;if(id==null||id===state.lastCells.at(-1))return;
    const previous=state.lastCells.at(-1),known=Object.hasOwn(state.visits,id);
    if(!known){state.visits[id]={count:0,pose:{...p}};state.unique++;newCells++;area+=nav.cells.get(id)?.area??0;state.streak=0;}
    else state.streak++;
    state.visits[id].count++;
    if(previous!=null&&previous!==id){const edge=[previous,id].sort().join('|');if(known&&!state.edges[edge])loop=true;state.edges[edge]=true;}
    osc+=Number(state.lastCells.at(-2)===id);state.lastCells=[...state.lastCells.slice(-1),id];
  };
  const walked=samples.length?samples:[{p:e.pose,travel}];
  for(const {p,travel:t} of walked){
    visit(p);const target=activeTarget(task,state);
    if(target&&inGoalRegion(p,target)&&state.completed<task.total){
      state.completed++;events.push('SUBGOAL_COMPLETED');
      if(target.id!=='S')events.push('REACHED_MONOLITH');
      if(task.id==='return'&&state.completed===1){state.phase='return';state.outbound=priorPath+t;state.legOptimal=finite(nav.distance(p,task.home));events.push('PHASE_CHANGED');}
      if(state.completed===task.total){state.phase='complete';state.finalEntry={...p};state.finalLength=priorPath+t;e.terminated=true;events.push('GOAL_REACHED');break;}
    }
  }
  state.path+=travel;
  if(task.id==='relocalize'&&state.phase==='explore'&&state.unique>=task.minCells&&action?.type==='ACT'){
    const landing=chooseLanding(config.seed,state.visits,task.home,e.pose,e.stepIndex);
    if(landing){e.pose=landing;state.lastCells=[];visit(landing);state.phase='return';state.relocated=true;state.completed=1;
      state.legOptimal=finite(nav.distance(landing,task.home));state.outbound=state.path;
      events.push('RELOCATED','SUBGOAL_COMPLETED','PHASE_CHANGED');}
  }
  if(action?.type==='STOP'||action?.type==='SUBMIT'){e.terminated=true;events.push(action.type==='STOP'?'STOPPED':'SUBMITTED');}
  e.truncated=!e.terminated&&e.stepIndex>=config.budget;
  if(e.truncated)events.push('BUDGET_EXHAUSTED');
  if(motion.collided)events.push('COLLISION');if(motion.floor_changed)events.push('ENTERED_NEW_FLOOR');
  if(newCells)events.push('CELL_DISCOVERED');if(loop)events.push('LOOP_CLOSED');if(osc)events.push('OSCILLATION');
  let checks=e.terminated||e.truncated?verifyTerminal(e,action):null;
  if(task.id==='relocalize'&&action?.type==='SUBMIT'&&checks.every(x=>x.passed)){state.completed=task.total;state.phase='complete';events.push('SUBGOAL_COMPLETED');}
  if(e.terminated)events.push('TERMINATED');
  const target=activeTarget(task,state),currentDist=target?finite(nav.distance(e.pose,target)):state.completed===task.total?0:null;
  // Completing a pose estimate does not move the body towards S. A successful
  // submission must never manufacture metric progress or navigation SPL.
  const finishDist=action?.type==='SUBMIT'?startDist:old&&completed!==state.completed?0:currentDist;
  const delta=startDist!=null&&Number.isFinite(startDist)&&finishDist!=null?startDist-finishDist:null;
  let remaining=currentDist;
  if(target&&task.id!=='relocalize'&&remaining!=null) {
    let from=nav.route(e.pose,target).waypoints.at(-1)??target;
    for(const goal of task.checkpoints.slice(state.completed+1)){const leg=nav.route(from,goal);remaining=finite(remaining+leg.distance);from=leg.waypoints.at(-1)??goal;}
  }
  const optimal=task.id==='relocalize'?state.legOptimal:state.optimal;
  const frontier=new Set();for(const id of Object.keys(state.visits))for(const other of nav.adjacency.get(id)?.keys()??[])if(!Object.hasOwn(state.visits,other))frontier.add(other);
  const sensing=visibility(e,target,action?.type==='SCAN'?[0,...action.angles]:[0]);
  if(sensing.first_sighting)events.push('TARGET_SIGHTED');
  const p=e.pose,req=motion.requested_dist??0,actual=motion.actual_dist??0;
  const completedOK=Boolean(checks&&state.completed===task.total);
  const actualEnd=state.finalLength??state.path;
  const pathForSpl=task.id==='relocalize'?actualEnd-(state.outbound??0):actualEnd;
  return {step_index:e.stepIndex,phase:state.phase,pose_gt:{x:p.x,y:p.y,z:p.z,yaw:p.yaw,pitch:p.pitch,floor:p.floor,cell_id:p.cellId},
    kinematics:{requested_m:req,actual_m:actual,efficiency:req?clamp(actual/req):null,collided:Boolean(motion.collided),collision_normal:motion.collision_normal??null,path_length_m:state.path,floor_changed:Boolean(motion.floor_changed)},
    navigation:{geodesic_dist_m:currentDist,geodesic_delta_m:delta,euclidean_dist_m:target?dist(p,target):null,elevation_diff_m:target?target.y-p.y:null,progress_ratio:remaining!=null&&optimal>0?clamp(1-remaining/optimal):null,optimal_path_m:optimal,
      spl:checks&&action?.type!=='SUBMIT'?(completedOK&&optimal>0?optimal/Math.max(optimal,pathForSpl):0):null,
      return_spl:task.id==='return'&&checks?checks.find(a=>a.id==='return_spl').value:null,
      shortcut_gain:task.id==='return'&&completedOK&&state.outbound>0?(state.outbound-(actualEnd-state.outbound))/state.outbound:null},
    perception:sensing,exploration:{new_cells:newCells,new_area_m2:area,unique_cells:state.unique,frontier_cells:frontier.size,revisit_streak:state.streak,oscillation_penalty:osc,loop_closed:loop},
    subgoals:{completed:state.completed,total:task.total,just_completed:state.completed>completed},events,...(checks?{verification:checks}:{})};
}
export function feet(scene,p) {
  const s=supportAt(scene,p.x,p.z,p.y);
  if(!s||Math.abs(s.y-p.y)>.35||!canStand(scene,s))throw new TypeError('Pose lacks clear, walkable support in the scene');
  return {x:p.x,y:s.y,z:p.z,yaw:p.yaw??0,pitch:p.pitch??0,floor:s.floor,cellId:s.cellId};
}
