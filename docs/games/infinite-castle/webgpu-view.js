import * as T from '../../assets/vendor/three/three.module.js';
import { BAND_HEIGHT, WIDTH, bandAt } from '../foldlight/grid.js';
import { CastleLights } from './cluster-lights.js';
import { PalaceFixtures, unpackFixtures } from './fixtures.js';
import { CastleVista } from './vista-view.js';
import { CastleDDGI } from './ddgi.js';
import { GPUVoxels } from './webgpu-voxels.js';
import { bind, Forest, gpuBuffer } from './webgpu-resources.js';
import { geometryWGSL, lightWGSL, reflectionWGSL } from './webgpu-shading.js';
import { postWGSL, effectsWGSL } from './webgpu-post.js';

const G = 'rgba16float',
  identity = new T.Matrix4(),
  quality = [1, 0.86, 0.71, 0.58];
const matrixLayout = {
  arrayStride: 64,
  stepMode: 'instance',
  attributes: [0, 1, 2, 3].map((i) => ({ shaderLocation: i, offset: i * 16, format: 'float32x4' })),
};
const styleLayout = {
  arrayStride: 12,
  stepMode: 'instance',
  attributes: [{ shaderLocation: 4, offset: 0, format: 'float32x3' }],
};
const clamp = (v, l, h) => Math.max(l, Math.min(v, h));
function passPipeline(d, label, code, v, f, targets, options = {}) {
  const module = d.createShaderModule({ label, code });
  return d.createRenderPipelineAsync({
    label,
    layout: 'auto',
    vertex: { module, entryPoint: v, buffers: options.buffers ?? [] },
    fragment: { module, entryPoint: f, targets },
    primitive: { topology: 'triangle-list', cullMode: options.cull ?? 'none' },
    depthStencil: options.depthStencil,
    multisample: { count: options.samples ?? 1 },
  });
}

// Do not lock the actual canvas to WebGPU until all shaders and resources are usable.
export async function createWebGPUView(canvas, coarse = false, onWake, onError) {
  if (!globalThis.isSecureContext || !navigator.gpu) throw Error('WebGPU unavailable');
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) throw Error('No WebGPU adapter');
  const device = await adapter.requestDevice({
    label: 'Infinite Castle graphics and compute',
    requiredLimits: {
      maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize,
      maxBufferSize: adapter.limits.maxBufferSize,
    },
  });
  try {
    const format = navigator.gpu.getPreferredCanvasFormat();
    const target = [{ format: G }],
      v = 'screenVertex';
    const [geometry, light, reflection, particles, down, up, resolve, ddgi, voxels] = await Promise.all([
      passPipeline(
        device,
        'Palace surfaces, four samples',
        geometryWGSL,
        'geometry',
        'surface',
        [...target, ...target, ...target],
        {
          samples: 4,
          buffers: [matrixLayout, styleLayout],
          cull: 'none',
          depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' },
        }
      ),
      passPipeline(device, 'Clustered lighting and live probe atlas', lightWGSL, v, 'illuminate', target, {
        samples: 4,
      }),
      passPipeline(device, 'Screen and BVH reflections', reflectionWGSL, v, 'reflectScene', target),
      passPipeline(device, 'Dust and paper lamp halos', effectsWGSL, 'particle', 'glow', [
        {
          format: G,
          blend: { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } },
        },
      ]),
      passPipeline(device, 'Bloom reduction', postWGSL, v, 'down', target),
      passPipeline(device, 'Bloom reconstruction', postWGSL, v, 'up', target),
      passPipeline(device, 'AgX display transform', postWGSL, v, 'resolve', [{ format }]),
      CastleDDGI.create(device),
      GPUVoxels.create(device),
    ]);
    const view = new WebGPUView(canvas, coarse, onWake, device, {
      format,
      geometry,
      light,
      reflection,
      particles,
      down,
      up,
      resolve,
      ddgi,
      voxels,
    });
    const context = canvas.getContext('webgpu');
    if (!context) throw Error('No WebGPU canvas context');
    context.configure({ device, format, alphaMode: 'opaque' });
    view.context = context;
    device.lost.then((info) => {
      if (!view.disposed) {
        view.error = Error(info.message || 'WebGPU device lost');
        onError?.(view.error);
        onWake?.();
      }
    });
    device.addEventListener('uncapturederror', (event) => {
      if (!view.disposed) {
        view.error = event.error;
        console.error('Infinite Castle GPU:', event.error.message);
        onError?.(event.error);
        onWake?.();
      }
    });
    return view;
  } catch (error) {
    device.destroy();
    throw error;
  }
}

