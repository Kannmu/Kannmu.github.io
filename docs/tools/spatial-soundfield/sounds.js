const sound = (id, category, en, zh, kind, color, cutoff, event, hue, rate = 0.1, pitch = 220) => ({
  id, category, en, zh, kind, color, cutoff, event, hue, rate, pitch,
  outside: !['fireplace', 'spaceship'].includes(id) && (['water', 'nature', 'dream'].includes(category) || ['traffic', 'foghorn', 'tram', 'wind-chime'].includes(id)),
  elevation: ({ 'forest-birds': .4, 'wind-chime': .3, 'tin-rain': .48, 'tent-rain': .4 })[id] ?? 0,
  spread: kind === 'binaural' ? 0 : ['cafe', 'cafe-conversation', 'study-room'].includes(id) ? .38
    : kind === 'noise' && ['water', 'nature', 'color', 'dream'].includes(category) && !['distant-thunder', 'deep-bubbles', 'forest-birds', 'frogs', 'snow', 'campfire', 'fireplace'].includes(id) ? .35 : event ? .06 : 0,
  beat: { 'binaural-alpha': 10, 'binaural-theta': 6, 'binaural-beta': 16, 'binaural-gamma': 40 }[id],
});

const recording = (...args) => ({ ...sound(...args), recordingOnly: true });

export const CATEGORIES = [
  { id: 'music', en: 'Soft tones', zh: '柔和乐音' },
  { id: 'water', en: 'Rain & water', zh: '雨雪与水' },
  { id: 'nature', en: 'Nature & wind', zh: '自然与风' },
  { id: 'room', en: 'At home', zh: '咖啡与室内' },
  { id: 'journey', en: 'Travel', zh: '城市与旅途' },
  { id: 'color', en: 'Noise & beats', zh: '色彩噪声与节拍' },
  { id: 'dream', en: 'Elsewhere', zh: '幻想与科幻' },
];

