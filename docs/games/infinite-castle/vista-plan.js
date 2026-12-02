import { BAND_HEIGHT, WIDTH, bandAt, bandBase, coord } from '../foldlight/grid.js';

export const VISTA_RANGE = 1600;
export const VISTA_JOIN = 600;

export function playableJobs(shared, pose, limit, previous, coarse) {
  const { x, y, z, yaw = 0, pitch = 0 } = pose;
  const cp = Math.cos(pitch), fx = -Math.sin(yaw) * cp, fy = Math.sin(pitch), fz = -Math.cos(yaw) * cp;
  const cy = bandAt(y), cx = Math.floor(x/WIDTH), cz = Math.floor(z/WIDTH);
  const detail = shared.filter(job => job.detail), keys = new Set(detail.map(job => job.key));
  const near = [], rings = [[],[],[]];
  for (let iy = cy - 7; iy <= cy + 7; iy++) for (let iz = cz - 4; iz <= cz + 4; iz++) {
    for (let ix = cx - 4; ix <= cx + 4; ix++) {
      const dx = (ix+.5)*WIDTH-x, dy = bandBase(iy)+BAND_HEIGHT*.5-y, dz = (iz+.5)*WIDTH-z;
      const d = Math.hypot(dx,dy,dz);
      if (d > 248) continue;
      const key = coord(ix,iz,iy);
      if (keys.has(key)) continue;
      const depth = dx*fx + dy*fy + dz*fz;
      const distance = Math.hypot(Math.max(0,Math.abs(dx)-WIDTH*.5), Math.max(0,Math.abs(dy)-BAND_HEIGHT*.5),
        Math.max(0,Math.abs(dz)-WIDTH*.5));
      if (distance > 220) continue;
      const retained = previous.has(key) ? 5 : 0;
      const job = { key,cx:ix,cy:iy,cz:iz,lod:1,detail:false,skyline:false,proxy:false,distance,
        score: (d-depth)*.81 + Math.abs(dy)*.10 + distance*.11 - retained };
      if (distance <= WIDTH) near.push(job);
      if (depth + 45 > .27*d || distance < 45) rings[Math.min(2,Math.floor(distance / 73.34))].push(job);
    }
  }
  // Keep the shared planner's predictive collision reserves first, including
  // all eight districts at a three-axis join. Fill remaining slots in 3D.
  near.sort((a,b) => a.distance-b.distance || a.score-b.score);
  for (const job of near) {
    if (detail.length >= (coarse ? 7 : 9)) break;
    job.lod = 0; job.detail = true;
    detail.push(job); keys.add(job.key);
  }
  const jobs = [...detail];
  for (let n = 0; n < rings.length; n++) {
    const ring = rings[n].filter(job => !keys.has(job.key)).sort((a,b) => a.score-b.score);
    const count = Math.ceil((limit-jobs.length)/(rings.length-n));
    jobs.push(...ring.slice(0,count));
  }
  return jobs;
}

// Render cells enclose many district silhouettes. Their keys never depend on the
// camera; only the selected cells and their priority change as the player turns.
export function vistaJobs(pose, coarse, previous, tier = 0) {
  const { x, y, z, yaw = 0, pitch = 0 } = pose;
  const c = Math.cos(pitch), fx = -Math.sin(yaw) * c, fy = Math.sin(pitch), fz = -Math.cos(yaw) * c;
  const layers = [];
  for (const lod of [2, 3]) {
    const far = lod === 3;
    const step = far ? WIDTH * 4 : WIDTH;
    const height = far ? BAND_HEIGHT * 8 : BAND_HEIGHT;
    const start = far ? VISTA_JOIN : 220;
    const end = far ? VISTA_RANGE : VISTA_JOIN;
    const radius = Math.hypot(step, height, step) * .5;
    const reach = end + radius;
    const rings = [[], [], []];
    for (let iz = Math.floor((z - reach) / step); iz <= Math.floor((z + reach) / step); iz++) {
      const wz = (iz + .5) * step, dz = wz - z;
      for (let iy = Math.floor((y - reach) / height); iy <= Math.floor((y + reach) / height); iy++) {
        const wy = (iy + .5) * height, dy = wy - y;
        const yz = dy * dy + dz * dz;
        if (yz >= reach * reach) continue;
        for (let ix = Math.floor((x - reach) / step); ix <= Math.floor((x + reach) / step); ix++) {
          const wx = (ix + .5) * step, dx = wx - x, d = Math.sqrt(dx * dx + yz);
          if (d < start - (far ? 36 : 20) || d > end + (far ? 0 : 32)) continue;
          const depth = dx * fx + dy * fy + dz * fz;
          // Padded view cone while streaming; the renderer applies the exact frustum.
          if (depth + radius < .36 * d) continue;
          const key = `vista:${lod}:${ix},${iy},${iz}`;
          const norm = Math.min(.999, Math.max(0, (d - start) / (end - start)));
          const ring = Math.floor(norm * rings.length);
          const score = (d - depth) / Math.max(d, 1) + .11 * norm - (previous.has(key) ? .09 : 0);
          rings[ring].push({ key, lod, proxy: true, ix, iy, iz, worldX: wx, worldY: wy, worldZ: wz,
            step, height, radius, distance: d, score });
        }
      }
    }
    const count = Math.floor((far ? (coarse ? 18 : 34) : (coarse ? 52 : 76)) * (1 - .08 * tier));
    for (const ring of rings) layers.push(ring.sort((a, b) => a.score - b.score).slice(0, count));
  }
  // Interleave bands so the first worker packet includes the horizon and the
  // near skyline; neither can make the other wait for a whole ring to build.
  const jobs = [];
  const order = [0, 5, 1, 4, 2, 3];
  const longest = Math.max(...layers.map(layer => layer.length));
  for (let i = 0; i < longest; i++) for (const layer of order) {
    if (i < layers[layer].length) jobs.push(layers[layer][i]);
  }
  return jobs;
}