const packedTemplates = new WeakMap();
function threePacket(geometry, unit = false) {
  const a = geometry.attributes;
  const p = a.position.array;
  const cached = packedTemplates.get(p);
  if (cached && cached.unit === unit) return cached;
  if (!a.normal) geometry.computeVertexNormals();
  const packet = {
    unit,
    position: p instanceof Int16Array ? p : Int16Array.from(p, (x) => Math.round(x * (unit ? 250 : 1))),
    normal:
      a.normal.array instanceof Int8Array
        ? a.normal.array
        : Int8Array.from(a.normal.array, (x) => Math.round(127 * x)),
    palette: a.palette?.array ?? new Uint8Array(a.position.count),
    index: geometry.index.array,
    unitPosition: a.unitPosition ? Int16Array.from(a.unitPosition.array, (x) => Math.round(x * 250)) : null,
  };
  packedTemplates.set(p, packet);
  return packet;
}
class Mesh {
  constructor(view, p, kind, count = 1) {
    this.view = view;
    this.device = view.device;
    const d = this.device,
      U = GPUBufferUsage;
    let shared = view.buffers.get(p);
    if (!shared || !shared.refs) {
      const attributes = [p.position, p.normal, p.palette].map((a, i) =>
        gpuBuffer(d, 'packed geometry stream ' + i, a, U.STORAGE)
      );
      shared = {
        refs: 0,
        attributes,
        index: gpuBuffer(d, 'draw indices', p.index, U.INDEX),
        unit: p.unitPosition ? gpuBuffer(d, 'primitive coordinates', p.unitPosition, U.STORAGE) : null,
      };
      view.buffers.set(p, shared);
    }
    this.shared = shared;
    shared.refs++;
    this.index = shared.index;
    this.count = p.index.length;
    this.format = p.index instanceof Uint32Array ? 'uint32' : 'uint16';
    this.params = gpuBuffer(d, 'object transform and coverage', 32, U.UNIFORM);
    this.group = bind(d, view.geometry, 1, ...shared.attributes, this.params, shared.unit ?? shared.attributes[0]);
    this.kind = kind;
    this.matrix = gpuBuffer(d, 'instance transforms', count * 64, U.VERTEX);
    this.style = gpuBuffer(d, 'instance palette and fade', count * 12, U.VERTEX);
    this.styles = new Float32Array(count * 3);
    this.instances = 1;
    d.queue.writeBuffer(this.matrix, 0, new Float32Array(identity.elements));
    this.setObject();
  }
  setObject(x = 0, y = 0, z = 0, min = 0, max = 1) {
    const prev = this.object;
    if (prev && prev[0] === x && prev[1] === y && prev[2] === z && prev[4] === min && prev[5] === max) return;
    const f = (this.object = new Float32Array([x, y, z, 0, min, max, 1, 0]));
    new Uint32Array(f.buffer)[3] = this.kind;
    this.device.queue.writeBuffer(this.params, 0, f);
  }
  fromThree(mesh, style) {
    this.instances = mesh.count;
    if (!this.instances) return;
    if (mesh.instanceMatrix.version !== this.matrixVersion) {
      this.device.queue.writeBuffer(this.matrix, 0, mesh.instanceMatrix.array, 0, mesh.count * 16);
      this.matrixVersion = mesh.instanceMatrix.version;
    }
    if (style.version !== this.styleVersion) {
      let values = style.array;
      if (style.itemSize === 1) {
        for (let i = 0; i < mesh.count; i++) this.styles[i * 3] = values[i];
        values = this.styles;
      }
      this.device.queue.writeBuffer(this.style, 0, values, 0, mesh.count * 3);
      this.styleVersion = style.version;
    }
  }
  draw(pass) {
    if (!this.instances || !this.count) return;
    pass.setBindGroup(1, this.group);
    pass.setIndexBuffer(this.index, this.format);
    pass.setVertexBuffer(0, this.matrix);
    pass.setVertexBuffer(1, this.style);
    pass.drawIndexed(this.count, this.instances);
  }
  dispose() {
    if (!this.shared) return;
    const s = this.shared;
    this.shared = null;
    if (!--s.refs) {
      for (const b of [...s.attributes, s.index, s.unit]) b?.destroy();
    }
    for (const b of [this.params, this.matrix, this.style]) b.destroy();
  }
}

