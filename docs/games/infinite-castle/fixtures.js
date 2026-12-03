import * as T from '../../assets/vendor/three/three.module.js';
import { MeshWriter, POSITION_SCALE } from './legacy/kit-mesh.js';
import { LEAF, SHOJI, fixtureBasis, leafCenter, leafOffset } from './shoji.js';
import { triangleDistance } from './flight-contact.js';
import { CAMERA_RADIUS } from './collision-camera.js';

const STONE = 8, BRONZE = 7, WOOD = 0, PAPER = 11, LACQUER = 2, EMBER = 12;
const WARMING = 0, CHIME = 1;
const REACH = 34, REACH_SQ = REACH * REACH;
const LIT_NEAR = 1.15 ** 2, LIT_FAR = 4.0 ** 2;
const limit = (x, a, b) => Math.min(b, Math.max(a, x));

// All the parts of a fixture share one indexed geometry and one instance transform.
function fixtureGeometry(make) {
  const mesh = new MeshWriter(false, false, 4, true);
  const colors = [];
  function colored(material, write) {
    const start = mesh.vertices;
    write();
    for (let i = start; i < mesh.vertices; i++) colors.push(material * 8 + 5);
  }
  function box(x0, y0, z0, x1, y1, z1, material) {
    colored(material, () => mesh.box(x0, y0, z0, x1, y1, z1));
  }
  function turn(profile, sides, x = 0, z = 0, rotation = Math.PI / 8) {
    const rings = profile.map(([r, y]) => Array.from({ length: sides }, (_, i) => {
      const a = i * 2 * Math.PI / sides + rotation;
      return [x + r * Math.cos(a), y, z + r * Math.sin(a)];
    }));
    for (let j = 1; j < rings.length; j++) {
      const [r0, y0] = profile[j - 1], [r1, y1, material] = profile[j];
      colored(material, () => {
        for (let i = 0; i < sides; i++) {
          const a = i * 2 * Math.PI / sides + rotation + Math.PI / sides;
          const n = [Math.cos(a) * (y1 - y0), r0 - r1, Math.sin(a) * (y1 - y0)];
          const k = (i + 1) % sides, lower = rings[j - 1], upper = rings[j];
          const points = r0 === 0 ? [lower[i], upper[k], upper[i]] : r1 === 0 ?
            [lower[i], lower[k], upper[i]] : [lower[i], lower[k], upper[k], upper[i]];
          mesh.face(points, n);
        }
      });
    }
  }
  make(box, turn);
  const packet = mesh.finish();
  return new T.BufferGeometry()
    .setAttribute('position', new T.BufferAttribute(packet.position, 3))
    .setAttribute('normal', new T.BufferAttribute(packet.normal, 3, true))
    .setAttribute('palette', new T.Uint8BufferAttribute(colors, 1))
    .setIndex(new T.BufferAttribute(packet.index, 1));
}

const brazier = () => fixtureGeometry((_box, turn) => {
  turn([[.255,.008], [.292,.048,STONE], [.292,.105,STONE], [.245,.164,STONE], [.175,.177,STONE],
    [.132,.224,STONE], [.141,.39,STONE], [.206,.414,STONE], [.218,.471,BRONZE],
    [.225,.49,STONE], [.318,.62,STONE], [.329,.688,STONE], [.314,.723,BRONZE],
    [.279,.724,BRONZE], [.254,.673,STONE], [.134,.652,STONE], [0,.652,STONE]], 8);
  for (const [x, z, s, tilt] of [[-.105,.02,.065,.1], [.08,.096,.073,1.3], [.04,-.10,.09,2.1],
    [-.14,-.098,.054,2.4], [.10,-.024,.066,.7], [-.02,.12,.064,1.1], [0,0,.082,.6]]) {
    turn([[s,.651], [s * .92,.682,WOOD], [s * .77,.71 + s * .32,EMBER],
      [s * .37,.746 + s * .38,EMBER], [0,.75 + s * .43,EMBER]], 5, x, z, tilt);
  }
});

const windBell = () => fixtureGeometry((box, turn) => {
  turn([[.047,-.161], [.041,-.131,BRONZE], [.012,-.125,BRONZE], [.015,-.05,BRONZE],
    [.027,-.03,BRONZE], [.035,0,WOOD]], 10);
  turn([[.116,-.369], [.140,-.36,BRONZE], [.147,-.337,BRONZE], [.133,-.313,BRONZE],
    [.119,-.265,BRONZE], [.090,-.199,BRONZE], [.047,-.158,BRONZE], [0,-.153,BRONZE]], 14);
  turn([[.012,-.254], [.012,-.50,BRONZE], [.027,-.503,BRONZE], [.023,-.54,BRONZE], [0,-.548,BRONZE]], 7);
  box(-.072, -.793, -.008, .072, -.46, .008, PAPER);
  box(-.052, -.740, -.010, .052, -.721, .010, LACQUER);
  box(-.025, -.642, -.010, .021, -.594, .010, LACQUER);
});

