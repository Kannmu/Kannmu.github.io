import { structuralTimber, trimmedHandrail } from './palace-solids.js';
import { PLANK_DEPTH, RAIL } from './palace-geometry.js';

const up = [0, 1, 0],
  down = [0, -1, 0];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// The walker accepts axis-aligned rectangular supports. Scan thin strips of
// the actual rotated polygon rather than filling the AABB of the whole span.
function walkSurface(mesh, polygon, direction, floorAt) {
  if (!mesh.detail) return;
  const u = Math.abs(direction[0]) > Math.abs(direction[1]) ? 0 : 2,
    v = 2 - u;
  const edges = polygon.map((p, i) => [p, polygon[(i + 1) % polygon.length]]);
  const start = Math.min(...polygon.map(p => p[u])),
    end = Math.max(...polygon.map(p => p[u]));
  const steps = Math.ceil((end - start) / 0.25);
  for (let i = 0; i < steps; i++) {
    const lo = start + ((end - start) * i) / steps,
      hi = start + ((end - start) * (i + 1)) / steps,
      mid = (lo + hi) * 0.5;
    const intersections = [];
    for (const [a, b] of edges)
      if (mid >= Math.min(a[u], b[u]) && mid < Math.max(a[u], b[u])) {
        intersections.push(a[v] + ((mid - a[u]) * (b[v] - a[v])) / (b[u] - a[u]));
      }
    if (intersections.length < 2) continue;
    const first = Math.min(...intersections),
      last = Math.max(...intersections);
    const across = Math.max(1, Math.ceil((last - first) / 0.45));
    for (let k = 0; k < across; k++) {
      const a = first + ((last - first) * k) / across,
        b = first + ((last - first) * (k + 1)) / across;
      const x0 = u === 0 ? lo : a,
        x1 = u === 0 ? hi : b,
        z0 = u === 2 ? lo : a,
        z1 = u === 2 ? hi : b;
      // Both ends of the plank land in the same or adjacent course. Small
      // rectangles retain the cross-slope term within a few centimetres.
      const h0 = floorAt(u === 0 ? x0 : (x0 + x1) / 2, u === 2 ? z0 : (z0 + z1) / 2);
      const h1 = floorAt(u === 0 ? x1 : (x0 + x1) / 2, u === 2 ? z1 : (z0 + z1) / 2);
      mesh.floor(x0, z0, x1, z1, h0, h1, u === 0 ? 1 : 2);
      mesh.obstruction(x0, Math.min(h0, h1) - PLANK_DEPTH, z0, x1, Math.min(h0, h1) - 0.09, z1, true);
    }
  }
}

