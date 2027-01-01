import test from 'node:test';
import assert from 'node:assert/strict';
import {createEnv,parseTrace} from '../../../public/gyms/wfc-spatial/gym/env.js';
import {installAPI,registerGymTools} from '../../../public/gyms/wfc-spatial/gym/api.js';
import {normalizeAction,normalizeConfig,TASK_NAMES} from '../../../public/gyms/wfc-spatial/gym/contract.js';
import {createNavGraph} from '../../../public/gyms/wfc-spatial/core/navgraph.js';
const json=v=>JSON.parse(JSON.stringify(v));
const config={seed:'atelier · 42 🏛',sensors:[],complexity:1};
function surface(r){
  assert.deepEqual(Object.keys(r).sort(),['observation','reward','telemetry','terminated','truncated']);
  assert.deepEqual(Object.keys(r.observation).sort(),['collision','phase','step_index','task_prompt']);
  const t=r.telemetry;
  for(const [group,keys] of Object.entries({pose_gt:'x y z yaw pitch floor cell_id',kinematics:'requested_m actual_m efficiency collided collision_normal path_length_m floor_changed',
    navigation:'geodesic_dist_m geodesic_delta_m euclidean_dist_m elevation_diff_m progress_ratio optimal_path_m',perception:'target_in_los target_in_fov target_visible_ratio first_sighting visible_cells_count new_visible_cells',
    exploration:'new_cells new_area_m2 unique_cells frontier_cells revisit_streak oscillation_penalty loop_closed',subgoals:'completed total just_completed'}))for(const k of keys.split(' '))assert.ok(Object.hasOwn(t[group],k),`${group}.${k}`);
  assert.equal(r.reward,Object.values(t.reward_breakdown).reduce((a,b)=>a+b,0));
  if(r.terminated||r.truncated){assert.ok(t.verification.length);for(const a of t.verification)assert.deepEqual(Object.keys(a).sort(),['error','id','passed','score_0_1','target','tolerance','value']);}
  else assert.ok(!('verification' in t));
}
test('all three tasks return detached diagnostics, fail early STOP and respect budget',()=>{
  const env=createEnv(config);for(const task of TASK_NAMES){for(const stop of [false,true]){
    const r=env.reset({task,budget:1});surface(r);const last=env.step({type:stop?'STOP':'ACT'});surface(last);
    assert.equal(last.terminated,stop);assert.equal(last.truncated,!stop);assert.ok(last.telemetry.verification.some(a=>!a.passed));assert.throws(()=>env.step({type:'STOP'}),/ended/);
    last.telemetry.pose_gt.x=1000000;assert.notEqual(env.pose.x,1000000);
  }}
});
test('strict configuration and action validation; large seeds remain exact',()=>{
  assert.equal(normalizeConfig({seed:123456789012345678901234n}).seed,'123456789012345678901234');
  assert.equal(normalizeConfig({seed:'00042'}).seed,'00042');assert.equal(normalizeConfig({complexity:5}).budget,384);
  for(const c of [{task:'obsolete'},{complexity:0},{sensors:['gt']},{sensors:['rgb','rgb']},{unbounded:1},{res:[1280,1280]},{reward:{wrong:1}}])assert.throws(()=>normalizeConfig(c));
  const env=createEnv(config);env.reset();const snap=env.saveState();
  for(const a of [{type:'ACT',forward:5},{type:'ACT',yaw:NaN},{type:'ACT',pitch:null},{type:'ACT',sideways:0},{type:'SCAN',angles:[]},{type:'SUBMIT',answer:{x:0,y:0,z:0,yaw:0}},{type:'VELOCITY'}])assert.throws(()=>env.step(a));
  assert.deepEqual(env.saveState(),snap);assert.throws(()=>normalizeAction({type:'SUBMIT',answer:{x:0}},'relocalize'));
});
test('one physics trajectory for velocity and ACT, deterministic across checkpoint forks and JSON traces',()=>{
  const env=createEnv({...config,sensors:['odometry'],reward:{requested_m:-.1}}),start=env.reset();const fork=createEnv();assert.deepEqual(fork.loadState(json(env.saveState())),start);
  for(let i=0;i<6;i++){
    const r=env.step({type:'ACT',forward:1,strafe:.2,yaw:4});
    assert.deepEqual(r,fork.step({type:'VELOCITY',dt:.1,vz:10,vx:2,vyaw:40,vpitch:0},{realtime:true}));
    assert.ok(Math.abs(r.reward+.1*Math.hypot(1,.2))<1e-8);
  }
  const snap=json(env.saveState()),a={type:'ACT',forward:2.55,yaw:-87},b={type:'ACT',strafe:-1.6,yaw:120};
  const future=env.step(a);const trace=env.exportTrace();const encoded=env.exportTrace('jsonl');assert.deepEqual(env.verifyTrace(encoded),{ok:true,steps:7,trusted_origin:true});
  assert.deepEqual(env.exportTrace(),trace,'verification must not mutate active episode');
  assert.equal(env.replay(trace,3).telemetry.step_index,3);assert.deepEqual(env.replay(trace,7),future);assert.deepEqual(env.replay(encoded,7),future);
  env.loadState(snap);assert.deepEqual(env.step(a),future);env.loadState(snap);assert.deepEqual(env.step(b),fork.step(b));assert.equal(env.verifyTrace().trusted_origin,false);
  trace.steps[4].telemetry.kinematics.actual_m+=.25;assert.deepEqual(env.verifyTrace(trace),{ok:false,reason:'step_mismatch',step_index:5});
  const damaged=parseTrace(encoded);damaged.initial.pose.x+=.5;assert.equal(env.verifyTrace(damaged).reason,'initial_mismatch');assert.equal(env.verifyTrace('!').ok,false);
});
test('reported Unicode seed can reach its elevated monument using the exact SDK config',()=>{
  const env=createEnv(),r=env.reset({seed:'庭 / 18446744073709551631',sensors:['rgb','depth','normal','semantic','multi_cam','odometry'],res:[96,54]},{observe:false});
  assert.ok(r.telemetry.navigation.geodesic_dist_m>0&&r.telemetry.navigation.elevation_diff_m>0);
  assert.equal(env.saveState().config.seed,'庭 / 18446744073709551631');
});
test('state and empty JSONL traces are transportable; no DOM needed when sensors disabled',()=>{
  const api=installAPI({config,webmcp:false}).api,received=[];const off=api.subscribe(e=>received.push(e.type));api.reset();
  assert.deepEqual(parseTrace(api.exportTrace('jsonl')).steps,[]);const snap=api.saveState();api.step({type:'ACT',forward:2});api.loadState(snap);off();api.step({type:'ACT',yaw:15});
  assert.deepEqual(received,['reset','step','load']);assert.throws(()=>api.observe(['depth']),/WebGL2/);
  assert.throws(()=>api.loadState({...snap,generatedChunks:[[0,0],[1,0]]}));
});
test('WebMCP operates the shared episode without exposing trainer state',async()=>{
  const api=installAPI({config,webmcp:false}).api,tools=new Map(),unregister=registerGymTools(api,{modelContext:{registerTool(t,{signal}){tools.set(t.name,t);signal.addEventListener('abort',()=>tools.delete(t.name));}}});
  assert.deepEqual([...tools.keys()].sort(),['wfc_spatial_observe','wfc_spatial_reset','wfc_spatial_step']);
  const call=async(name,args)=>JSON.parse((await tools.get('wfc_spatial_'+name).execute(args)).structuredContent.result_json);
  assert.equal((await call('reset',{config_json:JSON.stringify(config)})).step_index,0);
  const out=await call('step',{action_json:'{"type":"ACT","yaw":23}'});assert.equal(out.observation.step_index,1);assert.ok(!('telemetry' in out));assert.ok(!('reward' in out));
  assert.deepEqual(await call('observe',{}),api.observe([]));await assert.rejects(call('observe',{sensor:'pose_gt'}));
  unregister();assert.equal(tools.size,0);
});
test('unbounded walk crosses a real seam and restores/validates the generated chunks',()=>{
  const env=createEnv({...config,unbounded:true,budget:512});env.reset();const {world}=env.inspect(),w=world.width*world.unit,z=(Math.floor(world.depth/2)+.5)*world.unit;
  const goal={x:w-.65,y:0,z,radius:0};let nav=createNavGraph(env.scenes),scenes=env.scenes;
  for(let n=0;n<200;n++){
    const p=env.pose;if(Math.hypot(p.x-goal.x,p.z-z)<.03)break;
    if(env.scenes!==scenes){scenes=env.scenes;nav=createNavGraph(scenes);}
    const next=nav.route(p,goal).waypoints.find(q=>Math.hypot(q.x-p.x,q.z-p.z)>.002);assert.ok(next,'route to portal');
    const dx=next.x-p.x,dz=next.z-p.z;env.step({type:'ACT',yaw:((Math.atan2(dx,-dz)*180/Math.PI-p.yaw+540)%360)-180,forward:Math.min(4,Math.hypot(dx,dz))});
  }
  const p=env.pose;assert.ok(Math.abs(p.x-goal.x)<.03);env.step({type:'ACT',yaw:((90-p.yaw+540)%360)-180,forward:3});assert.ok(env.pose.x>w);
  const checkpoint=json(env.saveState());assert.ok(checkpoint.generatedChunks.some(([x,z])=>x===1&&z===0));
  const other=createEnv();other.loadState(checkpoint);assert.deepEqual(other.step({type:'ACT',strafe:1}),env.step({type:'ACT',strafe:1}));assert.equal(env.verifyTrace().ok,true);
});
