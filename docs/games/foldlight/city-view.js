import {
  Box3, BufferGeometry, Color, DirectionalLight, Float32BufferAttribute,
  Fog, Group, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial,
  MeshDepthMaterial, PerspectiveCamera, PCFShadowMap, Scene, Sphere, SRGBColorSpace,
  ACESFilmicToneMapping, Vector3, Vector4, WebGLRenderer,
} from '../../assets/vendor/three/three.module.js';
import { BAND_HEIGHT, VISTA_FAR, WIDTH, bandAt } from './grid.js';
import { cityMaterial, skyMaterial } from './city-material.js';
import { KitInstances, createCityAttributes, setCityAttributes } from './kit-instances.js';
import { POSITION_SCALE } from './kit-mesh.js';

const pitchFov = (width, height) => Math.max(53, Math.min(82, 2 * Math.atan(.76 * height / width) * 180 / Math.PI));
const axisGap = (v, min, max) => Math.max(min - v, 0, v - max);
const qualityTiers = [1, .92, .84, .76];
const visibilityStep = 2.4;
// Visibility is sampled less often than pose. Leave room for diagonal motion
// so no surface is culled before it is completely in haze.
const hazeGuard = Math.sqrt(3) * visibilityStep + .1;
const undergroundFogFar = 76;
const stonePhase = v => v % 256;

export function resolutionCap(w, h, dpr, coarse, limit) {
  const pixels = coarse ? 3_145_728 : 8_294_400;
  return Math.min(dpr, 3, limit / Math.max(w, h), Math.sqrt(pixels / (w * h)));
}

export function resolutionScale(cap, tier) {
  // When the device budget allows it, never upscale the CSS viewport.
  return Math.max(Math.min(1, cap), cap * qualityTiers[tier]);
}

export class FrameQuality {
  tier = 0;
  reset() { this.previous = this.samples = this.total = 0; }

  observe(now, active) {
    const elapsed = now - this.previous;
    if (!active || !(elapsed > 0 && elapsed < 250)) this.reset();
    const hadPrevious = this.previous > 0;
    this.previous = active ? now : 0;
    if (!hadPrevious) return false;
    this.total += Math.min(elapsed, 90);
    if (++this.samples < 18 || this.total < 620) return false;
    const mean = this.total / this.samples, before = this.tier;
    if (mean > 36 && this.tier < qualityTiers.length - 1) this.tier++;
    else if (mean < 20 && this.total >= 1800 && this.tier) this.tier--;
    if (before !== this.tier || this.total >= 1800) this.samples = this.total = 0;
    return before !== this.tier;
  }
}

export function withinHaze(box, origin, eye, range) {
  const x = axisGap(eye.x - origin.x, box.min.x, box.max.x);
  const y = axisGap(eye.y - origin.y, box.min.y, box.max.y);
  const z = axisGap(eye.z - origin.z, box.min.z, box.max.z);
  return x * x + y * y + z * z <= range * range;
}

