import {generateWorld} from '../core/wfc3d.js';
import {buildScene} from '../core/mesh-builder.js';
import {move} from '../core/physics.js';
import {createNavGraph,inGoalRegion} from '../core/navgraph.js';
import {Renderer,CAMERA_DEFAULTS} from '../core/renderer.js';
import {normalizeAction,normalizeConfig,normalizeChannels,CAMERA_ANGLES} from './contract.js';
import {activeTarget,createTask,prompt,relativePose,wrap} from './tasks.js';
import {createVerifier,feet,settle} from './verifier.js';
import {composeReward} from './reward.js';

const clone=structuredClone;
const key=(x,z)=>`${x},${z}`;
const sortChunks=(a,b)=>a[0]-b[0]||a[1]-b[1];
const canonical=v=>v!==null&&typeof v==='object'?Array.isArray(v)?`[${v.map(canonical)}]`:`{${Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k]))}}`:JSON.stringify(v);
export function parseTrace(input) {
  let t=input;
  if(typeof input==='string'){
    if(input.length>128*1024*1024)throw new RangeError('Trace exceeds 128 MiB');
    const source=input.trim();try{t=JSON.parse(source);}catch{const [header,...steps]=source.split(/\r?\n/).map(x=>JSON.parse(x));t={...header,steps};}
    if(t?.initial&&!Object.hasOwn(t,'steps')&&/\n\s*$/.test(input))t={...t,steps:[]};
  }
  if(!t?.initial||!t.config||!Array.isArray(t.steps)||t.steps.length>100000)throw new TypeError('Expected config, initial snapshot and ordered trace steps');
  return t;
}
function navigable(nav) {
  const s=nav.validate();
  return s.nodes>0&&s.reached/s.nodes>=.98&&s.crossLayer&&s.hasVerticalLoop;
}
function bake(config,x,z) {
  let cause;
  for(let attempt=0;attempt<5;attempt++) {
    try {
      // Retry the same requested seed deterministically with independent
      // candidate streams, without changing episode identity or seam locations.
      const candidate=attempt?{...config,generationAttempt:attempt}:config;
      const world=generateWorld(candidate,x,z),scene=buildScene(world),nav=createNavGraph([scene]);
      if(!navigable(nav))throw new Error('Baked navigation lacks connectivity or a vertical cycle');
      if(!x&&!z){
        const spawn=feet([scene],scene.spawn??scene.home);
        if(!Number.isFinite(nav.distance(spawn,{...scene.home,radius:1.4}))||scene.monoliths.length<2||!scene.monoliths.every(m=>Number.isFinite(nav.distance(spawn,{...m,radius:1.4}))))throw new Error('No walkable route from spawn to a required ring');
      }
      return {entry:{world,scene},nav};
    } catch(error){cause=error;}
  }
  throw new Error(`No valid baked navigation for chunk (${x},${z}): ${cause.message}`,{cause});
}
function geometry(config,coords=[[0,0]],reuse=null) {
  const chunks=new Map(),same=reuse&&['seed','complexity','unbounded'].every(k=>config[k]===reuse.config[k]);let single;
  for(const [x,z] of coords){const k=key(x,z),cached=same&&reuse.chunks.get(k);
    if(cached){chunks.set(k,cached);continue;}
    const baked=bake(config,x,z);chunks.set(k,baked.entry);if(coords.length===1)single=baked.nav;
  }
  const scenes=[...chunks.values()].map(c=>c.scene);
  const nav=same&&chunks.size===reuse.chunks.size&&[...chunks.keys()].every(k=>reuse.chunks.has(k))?reuse.nav:single??createNavGraph(scenes);
  if(!navigable(nav))throw new Error('Generated chunks do not form a connected walkable building');
  return {chunks,scenes,nav};
}
function coordinate(e,p) {
  const w=e.chunks.get('0,0').world;
  return [Math.floor((p.x-w.originX)/(w.width*w.unit)),Math.floor((p.z-w.originZ)/(w.depth*w.unit))];
}
function stream(e,p) {
  if(!e.config.unbounded)return;
  const [x,z]=coordinate(e,p),base=e.chunks.get('0,0').world,tileX=base.width*base.unit,tileZ=base.depth*base.unit;
  const dx=p.x-base.originX-x*tileX,dz=p.z-base.originZ-z*tileZ,midX=(Math.floor(base.width/2)+.5)*base.unit,midZ=(Math.floor(base.depth/2)+.5)*base.unit;
  // Generate before a maximal ACT can cross an open seam. Solid exterior
  // walls are not portals and do not require loading the entire neighbourhood.
  const margin=6.5,wanted=[[x,z]];
  if(Math.abs(dz-midZ)<margin+base.unit/2){if(dx<margin)wanted.push([x-1,z]);if(tileX-dx<margin)wanted.push([x+1,z]);}
  if(Math.abs(dx-midX)<margin+base.unit/2){if(dz<margin)wanted.push([x,z-1]);if(tileZ-dz<margin)wanted.push([x,z+1]);}
  const added=wanted.filter(([cx,cz])=>!e.chunks.has(key(cx,cz)));
  if(added.length){const ordered=[...e.chunks.values()].map(c=>[c.world.chunkX,c.world.chunkZ]).concat(added).sort(sortChunks);Object.assign(e,geometry(e.config,ordered,e));}
}
function validSnapshot(s) {
  if(!s||!s.config||!s.pose||!s.state||!s.telemetry||!Array.isArray(s.trajectory)||!Array.isArray(s.generatedChunks)||!s.generatedChunks.length||s.generatedChunks.length>100001||
    s.generatedChunks.some(a=>!Array.isArray(a)||a.length!==2||a.some(n=>!Number.isSafeInteger(n)||Math.abs(n)>100001))||
    !s.generatedChunks.some(([x,z])=>!x&&!z)||s.generatedChunks.length!==new Set(s.generatedChunks.map(a=>key(...a))).size||
    !['x','y','z','yaw','pitch','floor'].every(k=>Number.isFinite(s.pose[k]))||!Number.isInteger(s.stepIndex)||s.stepIndex<0||s.telemetry.step_index!==s.stepIndex||
    s.trajectory.length!==s.stepIndex+1||!Number.isFinite(s.reward)||typeof s.terminated!=='boolean'||typeof s.truncated!=='boolean'||s.terminated&&s.truncated||
    !s.state.visits||!s.state.edges||!s.state.seen||!s.state.sightings||!Array.isArray(s.state.lastCells)||!Number.isInteger(s.state.completed))throw new TypeError('Invalid environment snapshot');
  const last=s.trajectory.at(-1),truth=s.telemetry.pose_gt;
  if(!last||!truth||['x','y','z','yaw','pitch','floor'].some(k=>last[k]!==s.pose[k]||truth[k]!==s.pose[k])||
    s.pose.cellId!==last.cellId||s.pose.cellId!==truth.cell_id||s.telemetry.phase!==s.state.phase||
    s.state.completed!==s.telemetry.subgoals?.completed||s.state.unique!==Object.keys(s.state.visits).length||
    s.state.unique!==s.telemetry.exploration?.unique_cells||s.telemetry.kinematics?.path_length_m!==s.state.path||
    Boolean(s.telemetry.verification)!==(s.terminated||s.truncated)||s.generatedChunks.length>3*(s.stepIndex+1)+1||
    !s.telemetry.reward_breakdown||Object.values(s.telemetry.reward_breakdown).reduce((a,b)=>a+b,0)!==s.reward)throw new TypeError('Inconsistent snapshot records');
}
export class WFCSpatialEnv {
  #defaults;#e=null;#initial;#steps=[];#renderer=new WeakMap();#sensor=null;#source=null;#cachedTrace=null;#view=null;#bound=new WeakMap();
  constructor(config={}){this.#defaults=normalizeConfig(config);}
  #active(){if(!this.#e)throw new Error('Call reset or loadState before using the gym');return this.#e;}
  get config(){return clone(this.#e?.config??this.#defaults);}
  get pose(){return clone(this.#active().pose);}
  get scenes(){return this.#active().scenes;}
  get visibleScenes(){
    const e=this.#active(),[x,z]=coordinate(e,e.pose),id=key(x,z);
    if(this.#view?.all===e.scenes&&this.#view.id===id)return this.#view.active;
    const w=e.chunks.get('0,0').world,dx=w.width*w.unit,dz=w.depth*w.unit;
    // Distance between entire chunk footprints, not their centres. Any scene
    // within the camera's far plane anywhere in this anchor chunk is retained;
    // a one-module margin covers edges, protrusions and nearby shadow casters.
    const active=[...e.chunks.values()].filter(({world:c})=>Math.hypot(Math.max(0,Math.abs(c.chunkX-x)-1)*dx,Math.max(0,Math.abs(c.chunkZ-z)-1)*dz)<=CAMERA_DEFAULTS.far+w.unit).map(c=>c.scene);
    this.#view={all:e.scenes,id,active};return active;
  }
  #bind(renderer){const active=this.visibleScenes;if(this.#bound.get(renderer)!==active){renderer.setScene(active);this.#bound.set(renderer,active);}}
  get scene(){const e=this.#active();return e.chunks.get(key(...coordinate(e,e.pose)))?.scene??e.chunks.get('0,0').scene;}
  #preflight(config,options,scan=false){if(options.observe!==false&&(scan||config.sensors.some(s=>s!=='odometry')))this.#device();}
  reset(config={},options={}){
    const normalized=normalizeConfig({...this.#defaults,...config,...(config.complexity!==undefined&&config.budget===undefined?{budget:undefined}:{})});
    this.#preflight(normalized,options);
    const g=geometry(normalized,[[0,0]],this.#e),task=createTask(normalized,g.chunks.get('0,0').scene),pose=feet(g.scenes,task.spawn);
    const e={...g,task,config:normalized,pose,trajectory:[pose],scan:null,stepIndex:0,terminated:false,truncated:false,odometry:{strafe_m:0,forward_m:0,vertical_m:0,yaw_deg:0,pitch_deg:0}};
    stream(e,pose);e.state=createVerifier(task,e.nav);this.#settle(e,{});this.#e=e;this.#branch();return this.#result(options);
  }
  #settle(e,params){e.telemetry=settle(e,params);const r=composeReward(e.telemetry,e.config.reward,e.stepIndex===0);e.reward=r.reward;e.telemetry.reward_breakdown=r.reward_breakdown;}
  step(input,options={}){const result=this.#advance(input,options);this.#source=null;this.#cachedTrace=null;return result;}
  #advance(input,options){
    const e=this.#active();if(e.terminated||e.truncated)throw new Error('Episode ended; reset or load a running snapshot');
    const action=normalizeAction(input,e.task.id,options.realtime===true),before=e.pose;this.#preflight(e.config,options,action.type==='SCAN');let p={...before},travel=0,motion={};const samples=[];
    if(action.type==='ACT'){
      p.yaw=wrap(p.yaw+action.yaw);p.pitch=Math.max(-85,Math.min(85,p.pitch+action.pitch));
      if(action.forward||action.strafe){
        stream(e,p);
        let count=e.state.completed,next=activeTarget(e.task,e.state);
        const stopWhen=q=>{if(!next||!inGoalRegion(q,next))return false;count++;next=e.task.checkpoints[count];return count===e.task.total;};
        const m=move(e.scenes,p,{distance:action.forward,strafe:action.strafe,slide:true,stopWhen,
          onSample:(q,t)=>samples.push({p:{...q,yaw:p.yaw,pitch:p.pitch},travel:t})});
        p=m.pose;motion=m.kinematics;travel=m.travel3d;
      }
    }
    stream(e,p);e.scan=action.type==='SCAN'?action.angles:null;e.pose=p;e.stepIndex++;
    this.#settle(e,{action,before,samples,motion,travel});
    const local=relativePose({...before,yaw:p.yaw},p);
    e.odometry=e.telemetry.events.includes('RELOCATED')?null:{strafe_m:local.x,forward_m:local.z,vertical_m:local.y,yaw_deg:wrap(p.yaw-before.yaw),pitch_deg:p.pitch-before.pitch};
    e.trajectory.push(e.odometry===null?{...e.pose,breakBefore:true}:e.pose);
    this.#steps.push({action,reward:e.reward,terminated:e.terminated,truncated:e.truncated,telemetry:e.telemetry});return this.#result(options);
  }
  #device(canvas){
    if(!canvas){if(this.#sensor)return this.#sensor;
      if(typeof OffscreenCanvas!=='undefined'){try{this.#sensor=new Renderer(new OffscreenCanvas(1,1),{headless:true});}catch(error){if(typeof document==='undefined')throw error;}}
      if(!this.#sensor){if(typeof document==='undefined')throw new Error('Image observations require WebGL2; use sensors: [] for logic-only operation');this.#sensor=new Renderer(document.createElement('canvas'),{headless:true});}
      return this.#sensor;
    }
    let r=this.#renderer.get(canvas);if(!r){r=new Renderer(canvas);this.#renderer.set(canvas,r);}return r;
  }
  releaseRenderer(canvas){this.#renderer.get(canvas)?.dispose();this.#renderer.delete(canvas);}
  render(canvas,channel='rgb',angle=0){const e=this.#active(),r=this.#device(canvas);this.#bind(r);r.draw({...e.pose,yaw:wrap(e.pose.yaw+angle)},e.config.fov,channel==='multi_cam'?'rgb':channel);}
  observe(sensors){const e=this.#active(),channels=normalizeChannels(sensors??e.config.sensors);
    const obs={task_prompt:prompt(e.task,e.state),phase:e.state.phase,step_index:e.stepIndex,collision:e.telemetry.kinematics.collided};let r;
    const frame=(ch,angle)=>{if(!r){r=this.#device();this.#bind(r);}return r.capture({...e.pose,yaw:wrap(e.pose.yaw+angle)},ch,e.config.res,e.config.fov);};
    for(const ch of channels){if(ch==='odometry')obs.odometry=clone(e.odometry);else if(ch==='multi_cam')obs.multi_cam=(e.scan??CAMERA_ANGLES).map(angle=>({...frame('rgb',angle),yaw_offset_deg:angle}));else obs[ch]=frame(ch,0);}
    return obs;
  }
  #result(options={}){const e=this.#active(),channels=options.observe===false?[]:[...new Set([...e.config.sensors,...(e.scan?['multi_cam']:[])])];return {observation:this.observe(channels),reward:e.reward,terminated:e.terminated,truncated:e.truncated,telemetry:clone(e.telemetry)};}
  saveState(){const {chunks,scenes,nav,task,...data}=this.#active();return clone({...data,generatedChunks:[...chunks.values()].map(c=>[c.world.chunkX,c.world.chunkZ]).sort(sortChunks)});}
  #restore(s){validSnapshot(s);const cfg=normalizeConfig(s.config);if(s.stepIndex>cfg.budget||(!cfg.unbounded&&s.generatedChunks.length!==1))throw new TypeError('Snapshot does not match config');
    const {generatedChunks,...data}=clone(s),g=geometry(cfg,generatedChunks.sort(sortChunks),this.#e),task=createTask(cfg,g.chunks.get('0,0').scene);
    const legal=feet(g.scenes,data.pose);if(legal.cellId!==data.pose.cellId||legal.floor!==data.pose.floor||Math.abs(legal.y-data.pose.y)>.01)throw new TypeError('Snapshot pose disagrees with terrain');
    this.#e={...data,...g,task,config:cfg};}
  #branch(){this.#initial=this.saveState();this.#steps=[];this.#source=null;this.#cachedTrace=null;}
  loadState(snapshot,options={}){validSnapshot(snapshot);this.#preflight(normalizeConfig(snapshot.config),options,Boolean(snapshot.scan));this.#restore(snapshot);this.#branch();return this.#result(options);}
  exportTrace(format){this.#active();const trace={config:this.#initial.config,initial:this.#initial,steps:this.#steps};if(format===undefined)return clone(trace);
    if(format==='json')return JSON.stringify(trace);if(format==='jsonl')return [JSON.stringify({config:trace.config,initial:trace.initial}),...trace.steps.map(v=>JSON.stringify(v))].join('\n')+'\n';throw new TypeError('Trace format must be json or jsonl');}
  replay(input,count,options={}){
    const same=this.#source===input&&this.#cachedTrace,t=same?this.#cachedTrace:clone(parseTrace(input)),n=count??t.steps.length;
    if(!Number.isInteger(n)||n<0||n>t.steps.length)throw new RangeError('Trace frame outside recorded steps');
    if(!same||this.#steps.length>n){if(canonical(t.initial.config)!==canonical(t.config))throw new TypeError('Trace config mismatch');this.#restore(t.initial);this.#branch();this.#source=input;this.#cachedTrace=t;}
    for(let i=this.#steps.length;i<n;i++)this.#advance(t.steps[i].action,{observe:false});return this.#result(options);
  }
  verifyTrace(input){try{
    const t=parseTrace(input??this.exportTrace());if(canonical(t.config)!==canonical(t.initial.config))return {ok:false,step_index:0,reason:'config_mismatch'};
    const fork=new WFCSpatialEnv(t.config),root=t.initial.stepIndex===0;
    // Immutable baked geometry can be shared, but never trust the recorded
    // episode state or the trace's reward/verification output as replay input.
    fork.#e=this.#e;
    if(root){fork.reset({},{observe:false});if(canonical(fork.saveState())!==canonical(t.initial))return {ok:false,step_index:0,reason:'initial_mismatch'};}
    else fork.loadState(t.initial,{observe:false});
    for(let i=0;i<t.steps.length;i++){fork.#advance(t.steps[i].action,{observe:false});if(canonical(fork.#steps[i])!==canonical(t.steps[i]))return {ok:false,step_index:t.initial.stepIndex+i+1,reason:'step_mismatch'};}
    return {ok:true,steps:t.steps.length,trusted_origin:root};
  }catch(error){return {ok:false,reason:'invalid_trace',message:error.message};}}
  inspect(){const e=this.#active(),c=e.chunks.get(key(...coordinate(e,e.pose)))??e.chunks.get('0,0'),target=activeTarget(e.task,e.state);
    return {world:c.world,scene:c.scene,scenes:e.scenes,worlds:[...e.chunks.values()].map(x=>x.world),pose:{...e.pose},home:{...e.task.home},spawn:{...e.task.spawn},target:target?{...target}:null,
      task:e.task.id,path:target?e.nav.route(e.pose,target).waypoints:[],trajectory:clone(e.trajectory),visited:Object.fromEntries(Object.entries(e.state.visits).map(([k,v])=>[k,v.count])),
      telemetry:clone(e.telemetry),traceLength:this.#steps.length,fov:e.config.fov,phase:e.state.phase};}
}
export function createEnv(config={}){return new WFCSpatialEnv(config);}
