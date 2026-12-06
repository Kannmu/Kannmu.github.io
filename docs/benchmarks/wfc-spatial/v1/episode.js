import {world, shortest, pathTo, metric, nodeType, PITCH, LEVEL, ROOM, LANE, DIR, random, hash, rounded as round} from './world.js';
import {colors, shapes, markID} from './render.js';
import {atlas} from './truth.js';
import {validate,sha,canonical} from './contract.js';

const wrap = a => round((a%360+360)%360);
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const center=n=>[n.x*PITCH,round(n.y*LEVEL),n.z*PITCH];
const delta=(a,b)=>a.map((v,i)=>round(v-b[i]));
const length=v=>round(Math.hypot(...v));
const navTasks=['nav_goal','vertical_nav','sensor_degraded'];
const label=(n,c)=>String(markID(n,...c.grid)-32);

function chooseTask(w,c) {
  const candidates=[...w.nodes.values()],r=random(`${c.v}|${c.seed}|exam|${c.task}`);
  const start=candidates[Math.floor(r()*candidates.length)], distances=shortest(w.nodes,start.id);
  let pool=candidates.filter(n=>n.id!==start.id);
  if(c.task==='vertical_nav' || c.task==='path_integration' && c.grid[2]>1) pool=pool.filter(n=>n.y!==start.y);
  if(c.task==='perspective_qa')pool=pool.filter(n=>distances.dist.get(n.id)<=30);
  pool.sort((a,b)=>distances.dist.get(a.id)-distances.dist.get(b.id));
  const quantile={easy:.12,standard:.48,hard:.85}[c.difficulty];
  const goal=pool[Math.min(pool.length-1,Math.floor(pool.length*(quantile+r()*.12)))];
  goal.mark=true;
  const minNodes=c.task==='map_recon'?Math.min(candidates.length,Math.max(2,Math.min(Math.floor(c.budget/3),{easy:4,standard:8,hard:16}[c.difficulty]))):0;
  const name=label(goal,c), description=`${name} (${colors[goal.variant%5]}, ${shapes[(goal.variant>>>8)%3]})`;
  const descriptions={nav_goal:`Find marker ${description} and STOP at its room centre.`,vertical_nav:`Change floors to reach marker ${description}. STOP at its room centre.`,sensor_degraded:`Using limited sensors, find marker ${description} and STOP at its room centre.`,path_integration:`Visit marker ${description}. There, submit the vector from your feet to the start in world metres and the bearing to start (north=0°, clockwise). Alternatively return to the start and STOP.`,perspective_qa:`Find marker ${description}. Is its floor above, below or level with the starting floor?`,map_recon:`Visit at least ${minNodes} rooms. Reconstruct all visited rooms and their connecting passages in metres relative to the start, with world axes. Mark unnumbered rooms with null.`};
  const format={path_integration:'{"vector":[dx,dy,dz],"heading":degrees}',perspective_qa:'{"answer":"above"|"below"|"level"}',map_recon:'{"nodes":[{"at":[x,y,z],"type":"dead-end|corner|straight|junction|cross","landmark":string|null}],"edges":[[[x,y,z],[x,y,z]]]}'};
  const direction=start.links.findIndex(Boolean);
  return {start,goal,route:pathTo(distances.prev,goal.id),opt:distances.dist.get(goal.id),yaw:['map_recon','path_integration'].includes(c.task)?0:90*direction,prompt:{task:c.task,text:descriptions[c.task]+(['map_recon','path_integration'].includes(c.task)?' You start facing north (−Z).':''),target:c.task==='map_recon'?null:name,min_nodes:minNodes,answer_format:format[c.task]??'STOP'}};
}
function graphAnswer(w,visited,start,c){
  const coord=n=>delta(center(n),center(start));
  const nodes=[],edges=[];
  for(const id of visited){const n=w.nodes.get(id);nodes.push({at:coord(n),type:nodeType(n),landmark:n.mark?label(n,c):null});
    for(const neighbor of n.links)if(neighbor && neighbor>id && visited.has(neighbor))edges.push([coord(n),coord(w.nodes.get(neighbor))]);}
  return {nodes,edges};
}
function graphTokens(answer){return new Set([...answer.nodes.map(n=>'node:'+canonical(n)),...answer.edges.map(e=>'edge:'+e.map(canonical).sort().join('|'))]);}
function localPoint(n,x,z){
  const dx=x-n.x*PITCH,dz=z-n.z*PITCH,ax=Math.abs(dx),az=Math.abs(dz),rad=.14;
  if(ax<=ROOM-rad && az<=ROOM-rad){
    if(dx< -ROOM+.75+rad && dz< -ROOM+.75+rad)return null;
    if(n.variant%5===0 && Math.abs(dx-1.16)<.21+rad && Math.abs(dz+1.18)<.21+rad)return null;
    if(n.mark && Math.abs(dx+1.13)<.46+rad && Math.abs(dz-1.13)<.46+rad)return null;
    return n.y*LEVEL;
  }
  const dir=ax>az?(dx>0?1:3):(dz>0?2:0),edge=n.links[dir];
  if(!edge || Math.min(ax,az)>LANE-rad || Math.max(ax,az)>PITCH/2+.00001)return null;
  const rise=(Number(edge.split(',')[1])-n.y)*LEVEL;
  return round(n.y*LEVEL+rise*Math.max(0,Math.max(ax,az)-ROOM)/(PITCH-2*ROOM));
}
export function episode(c,defs,draw,capture) {
  const w=world(c),task=chooseTask(w,c),{start,goal}=task;
  w.light=hash(`${c.seed}|light`)%360;
  let p={node:start.id,x:start.x*PITCH,y:round(start.y*LEVEL),z:start.z*PITCH,yaw:task.yaw,pitch:c.pitch};
  const steps=[],poses=[{...p}],visited=new Set([p.node]),frames=[],noise=[0,0,0,0],noiseR=random(`${c.seed}|drift`);
  let collision=false,hits=0,travel=0,reason=null,answer=null,report=null,hitGoal=false,deadSince=null,extra=0,excursions=0;
  const finishHash=sha(c);
  function visit(n){if(p.node===n.id)return;
    if(deadSince!==null){extra+=Math.max(0,steps.length-deadSince-1);excursions++;deadSince=null;}
    p.node=n.id;visited.add(n.id);if(n.links.filter(Boolean).length===1)deadSince=steps.length;
  }
  function snap(dir){const n=w.nodes.get(p.node),k=n.links[dir];if(!k){collision=true;return;}const next=w.ensure(k);travel=round(travel+metric(n,next));visit(next);[p.x,p.y,p.z]=center(next);}
  function slide(x,z){
    let n=w.nodes.get(p.node);const dx=x-n.x*PITCH,dz=z-n.z*PITCH;
    if(Math.max(Math.abs(dx),Math.abs(dz))>PITCH/2){const dir=Math.abs(dx)>Math.abs(dz)?(dx>0?1:3):(dz>0?2:0);if(!n.links[dir])return false;n=w.ensure(n.links[dir]);}
    const y=localPoint(n,x,z);if(y===null)return false;
    travel=round(travel+Math.hypot(x-p.x,y-p.y,z-p.z));visit(n);p.x=x;p.y=y;p.z=z;return true;
  }
  function drive(a){const count=Math.ceil(a.dt*60);
    for(let i=0;i<count;i++){
      const dt=Math.min(1/60,a.dt-i/60);
      p.yaw=wrap(p.yaw+a.angular_velocity*dt);p.pitch=round(clamp(p.pitch+a.pitch_delta*dt/a.dt,-60,60));
      const angle=p.yaw*Math.PI/180,x=round(p.x+Math.sin(angle)*a.linear_velocity*dt),z=round(p.z-Math.cos(angle)*a.linear_velocity*dt);
      if(!slide(x,z)){collision=true;if(x!==p.x)slide(x,p.z);if(z!==p.z)slide(p.x,z);}
    }
  }
  const atlases=new Map();
  function cacheTruth(){if(w.chunks.size===atlases.size)return;
    for(const chunk of w.chunks)if(!atlases.has(chunk)){const [cx,cz]=chunk.split(',').map(Number);
      const part=[...w.nodes.values()].filter(n=>Math.floor(n.x/c.grid[0])===cx && Math.floor(n.z/c.grid[1])===cz);
      atlases.set(chunk,atlas(c,part,cx,cz));}}
  cacheTruth();
  function prep(){if(c.extent==='unbounded'){const n=w.nodes.get(p.node);for(const id of n.links)if(id)w.ensure(id);}}
  function paint(mode='rgb',offset=0){prep();cacheTruth();draw(w,c,p,mode,offset);}
  function observe(channels=c.obs,display=true){
    if(!Array.isArray(channels)||channels.some(k=>!c.obs.includes(k)))throw Error('Observation channel is not enabled.');
    const out={};let lastPass=null;
    for(const k of channels){
      if(k==='step_index'){out.step_index=steps.length;out.remaining=c.budget-steps.length;}
      else if(k==='collision')out.collision=collision;
      else if(k==='task_prompt')out.task_prompt=structuredClone(task.prompt);
      else if(k==='odometry')out.odometry={position:delta([p.x,p.y,p.z],center(start)).map((x,i)=>round(x+noise[i])),heading:wrap(p.yaw-task.yaw+noise[3])};
      else if(k==='multi_cam')out.multi_cam=c.camera_angles.map(angle=>{paint('rgb',angle);lastPass=angle===0?'rgb':'side';return capture();});
      else {paint(k);lastPass=k;out[k]=capture();}
    }
    if(display && !c.batch_mode && c.obs.includes('rgb') && lastPass!=='rgb')paint();
    return out;
  }
  function distanceTo(n){
    // Attach a continuous pose to its closest point on an incident 3D
    // centreline polyline. Dijkstra considers BOTH ends, also in a loop.
    const current=w.nodes.get(p.node),{dist}=shortest(w.nodes,n.id),u=center(current),point=[p.x,p.y,p.z];
    if(p.x===u[0] && p.y===u[1] && p.z===u[2])return dist.get(current.id);
    let nearest=Infinity,best=Infinity;
    for(let d=0;d<4;d++){
      const k=current.links[d];if(!k||!dist.has(k))continue;
      const [dx,dz]=DIR[d],next=w.nodes.get(k),v=center(next),knots=[u,[u[0]+dx*ROOM,u[1],u[2]+dz*ROOM],[v[0]-dx*ROOM,v[1],v[2]-dz*ROOM],v];
      const full=metric(current,next);let along=0;
      for(let j=1;j<knots.length;j++){
        const a=knots[j-1],axis=delta(knots[j],a),len=Math.hypot(...axis),t=clamp(axis.reduce((sum,z,i)=>sum+z*(point[i]-a[i]),0)/(len*len),0,1);
        const off=round(Math.hypot(...point.map((z,i)=>z-a[i]-t*axis[i]))),s=along+t*len;
        if(off<=nearest){const cost=off+Math.min(s+dist.get(current.id),Math.max(0,full-s)+dist.get(k));
          best=off<nearest?cost:Math.min(best,cost);nearest=off;}
        along+=len;
      }
    }return round(best);

  }
  async function evaluate(){
    if(report)return structuredClone(report);
    reason??='EVALUATE';
    let expected=null,selGoal=goal,optimal=task.opt,path=task.route;
    const m={SR:0,SPL:null,DTG:null,L_star_m:null,path_length_m:travel,collision_rate:round(hits/(steps.length||1)),exploration_coverage:c.extent==='bounded'?round(visited.size/w.nodes.size):null,backtrack_efficiency:excursions?round(extra/excursions):null,position_error_m:null,heading_error_deg:null,topology_precision:null,topology_recall:null,topology_f1:null,qa_accuracy:null};
    if(navTasks.includes(c.task))m.SR=+(reason==='STOP' && p.node===goal.id && length(delta([p.x,p.y,p.z],center(goal)))<=c.radius);
    else if(c.task==='path_integration'){
      const vector=delta(center(start),[p.x,p.y,p.z]),heading=wrap(Math.atan2(vector[0],-vector[2])*180/Math.PI);expected={vector,heading};
      if(answer){m.position_error_m=length(delta(answer.vector,vector));m.heading_error_deg=round(Math.abs(wrap(answer.heading-heading+180)-180));m.SR=+(p.node===goal.id && length(delta([p.x,p.y,p.z],center(goal)))<=c.radius && m.position_error_m<=c.radius && m.heading_error_deg<=15);}
      else {selGoal=start;optimal=round(2*optimal);path=[...path,...path.slice(0,-1).reverse()];m.SR=+(reason==='STOP' && hitGoal && p.node===start.id && length(delta([p.x,p.y,p.z],center(start)))<=c.radius);}
    }else if(c.task==='perspective_qa'){expected={answer:goal.y>start.y?'above':goal.y<start.y?'below':'level'};m.qa_accuracy=+(answer?.answer===expected.answer);m.SR=m.qa_accuracy;}
    else {expected=graphAnswer(w,visited,start,c);const gt=graphTokens(expected),pred=answer?graphTokens(answer):new Set(),matched=[...pred].filter(k=>gt.has(k)).length;
      m.topology_precision=round(matched/(pred.size||1));m.topology_recall=round(matched/gt.size);m.topology_f1=round(2*matched/(gt.size+pred.size));m.SR=+(reason==='SUBMIT_ANSWER' && visited.size>=task.prompt.min_nodes && m.topology_f1===1);}
    if(navTasks.includes(c.task)||c.task==='path_integration'){m.DTG=distanceTo(selGoal);m.L_star_m=optimal;m.SPL=round(m.SR*optimal/Math.max(travel,optimal));}
    const config_hash=await finishHash,trace_sha256=await sha({config_hash,steps,poses,reason});
    report={benchmark_version:c.v,config_hash,trace_sha256,seed:c.seed,timestamp:new Date().toISOString(),steps:steps.length,reason,task:c.task,metrics:m,truth:{start:start.id,goal:selGoal.id,expected,optimal_route:path}};return structuredClone(report);
  }
  function checkAnswer(a){validate(a,defs.answer,defs);if(c.task==='path_integration' && a.vector || c.task==='perspective_qa' && 'answer'in a || c.task==='map_recon' && a.nodes)return;throw Error('Answer format does not match this task.');}
  async function step(raw){
    if(reason)throw Error('Episode is finished. Call reset.');validate(raw,defs.action,defs,'action');
    const a=typeof raw==='string'?{type:raw}:structuredClone(raw),t=a.type;
    if(t==='SUBMIT_ANSWER')checkAnswer(a.answer);
    if(t==='MOVE_BACKWARD'&&!c.backward)throw Error('Backward movement disabled.');
    if(!['STOP','SUBMIT_ANSWER'].includes(t) && (c.action==='continuous')!==(!t))throw Error('Action does not match control mode.');
    collision=false;
    if(!t)drive(a);else if(t==='STOP')reason=t;else if(t==='SUBMIT_ANSWER'){answer=a.answer;reason=t;}
    else if(t.startsWith('MOVE')){const heading=wrap(p.yaw+(t==='MOVE_BACKWARD'?180:0));const dir=Math.round(heading/90)%4;
      if(Math.abs((heading-dir*90+540)%360-180)>35)collision=true;else snap(dir);}
    else if(t.startsWith('TURN'))p.yaw=wrap(p.yaw+(t==='TURN_RIGHT'?c.turn:-c.turn));
    else p.pitch=clamp(p.pitch+(t==='LOOK_UP'?15:-15),-60,60);
    if(p.node===goal.id && length(delta([p.x,p.y,p.z],center(goal)))<=c.radius)hitGoal=true;
    if(collision)hits++;steps.push({action:a,collision});poses.push({...p});
    if(c.noise)for(let i=0;i<4;i++){const gaussian=Math.sqrt(-2*Math.log(Math.max(1e-12,noiseR())))*Math.cos(2*Math.PI*noiseR());noise[i]=round(noise[i]+gaussian*c.noise);}
    if(steps.length>=c.budget)reason??='BUDGET';
    const observation=observe();if(c.embed_frames)frames.push(structuredClone(observation));
    return {observation,done:!!reason,info:{status:reason?'FINISHED':'RUNNING'}};
  }
  async function exportTrace({include_truth=false,compact=false}={}){if(!reason)throw Error('Trace is sealed while RUNNING.');const evaluation=await evaluate();if(compact)return structuredClone({config:c,actions:steps.map(s=>s.action),reason,timestamp:evaluation.timestamp,trace_sha256:evaluation.trace_sha256});if(include_truth)cacheTruth();return structuredClone({config:c,steps,poses,evaluation,...(include_truth?{atlases:[...atlases.values()]}:{}),nodes:[...w.nodes.values()].map(n=>({id:n.id,links:n.links,mark:n.mark?label(n,c):null})),...(c.embed_frames?{frames}:{})});}
  function initial(){const obs=observe();if(c.embed_frames)frames.push(structuredClone(obs));return obs;}
  return {initial,observe,step,evaluate,exportTrace,async submit(a){await step({type:'SUBMIT_ANSWER',answer:a});return evaluate();}};
}
