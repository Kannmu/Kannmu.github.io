import { Land } from '../foldlight/spatial.js';
import { BAND_HEIGHT, TILE, WIDTH, coord } from '../foldlight/grid.js';
import { createDoor, leafBox, leafOffset, SHOJI } from './shoji.js';
import { boxDistance, sweep } from './flight-contact.js';
import { protectCamera } from './collision-camera.js';

const WALK_RADIUS = .24 - .0001;
const EPS = .0001;

// Explorer's walking body has flat ends. In a signed-axis frame the leaf
// travels either horizontally OR vertically, so its relative sweep against
// the cylinder factorizes exactly into a horizontal disk and a Y interval.
function walkingDoorHit(x,foot,z,height,motion,b,hit) {
  const disk=boxDistance(b[0],0,b[2],b[3],0,b[5]);
  if (!motion[1]) {
    if (foot<b[4]-EPS && foot+height>b[1]+EPS) sweep([x,0,z],motion.map(n=>-n),WALK_RADIUS,disk,hit);
  } else if (Math.hypot(...disk([x,0,z])) < WALK_RADIUS) {
    const gap=motion[1]>0 ? foot-b[4] : b[1]-(foot+height);
    if (gap>=-EPS) hit.fraction=Math.min(1,Math.max(0,gap/Math.abs(motion[1])));
  }
}

// Dynamic colliders deliberately have no offsets in the static CSR. A leaf
// can move across both a tile and its owning district's boundary.
export class CastleLand extends Land {
  doorChunks = new Set();
  install(chunk) {
    const old = this.chunks.get(coord(chunk.cx,chunk.cz,chunk.cy));
    if (old) this.doorChunks.delete(old);
    this.collisionHalo=Math.max(this.collisionHalo ?? TILE,chunk.cameraHalo ?? 0);
    const records = chunk.collisionFixtures;
    chunk.doors = [];
    for (let i=0; i<(records?.length ?? 0); i+=5) {
      if (records[i+3] === SHOJI) chunk.doors.push(createDoor(records[i], records[i+1], records[i+2], records[i+4]));
    }
    if (chunk.doors.length) {
      this.doorChunks.add(chunk);
      const range=chunk.doorRange=[Infinity,Infinity,-Infinity,-Infinity];
      for (const door of chunk.doors) {
        const end=leafBox(door.x,door.y,door.z,door.dir,1), start=door.box;
        range[0]=Math.min(range[0],start[0],end[0]); range[1]=Math.min(range[1],start[2],end[2]);
        range[2]=Math.max(range[2],start[3],end[3]); range[3]=Math.max(range[3],start[5],end[5]);
      }
      this.collisionHalo=Math.max(this.collisionHalo,-range[0],-range[1],range[2]-WIDTH,range[3]-WIDTH);
      let i=0;
      for (const item of chunk.view?.fixtures ?? []) if (item.kind===SHOJI) item.door=chunk.doors[i++];
    }
    return super.install(chunk);
  }
  drop(key) {
    this.doorChunks.delete(this.chunks.get(key));
    super.drop(key);
  }
  updateDoors(dt, actor, reduced = false) {
    let changed = false;
    const blend = 1 - Math.exp(-Math.max(0,dt)*8);
    for (const chunk of this.doorChunks) {
      const x = actor.x - chunk.cx*WIDTH, z = actor.z - chunk.cz*WIDTH;
      const oy = (chunk.cy??0)*BAND_HEIGHT, y = actor.y-oy;
      for (const door of chunk.doors) {
        const [cx,cy,cz] = door.center;
        const d2=(x-cx)**2+(y-cy)**2+(z-cz)**2;
        door.target = Number(d2 < (door.target ? 6 : 4.8)**2);
        const delta = door.target - door.signal;
        if (!delta) continue;
        let step = reduced || Math.abs(delta)<.008 || d2<1.8**2 ? delta : delta*blend;
        const motion = leafOffset(door.dir,step);
        const height = actor.collisionHeight ?? 0;
        const walking = !actor.fly && Number.isFinite(actor.footY) && height>0;
        const hit = {fraction:1,normal:null};
        // Sweep in the leaf's frame so even a reduced-motion snap cannot
        // push a player through the wall at the end of the track.
        if (walking) walkingDoorHit(x,actor.footY-oy,z,height,motion,door.box,hit);
        else sweep([x,y,z],motion.map(n=>-n),actor.radius??.38,boxDistance(...door.box),hit);
        if (hit.fraction<1) step *= Math.max(0,hit.fraction-EPS/Math.max(EPS,Math.hypot(...motion)));
        if (Math.abs(step)<1e-10) continue;
        door.signal += step;
        door.box = leafBox(door.x,door.y,door.z,door.dir,door.signal);
        door.version++;
        changed = true;
      }
    }
    // A walker resting on a sideways leaf must lose support when it slides away.
    if (changed) this.revision++;
    return changed;
  }
  trace(x,z,dx,dz,low,high,vertical=0) {
    let value = super.trace(x,z,dx,dz,low,high,vertical);
    if (!vertical && value===0) return 0;
    const xmin=Math.min(x,x+dx)-WALK_RADIUS, xmax=Math.max(x,x+dx)+WALK_RADIUS;
    const zmin=Math.min(z,z+dz)-WALK_RADIUS, zmax=Math.max(z,z+dz)+WALK_RADIUS;
    for (const chunk of this.doorChunks) {
      const ox=chunk.cx*WIDTH, oy=(chunk.cy??0)*BAND_HEIGHT, oz=chunk.cz*WIDTH;
      const r=chunk.doorRange;
      if (xmax<ox+r[0] || xmin>ox+r[2] || zmax<oz+r[1] || zmin>oz+r[3]) continue;
      const local=[x-ox,0,z-oz];
      for (const {box:b} of chunk.doors) {
        if (xmax<ox+b[0] || xmin>ox+b[3] || zmax<oz+b[2] || zmin>oz+b[5]) continue;
        const distance=boxDistance(b[0],0,b[2],b[3],0,b[5]);
        const inside=Math.hypot(...distance(local)) < WALK_RADIUS;
        if (vertical) {
          const edge = oy+b[vertical>0 ? 1 : 4];
          if (inside && edge>=low-EPS && edge<=high+EPS) value = vertical>0 ? Math.min(value,edge) : Math.max(value,edge);
        } else if (oy+b[4]>low+EPS && oy+b[1]<high-EPS) {
          if (inside && !dx && !dz) return 0;
          const hit = {fraction:value};
          sweep(local,[dx,0,dz],WALK_RADIUS,distance,hit);
          value=hit.fraction;
        }
      }
    }
    return value;
  }
  cameraPosition(desired,previous) { return protectCamera(this,desired,previous); }
}
