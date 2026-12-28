import { defaults, source, spatialDrive } from './field.mjs';
export const modes = {
  haptics: 'Mid-air haptics|空中触觉',
  audio: 'Directional audio|定向音频',
  reflect: 'Reflector levitation|反射驻波悬浮',
  tweezers: 'Acoustic tweezers|单侧声镊',
  volume: 'Volumetric POV|双板体显示',
  force: 'Radiation force|声辐射压',
  sonar: 'Four-mic sonar|四麦声呐',
  vibration: 'Active vibrometry|主动测振',
  depth: '3D detection|3D 探测',
  raw: 'Wavefront lab|波前合成',
  cal: 'Calibration|校准与诊断',
};
export const paths = {
  static: 'Point|定点',
  circle: 'Circle / ellipse|圆与椭圆',
  line: 'Line|直线',
  square: 'Rectangle|矩形',
  triangle: 'Triangle|三角形',
  polygon: 'Polygon|正多边形',
  star3: '3D star|立体五角星',
  star: 'Star|五角星',
  heart: 'Heart|心形',
  eight: 'Figure eight|无限符号',
  lissajous: 'Lissajous|李萨如',
  spiral: 'Spiral|螺线',
  rose: 'Rose|玫瑰线',
  helix: 'Helix|螺旋',
  saddle: 'Saddle|鞍面环',
  cube: 'Cube|立方体',
  tetra: 'Tetrahedron|四面体',
  octa: 'Octahedron|八面体',
  sphere: 'Sphere|球面',
  torus: 'Torus|环面',
  mobius: 'Möbius|莫比乌斯环',
  dna: 'DNA',
  saturn: 'Saturn|土星',
  clock: 'Clock|时钟',
  ecg: 'ECG|心电波形',
  heart3: '3D heart|立体心形',
  concentric: 'Concentric rings|同心环',
  butterfly: 'Butterfly|蝴蝶',
  text: 'Text|文字',
  equation: 'Equation|方程',
  custom: 'Draw / import|手绘或导入',
};
const waves = {
  sine: 'Sine|正弦',
  square: 'Square|方波',
  pulse: 'Pulse|脉冲',
  triangle: 'Triangle|三角波',
  saw: 'Saw|锯齿',
  gaussian: 'Gaussian|高斯',
  noise: 'Noise|噪声',
  heart: 'Heartbeat|心跳',
};
const beams = {
  focus: 'Focus|球面聚焦',
  twin: 'Twin|双瓣',
  vortex: 'Vortex|涡旋',
  bottle: 'Bottle|声瓶',
  mix: 'Mix|混合',
  plane: 'Plane|平面波',
  reverse: 'Diverge|发散',
  bessel: 'Bessel|贝塞尔柱',
  line: 'Line|焦线',
  fresnel: 'Fresnel|菲涅耳',
  checker: 'Checker|棋盘',
  random: 'Diffuser|随机扩散',
  formula: 'Expression|表达式',
};
const scenes = {
  haptics: { engine: 'env', am: true },
  audio: { engine: 'env', beam: 'plane' },
  reflect: {
    engine: 'spaceSeq',
    layout: 'down',
    center: [0, 0, 20],
    path: 'eight',
    paint: 'hue',
    pov: true,
  },
  tweezers: {
    particle: true, engine: 'phaseSeq', layout: 'up', center: [0, 0, 45],
    trap: 'altVortex', workMaster: 104, calibrated: true, linear: false, level: 128,
    hz: 800, maxSpeed: 60000, maxAccel: 800000, radius: 15, nodes: 256, interpolation: 1,
    resident: false, average: true, envelope: true, slot: 0, pov: true, travel: false,
  },
  volume: {
    engine: 'spaceSeq',
    layout: 'dual',
    center: [0, 0, 70],
    path: 'cube',
    paint: 'height',
    pov: true,
    rise: 20,
    span: 256,
  },
  force: { layout: 'down', center: [0, 0, 0] },
  sonar: { beam: 'plane' },
  vibration: { fieldVisible: false },
  depth: { beam: 'plane', fieldVisible: false },
  raw: { beam: 'vortex' },
  cal: { layer: 'trim' },
};
export function scene(s, mode) {
  const fresh = defaults();
  // PHASE-only overrides must not change the next experiment's drive settings.
  if (s.savedDrive) {
    Object.assign(s, s.savedDrive);
    delete s.savedDrive;
  }
  if (mode === 'tweezers') s.savedDrive = { calibrated: s.calibrated, linear: s.linear, level: s.level };
  for (const k of [
    'primary',
    'pairName',
    'height',
    'custom',
    'pad',
    'bindings',
    'text',
    'formula',
    'color',
    'level',
    'gain',
    'calibrated',
    'linear',
  ])
    fresh[k] = s[k];
  Object.assign(s, fresh, structuredClone(scenes[mode]), {
    mode,
    sourceIndex: 0,
    draw: false,
    corner: 0,
    jump: 1,
  });
}
export function preset(s, value) {
  Object.assign(s, {
    sourceIndex: 0,
    am: false,
    lm: false,
    path: 'static',
    wave: 'sine',
    engine: 'spaceSeq',
    sources: [source()],
    stepUs: 100,
    loops: 0,
    amHz: 200,
  });
  if (value === 'point') Object.assign(s, { engine: 'env', am: true });
  if (value === 'texture') Object.assign(s, { lm: true, lmHz: 125, stepUs: 125 });
  if (value === 'click' || value === 'heart')
    Object.assign(s, {
      am: true,
      wave: value === 'click' ? 'adsr' : 'heart',
      amHz: 1,
      stepUs:
        value === 'click'
          ? Math.round((1000 * (s.attack + s.decay + s.sustain + s.release)) / s.nodes)
          : 7813,
      loops: value === 'click' ? 1 : 0,
    });
  if (value === 'rain')
    Object.assign(s, {
      path: 'custom',
      custom: Array.from({ length: 32 }, () => [Math.random() * 2 - 1, Math.random() * 2 - 1, 0]),
      am: true,
      wave: 'noise',
      stepUs: 5000,
    });
  if (value === 'pinch')
    Object.assign(s, {
      engine: 'space',
      sources: [
        { ...source(-10), motion: 'sine', radius: 8 },
        { ...source(10), motion: 'sine', radius: 8, offset: 180 },
      ],
    });
  if (value === 'swirl') Object.assign(s, { path: 'circle', sources: [source(-12), source(12)], radius: 8 });
  if (value === 'beat')
    Object.assign(s, {
      engine: 'env',
      am: true,
      wave: 'custom',
      amExpression: '0.5+0.25*sin(2*pi*180*t)+0.25*sin(2*pi*190*t)',
    });
  if (['circle', 'square', 'line', 'eight'].includes(value)) s.path = value;
}
export const access = (obj, key) => key.split('.').reduce((o, k) => o[k], obj);
const esc = (v) => String(v).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
export function controls(ctx) {
  const { s, b, t, icon, local } = ctx;
  const dynamic = s.mode === 'tweezers';
  const label = (str) => {
    const [en, zh] = String(str).split('|');
    return t(en, zh ?? en);
  };
  const val = (k) => access(ctx, k);
  const button = (id, title, symbol = '', primary = false) =>
    `<button type="button" data-do="${id}" class="kt-button${primary ? ' kt-button--primary' : ''}">${symbol ? icon(symbol).outerHTML : ''}${label(title)}</button>`;
  const row = (...list) => `<div class="cp-row">${list.join('')}</div>`;
  const input = (key, title, min = '', max = '', step = 'any', type = 'number') =>
    `<label>${label(title)}<input class="kt-field" type="${type}" data-key="${key}" value="${esc(type === 'number' ? +val(key).toFixed(6) : val(key))}" ${type === 'number' ? `min="${min}" max="${max}" step="${step}"` : ''}></label>`;
  const n = (k, ...params) => input(`s.${k}`, ...params),
    txt = (k, l) => n(k, l, '', '', 'any', 'text');
  const bool = (k, title) =>
    `<label class="cp-check"><input type="checkbox" data-key="${k}" ${val(k) ? 'checked' : ''}>${label(title)}</label>`;
  const check = (k, title) => bool('s.' + k, title);
  const select = (k, title, opts) =>
    `<label>${label(title)}<select class="kt-field" data-key="${k}">${Object.entries(opts)
      .map(
        ([v, l]) =>
          `<option value="${esc(v)}" ${String(val(k)) === v ? 'selected' : ''}>${esc(label(l))}</option>`,
      )
      .join('')}</select></label>`;
  const pick = (k, title, opts) => select('s.' + k, title, opts);
  const xyz = (key, titles = ['X / mm', 'Y / mm', 'Z / mm']) =>
    row(...titles.map((l, i) => input(`${key}.${i}`, l)));
  const section = (key, title, html, open = false) =>
    `<details class="cp-section" data-part="${key}" ${(local.open[key] ?? open) ? 'open' : ''}><summary>${label(title)}</summary><div>${html}</div></details>`;
  const numOpts = (a) => Object.fromEntries(a.map((x) => [x, x]));
  const engines = {
    direct: 'DIRECT / RAW',
    phase: 'DIRECT / PHASE',
    space: 'DIRECT / SPACE',
    env: 'ENVELOPE',
    spaceSeq: 'SEQ / SPACE',
    rawSeq: 'SEQ / RAW',
    phaseSeq: 'SEQ / PHASE',
  };

  const layout = () =>
    row(
      pick('layout', 'Geometry|阵列构型', {
        up: 'Face up|朝上',
        down: 'Reflector|朝下与反射板',
        dual: 'Opposed Z|上下对置',
        side: 'Opposed X|左右对置',
        free: 'Free 6-DoF|自由位姿',
      }),
      ['down', 'dual', 'side'].includes(s.layout)
        ? row(
            n(s.layout === 'down' ? 'height' : 'elevation', 'H / mm', 0, 500, 0.1),
            ['dual', 'side'].includes(s.layout) ? n('gap', 'D / mm', 30, 600, 0.1) : '',
          )
        : '',
    ) +
    (['dual', 'side'].includes(s.layout)
      ? row(n('dx', 'dX / mm'), n('dy', 'dY / mm')) + row(n('tiltX', 'Δ Roll / °'), n('tiltY', 'Δ Pitch / °'))
      : '') +
    (s.layout === 'free' ? xyz('b.origin') + xyz('b.angles', ['Roll / °', 'Pitch / °', 'Yaw / °']) : '');
  const sceneControls = () => {
    const controls = [];
    if (s.mode === 'haptics')
      controls.push(
        pick('preset', 'Pattern|触觉预设', {
          point: '200 Hz AM',
          circle: 'Circle STM|圆形 STM',
          square: 'Square STM|方形 STM',
          line: 'Line STM|直线 STM',
          eight: '∞ STM',
          texture: 'Texture LM|横向微振',
          click: 'Click|点击',
          heart: 'Heartbeat|心跳',
          rain: 'Rain|雨滴',
          pinch: 'Pinch|夹捏',
          swirl: 'Swirl|双焦旋动',
          beat: 'Beats|拍频',
        }),
      );
    return (
      controls.join('') +
      (s.mode === 'cal'
        ? ''
        : xyz('s.center') +
          row(
            n('level', 'Level|电平', 0, 128, 1),
            s.engine.endsWith('Seq')
              ? input('b.master', 'Master|总增益', 0, 255, 1)
              : n('gain', 'Gain|增益', 0, 255, 1),
            n('color', 'RGB', '', '', 'any', 'color'),
          ))
    );
  };
  const channel = () =>
    section(
      'channels',
      'Channel editor|阵元编辑',
      row(
        select('local.index', 'us_tx', numOpts(Array.from({ length: 84 }, (_, i) => i))),
        select('local.group', 'Selection|选择', {
          single: 'Single|单通道',
          ring: 'Ring|同心环',
          mirror: 'Mirror|镜像',
          all: 'All|全部',
          multi: 'Multiple|多选',
        }),
      ) +
        row(
          input('local.phase', 'Phase|相位', 0, 255, 1),
          input(
            'local.power',
            s.mode === 'cal' ? 'Gain|增益' : 'Level|电平',
            0,
            s.mode === 'cal' ? 255 : 128,
            1,
          ),
          bool('local.on', 'On|启用'),
        ) +
        row(
          button('edit', `Apply to ${local.selected.size}|应用到 ${local.selected.size} 路`),
          button('solo', 'Drive selected|单独激励'),
          button('clearEdits', 'Reset|重置'),
        ) +
        (s.mode === 'cal'
          ? row(...['R', 'G', 'B'].map((label, i) => input('b.draft.rgb.' + i, label, 0, 255, 1)))
          : row(
              button('frame', `+ Frame (${b.frames.length})|加帧 (${b.frames.length})`),
              button('undo', 'Undo|撤帧'),
              button('clearFrames', 'Clear|清帧'),
            )),
      true,
    );
  const cal = () =>
    section(
      'resonance',
      'Board resonance|整板谐振频率',
      `<output id="cp-resonance"></output>` +
        `<p>${label('Keep a flat reflector parallel, about 100 mm away. Turn off phase lock. The 36–44 kHz sweep emits ultrasound for about 90 s and saves one frequency without changing trims.|平整反射板与阵列平行，相距约 100 mm。关闭锁相。扫频会在 36–44 kHz 发射超声，约需 90 秒。只保存一个整板频率，保留阵元校准表。')}</p>` +
        row(button('resonate', 'Calibrate frequency|校准谐振频率', 'focus'), button('hard', 'Abort|中止', 'square')) +
        `<progress id="cp-sweep" aria-label="${label('Frequency sweep|扫频进度')}" max="100" value="0"></progress>`,
      true,
    ) +
    section(
      'calibration',
      'Mirror calibration|镜面回波自校准',
      `<p>${label('Keep the array parallel to a flat reflector. Probes emit ultrasound. Passing trims are saved automatically.|阵列与平整反射面保持平行。探测会发射超声，通过后自动写入 EEPROM。')} · 40–250 mm</p>` +
        row(button('cal', 'Calibrate|开始校准', 'focus'), button('hard', 'Abort|中止', 'square')) +
        `<progress id="cp-progress" max="100" value="0"></progress><output id="cp-cal"></output>` +
        row(button('calHeight', 'Use measured reflector H|用实测距离设置反射板 H')) +
        row(button('red', 'R'), button('green', 'G'), button('blue', 'B'), button('dark', 'Off|熄灯')) +
        row(
          button('read', 'Read trims|读取校准表'),
          button('neutral', 'Neutral|中性表'),
          button('commit', 'Write EEPROM|写入 EEPROM'),
        ) +
        row(
          button('saveCal', 'JSON', 'download'),
          button('importCal', 'Import|导入', 'file'),
          button('coords', 'XYZ CSV', 'download'),
        ),
      true,
    );
  const audio = () =>
    section(
      'audio',
      'Audio input|音频输入',
      pick('signal', 'Source|输入源', {
        sine: 'Sine|正弦',
        dual: 'Two tones|双音',
        chord: 'Chord|和弦',
        chirp: 'Linear chirp|线性扫频',
        log: 'Log chirp|对数扫频',
        square: 'Square|方波',
        triangle: 'Triangle|三角波',
        pulse: 'Pulse|脉冲',
        white: 'White noise|白噪声',
        pink: 'Pink noise|粉红噪声',
        file: 'Audio file|音频文件',
        mic: 'Microphone|麦克风',
      }) +
        (s.signal === 'file'
          ? row(button('audio', 'Open audio|打开音频', 'file'), check('loop', 'Loop|循环')) +
            row(n('seek', 'A / s', 0), n('end', 'B / s', 0)) +
            `<output id="cp-time"></output>`
          : s.signal === 'mic'
            ? ''
            : row(n('tone', 'f₁ / Hz', 0.01), n('tone2', 'f₂ / Hz', 0.01), n('duration', 'T / s', 0.01))) +
        row(
          pick('mod', 'Mode|调制', { sr: 'SR-AM', dsb: 'DSB-AM', ssb: 'SSB ≈', pass: 'Envelope|裸包络' }),
          n('index', 'm / %', 0, 200),
          n('bias', 'Bias|偏置', 0, 128, 1),
        ) +
        row(n('preGain', 'dB', -24, 36), n('hp', 'HP / Hz', 20, 2000), n('lp', 'LP / Hz', 500, 20000)) +
        row(
          n('ratio', 'Ratio|压缩比', 1, 20),
          check('soft', 'Soft clip|软削波'),
          n('duty', 'Duty / %|占空比 %', 1, 99),
        ),
      true,
    );
  const beam = () =>
    section(
      'beam',
      'Wavefront|波前形态',
      row(
        pick('beam', 'Shape|形态', beams),
        pick('taper', 'Apodization|切趾', { none: 'None|无', hann: 'Hann', gaussian: 'Gaussian|高斯' }),
      ) +
        (s.taper === 'none' ? '' : n('falloff', 'Exponent|切趾系数', 0, 5)) +
        (s.beam === 'plane'
          ? row(n('theta', 'θ / °', -90, 90), n('phi', 'φ / °', 0, 360)) +
            row(
              pick('scan', 'Sweep|扫束', {
                off: 'Off|关',
                sine: 'Sine|正弦',
                triangle: 'Linear|往复',
                circle: 'Orbit|圆周',
              }),
              n('sweep', '± °'),
              n('sweepHz', 'Hz'),
            )
          : '') +
        (s.beam === 'focus' && s.mode === 'audio'
          ? row(check('alternate', 'Cycle sources|轮流聚焦'), n('sweepHz', 'Switch / Hz|切换 Hz', 0.001))
          : '') +
        (s.beam === 'bessel' ? n('cone', 'Cone / °|锥角 °', 0, 89) : '') +
        (['twin', 'mix'].includes(s.beam)
          ? row(n('axisAngle', 'Axis / °|分割轴 °'), n('rpm', 'rpm', -600, 600))
          : '') +
        (['twin', 'mix', 'bottle'].includes(s.beam)
          ? row(n('split', 'Radius ratio|分割半径比', 0.1, 0.9), n('delta', 'Δφ', 0, 255, 1))
          : '') +
        (['mix', 'vortex'].includes(s.beam)
          ? row(n('charge', 'Charge ℓ|拓扑荷 ℓ', -16, 16), button('reverse', 'Reverse|反向'))
          : '') +
        (s.beam === 'mix' ? xyz('s.weights', ['Twin', 'Vortex', 'Bottle']) : '') +
        (s.beam === 'formula'
          ? `<p>x, y, z, r, theta, idx, t</p>` +
            txt('phaseExpr', 'Phase|相位') +
            txt('levelExpr', 'Level|电平')
          : '') +
        row(n('iterations', 'IBP iterations|迭代次数', 0, 100, 1), check('phaseOnly', 'Phase only|仅相位')),
      ['audio', 'tweezers', 'raw', 'force'].includes(s.mode),
    );
  const sources = () =>
    section(
      'sources',
      'Sources|多焦点',
      row(
        pick('sourceIndex', 'Source|点源', Object.fromEntries(s.sources.map((_, i) => [i, `#${i + 1}`]))),
        button('addSource', 'Add|增加', 'plus'),
        button('removeSource', 'Remove|移除', 'minus'),
      ) +
        xyz(`s.sources.${s.sourceIndex}.p`, ['ΔX / mm', 'ΔY / mm', 'ΔZ / mm']) +
        row(
          n(`sources.${s.sourceIndex}.amp`, 'Weight|权重', 0, 255, 1),
          n(`sources.${s.sourceIndex}.phase`, 'Phase|相位', 0, 255, 1),
        ) +
        pick(`sources.${s.sourceIndex}.motion`, 'Motion|独立运动', {
          off: 'Fixed|固定',
          orbit: 'Circle XY|圆周 XY',
          sine: 'Sine X|简谐 X',
          helix: 'Circle XZ|圆周 XZ',
        }) +
        row(
          n(`sources.${s.sourceIndex}.radius`, 'R / mm'),
          n(`sources.${s.sourceIndex}.hz`, 'Hz'),
          n(`sources.${s.sourceIndex}.offset`, 'φ / °'),
        ),
    );
  const am = () =>
    section(
      'modulation',
      'AM / LM',
      row(
        check('am', 'AM'),
        pick('wave', 'Wave|波形', { ...waves, adsr: 'ADSR', custom: 'A(t)' }),
        n('amHz', 'AM / Hz', 0.1),
      ) +
        row(
          n('depth', 'Depth / %|深度 %', 0, 100),
          n('duty', 'Duty / %|占空比 %', 1, 99),
          n('initial', 'φ / °'),
        ) +
        (s.wave === 'custom' ? txt('amExpression', 'A(t)') : '') +
        (s.wave === 'adsr'
          ? row(
              ...['attack', 'decay', 'sustain', 'release'].map((k) =>
                n(k, k[0].toUpperCase() + ' / ms', 0.1, 10000),
              ),
            ) + n('sustainLevel', 'Sustain|维持电平', 0, 1)
          : '') +
        row(check('lm', 'LM'), n('lmHz', 'LM / Hz', 0.1), n('jitter', '± mm', 0.1)) +
        (s.lm ? xyz('s.axis', ['X', 'Y', 'Z']) + pick('lmWave', 'LM', waves) : ''),
    );
  const path = () =>
    section(
      'path',
      'Trajectory|轨迹',
      pick('path', 'Shape|路径图案', paths) +
        (s.path === 'polygon' ? n('sides', 'Edges|边数', 3, 4096, 1) : '') +
        (s.path === 'text'
          ? txt('text', 'Text|文字')
          : s.path === 'equation'
            ? ['x', 'y', 'z'].map((x, i) => txt(`formula.${i}`, `${x}(u)`)).join('')
            : '') +
        (['custom', 'text'].includes(s.path) ? check('extrude', 'Extrude along Z|沿 Z 轴拉伸') : '') +
        row(n('radius', 'R / mm', 0.01), n('stretch', 'Y / X'), n('rise', 'ΔZ / mm')) +
        xyz('s.angles', ['Roll / °', 'Pitch / °', 'Yaw / °']) +
        (dynamic ? '' : xyz('s.spin', ['ωX / °/s', 'ωY / °/s', 'ωZ / °/s']) +
          row(n('frequency', 'Loops / s|周频 Hz', 0), n('velocity', 'm/s', 0))) +
        row(
          button('draw', s.draw ? 'Finish|完成' : 'Draw|手绘', 'pen-line'),
          button('path', 'Import|导入', 'file'),
          button('pathOut', 'CSV', 'download'),
        ) +
        `<p>CSV / JSON / SVG / OBJ</p>` +
        (dynamic ? '' : row(n('corner', 'Corner / %|拐角 %', 0, 500), n('jump', 'Jump / ×|跳转倍率', 1, 10))) +
        row(
          pick('paint', 'LED', {
            fixed: 'Solid|定色',
            hue: 'Hue|色相',
            segments: 'Segments|分段',
            speed: 'Speed|速度',
            bend: 'Bend|转弯',
            level: 'Level|电平',
            height: 'Height|高度',
            flash: 'Flash|频闪',
          }),
          s.paint === 'flash'
            ? n('lightHz', 'Hz')
            : s.paint === 'segments'
              ? n('segments', 'Segments|段数', 1, 64, 1)
              : s.paint === 'hue'
                ? n('cycles', 'Cycles|色相圈数')
                : '',
          dynamic ? '' : check('blank', 'Blank|消隐'),
        ) +
        (s.paint === 'segments'
          ? row(
              ...s.segmentColors
                .slice(0, s.segments)
                .map((_, i) => n(`segmentColors.${i}`, `#${i + 1}`, '', '', 'any', 'color')),
            )
          : ''),
      dynamic || ['volume', 'reflect'].includes(s.mode),
    );
  const timing = () =>
    section(
      'timing',
      'Sequence|序列',
      row(
        n('nodes', 'Nodes|节点', 1, 4096, 1),
        n('hz', 'Hz', 1, 10000, 1),
        n('stepUs', 'Δt / µs', 25, 1e9, 1),
      ) +
        row(
          pick('interpolation', 'Interpolation|插值', { 0: 'STEP', 1: 'LINEAR', 2: 'SPLINE' }),
          n('loops', 'Loops|循环次数', 0, 99999, 1),
        ) +
        row(n('maxSpeed', 'µm/s', 0, 4294967295, 1), n('maxAccel', 'µm/s²', 0, 4294967295, 1)) +
        row(n('rate', 'Rate / ×|倍率 ×', 0, 16), n('ease', 'Ease / ms|缓动 ms', 0, 60000, 1)) +
        row(check('keep', 'KEEP_PHASE'), check('hold', 'HOLD_LAST')) +
        row(button('swap', 'Hot swap|热切换'), button('target', 'Target|更新单节点')) +
        `<output id="cp-arena"></output>`,
    );
  const sonar = () =>
    section(
      'sonar',
      'Four microphones|四麦采集',
      row(check('continuous', 'Continuous|连续流'), check('baseband', 'Baseband|基带密度')) +
        row(
          n('start', 'Start|起始', 0, 65535, 1),
          n('step', 'Step|步进', 1, 65535, 1),
          n('width', 'Width|窗宽', 1, 64, 1),
          n('count', 'Gates|门数', 1, 64, 1),
        ) +
        row(
          pick('probe', 'Probe|探测源', {
            plane: 'Plane|平面波',
            focus: 'Focus|聚焦',
            single: 'Single|单通道',
          }),
          n('averages', 'Average|平均次数', 1, 64, 1),
          check('differential', '0/180°'),
        ) +
        (s.probe === 'single' && s.mode !== 'raw' && s.mode !== 'cal'
          ? select('local.index', 'us_tx', numOpts(Array.from({ length: 84 }, (_, i) => i)))
          : '') +
        row(n('pulse', 'Cycles · 0 = CW|脉冲周期 · 0 为连续波', 0, 65532, 4), check('coherent', 'TDoA + φ')) +
        (s.probe === 'single' && !s.continuous && !s.wait
          ? `<p>${label('For pulsed probes, H assumes a parallel reflector and needs three clear echo onsets.|脉冲探测的 H 按平行反射板估算，需至少三路清晰的回波前沿。')}</p>`
          : '') +
        row(button('background', 'Subtract background|扣除背景'), button('clearBg', 'Clear|清除')) +
        row(
          pick('fft', 'FFT', numOpts([64, 128, 256, 512, 1024, 2048, 4096, 8192])),
          select('local.mic', 'Mic|麦克风', numOpts([0, 1, 2, 3])),
        ) +
        row(
          button(
            'capture',
            s.continuous || s.wait ? 'Capture|采集' : 'Probe & capture|发射并采集',
            'activity',
          ),
          button('micStop', 'Stop mic|停采'),
          button('toHeight', 'Use H|填入 H'),
          button('toGap', 'Use D|填入 D'),
        ) +
        row(button('iqCsv', 'CSV', 'download'), button('iqBin', 'BIN', 'download')) +
        row(
          pick('gridLayer', 'C-scan|面扫描', { power: 'Echo|回波强度', tof: 'ToF / µs|飞行时间 µs' }),
          n('grid', 'Grid|网格', 2, 64, 1),
          n('extent', '± mm', 0.1),
        ) +
        row(button('grid', 'C-scan TX|面扫描发射'), button('bscan', 'B-scan TX|线扫描发射')) +
        `<p>${label('For live tracking, select Arm mic and a mapping before Run. Use PA9 edge capture for direct one-way D.|跟踪前选择「联合采集」与联动项，再实机运行。单程 D 使用 PA9 边沿采集。')}</p>` +
        row(
          pick('feedback', 'Mapping|联动', {
            off: 'Off|关',
            z: 'Range → Z|距离 → Z',
            xyz: 'TDoA → XYZ',
            gain: 'Range → dB|距离 → 音量',
            cutoff: 'Range → LP|距离 → 低通',
            rgb: 'Speed → RGB|速度 → RGB',
            am: 'Speed → AM|速度 → AM',
          }),
          n('mapping', 'Scale|系数'),
          n('smooth', 'α', 0, 1),
        ),
      s.mode === 'sonar',
    );
  const force = () =>
    section(
      'scan',
      'Step scan|步进扫描',
      row(
        pick('variable', 'Variable|变量', { level: 'Level|电平', z: 'Z', charge: 'ℓ' }),
        n('from', 'From|起点'),
        n('to', 'To|终点'),
      ) +
        row(
          n('increment', 'Step|步长', 0.001),
          n('dwell', 'Dwell / s|驻留 s', 0.05, 60),
          n('scanLoops', 'Loops|循环', 0, 99999, 1),
        ) +
        row(button('scan', 'Start scan|开始扫描', 'play'), button('cancelScan', 'End scan|结束扫描')) +
        `<output id="cp-step"></output>`,
      true,
    );
  const boardPanel = () =>
    section(
      'board',
      'Array & medium|阵列与介质',
      layout() +
        row(
          bool('b.enabled', 'Transmit|参与发射'),
          s.engine.endsWith('Seq') ? '' : input('b.master', 'Master|总增益', 0, 255, 1),
          input('b.steps', 'Ramp|斜坡步数', 2, 32, 1),
        ) +
        row(
          input('b.speed', 'm/s', 200, 500),
          n('temperature', '°C', -40, 100),
          pick('gas', 'Gas|介质', { air: 'Air|空气', co2: 'CO₂', he: 'He' }),
        ) +
        row(button('speed', 'Calculate|换算'), button('syncSpeed', 'Sync speed|同步声速')) +
        row(
          input('b.brightness', 'LED', 0, 255, 1),
          bool('b.independent', 'Own RGB|独立灯光'),
          input('b.color', 'RGB', '', '', 'any', 'color'),
        ) +
        row(check('linear', 'LINEARIZE'), check('calibrated', 'CALIBRATED')) +
        (spatialDrive(s) ? `<p>${label('SPACE always applies stored trims.|SPACE 始终应用已存校准表。')}</p>` : '') +
        row(
          button('apply', 'Apply board|应用到板卡'),
          button('light', 'RGB test|试灯'),
          button('coords', 'XYZ CSV', 'download'),
        ),
    );
  const sync = () =>
    section(
      'sync',
      'PA9',
      row(
        select('b.syncMode', 'Role|角色', { 0: 'Capture|独立 / 捕获', 1: 'Follower|副阵', 2: 'Source|主阵' }),
        input('b.trim', 'Trim', 0, 255, 1),
        input('b.bias', 'ΔΦ', 0, 255, 1),
      ) +
        txt('pairName', 'Pair name|板卡组合名') +
        row(button('sync', 'SYNC_SET'), button('saveTrim', 'Save|保存'), button('loadTrim', 'Load|载入')) +
        row(button('pair', 'A → B'), button('trimSweep', 'Sweep|扫相'), button('cancelScan', 'End|结束')) +
        row(check('wait', 'WAIT_SYNC'), check('withMic', 'Arm mic|联合采集')) +
        `<p>${label('WAIT_SYNC needs capture mode on each board. Send the rising edge only after all boards are armed.|WAIT_SYNC 需要每块板都选捕获模式。所有板卡显示已武装后再送上升沿。')}</p>` +
        row(button('align', 'Read direct phase|读直达相位'), button('useAlignment', 'Use trim|采用补偿')) +
        `<output id="cp-phase"></output>`,
    );
  const pad = () =>
    section(
      'pad',
      'Input|输入控制',
      row(check('pad', 'Gamepad|手柄'), n('streamHz', 'DIRECT / Hz', 1, 1000, 1)) +
        (s.pad
          ? ['LX', 'LY', 'RX', 'RY', 'LT', 'RT']
              .map((k, i) =>
                pick(`bindings.${i}`, k, {
                  x: 'X',
                  y: 'Y',
                  z: 'Z',
                  roll: 'Roll',
                  pitch: 'Pitch',
                  yaw: 'Yaw',
                  theta: 'θ',
                  phi: 'φ',
                  gain: 'Gain',
                }),
              )
              .join('')
          : ''),
    );
  const depth = () =>
    `<p>${label('Start sends ultrasound bursts from the selected array. Choose its USB port if prompted.|启动后，所选阵列将发射超声短脉冲。未连接时请在弹窗中选择设备串口。')}</p>` +
    `<output id="cp-depth-stats" aria-live="off"></output>` +
    button('points', 'Point cloud CSV|点云 CSV', 'download') +
    `<p>${label('Move slowly. F frames the cloud, 7 looks down on XY. Stop freezes the last view. Points show likely reflectors, not solid surfaces. Distant points refresh more slowly.|请缓慢移动。按 F 框选点云，按 7 俯视 XY，停发后保留画面。点表示可能的反射位置，不是完整表面。远处更新较慢。')}</p>`;
  const tweezers = () =>
    `<output id="cp-trap" role="status"></output>` +
    row(button('lock', 'Lock|锁紧', '', true), button('track', 'Run path|运行轨迹'), button('hover', 'Return to hover|归位悬停')) +
    `<p>${label('Face up. Catch starts emission at 80. Guide a 1.5–2 mm foam bead into the core on fine mesh. Remove the mesh, then Lock. Release drops the bead.|单板朝上。点「捕获」以增益 80 开始发射。用薄纱网把 1.5–2 mm 泡沫球送入暗核，稳定后移走网，再点「锁紧」。释放会落球。')}</p>` +
    pick('trap', 'Trap after lock|锁紧声场', { altVortex: 'Alternating vortex|交替涡旋', vortexBottle: 'Vortex + bottle|涡旋与声瓶' }) +
    (s.trap === 'vortexBottle' ? `<p>${label('Try Z = 40 mm. Above 48 mm the trap switches to alternating vortex.|建议 Z = 40 mm。高于 48 mm 自动回退为交替涡旋。')}</p>` : '') +
    xyz('s.center') +
    row(button('park', 'Park|停泊'), button('recall', 'Recall|工作位'), n('color', 'RGB', '', '', 'any', 'color')) +
    row(pick('hz', 'TDM / Hz', numOpts([500, 800, 1000])), n('workMaster', 'Master|工作增益', 40, 154, 1)) +
    row(n('maxSpeed', 'v / µm/s', 1000, 60000, 1), n('maxAccel', 'a / µm/s²', 1000, 800000, 1)) +
    check('resident', 'Store short loops on board|短轨迹片上常驻') +
    `<p>${label('R ≤ 22 mm, Z 28–60 mm. Long loops, color changes and pen lifts use USB streaming.|半径 ≤ 22 mm，高度 28–60 mm。长轨迹、变色和多笔画消隐走 USB 流。')}</p>` + path();
  const panels = () => s.mode === 'vibration'
    ? `<fieldset id="cp-listen-settings">${row(n('aimX', 'Azimuth / °|方位角 / °', -30, 30, 0.1),
        n('aimY', 'Elevation / °|俯仰角 / °', -30, 30, 0.1))}${row(n('probeLevel', 'Transmit level / 128|发射电平 / 128', 1, 128, 1),
        pick('receiver', 'Receiver|接收通道', { '-1': 'Adaptive|自适应', 0: 'RX 0', 1: 'RX 1', 2: 'RX 2', 3: 'RX 3' }))}</fieldset>` +
      `<p>${label('Aim relative to the board. Positive angles point toward +X and +Y. Stop to change the beam. A higher drive can overload the receivers.|正角分别指向板上 +X 和 +Y。停发后可调整波束。发射电平过高会使接收端过载。')}</p>`
    : s.mode === 'depth' ? depth() : dynamic ? tweezers() :
    sceneControls() +
    (s.mode === 'cal' ? cal() : '') +
    (['raw', 'cal'].includes(s.mode) ? channel() : '') +
    (s.mode === 'audio' ? audio() : '') +
    (s.mode === 'sonar' ? sonar() : '') +
    (s.mode === 'force' ? force() : '') +
    (s.mode !== 'cal' ? path() + beam() + sources() : '') +
    section('advanced', 'Advanced|高级', advanced());
  const advanced = () =>
    (!['audio', 'cal'].includes(s.mode) ? am() : '') +
    (['cal', 'sonar'].includes(s.mode)
      ? ''
      : section(
          'playback',
          'Playback|驱动方式',
          pick('engine', 'Engine|引擎', s.mode === 'audio' ? { env: 'ENVELOPE' } : engines) +
            (s.engine === 'env'
              ? `<p>${label('Restart to change gain, linearization or aperture mask.|增益、线性化与孔径掩码在重新运行后生效。')}</p>`
              : s.engine === 'phase'
                ? `<p>${label('Initial RAW levels stay fixed until restart.|初始 RAW 电平保持到下次重新运行。')}</p>`
                : ''),
        )) +
    (s.mode !== 'cal' ? timing() : '') +
    (s.engine === 'env'
      ? section(
          'env',
          'Envelope|包络',
          row(
            n('input', 'In / Hz', 1000, 192000, 1),
            pick('outputDivider', 'Out / Hz', { 1: b.profile.carrier, 2: b.profile.carrier / 2 }),
            n('prebuffer', 'Buffer|预缓冲', 32, 32768, 1),
          ),
        )
      : '') +
    section(
      'particle',
      'Particle model|粒子模型',
      row(check('particle', 'Track|跟随'), n('stiffness', 'f₀ / Hz', 0.01, 1000), n('damping', 'ζ', 0, 10)) +
        `<p>${label('Damped motion about a moving target. Not a stability prediction.|围绕移动目标的阻尼运动，不预测实际悬浮稳定性。')}</p>`,
    ) +
    pad();
  const device = () => dynamic
    ? row(bool('b.enabled', 'Transmit|参与发射'), input('b.speed', 'm/s', 200, 500), input('b.brightness', 'LED', 0, 255, 1))
    : s.mode === 'vibration'
    ? `<fieldset id="cp-transmit">${bool('b.enabled', 'Transmit|参与发射')}</fieldset>`
    : s.mode === 'depth'
    ? `<fieldset id="cp-transmit">${row(bool('b.enabled', 'Transmit|参与发射'), input('b.master', 'Master|总增益', 0, 255, 1))}</fieldset>`
    : boardPanel() + sync() + (s.mode !== 'sonar' ? sonar() : '');
  return { label, button, row, select, pick, input, n, check, section, panels, device, layout };
}
