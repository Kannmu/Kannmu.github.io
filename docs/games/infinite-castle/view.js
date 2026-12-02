import * as T from '../../assets/vendor/three/three.module.js';
import { BAND_HEIGHT, WIDTH, bandAt } from '../foldlight/grid.js';
import { PalaceFixtures, unpackFixtures } from './fixtures.js';
import { glowFragment, glowVertex, palaceFragment, palaceVertex, skyFragment, skyVertex } from './shaders.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const gap = (p, min, max) => Math.max(min - p, p - max, 0);
const quality = [1, .86, .71, .58];
const LAMP_REACH_SQ = 44;

function reliefTexture() {
  const size = 128, pixels = new Uint8Array(size * size * 4);
  let state = 0x7d45ac4d;
  const noise = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  function field(nx, ny) {
    const values = Float32Array.from({ length: nx * ny }, noise);
    return (x, y) => {
      const u = x * nx / size, v = y * ny / size, i = u | 0, j = v | 0;
      const k = (i + 1) % nx, l = (j + 1) % ny;
      const s = u - i, t = v - j;
      const a = values[j * nx + i] * (1 - s) + values[j * nx + k] * s;
      const b = values[l * nx + i] * (1 - s) + values[l * nx + k] * s;
      return a * (1 - t) + b * t;
    };
  }
  const cedar = field(4, 51), fiber = field(21, 33), clay = field(25, 29);
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const fleck = noise() - .5;
    pixels[i++] = 128 + (cedar(x, y) - .5) * 207 + fleck * 33;
    pixels[i++] = 128 + (fiber(x, y) - .5) * 116 + fleck * 65;
    pixels[i++] = 128 + (clay(x, y) - .5) * 186 + fleck * 39;
    pixels[i++] = 255;
  }
  const texture = new T.DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

