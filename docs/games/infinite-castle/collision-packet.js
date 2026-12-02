import { WIDTH } from '../foldlight/grid.js';
import { POSITION_SCALE } from '../foldlight/kit-mesh.js';

// The index references the exact packed draw triangles; no copy of their vertex
// positions is needed. A 3D grid avoids visiting all floors in a tall gallery.
const CELL = 2;
export const cameraCell = x => Math.floor(x / CELL);

export function* buildCameraPacket(g) {
  const { position, index, fixtures, timberInstances } = g;
  const packet = { cameraPosition: position, cameraIndex: index, collisionFixtures: fixtures,
    cameraTimbers: timberInstances };
  if (!index.length) return packet;
  const bounds = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < position.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const n = cameraCell(position[i + k] / POSITION_SCALE);
      bounds[k] = Math.min(bounds[k], n); bounds[k+3] = Math.max(bounds[k+3], n);
    }
    if ((i & 8191) === 0) yield;
  }
  const [ox, oy, oz, ex, ey, ez] = bounds, nx = ex-ox+1, ny = ey-oy+1;
  const bins = new Uint32Array(nx * ny * (ez-oz+1) + 1);
  const cursor = new Uint32Array(bins.length - 1);
  function visit(i, callback) {
    const a = index[i]*3, b = index[i+1]*3, c = index[i+2]*3;
    const min = k => cameraCell(Math.min(position[a+k],position[b+k],position[c+k]) / POSITION_SCALE);
    const max = k => cameraCell(Math.max(position[a+k],position[b+k],position[c+k]) / POSITION_SCALE);
    const x0=min(0)-ox, y0=min(1)-oy, z0=min(2)-oz, x1=max(0)-ox, y1=max(1)-oy, z1=max(2)-oz;
    for (let z=z0; z<=z1; z++) for (let y=y0; y<=y1; y++) {
      const row = (z*ny+y)*nx;
      for (let x=x0; x<=x1; x++) callback(row+x,i);
    }
  }
  const count = cell => { cursor[cell]++; };
  for (let i=0; i<index.length; i+=3) { visit(i,count); if ((i & 2047) === 0) yield; }
  for (let i=0; i<cursor.length; i++) { bins[i+1]=bins[i]+cursor[i]; cursor[i]=bins[i]; }
  const ids = new Uint32Array(bins[bins.length-1]);
  const fill = (cell,i) => { ids[cursor[cell]++]=i; };
  for (let i=0; i<index.length; i+=3) { visit(i,fill); if ((i & 2047) === 0) yield; }
  const cameraHalo = Math.max(0,-ox*CELL,-oz*CELL,(ex+1)*CELL-WIDTH,(ez+1)*CELL-WIDTH);
  return Object.assign(packet, { cameraHalo, cameraGrid: Int16Array.from(bounds), cameraBins: bins, cameraTriangles: ids });
}
