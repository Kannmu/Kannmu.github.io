import { CAMERA_RADIUS } from './collision-camera.js';
import * as T from '../../assets/vendor/three/three.module.js';
import { BAND_HEIGHT, WIDTH, bandAt } from './legacy/grid.js';
import { PalaceFixtures, unpackFixtures } from './fixtures.js';
import { CastleRadiance } from './radiance.js';
import { createWebGPUView } from './webgpu-view.js';
import { CastleLights } from './cluster-lights.js';
import { CastleDust, CastlePost } from './palace-post.js';
import { CastleVista, collectDistrictTimbers, makeTimberInstances, timberTransforms } from './vista-view.js';
import { VistaOcclusion } from './vista-occlusion.js';
import { GLModuleSdf } from './webgl-sdf.js';
import { GLFrameTiming } from './frame-timing.js';
import { StructureBatches } from './structure-batches.js';
import { glowFragment, glowVertex, palaceFragment, palaceVertex, skyFragment, skyVertex } from './shaders.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const gap = (p, min, max) => Math.max(min - p, p - max, 0);
const quality = [1, .86, .71, .58];

export async function createPalaceView(canvas, coarse, wake, onError) {
  if (globalThis.isSecureContext && navigator.gpu) {
    try { return await createWebGPUView(canvas, coarse, wake, onError); }
    catch (error) { console.warn('Infinite Castle: WebGPU initialization failed; trying WebGL2.', error); }
  }
  const view = new PalaceView(canvas, coarse, wake);
  try { await view.precompile(); return view; }
  catch (error) { view.dispose(); throw error; }
}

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
  const cedar = field(4, 24), fiber = field(14, 24), clay = field(18, 21);
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++) {
    pixels[i++] = 128 + (cedar(x, y) - .5) * 160;
    pixels[i++] = 128 + (fiber(x, y) - .5) * 104;
    pixels[i++] = 128 + (clay(x, y) - .5) * 150;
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

function packedGeometry(packet, bounds) {
  const box = new T.Box3(new T.Vector3().fromArray(bounds), new T.Vector3().fromArray(bounds,3));
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(packet.position, 3));
  geometry.setAttribute('normal', new T.BufferAttribute(packet.normal, 3, true));
  geometry.setAttribute('palette', new T.BufferAttribute(packet.palette, 1));
  geometry.setIndex(new T.BufferAttribute(packet.index, 1));
  geometry.boundingBox = box;
  geometry.boundingSphere = box.getBoundingSphere(new T.Sphere());
  return geometry;
}

