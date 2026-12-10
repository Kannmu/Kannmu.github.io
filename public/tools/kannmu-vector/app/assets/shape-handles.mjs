import { clamp } from './model.mjs';
const RAD = Math.PI / 180;
export function shapeHandles(o, localPixel = 1) {
  const { x = 0, y = 0, width: w, height: h } = o;
  if (!(w > 0 && h > 0)) return [];
  const cx = x + w / 2,
    cy = y + h / 2;
  const polar = (deg, ratio) => ({
    x: cx + ((Math.cos(deg * RAD) * w) / 2) * ratio,
    y: cy + ((Math.sin(deg * RAD) * h) / 2) * ratio,
  });
  const a = (key, p, en, zh) => ({ key, p, en, zh });
  if (o.type === 'ellipse') {
    const start = o.startAngle ?? 0,
      end = o.endAngle ?? 360;
    return [
      a('startAngle', polar(start, 0.76), 'Arc start', '圆弧起点'),
      a('endAngle', polar(end, 0.93), 'Arc end', '圆弧终点'),
      a(
        'innerRadius',
        polar((start + end) / 2 + 33, Math.max(o.innerRadius || 0, 0.2)),
        'Hole radius',
        '圆环内径',
      ),
    ];
  }
  if (o.type === 'polygon' || o.type === 'star') {
    const count = o.type === 'star' ? 'points' : 'sides';
    return [
      a(count, polar(-90, 0.71), 'Drag up for more vertices', '向上拖动增加顶点'),
      ...(o.type === 'star'
        ? [
            a(
              'innerRadius',
              polar(-90 + 180 / (o.points || 5), o.innerRadius || 0.45),
              'Star depth',
              '星角深度',
            ),
          ]
        : []),
    ];
  }
  if (o.type === 'rect' || o.type === 'frame') {
    const pad = Math.min(Math.min(w, h) * 0.15, 10 * localPixel);
    return [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ].map(([u, v], j) => {
      const r = Math.min(w / 2, h / 2, (o.radii?.[j] || 0) + pad);
      return a(
        'r' + j,
        { x: x + u * w + (u ? -r : r), y: y + v * h + (v ? -r : r) },
        'Corner radius',
        '单角圆角',
      );
    });
  }
  return [];
}
export function moveShapeHandle(o, key, p, initialP, dyPixels, shift) {
  const { x, y, width: w, height: h } = o,
    cx = x + w / 2,
    cy = y + h / 2,
    vx = (p.x - cx) / (w / 2),
    vy = (p.y - cy) / (h / 2);
  if (/^r[0-3]$/.test(key)) {
    const j = +key[1],
      sx = [1, -1, -1, 1][j],
      sy = [1, 1, -1, -1][j],
      r = clamp(
        (o.radii?.[j] || 0) + (sx * (p.x - initialP.x) + sy * (p.y - initialP.y)) / 2,
        0,
        Math.min(w, h) / 2,
      ),
      radii = [...(o.radii || [0, 0, 0, 0])];
    if (shift) radii.fill(r);
    else radii[j] = r;
    return { ...o, radii };
  }
  if (key === 'sides' || key === 'points')
    return { ...o, [key]: clamp((o[key] || 5) + Math.round(-dyPixels / 9), 3, 128) };
  if (key === 'innerRadius')
    return {
      ...o,
      innerRadius: clamp(Math.hypot(vx, vy), 0, 0.99),
      ...(o.type === 'ellipse' ? { arcMode: 'ring' } : {}),
    };
  let ang = (Math.atan2(vy, vx) / RAD + 360) % 360;
  if (shift) ang = Math.round(ang / 45) * 45;
  const other = key === 'startAngle' ? (o.endAngle ?? 360) : (o.startAngle ?? 0);
  if (key === 'startAngle') ang = other - ((other - ang + 720) % 360 || 360);
  else ang = other + ((ang - other + 720) % 360 || 360);
  return { ...o, [key]: ang };
}