function decodePackedPositions(material) {
  const compile = material.onBeforeCompile;
  const cacheKey = material.customProgramCacheKey();
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    // Decode before projection in the color and shadow passes; bounds stay in meters.
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>\n\ttransformed /= ${POSITION_SCALE.toFixed(1)};`);
  };
  material.customProgramCacheKey = () => `${cacheKey}:packed`;
  return material;
}

function invalidateShadow(view, part) {
  const { shadowMap } = view.renderer, shadow = view.sun?.shadow;
  if (!part.castShadow || shadowMap.needsUpdate) return;
  if (!shadow?.map || shadow.getFrustum().intersectsBox(part.userData.worldBounds)) shadowMap.needsUpdate = true;
}

function intersectsPart(frustum) {
  const { inHaze, shadowFrustum, worldBounds } = this.userData;
  // Three passes the light's frustum to the same hook as the camera. Haze
  // never excludes a caster, even when it is offscreen or behind the player.
  return (inHaze || frustum === shadowFrustum) && frustum.intersectsBox(worldBounds);
}

function recordShadowDraws(renderer, mesh) {
  // Three r186 resets these counters before shadow rendering. At this hook
  // they include this shadow submission but none of the color pass yet.
  const info = renderer.info.render, stats = mesh.userData.renderStats;
  stats.shadowCalls = info.calls;
  stats.shadowTriangles = info.triangles;
}

const makeBounds = (b, i = 0) => new Box3(new Vector3(b[i], b[i + 1], b[i + 2]),
  new Vector3(b[i + 3], b[i + 4], b[i + 5]));
const renderParts = root => root.foldlightParts;

// Keep the near-plane corners inside the player's collision envelope even on
// ultrawide displays. A wide near plane can otherwise section a wall in view.
export function playerNearPlane(fov, aspect) {
  const tangent = Math.tan(fov * Math.PI / 360);
  return .128 / Math.sqrt(1 + tangent * tangent * (1 + aspect * aspect));
}

export class CityView {
  constructor(canvas, coarse) {
    this.canvas = canvas;
    const attributes = { antialias: !coarse, alpha: false, powerPreference: 'high-performance' };
    const context = canvas.getContext('webgl2', attributes);
    if (!context) throw new Error('WebGL 2 unavailable');
    this.renderer = new WebGLRenderer({ ...attributes, canvas, context,
      reversedDepthBuffer: Boolean(context.getExtension('EXT_clip_control')) });
    const r = this.renderer;
    r.outputColorSpace = SRGBColorSpace;
    r.toneMapping = ACESFilmicToneMapping;
    r.toneMappingExposure = 1.04;
    r.shadowMap.enabled = true;
    r.shadowMap.type = PCFShadowMap;
    r.shadowMap.autoUpdate = false;

    this.scene = new Scene();
    this.daylight = new Color(0xd6e0e8);
    this.deepFog = new Color(0x454c54);
    this.scene.background = this.daylight.clone();
    this.scene.fog = new Fog(this.daylight, coarse ? 61 : 74, coarse ? 146 : 176);
    this.dayNear = this.scene.fog.near;
    this.dayFar = this.scene.fog.far;
    this.maxDayFar = coarse ? VISTA_FAR.coarse : VISTA_FAR.desktop;
    this.camera = new PerspectiveCamera(55, 1, .12, this.maxDayFar + 8);
    this.camera.rotation.order = 'YXZ';
    this.city = new Group();
    this.scene.add(this.city);

    const reach = coarse ? 43 : 56;
    this.lighting = { origin: { value: new Vector4() }, time: { value: 0 }, shadowRange: { value: reach - 11 } };
    this.material = cityMaterial(this.lighting);
    this.ornamentMaterial = cityMaterial(this.lighting, false, true);
    this.instances = new KitInstances();
    this.environmentSky = 15;
    this.hasVisibleWater = false;
    this.hemisphere = new HemisphereLight(0xebf3ff, 0xbcbbb4, 1.06);
    this.scene.add(this.hemisphere);
    this.direction = new Vector3(.61, .71, .35).normalize();
    this.sun = new DirectionalLight(0xfffaf3, 2.77);
    this.sun.castShadow = true;
    const shadow = this.sun.shadow;
    shadow.mapSize.setScalar(coarse ? 1024 : 2048);
    Object.assign(shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 2, far: 184 });
    shadow.camera.updateProjectionMatrix();
    shadow.normalBias = .006;
    shadow.bias = -.000065;
    this.scene.add(this.sun, this.sun.target);
    const sky = new BufferGeometry();
    sky.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.sky = new Mesh(sky, skyMaterial(this.direction, this.daylight));
    this.lighting.sky = this.sky.material.uniforms;
    this.lighting.skyEnabled = { value: true };
    this.sky.frustumCulled = false;
    this.sky.renderOrder = 100;
    this.scene.add(this.sky);

    this.shadowFocus = new Vector3(Infinity, 0, Infinity);
    const right = new Vector3(0, 1, 0).cross(this.direction).normalize();
    this.shadowAxes = [right, this.direction.clone().cross(right)];
    this.shadowStep = 2 * reach / shadow.mapSize.x;
    this.shadowWorld = new Vector3();
    this.renderStats = { calls: 0, triangles: 0, shadowCalls: 0, shadowTriangles: 0 };
    this.cx = this.cy = this.cz = 0;
    this.worldY = 0;
    this.scale = this.cap = 1;
    this.coarse = coarse;
    this.quality = new FrameQuality();
    this.bufferLimit = Math.min(context.getParameter(context.MAX_RENDERBUFFER_SIZE),
      ...context.getParameter(context.MAX_VIEWPORT_DIMS));
    this.sceneChanged = true;
    this.visibilityFrom = new Vector3(Infinity, 0, 0);
    this.resize();
  }

  setEnvironment({ sky = this.environmentSky } = {}) {
    const next = MathUtils.clamp(sky, 0, 15);
    if (next === this.environmentSky) return;
    this.environmentSky = next;
    this.sceneChanged = this.dirty = true;
  }

  setVista(range) {
    const far = Number.isFinite(range) ? MathUtils.clamp(range, this.dayFar, this.maxDayFar) : this.dayFar;
    if (far === (this.vistaFar ?? this.dayFar)) return;
    this.vistaFar = far;
    if (!this.deep) this.sceneChanged = this.dirty = true;
  }

  resize() {
    // ResizeObserver and DPR changes only queue work. Changing a real canvas
    // dimension clears the last frame, even when the new size is only one pixel off.
    this.layoutDirty = this.dirty = true;
  }

  syncBuffer() {
    if (this.layoutDirty) {
      const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
      if (!w || !h) return null;
      this.layoutDirty = false;
      this.cap = resolutionCap(w, h, globalThis.devicePixelRatio || 1, this.coarse, this.bufferLimit);
      if (w !== this.width || h !== this.height) {
        this.width = w;
        this.height = h;
        this.camera.aspect = w / h;
        this.camera.fov = pitchFov(w, h);
        this.camera.near = playerNearPlane(this.camera.fov, this.camera.aspect);
        this.camera.updateProjectionMatrix();
      }
    }
    this.scale = resolutionScale(this.cap, this.quality.tier);
    const w = Math.max(1, Math.floor(this.width * this.scale));
    const h = Math.max(1, Math.floor(this.height * this.scale));
    if (w === this.canvas.width && h === this.canvas.height) return false;
    this.renderer.setDrawingBufferSize(w, h, 1);
    return true;
  }

  restore() {
    this.quality.reset();
    this.renderer.shadowMap.needsUpdate = true;
    this.sun.shadow.needsUpdate = true;
    this.sceneChanged = true;
    this.resize();
  }

  install(chunk, data) {
    const packed = data.position instanceof Int16Array;
    if (packed && !this.packedMaterial) {
      this.packedMaterial = decodePackedPositions(cityMaterial(this.lighting));
      this.packedDepthMaterial = decodePackedPositions(new MeshDepthMaterial());
    }
    const bounds = makeBounds(data.bounds);
    const material = packed ? this.packedMaterial : this.material, cy = chunk.cy ?? 0;
    const casts = cy >= 0 && chunk.skyline !== true;
    const sharedAttributes = createCityAttributes(data);
    const part = (box, start = 0, count = sharedAttributes.index.count) => {
      const geometry = new BufferGeometry();
      setCityAttributes(geometry, sharedAttributes);
      geometry.setDrawRange(start, count);
      geometry.boundingBox = box;
      geometry.boundingSphere = box.getBoundingSphere(new Sphere());
      const mesh = new Mesh(geometry, material);
      mesh.matrixAutoUpdate = false;
      if (packed) mesh.customDepthMaterial = this.packedDepthMaterial;
      Object.assign(mesh.userData, { baseMaterial: material, worldBounds: box.clone(), inHaze: true,
        shadowFrustum: this.sun?.shadow?.getFrustum(), renderStats: this.renderStats });
      mesh.intersectsFrustum = intersectsPart;
      mesh.visible = count > 0;
      mesh.castShadow = mesh.receiveShadow = casts && count > 0;
      if (mesh.castShadow && this.renderStats) mesh.onAfterShadow = recordShadowDraws;
      return mesh;
    };
    const sections = data.sections;
    const batches = data.instances ?? [];
    const root = sections || batches.length ? new Group() : part(bounds);
    const parts = [];
    if (sections) for (let i = 0; i < sections.length; i += 8) {
      const mesh = part(makeBounds(sections, i + 2), sections[i], sections[i + 1]);
      parts.push(mesh);
      root.add(mesh);
    }
    else if (batches.length) {
      const base = part(bounds);
      parts.push(base);
      root.add(base);
    } else parts.push(root);
    for (const batch of batches) {
      const mesh = (this.instances ??= new KitInstances()).create(batch,
        batch.fade ? this.ornamentMaterial : this.material);
      const box = mesh.boundingBox ?? bounds;
      Object.assign(mesh.userData, { baseMaterial: mesh.material, worldBounds: box.clone(), inHaze: true,
        shadowFrustum: this.sun?.shadow?.getFrustum(), renderStats: this.renderStats, faded: batch.fade });
      mesh.intersectsFrustum = intersectsPart;
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = true;
      mesh.castShadow = mesh.receiveShadow = casts && !batch.fade && mesh.count > 0;
      if (mesh.castShadow && this.renderStats) mesh.onAfterShadow = recordShadowDraws;
      parts.push(mesh);
      root.add(mesh);
    }
    if (data.waterBounds) root.userData.waterBounds = makeBounds(data.waterBounds);
    root.matrixAutoUpdate = false;
    root.foldlightParts = parts;
    const chunkBounds = bounds.clone();
    if (root.isGroup) for (const mesh of parts) chunkBounds.union(mesh.boundingBox ?? mesh.geometry.boundingBox);
    Object.assign(root.userData, { cx: chunk.cx, cy, cz: chunk.cz, bounds: chunkBounds, casts });
    this.position(root);
    this.city.add(root);
    chunk.mesh = root;
    for (const mesh of parts) invalidateShadow(this, mesh);
    this.sceneChanged = this.dirty = true;
  }

  position(root) {
    const { cx, cy, cz } = root.userData;
    root.position.set((cx - this.cx) * WIDTH, (cy - this.cy) * BAND_HEIGHT, (cz - this.cz) * WIDTH);
    root.updateMatrix();
    for (const mesh of renderParts(root)) {
      const box = mesh.isInstancedMesh ? mesh.boundingBox : mesh.geometry.boundingBox;
      mesh.userData.worldBounds.copy(box ?? root.userData.bounds).translate(root.position);
    }
  }

  drop(chunk) {
    const root = chunk.mesh;
    if (!root) return;
    for (const mesh of renderParts(root)) {
      invalidateShadow(this, mesh);
      if (mesh.isInstancedMesh) mesh.dispose?.();
      else mesh.geometry.dispose();
    }
    this.city.remove(root);
    chunk.mesh = null;
    this.sceneChanged = this.dirty = true;
  }

  pose({ x, y, z, yaw, pitch }) {
    const cx = Math.floor(x / WIDTH), cy = bandAt(y), cz = Math.floor(z / WIDTH);
    this.worldY = y;
    if (cx !== this.cx || cy !== this.cy || cz !== this.cz) {
      this.cx = cx;
      this.cy = cy;
      this.cz = cz;
      this.lighting?.origin.value.set(stonePhase(cx * WIDTH), stonePhase(cy * BAND_HEIGHT), stonePhase(cz * WIDTH),
        MathUtils.clamp(cy * BAND_HEIGHT, -2048, 2048));
      for (const mesh of this.city.children) this.position(mesh);
      this.shadowFocus.x = Infinity;
      this.sceneChanged = this.dirty = true;
    }
    const { position: p, rotation: e } = this.camera;
    x -= cx * WIDTH;
    y -= cy * BAND_HEIGHT;
    z -= cz * WIDTH;
    if (p.x !== x || p.y !== y || p.z !== z || e.x !== pitch || e.y !== yaw) {
      p.set(x, y, z);
      e.set(pitch, yaw, 0, 'YXZ');
      this.poseChanged = true;
      this.dirty = true;
    }
  }

  setInspection(enabled) {
    if (Boolean(this.inspection) === enabled) return;
    this.inspection = enabled;
    this.sceneChanged = this.dirty = true;
  }

  inspectMesh(mesh, enabled) {
    const meta = mesh.userData;
    if (Boolean(meta.wire?.visible) === enabled) return;
    if (!enabled) {
      meta.wire.visible = false;
      mesh.material = meta.baseMaterial;
      return;
    }
    const packed = Boolean(mesh.customDepthMaterial);
    this.inspectCache ??= new Map();
    let materials = this.inspectCache.get(packed);
    if (!materials) {
      const face = cityMaterial(this.lighting, true);
      const line = new MeshBasicMaterial({ color: 0x33404a, wireframe: true,
        depthWrite: false, transparent: true, opacity: .42, toneMapped: false });
      materials = packed ? [decodePackedPositions(face), decodePackedPositions(line)] : [face, line];
      this.inspectCache.set(packed, materials);
    }
    if (!meta.wire) {
      // Reuse position buffers; the line index is built on demand.
      meta.wire = new Mesh(mesh.geometry, materials[1]);
      meta.wire.intersectsFrustum = frustum => mesh.intersectsFrustum(frustum);
      mesh.add(meta.wire);
    }
    meta.wire.visible = true;
    mesh.material = materials[0];
  }

  draw(now, adapt = true) {
    if (!this.dirty) {
      this.quality.reset();
      return false;
    }
    // Resize and submit in the same rAF; never clear a presented frame here
    // without replacing it. Quality decisions below affect the next frame only.
    const resized = this.syncBuffer();
    if (resized === null) { this.dirty = false; return false; }
    const p = this.camera.position;
    const skyVisible = (this.environmentSky ?? 15) >= 8;
    const deep = !skyVisible;
    const fog = this.scene.fog;
    const needsVisibility = this.sceneChanged || this.deep !== deep || !Number.isFinite(this.visibilityFrom.x) ||
      Math.abs(p.x - this.visibilityFrom.x) > visibilityStep || Math.abs(p.y - this.visibilityFrom.y) > visibilityStep ||
      Math.abs(p.z - this.visibilityFrom.z) > visibilityStep;
    if (needsVisibility) {
      this.deep = deep;
      this.lastSkyVisible = skyVisible;
      this.sceneChanged = false;
      this.visibilityFrom.copy(p);
      this.sky.visible = skyVisible;
      if (this.lighting?.skyEnabled) this.lighting.skyEnabled.value = skyVisible;
      this.scene.background.copy(deep && !skyVisible ? this.deepFog : this.daylight);
      fog.color.copy(this.scene.background);
      const far = this.vistaFar ?? this.dayFar;
      fog.near = deep ? 16 : this.dayNear + .26 * (far - this.dayFar);
      fog.far = deep ? undergroundFogFar : far;
      const limit = fog.far + hazeGuard;
      this.hasVisibleWater = false;
      for (const root of this.city.children) {
        const visible = withinHaze(root.userData.bounds, root.position, p, limit);
        if (root.isGroup) root.visible = visible || root.userData.casts;
        const water = root.userData.waterBounds;
        if (visible && water && withinHaze(water, root.position, p, Math.min(limit, 32))) this.hasVisibleWater = true;
        for (const mesh of renderParts(root)) {
          const bounds = mesh.isInstancedMesh ? mesh.boundingBox : mesh.geometry.boundingBox;
          const reach = mesh.userData.faded ? Math.min(limit, 66 + hazeGuard) : limit;
          mesh.userData.inHaze = visible && withinHaze(bounds ?? root.userData.bounds, root.position, p, reach);
          if (!mesh.isInstancedMesh && (this.inspection || mesh.userData.wire?.visible)) this.inspectMesh(mesh,
            this.inspection === true && mesh.userData.inHaze && withinHaze(bounds ?? root.userData.bounds, root.position, p, 16));
        }
      }
    }
    if (this.lighting?.time) this.lighting.time.value = now / 1000;
    const focus = this.shadowFocus, shadowMap = this.renderer.shadowMap;
    const canSeeSunlitGeometry = (this.environmentSky ?? 15) >= 4;
    if (canSeeSunlitGeometry && (Math.abs(focus.x - p.x) > 7 || Math.abs(focus.y - p.y) > 4 || Math.abs(focus.z - p.z) > 7)) {
      focus.copy(p);
      const target = this.sun.target.position.copy(p);
      // Snap in the light's image plane in world space so rebasing does not shift shadow texels.
      const world = this.shadowWorld.set(p.x + this.cx * WIDTH, this.worldY, p.z + this.cz * WIDTH);
      for (const axis of this.shadowAxes) {
        const coordinate = world.dot(axis);
        target.addScaledVector(axis, Math.round(coordinate / this.shadowStep) * this.shadowStep - coordinate);
      }
      this.sun.position.copy(target).addScaledVector(this.direction, 98);
      shadowMap.needsUpdate = true;
    }
    const stats = this.renderStats;
    if (stats) stats.shadowCalls = stats.shadowTriangles = 0;
    // Below the visible range of all sunlit geometry, keep any queued rebuild
    // for the next ascent rather than rendering an unseen shadow map.
    const deferredShadow = !canSeeSunlitGeometry && shadowMap.needsUpdate;
    if (deferredShadow) shadowMap.needsUpdate = false;
    try {
      this.renderer.render(this.scene, this.camera);
    } finally {
      if (deferredShadow) shadowMap.needsUpdate = true;
    }
    if (stats) {
      const info = this.renderer.info.render;
      stats.calls = info.calls;
      stats.triangles = info.triangles;
    }
    this.dirty = this.quality.observe(now, adapt && this.poseChanged && !resized);
    this.poseChanged = false;
    return true;
  }

  dispose() {
    for (const root of this.city.children) for (const mesh of renderParts(root)) {
      if (mesh.isInstancedMesh) mesh.dispose?.();
      else mesh.geometry.dispose();
    }
    this.material.dispose();
    this.ornamentMaterial.dispose();
    this.instances.dispose();
    this.packedMaterial?.dispose();
    this.packedDepthMaterial?.dispose();
    for (const pair of this.inspectCache?.values() ?? []) for (const material of pair) material.dispose();
    this.sky.geometry.dispose();
    this.sky.material.dispose();
    this.sun.shadow.dispose();
    this.renderer.dispose();
  }
}
