import { PLANK_DEPTH, RAIL } from './palace-geometry.js';

const up = [0, 1, 0],
  down = [0, -1, 0];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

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
  mesh.bridgeFloor(...from, dx, dz, length, r, shoulder, to[1] - from[1], PLANK_DEPTH);
  const member = (from, to, depth, width, material, tint, contact = true) => {
    const run = to.map((v,k) => v - from[k]);
    if (Math.hypot(...run) < .002) return;
    const center = from.map((v,k) => v + run[k]*.5 - (k===1 ? depth*.5 : 0));
    mesh.orientedBox(center, [run, [0,depth,0], [nx*width,0,nz*width]], material, tint, contact);
  };
  const lanes = [-r, r];
  for (const sign of [-1, 1]) {
    const corner = sign * platformHalf * (Math.sign(dx) * nx + Math.sign(dz) * nz);
    if (corner > -r + 0.005 && corner < r - 0.005 && !lanes.some(v => Math.abs(v - corner) < 0.005)) lanes.push(corner);
  }
  lanes.sort((a, b) => a - b);
  const n = Math.max(1, Math.ceil((length - 2 * shoulder) / (mesh.detail ? .95 : 1.9)));
  const end = length - shoulder;
  for (let i=0;i<n;i++) {
    const a=shoulder+(end-shoulder)*i/n, b=shoulder+(end-shoulder)*(i+1)/n;
    member(pos(0,a),pos(0,b),PLANK_DEPTH,width,surface.board,Math.min(7,shade+(i%3===0?1:0)),false);
  }
  // The whole centre span is one contact prism. The corner aprons below
  // provide the only extra pieces needed to meet the square landings.
  if (mesh.detail) {
    const top=[pos(-r,shoulder),pos(r,shoulder),pos(r,end),pos(-r,end)];
    const bottom=top.map(([x,y,z])=>[x,y-PLANK_DEPTH,z]);
    mesh.skin(top);mesh.skin([...bottom].reverse());
    mesh.skin([top[0],bottom[0],bottom[3],top[3]]);
    mesh.skin([top[2],bottom[2],bottom[1],top[1]]);
    mesh.macroSkin(top);mesh.macroSkin([...bottom].reverse());
  }
  const face = (p, m, s, n) => {
    mesh.quad(p, m, s, n);
    mesh.skin(p);
  };
  for (let j = 1; j < lanes.length; j++) {
    const left = lanes[j - 1],
      right = lanes[j];
    const sections = [
      [cut(left, 1), cut(right, 1)],
      [shoulder, shoulder], [end, end],
      [length - cut(left, -1), length - cut(right, -1)],
    ];
    for (const [k,d] of [[0,-1],[sections.length-1,1]]) {
      const [a,b]=sections[k],pa=pos(left,a),pb=pos(right,b);
      face([pa,pb,pos(right,b,-PLANK_DEPTH),pos(left,a,-PLANK_DEPTH)],surface.beam,shade,[dx*d,0,dz*d]);
    }
    for (const i of [1, sections.length - 1]) {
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
          [...ids].reverse().map(v => low[v]),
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
      const foot=rise(s)-PLANK_DEPTH;
      mesh.orientedBox([mast[0],(mast[1]+foot)*.5,mast[2]],
        [[dx*2*radius,0,dz*2*radius],[0,mast[1]-foot,0],[nx*2*radius,0,nz*2*radius]],surface.lacquer,shade);
      mesh.obstruction(mast[0]-radius,foot,mast[2]-radius,mast[0]+radius,mast[1],mast[2]+radius,true);
      if (prev) {
        const trimmed = (a,b,l,r) => {
          const run=Math.hypot(b[0]-a[0],b[2]-a[2]);
          if(run<=l+r) return null;
          return [a.map((v,k) => v+(b[k]-v)*l/run), b.map((v,k) => v+(a[k]-v)*r/run)];
        };
        const f=trimmed(prev,rail,previousRadius,radius);
        if(f) member(...f,RAIL.depth,RAIL.radius*2,surface.lacquer,shade);
        member(previousMast,mast,.056,.055,surface.brass,shade);
      }
      prev = rail;
      previousMast = mast;
      previousRadius=radius;
    }
  }
}