class WebGPUView {
  constructor(canvas, coarse, onWake, device, resources) {
    Object.assign(this, { canvas, coarse, onWake, device }, resources);
    this.backend = 'webgpu';
    this.tier = 0;
    this.slow = 0;
    this.fast = 0;
    this.chunks = new Set();
    this.fades = new Set();
    this.cx = this.cy = this.cz = 0;
    this.camera = new T.PerspectiveCamera(52, 1, 0.1, 1608);
    this.camera.rotation.order = 'YXZ';
    this.camera.updateMatrixWorld();
    this.vp = new T.Matrix4();
    this.inv = new T.Matrix4();
    this.frustum = new T.Frustum();
    this.tmp = new T.Box3();
    this.clip = new T.Matrix4().set(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.scene = new T.Scene();
    this.fixtureMaterial = new T.MeshBasicMaterial();
    this.fixtures = new PalaceFixtures(this.scene, this.fixtureMaterial, coarse);
    this.vista = new CastleVista(this.scene, coarse);
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.buffers = new WeakMap();
    this.batches = new Map();
    const add = ({ mesh, style, kind }) => {
      this.batches.set(mesh, {
        mesh,
        style,
        kind,
        gpu: new Mesh(this, threePacket(mesh.geometry, kind >= 3), kind, mesh.instanceMatrix.count),
      });
    };
    for (const { mesh, response } of this.fixtures.batches) add({ mesh, style: response, kind: 1 });
    let initialKind = 3;
    for (const b of this.vista.batches) add({ ...b, kind: b.kind ?? initialKind++ });
    this.vista.onBatchAdded = add;
    this.vista.onBatchRemoved = ({ mesh }) => {
      this.batches.get(mesh)?.gpu.dispose();
      this.batches.delete(mesh);
    };
    this.unit = new T.BoxGeometry(1, 1, 1);
    this.unitPacket = threePacket(this.unit, true);
    this.forest = new Forest(device);
    this.cameraBuffer = gpuBuffer(device, 'camera and floating origin', 224, GPUBufferUsage.UNIFORM);
    this.resident = device.createTexture({label:'Installed playable districts',dimension:'3d',size:[16,16,16],format:'r8uint',usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING});
    this.cameraGroup = bind(device, this.geometry, 0, this.cameraBuffer,this.resident.createView());
    this.lights = new CastleLights({
      onUpdate: () => {
        this.dirty = true;
        this.onWake?.();
      },
      onFailure: (e) => {
        this.error = e;
        this.onWake?.();
      },
    });
    this.lampBytes = gpuBuffer(device, 'worker lamp table', 512 * 16, GPUBufferUsage.STORAGE);
    const grid = (label, format) =>
      device.createTexture({
        label,
        size: [32, 16, 32],
        dimension: '3d',
        format,
        usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING,
      });
    this.grid = grid('worker clustered light IDs', 'rgba16uint');
    this.gridView = this.grid.createView();
    this.edges = grid('shared lamp edges', 'rgba8uint');
    this.edgeView = this.edges.createView();
    this.linear = device.createSampler({ minFilter: 'linear', magFilter: 'linear' });
    this.targets = [];
    this.postBuffers = [];
    this.dirty = true;
    this.time = 0;
    this.frameNumber = 0;
    this.inFlight = 0;
    this.flightLimit = 2;
  }
  resize() {
    this.dirty = true;
    this.layoutDirty = true;
  }
  offset(chunk) {
    const v = chunk.view;
    v.pos.set((chunk.cx - this.cx) * WIDTH, ((chunk.cy ?? 0) - this.cy) * BAND_HEIGHT, (chunk.cz - this.cz) * WIDTH);
    this.coverage(v);
  }
  coverage(v) {
    for (const m of v.meshes) m.setObject(v.pos.x, v.pos.y, v.pos.z, v.min, v.max);
  }
  install(chunk, p, previous) {
    const old = previous?.view;
    const fade = old && old.minD >= 300 ** 2;
    if (old) {
      this.detach(previous);
      if (fade) this.fades.add({ old: previous, next: chunk, elapsed: 0 });
      else this.release(previous);
    }
    const meshes = [new Mesh(this, p, 0)];
    const timbers = p.timberInstances;
    if (timbers?.length) {
      const count = timbers.length / 7,
        m = new Mesh(this, this.unitPacket, 2, count),
        mat = new T.Matrix4(),
        transforms = new Float32Array(count * 16);
      for (let k = 0; k < count; k++) {
        const i = k * 7;
        mat
          .makeScale(timbers[i + 3], timbers[i + 4], timbers[i + 5])
          .setPosition(timbers[i], timbers[i + 1], timbers[i + 2])
          .toArray(transforms, k * 16);
        m.styles[k * 3] = timbers[i + 6];
      }
      m.instances = count;
      this.device.queue.writeBuffer(m.matrix, 0, transforms);
      this.device.queue.writeBuffer(m.style, 0, m.styles);
      meshes.push(m);
    }
    const bounds = p.bounds ?? [0, -10, 0, WIDTH, BAND_HEIGHT, WIDTH];
    chunk.view = {
      meshes,
      pos: new T.Vector3(),
      minD: Infinity,
      lamps: p.lamps ?? [],
      fixtures: unpackFixtures(p.fixtures),
      bounds,
      box: new T.Box3(new T.Vector3().fromArray(bounds), new T.Vector3().fromArray(bounds, 3)),
      min: 0,
      max: fade ? 0 : 1,
    };
    this.chunks.add(chunk);
    this.vista.setDistrict?.(chunk.cx,chunk.cy??0,chunk.cz,true);
    this.offset(chunk);
    this.voxels.install(chunk, p);
    this.forest.install(chunk, p.lightBVH);
    this.lights.invalidate();
    this.ddgi.refresh();
    this.localDirty = this.dirty = true;
  }
  installProxy(job) {
    this.vista.install(job);
    this.dirty = true;
  }
  dropProxy(key) {
    this.vista.drop(key);
    this.dirty = true;
  }
  detach(chunk) {
    this.chunks.delete(chunk);
    this.vista.setDistrict?.(chunk.cx,chunk.cy??0,chunk.cz,false);
    this.voxels.drop(chunk);
    this.forest.drop(chunk);
    this.lights.invalidate();
    for (const f of this.fades)
      if (f.next === chunk) {
        this.release(f.old);
        this.fades.delete(f);
      }
  }
  release(chunk) {
    chunk.view?.meshes.forEach((m) => m.dispose());
    delete chunk.view;
  }
  drop(chunk) {
    if (!chunk.view) return;
    this.detach(chunk);
    this.release(chunk);
    if (!this.chunks.size)
      this.ddgi.levels.forEach((l) => {
        l.base = null;
      });
    this.localDirty = this.dirty = true;
  }
  pose(x, y, z, yaw, pitch) {
    const cx = Math.floor(x / WIDTH),
      cy = bandAt(y),
      cz = Math.floor(z / WIDTH);
    if (cx !== this.cx || cy !== this.cy || cz !== this.cz) {
      Object.assign(this, { cx, cy, cz });
      for (const c of this.chunks) this.offset(c);
      for (const f of this.fades) this.offset(f.old);
      this.vista.anchor(cx, cy, cz);
      this.lights.invalidate();
      this.nextLights = 0;
      this.localDirty = true;
    }
    const p = this.camera.position;
    x -= cx * WIDTH;
    y -= cy * BAND_HEIGHT;
    z -= cz * WIDTH;
    if (p.x !== x || p.y !== y || p.z !== z || this.camera.rotation.y !== yaw || this.camera.rotation.x !== pitch) {
      p.set(x, y, z);
      this.camera.rotation.set(pitch, yaw, 0, 'YXZ');
      this.camera.updateMatrixWorld();
      this.localDirty = this.dirty = true;
    }
  }
  adapt(dt) {
    this.slow = dt > 0.032 ? this.slow + 1 : Math.max(0, this.slow - 2);
    this.fast = dt < 0.019 ? this.fast + 1 : Math.max(0, this.fast - 2);
    if (this.slow > 20 || this.fast > 150) {
      this.tier = clamp(this.tier + (this.slow > 20 ? 1 : -1), 0, 3);
      this.slow = this.fast = 0;
    }
  }
  target(label, w, h, samples = 1, format = G) {
    const t = this.device.createTexture({
      label,
      size: [w, h],
      sampleCount: samples,
      format,
      usage:
        GPUTextureUsage.RENDER_ATTACHMENT |
        GPUTextureUsage.TEXTURE_BINDING |
        (samples === 1 ? GPUTextureUsage.COPY_SRC : 0),
    });
    this.targets.push(t);
    return t.createView();
  }
  size() {
    const c = this.canvas,
      w = c.clientWidth,
      h = c.clientHeight;
    if (!w || !h) return false;
    const ratio =
      Math.min(
        devicePixelRatio || 1,
        this.coarse ? 1.15 : 1.5,
        Math.sqrt((this.coarse ? 920000 : 2550000) / (w * h))
      ) * quality[this.tier];
    const x = Math.max(1, Math.floor(w * ratio)),
      y = Math.max(1, Math.floor(h * ratio));
    if (this.width === x && this.height === y && !this.layoutDirty) return true;
    this.layoutDirty = false;
    this.width = c.width = x;
    this.height = c.height = y;
    this.camera.aspect = w / h;
    this.camera.fov = clamp((2 * Math.atan(0.75 / this.camera.aspect) * 180) / Math.PI, 51, 82);
    const tan = Math.tan((this.camera.fov * Math.PI) / 360);
    this.camera.near = Math.min(0.1, 0.17 / Math.hypot(1, tan, this.camera.aspect * tan));
    this.camera.updateProjectionMatrix();
    this.targets.forEach((t) => t.destroy());
    this.targets = [];
    this.postBuffers.forEach((b) => b.destroy());
    this.postBuffers = [];
    this.msaa = [0, 1, 2].map((i) => this.target('MSAA geometry ' + i, x, y, 4));
    this.gbuf = [0, 1, 2].map((i) => this.target('resolved material ' + i, x, y));
    this.depth = this.target('scene depth', x, y, 4, 'depth24plus');
    this.hdrSamples = this.target('4x HDR before resolve', x, y, 4);
    this.lit = this.target('diffuse lighting', x, y);
    this.reflected = this.target('reflection composition', x, y);
    let src = this.reflected;
    this.chain = [];
    let width = x,
      height = y;
    const levels = [];
    const add = (pipeline, input, extra, output, w, h, threshold = 0) => {
      const u = gpuBuffer(
        this.device,
        'post filter footprint',
        new Float32Array([1 / w, 1 / h, threshold, 0]),
        GPUBufferUsage.UNIFORM
      );
      this.postBuffers.push(u);
      const items = [input];
      if (extra) items.push([1, extra]);
      items.push([2, this.linear], [3, u]);
      this.chain.push({ pipeline, output, group: bind(this.device, pipeline, 0, ...items) });
    };
    for (let i = 0; i < 4; i++) {
      width = Math.max(1, Math.ceil(width / 2));
      height = Math.max(1, Math.ceil(height / 2));
      const output = this.target('bloom ' + i, width, height);
      levels.push({ output, width, height });
      add(this.down, src, null, output, width, height, i === 0 ? 1 : 0);
      src = output;
    }
    for (let i = 2; i >= 0; i--) {
      const l = levels[i],
        out = this.target('bloom up ' + i, l.width, l.height);
      add(this.up, src, l.output, out, l.width, l.height);
      src = out;
    }
    add(this.resolve, this.reflected, src, null, x, y);
    return true;
  }
  uploadClusters() {
    const l = this.lights;
    if (this.lastIds === l.ids) return;
    this.lastIds = l.ids;
    const q = this.device.queue;
    q.writeTexture({ texture: this.grid }, l.ids, { bytesPerRow: 256, rowsPerImage: 16 }, [32, 16, 32]);
    q.writeTexture({ texture: this.edges }, l.edgeBytes, { bytesPerRow: 128, rowsPerImage: 16 }, [32, 16, 32]);
    q.writeBuffer(this.lampBytes, 0, l.data);
    this.clusterInfo = [...l.origin.toArray(), l.count ?? 0];
  }
  draw(dt, moving) {
    if (this.error) throw this.error;
    if (this.disposed) return false;
    if (this.inFlight >= this.flightLimit) { this.deferredDraw = true; return true; }
    clearTimeout(this.idle);
    if (moving) this.adapt(dt);
    if (!this.size()) return false;
    const d = this.device,
      en = d.createCommandEncoder({ label: 'Castle frame' }),
      p = this.camera.position;
    const world = [this.cx * WIDTH, this.cy * BAND_HEIGHT, this.cz * WIDTH],
      eye = p.toArray();
    const camera = this.camera;
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.vp);
    this.vp.premultiply(this.clip);
    this.inv.copy(this.vp).invert();
    for (const c of this.chunks) {
      const v = c.view;
      this.tmp.copy(v.box).translate(v.pos);
      v.minD = this.tmp.distanceToPoint(p) ** 2;
    }
    const local = this.localDirty || !this.frameNumber;
    if (local) this.fixtures.sample(this.chunks, p);
    const fixtures = this.fixtures.update(dt, local);
    if (fixtures || this.lastFixtures) this.lights.invalidate();
    const vista = this.vista.update(dt, camera, 1600);
    if(this.vista.coverage && this.coverageVersion!==this.vista.coverageVersion){
      d.queue.writeTexture({texture:this.resident},this.vista.coverage,{bytesPerRow:16,rowsPerImage:16},[16,16,16]);
      this.coverageVersion=this.vista.coverageVersion;
    }
    for (const f of this.fades) {
      const t = Math.min(1, (f.elapsed += dt) / 0.3);
      f.old.view.min = f.next.view.max = t;
      this.coverage(f.old.view);
      this.coverage(f.next.view);
      if (t === 1) {
        this.release(f.old);
        this.fades.delete(f);
      }
    }
    this.forest.update(eye);
    const warming = this.ddgi.encode(en, this.forest, eye, world);
    this.voxels.encode(en, eye, world);
    const now = performance.now();
    if (!this.reduced.matches) this.time += Math.min(0.25, dt);
    if (local || fixtures || this.lastFixtures) this.needLights = true;
    if (this.needLights && (!this.nextLights || now >= this.nextLights)) {
      this.lights.update(p, this.chunks, this.fixtures, world[1]);
      this.nextLights = now + 95;
      this.needLights = false;
    }
    this.uploadClusters();
    this.lastFixtures = fixtures;
    const f = new Float32Array(56);
    f.set(this.vp.elements);
    f.set(this.inv.elements, 16);
    f.set([...eye, this.vista.time], 32);
    this.voxels.levels.forEach((v, i) => f.set([...v.origin, v.scale], 36 + i * 4));
    f.set(this.clusterInfo, 44);
    f.set([this.width, this.height, this.time, 0], 48);
    f.set(
      world.map((x) => x % 24),
      52
    );
    f[55] = world[1];
    d.queue.writeBuffer(this.cameraBuffer, 0, f);
    const geom = en.beginRenderPass({
      label: '4x MSAA structure, fixtures and vistas',
      colorAttachments: this.msaa.map((view, i) => ({
        view,
        resolveTarget: this.gbuf[i],
        loadOp: 'clear',
        storeOp: 'store',
        clearValue: [0, 0, 0, 0],
      })),
      depthStencilAttachment: {
        view: this.depth,
        depthClearValue: 1,
        depthLoadOp: 'clear',
        depthStoreOp: 'discard',
      },
    });
    geom.setPipeline(this.geometry);
    geom.setBindGroup(0, this.cameraGroup);
    const drawChunk = (c) => {
      const v = c.view;
      if (this.frustum.intersectsBox(this.tmp.copy(v.box).translate(v.pos))) v.meshes.forEach((m) => m.draw(geom));
    };
    this.chunks.forEach(drawChunk);
    for (const f of this.fades) drawChunk(f.old);
    for (const b of this.batches.values()) {
      if (!b.mesh.visible || !b.mesh.count) continue;
      if (b.kind >= 3) {
        const p = b.mesh.position;
        b.gpu.setObject(p.x, p.y, p.z);
      }
      b.gpu.fromThree(b.mesh, b.style);
      b.gpu.draw(geom);
    }
    geom.end();
    const blit = (pipe, groups, target, resolveTarget) => {
      const pass = en.beginRenderPass({
        label: pipe.label,
        colorAttachments: [
          {
            view: target,
            resolveTarget,
            loadOp: 'clear',
            storeOp: resolveTarget ? 'discard' : 'store',
            clearValue: [0, 0, 0, 1],
          },
        ],
      });
      pass.setPipeline(pipe);
      groups.forEach((g, i) => pass.setBindGroup(i, g));
      pass.draw(3);
      pass.end();
    };
    const probes = this.ddgi,
      forest = this.forest;
    blit(
      this.light,
      [
        bind(d, this.light, 0, [3, probes.params], [4, probes.atlas]),
        bind(
          d,
          this.light,
          1,
          this.cameraBuffer,
          [2, this.gbuf[1]],
          [4, this.gridView],
          [5, this.lampBytes],
          [6, this.voxels.levels[0].view],
          [7, this.voxels.levels[1].view],
          [8, this.linear],
          [9, this.edgeView],
          ...this.msaa.map((v, i) => [10 + i, v])
        ),
      ],
      this.hdrSamples,
      this.lit
    );
    blit(
      this.reflection,
      [
        bind(d, this.reflection, 0, forest.nodes, forest.tris, forest.desc, probes.params, probes.atlas),
        bind(d, this.reflection, 1, this.cameraBuffer, ...this.gbuf, this.lit),
      ],
      this.reflected
    );
    const particles = en.beginRenderPass({
      label: 'depth tested lights and dust',
      colorAttachments: [{ view: this.reflected, loadOp: 'load', storeOp: 'store' }],
    });
    particles.setPipeline(this.particles);
    particles.setBindGroup(
      0,
      bind(d, this.particles, 0, this.cameraBuffer, this.lampBytes, this.gridView, this.gbuf[1])
    );
    particles.draw(6, this.clusterInfo[3] + 1500);
    particles.end();
    for (const pass of this.chain)
      blit(pass.pipeline, [pass.group], pass.output ?? this.context.getCurrentTexture().createView());
    d.queue.submit([en.finish()]);
    const submittedAt=performance.now();this.inFlight++;
    // Keep a second frame available for normal CPU/GPU overlap. If the device
    // falls behind, coalesce poses instead of queuing stale camera transforms.
    d.queue.onSubmittedWorkDone().then(()=>{
      this.inFlight--;const elapsed=performance.now()-submittedAt;
      if(elapsed>55)this.flightLimit=1;else if(elapsed<25)this.flightLimit=2;
      if(this.deferredDraw&&!this.disposed){this.deferredDraw=false;this.onWake?.();}
    },()=>{this.inFlight--;});
    this.dirty = this.localDirty = false;
    this.frameNumber++;
    const animating = !!(warming || fixtures || vista || this.fades.size || this.needLights || this.lights.pending);
    if (!animating && !this.reduced.matches && this.onWake)
      this.idle = setTimeout(
        () => {
          this.dirty = true;
          this.onWake();
        },
        this.coarse ? 120 : 85
      );
    return animating;
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    clearTimeout(this.idle);
    for (const c of this.chunks) this.drop(c);
    for (const f of this.fades) this.release(f.old);
    this.fades.clear();
    this.batches.forEach((b) => b.gpu.dispose());
    this.fixtures.dispose();
    this.vista.dispose();
    this.fixtureMaterial.dispose();
    this.lights.dispose();
    this.unit.dispose();
    this.ddgi.dispose();
    this.voxels.dispose();
    this.forest.dispose();
    this.resident.destroy();
    for (const t of [...this.targets, ...this.postBuffers, this.cameraBuffer, this.lampBytes, this.grid, this.edges])
      t.destroy();
    this.context?.unconfigure();
    this.device.destroy();
  }
}
