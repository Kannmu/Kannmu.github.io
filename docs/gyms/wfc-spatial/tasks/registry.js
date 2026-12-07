export const CHECKPOINT_RADIUS_M = .9;
const describe=(title,title_zh,answer,modes=[])=>Object.freeze({title,title_zh,answer,modes:Object.freeze(modes)});
export const TASKS=Object.freeze({
  goal_navigation:describe('Goal navigation','目标导航',null,['single','ordered','atrium']),
  spatial_memory_return:describe('Spatial memory return','空间记忆返回','memory',['estimate','return']),
  active_mapping:describe('Active mapping','主动建图','map'),
  perspective_reasoning:describe('Perspective reasoning','视角推理','perspective'),
  visual_relocalization:describe('Visual relocalization','视觉重定位','relocalization',['estimate','return']),
  shortcut_discovery:describe('Shortcut discovery','捷径发现',null)
});
export const TASK_IDS=Object.freeze(Object.keys(TASKS));
export const CELL_TYPES=Object.freeze(['standard_room','corridor','atrium_2f','atrium_shaft','split_level','mezzanine','skybridge','pillar_hall','partition_room','ramp_straight','ramp_switchback']);
const memoryFormat='{ "vector": [dx,dy,dz], "bearing_deg": degrees, "elevation_deg": degrees, "floor": integer }';
const relocalizationFormat='{ "position": [x,y,z], "yaw": degrees, "pitch": degrees }';
const mapFormat='{ "nodes": [{"id":"a","position":[x,y,z],"type":"standard_room","landmark":null}], "edges": [{"from":"a","to":"b","vertical":false}] }';
const perspectiveFormat='{ "occluded": boolean, "elevation_m": metres, "bearing_deg": degrees, "geodesic_m": metres, "turns": integer, "other_view_bearing_deg": degrees, "other_view_occluded": boolean }';
const question=(id,type,text,text_zh)=>Object.freeze({id,type,text,text_zh});
const perspectiveQuestions=Object.freeze([
  question('occluded','boolean','Is a direct line from the start eye to the target marker’s center blocked?','从起点眼睛到目标标记中心的直视线是否被遮挡？'),
  question('elevation_m','number','How much higher or lower is the target floor at its anchor, in metres?','目标锚点的地面比起点高或低多少米？'),
  question('bearing_deg','number','What is the bearing to the target relative to the starting heading (0° ahead, clockwise)?','以起点朝向为基准，目标在什么方位（正前方为 0°，顺时针为正）？'),
  question('geodesic_m','number','What is the shortest traversable distance between the start and target anchors, in metres?','从起点锚点到目标锚点的最短可走距离是多少米？'),
  question('turns','integer','On a shortest cell route, what is the least number of horizontal heading changes, including turning away from the initial heading?','在最短单元路线中，水平变向最少几次？初始朝向改变也算。'),
  question('other_view_bearing_deg','number','From the other marker’s anchor facing north, what is the bearing to the target?','站在另一标记的锚点并面朝北时，目标在什么方位？'),
  question('other_view_occluded','boolean','From the other anchor’s eye position, is the target marker’s center occluded?','从另一锚点的眼睛位置看，目标标记中心是否被遮挡？')
]);
const markerForm=(marker,zh=false)=>{
  const pips=Number.isInteger(marker.instanceId)&&marker.instanceId>=0xE00001&&marker.instanceId<=0xE000FF ? marker.instanceId-0xE00000 : Number(/marker-(\d+)/.exec(marker.id ?? '')?.[1] ?? 1);
  const shape={single:zh?'单柱':'single-pillar',double:zh?'双柱':'double-pillar',triple:zh?'三柱':'triple-pillar',arch:zh?'拱形':'arch',cross:zh?'十字':'cross'}[marker.shape] ?? (zh?'几何标记':'geometric marker');
  return zh ? `底座 ${pips} 点、${shape}标记` : `${pips}-pip-base ${shape} marker`;
};
const markerName=(marker,task,zh=false)=>markerForm(marker,zh);
const names=(markers,task,zh=false)=>markers.map(x=>markerName(x,task,zh)).join(zh?' → ':' → ');

export function navigationTargets(task,state={}) {
  const phase=state.phase ?? task.initialPhase;
  if(task.id==='goal_navigation') {
    const remaining=task.checkpoints.slice(state.completed ?? 0);
    return remaining.length ? remaining.map(x=>x.anchor) : task.checkpoints.length ? [task.checkpoints.at(-1).anchor] : [];
  }
  if(task.id==='perspective_reasoning') return [task.checkpoints[0].anchor];
  if(task.id==='shortcut_discovery') return phase==='outbound' ? task.checkpoints.slice(state.completed ?? 0).map(x=>x.anchor) : [task.start];
  if(task.id==='spatial_memory_return') return phase==='outbound' ? [task.checkpoints[0].anchor] : phase==='return' ? [task.start] : [];
  if(task.id==='visual_relocalization' && phase==='return') return [task.start];
  return [];
}

