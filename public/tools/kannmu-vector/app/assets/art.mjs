import { uid, I, blank, layer, defaultStyle } from './model.mjs';
export const make = (type, name, props, style = {}) => ({
  id: uid(),
  name,
  type,
  matrix: [...I],
  style: { ...defaultStyle(), ...style },
  ...props,
});
// A small editable print: every band, orbit, circle and letter is a native drawing object.
export function sample(t) {
  const d = blank(t('Tidal study', '潮汐习作'));
  const back = layer(t('Paper', '纸张')),
    land = layer(t('Headlands', '海岸')),
    sky = layer(t('Sky', '天空')),
    type = layer(t('Lettering', '文字'));
  const rect = (n, x, y, w, h, fill) =>
    make('rect', n, { x, y, width: w, height: h, radii: [0, 0, 0, 0] }, { fill });
  const ellipse = (n, x, y, w, h, fill) =>
    make('ellipse', n, { x, y, width: w, height: h, startAngle: 0, endAngle: 360, innerRadius: 0 }, { fill });
  const shape = (n, points, fill) =>
    make(
      'path',
      n,
      {
        nodes: points.map((p) => ({
          x: p[0],
          y: p[1],
          ...(p[2] ? { in: { x: p[2][0], y: p[2][1] } } : {}),
          ...(p[3] ? { out: { x: p[3][0], y: p[3][1] } } : {}),
        })),
        closed: true,
      },
      { fill },
    );
  const text = (name, x, y, value, size, color, weight = 500) =>
    make(
      'text',
      name,
      { x, y, text: value, fontFamily: 'sans-serif', fontSize: size, fontWeight: weight },
      { fill: color },
    );
  back.objects = [
    rect(t('Ivory paper', '象牙色纸'), 0, 0, 800, 560, '#fff5dc'),
    rect(t('Morning sky', '晨空'), 37, 36, 726, 388, '#f8bc92'),
  ];
  sky.objects = [ellipse(t('Sun', '太阳'), 453, 72, 187, 187, '#ef5f3d')];
  for (let i = 0; i < 5; i++) {
    const y = 205 + i * 10;
    sky.objects.push(rect(t('Sunlight', '日光') + ' ' + (i + 1), 452, y, 190, 2 + i * 0.55, '#f8bc92'));
  }
  land.objects = [
    shape(
      t('Distant ridge', '远山'),
      [
        [37, 336],
        [216, 226, null, [287, 188]],
        [387, 224, [327, 180], [456, 256]],
        [573, 204, [520, 245], [626, 166]],
        [763, 181],
        [763, 424],
        [37, 424],
      ],
      '#b57579',
    ),
    shape(
      t('Blue headland', '蓝色海岬'),
      [
        [37, 288],
        [202, 270, [120, 233], [281, 298]],
        [372, 309, [298, 346], [465, 251]],
        [586, 276, [505, 250], [668, 306]],
        [763, 253],
        [763, 424],
        [37, 424],
      ],
      '#536678',
    ),
    shape(
      t('Deep water', '深水'),
      [
        [37, 356],
        [195, 334, [120, 367], [302, 302]],
        [456, 332, [332, 294], [551, 366]],
        [672, 330, [585, 362], [721, 311]],
        [763, 302],
        [763, 424],
        [37, 424],
      ],
      '#244d56',
    ),
    shape(
      t('Near shore', '近岸'),
      [
        [37, 395],
        [235, 378, [139, 402], [315, 349]],
        [449, 397, [348, 357], [554, 426]],
        [672, 379, [607, 388], [726, 368]],
        [763, 363],
        [763, 424],
        [37, 424],
      ],
      '#233641',
    ),
  ];
  type.objects = [
    text(t('Caption', '题头'), 37, 460, 'COASTAL FIELD NOTES', 13, '#6e594a', 600),
    text(t('Title', '标题'), 34, 525, 'Tidal Study', 60, '#2d3841', 600),
    text(t('Edition', '版次'), 660, 515, 'PL.  001', 19, '#485750', 600),
  ];
  d.layers = [back, sky, land, type];
  return d;
}
