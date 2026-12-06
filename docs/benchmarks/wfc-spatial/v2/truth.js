// Private finite truth atlas for v2. Geometry is the published v2 renderer's
// geometry function, so occupancy/LOS remains independent of screenshots.
import {geometry, markID, featureID} from './render.js';
import {PITCH, LEVEL} from './world.js';

const cell = .6;
const bit = (bytes, index) => { bytes[index >>> 3] |= 1 << (index & 7); };
function packed(bytes) {
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return typeof btoa === 'function' ? btoa(text) : Buffer.from(bytes).toString('base64');
}
function intersects(a, velocity, box) {
  let lo = 0, hi = 1;
  for (let axis = 0; axis < 3; axis++) {
    const origin = axis === 1 ? a[1] - box[6] * (a[0] - box[0]) - box[7] * (a[2] - box[2]) : a[axis];
    const delta = axis === 1 ? velocity[1] - box[6] * velocity[0] - box[7] * velocity[2] : velocity[axis];
    const min = box[axis] - box[axis + 3] / 2, max = box[axis] + box[axis + 3] / 2;
    if (Math.abs(delta) < 1e-9) { if (origin < min || origin > max) return false; continue; }
    let t0 = (min - origin) / delta, t1 = (max - origin) / delta;
    if (t0 > t1) [t0, t1] = [t1, t0];
    lo = Math.max(lo, t0); hi = Math.min(hi, t1);
    if (lo > hi) return false;
  }
  return hi > 1e-6 && lo < 1 - 1e-6;
}
function hierarchy(boxes) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const {box} of boxes) for (let axis = 0; axis < 3; axis++) {
    const radius = (box[axis + 3] + (axis === 1 ? Math.abs(box[6]) * box[3] + Math.abs(box[7]) * box[5] : 0)) / 2;
    lo[axis] = Math.min(lo[axis], box[axis] - radius); hi[axis] = Math.max(hi[axis], box[axis] + radius);
  }
  const size = hi.map((v, axis) => v - lo[axis] + 1e-8);
  const bounds = [...hi.map((v, axis) => (lo[axis] + v) / 2), ...size, 0, 0];
  if (boxes.length <= 8) return {bounds, boxes};
  const axis = size.indexOf(Math.max(...size)), mid = boxes.length >> 1;
  const ordered = boxes.toSorted((a, b) => a.box[axis] - b.box[axis]);
  return {bounds, left: hierarchy(ordered.slice(0, mid)), right: hierarchy(ordered.slice(mid))};
}
function blocked(tree, origin, velocity, skip) {
  if (!intersects(origin, velocity, tree.bounds)) return false;
  if (tree.boxes) return tree.boxes.some(({box, owner}) => !(owner === skip.room && box[9] === skip.numeric_id) && intersects(origin, velocity, box));
  return blocked(tree.left, origin, velocity, skip) || blocked(tree.right, origin, velocity, skip);
}

export function featureLabel(n) {
  return n.feature ? (n.feature === 1 ? 'single white pillar' : n.feature === 2 ? 'double white pillar' : 'triple white pillar') : null;
}

export function atlas(config, part, cx, cz) {
  const [width, depth, floors] = config.grid;
  const origin = [(cx * width - .5) * PITCH, -cell, (cz * depth - .5) * PITCH];
  const dims = [10 * width, 6 * floors + 2, 10 * depth];
  const occupied = new Uint8Array(Math.ceil(dims.reduce((a, b) => a * b) / 8));
  const buckets = Array.from({length: width * depth}, () => []);
  const ids = [], landmarks = [];
  const reduced = {...config, extent: 'bounded'};
  for (const node of part) {
    ids.push(node.id);
    if (node.mark && config.preset !== 'neutral' || node.feature) {
      const id = markID(node, width, depth, floors);
      landmarks.push({id: String(id - 32), room: node.id, numeric_id: node.feature ? featureID : id, feature: node.feature ?? null,
        name: featureLabel(node), pos: [node.x * PITCH - 1.13, node.y * LEVEL + (node.feature ? .91 : 1.43), node.z * PITCH + 1.13]});
    }
    const boxes = geometry({nodes: new Map([[node.id, node]])}, reduced);
    const bucket = buckets[node.x - cx * width + (node.z - cz * depth) * width];
    for (let i = 0; i < boxes.length; i += 11) {
      const box = boxes.subarray(i, i + 11); bucket.push({box, owner: node.id});
      const lower = (lo, axis) => Math.max(0, Math.floor((lo - origin[axis]) / cell));
      const upper = (hi, axis) => Math.min(dims[axis] - 1, Math.ceil((hi - origin[axis]) / cell) - 1);
      for (let iz = lower(box[2] - box[5] / 2, 2); iz <= upper(box[2] + box[5] / 2, 2); iz++) {
        for (let ix = lower(box[0] - box[3] / 2, 0); ix <= upper(box[0] + box[3] / 2, 0); ix++) {
          const x0 = Math.max(-box[3] / 2, origin[0] + ix * cell - box[0]) * box[6];
          const x1 = Math.min(box[3] / 2, origin[0] + (ix + 1) * cell - box[0]) * box[6];
          const z0 = Math.max(-box[5] / 2, origin[2] + iz * cell - box[2]) * box[7];
          const z1 = Math.min(box[5] / 2, origin[2] + (iz + 1) * cell - box[2]) * box[7];
          for (let iy = lower(box[1] - box[4] / 2 + Math.min(x0, x1) + Math.min(z0, z1), 1); iy <= upper(box[1] + box[4] / 2 + Math.max(x0, x1) + Math.max(z0, z1), 1); iy++) bit(occupied, ix + dims[0] * (iz + dims[2] * iy));
        }
      }
    }
  }
  const trees = buckets.map(hierarchy), visible = new Uint8Array(Math.ceil(ids.length * landmarks.length / 8));
  function los(node, landmark) {
    const from = [node.x * PITCH, node.y * LEVEL + config.camera_height, node.z * PITCH];
    const velocity = landmark.pos.map((value, axis) => value - from[axis]);
    if (velocity[0] ** 2 + velocity[1] ** 2 + velocity[2] ** 2 > config.far ** 2) return false;
    let ix = node.x - cx * width, iz = node.z - cz * depth;
    let tx = velocity[0] === 0 ? Infinity : Math.abs(PITCH / (2 * velocity[0]));
    let tz = velocity[2] === 0 ? Infinity : Math.abs(PITCH / (2 * velocity[2]));
    const sx = Math.sign(velocity[0]), sz = Math.sign(velocity[2]), dx = tx * 2, dz = tz * 2;
    for (;;) {
      if (ix < 0 || iz < 0 || ix >= width || iz >= depth) break;
      if (blocked(trees[ix + iz * width], from, velocity, landmark)) return false;
      if (Math.min(tx, tz) >= 1) break;
      const x = tx <= tz, z = tz <= tx;
      if (x) { ix += sx; tx += dx; }
      if (z) { iz += sz; tz += dz; }
    }
    return true;
  }
  part.forEach((node, i) => landmarks.forEach((landmark, j) => { if (los(node, landmark)) bit(visible, i * landmarks.length + j); }));
  return {chunk: [cx, cz], voxel_m: cell, origin, dims, occupied: packed(occupied), rooms: ids,
    landmarks, visibility: packed(visible)};
}

export default atlas;
