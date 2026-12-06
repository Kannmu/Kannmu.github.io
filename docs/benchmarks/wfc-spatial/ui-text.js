export const zh = document.documentElement.lang === 'zh-CN';
export const t = (en, cn) => zh ? cn : en;
export const taskNames = {
  nav_goal: ['Find a landmark', '寻找目标'], path_integration: ['Find your way back', '记住回程'],
  map_recon: ['Draw a map', '重建地图'], perspective_qa: ['Answer from what you see', '看场景答题'],
  vertical_nav: ['Find a different floor', '跨层寻找'], sensor_degraded: ['Find it with a narrower view', '窄视野寻路']
};
export const taskName = task => taskNames[task] ? t(...taskNames[task]) : task;
export const actionNames = {
  MOVE_FORWARD: ['Forward', '前进'], MOVE_BACKWARD: ['Back', '后退'],
  TURN_LEFT: ['Turn left', '左转'], TURN_RIGHT: ['Turn right', '右转'],
  LOOK_UP: ['Look up', '抬头'], LOOK_DOWN: ['Look down', '低头'],
  STOP: ['Stop', '停止'], SUBMIT_ANSWER: ['Submit answer', '交卷']
};
export const option = (value, label) => new Option(label, String(value));
export const fixed = (number, places) => Number(number).toFixed(places);
export const percent = number => `${fixed(100 * number, 1)}%`;

const metrics = {
  score: ['Score', '综合分', v => fixed(v, 2)],
  progress: ['Progress', '接近进度', percent],
  dtg_m: ['Distance left', '剩余距离', v => `${fixed(v, 1)} m`],
  spl: ['Path efficiency', '路径效率', v => fixed(v, 2)],
  coverage: ['Exploration', '有效探索', percent],
  collision_rate: ['Blocked steps', '碰撞率', percent],
  backtrack_waste: ['Dead-end detour steps', '死路冤枉步', v => String(v)],
  distance_error_m: ['Distance error', '距离误差', v => `${fixed(v, 2)} m`],
  heading_error_deg: ['Bearing error', '方位误差', v => `${fixed(v, 2)}°`],
  floor_correct: ['Floor', '楼层判断', v => v ? t('correct', '正确') : t('incorrect', '错误')],
  node_f1: ['Room match', '房间匹配', v => fixed(v, 2)],
  edge_f1: ['Passage match', '通道匹配', v => fixed(v, 2)],
  coord_mae_m: ['Position error', '坐标误差', v => `${fixed(v, 2)} m`],
  sub_qa_score: ['Answers correct', '子问答对', percent],
  topology_f1: ['Map match', '地图匹配', v => fixed(v, 2)],
  qa_accuracy: ['Answer accuracy', '答对比例', percent],
  path_length_m: ['Distance walked', '已走距离', v => `${fixed(v, 1)} m`]
};
const aliases = {dtg_m: 'DTG', spl: 'SPL', distance_error_m: 'position_error_m'};
export function metricItems(values, reason) {
  const status = document.createElement('span');
  status.textContent = values.SR ? t('Passed', '通过') : reason === 'BUDGET' ? t('Out of steps', '超时') : t('Off target', '未达标');
  status.className = 'metric-status';
  const items = [status];
  for (const [key, [en, cn, format]] of Object.entries(metrics)) {
    const value = values[key] ?? values[aliases[key]];
    if (value === undefined || value === null) continue;
    const span = document.createElement('span');
    const count = key === 'sub_qa_score' && values.qa_total ? `${values.qa_correct}/${values.qa_total} (${format(value)})` : format(value);
    span.textContent = `${t(en, cn)} ${count}`;
    items.push(span);
  }
  return items;
}
