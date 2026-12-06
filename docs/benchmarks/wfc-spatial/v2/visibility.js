import {geometry, markID, featureID} from './render.js';
import {LEVEL, PITCH} from './world.js';

// A rendered box has a sheared Y coordinate on ramps. Test the segment in
// the box's unsheared frame, including closed walls, mantles and columns.
export function intersectsBox(origin, delta, box) {
  let nearest = 0, farthest = 1;
  for (let axis = 0; axis < 3; axis++) {
    const value = origin[axis] - box[axis] - (axis === 1 ? box[6] * (origin[0] - box[0]) + box[7] * (origin[2] - box[2]) : 0);
    const speed = delta[axis] - (axis === 1 ? box[6] * delta[0] + box[7] * delta[2] : 0);
    const half = box[axis + 3] / 2;
    if (Math.abs(speed) < 1e-10) {
      if (Math.abs(value) > half) return false;
      continue;
    }
    const a = (-half - value) / speed, b = (half - value) / speed;
    nearest = Math.max(nearest, Math.min(a, b));
    farthest = Math.min(farthest, Math.max(a, b));
    if (nearest > farthest) return false;
  }
  return farthest > 1e-6 && nearest < 1 - 1e-6;
}

// Visibility for the composite question means a direct ray to the marker
// from the starting eye, independent of where the camera points or its FOV.
export function visibleLandmark(world, config, start, goal) {
  const origin = [start.x * PITCH, start.y * LEVEL + config.camera_height, start.z * PITCH];
  const anchor = [goal.x * PITCH - 1.13, goal.y * LEVEL + (goal.feature ? .91 : 1.43), goal.z * PITCH + 1.13];
  const delta = anchor.map((point, axis) => point - origin[axis]);
  const targetID = goal.feature ? featureID : markID(goal, ...config.grid);
  const renderConfig = {...config, extent: 'bounded'};
  for (const room of world.nodes.values()) {
    // Broad phase: the room, both half-portals and their ramp/ceiling bounds.
    if (!intersectsBox(origin, delta, [room.x * PITCH, room.y * LEVEL + 1.4, room.z * PITCH, PITCH + .02, 6.6, PITCH + .02, 0, 0])) continue;
    const data = geometry({nodes: [room]}, renderConfig);
    for (let i = 0; i < data.length; i += 11) {
      if (room.id === goal.id && data[i + 9] === targetID) continue;
      if (intersectsBox(origin, delta, data.subarray(i, i + 11))) return false;
    }
  }
  return true;
}
