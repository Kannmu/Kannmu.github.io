import * as T from '../../assets/vendor/three/three.module.js';
import { BAND_BOTTOM, BAND_HEIGHT, WIDTH } from './legacy/grid.js';
import { POSITION_SCALE } from './legacy/kit-mesh.js';
import {VISTA_STRIDE,vistaTemplateParts} from './vista-proxy.js';
import { castleAtmosphere } from './shaders.js';
import { facadeLobes } from './module-sdf.js';

const FADE = .32;
const SHARED_BOX = new T.BoxGeometry(1, 1, 1);
const SHARED_UNIT = new T.BoxGeometry(POSITION_SCALE, POSITION_SCALE, POSITION_SCALE);
const SHARED_BOX_BOUNDS = new T.Box3(new T.Vector3(-.5, -.5, -.5), new T.Vector3(.5, .5, .5));

function sharedBoxGeometry(attributeName, attribute, base = SHARED_BOX) {
  const geometry = new T.BufferGeometry();
  for(const [name,attr] of Object.entries(base.attributes)) geometry.setAttribute(name,attr);
  geometry.setIndex(base.getIndex());
  if (attributeName) geometry.setAttribute(attributeName, attribute);
  geometry.boundingBox = SHARED_BOX_BOUNDS;
  geometry.boundingSphere = SHARED_BOX_BOUNDS.getBoundingSphere(new T.Sphere());
  const dispose = geometry.dispose.bind(geometry);
  geometry.dispose = () => {
    for(const name of Object.keys(base.attributes)) geometry.deleteAttribute(name);
    geometry.setIndex(null);
    dispose();
  };
  return geometry;
}

export function disposeSharedGeometry() {
  SHARED_BOX.dispose();
  SHARED_UNIT.dispose();
}
const vertex = /* glsl */`
attribute vec3 vistaStyle;
#ifdef COMPOUND
attribute float palette;
attribute vec3 unitPosition;
varying float vShape;
#endif
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vStyle;
varying vec3 vNormal;
void main() {
  vStyle = vistaStyle;
  vLocal = position;
  #ifdef COMPOUND
    vLocal=unitPosition;
    vShape=palette*.125;
  #endif
  vWorld = (modelMatrix * instanceMatrix * vec4(position,1.)).xyz;
  mat3 frame=mat3(instanceMatrix);
  vec3 norm=frame*(normal/max(vec3(dot(frame[0],frame[0]),dot(frame[1],frame[1]),dot(frame[2],frame[2])),vec3(.000001)));
  vNormal=norm*inversesqrt(max(dot(norm,norm),.000001));
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld,1.);
}`;
const fragment = /* glsl */`
uniform float uTime;
uniform float uRange, uHazePhase;
uniform highp usampler3D uDistricts;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vStyle;
varying vec3 vNormal;
#ifdef COMPOUND
varying float vShape;
#endif
${castleAtmosphere}
void main() {
  vec3 ray = vWorld-cameraPosition;
  float d = length(ray);
  float opacity = smoothstep(vStyle.y, vStyle.y + .32, uTime) *
    (1.-smoothstep(vStyle.z, vStyle.z + .32, uTime));
  bool outer = vStyle.x < 0.;
  float mood = abs(vStyle.x);
  if (outer) opacity *= smoothstep(555.,640.,d) * (1.-smoothstep(uRange*.9,uRange,d));
  else {
  ivec3 cell=ivec3(floor((vWorld-vec3(0.,${BAND_BOTTOM},0.))/vec3(${WIDTH}.,${BAND_HEIGHT},${WIDTH}.)))+ivec3(8);
  if(all(greaterThanEqual(cell,ivec3(0))) && all(lessThan(cell,ivec3(16)))) {
    if(texelFetch(uDistricts,cell,0).r!=0u) discard;
  }
  opacity *= 1.-smoothstep(573.,652.,d);
  }
  // Screen-space coverage crossfades without blending/depth-sorting thousands
  // of intersecting roofs. The stable pattern does not shimmer at rest.
  float pattern = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
  if (outer) pattern = 1.-pattern;
  if (opacity < 1. && opacity <= pattern) discard;
  vec3 n=vNormal*inversesqrt(max(dot(vNormal,vNormal),.000001));
  vec3 color=vec3(.084,.040,.021)*castleAmbient(n);
  vec3 emit = vec3(0.);
  float shape=0.;
#ifdef COMPOUND
  shape=vShape;
#elif defined(ROOF)
  shape=1.;
#elif defined(RIBBON)
  shape=2.;
#endif
  if(shape>.5 && shape<1.5) {
    color=vec3(.045,.041,.055)*castleAmbient(n);
  } else if(shape>1.5) {
    const vec4 response[6]=vec4[6](${facadeLobes('glsl')});
    vec3 a=abs(n);
    int axis=a.x>=max(a.y,a.z)?0:(a.y>=a.z?1:2);
    vec4 paper=response[2*axis+int(n[axis]<0.)];
    float u=(vLocal.x+vLocal.z+1.)*7.;
    float panes=mix(smoothstep(.09,.24,abs(fract(u)-.5)),.67,smoothstep(.15,.55,fwidth(u)));
    float screen=smoothstep(-.40,-.28,vLocal.y)*(1.-smoothstep(.20,.35,vLocal.y));
    color=paper.rgb*castleAmbient(n);
    emit=vec3(.78,.38,.15)*paper.a*panes*screen*(.3+.7*mood)*(1.-abs(n.y));
  }
  vec3 gaze = ray/max(d,1.);
  float depth = castleOpticalDepth(gaze,d,cameraPosition.y,vWorld.y,uHazePhase,uRange);
  gl_FragColor = vec4(mix(castleFogColor(gaze,d,cameraPosition.y,uHazePhase),color,exp(-depth))+emit*exp(-depth*.5),0.);
}`;

