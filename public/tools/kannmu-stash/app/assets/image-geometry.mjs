import { clamp } from './image-state.mjs';

export const contains = (box, point, padX = 0, padY = padX) => point.x >= box.x - padX && point.y >= box.y - padY &&
  point.x <= box.x + box.width + padX && point.y <= box.y + box.height + padY;

export function handles(box) {
  const { x, y, width: w, height: h } = box;
  return [
    ['nw', x, y], ['ne', x + w, y], ['se', x + w, y + h], ['sw', x, y + h],
    ['n', x + w / 2, y], ['e', x + w, y + h / 2], ['s', x + w / 2, y + h], ['w', x, y + h / 2],
  ];
}

export function moveBounds(box, dx, dy, area) {
  const right = area.x + area.width - box.width, bottom = area.y + area.height - box.height;
  return {
    x: clamp(Math.round(box.x + dx), area.x, Math.max(right, area.x)),
    y: clamp(Math.round(box.y + dy), area.y, Math.max(bottom, area.y)),
    width: box.width, height: box.height,
  };
}

export function moveLayer(layer, box, dx, dy, area) {
  const next = moveBounds(box, dx, dy, area);
  dx = next.x - box.x; dy = next.y - box.y;
  return { ...layer, x: layer.x + dx, y: layer.y + dy,
    ...(layer.type === 'arrow' ? { x2: layer.x2 + dx, y2: layer.y2 + dy } : {}) };
}

export function resizeBounds(box, handle, point, area, aspect = null) {
  const left = handle.includes('w'), right = handle.includes('e'), up = handle.includes('n'), down = handle.includes('s');
  const hx = left ? -1 : right ? 1 : 0, hy = up ? -1 : down ? 1 : 0;
  const ax = box.x + (left ? box.width : right ? 0 : box.width / 2);
  const ay = box.y + (up ? box.height : down ? 0 : box.height / 2);
  const px = Math.round(point.x), py = Math.round(point.y);
  const maxX = area.x + area.width, maxY = area.y + area.height;
  if (!aspect) {
    const x0 = left ? clamp(px, area.x, ax - 1) : box.x;
    const x1 = right ? clamp(px, ax + 1, maxX) : box.x + box.width;
    const y0 = up ? clamp(py, area.y, ay - 1) : box.y;
    const y1 = down ? clamp(py, ay + 1, maxY) : box.y + box.height;
    return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
  }
  const [rw, rh] = aspect;
  const capX = hx < 0 ? ax - area.x : hx ? maxX - ax : 2 * Math.min(ax - area.x, maxX - ax);
  const capY = hy < 0 ? ay - area.y : hy ? maxY - ay : 2 * Math.min(ay - area.y, maxY - ay);
  const k = clamp(Math.round(hx && hy ? ((px - ax) * hx * rw + (py - ay) * hy * rh) / (rw * rw + rh * rh) :
    hx ? (px - ax) * hx / rw : (py - ay) * hy / rh), 1, Math.max(1, Math.floor(Math.min(capX / rw, capY / rh))));
  const width = rw * k, height = rh * k;
  return { x: clamp(Math.round(ax - width * (hx < 0 ? 1 : hx ? 0 : .5)), area.x, maxX - width),
    y: clamp(Math.round(ay - height * (hy < 0 ? 1 : hy ? 0 : .5)), area.y, maxY - height), width, height };
}

export function drawBounds(a, b, area, aspect = null) {
  const left = b.x < a.x, up = b.y < a.y;
  const [rw, rh] = aspect ?? [1, 1];
  const x = clamp(a.x, area.x + (left ? rw : 0), area.x + area.width - (left ? 0 : rw));
  const y = clamp(a.y, area.y + (up ? rh : 0), area.y + area.height - (up ? 0 : rh));
  return resizeBounds({ x: x - (left ? rw : 0), y: y - (up ? rh : 0), width: rw, height: rh }, `${up ? 'n' : 's'}${left ? 'w' : 'e'}`, b, area, aspect);
}
