import * as T from '../../assets/vendor/three/three.module.js';
import { BAND_HEIGHT, WIDTH, bandAt } from '../foldlight/grid.js';
import { POSITION_SCALE } from '../foldlight/kit-mesh.js';

const haze = /* glsl */`
vec3 atmosphere(vec3 d) {
  float under = 1. - smoothstep(-.78, .16, d.y);
  float angle = max(0., dot(normalize(vec2(d.x, d.z) + vec2(.0001)), vec2(.425, -.905)));
  float gold = pow(angle, 4.);
  float cleft = pow(angle, 8.) * exp(-abs(d.y + .17) * 5.);
  vec3 cool = mix(vec3(.010,.017,.031), vec3(.022,.037,.060), max(0., d.y));
  vec3 warm = mix(vec3(.073,.021,.015), vec3(.279,.078,.026), gold);
  return mix(cool, warm, clamp(under * .77 + gold * .21 + cleft * .49, 0., 1.));
}`;

const vertexShader = /* glsl */`
attribute float palette;
varying vec3 vLocal;
varying vec3 vPoint;
varying vec3 vNormal;
varying float vPalette;
void main() {
  vLocal = position / ${POSITION_SCALE.toFixed(1)};
  vec4 point = modelMatrix * vec4(vLocal, 1.);
  vPoint = point.xyz;
  vNormal = normal;
  vPalette = palette;
  gl_Position = projectionMatrix * viewMatrix * point;
}`;

const fragmentShader = /* glsl */`
uniform sampler2D uWood;
uniform sampler2D uPaper;
uniform vec4 uLamp[3];
uniform float uRange;
varying vec3 vLocal;
varying vec3 vPoint;
varying vec3 vNormal;
varying float vPalette;
${haze}
float seam(float x, float thickness) {
  float aa = max(fwidth(x), .006);
  return 1. - smoothstep(thickness - aa * .42, thickness + aa * .42, abs(fract(x + .5) - .5));
}
void main() {
  vec3 n = normalize(vNormal);
  vec3 fromEye = vPoint - cameraPosition;
  float distanceToEye = length(fromEye);
  vec3 gaze = fromEye / max(distanceToEye, .0001);
  float mat = floor(vPalette / 8. + .01);
  float tone = mod(vPalette, 8.) * .067 + .69;
  vec2 wall = vec2(abs(n.x) > .5 ? vLocal.z : vLocal.x, vLocal.y);
  vec2 uv = abs(n.y) > .54 ? vLocal.xz : wall;
  float grain = texture2D(uWood, vec2(uv.x * .34, uv.y * .64)).r;
  vec3 base = vec3(.050, .027, .020);
  vec3 emit = vec3(0.);
  if (mat == 1.) {
    float joints = seam(uv.y * 3.8, .019);
    float row = floor(uv.y * 3.8);
    float endgrain = seam(uv.x * .52 + fract(row * .618), .008);
    base = vec3(.109, .058, .035) * (1. - joints * .53 - endgrain * .28) * (.89 + .12 * sin(row * 2.4));
  } else if (mat == 2.) {
    base = vec3(.137,.031,.023);
  } else if (mat == 3.) {
    float tiles = seam(vLocal.x * 4.8, .054) * .44 + seam(vLocal.z * 2.45, .039) * .17;
    base = vec3(.039,.059,.079) * (1. - tiles);
  } else if (mat == 4. || mat == 5.) {
    float mullion = max(seam(wall.x * 2.54, .039), seam(wall.y * 2.50, .031));
    float frame = seam(wall.x * .85, .026);
    float glow = (1. - max(mullion, frame)) * (.67 + .33 * sin(clamp(fract(wall.y * .2381), .04, .94) * 3.05));
    float fiber = texture2D(uPaper, wall * .82).r;
    float paper = max(.16, .40 + fiber * .78);
    float b = floor(wall.x * .85);
    float window = fract(sin(b * 9.79 + floor(wall.y * .2381) * 11.83 + vPalette * 12.31) * 541.3);
    float variation = mix(.36, 1.24, smoothstep(.08, .74, window));
    emit = vec3(1., .48, .153) * glow * paper * variation * (mat == 4. ? .76 : .038);
    base = mix(vec3(.029,.015,.017), vec3(.104,.063,.043), glow);
  } else if (mat == 6.) {
    emit = vec3(1.74, .94, .36);
    base = vec3(.15,.08,.04);
  } else if (mat == 7.) {
    base = vec3(.239,.114,.044);
  }
  base *= tone * (.76 + grain * .94);
  float key = max(0., dot(n, normalize(vec3(-.25,.78,.34))));
  float skyBounce = max(0., -n.y);
  vec3 light = vec3(.34,.42,.55) + vec3(.49,.26,.13) * key + skyBounce * vec3(.10,.059,.044);
  float gleam = 0.;
  for (int i = 0; i < 3; i++) {
    vec3 toward = uLamp[i].xyz - vPoint;
    float d = dot(toward, toward);
    vec3 l = toward * inversesqrt(max(d, .001));
    float falloff = uLamp[i].w * (1. - smoothstep(13., 47., d)) / (1. + d * .48);
    light += vec3(3.35, 1.53, .42) * falloff * (.19 + .81 * max(0., dot(n, l)));
    vec3 halfway = l - gaze;
    vec3 h = halfway * inversesqrt(max(dot(halfway, halfway), .00001));
    gleam += pow(max(0., dot(n, h)), 16.) * falloff;
  }
  vec3 color = base * light + emit * tone + (mat == 1. || mat == 2. ? vec3(.46,.19,.055) * gleam : vec3(0.));
  color = color / (1. + color * .55);
  float mist = clamp((distanceToEye - 9.) / uRange, 0., 1.);
  mist = 1. - exp(-mist * mist * 4.1);
  color = mix(color, atmosphere(gaze), mist);
  gl_FragColor = vec4(color, 1.);
  #include <colorspace_fragment>
}`;

