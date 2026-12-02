import * as T from '../../assets/vendor/three/three.module.js';
import { BAND_HEIGHT, WIDTH } from '../foldlight/grid.js';
import { POSITION_SCALE } from '../foldlight/kit-mesh.js';
import { VISTA_STRIDE } from './vista-proxy.js';
import { castleAtmosphere } from './shaders.js';

const FADE = .32;
const vertex = /* glsl */`
attribute vec3 vistaStyle;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vStyle;
void main() {
  vStyle = vistaStyle;
  vLocal = position;
  vWorld = (modelMatrix * instanceMatrix * vec4(position,1.)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld,1.);
}`;
const fragment = /* glsl */`
uniform float uTime;
uniform float uRange, uHazePhase;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vStyle;
${castleAtmosphere}
void main() {
  vec3 ray = vWorld-cameraPosition;
  float d = length(ray);
  float opacity = smoothstep(vStyle.y, vStyle.y + .32, uTime) *
    (1.-smoothstep(vStyle.z, vStyle.z + .32, uTime));
#ifdef OUTER
  opacity *= smoothstep(555.,640.,d) * (1.-smoothstep(uRange*.9,uRange,d));
#else
  opacity *= smoothstep(185.,225.,d) * (1.-smoothstep(573.,652.,d));
#endif
  // Screen-space coverage crossfades without blending/depth-sorting thousands
  // of intersecting roofs. The stable pattern does not shimmer at rest.
  float pattern = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
#ifdef OUTER
  pattern = 1.-pattern;
#endif
  if (opacity <= pattern) discard;
  vec3 n = normalize(cross(dFdx(vWorld),dFdy(vWorld)));
  vec3 color = vec3(.048,.020,.013) * (.58+.58*abs(n.y)+.22*n.x);
  vec3 emit = vec3(0.);
#ifdef ROOF
  color = mix(vec3(.013,.012,.020),vec3(.059,.057,.067),abs(n.y));
  color *= .8 + .2*smoothstep(-.4,.4,n.x+n.z*.45);
#elif defined(RIBBON)
  float panes = smoothstep(.08,.27,abs(fract((vLocal.x+vLocal.z)*11.)-.5));
  color = mix(vec3(.066,.035,.017),vec3(.18,.08,.029),panes);
  emit = vec3(.91,.42,.13)*panes*(.43+.42*vStyle.x);
#elif defined(OUTER)
  float row = abs(fract((vLocal.y+.5)*5.)-.46);
  float pane = smoothstep(.1,.24,abs(fract((vLocal.x+vLocal.z)*7.)-.5));
  emit = vec3(.38,.17,.047) * (1.-smoothstep(.055,.13,row))*pane*(1.-abs(n.y))*vStyle.x;
#else
  // Local facade windows and cedar uprights are baked into the same opaque
  // silhouette. Limit their contrast when the projected panes are subpixel.
  float u = (vLocal.x+vLocal.z+1.) * 6.;
  float aa = clamp(fwidth(u),.015,.24);
  float slats = smoothstep(.08-aa,.18+aa,abs(fract(u)-.5));
  float screen = smoothstep(-.24,-.15,vLocal.y)*(1.-smoothstep(.12,.22,vLocal.y));
  float glow = screen * mix(slats,.65,smoothstep(.15,.55,fwidth(u))) * smoothstep(.2,.8,vStyle.x);
  emit = vec3(.38,.17,.065)*glow*(1.-abs(n.y));
#endif
  vec3 gaze = ray/max(d,1.);
  float depth = castleOpticalDepth(gaze,d,cameraPosition.y,vWorld.y,uHazePhase,uRange);
  gl_FragColor = vec4(mix(atmosphere(gaze),color,exp(-depth))+emit*exp(-depth*.5),1.);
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

export function makeTimberInstances(records, material) {
  if (!records?.length) return null;
  const count = records.length / 7, unit = new T.BoxGeometry(POSITION_SCALE, POSITION_SCALE, POSITION_SCALE);
  const palette = new Uint8Array(count), matrix = new T.Matrix4();
  const mesh = new T.InstancedMesh(unit, material, count);
  for (let n = 0, i = 0; n < count; n++, i += 7) {
    matrix.makeScale(records[i+3], records[i+4], records[i+5]).setPosition(records[i], records[i+1], records[i+2]);
    mesh.setMatrixAt(n, matrix);
    palette[n] = records[i+6];
  }
  unit.setAttribute('palette', new T.InstancedBufferAttribute(palette,1));
  // Actual geometry is packed in metres*POSITION_SCALE and unpacked by the
  // palace vertex shader. Three's default bounds would overestimate by 250x.
  unit.boundingBox = new T.Box3(new T.Vector3(-.5,-.5,-.5), new T.Vector3(.5,.5,.5));
  unit.boundingSphere = unit.boundingBox.getBoundingSphere(new T.Sphere());
  mesh.computeBoundingSphere();
  mesh.matrixAutoUpdate = false;
  return mesh;
}

function batch(scene, capacity, type, far, uniforms) {
  const geometry = type === 1 ? (far ? roofGeometry() : eaveGeometry()) : new T.BoxGeometry(1,1,1);
  const style = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('vistaStyle', style);
  const defines = {};
  if (far) defines.OUTER = 1;
  if (type === 1) defines.ROOF = 1;
  if (type === 2) defines.RIBBON = 1;
  const material = new T.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, defines, uniforms });
  const mesh = new T.InstancedMesh(geometry,material,capacity);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.count = 0;
  // Conservative frustum test is per world cell, not the enormous global batch.
  mesh.frustumCulled = mesh.matrixAutoUpdate = false;
  scene.add(mesh);
  return { mesh, style, capacity };
}

function matrices(packet) {
  const result = new Float32Array(packet.length / VISTA_STRIDE * 16);
  const matrix = new T.Matrix4();
  for (let i = 0, j = 0; i < packet.length; i += VISTA_STRIDE, j += 16) {
    const sx = packet[i+3], sy = packet[i+4], sz = packet[i+5];
    const c = Math.cos(packet[i+6]), s = Math.sin(packet[i+6]), k = Math.cos(packet[i+7]), m = Math.sin(packet[i+7]);
    matrix.set(c*k*sx, -c*m*sy, s*sz, packet[i], m*sx, k*sy, 0, packet[i+1],
      -s*k*sx, s*m*sy, c*sz, packet[i+2], 0,0,0,1).toArray(result,j);
  }
  return result;
}

export class CastleVista {
  constructor(scene, coarse, uHazePhase = { value: 0 }) {
    this.jobs = new Map();
    this.origin = new T.Vector3();
    this.sphere = new T.Sphere();
    this.frustum = new T.Frustum();
    this.projection = new T.Matrix4();
    this.time = 0;
    this.dirty = true;
    this.uniforms = { uTime: { value: 0 }, uRange: { value: 1600 }, uHazePhase };
    // Outer budget: two draw calls, at most 2,400 * 12 = 28,800 triangles.
    const cap = coarse ? [1300,1600,640,760,760] : [2200,2700,1000,1200,1200];
    this.batches = cap.map((n,i) => batch(scene,n,i >= 3 ? i-3 : i,i >= 3,this.uniforms));
  }

  anchor(cx,cy,cz) { this.origin.set(cx*WIDTH,cy*BAND_HEIGHT,cz*WIDTH); this.dirty = true; }
  install(job) {
    const old = this.jobs.get(job.key);
    if (old && old.job.seed === job.seed) {
      if (Number.isFinite(old.end)) old.start = this.time - Math.max(0, FADE - (this.time-old.end));
      old.end = Infinity; this.dirty = true; return;
    }
    this.jobs.set(job.key, { job, matrix: matrices(job.packet), start: this.time, end: Infinity, visible: false });
    this.dirty = true;
  }
  drop(key) {
    const entry = this.jobs.get(key);
    if (entry && !Number.isFinite(entry.end)) { entry.end = this.time; this.dirty = true; }
  }

  update(dt, camera, range) {
    this.time += Math.max(0, Math.min(dt,.1));
    this.uniforms.uTime.value = this.time;
    this.uniforms.uRange.value = range;
    this.frustum.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    let animating = false;
    for (const [key,entry] of this.jobs) {
      if (this.time >= entry.end + FADE) { this.jobs.delete(key); this.dirty = true; continue; }
      const { job } = entry;
      this.sphere.center.set(job.worldX,job.worldY,job.worldZ).sub(this.origin);
      this.sphere.radius = job.radius + (job.lod === 3 ? 64 : 22);
      const visible = this.frustum.intersectsSphere(this.sphere);
      if (entry.visible !== visible) { entry.visible = visible; this.dirty = true; }
      animating ||= this.time < entry.start + FADE || Number.isFinite(entry.end);
    }
    if (this.dirty) {
      this.rebuild();
      this.dirty = false;
    }
    return animating;
  }

  rebuild() {
    for (const {mesh} of this.batches) mesh.count = 0;
    for (const entry of this.jobs.values()) {
      if (!entry.visible) continue;
      const { job, matrix, start, end } = entry, p = job.packet;
      const dx = job.worldX - this.origin.x, dy = job.worldY - this.origin.y, dz = job.worldZ - this.origin.z;
      for (let i = 0, k = 0; i < p.length; i += VISTA_STRIDE, k += 16) {
        const { mesh, style, capacity } = this.batches[p[i+8]+(job.lod === 3 ? 3 : 0)];
        if (mesh.count === capacity) continue;
        const slot = mesh.count++, a = mesh.instanceMatrix.array, j = slot * 16;
        for (let n = 0; n < 16; n++) a[j+n] = matrix[k+n];
        a[j+12] += dx; a[j+13] += dy; a[j+14] += dz;
        style.setXYZ(slot,p[i+9],start,Number.isFinite(end) ? end : 1e15);
      }
    }
    for (const {mesh,style} of this.batches) {
      mesh.visible = mesh.count > 0;
      if (!mesh.count) continue;
      for (const attr of [mesh.instanceMatrix,style]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0,mesh.count*attr.itemSize);
        attr.needsUpdate = true;
      }
    }
  }

  dispose() {
    this.jobs.clear();
    for (const { mesh } of this.batches) {
      mesh.removeFromParent(); mesh.dispose(); mesh.geometry.dispose(); mesh.material.dispose();
    }
  }
}