export function publicTask(task,state={}) {
  const phase=state.phase ?? task.initialPhase;
  const m=task.markers;
  const stop='STOP';
  let text,text_zh,answer_format=stop,questions;
  if(task.id==='goal_navigation') {
    if(task.mode==='ordered') {
      text=`Inspect the markers in this order: ${names(m,task)}. Get within ${CHECKPOINT_RADIUS_M} m of each anchor. Stop at the last anchor.`;
      text_zh=`按顺序检查标记：${names(m,task,true)}。进入各锚点 ${CHECKPOINT_RADIUS_M} 米以内，并在最后一个锚点停止。`;
    } else if(task.mode==='atrium') {
      text=`Find the ${markerName(m[0],task)} on a higher level. Use a ramp or the atrium crossings, then stop within ${CHECKPOINT_RADIUS_M} m of its anchor.`;
      text_zh=`找到位于更高楼层的${markerName(m[0],task,true)}。经斜坡或中庭通道到达，并在锚点 ${CHECKPOINT_RADIUS_M} 米内停止。`;
    } else {
      text=`Find the ${markerName(m[0],task)} and stop within ${CHECKPOINT_RADIUS_M} m of its anchor.`;
      text_zh=`找到${markerName(m[0],task,true)}，并在锚点 ${CHECKPOINT_RADIUS_M} 米内停止。`;
    }
  } else if(task.id==='spatial_memory_return') {
    if(phase==='estimate') {
      text='Estimate the 3D vector from your feet when you first inspected the target back to the start, absolute bearing (north = 0°, clockwise), elevation angle (up positive), and the starting floor.';
      text_zh='估计首次检查目标时的脚下位置到起点的三维向量、绝对方位（北为 0°，顺时针）、仰角（向上为正）及起点楼层。';
      answer_format=memoryFormat;
    } else if(phase==='return') {
      text=`Walk back to the ${markerName(m[1],task)} and stop at the starting anchor.`;
      text_zh=`走回${markerName(m[1],task,true)}并在起点锚点停止。`;
    } else {
      text=`Remember the start at the ${markerName(m[1],task)}. Inspect the ${markerName(m[0],task)}${task.mode==='return'?' and then walk back':' and then estimate your return'}.`;
      text_zh=`记住${markerName(m[1],task,true)}处的起点；检查${markerName(m[0],task,true)}，然后${task.mode==='return'?'走回起点':'估计如何返回'}。`;
    }
  } else if(task.id==='active_mapping') {
    text=`Explore at least ${task.minCells} distinct cells. Submit the visited cell anchors in world axes relative to your start (metres), their room types and landmarks, and undirected passages including whether they go between floors. +X east, +Y up, −Z north.`;
    text_zh=`主动探索至少 ${task.minCells} 个不同单元。以起点为原点按世界坐标（米）提交到访单元的锚点、房间类型、地标及无向连接，并标明跨层。+X 向东、+Y 向上、−Z 向北。`;
    answer_format=mapFormat;
  } else if(task.id==='perspective_reasoning') {
    text=`Answer the questions from the ${markerName(m[2],task)} (starting view) and from the ${markerName(m[1],task)} about the ${markerName(m[0],task)}. Use the navigable center of each marker's room as its floor anchor, and the marker head for occlusion.`;
    text_zh=`回答有关${markerName(m[0],task,true)}的问题，分别以${markerName(m[2],task,true)}（起点视角）和${markerName(m[1],task,true)}为观测点。使用每个标记所在房间的可行走中心作为地面锚点，使用标记顶部判断遮挡。`;
    answer_format=perspectiveFormat;questions=perspectiveQuestions;
  } else if(task.id==='visual_relocalization') {
    if(phase==='estimate') {
      text='You have been relocated. Estimate the landing position in metres relative to the start in world axes, and the landing yaw and pitch. Yaw north = 0°, clockwise; pitch up positive.';
      text_zh='你已被传送。估计落点相对起点的世界坐标（米），及落点朝向与俯仰。朝北为 0°、顺时针为正；向上为正俯仰。';
      answer_format=relocalizationFormat;
    } else if(phase==='return') {
      text=`You have been relocated. Locate the ${markerName(m[0],task)}, walk back, and stop at the starting anchor.`;
      text_zh=`你已被传送。寻找${markerName(m[0],task,true)}，走回并在起点锚点停止。`;
    } else {
      text=`Explore ${task.minCells} distinct cells and remember the ${markerName(m[0],task)} at the start. You will be moved automatically to a pose within the region you visited.`;
      text_zh=`探索 ${task.minCells} 个不同单元，记住起点处的${markerName(m[0],task,true)}。随后你会被自动传送到到访区域内。`;
    }
  } else if(task.id==='shortcut_discovery') {
    if(phase==='return') {
      text=task.mode==='route_retrace' ? `This layout has no qualifying circuit. Return efficiently to the ${markerName(m[0],task)} and stop.` : `Find a significantly shorter way back to the ${markerName(m[0],task)}, then stop.`;
      text_zh=task.mode==='route_retrace' ? `本布局无合格的环路。请沿高效路线返回${markerName(m[0],task,true)}后停止。` : `找到一条明显更短的路线回到${markerName(m[0],task,true)}，然后停止。`;
    } else {
      text=`Follow the outbound order: ${names(m.slice(1),task)}. Then ${task.mode==='route_retrace' ? 'find an efficient return' : 'find a shorter return'} to the ${markerName(m[0],task)}.`;
      text_zh=`按顺序到访：${names(m.slice(1),task,true)}。再${task.mode==='route_retrace'?'沿高效路线':'寻找捷径'}回到${markerName(m[0],task,true)}。`;
    }
  }
  return {
    task:task.id,mode:task.mode??null,phase,text,text_zh,answer_format,
    marker_legend:'Identify task markers by raised base-pip count and geometric form; color is not required and may be neutral under aliasing.',
    marker_legend_zh:'通过底座凸点数量和几何形状识别任务标记；无需依赖颜色，别名化时颜色可能为中性。',
    ...(questions?{questions}:{}),...(task.minCells?{min_cells:task.minCells}:{}),
    markers:m.map(marker=>({label:markerName(marker,task),label_zh:markerName(marker,task,true),shape:marker.shape,pips:Number(marker.instanceId)-0xE00000}))
  };
}