export class PalaceView {
  constructor(canvas, coarse, onWake) {
    this.backend = 'webgl2';
    this.canvas = canvas;
    this.coarse = coarse;
    this.onWake=onWake;
    const attributes = { antialias: !coarse, alpha: false, powerPreference: 'high-performance' };
    const context = canvas.getContext?.('webgl2', attributes);
    if (!context) throw new Error('WebGL2 unavailable');
    this.renderer = new T.WebGLRenderer({ canvas, context, ...attributes, reversedDepthBuffer: !!context.getExtension('EXT_clip_control') });
    if (!this.renderer.capabilities.isWebGL2) throw new Error('WebGL2 unavailable');
    this.renderer.info.autoReset = false;
    this.frameNumber = 0;
    this.timing = GLFrameTiming.create(context);
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    // The full-screen sky is drawn at the far plane, after opaque geometry.
    this.renderer.autoClearColor = this.renderer.autoClearStencil = false;
    this.scene = new T.Scene();
    this.range = 1600;
    this.glowRange = coarse ? 82 : 132;
    this.camera = new T.PerspectiveCamera(52, 1, .18, this.range + 8);
    this.camera.rotation.order = 'YXZ';
    this.city = new T.Group();
    this.city.matrixAutoUpdate = false;
    this.scene.add(this.city);
    this.chunks = new Set();
    this.cx = this.cy = this.cz = 0;
    this.sampleCamera = new T.Vector3(Infinity, Infinity, Infinity);
    this.surface = reliefTexture();
    this.surface.anisotropy = Math.min(coarse ? 2 : 8, this.renderer.capabilities.getMaxAnisotropy());
    this.lights = new CastleLights({ onUpdate: () => { this.dirty = true; this.onWake?.(); },
      onFailure: error => console.warn('Infinite Castle: clustered lighting worker failed.', error) });
    this.lights.rebase(0, 0, 0);
    this.radiance = new CastleRadiance(this.renderer);
    this.sdf = new GLModuleSdf(this.renderer);
    const uSurface = { value: this.surface };
    const uRange = this.fogRange = { value: this.range };
    const uHazePhase = this.hazePhase = { value: 0 };
    const uCoverage={value:new T.Vector2(0,1)};
    this.clock = { value: 0 };
    const local = { uSurface, uRange, uHazePhase, uCoverage, uCastleTime: this.clock, ...this.lights.uniforms,
      ...this.radiance.uniforms, ...this.sdf.uniforms };
    const nearDefines = { NEAR_DETAIL: 1, LOD_LEVEL: 0 };
    const midDefines = { LOD_LEVEL: 1 };
    const skylineDefines = { LOD_LEVEL: 2 };
    this.near = new T.ShaderMaterial({ vertexShader: palaceVertex, fragmentShader: palaceFragment, defines: nearDefines, uniforms: local,
      toneMapped: false });
    this.mid = new T.ShaderMaterial({ vertexShader: palaceVertex, fragmentShader: palaceFragment, defines: midDefines, uniforms: local,toneMapped:false });
    this.far = new T.ShaderMaterial({ vertexShader: palaceVertex, fragmentShader: palaceFragment, defines: skylineDefines, uniforms: local,toneMapped:false });
    this.structures = new StructureBatches(
      (packet, detail) => {
        const mesh = new T.Mesh(packedGeometry(packet, packet.bounds), detail ? this.near : this.mid);
        mesh.matrixAutoUpdate = false;
        this.city.add(mesh);
        return mesh;
      }, mesh => { mesh.removeFromParent(); mesh.geometry.dispose(); },
      (chunk, merged) => { if (chunk.view) chunk.view.solid.visible = !merged; },
      (mesh, position) => { mesh.position.fromArray(position); mesh.updateMatrix(); },
    );
    this.fixtureMaterial = new T.ShaderMaterial({ vertexShader: palaceVertex, fragmentShader: palaceFragment,
      defines: { ...nearDefines, FIXTURE: 1 }, uniforms: {...local,uCoverage:{value:new T.Vector2(0,1)}},toneMapped:false });
    this.fixtures = new PalaceFixtures(this.scene, this.fixtureMaterial, coarse);
    this.glow = new T.ShaderMaterial({ vertexShader: glowVertex, fragmentShader: glowFragment,
      uniforms: { uPixels: { value: 1 }, uGlowRange: { value: this.glowRange } },
      transparent: true, depthWrite: false, blending: T.AdditiveBlending });
    this.lampGeometry = new T.BufferGeometry();
    this.lampPoints = new T.Points(this.lampGeometry, this.glow);
    this.lampPoints.frustumCulled = false;
    this.lampPoints.visible = false;
    this.scene.add(this.lampPoints);
    const sky = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.sky = new T.Mesh(sky, new T.ShaderMaterial({ vertexShader: skyVertex, fragmentShader: skyFragment, depthWrite: false,
      uniforms: { uCamera: { value: this.camera.matrixWorld }, uLens: { value: new T.Vector2() }, uHazePhase } }));
    this.sky.renderOrder = 100;
    this.sky.frustumCulled = false;
    this.sky.matrixAutoUpdate = false;
    this.scene.add(this.sky);
    this.vista = new CastleVista(this.city, coarse, uHazePhase);
    this.trackInstances = mesh => { mesh.onAfterRender = () => { this.instancesDrawn += mesh.count; }; };
    for (const {mesh} of this.fixtures.batches) this.trackInstances(mesh);
    this.vista.onDrawBatchAdded = b => this.trackInstances(b.mesh);
    const debug=context.getExtension('WEBGL_debug_renderer_info');
    const driver=debug ? context.getParameter(debug.UNMASKED_RENDERER_WEBGL) : context.getParameter(context.RENDERER);
    this.software = /swiftshader|llvmpipe|softpipe|software rasterizer/i.test(driver);
    this.occlusion = new VistaOcclusion(this.vista, this.software);
    this.post = new CastlePost(this.renderer);
    this.dust = new CastleDust(this.scene, this.lights.uniforms, coarse ? 140 : 480);
    this.dirty = this.localDirty = true;
    this.tier = this.slow = this.fast = this.qualityDelay = 0;
    this.layoutDirty = true;
    this.resize();
  }