function roofGeometry() {
  // Overhanging eave with a narrow ridge; twelve triangles just like a box.
  const g = new T.BoxGeometry(1, 1, 1), a = g.getAttribute('position');
  for (let i = 0; i < a.count; i++) if (a.getY(i) > 0) {
    a.setX(i, a.getX(i) * .10);
    a.setZ(i, a.getZ(i) * .68);
  }
  return g;
}

function eaveGeometry() {
  // Four pitched sheets taper into a long ridge. A lifted corner and concave
  // pitch survive at 220-600m, where individual rafters would be subpixel.
  const points = [], indices = [], steps = 8, rings = 3;
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    for (let face = 0; face < 4; face++) for (let i = 0; i < steps; i++) {
      const u = i/steps*2-1;
      const x = [u,1,-u,-1][face], z = [-1,u,1,-u][face];
      const y = -.46 + .90*t*t + .27*Math.pow(Math.min(Math.abs(x),Math.abs(z)),3)*(1-t);
      points.push(x*(.5-.46*t), y, z*(.5-.23*t));
    }
  }
  const size = steps*4;
  for (let r = 0; r < rings; r++) for (let i = 0; i < size; i++) {
    const a = r*size+i, b = r*size+(i+1)%size;
    indices.push(a,a+size,b, b,a+size,b+size);
  }
  for (let i = 1; i < size-1; i++) indices.push(0,i,i+1,rings*size,rings*size+i+1,rings*size+i);
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setIndex(indices);
  return g;
}

export function timberTransforms(records, oriented) {
  const plain = (records?.length ?? 0) / 7, count = plain + (oriented?.length ?? 0) / 13;
  if (!count) return null;
  const palette = new Uint8Array(count), transforms = new Float32Array(16 * count), matrix = new T.Matrix4();
  for (let n=0;n<plain;n++) {
    const i=n*7;
    matrix.makeScale(records[i+3], records[i+4], records[i+5]).setPosition(records[i], records[i+1], records[i+2]);
    matrix.toArray(transforms,16*n);
    palette[n]=records[i+6];
  }
  for (let n=plain;n<count;n++) {
    const i=(n-plain)*13, j=16*n;
    for (let k=0;k<3;k++) {
      for (let axis=0;axis<3;axis++) transforms[j+4*axis+k]=oriented[i+3+3*axis+k];
      transforms[j+12+k]=oriented[i+k];
    }
    transforms[j+15]=1;
    palette[n]=oriented[i+12];
  }
  return { count, palette, transforms };
}

export function collectDistrictTimbers(chunks) {
  const arrays = [...chunks].map(({ view }) => view.timberData).filter(Boolean);
  const count = arrays.reduce((sum, data) => sum + data.count, 0);
  const palette = new Uint8Array(count), transforms = new Float32Array(count * 16);
  let n = 0;
  for (const { view: { timberData: data, pos } } of chunks) {
    if (!data) continue;
    palette.set(data.palette, n);
    transforms.set(data.transforms, n * 16);
    for (let i = 0; i < data.count; i++) {
      const at = (n + i) * 16 + 12;
      transforms[at] += pos.x;
      transforms[at + 1] += pos.y;
      transforms[at + 2] += pos.z;
    }
    n += data.count;
  }
  return { count, palette, transforms };
}