export const SOUNDS = [
  sound('felt-piano', 'music', 'Felt piano', '柔和毛毡钢琴', 'tone', 'pink', 4200, 'note', 40, 0.09, 330),
  sound('ambient-pad', 'music', 'Ambient pad', '环境合成器铺底', 'drone', 'pink', 1800, '', 158, 0, 174),
  sound('cello', 'music', 'Cello long tone', '大提琴长音', 'drone', 'brown', 850, '', 28, 0, 110),
  sound('wind-chime', 'music', 'Wind chimes', '空灵风铃', 'tone', 'pink', 6000, 'bell', 188, 0.07, 660),
  sound('singing-bowl', 'music', 'Singing bowl', '颂钵', 'tone', 'brown', 2100, 'bowl', 290, 0.035, 220),
  sound('music-box', 'music', 'Music box', '八音盒轻音', 'tone', 'pink', 5100, 'note', 330, 0.07, 520),
  sound('warm-drone', 'music', 'Warm analog drone', '温暖模拟低频', 'drone', 'brown', 600, '', 14, 0, 68),
  recording('vinyl', 'room', 'Vinyl crackle', '黑胶底噪', 'noise', 'white', 7600, 'vinyl-pop', 45, 0.32),

  sound('drizzle', 'water', 'Window drizzle', '窗外细雨', 'noise', 'pink', 6200, 'drop', 205, 0.15),
  sound('forest-rain', 'water', 'Forest rain', '林间中雨', 'noise', 'pink', 4900, 'drop', 178, 0.21),
  sound('downpour', 'water', 'Downpour', '倾盆暴雨', 'noise', 'brown', 3500, 'thunder', 224, 0.08),
  sound('window-rain', 'water', 'Rain on glass', '雨打玻璃窗', 'noise', 'pink', 5600, 'drop', 236, 0.2),
  sound('tin-rain', 'water', 'Rain on a tin roof', '雨打铁皮屋檐', 'noise', 'white', 5200, 'tap', 33, 0.3),
  sound('leaf-rain', 'water', 'Rain on leaves', '雨打芭蕉叶', 'noise', 'pink', 7000, 'drop', 116, 0.22),
  sound('distant-thunder', 'water', 'Distant thunder', '远方闷雷', 'noise', 'brown', 620, 'thunder', 246, 0.035),
  sound('creek', 'water', 'Mountain creek', '山间溪流', 'noise', 'pink', 4300, 'bubble', 154, 0.12),
  sound('ocean', 'water', 'Slow ocean waves', '缓慢海浪', 'noise', 'brown', 1200, 'wave', 212, 0.07),
  sound('deep-bubbles', 'water', 'Deep water bubbles', '深水气泡', 'noise', 'brown', 850, 'bubble', 204, 0.14),

  sound('breeze', 'nature', 'Soft breeze', '轻柔微风', 'noise', 'pink', 2100, 'gust', 148, 0.04),
  sound('pine-wind', 'nature', 'Pine forest wind', '松林风声', 'noise', 'brown', 1600, 'gust', 138, 0.06),
  sound('bamboo-wind', 'nature', 'Wind through bamboo', '风吹竹林', 'noise', 'pink', 2700, 'gust', 114, 0.07),
  sound('meadow-wind', 'nature', 'Wind over a meadow', '风吹麦浪', 'noise', 'pink', 1900, 'gust', 90, 0.07),
  sound('campfire', 'nature', 'Campfire', '营地篝火', 'noise', 'brown', 2400, 'crackle', 29, 0.48),
  sound('fireplace', 'nature', 'Fireplace', '壁炉木柴噼啪', 'noise', 'brown', 1400, 'crackle', 23, 0.4),
  sound('forest-birds', 'nature', 'Morning forest birds', '清晨林鸟', 'noise', 'pink', 5200, 'bird', 98, 0.12),
  sound('crickets', 'nature', 'Summer crickets', '夏夜虫鸣', 'noise', 'white', 4700, 'cricket', 272, 0.22),
  sound('frogs', 'nature', 'Rainy evening frogs', '雨后蛙声', 'noise', 'brown', 1500, 'frog', 126, 0.09),
  recording('snow', 'nature', 'Footsteps in snow', '踩雪轻响', 'noise', 'pink', 3200, 'step', 196, 0.05),

  recording('cafe', 'room', 'Café Murmur', '咖啡馆轻语', 'noise', 'pink', 6800, '', 245, 0),
  sound('espresso', 'room', 'Espresso steam', '意式咖啡机蒸汽', 'noise', 'white', 3000, 'steam', 31, 0.1),
  sound('library', 'room', 'Library pages', '图书馆翻书', 'noise', 'pink', 4200, 'page', 42, 0.09),
  sound('writing', 'room', 'Pen on paper', '笔尖沙沙书写', 'noise', 'white', 5500, 'scratch', 20, 0.12),
  recording('keyboard', 'room', 'Soft mechanical keys', '轻柔机械键盘', 'noise', 'white', 3600, 'tap', 193, 0.18),
  recording('clock', 'room', 'Old clock', '老式挂钟滴答', 'tone', 'brown', 1200, 'clock', 220, 0.47, 720),
  sound('purr', 'room', 'Cat purring', '猫咪呼噜声', 'drone', 'brown', 600, 'purr', 29, 0.1, 62),
  sound('fan', 'room', 'Ceiling fan', '吊扇微鸣', 'noise', 'brown', 950, '', 205, 0),
  sound('heater', 'room', 'Soft heater hum', '暖气微鸣', 'noise', 'brown', 740, '', 6, 0),

  sound('night-train', 'journey', 'Night train cabin', '夜间列车车厢', 'noise', 'brown', 900, 'rail', 222, 0.025),
  sound('high-speed', 'journey', 'High-speed rail', '高铁巡航底噪', 'noise', 'brown', 1250, 'rail', 34, 0.018),
  sound('aircraft', 'journey', 'Airplane cabin', '客机巡航机舱', 'noise', 'brown', 480, '', 214, 0),
  sound('traffic', 'journey', 'Rainy night traffic', '雨夜远方车流', 'noise', 'pink', 1100, 'passby', 216, 0.055),
  sound('metro', 'journey', 'Late-night metro', '深夜地铁低吟', 'noise', 'brown', 780, 'rail', 265, 0.025),
  sound('foghorn', 'journey', 'Harbor foghorn', '海港雾笛', 'drone', 'brown', 510, 'horn', 205, 0.02, 78),
  sound('tram', 'journey', 'Old city tram', '老旧电车', 'noise', 'brown', 1600, 'rail', 39, 0.04),

  sound('white-noise', 'color', 'White noise', '白噪声', 'noise', 'white', 18000, '', 205, 0),
  sound('pink-noise', 'color', 'Pink noise', '粉红噪声', 'noise', 'pink', 12500, '', 340, 0),
  sound('brown-noise', 'color', 'Brown noise', '布朗噪声', 'noise', 'brown', 6200, '', 24, 0),
  sound('green-noise', 'color', 'Green noise', '绿噪声', 'noise', 'green', 2800, '', 145, 0),
  sound('violet-noise', 'color', 'Violet noise', '紫噪声', 'noise', 'violet', 14000, '', 292, 0),
  sound('binaural-alpha', 'color', 'Binaural · Alpha 10 Hz', '双耳节拍 · Alpha 10 Hz', 'binaural', 'brown', 0, '', 180, 0, 220),
  sound('binaural-theta', 'color', 'Binaural · Theta 6 Hz', '双耳节拍 · Theta 6 Hz', 'binaural', 'brown', 0, '', 258, 0, 180),
  sound('binaural-beta', 'color', 'Binaural · Beta 16 Hz', '双耳节拍 · Beta 16 Hz', 'binaural', 'brown', 0, '', 44, 0, 210),
  sound('binaural-gamma', 'color', 'Binaural · Gamma 40 Hz', '双耳节拍 · Gamma 40 Hz', 'binaural', 'brown', 0, '', 316, 0, 196),

  sound('spaceship', 'dream', 'Spaceship engine', '太空舱引擎低鸣', 'drone', 'brown', 440, '', 206, 0, 54),
  sound('nebula', 'dream', 'Distant nebula', '深空星云回响', 'drone', 'pink', 1300, 'bowl', 284, 0.012, 130),
  sound('aurora', 'dream', 'Aurora hum', '极光电磁微声', 'drone', 'pink', 2800, 'bell', 164, 0.025, 440),
  sound('cyber-rain', 'dream', 'Rainy cyber street', '雨夜赛博街角', 'noise', 'pink', 3300, 'passby', 325, 0.05),

  // Append new entries: links from v2 and v3 use the original array indices.
  recording('cafe-conversation', 'room', 'Café Conversation', '咖啡馆交谈', 'noise', 'pink', 7200, '', 270, 0),
  sound('tent-rain', 'water', 'Rain on canvas', '雨打帐篷', 'noise', 'brown', 2400, 'canvas', 118, .6),
  sound('waterfall', 'water', 'Distant waterfall', '远方瀑布', 'noise', 'pink', 4100, '', 186, 0),
  sound('underwater', 'water', 'Deep underwater', '深海静谧', 'noise', 'brown', 620, 'bubble', 209, .044),
  sound('snowstorm', 'nature', 'Snow beyond the window', '窗外风雪', 'noise', 'pink', 3700, 'gust', 218, .04),
  sound('tea-kettle', 'room', 'Simmering kettle', '煮水微沸', 'noise', 'white', 4600, 'bubble', 36, .34),
  sound('wood-creak', 'room', 'Creaking floorboards', '木板轻响', 'tone', 'brown', 2600, 'creak', 26, .08),
  sound('study-room', 'room', 'Quiet study room', '安静自习室', 'noise', 'pink', 2800, 'page', 148, .048),
  sound('dryer', 'room', 'Distant tumble dryer', '远处烘干机', 'noise', 'brown', 830, '', 44, 0),
  sound('kalimba', 'music', 'Kalimba', '卡林巴拇指琴', 'tone', 'pink', 5600, 'note', 106, .16),
  sound('harp', 'music', 'Soft harp', '柔和竖琴', 'tone', 'pink', 5400, 'note', 166, .13),
  sound('rhodes', 'music', 'Tine electric piano', '柔和电钢琴', 'tone', 'pink', 3800, 'note', 263, .12),
];