const skyVertex = /* glsl */`
varying vec2 vRay;
void main() {
  vRay = position.xy;
  gl_Position = vec4(position.xy, .99999, 1.);
}`;
const skyFragment = /* glsl */`
uniform mat4 uCamera;
uniform vec2 uLens;
varying vec2 vRay;
${haze}
void main() {
  vec3 ray = normalize(vec3(vRay * uLens, -1.));
  gl_FragColor = vec4(atmosphere(normalize(mat3(uCamera) * ray)), 1.);
  #include <colorspace_fragment>
}`;

const glowVertex = /* glsl */`
attribute float radius;
uniform float uPixels;
varying float vFade;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.);
  float d = max(-mv.z, .5);
  gl_Position = projectionMatrix * mv;
  gl_Position.z -= min(.35, d * .015) * 2. / d;
  gl_PointSize = clamp(uPixels * radius * 2.32 / d, 2.0, 116.0);
  vFade = smoothstep(.65, 2.2, d) * (1. - smoothstep(52., 159., d));
}`;
const glowFragment = /* glsl */`
varying float vFade;
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  float skirt = max(0., 1. - r);
  float core = 1. - smoothstep(.005, .125, r);
  float halo = skirt * skirt * skirt * .28;
  gl_FragColor = vec4(vec3(.94, .49, .19), (core * .67 + halo) * vFade);
}`;

const filter = (a, min, max) => Math.max(min, Math.min(max, a));
const gap = (p, min, max) => Math.max(min - p, p - max, 0);