export function makeTimberInstances(data, material) {
  if (!data?.count) return null;
  const { count, palette, transforms } = data;
  const unit = sharedBoxGeometry('palette', new T.InstancedBufferAttribute(palette, 1), SHARED_UNIT);
  const mesh = new T.InstancedMesh(unit, material, count);
  mesh.instanceMatrix.array.set(transforms);
  // Actual geometry is packed in metres*POSITION_SCALE and unpacked by the
  // palace vertex shader. Three's default bounds would overestimate by 250x.
  unit.boundingBox = new T.Box3(new T.Vector3(-.5,-.5,-.5), new T.Vector3(.5,.5,.5));
  unit.boundingSphere = unit.boundingBox.getBoundingSphere(new T.Sphere());
  mesh.computeBoundingSphere();
  mesh.matrixAutoUpdate = false;
  return mesh;
}

const OPEN_END=1e15, PAGE_LIMIT=1024, SLICE=64;
function instanceMatrix(p,i,a,j,dx=0,dy=0,dz=0) {
  const c=Math.cos(p[i+6]),s=Math.sin(p[i+6]),k=Math.cos(p[i+7]),m=Math.sin(p[i+7]);
  const x=p[i+3],y=p[i+4],z=p[i+5];
  a[j]=c*k*x; a[j+1]=m*x; a[j+2]=-s*k*x; a[j+3]=0;
  a[j+4]=-c*m*y; a[j+5]=k*y; a[j+6]=s*m*y; a[j+7]=0;
  a[j+8]=s*z; a[j+9]=0; a[j+10]=c*z; a[j+11]=0;
  a[j+12]=p[i]+dx; a[j+13]=p[i+1]+dy; a[j+14]=p[i+2]+dz; a[j+15]=1;
}
function compoundGeometry(parts,roof) {
  const position=[],unit=[],indices=[],palette=[];
  const m=new Float32Array(16);
  for(let i=0;i<parts.length;i+=VISTA_STRIDE) {
    const kind=parts[i+8], base=kind===1 ? roof : SHARED_BOX;
    const a=base.attributes.position,first=position.length/3;
    instanceMatrix(parts,i,m,0);
    for(let n=0;n<a.count;n++) {
      const x=a.getX(n),y=a.getY(n),z=a.getZ(n);
      position.push(m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]);
      unit.push(x,y,z);palette.push(kind*8);
    }
    for(const n of base.index.array) indices.push(first+n);
  }
  const geom=new T.BufferGeometry().setIndex(indices);
  geom.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geom.setAttribute('unitPosition',new T.Float32BufferAttribute(unit,3));
  geom.setAttribute('palette',new T.Uint8BufferAttribute(palette,1));
  geom.computeVertexNormals();return geom;
}

// The affine image of an AABB is centred at M*c, with half-size abs(M)*h.
// Accumulate each page's true envelope without allocating a Box3 per instance.
function extendPage(b,m,j) {
  const c=b.center,h=b.half,lo=b.localMin,hi=b.localMax;
  for(let k=0;k<3;k++) {
    const a=m[j+k],d=m[j+k+4],f=m[j+k+8];
    const mid=m[j+k+12]+a*c.x+d*c.y+f*c.z, span=Math.abs(a)*h.x+Math.abs(d)*h.y+Math.abs(f)*h.z;
    lo[k]=Math.min(lo[k],mid-span);hi[k]=Math.max(hi[k],mid+span);
  }
}