const fixtureTemplates = [];
const mirrorZ = new T.Vector3(1,1,-1);
const swingMatrix = new T.Matrix4(), swingEuler = new T.Euler();
function fixtureMatrix(out,item,angle,x,y,z) {
  const [r,u,f]=fixtureBasis(item.dir);
  out.set(r[0],u[0],f[0],0,r[1],u[1],f[1],0,r[2],u[2],f[2],0,0,0,0,1);
  if (item.kind===SHOJI) {
    const [dx,dy,dz]=leafOffset(item.dir,item.door?.signal ?? 0);
    out.setPosition(x+dx,y+dy,z+dz);
  } else {
    swingEuler.set(angle*.63,item.phase*.25+angle*.33,angle,'YXZ');
    out.multiply(swingMatrix.makeRotationFromEuler(swingEuler)).setPosition(x,y,z);
  }
  return out;
}
function reflectedGeometry(source) {
  const geometry = source.clone();
  const position = geometry.attributes.position.array, normal = geometry.attributes.normal.array;
  const index = geometry.index.array;
  for (let i=2;i<position.length;i+=3) { position[i] *= -1; normal[i] *= -1; }
  for (let i=0;i<index.length;i+=3) [index[i+1],index[i+2]]=[index[i+2],index[i+1]];
  return geometry;
}
const isMirrored = item => item.dir >= 24;

function instanceFaces(item,angle,visit) {
  const geometry = fixtureTemplates[item.kind] ??= [brazier, windBell, shojiLeaf][item.kind]();
  const positions=geometry.attributes.position.array, ids=geometry.index.array;
  const transform=fixtureMatrix(new T.Matrix4(),item,angle,item.x,item.y,item.z);
  const vertices=[];
  const vertex=i=>vertices[i] ??= new T.Vector3().fromArray(positions,i*3).multiplyScalar(1/POSITION_SCALE).applyMatrix4(transform).toArray();
  const mirrored = isMirrored(item);
  for (let i=0;i<ids.length;i+=3) if (visit(vertex(ids[i]),vertex(ids[i+(mirrored?2:1)]),vertex(ids[i+(mirrored?1:2)]))===false) break;
}

export function unpackFixtures(values) {
  const entries = [];
  if (!values) return entries;
  for (let i = 0; i < values.length; i += 5) {
    const [x, y, z, kind, dir] = values.subarray(i, i + 5);
    const item = { x, y, z, kind, dir,
      phase: (x * .81 + z * 1.21) % (2 * Math.PI), signal: 0, target: 0, swing: 0, angle: 0, close: false };
    item.cameraShape = (p,tri) => instanceFaces(item,item.angle,(a,b,c)=>{ tri(p,a,b,c); });
    entries.push(item);
  }
  return entries;
}

const shojiLeaf = () => fixtureGeometry(box => {
  const {half:w,height:h,thick:d} = LEAF, border=.044;
  box(-w+border, border, -.028, w-border, h-border, .028, 4);
  for (const x of [-w,w-border]) box(x,0,-d,x+border,h,d,LACQUER);
  for (const y of [0,h-border]) box(-w+border,y,-d,w-border,y+border,d,LACQUER);
  for (const y of [.48,1.42]) box(-w+border,y,-.040,w-border,y+.024,.040,WOOD);
  box(-.014,border,-.042,.014,h-border,.042,WOOD);
  box(-w+.10,.80,-.058,-w+.14,1.01,-.030,BRONZE);
});

export class PalaceFixtures {
  constructor(scene, material, coarse) {
    this.capacity = coarse ? 16 : 28;
    this.options = matchMedia('(prefers-reduced-motion: reduce)');
    this.matrix = new T.Matrix4();
    const originals = [brazier(), windBell(), shojiLeaf()];
    const all = [...originals, ...originals.map(reflectedGeometry)];
    this.batches = all.map((geometry, index) => {
      const kind = index % originals.length;
      const capacity=kind===SHOJI ? 1024 : this.capacity;
      const response = new T.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(T.DynamicDrawUsage);
      geometry.setAttribute('response', response);
      const mesh = new T.InstancedMesh(geometry, material, capacity);
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.count = 0;
      scene.add(mesh);
      return { mesh, response, capacity, kind, mirrored: index >= originals.length, entries: [] };
    });
  }