export const PRESETS = [
  { id: 'cabin-rain', en: 'Rain & fire cabin', zh: '雨夜壁炉木屋', color: '#e9a976', tracks: [['window-rain', -0.66, -0.34], ['fireplace', 0.52, 0.34], ['warm-drone', 0.02, 0.86]] },
  { id: 'cafe', en: 'Café Conversations', zh: '午后咖啡馆', color: '#d9a970', tracks: [['cafe', -0.4, 0.25], ['cafe-conversation', 0.48, -0.05], ['espresso', 0.3, 0.72]] },
  { id: 'night-train', en: 'Midnight train', zh: '午夜列车', color: '#8eb2ac', tracks: [['night-train', -0.46, -0.14], ['pink-noise', 0.12, 0.5], ['foghorn', 0.73, -0.48]] },
  { id: 'forest-mist', en: 'Misty morning forest', zh: '雪山森林晨雾', color: '#9bb99a', tracks: [['pine-wind', -0.4, -0.55], ['forest-rain', 0.37, 0.26], ['forest-birds', 0.68, -0.23]] },
  { id: 'deep-space', en: 'Deep space focus', zh: '深空专注舱', color: '#9c9bd5', tracks: [['brown-noise', 0, 0.2], ['spaceship', 0.56, -0.2], ['binaural-alpha', -0.55, -0.34]] },
  { id: 'felt-rain', en: 'Felt piano & drizzle', zh: '毛毡钢琴与细雨', color: '#d8ac9a', tracks: [['drizzle', -0.56, -0.16], ['felt-piano', 0.47, 0.13], ['ambient-pad', 0.02, 0.7]] },
];

export const SOUND_BY_ID = new Map(SOUNDS.map((item) => [item.id, item]));