export class PalaceView {
  constructor(canvas, coarse, wake) {
    this.canvas = canvas;
    this.wake = wake;
    this.coarse = coarse;
    this.renderer = new T.WebGLRenderer({ canvas, antialias: !coarse, alpha: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.scene = new T.Scene();
    this.range = coarse ? 137 : 176;
    this.camera = new T.PerspectiveCamera(52, 1, .10, this.range + 7);
    this.camera.rotation.order = 'YXZ';
    this.city = new T.Group();
    this.scene.add(this.city);
    this.chunks = new Set();
    this.cx = this.cy = this.cz = 0;
    const dummy = new T.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
    dummy.needsUpdate = true;
    this.dummy = dummy;
    this.textures = [];
    this.lamps = Array.from({ length: 3 }, () => new T.Vector4());
    this.material = new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: {
      uWood: { value: dummy }, uPaper: { value: dummy }, uLamp: { value: this.lamps }, uRange: { value: this.range },
    } });
    const load = new T.TextureLoader();
    for (const [file, uniform] of [['wood.webp', 'uWood'], ['washi.webp', 'uPaper']]) {
      load.load(new URL(`./${file}`, import.meta.url).href, texture => {
        if (this.dead) { texture.dispose(); return; }
        texture.wrapS = texture.wrapT = T.RepeatWrapping;
        texture.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
        this.textures.push(texture);
        this.material.uniforms[uniform].value = texture;
        this.dirty = true;
        this.wake();
      }, undefined, () => { /* Keep the flat material when a detail texture fails. */ });
    }
    this.glow = new T.ShaderMaterial({ vertexShader: glowVertex, fragmentShader: glowFragment,
      uniforms: { uPixels: { value: 1 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
    const sky = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.sky = new T.Mesh(sky, new T.ShaderMaterial({ vertexShader: skyVertex, fragmentShader: skyFragment, depthTest: false,
      depthWrite: false, uniforms: { uCamera: { value: this.camera.matrixWorld }, uLens: { value: new T.Vector2() } }, }));
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
    this.dirty = true;
    this.slowSamples = 0;
    this.resolution = 1;
    this.resize();
  }

  resize() {
    const w = Math.max(1, this.canvas.clientWidth), h = Math.max(1, this.canvas.clientHeight);
    this.camera.aspect = w / h;
    // Preserve enough width to read the bridges on a portrait screen.
    this.camera.fov = filter(2 * Math.atan(.75 / this.camera.aspect) * 180 / Math.PI, 51, 82);
    this.camera.updateProjectionMatrix();
    const lens = Math.tan(this.camera.fov * Math.PI / 360);
    this.sky.material.uniforms.uLens.value.set(lens * this.camera.aspect, lens);
    const budget = this.coarse ? 800000 : 2100000;
    const pixelRatio = Math.min(devicePixelRatio || 1, this.coarse ? 1.18 : 1.5, Math.sqrt(budget / (w * h))) * this.resolution;
    this.renderer.setDrawingBufferSize(Math.floor(w * pixelRatio) || 1, Math.floor(h * pixelRatio) || 1, 1);
    this.glow.uniforms.uPixels.value = this.canvas.height * .5 / lens;
    this.dirty = true;
  }

  install(chunk, packet) {
    const b = packet.bounds;
    const box = new T.Box3(new T.Vector3(b[0], b[1], b[2]), new T.Vector3(b[3], b[4], b[5]));
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(packet.position, 3));
    g.setAttribute('normal', new T.BufferAttribute(packet.normal, 3, true));
    g.setAttribute('palette', new T.BufferAttribute(packet.palette, 1));
    g.setIndex(new T.BufferAttribute(packet.index, 1));
    g.boundingBox = box;
    g.boundingSphere = box.getBoundingSphere(new T.Sphere());
    const spots = new T.BufferGeometry();
    const lamps = packet.lamps;
    const xyz = new Float32Array(lamps.length * .75), rad = new Float32Array(lamps.length * .25);
    for (let i = 0, n = 0; i < lamps.length; i += 4, n++) {
      xyz.set(lamps.subarray(i, i + 3), n * 3);
      rad[n] = lamps[i + 3];
    }
    spots.setAttribute('position', new T.BufferAttribute(xyz, 3));
    spots.setAttribute('radius', new T.BufferAttribute(rad, 1));
    const group = new T.Group();
    group.add(new T.Mesh(g, this.material), new T.Points(spots, this.glow));
    chunk.view = { group, box, lamps };
    this.offset(chunk);
    this.chunks.add(chunk);
    this.city.add(group);
    this.dirty = true;
  }

  offset({ cx, cy, cz, view }) {
    view.group.position.set((cx - this.cx) * WIDTH, (cy - this.cy) * BAND_HEIGHT, (cz - this.cz) * WIDTH);
  }

  drop(chunk) {
    if (!chunk.view) return;
    const { group } = chunk.view;
    this.chunks.delete(chunk);
    this.city.remove(group);
    for (const part of group.children) part.geometry.dispose();
    delete chunk.view;
    this.dirty = true;
  }

  pose(x, y, z, yaw, pitch) {
    const cx = Math.floor(x / WIDTH), cy = bandAt(y), cz = Math.floor(z / WIDTH);
    if (cx !== this.cx || cy !== this.cy || cz !== this.cz) {
      Object.assign(this, { cx, cy, cz });
      for (const chunk of this.chunks) this.offset(chunk);
      this.dirty = true;
    }
    const p = this.camera.position, r = this.camera.rotation;
    x -= cx * WIDTH; y -= cy * BAND_HEIGHT; z -= cz * WIDTH;
    if (p.x !== x || p.y !== y || p.z !== z || r.x !== pitch || r.y !== yaw) {
      p.set(x, y, z);
      r.set(pitch, yaw, 0, 'YXZ');
      this.camera.updateMatrixWorld();
      this.dirty = true;
    }
  }

  draw(dt, moving) {
    if (!this.dirty) return;
    if (moving && dt > .040) {
      if (++this.slowSamples >= 15 && this.resolution > .62) {
        this.resolution = Math.max(.62, this.resolution * .81);
        this.slowSamples = 0;
        this.resize();
      }
    } else this.slowSamples = Math.max(0, this.slowSamples - 1);
    const p = this.camera.position, lampReach = 36;
    const dist = [lampReach, lampReach, lampReach];
    const closest = [null, null, null];
    for (const { view: { group, box, lamps }, detail } of this.chunks) {
      const pos = group.position;
      const minD = gap(p.x - pos.x, box.min.x, box.max.x) ** 2 + gap(p.y - pos.y, box.min.y, box.max.y) ** 2 +
        gap(p.z - pos.z, box.min.z, box.max.z) ** 2;
      group.visible = minD < this.range ** 2;
      if (!detail || minD >= lampReach) continue;
      for (let i = 0; i < lamps.length; i += 4) {
        const x = lamps[i] + pos.x, y = lamps[i + 1] + pos.y, z = lamps[i + 2] + pos.z;
        const d = (x - p.x) ** 2 + (y - p.y) ** 2 + (z - p.z) ** 2;
        if (d >= dist[2]) continue;
        const n = d < dist[0] ? 0 : d < dist[1] ? 1 : 2;
        dist.splice(n, 0, d); dist.pop();
        closest.splice(n, 0, [x, y, z, lamps[i + 3]]); closest.pop();
      }
    }
    this.lamps.forEach((v, i) => { if (closest[i]) v.set(...closest[i]); else v.set(0, 0, 0, 0); });
    this.renderer.render(this.scene, this.camera);
    this.dirty = false;
  }

  dispose() {
    this.dead = true;
    for (const chunk of this.chunks) this.drop(chunk);
    for (const tex of [this.dummy, ...this.textures]) tex.dispose();
    this.material.dispose();
    this.glow.dispose();
    this.sky.material.dispose();
    this.sky.geometry.dispose();
    this.renderer.dispose();
  }
}
