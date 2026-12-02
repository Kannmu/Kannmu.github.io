import { BAND_HEIGHT, LEVEL, TILE, WIDTH, bandAt, bandBase } from '../foldlight/grid.js';
import { hashAt } from '../foldlight/world-grid.js';
import { castleFieldAt, wellAt } from './castle-field.js';
import { districtTopology } from './castle-topology.js';

// Position relative to a stable world cell centre, dimensions, turn, roll,
// silhouette kind (body, roof, or lantern ribbon), and warm-paper intensity.
export const VISTA_STRIDE = 10;

function overlapsWell(seed, x, y, z, rx, ry, rz) {
  const y0 = bandAt(y-ry), y1 = bandAt(y+ry);
  for (let iz = Math.floor((z-rz)/WIDTH); iz <= Math.floor((z+rz)/WIDTH); iz++) {
    for (let ix = Math.floor((x-rx)/WIDTH); ix <= Math.floor((x+rx)/WIDTH); ix++) {
      for (let iy = y0; iy <= y1; iy++) {
        if (wellAt(seed,(ix+.5)*WIDTH,bandBase(iy)+1,(iz+.5)*WIDTH).inside) return true;
      }
    }
  }
  return false;
}
export function buildVistaPacket(job) {
  const { seed, ix, iy, iz, worldX, worldY, worldZ } = job, data = [];
  const emit = (...part) => data.push(...part);
  if (job.lod === 2) {
    const topology = districtTopology(seed, ix, iz, iy);
    if (topology.void) return new Float32Array();
    const { gates, shafts, corners, field } = topology;
    const localY = iy * BAND_HEIGHT - worldY;
    for (const { x, z, y, open } of corners) {
      if (!open) continue;
      const px = (x + .5) * TILE - WIDTH / 2, pz = (z + .5) * TILE - WIDTH / 2, py = y * LEVEL + localY;
      const w = 7 + 7 * field.hall;
      emit(px, py + 1.65, pz, w, 3.3, w, 0, 0, 0, field.mood);
      emit(px, py + 4.4, pz, w + 3, 2.8, w + 3, 0, 0, 1, field.mood);
    }
    for (let face = 0; face < 4; face++) for (const gate of gates[face]) {
      const side = face & 1, sign = face === 0 || face === 3 ? -1 : 1;
      const lane = (gate.lane + .5) * TILE - WIDTH / 2, centre = WIDTH * .33 * sign;
      const x = side ? centre : lane, z = side ? lane : centre, turn = side ? Math.PI / 2 : 0;
      const h = gate.style === 'hall' ? 3.7 : 1.0, y = localY + gate.y * LEVEL;
      emit(x, y + h / 2, z, 5.2, h, WIDTH * .35, turn, 0, 0, gate.mood);
      if (gate.style === 'hall') emit(x, y + h + .95, z, 7.3, 2.2, WIDTH * .36, turn, 0, 1, gate.mood);
      emit(x, y + h * .65, z, 5.28, .5, WIDTH * .33, turn, 0, 2, gate.mood);
    }
    for (const shaft of shafts) {
      const x = (shaft.x + .5) * TILE - WIDTH / 2, z = (shaft.z + .5) * TILE - WIDTH / 2;
      const ridge = shaft.ridgeAxis * Math.PI / 2;
      const w = 6.8 + field.hall * 3.8, depth = 6.8 + field.spine * 3.3;
      emit(x, localY + 8.4, z, 3.2, BAND_HEIGHT, 3.2, ridge, 0, 0, .13);
      // The stair shaft is continuous; enclosed galleries aren't. Keep air
      // between the cantilevered rooms so stacked bands don't read as pylons.
      const storeys = field.density > .62 ? 2 : 1;
      for (let floor = 0; floor < storeys; floor++) {
        const y = localY + (floor ? 15.8 : 1.3) + 2.4 * field.mood;
        const drift = floor ? 1.7 : -1.0, px = x + Math.cos(ridge) * drift, pz = z - Math.sin(ridge) * drift;
        const width = w * (floor ? .79 : 1.0), length = depth * (floor ? 1.28 : 1.47);
        emit(px,y+2.35,pz,width,4.7,length,ridge,0,0,field.mood);
        emit(px,y+5.9,pz,width+3.7,3.8,length+3.1,ridge,0,1,field.mood);
      }
    }
    const pagoda = topology.keeps.run;
    if (pagoda) {
      const x = (pagoda.x + .5) * TILE - WIDTH / 2, z = (pagoda.z + .5) * TILE - WIDTH / 2;
      const ridge = pagoda.ridgeAxis * Math.PI / 2, mood = .25 + pagoda.palette * .30;
      emit(x,localY+8.4,z,3.8,BAND_HEIGHT,3.8,ridge,0,0,mood);
      for (let tier = -2; tier <= 5; tier += 2) {
        const y = localY + tier*LEVEL;
        emit(x,y+1.55,z,5.9,3.1,5.9,ridge,0,0,mood);
        emit(x,y+3.1,z,7.2,1.3,7.2,ridge,0,1,mood);
      }
    }
    for (const { from, to, width } of topology.bridges ?? []) {
      const dx = to[0]-from[0], dy = to[1]-from[1], dz = to[2]-from[2];
      const length = Math.hypot(dx,dy,dz), yaw = Math.atan2(-dz,dx), roll = Math.atan2(dy,Math.hypot(dx,dz));
      const x = (from[0]+to[0]-WIDTH)*.5, y = (from[1]+to[1])*.5+localY, z = (from[2]+to[2]-WIDTH)*.5;
      emit(x,y-.22,z,length,.45,width,yaw,roll,0,field.mood);
      for (const side of [-.5,.5]) emit(x+side*width*Math.sin(yaw),y+.65,z+side*width*Math.cos(yaw),
        length,.45,.22,yaw,roll,2,field.mood);
    }
  } else {
    // Sample the same metre-space volumes as real architecture, including at
    // ceiling heights. Broad chasms are genuine holes, not black rectangles.
    for (let n = 0; n < 12; n++) {
      const word = hashAt(hashAt(seed, iy, n, 0x71a1b0ee), ix, iz, 0xfa01d457);
      const x = ((word & 1023) / 1024 - .5) * job.step * .87;
      const z = ((word >>> 10 & 1023) / 1024 - .5) * job.step * .87;
      const y = ((word >>> 20) / 4096 - .5) * job.height * .8;
      const f = castleFieldAt(seed, worldX + x, worldY + y, worldZ + z);
      if (f.abyss > .48 || f.density < .34) continue;
      const wall = f.face < 4, roll = wall ? Math.PI / 2 : (f.face === 5 ? Math.PI : 0);
      const yaw = wall ? [-Math.PI/2, Math.PI, Math.PI/2, 0][f.face] : Math.atan2(f.axis[0], f.axis[2]);
      const h = 16 + f.spine * 69 + f.density * 17, w = 12 + f.hall * 13, l = w * (1 + f.terrace * 1.5);
      // Check the entire rotated roof and tower. Testing the centre alone lets
      // a horizontal palace project dozens of metres into an actually empty well.
      const rx = wall ? h*.5+4.5 : w*.68, ry = wall ? w*.68 : h*.5+4.5, rz = l*.61;
      const ca = Math.abs(Math.cos(yaw)), sa = Math.abs(Math.sin(yaw));
      if (overlapsWell(seed,worldX+x,worldY+y,worldZ+z,ca*rx+sa*rz,ry,sa*rx+ca*rz)) continue;
      emit(x, y, z, w, h, l, yaw, roll, 0, f.mood);
      const lift = h / 2, side = -Math.sin(roll) * lift;
      emit(x + side * Math.cos(yaw), y + Math.cos(roll) * lift, z - side * Math.sin(yaw),
        w * 1.36, Math.min(9, h * .25), l * 1.22, yaw, roll, 1, f.mood);
    }
  }
  return new Float32Array(data);
}
