// Positions are feet, metres; headings are degrees clockwise from world -Z.
export const RING_M = 1.4;
export const POSITION_TOLERANCE_MM = 1000;
export const ANGLE_TOLERANCE_DEG = 12;
export const wrap = deg => ((deg + 180) % 360 + 360) % 360 - 180;
export const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
export function relativePose(home, pose) {
  const a=home.yaw*Math.PI/180,dx=pose.x-home.x,dz=pose.z-home.z;
  return {x:dx*Math.cos(a)+dz*Math.sin(a),y:pose.y-home.y,z:dx*Math.sin(a)-dz*Math.cos(a),yaw:wrap(pose.yaw-home.yaw)};
}
function ring(point) {return {...point,radius:RING_M};}
export function createTask(config,scene) {
  const home=ring(scene.home),markers=scene.monoliths.map(ring);
  const checkpoints=config.task==='find'?markers.slice(0,config.complexity>=4?2:1):config.task==='return'?[markers[0],home]:[home];
  if(checkpoints.some(x=>!x)||config.task==='find'&&checkpoints.length!==(config.complexity>=4?2:1)) throw new Error('Architecture missing required task anchors');
  return {id:config.task,home,spawn:{...scene.spawn??scene.home},checkpoints,minCells:3+config.complexity,total:config.task==='relocalize'?2:checkpoints.length};
}
export function activeTarget(task,state) {
  if(task.id==='relocalize')return state.phase==='return'?task.home:null;
  return task.checkpoints[state.completed]??null;
}
export function prompt(task,state) {
  if(task.id==='relocalize')return state.phase==='explore'?{
    text:`Explore ${task.minCells} distinct floor cells. After relocation, find S or submit your current pose relative to spawn.`,
    text_zh:`探索 ${task.minCells} 个不同地块。传送后，返回 S 或提交相对出生点的当前位姿。`}: {
    text:'Return to S, or SUBMIT your current pose in the spawn frame (x right, y up, z forward in metres; yaw relative in degrees).',
    text_zh:'返回 S，或 SUBMIT 你在出生坐标系中的当前位姿（x 向右、y 向上、z 向前，单位米；相对 yaw 用度）。'};
  if(task.id==='return')return state.phase==='outbound'?{text:'Find the glowing stone marked 1. Step into its ring, then find the shortest way back to S.',text_zh:'找到 1 号光碑，走进它脚下的光环，再抄近路返回 S。'}:{text:'Find the shortest way back to the gate marked S. Step into its ring.',text_zh:'抄近路返回 S 门，走进门下的光环。'};
  const both=task.checkpoints.length===2;
  if(both&&state.completed===1)return {text:'Now find the glowing stone marked 2. Step into its ring.',text_zh:'现在找到 2 号光碑，走进它脚下的光环。'};
  return {text:both?'Find the glowing stones marked 1 and 2. Step into their rings in that order.':'Find the glowing stone marked 1. Step into its ring.',text_zh:both?'依次找到 1 号、2 号光碑，走进它们脚下的光环。':'找到 1 号光碑，走进它脚下的光环。'};
}
// Landing is sampled exclusively from previously occupied feet poses. Selecting
// by the seed and ordered visit history does not consume any renderer RNG.
export function chooseLanding(seed, visits, home, current, step) {
  const visited=Object.values(visits).map(v=>v.pose).filter(p=>dist(p,home)>RING_M+.3&&dist(p,current)>1);
  if(!visited.length)return null;
  let h=2166136261;
  for(const c of `${seed}|landing|${step}|${visited.length}`) h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;
  return {...visited[h%visited.length],yaw:wrap((Math.imul(h,1597334677)>>>0)%360),pitch:0};
}
