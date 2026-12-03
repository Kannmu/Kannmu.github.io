import { compileRaster, compilePrimer, MULTI, Raster } from './gpu-raster.js';
import { makeAtlas } from './gpu-raster-atlas.js';
import { KIT_MODULES } from './kit-catalog.js';
import { loadKitAtlas, loadKitSDF, loadKitBVH } from './kit-assets.js';

const tiers = [1, 0.92, 0.84, 0.76, 0.65, 0.55];
export function resolutionCap(w, h, dpr, coarse, limit = 8192) {
  if (coarse) return Math.min(dpr, 1.5, Math.min(1280, limit) / Math.max(w, h));
  return Math.min(dpr, 3, Math.min(2560, limit) / Math.max(w, h), Math.min(1440, limit) / Math.min(w, h));
}
export function resolutionScale(cap, tier) {
  return cap * tiers[tier];
}
export function playerNearPlane(fov, aspect) {
  const t = Math.tan((fov * Math.PI) / 360);
  return 0.128 / Math.sqrt(1 + t * t * (1 + aspect * aspect));
}
export class FrameQuality {
  tier = 0;
  reset() {
    this.previous = this.samples = this.total = 0;
  }
  observe(now, active) {
    const dt = now - this.previous;
    if (!active || !(dt > 0 && dt < 250)) this.reset();
    const had = this.previous > 0;
    this.previous = active ? now : 0;
    if (!had) return false;
    this.total += Math.min(dt, 90);
    if (++this.samples < 18 || this.total < 620) return false;
    const mean = this.total / this.samples,
      old = this.tier;
    if (mean > 22 && this.tier < tiers.length - 1) this.tier++;
    else if (mean < 18 && this.total >= 1800 && this.tier) this.tier--;
    if (this.tier !== old || this.total >= 1800) this.samples = this.total = 0;
    return this.tier !== old;
  }
}

export async function prepareCityView(earlyDevice) {
  if (!navigator.gpu) throw Error('WebGPU unavailable');
  const format = navigator.gpu.getPreferredCanvasFormat();
  let device;
  const compile = async () => {
    if (earlyDevice) device = await earlyDevice;
    else {
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (!adapter) throw Error('No WebGPU adapter');
      device = await adapter.requestDevice({ requiredFeatures: [MULTI, 'shader-f16', 'texture-formats-tier1'].filter(feature => adapter.features.has(feature)) });
    }
    return compilePrimer(device, format);
  };
  // Neither the network nor the shader compiler waits for the other. On an
  // error wait for device acquisition too, so no late device is leaked.
  const [pipeline, preview] = await Promise.allSettled([compile(), loadKitAtlas(true)]);
  try {
    if (pipeline.status === 'rejected') throw pipeline.reason;
    if (preview.status === 'rejected') throw preview.reason;
    return { device, format, pipes: pipeline.value, atlas: makeAtlas(device, preview.value, KIT_MODULES) };
  } catch (error) {
    device?.destroy();
    throw error;
  }
}