  async precompile() {
    // Streaming has not installed any chunks yet. Compile the exact instanced and
    // non-instanced program variants against their HDR target before first paint.
    const variants = new T.Group(), geometry = new T.BufferGeometry();
    variants.add(new T.Points(geometry, this.glow));
    for (const material of [this.near, this.mid, this.far]) {
      variants.add(new T.Mesh(geometry, material));
    }
    const timber = [new T.InstancedMesh(geometry, this.mid, 0)];
    variants.add(...timber);
    this.renderer.setRenderTarget(this.post.color);
    try {
      await Promise.all([this.renderer.compileAsync(this.scene, this.camera),
        this.renderer.compileAsync(variants, this.camera, this.scene)]);
      await this.post.precompile(this.renderer);
      await this.radiance.precompile();
    } finally {
      this.renderer.setRenderTarget(null);
      for (const mesh of timber) mesh.dispose();
      geometry.dispose();
    }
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
      const lens = Math.tan(this.camera.fov * Math.PI / 360);
      this.camera.near = Math.min(.18, (CAMERA_RADIUS-.002) / Math.hypot(1,lens,lens*this.camera.aspect));
      this.camera.updateProjectionMatrix();
      this.sky.material.uniforms.uLens.value.set(lens * this.camera.aspect, lens);
    }
    const reach = this.range;
    if(this.camera.far!==reach+8) { this.camera.far=reach+8; this.camera.updateProjectionMatrix(); }
    this.fogRange.value = reach;
    const lens = Math.tan(this.camera.fov * Math.PI / 360);
    // Software rasterizers shade every HDR pixel on the CPU, even on a large desktop display.
    const budget = this.software ? 160000 : this.coarse ? 400000 : 1080000;
    const pixelRatio = Math.min(globalThis.devicePixelRatio || 1, this.coarse ? 1 : 1.25,
      Math.sqrt(budget / (this.width * this.height))) * quality[this.tier];
    this.pixelRatio = pixelRatio;
    const width = Math.max(1, Math.floor(this.width * pixelRatio));
    const height = Math.max(1, Math.floor(this.height * pixelRatio));
    const resized = this.canvas.width !== width || this.canvas.height !== height;
    if (resized) this.renderer.setDrawingBufferSize(width, height, 1);
    this.post?.resize(width,height);
    this.glow.uniforms.uPixels.value = height * .5 / lens;
    return resized;
  }

  install(chunk, packet, previous) {
    if (previous?.view) { this.detach(previous); this.release(previous); }
    const g = packedGeometry(packet, packet.bounds);
    const box = g.boundingBox;
    const solid = new T.Mesh(g, chunk.lod === 0 || chunk.detail ? this.near : chunk.lod === 2 || chunk.skyline ? this.far : this.mid);
    solid.matrixAutoUpdate = false;
    const group = new T.Group();
    group.matrixAutoUpdate = false;
    group.add(solid);
    const timberData=timberTransforms(packet.timberInstances,packet.orientedTimbers);
    const lamps = packet.lamps;
    chunk.view = { group, box, solid, timberData, lamps, pos: group.position, minD: Infinity, fixtures: unpackFixtures(packet.fixtures) };
    chunk.lod = chunk.lod ?? (chunk.detail ? 0 : chunk.skyline ? 2 : 1);
    this.radiance.install(chunk, packet);
    this.sdf.install(chunk, packet.sdfCells);
    this.offset(chunk);
    this.chunks.add(chunk);
    this.structures.install(chunk, packet);
    this.timbersDirty = true;
    if (this.software) this.occlusion.install(chunk,packet);
    this.vista.setDistrict(chunk.cx,chunk.cy??0,chunk.cz,true);
    this.lights.install(chunk, lamps);
    this.city.add(group);
    this.localDirty = this.dirty = true;
  }

  installProxy(job) {
    this.vista.install(job); this.dirty=true;
  }

  dropProxy(key) {
    this.vista.drop(key); this.dirty=true;
  }

  offset({ cx, cy, cz, view }) {
    view.pos.set((cx - this.cx) * WIDTH, (cy - this.cy) * BAND_HEIGHT, (cz - this.cz) * WIDTH);
    view.group.updateMatrix();
  }


  detach(chunk) {
    this.occlusion?.drop(chunk);
    this.lights.drop(chunk);
    this.chunks.delete(chunk);
    this.radiance.drop(chunk);
    this.sdf.drop(chunk);
    this.structures.drop(chunk);
    this.timbersDirty = true;
  }

  release(chunk) {
    const group=chunk.view.group;
    group.removeFromParent();
    for(const part of group.children) {
      // Instanced geometry wrappers release their private palette and VAO,
      // not the unit box's shared vertex buffers.
      part.geometry.dispose();
      if(part.isInstancedMesh) part.dispose();
    }
    delete chunk.view;
  }

  drop(chunk) {
    if(!chunk.view) return;
    this.detach(chunk); this.release(chunk);
    this.vista.setDistrict(chunk.cx,chunk.cy??0,chunk.cz,false);
    this.localDirty = this.dirty = true;
  }

  pose(x, y, z, yaw, pitch) {
    const cx = Math.floor(x / WIDTH), cy = bandAt(y), cz = Math.floor(z / WIDTH);
    if (cx !== this.cx || cy !== this.cy || cz !== this.cz) {
      this.cx = cx; this.cy = cy; this.cz = cz;
      this.hazePhase.value = cy * BAND_HEIGHT;
      for (const chunk of this.chunks) this.offset(chunk);
      this.structures.rebase([cx,cy,cz]);
      this.timbersDirty = true;
      this.vista.anchor(cx,cy,cz);
      this.lights.rebase(cx, cy, cz);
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
    for (const { view: v } of this.chunks) {
      const { group, pos, box } = v;
      const d = v.minD = gap(p.x - pos.x, box.min.x, box.max.x) ** 2 + gap(p.y - pos.y, box.min.y, box.max.y) ** 2 +
        gap(p.z - pos.z, box.min.z, box.max.z) ** 2;
      group.visible = d < this.fogRange.value ** 2;
    }
    this.fixtures.sample(this.chunks, p);
  }

  updateTimbers() {
    if (!this.timbersDirty) return;
    this.timbersDirty = false;
    if (this.timberBatch) {
      this.timberBatch.removeFromParent();
      this.timberBatch.geometry.dispose();
      this.timberBatch.dispose();
    }
    this.timberBatch = makeTimberInstances(collectDistrictTimbers(this.chunks), this.mid);
    if (this.timberBatch) {
      this.trackInstances(this.timberBatch);
      this.city.add(this.timberBatch);
    }
  }

  light(p) {
    const lamps = this.lights;
    lamps.update(p, this.chunks, this.fixtures, this.cy * BAND_HEIGHT);
    if (this.lampVersion === lamps.version) return;
    this.lampVersion = lamps.version;
    const data = new T.InterleavedBuffer(lamps.data, 4);
    this.lampGeometry.dispose();
    this.lampGeometry.setAttribute('position', new T.InterleavedBufferAttribute(data,3,0));
    this.lampGeometry.setAttribute('radius', new T.InterleavedBufferAttribute(data,1,3));
    this.lampGeometry.setDrawRange(0,lamps.count ?? 0);
    this.lampPoints.visible = Boolean(lamps.count);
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
    clearTimeout(this.idleDust);
    const wasAnimating = this.animating;
    if (!this.dirty && !wasAnimating) return false;
    if (moving) this.adapt(dt);
    const resized = this.syncBuffer();
    if (resized === null) { this.dirty = false; return false; }
    const p = this.camera.position;
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (this.clock) this.clock.value = now * .001;
    const timed = this.measureGpu && this.timing?.begin(now);
    this.renderer.info?.reset();
    this.instancesDrawn = 0;
    this.sdf?.upload([this.cx,this.cy,this.cz]);
    const giBusy=this.radiance?.update(p,this.cx,this.cy,this.cz);
    const vistaBusy=this.vista?.update(dt,this.camera,this.fogRange.value);
    if(this.occlusion) {
      this.occlusion.update(this.camera);
      this.vista.softwareStats=this.occlusion.stats;
    }
    const batchBusy = this.structures?.advance([this.cx,this.cy,this.cz]);
    this.updateTimbers();
    const resample = this.localDirty || resized || this.sampleCamera.distanceToSquared(p) > .0225;
    if (resample) this.sample(p);
    const fixtureBusy=this.fixtures.update(dt,resample);
    this.animating=!!(fixtureBusy||giBusy||vistaBusy||batchBusy);
    if (resample || fixtureBusy || this.lastFixtureBusy) this.lights.invalidate();
    this.lastFixtureBusy = fixtureBusy;
    this.light(p);
    this.dust?.update(this.lastDust ? Math.min(.25,(now-this.lastDust)*.001) : dt,this.canvas.height,this.cx*WIDTH,this.cy*BAND_HEIGHT,this.cz*WIDTH);
    this.lastDust=now;
    if(this.post) this.post.render(this.renderer,this.scene,this.camera); else this.renderer.render(this.scene,this.camera);
    this.timing?.end(timed);
    const info = this.renderer.info;
    if (info) this.stats = { ...info.render, ...info.memory, instances: this.instancesDrawn, lights: this.lights.count ?? 0 };
    this.frameNumber++;
    this.dirty = false;
    if(!this.animating && this.onWake && !this.dust?.reduced?.matches) {
      // The app owns visibility/session gating. One wake, never an independent
      // RAF or repeating timer, so a hidden/paused page cannot accumulate work.
      this.idleDust=setTimeout(()=>{ this.dirty=true; this.onWake(); },this.coarse ? 120 : 85);
    }
    return this.animating;
  }

  dispose() {
    clearTimeout(this.idleDust);
    for (const chunk of this.chunks) this.drop(chunk);
    this.fixtures.dispose();
    this.surface.dispose();
    this.near.dispose();
    this.mid.dispose();
    this.far.dispose();
    this.fixtureMaterial.dispose();
    this.glow.dispose();
    this.structures.dispose();
    this.updateTimbers();
    this.lampGeometry.dispose();
    this.lights.dispose(); this.post.dispose(); this.dust.dispose(); this.occlusion?.dispose(); this.vista.dispose();
    this.radiance.dispose();
    this.sdf.dispose();
    this.sky.material.dispose();
    this.sky.geometry.dispose();
    this.timing?.dispose();
    this.renderer.dispose();
  }
}