export class PalaceView {
  constructor(canvas, coarse) {
    this.canvas = canvas;
    this.coarse = coarse;
    this.renderer = new T.WebGLRenderer({ canvas, antialias: !coarse, alpha: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    // The full-screen sky is drawn at the far plane, after opaque geometry.
    this.renderer.autoClearColor = this.renderer.autoClearStencil = false;
    this.scene = new T.Scene();
    this.range = coarse ? 137 : 176;
    this.glowRange = coarse ? 54 : 86;
    this.camera = new T.PerspectiveCamera(52, 1, .1, this.range + 5);
    this.camera.rotation.order = 'YXZ';
    this.city = new T.Group();
    this.city.matrixAutoUpdate = false;
    this.scene.add(this.city);
    this.chunks = new Set();
    this.cx = this.cy = this.cz = 0;
    this.sampleCamera = new T.Vector3(Infinity, Infinity, Infinity);
    this.surface = reliefTexture();
    this.surface.anisotropy = Math.min(coarse ? 2 : 4, this.renderer.capabilities.getMaxAnisotropy());
    this.lamps = Array.from({ length: coarse ? 2 : 3 }, () => new T.Vector4());
    this.scores = new Float64Array(this.lamps.length);
    const uSurface = { value: this.surface };
    const uRange = this.fogRange = { value: this.range };
    const local = { uSurface, uLamp: { value: this.lamps }, uRange };
    const nearDefines = { NEAR_DETAIL: 1, LAMP_COUNT: this.lamps.length };
    this.near = new T.ShaderMaterial({ vertexShader: palaceVertex, fragmentShader: palaceFragment, defines: nearDefines, uniforms: local });
    this.far = new T.ShaderMaterial({ vertexShader: palaceVertex, fragmentShader: palaceFragment, uniforms: { uRange } });
    this.fixtureMaterial = new T.ShaderMaterial({ vertexShader: palaceVertex, fragmentShader: palaceFragment,
      defines: { ...nearDefines, FIXTURE: 1 }, uniforms: local });
    this.fixtures = new PalaceFixtures(this.scene, this.fixtureMaterial, coarse);
    this.glow = new T.ShaderMaterial({ vertexShader: glowVertex, fragmentShader: glowFragment,
      uniforms: { uPixels: { value: 1 }, uGlowRange: { value: this.glowRange } },
      transparent: true, depthWrite: false, blending: T.AdditiveBlending });
    const sky = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.sky = new T.Mesh(sky, new T.ShaderMaterial({ vertexShader: skyVertex, fragmentShader: skyFragment, depthWrite: false,
      uniforms: { uCamera: { value: this.camera.matrixWorld }, uLens: { value: new T.Vector2() } }, }));
    this.sky.renderOrder = 100;
    this.sky.frustumCulled = false;
    this.sky.matrixAutoUpdate = false;
    this.scene.add(this.sky);
    this.dirty = this.localDirty = true;
    this.tier = this.slow = this.fast = this.qualityDelay = 0;
    this.layoutDirty = true;
    this.resize();
  }

  resize() {
    // Changing a real drawing buffer clears the previous frame. Queue layout work
    // so ResizeObserver never creates a blank frame between two paints.
    this.layoutDirty = this.dirty = true;
  }

  syncBuffer() {
    if (this.layoutDirty) {
      const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
      if (!w || !h) return null;
      this.layoutDirty = false;
      this.width = w;
      this.height = h;
      this.camera.aspect = w / h;
      this.camera.fov = clamp(2 * Math.atan(.75 / this.camera.aspect) * 180 / Math.PI, 51, 82);
      this.camera.updateProjectionMatrix();
      const lens = Math.tan(this.camera.fov * Math.PI / 360);
      this.sky.material.uniforms.uLens.value.set(lens * this.camera.aspect, lens);
    }
    const reach = this.range * (this.tier === 3 ? .82 : this.tier === 2 ? .93 : 1);
    this.camera.far = reach + 5;
    this.fogRange.value = reach;
    const lens = Math.tan(this.camera.fov * Math.PI / 360);
    const budget = this.coarse ? 690000 : 1750000;
    const pixelRatio = Math.min(globalThis.devicePixelRatio || 1, this.coarse ? 1.15 : 1.5,
      Math.sqrt(budget / (this.width * this.height))) * quality[this.tier];
    const width = Math.max(1, Math.floor(this.width * pixelRatio));
    const height = Math.max(1, Math.floor(this.height * pixelRatio));
    const resized = this.canvas.width !== width || this.canvas.height !== height;
    if (resized) this.renderer.setDrawingBufferSize(width, height, 1);
    this.glow.uniforms.uPixels.value = height * .5 / lens;
    return resized;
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
    const solid = new T.Mesh(g, chunk.detail ? this.near : this.far);
    solid.matrixAutoUpdate = false;
    const group = new T.Group();
    group.matrixAutoUpdate = false;
    group.add(solid);
    const lamps = packet.lamps;
    let glow;
    if (lamps.length) {
      const spots = new T.BufferGeometry();
      const interleaved = new T.InterleavedBuffer(lamps, 4);
      spots.setAttribute('position', new T.InterleavedBufferAttribute(interleaved, 3, 0));
      spots.setAttribute('radius', new T.InterleavedBufferAttribute(interleaved, 1, 3));
      spots.boundingSphere = g.boundingSphere.clone();
      spots.boundingSphere.radius += 1.6;
      glow = new T.Points(spots, this.glow);
      glow.matrixAutoUpdate = false;
      group.add(glow);
    }
    chunk.view = { group, box, solid, glow, lamps, pos: group.position, minD: Infinity, fixtures: unpackFixtures(packet.fixtures) };
    this.offset(chunk);
    this.chunks.add(chunk);
    this.city.add(group);
    this.localDirty = this.dirty = true;
  }

  offset({ cx, cy, cz, view }) {
    view.pos.set((cx - this.cx) * WIDTH, (cy - this.cy) * BAND_HEIGHT, (cz - this.cz) * WIDTH);
    view.group.updateMatrix();
  }

  drop(chunk) {
    if (!chunk.view) return;
    const { group } = chunk.view;
    this.chunks.delete(chunk);
    group.removeFromParent();
    for (const part of group.children) part.geometry.dispose();
    delete chunk.view;
    this.localDirty = this.dirty = true;
  }

  pose(x, y, z, yaw, pitch) {
    const cx = Math.floor(x / WIDTH), cy = bandAt(y), cz = Math.floor(z / WIDTH);
    if (cx !== this.cx || cy !== this.cy || cz !== this.cz) {
      this.cx = cx; this.cy = cy; this.cz = cz;
      for (const chunk of this.chunks) this.offset(chunk);
      this.localDirty = this.dirty = true;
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

  sample(p) {
    this.sampleCamera.copy(p);
    this.localDirty = false;
    const near = this.coarse ? 30 : 46;
    const glowReach = this.glowRange * quality[this.tier];
    for (const { view: v, detail } of this.chunks) {
      const { group, pos, box, glow, solid } = v;
      const d = v.minD = gap(p.x - pos.x, box.min.x, box.max.x) ** 2 + gap(p.y - pos.y, box.min.y, box.max.y) ** 2 +
        gap(p.z - pos.z, box.min.z, box.max.z) ** 2;
      group.visible = d < this.fogRange.value ** 2;
      if (glow) glow.visible = d < glowReach ** 2;
      solid.material = detail && d < near ** 2 ? this.near : this.far;
    }
    this.fixtures.sample(this.chunks, p);
  }

  light(p) {
    const { lamps, scores } = this;
    scores.fill(Infinity);
    for (const lamp of lamps) lamp.set(0, 0, 0, 0);
    function offer(x, y, z, strength) {
      const d = (x - p.x) ** 2 + (y - p.y) ** 2 + (z - p.z) ** 2;
      if (d >= LAMP_REACH_SQ) return;
      const score = d / (.45 + strength);
      let i = lamps.length - 1;
      if (score >= scores[i]) return;
      for (; i > 0 && score < scores[i - 1]; i--) {
        scores[i] = scores[i - 1];
        lamps[i].copy(lamps[i - 1]);
      }
      scores[i] = score;
      lamps[i].set(x, y, z, strength);
    }
    for (const { view: { pos, minD, lamps: sources } } of this.chunks) {
      if (minD > 52) continue;
      for (let i = 0; i < sources.length; i += 4) {
        offer(sources[i] + pos.x, sources[i + 1] + pos.y, sources[i + 2] + pos.z, sources[i + 3]);
      }
    }
    this.fixtures.lights(offer);
  }

  adapt(dt) {
    if (this.qualityDelay > 0) { this.qualityDelay -= dt; return; }
    this.slow = dt > .054 ? this.slow + 5 : dt > .030 ? this.slow + 1 : Math.max(0, this.slow - 2);
    this.fast = dt < .0195 ? this.fast + 1 : Math.max(0, this.fast - 3);
    const next = this.slow >= 15 ? Math.min(this.tier + 1, quality.length - 1) :
      this.fast >= 150 ? Math.max(this.tier - 1, 0) : this.tier;
    if (next !== this.tier) {
      this.slow = this.fast = 0;
      this.qualityDelay = next > this.tier ? .19 : 1.5;
      this.tier = next;
      this.glow.uniforms.uGlowRange.value = this.glowRange * quality[next];
      this.localDirty = true;
      this.resize();
    }
  }

  draw(dt, moving) {
    const wasAnimating = this.animating;
    if (!this.dirty && !wasAnimating) return false;
    if (moving) this.adapt(dt);
    const resized = this.syncBuffer();
    if (resized === null) { this.dirty = false; return false; }
    const p = this.camera.position;
    const resample = this.localDirty || resized || this.sampleCamera.distanceToSquared(p) > .0225;
    if (resample) this.sample(p);
    this.animating = this.fixtures.update(dt, resample);
    if (resample || wasAnimating || this.animating) this.light(p);
    this.renderer.render(this.scene, this.camera);
    this.dirty = false;
    return this.animating;
  }

  dispose() {
    for (const chunk of this.chunks) this.drop(chunk);
    this.fixtures.dispose();
    this.surface.dispose();
    this.near.dispose();
    this.far.dispose();
    this.fixtureMaterial.dispose();
    this.glow.dispose();
    this.sky.material.dispose();
    this.sky.geometry.dispose();
    this.renderer.dispose();
  }
}