export class CityView {
  static async create(canvas, coarse, prepared = prepareCityView()) {
    const state = await prepared;
    try {
      return new CityView(canvas, coarse, state);
    } catch (error) {
      state.device.destroy();
      throw error;
    }
  }
  constructor(canvas, coarse, { device, format, pipes, atlas }) {
    this.canvas = canvas;
    this.context = canvas.getContext('webgpu');
    if (!this.context) throw Error('WebGPU canvas unavailable');
    this.device = device;
    this.format = format;
    this.context.configure({ device, format, alphaMode: 'opaque' });
    this.raster = new Raster(device, pipes, atlas);
    this.resident = new Map();
    this.coarse = coarse;
    this.quality = new FrameQuality();
    this.renderStats = {
      calls: 0,
      triangles: 0,
      submittedTriangles: 0,
      apiCalls: 0,
      activeDraws: 0,
      visibleInstances: 0,
      frustumCulled: 0,
      occlusionCulled: 0,
      backfaceCulled: 0,
      lod0: 0,
      lod1: 0,
      lod2: 0,
      width: 0,
      height: 0,
    };
    this.lightFrames = 0;
    this.lodScale = 1;
    this.warmup = 0;
    this.inspection = false;
    this.sky = 15;
    this.fogFar = this.vistaTarget = coarse ? 28 : 32;
    this.pose({ x: 0, y: 0, z: 0, pitch: 0, yaw: 0 });
    this.resize();
    this.uncaptured = (e) => {
      if (!this.dead) {
        console.error('Strata Courts WebGPU:', e.error);
        this.onError?.(e.error);
      }
    };
    device.addEventListener('uncapturederror', this.uncaptured);
    device.lost.then(() => {
      this.lost = this.raster.lost = true;
      this.dirty = false;
    });
  }
  refresh() {
    this.dirty = true;
    this.warmup = this.inspection ? 0 : (this.light?.activeFrames ?? 0);
  }
  pose({ x, y, z, pitch, yaw }) {
    if (
      this.position?.[0] === x &&
      this.position[1] === y &&
      this.position[2] === z &&
      yaw === this.yaw &&
      pitch === this.pitch
    )
      return;
    this.position = [x, y, z];
    this.yaw = yaw;
    this.pitch = pitch;
    this.origin = this.position.map((v) => Math.floor(v / 32) * 32);
    [this.cx, this.cy, this.cz] = this.origin.map((v) => v / 32);
    this.poseChanged = true;
    this.refresh();
  }
  ripple(x, y, z, time) {
    this.raster.addRipple(x, y, z, time);
    this.dirty = true;
  }
  setInspection(enabled) {
    if (this.inspection !== Boolean(enabled)) {
      this.inspection = Boolean(enabled);
      this.refresh();
    }
  }
  setEnvironment({ sky = this.sky } = {}) {
    if (this.sky !== sky) {
      this.sky = Math.min(15, Math.max(0, sky));
      this.refresh();
    }
  }
  setVista(value) {
    const far = Number.isFinite(value) ? Math.max(5, Math.min(360, value)) : 128;
    if (this.vistaTarget !== far) {
      this.vistaStart = this.fogFar;
      this.vistaPhase = 0;
      this.vistaTarget = far;
      this.dirty = true;
    }
  }
  install(chunk) {
    const key = `${chunk.cx},${chunk.cy ?? 0},${chunk.cz}`;
    const old = this.resident.get(key);
    if (old && old !== chunk) this.raster.drop(old);
    this.raster.install(chunk);
    this.resident.set(key, chunk);
    this.light?.install(chunk);
    // Collision upgrades can copy the CPU chunk object without replacing its GPU record.
    chunk.mesh = { key };
    if (!chunk.skyline) this.dirty = true;
  }
  drop(chunk) {
    const handle = chunk.mesh,
      owner = this.resident.get(handle?.key);
    if (owner && owner.mesh === handle) {
      this.raster.drop(owner);
      this.resident.delete(handle.key);
      this.light?.drop(owner.cx, owner.cy ?? 0, owner.cz);
      owner.mesh = null;
      if (!owner.skyline) this.dirty = true;
    }
    chunk.mesh = null;
  }
  resize() {
    this.layoutDirty = this.dirty = true;
  }
  restore() {
    this.quality.reset();
    this.resize();
    this.refresh();
  }
  syncBuffer() {
    if (this.layoutDirty) {
      const w = this.canvas.clientWidth,
        h = this.canvas.clientHeight;
      if (!w || !h) return null;
      this.layoutDirty = false;
      this.width = w;
      this.height = h;
      this.cap = resolutionCap(
        w,
        h,
        globalThis.devicePixelRatio || 1,
        this.coarse,
        this.device.limits.maxTextureDimension2D
      );
    }
    this.scale = resolutionScale(this.cap, this.quality.tier);
    const w = Math.max(1, Math.floor(this.width * this.scale)),
      h = Math.max(1, Math.floor(this.height * this.scale));
    if (this.raster.width === w && this.raster.height === h) return false;
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    this.raster.resize(w, h);
    this.lodScale = Math.max(this.lodScale, this.coarse ? 3 : 1.5, Math.sqrt(h / 720));
    this.light?.resize(w, h);
    Object.assign(this.renderStats, { width: w, height: h });
    return true;
  }
  frame(now) {
    const { position, origin, yaw, pitch } = this;
    const dt = Math.max(0, Math.min(100, now - (this.frameTime ?? now - 16)));
    this.frameTime = now;
    if (this.fogFar !== this.vistaTarget) {
      const phase = this.vistaPhase = Math.min(1, this.vistaPhase + Math.max(dt / 420, this.coarse ? 1 / 16 : 0));
      const blend = phase * phase * (3 - 2 * phase);
      this.fogFar = phase === 1 ? this.vistaTarget : this.vistaStart + (this.vistaTarget - this.vistaStart) * blend;
    }
    const cp = Math.cos(pitch),
      sp = Math.sin(pitch),
      cy = Math.cos(yaw),
      sy = Math.sin(yaw);
    const aspect = this.raster.width / this.raster.height;
    const fov = Math.max(53, Math.min(82, (2 * Math.atan(0.76 / aspect) * 180) / Math.PI)),
      tanY = Math.tan((fov * Math.PI) / 360);
    return {
      position,
      origin,
      eye: position.map((v, i) => v - origin[i]),
      right: [cy, 0, -sy],
      up: [sy * sp, cp, cy * sp],
      forward: [-sy * cp, sp, -cy * cp],
      near: playerNearPlane(fov, aspect),
      far: Math.max(32, this.fogFar + 6),
      tanX: tanY * aspect,
      tanY,
      tanHalfFovY: tanY,
      fogFar: this.fogFar,
      lodScale: this.lodScale,
      sky: this.sky,
      coarse: this.coarse,
      time: now / 1000,
    };
  }
  refine() {
    this.started = true;
    const alive = () => !this.dead && !this.lost;
    const failed = (e) => {
      if (alive()) {
        console.error('Strata Courts deferred assets:', e);
        this.onError?.(e);
      }
    };
    const fullAtlas = loadKitAtlas(false);
    Promise.all([fullAtlas, compileRaster(this.device, this.format)])
      .then(([data, pipes]) => {
        if (!alive()) return;
        this.raster.setAtlas(makeAtlas(this.device, data, KIT_MODULES));
        this.raster.p = pipes;
        // Allocate the visibility target and depth pyramid at presentation size.
        this.raster.resize(this.canvas.width, this.canvas.height, true);
        this.fullDetail = true;
        this.refresh();
        this.onWake?.();
      })
      .catch(failed);
    const url = new URL(import.meta.url),
      file = url.pathname.endsWith('.min.js') ? 'gpu-light.min.js' : 'gpu-light.js';
    Promise.all([import(new URL(file + url.search, url)), loadKitSDF(), loadKitBVH()])
      .then(async ([{ createLighting }, sdf, bvh]) => {
        if (!alive()) return;
        const light = await createLighting({ device: this.device, format: this.format, coarse: this.coarse, sdf, bvh });
        if (!alive()) {
          light.destroy();
          return;
        }
        this.light = light;
        for (const chunk of this.raster.ids.keys()) light.install(chunk);
        light.resize(this.raster.width, this.raster.height);
        this.refresh();
        this.onWake?.();
      })
      .catch(failed);
  }
  draw(now, adapt = true) {
    if (!this.dirty || this.dead || this.lost) {
      this.quality.reset();
      return false;
    }
    const resized = this.syncBuffer();
    if (resized === null) {
      this.dirty = false;
      return false;
    }
    const frame = this.frame(now),
      r = this.raster,
      enc = this.device.createCommandEncoder({ label: 'Strata Courts world frame' });
    const target = this.context.getCurrentTexture().createView();
    const startup = !r.p.single;
    // The diagnostic backface shading and triangle wires are material data, not
    // lighting samples: display them directly without temporal filtering.
    let snapshot;
    if (startup) Object.assign(this.renderStats, r.prime(enc, target, frame, this.inspection));
    else {
      r.encode(enc, frame, this.inspection);
      const light = this.inspection ? null : this.light;
      if (light) {
        light.encode(enc, { ...r.views, target, camera: frame, time: frame.time });
        this.lightFrames++;
      } else r.preview(enc, target);
      snapshot = r.snapshot(
        enc,
        (stats) => {
          Object.assign(this.renderStats, stats);
          // Adjust projected error outside the five-metre near-detail guard.
          if (frame.lodScale !== this.lodScale || this.dead || this.lost) return;
          const ratio = Math.max(stats.triangles, stats.submittedTriangles) / (this.coarse ? 60000 : 180000);
          if (ratio > 1.18 || (ratio < 0.58 && this.lodScale > 1 && this.poseChanged)) {
            const next = Math.max(
              1,
              Math.min(64, this.lodScale * Math.max(0.85, Math.min(3, Math.sqrt(ratio))))
            );
            if (Math.abs(next - this.lodScale) > 0.04) {
              this.lodScale = next;
              this.dirty = true;
              this.onWake?.();
            }
          }
        },
        light?.drawCalls ?? 1,
        light?.triangles ?? 1
      );
    }
    this.device.queue.submit([enc.finish()]);
    snapshot?.();
    if (!this.started) {
      this.started = true;
      // Do not compete for the GPU process while the first real frame is
      // still in flight. Normal rendering is woken as soon as its assets land.
      this.device.queue
        .onSubmittedWorkDone()
        .then(() => {
          if (this.dead || this.lost) return;
          this.onFirstGPUFrame?.();
          // Leave this completion callback free of synchronous shader creation.
          // Let the browser present the starter frame before refining the city.
          const refine = () => { if (!this.dead && !this.lost) this.refine(); };
          if (globalThis.scheduler?.postTask) return scheduler.postTask(refine, { priority: 'background' });
          setTimeout(refine, 0);
        })
        .catch((error) => {
          if (!this.dead && !this.lost) this.onError?.(error);
        });
    }
    this.hasVisibleWater = false;
    for (const chunk of r.ids.keys()) {
      if (
        Math.abs(chunk.cx - this.cx) <= 1 &&
        Math.abs((chunk.cy ?? 0) - this.cy) <= 1 &&
        Math.abs(chunk.cz - this.cz) <= 1 &&
        r.costs.get(chunk)?.water
      ) {
        this.hasVisibleWater = true;
        break;
      }
    }
    this.dirty = this.quality.observe(now, adapt && this.poseChanged && !resized);
    this.dirty ||= this.fogFar !== this.vistaTarget || (!startup && !r.exact);
    this.poseChanged = false;
    if (this.light?.converged) this.warmup = 0;
    if (this.warmup > 0) {
      this.warmup--;
      this.dirty ||= this.warmup > 0;
    }
    return true;
  }
  dispose() {
    if (this.dead) return;
    this.dead = true;
    this.device.removeEventListener('uncapturederror', this.uncaptured);
    this.light?.destroy();
    this.raster.destroy();
    this.resident.clear();
    this.context.unconfigure();
    this.device.destroy();
  }
}