export class CastleVista {
  constructor(scene,coarse,uHazePhase={value:0}) {
    this.scene=scene;this.jobs=new Map();this.work=new Set();this.expiring=new Set();
    this.regions=new Map();this.batches=new Set();this.modified=new Set();
    this.origin=new T.Vector3();this.frustum=new T.Frustum();this.projection=new T.Matrix4();this.scratch=new T.Matrix4();
    this.box=new T.Box3();this.nearest=new T.Vector3();this.cullDirty=true;
    this.time=0;this.nextFade=0;this.templates=new Map();this.materials=new Map();
    this.districts=new Map();this.anchorCell=[0,0,0];this.coverage=new Uint8Array(16**3);this.coverageVersion=0;
    const districts=new T.Data3DTexture(this.coverage,16,16,16);
    districts.format=T.RedIntegerFormat;districts.internalFormat='R8UI';districts.type=T.UnsignedByteType;
    districts.minFilter=districts.magFilter=T.NearestFilter;districts.needsUpdate=true;
    this.uniforms={uTime:{value:0},uRange:{value:1600},uHazePhase,uDistricts:{value:districts}};
    this.roofs=[eaveGeometry(),roofGeometry()];this.roofs[0].computeVertexNormals();
    this.revision=0;this.metrics={records:0,ready:0,buildMs:0,peakSliceMs:0};
    // These are also actual program variants for Three's precompile before any
    // worker packets arrive; they own no persistent element or instance buffers.
    this.prototypes=[];
    for(const far of [false,true]) for(const type of [0,1,2,3]) {
      const defines={};if(far) defines.OUTER=1;
      if(type===1) defines.ROOF=1; if(type===2) defines.RIBBON=1; if(type===3) defines.COMPOUND=1;
      const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,defines,uniforms:this.uniforms,toneMapped:false});
      const kind=type===3 ? (far?10:9) : 3+type+(far?3:0);
      this.materials.set(kind,material);
      const prototype=new T.InstancedMesh(SHARED_BOX,material,0);
      prototype.count=0;prototype.visible=false;scene.add(prototype);this.prototypes.push(prototype);
    }
  }
  get pending() { return this.work.size; }
  isReady(key) { const e=this.jobs.get(key);return Boolean(e?.ready && !Number.isFinite(e.end)); }
  markDistrict(cx,cy,cz,v) {
    const [x,y,z]=this.anchorCell,i=cx-x+8,j=cy-y+8,k=cz-z+8;
    if(i>=0 && i<16 && j>=0 && j<16 && k>=0 && k<16) this.coverage[i+16*j+256*k]=v;
  }
  setDistrict(cx,cy,cz,ready) {
    const key=`${cx},${cy},${cz}`;
    if(this.districts.has(key)===ready) return;
    if(ready) this.districts.set(key,[cx,cy,cz]);else this.districts.delete(key);
    this.markDistrict(cx,cy,cz,Number(ready));this.coverageVersion++;this.uniforms.uDistricts.value.needsUpdate=true;
  }
  anchor(cx,cy,cz) {
    this.origin.set(cx*WIDTH,cy*BAND_HEIGHT,cz*WIDTH);this.rebased=true;this.anchorCell=[cx,cy,cz];
    this.coverage.fill(0);for(const [x,y,z] of this.districts.values()) this.markDistrict(x,y,z,1);
    this.coverageVersion++;this.uniforms.uDistricts.value.needsUpdate=true;
  }
  install(job) {
    let entry=this.jobs.get(job.key);
    if(entry && !entry.removing && entry.job.seed===job.seed) {
      if(Number.isFinite(entry.end)) {
        entry.end=Infinity;entry.start=this.time-FADE;entry.retime=true;entry.timing=null;
        this.expiring.delete(entry);this.work.add(entry);
      }
      return;
    }
    if(entry) {entry.removing=true;this.work.add(entry);}
    if(!(job.packet instanceof Float32Array) || job.packet.length%VISTA_STRIDE) throw Error('Invalid castle vista packet');
    entry={job,cursor:0,slots:new Map(),start:this.time-FADE,end:Infinity,ready:false};
    this.jobs.set(job.key,entry); this.work.add(entry);
  }
  drop(key) {
    const e=this.jobs.get(key);if(!e || Number.isFinite(e.end)) return;
    e.end=this.time; e.retime=true;e.timing=null; this.work.add(e);this.expiring.add(e);
  }
  geometry(type,far) {
    if(type<3) return type===1 ? this.roofs[+far] : SHARED_BOX;
    const id=type*2+Number(far);
    if(!this.templates.has(id)) this.templates.set(id,compoundGeometry(vistaTemplateParts(type,far?3:2),this.roofs[+far]));
    return this.templates.get(id);
  }
  region(job) {
    // Draw/cull lots of nearby buildings as one page. Bounds cover entire
    // source sectors: all composite shapes stay in their source WFC sector.
    const size=job.lod===3?512:256;
    const x=Math.floor(job.worldX/size)*size,y=Math.floor(job.worldY/size)*size,z=Math.floor(job.worldZ/size)*size;
    const key=`${job.lod}:${x},${y},${z}`;
    let region=this.regions.get(key);
    if(!region) {
      region={key,size,offset:new T.Vector3(x+size/2,y+size/2,z+size/2),bounds:new T.Box3(),banks:new Map(),visible:null};
      this.regions.set(key,region);this.locate(region);
    }
    return region;
  }
  locate(region) {
    const p=region.offset,h=region.size*.5;
    region.bounds.min.copy(p).sub(this.origin).addScalar(-h);
    region.bounds.max.copy(p).sub(this.origin).addScalar(h);
    for(const bank of region.banks.values()) for(const b of bank.pages) {
      b.mesh.position.copy(p).sub(this.origin);b.mesh.updateMatrix();
    }
  }
  page(region,type,far) {
    let bank=region.banks.get(type);
    if(!bank) {bank={pages:new Set(),space:new Set(),next:64,type};region.banks.set(type,bank);}
    if(bank.space.size) return bank.space.values().next().value;
    const capacity=bank.next;bank.next=Math.min(PAGE_LIMIT,capacity*2);
    const kind=type<3 ? 3+type+(far?3:0) : far?10:9;
    const style=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
    const base=this.geometry(type,far);
    if(!base.boundingBox) base.computeBoundingBox();
    const geometry=sharedBoxGeometry('vistaStyle',style,base);
    const mesh=new T.InstancedMesh(geometry,this.materials.get(kind),capacity);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.count=0;mesh.visible=region.visible??false;
    mesh.matrixAutoUpdate=mesh.frustumCulled=false;mesh.position.copy(region.offset).sub(this.origin);mesh.updateMatrix();
    const b={mesh,style,kind,capacity,region,bank,owners:new Array(capacity),back:new Uint32Array(capacity),lo:Infinity,hi:0,
      center:base.boundingBox.getCenter(new T.Vector3()),half:base.boundingBox.getSize(new T.Vector3()).multiplyScalar(.5),
      localMin:[Infinity,Infinity,Infinity],localMax:[-Infinity,-Infinity,-Infinity],inner2:(far?555:0)**2,outer2:(far?1600:652)**2};
    bank.pages.add(b);bank.space.add(b);this.batches.add(b);return b;
  }
  write(e,i) {
    const {job,slots}=e,p=job.packet,region=e.region??=this.region(job),b=this.page(region,p[i+8],job.lod===3);
    const n=b.mesh.count++,o=region.offset;
    instanceMatrix(p,i,b.mesh.instanceMatrix.array,n*16,job.worldX-o.x,job.worldY-o.y,job.worldZ-o.z);
    extendPage(b,b.mesh.instanceMatrix.array,n*16);
    b.style.setXYZ(n,p[i+9],e.start,Number.isFinite(e.end)?e.end:OPEN_END);
    let indices=slots.get(b);if(!indices) slots.set(b,indices=[]);
    b.back[n]=indices.length;b.owners[n]=e;indices.push(n);
    if(b.mesh.count===b.capacity) b.bank.space.delete(b);
    this.touch(b,n); this.metrics.records++;
  }
  touch(b,n) { b.lo=Math.min(b.lo,n); b.hi=Math.max(b.hi,n+1);this.modified.add(b);this.cullDirty=true;this.revision++; }
  retirePage(b) {
    this.modified.delete(b);this.batches.delete(b);b.bank.space.delete(b);b.bank.pages.delete(b);
    if(!b.bank.pages.size) b.region.banks.delete(b.bank.type);
    if(!b.region.banks.size) this.regions.delete(b.region.key);
    b.mesh.dispose();b.mesh.geometry.dispose();
  }
  erase(e,b,indices) {
    const n=indices.pop(),last=--b.mesh.count;
    if(n!==last) {
      b.mesh.instanceMatrix.array.copyWithin(n*16,last*16,last*16+16);
      b.style.array.copyWithin(n*3,last*3,last*3+3);
      const owner=b.owners[last],back=b.back[last];owner.slots.get(b)[back]=n;b.owners[n]=owner;b.back[n]=back;
      this.touch(b,n);
    }
    b.owners[last]=null;this.metrics.records--;this.revision++;
    if(!indices.length) e.slots.delete(b);
    if(!last) this.retirePage(b);else b.bank.space.add(b);
  }
  advance(deadline=performance.now()+1.6) {
    const start=performance.now();
    for(const e of this.work) {
      if(e.removing) {
        while(e.slots.size) {
          const [b,indices]=e.slots.entries().next().value;
          for(let n=0;n<SLICE && indices.length;n++) this.erase(e,b,indices);
          if(performance.now()>=deadline) break;
        }
        if(!e.slots.size) {
          if(this.jobs.get(e.job.key)===e) this.jobs.delete(e.job.key);
          if(e.ready) this.metrics.ready--;
          this.expiring.delete(e);this.work.delete(e);
        }
      } else if(e.retime) {
        // A drop/reinstall can interleave with a partially built packet.
        e.timing??=this.retime(e);
        do {
          if(e.timing.next().done) {e.timing=null;e.retime=false;break;}
        } while(performance.now()<deadline);
        if(!e.retime && (e.ready || Number.isFinite(e.end))) this.work.delete(e);
      } else {
        const p=e.job.packet;
        do {
          const end=Math.min(p.length,e.cursor+SLICE*VISTA_STRIDE);
          while(e.cursor<end) {this.write(e,e.cursor);e.cursor+=VISTA_STRIDE;}
        } while(e.cursor<p.length && performance.now()<deadline);
        if(e.cursor===p.length) {
          e.ready=true;this.metrics.ready++;this.nextFade=Math.max(this.nextFade,e.start+FADE);this.work.delete(e);
        }
      }
      if(performance.now()>=deadline) break;
    }
    for(const b of this.modified) {
      // Do not discard earlier unconsumed ranges for hidden/offscreen pages.
      // Merge into one interval, bounded by the fixed page capacity.
      for(const a of [b.style,b.mesh.instanceMatrix]) {
        const prev=a.updateRanges[0],lo=Math.min(b.lo*a.itemSize,prev?.start??Infinity);
        const hi=Math.max(b.hi*a.itemSize,prev ? prev.start+prev.count : 0);
        a.clearUpdateRanges();a.addUpdateRange(lo,hi-lo);a.needsUpdate=true;
      }
      b.lo=Infinity;b.hi=0;
    }
    this.modified.clear();const ms=performance.now()-start;
    this.metrics.buildMs+=ms;this.metrics.peakSliceMs=Math.max(this.metrics.peakSliceMs,ms);
    return this.pending>0;
  }
  *retime(e) {
    let updated=0;
    for(const [b,indices] of e.slots) for(const n of indices) {
      b.style.setY(n,e.start);b.style.setZ(n,Number.isFinite(e.end)?e.end:OPEN_END);this.touch(b,n);
      if(++updated%SLICE===0) yield;
    }
  }
  update(dt,camera,range) {
    this.time+=Math.max(0,Math.min(dt,.1));this.uniforms.uTime.value=this.time;this.uniforms.uRange.value=range;
    for(const e of this.expiring) if(this.time>=e.end+FADE) {e.removing=true;this.expiring.delete(e);this.work.add(e);}
    this.advance();
    this.scratch.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const animating=this.pending>0 || this.expiring.size>0 || this.time<this.nextFade;
    if(!this.rebased && !this.cullDirty && this.projection.equals(this.scratch)) return animating;
    this.cullDirty=false;this.projection.copy(this.scratch);this.frustum.setFromProjectionMatrix(this.projection,camera.coordinateSystem,camera.reversedDepth);
    for(const r of this.regions.values()) {
      if(this.rebased) this.locate(r);
      const visible=this.frustum.intersectsBox(r.bounds);
      if(!visible && r.visible===false) continue;
      r.visible=visible;
      for(const bank of r.banks.values()) for(const b of bank.pages) {
        b.mesh.visible=false;
        if(!visible) continue;
        const box=this.box,eye=camera.position;
        box.min.fromArray(b.localMin).add(b.mesh.position);box.max.fromArray(b.localMax).add(b.mesh.position);
        if(!this.frustum.intersectsBox(box) || box.clampPoint(eye,this.nearest).distanceToSquared(eye)>b.outer2) continue;
        const x=Math.max(Math.abs(box.min.x-eye.x),Math.abs(box.max.x-eye.x));
        const y=Math.max(Math.abs(box.min.y-eye.y),Math.abs(box.max.y-eye.y));
        const z=Math.max(Math.abs(box.min.z-eye.z),Math.abs(box.max.z-eye.z));
        b.mesh.visible=x*x+y*y+z*z>=b.inner2;
      }
    }
    this.rebased=false;return animating;
  }
  dispose() {
    for(const b of this.batches) this.retirePage(b);
    for(const proto of this.prototypes) {proto.removeFromParent();proto.dispose();}
    for(const g of [...this.roofs,...this.templates.values()]) g.dispose();
    for(const m of this.materials.values()) m.dispose();
    this.districts.clear();this.uniforms.uDistricts.value.dispose();
    this.jobs.clear();this.work.clear();this.expiring.clear();this.regions.clear();this.templates.clear();this.materials.clear();
  }
}
