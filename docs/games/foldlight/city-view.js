import {
  Box3, BufferAttribute, BufferGeometry, Color, DirectionalLight, Float32BufferAttribute,
  Fog, Group, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial,
  MeshDepthMaterial, PerspectiveCamera, PCFShadowMap, PointLight, Scene, Sphere, SRGBColorSpace,
  ACESFilmicToneMapping, Vector3, WebGLRenderer,
} from '../../assets/vendor/three/three.module.js';
import { BAND_HEIGHT, WIDTH, bandAt } from './grid.js';
import { cityMaterial, skyMaterial } from './city-material.js';
import { POSITION_SCALE } from './kit-mesh.js';

const pitchFov = (width, height) => Math.max(53, Math.min(82, 2 * Math.atan(.76 * height / width) * 180 / Math.PI));
const axisGap = (v, min, max) => Math.max(min - v, 0, v - max);
const qualityTiers = [1, .92, .84, .76];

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

function invalidateShadow(view, part, position = part.position) {
  const { shadowMap } = view.renderer, shadow = view.sun?.shadow;
  if (!part.castShadow || shadowMap.needsUpdate) return;
  if (!shadow?.map || shadow.getFrustum().intersectsSphere(
    view.shadowBounds.copy(part.geometry.boundingSphere).translate(position)
  )) shadowMap.needsUpdate = true;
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
    this.camera = new PerspectiveCamera(55, 1, .12, 208);
    this.camera.rotation.order = 'YXZ';
    this.city = new Group();
    this.scene.add(this.city);

    this.interior = { value: 0 };
    this.material = cityMaterial(this.interior);
    this.hemisphere = new HemisphereLight(0xf1f6ff, 0xb5b3ad, 1.17);
    this.scene.add(this.hemisphere);
    // Fixed slots avoid shader recompilation when crossing into the vaults.
    this.vaultLights = Array.from({ length: coarse ? 1 : 2 }, () => new PointLight(0xffeed9, 0, 6.1, 2));
    this.lampDistances = new Float32Array(this.vaultLights.length);
    this.lampMeshes = new Set();
    this.scene.add(...this.vaultLights);
    this.direction = new Vector3(.61, .71, .35).normalize();
    this.sun = new DirectionalLight(0xfff6e8, 2.77);
    this.sun.castShadow = true;
    const shadow = this.sun.shadow, reach = coarse ? 43 : 56;
    shadow.mapSize.setScalar(coarse ? 1024 : 2048);
    Object.assign(shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 2, far: 184 });
    shadow.camera.updateProjectionMatrix();
    shadow.radius = 1.55;
    shadow.normalBias = .018;
    shadow.bias = -.00012;
    this.scene.add(this.sun, this.sun.target);
    const sky = new BufferGeometry();
    sky.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.sky = new Mesh(sky, skyMaterial(this.direction, this.daylight));
    this.sky.frustumCulled = false;
    this.sky.renderOrder = 100;
    this.scene.add(this.sky);

    this.shadowFocus = new Vector3(Infinity, 0, Infinity);
    const right = new Vector3(0, 1, 0).cross(this.direction).normalize();
    this.shadowAxes = [right, this.direction.clone().cross(right)];
    this.shadowStep = 2 * reach / shadow.mapSize.x;
    this.shadowWorld = new Vector3();
    this.shadowBounds = new Sphere();
    this.cx = this.cy = this.cz = 0;
    this.worldY = 0;
    this.scale = this.cap = 1;
    this.coarse = coarse;
    this.quality = new FrameQuality();
    this.bufferLimit = Math.min(context.getParameter(context.MAX_RENDERBUFFER_SIZE),
      ...context.getParameter(context.MAX_VIEWPORT_DIMS));
    this.sceneChanged = true;
    this.visibilityFrom = new Vector3(Infinity, 0, 0);
    this.shadowVisibility = undefined;
    this.resize();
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
      this.packedMaterial = decodePackedPositions(cityMaterial(this.interior));
      this.packedDepthMaterial = decodePackedPositions(new MeshDepthMaterial());
    }
    const position = new BufferAttribute(data.position, 3), normal = new BufferAttribute(data.normal, 3, true);
    const ambient = new BufferAttribute(data.ambient ?? new Uint8Array(position.count).fill(255), 1, true);
    const index = new BufferAttribute(data.index, 1), bounds = makeBounds(data.bounds);
    const material = packed ? this.packedMaterial : this.material, cy = chunk.cy ?? 0;
    const part = (box, start = 0, count = index.count) => {
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', position);
      geometry.setAttribute('normal', normal);
      geometry.setAttribute('ambient', ambient);
      geometry.setIndex(index);
      geometry.setDrawRange(start, count);
      geometry.boundingBox = box;
      geometry.boundingSphere = box.getBoundingSphere(new Sphere());
      const mesh = new Mesh(geometry, material);
      if (packed) mesh.customDepthMaterial = this.packedDepthMaterial;
      mesh.userData.baseMaterial = material;
      mesh.castShadow = mesh.receiveShadow = cy >= 0;
      return mesh;
    };
    const parts = [];
    const root = data.sections ? new Group() : part(bounds);
    if (data.sections) for (let i = 0; i < data.sections.length; i += 8) {
      parts.push(part(makeBounds(data.sections, i + 2), data.sections[i], data.sections[i + 1]));
      root.add(parts.at(-1));
    }
    else parts.push(root);
    root.foldlightParts = parts;
    Object.assign(root.userData, { cx: chunk.cx, cy, cz: chunk.cz, lamps: data.lamps, bounds });
    this.position(root);
    this.city.add(root);
    if (data.lamps?.length) this.lampMeshes?.add(root);
    chunk.mesh = root;
    for (const mesh of parts) invalidateShadow(this, mesh, root.position);
    this.sceneChanged = this.dirty = true;
  }

  position(mesh) {
    const { cx, cy, cz } = mesh.userData;
    mesh.position.set((cx - this.cx) * WIDTH, (cy - this.cy) * BAND_HEIGHT, (cz - this.cz) * WIDTH);
  }

  drop(chunk) {
    const root = chunk.mesh;
    if (!root) return;
    for (const mesh of renderParts(root)) {
      invalidateShadow(this, mesh, root.position);
      mesh.geometry.dispose();
    }
    this.city.remove(root);
    this.lampMeshes?.delete(root);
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

  lightVault(p) {
    const lights = this.vaultLights, distances = this.lampDistances, far = 13 ** 2;
    distances.fill(far);
    if ((this.worldY ?? p.y) < 0) {
      for (const mesh of this.lampMeshes ?? this.city.children) {
        const lamps = mesh.userData.lamps, base = mesh.position;
        if (!lamps?.length) continue;
        const box = mesh.userData.bounds ?? mesh.geometry?.boundingBox;
        if (box && !withinHaze(box, base, p, 13)) continue;
        for (let i = 0; i < lamps.length; i += 3) {
          const y = lamps[i + 1] + base.y, dy = p.y - y;
          if (Math.abs(dy) > 2.15) continue;
          const x = lamps[i] + base.x, z = lamps[i + 2] + base.z;
          const d = (p.x - x) ** 2 + dy ** 2 + (p.z - z) ** 2;
          for (let slot = 0; slot < lights.length; slot++) {
            if (d >= distances[slot]) continue;
            for (let j = lights.length - 1; j > slot; j--) {
              distances[j] = distances[j - 1];
              lights[j].position.copy(lights[j - 1].position);
            }
            distances[slot] = d;
            lights[slot].position.set(x, y, z);
            break;
          }
        }
      }
    }
    for (let i = 0; i < lights.length; i++) {
      // Weight by distance instead of rank; when fixtures swap slots the sum is unchanged.
      lights[i].intensity = 9.2 * (1 - MathUtils.smoothstep(distances[i], 5.5 ** 2, far));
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
      const face = cityMaterial(this.interior, true);
      const line = new MeshBasicMaterial({ color: 0x33404a, wireframe: true,
        depthWrite: false, transparent: true, opacity: .42, toneMapped: false });
      materials = packed ? [decodePackedPositions(face), decodePackedPositions(line)] : [face, line];
      this.inspectCache.set(packed, materials);
    }
    if (!meta.wire) {
      // Reuse position buffers; the line index is built on demand.
      meta.wire = new Mesh(mesh.geometry, materials[1]);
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
    const deep = this.worldY < -14;
    const fog = this.scene.fog;
    const needsVisibility = this.sceneChanged || this.deep !== deep || !Number.isFinite(this.visibilityFrom.x) ||
      Math.abs(p.x - this.visibilityFrom.x) > 2.4 || Math.abs(p.y - this.visibilityFrom.y) > 2.4 ||
      Math.abs(p.z - this.visibilityFrom.z) > 2.4;
    if (needsVisibility) {
      const previousDeep = this.deep;
      this.deep = deep;
      this.sceneChanged = false;
      this.visibilityFrom.copy(p);
      this.lightVault(p);
      this.sky.visible = !deep;
      this.interior.value = 1 - MathUtils.smoothstep(this.worldY, -8, -.4);
      this.sun.intensity = MathUtils.lerp(2.77, .22, this.interior.value);
      this.hemisphere.intensity = MathUtils.lerp(1.17, 1.02, this.interior.value);
      this.scene.background.copy(deep ? this.deepFog : this.daylight);
      fog.color.copy(this.scene.background);
      fog.near = deep ? 16 : this.dayNear;
      fog.far = deep ? 76 : this.dayFar;
      let shadowChanged = previousDeep !== deep;
      for (const root of this.city.children) {
        // Haze culling is independent of head rotation. Keep potential shadow casters.
        const limit = root.userData.cy >= 0 && !deep ? Math.max(fog.far, 158) : fog.far;
        const visible = withinHaze(root.userData.bounds, root.position, p, limit);
        for (const mesh of renderParts(root)) {
          const bounds = mesh.geometry.boundingBox;
          const nextVisible = visible && withinHaze(bounds, root.position, p, limit);
          if (mesh.castShadow && mesh.visible !== nextVisible) shadowChanged = true;
          mesh.visible = nextVisible;
          if (this.inspection || mesh.userData.wire?.visible) this.inspectMesh(mesh, this.inspection === true &&
            mesh.visible && withinHaze(bounds, root.position, p, 16));
        }
      }
      if (shadowChanged) this.renderer.shadowMap.needsUpdate = true;
    }
    const focus = this.shadowFocus;
    if (!deep && (Math.abs(focus.x - p.x) > 7 || Math.abs(focus.y - p.y) > 4 || Math.abs(focus.z - p.z) > 7)) {
      focus.copy(p);
      const target = this.sun.target.position.copy(p);
      // Snap in the light's image plane in world space so rebasing does not shift shadow texels.
      const world = this.shadowWorld.set(p.x + this.cx * WIDTH, this.worldY, p.z + this.cz * WIDTH);
      for (const axis of this.shadowAxes) {
        const coordinate = world.dot(axis);
        target.addScaledVector(axis, Math.round(coordinate / this.shadowStep) * this.shadowStep - coordinate);
      }
      this.sun.position.copy(target).addScaledVector(this.direction, 98);
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.renderer.render(this.scene, this.camera);
    this.dirty = this.quality.observe(now, adapt && this.poseChanged && !resized);
    this.poseChanged = false;
    return true;
  }

  dispose() {
    for (const root of this.city.children) for (const mesh of renderParts(root)) mesh.geometry.dispose();
    this.lampMeshes.clear();
    this.material.dispose();
    this.packedMaterial?.dispose();
    this.packedDepthMaterial?.dispose();
    for (const pair of this.inspectCache?.values() ?? []) for (const material of pair) material.dispose();
    this.sky.geometry.dispose();
    this.sky.material.dispose();
    this.sun.shadow.dispose();
    this.renderer.dispose();
  }
}
