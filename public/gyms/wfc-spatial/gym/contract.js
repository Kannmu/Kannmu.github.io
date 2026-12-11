// The public contract has one action space. Keyboard velocity is an internal
// integration convenience: it is recorded as the exact same ACT displacement.
export const TASK_NAMES = Object.freeze(['find', 'return', 'relocalize']);
export const CHANNELS = Object.freeze(['rgb', 'depth', 'normal', 'semantic', 'multi_cam', 'odometry']);
export const DEFAULT_CONFIG = Object.freeze({seed:'42',task:'find',complexity:2,sensors:Object.freeze(['rgb']),reward:'dense',budget:192,res:Object.freeze([320,180]),fov:70,unbounded:false});
export const CAMERA_ANGLES = Object.freeze([-60,0,60]);
export function object(x, fields, label) {
  if (!x || ![Object.prototype,null].includes(Object.getPrototypeOf(x))) throw new TypeError(`${label} must be a plain object`);
  for (const key of Object.keys(x)) if (!fields.includes(key)) throw new TypeError(`Unknown ${label} field: ${key}`);
  return x;
}
function num(x,min,max,key,integer=false) {
  if (!Number.isFinite(x)||x<min||x>max||integer&&!Number.isInteger(x)) throw new RangeError(`${key} must be ${integer?'an integer':'finite'} in [${min}, ${max}]`);
  return x===0?0:x;
}
function one(x, choices, label) { if (!choices.includes(x)) throw new TypeError(`Invalid ${label}: ${x}`); return x; }
export function normalizeChannels(input) {
  if (!Array.isArray(input)||input.length>CHANNELS.length||new Set(input).size!==input.length) throw new TypeError('sensors must be an array of unique channels');
  return Array.from(input,x=>one(x,CHANNELS,'sensor'));
}
export function normalizeSeed(input) {
  if (typeof input==='bigint'||Number.isSafeInteger(input)) return String(input);
  if (typeof input!=='string') throw new TypeError('seed must be a string, bigint, or safe integer');
  return input;
}
export const SIGNAL_NAMES = Object.freeze(['requested_m','actual_m','efficiency','collided','floor_changed','geodesic_dist_m','geodesic_delta_m','euclidean_dist_m','elevation_diff_m','progress_ratio','target_in_los','target_in_fov','target_visible_ratio','first_sighting','visible_cells_count','new_visible_cells','new_cells','new_area_m2','unique_cells','frontier_cells','revisit_streak','oscillation_penalty','loop_closed','just_completed','verification_score','success','step_cost','spl','return_spl','shortcut_gain']);
export function normalizeConfig(input={}) {
  object(input,Object.keys(DEFAULT_CONFIG),'config');
  const c={...DEFAULT_CONFIG,...input};
  const complexity=num(c.complexity,1,5,'complexity',true);
  if (!Array.isArray(c.res)||c.res.length!==2) throw new TypeError('res must be [width,height]');
  const res=c.res.map(x=>num(x,16,1280,'resolution',true));
  if (res[0]*res[1]>1048576) throw new RangeError('res must not exceed 1,048,576 pixels');
  if(typeof c.unbounded!=='boolean') throw new TypeError('unbounded must be boolean');
  const reward=typeof c.reward==='string'?one(c.reward,['dense','sparse','explore'],'reward'):Object.fromEntries(Object.entries(object(c.reward,SIGNAL_NAMES,'reward')).map(([k,v])=>[k,num(v,-1e6,1e6,k)]));
  return {seed:normalizeSeed(c.seed),task:one(c.task,TASK_NAMES,'task'),complexity,sensors:normalizeChannels(c.sensors),reward,
    budget:num(input.budget===undefined?64*(complexity+1):c.budget,1,100000,'budget',true),res,fov:num(c.fov,30,120,'fov'),unbounded:c.unbounded};
}
export function normalizeAction(input, task, internal=false) {
  if (!input || typeof input!=='object') throw new TypeError('action must be an object');
  const type=input.type;
  if(type==='VELOCITY'&&internal) {
    object(input,['type','vx','vz','vyaw','vpitch','dt'],'velocity');
    const dt=num(input.dt,0,.1,'dt');
    return normalizeAction({type:'ACT',forward:num(input.vz,-12,12,'vz')*dt,strafe:num(input.vx,-12,12,'vx')*dt,
      yaw:num(input.vyaw,-1800,1800,'vyaw')*dt,pitch:num(input.vpitch,-600,600,'vpitch')*dt},task);
  }
  if(type==='ACT') {
    object(input,['type','forward','strafe','yaw','pitch'],'ACT');
    return {type,...Object.fromEntries(Object.entries({forward:4,strafe:3,yaw:180,pitch:60}).map(([k,max])=>[k,num(input[k]===undefined?0:input[k],-max,max,k)]))};
  }
  if(type==='STOP') {object(input,['type'],'STOP');return {type};}
  if(type==='SCAN') {
    object(input,['type','angles'],'SCAN');
    if (!Array.isArray(input.angles)||input.angles.length<1||input.angles.length>12) throw new RangeError('SCAN requires 1–12 yaw offsets');
    return {type,angles:Array.from(input.angles,x=>num(x,-180,180,'angle'))};
  }
  if(type==='SUBMIT'&&task==='relocalize') {
    object(input,['type','answer'],'SUBMIT'); const keys=['x','y','z','yaw'];object(input.answer,keys,'answer');
    return {type,answer:Object.fromEntries(keys.map(k=>[k,num(input.answer[k],-1e9,1e9,k)]))};
  }
  throw new TypeError(`Action ${type} not supported for task ${task}`);
}
