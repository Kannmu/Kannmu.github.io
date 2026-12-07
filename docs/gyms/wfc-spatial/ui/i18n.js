export const zh = document.documentElement.lang.toLowerCase().startsWith('zh');
export const t = (en, cn) => zh ? cn : en;
export const $ = id => document.getElementById(id);

const messages = {
  ready: ['Live', '实时'], replay: ['Replay', '回放'], complete: ['Finished', '已结束'], limit: ['Step limit reached', '已达步数上限'], unavailable: ['Unavailable', '不可用'],
  initError: ['Could not start the environment. Reload the page to try again.', '无法启动环境。请重新加载页面后再试。'],
  graphicsError: ['Live 3D rendering is unavailable. Use a WebGL2-capable browser or enable hardware acceleration. Telemetry and configuration are still available.', '无法显示实时三维画面。请使用支持 WebGL2 的浏览器或启用硬件加速。仍可查看遥测和编辑配置。'],
  graphicsRestored: ['3D rendering restored.', '三维画面已恢复。'],
  configError: ['Check the environment settings and try again.', '请检查环境设置后再试。'],
  invalidJSON: ['Enter valid JSON.', '请输入有效的 JSON。'],
  actionError: ['This action could not be applied. Check the task and action mode.', '无法执行该动作。请检查任务和动作模式。'],
  answerError: ['This answer could not be submitted. Check the task and answer format.', '无法提交答案。请检查任务及答案格式。'],
  jsonObject: ['Enter a JSON object.', '请输入 JSON 对象。'],
  lock: ['Lock pointer', '锁定指针'], unlock: ['Release pointer', '解除指针锁定'],
  lockError: ['Pointer lock unavailable. You can drag the view or use the look buttons.', '无法锁定指针。可以拖动视窗或使用视角按钮。'],
  copied: ['Copied.', '已复制。'], manual: ['Clipboard unavailable. Select and copy the text below.', '剪贴板不可用。请选择并复制下方的内容。'],
  play: ['Play', '播放'], pause: ['Pause', '暂停'], untouched: ['Initial state (before the first action)', '初始状态（尚未执行动作）'],
  imported: ['Trace verified.', '轨迹已通过验证。'], traceError: ['Could not open this trace. Use JSON or JSONL exported by this gym.', '无法打开轨迹。请使用本训练场导出的 JSON 或 JSONL。'],
  replayError: ['Could not restore this replay step.', '无法还原这一步回放。'], noTrace: ['There is no run to replay yet.', '尚无可回放的记录。'],
  takenOver: ['You are now controlling this replay state.', '你已接管当前回放状态。'],
  terminalTakeover: ['This step ends the run. Pick an earlier step to take over.', '这一步已结束本轮。请选择更早的步骤接管。'],
  external: ['An external agent changed the run. Replay closed.', '外部智能体更改了本轮训练。已关闭回放。'],
  noMap: ['No map data yet.', '暂无地图数据。'], noGraph: ['Step the environment to populate the graph.', '执行动作后，此处会显示图表。'],
  front: ['Front', '正前方'], left: ['Left', '左'], right: ['Right', '右'], passed: ['Pass', '通过'], failed: ['Fail', '未通过'],
  reward: ['Reward', '奖励'], totalReward: ['Total reward', '累计奖励'], progress: ['Geodesic Δ reward', '最短距离变化奖励'], exploration: ['New area reward', '新区域奖励'], collision: ['Collision reward', '碰撞奖励'],
  steps: ['Step', '步数'], coverage: ['Coverage', '覆盖率'], distance: ['Goal distance', '距目标距离'], traveled: ['Distance walked', '行走距离'], collisions: ['Collisions', '碰撞次数'],
  extent: ['World extent', '世界范围'], bounded: ['Bounded', '有限'], unbounded: ['Unbounded', '无限扩展'],
  grid: ['Grid size', '网格大小'], gridWidth: ['Grid width', '网格宽度'], gridDepth: ['Grid depth', '网格深度'], gridFloors: ['Floors', '楼层数'],
  topology: ['Topology', '拓扑'], loop: ['Loops', '环路比例'], deadEnds: ['Dead ends', '死路比例'], atrium: ['Atriums', '中庭比例'], vertical: ['Floor connections', '楼层连通度'],
  geometry: ['Geometry', '几何'], occlusion: ['Obstacles', '遮挡密度'], partition: ['Partitions', '隔断密度'],
  visual: ['Appearance', '外观'], aliasing: ['Visual similarity', '外观相似度'], landmark: ['Landmark density', '地标密度'], light: ['Light direction (°)', '光照方向（°）'],
  sensor: ['Sensors', '传感器'], resolutionWidth: ['Sensor width (px)', '传感器宽度（像素）'], resolutionHeight: ['Sensor height (px)', '传感器高度（像素）'], fov: ['Field of view (°)', '视野（°）'], noise: ['Sensor noise', '传感器噪声'],
  channels: ['Agent observation channels', '智能体观测通道'], rgb: ['RGB', 'RGB'], depth: ['Depth', '深度'], normal: ['Surface normals', '表面法线'], semantic: ['Semantic classes', '语义类别'], multi_cam: ['Multi-camera images', '多相机画面'], odometry: ['Odometry', '里程计'],
  cameraAngles: ['Extra camera angles (degrees)', '额外相机角度（度）'], cameraHint: ['Separate offsets from the front view with commas.', '以正前方为基准，用逗号分隔偏转角度。'],
  channelRequired: ['Multi-camera images need at least one camera angle.', '多相机画面至少需要填写一个相机角度。'],
  behavior: ['Movement settings', '移动设置'], defaultMode: ['Task default', '任务默认'],
  none: ['None', '关闭'], perfect: ['Exact', '精确'], noisy: ['Noisy', '带噪声'],
  maxBeacons: ['Beacon limit', '信标数量上限'], slide: ['Slide along walls', '沿墙滑动'],
  outcome_only: ['Outcome only', '仅按结果'], dense_pbrs: ['Progress shaping', '按进度塑形'], exploration_curiosity: ['Exploration', '鼓励探索'], custom: ['Custom', '自定义'],
};

export const msg = key => messages[key] ? t(...messages[key]) : key;
export const format = (value, digits = 2) => Number.isFinite(value)
  ? new Intl.NumberFormat(zh ? 'zh-CN' : 'en', { maximumFractionDigits: digits, useGrouping: false }).format(value)
  : '—';
export const floorName = floor => t(`Floor ${floor + 1}`, `第 ${floor + 1} 层`);
export const stepName = (step, total) => t(`Step ${step} of ${total}`, `第 ${step} 步，共 ${total} 步`);
export const angleName = angle => angle === 0 ? msg('front') : t(`${Math.abs(angle)}° ${angle < 0 ? 'left' : 'right'}`, `${angle < 0 ? '左转' : '右转'} ${Math.abs(angle)}°`);