export function suspensionBridge(mesh, bridge, shade, surface) {
  const { from, to, width = 2.4, platformHalf = 3.24 } = bridge;
  const length = Math.hypot(to[0] - from[0], to[2] - from[2]);
  if (length < 2 * platformHalf + 1) return;
  const dx = (to[0] - from[0]) / length,
    dz = (to[2] - from[2]) / length,
    nx = -dz,
    nz = dx,
    r = width / 2;
  // Each edge of a diagonal plank hits the square pier at a different station.
  const cut = (u, sign) =>
    Math.min(
      dx ? (platformHalf - sign * Math.sign(dx) * nx * u) / Math.abs(dx) : Infinity,
      dz ? (platformHalf - sign * Math.sign(dz) * nz * u) / Math.abs(dz) : Infinity,
    );
  const shoulder = (platformHalf + r * Math.min(Math.abs(dx), Math.abs(dz))) / Math.max(Math.abs(dx), Math.abs(dz));
  const rise = s => from[1] + (to[1] - from[1]) * clamp((s - shoulder) / (length - 2 * shoulder), 0, 1);
  const pos = (u, s, h = 0) => [from[0] + dx * s + nx * u, rise(s) + h, from[2] + dz * s + nz * u];
  const floorAt = (x, z) => rise((x - from[0]) * dx + (z - from[2]) * dz);
  // Rasterize the entire bed once. Sampling separately at each plank or
  // longitudinal seam can leave alternating sub-centimetre cracks at 45 deg.
  walkSurface(mesh, [pos(-r, 0), pos(r, 0), pos(r, length), pos(-r, length)], [dx, dz], floorAt);
  const lanes = [-r, r];
  for (const sign of [-1, 1]) {
    const corner = sign * platformHalf * (Math.sign(dx) * nx + Math.sign(dz) * nz);
    if (corner > -r + 0.005 && corner < r - 0.005 && !lanes.some(v => Math.abs(v - corner) < 0.005)) lanes.push(corner);
  }
  lanes.sort((a, b) => a - b);
  const stations = [shoulder];
  const n = Math.max(1, Math.ceil((length - 2 * shoulder) / (mesh.detail ? 0.95 : 1.9)));
  for (let i = 1; i <= n; i++) stations.push(shoulder + ((length - 2 * shoulder) * i) / n);
  const face = (p, m, s, n) => {
    mesh.quad(p, m, s, n);
    mesh.skin(p);
  };
  for (let j = 1; j < lanes.length; j++) {
    const left = lanes[j - 1],
      right = lanes[j];
    const sections = [
      [cut(left, 1), cut(right, 1)],
      ...stations.map(s => [s, s]),
      [length - cut(left, -1), length - cut(right, -1)],
    ];
    for (const [k,d] of [[0,-1],[sections.length-1,1]]) {
      const [a,b]=sections[k],pa=pos(left,a),pb=pos(right,b);
      face([pa,pb,pos(right,b,-PLANK_DEPTH),pos(left,a,-PLANK_DEPTH)],surface.beam,shade,[dx*d,0,dz*d]);
    }
    for (let i = 1; i < sections.length; i++) {
      const [a, b] = sections[i - 1],
        [c, d] = sections[i];
      if (Math.max(c - a, d - b) < 0.003) continue;
      const top = [pos(left, a), pos(right, b), pos(right, d), pos(left, c)];
      const low = top.map(([x, y, z]) => [x, y - PLANK_DEPTH, z]);
      mesh.macroSkin(top); mesh.macroSkin(low);

      // At diagonal pier corners an apron can terminate in one point.
      for (const k of [0, 2]) {
        const ids = k === 0 ? [0, 1, 2] : [0, 2, 3];
        if ((k === 0 ? d - b : c - a) < 0.003) continue;
        face(
          ids.map(v => top[v]),
          surface.board,
          Math.min(7, shade + (i % 3 === 0 ? 1 : 0)),
          up,
        );
        face(
          ids.map(v => low[v]),
          surface.beam,
          shade,
          down,
        );
      }
      if (j === 1 && c - a > 0.003) face([top[0], low[0], low[3], top[3]], surface.lacquer, shade, [-nx, 0, -nz]);
      if (j === lanes.length - 1 && d - b > 0.003) face([top[1], low[1], low[2], top[2]], surface.lacquer, shade, [nx, 0, nz]);
    }
  }
  for (const sign of [-1, 1]) {
    const u = sign * (r - 0.06),
      a = cut(u, 1),
      b = length - cut(u, -1);
    const count = Math.max(3, Math.ceil((b - a) / 2.1));
    let prev, previousMast, previousRadius;
    for (let i = 0; i <= count; i++) {
      const t = i / count,
        s = a + (b - a) * t;
      const rail = pos(u, s, RAIL.top),
        mast = pos(u, s, 1.14 + 1.15 * (2 * t - 1) ** 2);
      const radius=i===0||i===count?RAIL.post:.042;
      // Match the post's faces to the local span axis, including diagonals.
      const rim=h=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([p,q])=>[mast[0]+radius*(p*dx+q*nx),h,mast[2]+radius*(p*dz+q*nz)]);
      const foot=rim(rise(s)-PLANK_DEPTH), head=rim(mast[1]);
      face(foot,surface.lacquer,shade,down); face(head,surface.lacquer,shade,up);
      for(let j=0;j<4;j++){const k=(j+1)&3;face([foot[j],head[j],head[k],foot[k]],surface.lacquer,shade);}
      mesh.obstruction(mast[0]-radius,foot[0][1],mast[2]-radius,mast[0]+radius,mast[1],mast[2]+radius,true);
      if (prev) {
        trimmedHandrail(mesh,prev,rail,previousRadius,radius,RAIL.radius,RAIL.depth,surface.lacquer,shade);
        structuralTimber(mesh, previousMast, mast, 0.034, surface.brass, shade);
      }
      prev = rail;
      previousMast = mast;
      previousRadius=radius;
    }
  }
}