  sample(chunks, p) {
    for (const { entries } of this.batches) entries.length = 0;
    this.eye = p;
    for (const { doors, view: { pos, minD, fixtures } } of chunks) {
      let leaf = 0;
      for (const item of fixtures) {
        if (item.kind !== SHOJI && minD > REACH_SQ) continue;
        const x = item.wx = item.x + pos.x, y = item.wy = item.y + pos.y, z = item.wz = item.z + pos.z;
        const up = fixtureBasis(item.dir)[1], batch = this.batches[item.kind + (isMirrored(item) ? 3 : 0)];
        const h = item.kind===SHOJI ? LEAF.height*.5 : item.kind===WARMING ? .79 : -.54;
        const d = item.distance = (x+h*up[0]-p.x)**2 + (y+h*up[1]-p.y)**2 + (z+h*up[2]-p.z)**2;
        if (item.kind === SHOJI) {
          item.door = doors?.[leaf++];
          batch.entries.push(item);
          continue;
        }
        if (d >= REACH_SQ) {
          item.target = item.signal = item.swing = 0;
          item.close = false;
          continue;
        }
        if (item.kind === WARMING) {
          const f = limit((LIT_FAR - d) / (LIT_FAR - LIT_NEAR), 0, 1);
          item.target = f * f * (3 - 2 * f);
        } else {
          const near = d < (item.close ? 21 : 13);
          if (near && !item.close && !this.options.matches) item.swing = 1.75;
          item.close = near;
        }
        batch.entries.push(item);
      }
    }
    for (const { entries, capacity } of this.batches) {
      if (entries.length > capacity) {
        entries.sort((a, b) => a.distance - b.distance);
        entries.length = capacity;
      }
    }
  }

  update(dt, resampled) {
    let moving = false;
    const reduced = this.options.matches;
    const blend = 1 - Math.exp(-dt * 8);
    for (const { kind, entries, mesh, response, mirrored } of this.batches) {
      mesh.count = entries.length;
      mesh.visible = mesh.count > 0;
      let transforms = false, values = false;
      for (let i = 0; i < entries.length; i++) {
        const item = entries[i];
        let swaying = false, angle = 0;
        const changed = kind===SHOJI ? item.signal!==(item.door?.signal ?? 0) : item.target !== item.signal;
        if (kind===SHOJI) item.signal=item.door?.signal ?? 0;
        if (kind === WARMING && changed) {
          const delta = item.target - item.signal;
          item.signal = reduced || Math.abs(delta) < .008 ? item.target : item.signal + delta * blend;
        } else if (kind === CHIME && item.swing > 0) {
          swaying = true;
          item.swing = reduced ? 0 : Math.max(0, item.swing - dt);
          const remaining = item.swing / 1.75;
          angle = .62 * remaining * remaining * Math.sin((1 - remaining) * 17.5);
        }
        if (kind === CHIME && (swaying || item.angle !== angle)) {
          const eye = [this.eye.x-item.wx+item.x, this.eye.y-item.wy+item.y, this.eye.z-item.wz+item.z];
          if (Math.hypot(eye[0]-item.x,eye[1]-item.y,eye[2]-item.z)<1.02) {
            instanceFaces(item,angle,(a,b,c)=>{
              if (Math.hypot(...triangleDistance(a,b,c)(eye)) >= CAMERA_RADIUS+.00015) return;
              angle=item.angle;
              return false;
            });
          }
          swaying ||= angle !== item.angle;
          item.angle = angle;
        }
        moving ||= item.swing > 0 || (kind===SHOJI ? changed : item.signal !== item.target);
        if (response.array[i] !== Math.fround(item.signal)) {
          response.array[i] = item.signal;
          values = true;
        }
        if (resampled || swaying || (kind === SHOJI && changed)) {
          fixtureMatrix(this.matrix,item,angle,item.wx,item.wy,item.wz);
          if (mirrored) this.matrix.scale(mirrorZ);
          mesh.setMatrixAt(i,this.matrix);
          transforms = true;
        }
      }
      if (transforms) {
        mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
        mesh.instanceMatrix.needsUpdate = true;
      }
      if (values) {
        response.addUpdateRange(0, mesh.count);
        response.needsUpdate = true;
      }
    }
    return moving;
  }

  lights(visit) {
    for (const { kind, entries } of this.batches) {
      if (kind === SHOJI) for (const item of entries) {
        if (item.distance < REACH_SQ) visit(...leafCenter(item.wx,item.wy,item.wz,item.dir,item.signal),.68);
      }
      if (kind === WARMING) for (const item of entries) {
        const up=fixtureBasis(item.dir)[1];
        if (item.signal > .004) visit(item.wx+.78*up[0],item.wy+.78*up[1],item.wz+.78*up[2],item.signal*1.55);
      }
    }
  }

  dispose() {
    for (const { mesh } of this.batches) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.dispose();
    }
  }
}
