import test from 'node:test';
import assert from 'node:assert/strict';
import {createEnv} from '../../../public/gyms/wfc-spatial/gym/env.js';
import {createNavGraph} from '../../../public/gyms/wfc-spatial/core/navgraph.js';
import {relativePose,wrap} from '../../../public/gyms/wfc-spatial/gym/tasks.js';
const config={seed:'42',sensors:[],complexity:2,budget:512};
// Oracle is confined to this trainer/test. It can only issue the same ACT as a
// blind policy: no teleport fixtures and no marking a subgoal by editing state.
function advance(env,path){
  const p=env.pose,next=path.find(q=>Math.hypot(q.x-p.x,q.z-p.z)>.002);assert.ok(next,`No next point from ${JSON.stringify(p)}`);
  const dx=next.x-p.x,dz=next.z-p.z;
  return env.step({type:'ACT',yaw:wrap(Math.atan2(dx,-dz)*180/Math.PI-p.yaw),forward:Math.min(4,Math.hypot(dx,dz))});
}
function run(env){const outcomes=[];let r;for(let i=0;i<510;i++){r=advance(env,env.inspect().path);outcomes.push(r);if(r.terminated||r.truncated)break;}assert.ok(r.terminated&&!r.truncated);return outcomes;}
test('find executes ordered ring visits and automatically terminates on geometry',()=>{
  const env=createEnv({...config,complexity:4});env.reset();const outcomes=run(env),last=outcomes.at(-1);
  assert.equal(outcomes.filter(r=>r.telemetry.events.includes('REACHED_MONOLITH')).length,2);
  assert.ok(outcomes.some(r=>r.telemetry.events.includes('ENTERED_NEW_FLOOR')));
  assert.equal(last.telemetry.subgoals.completed,2);assert.ok(last.telemetry.verification.every(a=>a.passed));assert.ok(last.telemetry.navigation.spl>.6);
  assert.ok(last.telemetry.verification.find(a=>a.id==='entered_final_ring').error<=1.40001);
});
test('a long final action stops physically at first ring entry, not beyond it',()=>{
  const env=createEnv(config);env.reset();
  for(let n=0;n<200;n++){
    const {path,target,pose:p}=env.inspect(),tail=path.at(-1),d=Math.hypot(tail.x-p.x,tail.z-p.z);
    if(path.length===2&&d<3.75){
      const r=env.step({type:'ACT',yaw:wrap(Math.atan2(tail.x-p.x,p.z-tail.z)*180/Math.PI-p.yaw),forward:4});
      assert.ok(r.terminated);const end=r.telemetry.pose_gt;
      assert.ok(Math.hypot(end.x-target.x,end.z-target.z)<=1.4+1e-8&&Math.abs(end.y-target.y)<=.35+1e-8);
      assert.ok(r.telemetry.kinematics.actual_m<3.85);assert.equal(r.telemetry.kinematics.requested_m,4);
      assert.ok(Math.abs(env.saveState().state.finalLength-r.telemetry.kinematics.path_length_m)<1e-9);return;
    }
    advance(env,path);
  }
  assert.fail('No final approach');
});
test('return records first entry, actual path lengths, return-only SPL and shortcut gain',()=>{
  const env=createEnv({...config,task:'return'});env.reset();const outcomes=run(env),last=outcomes.at(-1),s=env.saveState().state;
  assert.ok(outcomes.some(r=>r.telemetry.events.includes('PHASE_CHANGED')));assert.ok(last.telemetry.verification.every(a=>a.passed));
  assert.ok(s.outbound>0&&s.finalLength>s.outbound&&s.legOptimal>0);
  assert.equal(last.telemetry.navigation.return_spl,s.legOptimal/Math.max(s.legOptimal,s.finalLength-s.outbound));
  assert.equal(last.telemetry.navigation.shortcut_gain,(s.outbound-(s.finalLength-s.outbound))/s.outbound);
});
function relocate(){
  const env=createEnv({...config,task:'relocalize',sensors:['odometry']});env.reset();const nav=createNavGraph(env.scenes),goal=env.scene.monoliths[1];
  for(let n=0;n<250;n++){const r=advance(env,nav.route(env.pose,{...goal,radius:1.4}).waypoints);if(r.telemetry.events.includes('RELOCATED')){
    assert.equal(r.observation.odometry,null);assert.equal(r.observation.phase,'return');assert.equal(r.telemetry.subgoals.completed,1);return env;}}
  assert.fail('Expected relocation after exploring distinct occupied cells');
}
test('blind relocation, independent mm/yaw assertions, and alternative physical return to S',()=>{
  const env=relocate(),checkpoint=env.saveState(),truth=relativePose(env.inspect().spawn,env.pose);
  const submit=answer=>env.step({type:'SUBMIT',answer}).telemetry.verification;
  assert.ok(submit(truth).every(a=>a.passed));env.loadState(checkpoint);
  const wrong=submit({...truth,x:truth.x+2,yaw:truth.yaw+90});
  assert.ok(Math.abs(wrong.find(a=>a.id==='position_error_mm').error-2000)<1e-8);assert.equal(wrong.find(a=>a.id==='yaw_error_deg').error,90);assert.equal(wrong.filter(a=>!a.passed).length,2);
  env.loadState(checkpoint);assert.ok(run(env).at(-1).telemetry.verification.every(a=>a.passed));
  const fresh=createEnv(config);fresh.reset({task:'relocalize'});assert.ok(fresh.step({type:'SUBMIT',answer:{x:0,y:0,z:0,yaw:0}}).telemetry.verification.every(a=>!a.passed));
});
test('turning, scanning and reversing produce real perception / coverage / metric signals',()=>{
  const env=createEnv({...config,reward:'explore'}),start=env.reset();
  const pose=env.pose,goal=env.inspect().target.body;const sight=wrap(Math.atan2(goal.x-pose.x,pose.z-goal.z)*180/Math.PI-pose.yaw);
  const face=env.step({type:'ACT',yaw:sight});const away=env.step({type:'ACT',yaw:180});assert.ok(face.telemetry.perception.target_in_fov);assert.equal(away.telemetry.perception.target_in_fov,false);
  const scan=env.step({type:'SCAN',angles:[-180,-90,0,90]},{observe:false});assert.deepEqual(scan.telemetry.pose_gt,away.telemetry.pose_gt);assert.ok(scan.telemetry.perception.target_in_fov);
  assert.ok(scan.telemetry.perception.visible_cells_count>=away.telemetry.perception.visible_cells_count);assert.ok(start.telemetry.exploration.new_area_m2>0);
  const p=env.pose,r=advance(env,env.inspect().path);assert.ok(r.telemetry.kinematics.actual_m>0&&r.telemetry.navigation.geodesic_delta_m>0);assert.notDeepEqual(env.pose,p);
  assert.equal(env.verifyTrace().ok,true);
});
