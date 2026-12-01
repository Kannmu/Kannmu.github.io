import * as T from '../../assets/vendor/three/three.module.js';
import { BAND_HEIGHT, WIDTH, bandAt } from './grid.js';
import { cityMaterial, skyMaterial } from './city-material.js';
import { POSITION_SCALE } from './kit-mesh.js';

const pitchFov = (width, height) => Math.max(53, Math.min(82, 2 * Math.atan(.76 * height / width) * 180 / Math.PI));
const textureOrigin = (coordinate, extent = WIDTH) => ((((coordinate + 256) % 512) + 512) % 512 - 256) * extent;
const minScale = cap => Math.min(.55, cap);

export function cadenceScale(mean, scale, cap) {
  if (mean > 65) return Math.max(minScale(cap), scale * .73);
  if (mean > 29) return Math.max(minScale(cap), scale * .86);
  if (mean < 18) return Math.min(cap, scale + .06);
  return scale;
}

function decodePackedPositions(material) {
  const compile = material.onBeforeCompile;
  const cacheKey = material.customProgramCacheKey();
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    // Decode before projection in both passes. Object transforms and culling stay in meters.
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>\n\ttransformed /= ${POSITION_SCALE.toFixed(1)};`);
  };
  material.customProgramCacheKey = () => `${cacheKey}:packed`;
  return material;
}

function invalidateShadow(view, mesh) {
  const { shadowMap } = view.renderer, shadow = view.sun?.shadow;
  if (!mesh.castShadow || shadowMap.needsUpdate) return;
  // Districts are translation-only. Match the shadow pass's existing sphere cull.
  if (!shadow?.map || shadow.getFrustum().intersectsSphere(
    view.shadowBounds.copy(mesh.geometry.boundingSphere).translate(mesh.position)
  )) shadowMap.needsUpdate = true;
}

export class CityView {
  constructor(canvas, coarse) {
    this.canvas = canvas;
    this.renderer = new T.WebGLRenderer({ canvas, antialias: !coarse, alpha: false, powerPreference: 'high-performance' });
    const r = this.renderer;
    r.outputColorSpace = T.SRGBColorSpace;
    r.toneMapping = T.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.02;
    r.shadowMap.enabled = true;
    r.shadowMap.type = T.PCFShadowMap;
    r.shadowMap.autoUpdate = false;

    this.scene = new T.Scene();
    this.daylight = new T.Color(0xc9dbe5);
    this.deepFog = new T.Color(0x2d3e42);
    this.scene.background = this.daylight.clone();
    this.scene.fog = new T.Fog(0xc9dbe5, coarse ? 61 : 74, coarse ? 146 : 176);
    this.dayNear = this.scene.fog.near;
    this.dayFar = this.scene.fog.far;
    this.camera = new T.PerspectiveCamera(55, 1, .20, 214);
    this.camera.rotation.order = 'YXZ';
    this.city = new T.Group();
    this.scene.add(this.city);

    this.textureOffset = new T.Vector3();
    this.coarse = coarse;
    this.material = cityMaterial(this.textureOffset, coarse);
    const ambient = new T.HemisphereLight(0xd8e9ff, 0xc3b7a5, 1.24);
    this.scene.add(ambient);
    // Keep the number of unshadowed lights fixed so entering a vault does not recompile the material.
    this.vaultLights = Array.from({ length: coarse ? 1 : 2 }, () => new T.PointLight(0xffbf79, 0, 3.8, 2));
    this.lampDistances = new Float32Array(this.vaultLights.length);
    this.scene.add(...this.vaultLights);
    this.direction = new T.Vector3(.61, .71, .35).normalize();
    this.sun = new T.DirectionalLight(0xfff0df, 2.64);
    this.sun.castShadow = true;
    const shadow = this.sun.shadow, reach = coarse ? 43 : 56;
    shadow.mapSize.setScalar(coarse ? 1024 : 2048);
    Object.assign(shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 2, far: 184 });
    shadow.camera.updateProjectionMatrix();
    shadow.radius = 1.6;
    shadow.normalBias = .025;
    shadow.bias = -.00017;
    this.scene.add(this.sun, this.sun.target);
    this.sky = new T.Mesh(new T.SphereGeometry(346, 24, 12), skyMaterial(this.direction));
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -100;
    this.scene.add(this.sky);

    this.shadowFocus = new T.Vector3(Infinity, 0, Infinity);
    const right = new T.Vector3(0, 1, 0).cross(this.direction).normalize();
    this.shadowAxes = [right, this.direction.clone().cross(right)];
    this.shadowStep = 2 * reach / shadow.mapSize.x;
    this.shadowWorld = new T.Vector3();
    this.shadowBounds = new T.Sphere();
    this.cx = this.cy = this.cz = 0;
    this.worldY = 0;
    this.cap = this.scale = 0;
    this.dprLimit = coarse ? 1.25 : 1.55;
    this.pixelBudget = coarse ? 1_350_000 : 4_000_000;
    this.samples = this.total = this.lastDraw = 0;
    this.resize();
  }

  resize() {
    const w = Math.max(1, this.canvas.clientWidth), h = Math.max(1, this.canvas.clientHeight);
    const cap = Math.min(devicePixelRatio || 1, this.dprLimit, Math.sqrt(this.pixelBudget / (w * h)));
    this.scale = this.scale === this.cap ? cap : Math.max(minScale(cap), Math.min(cap, this.scale));
    this.cap = cap;
    if (w !== this.width || h !== this.height) {
      this.width = w;
      this.height = h;
      this.camera.aspect = w / h;
      this.camera.fov = pitchFov(w, h);
      this.camera.updateProjectionMatrix();
      this.dirty = true;
    }
    this.sizeBuffer();
  }

  sizeBuffer() {
    // Keep CSS in charge of layout and size the backing buffer in physical pixels once.
    const w = Math.max(1, Math.floor(this.width * this.scale));
    const h = Math.max(1, Math.floor(this.height * this.scale));
    if (w === this.canvas.width && h === this.canvas.height) return;
    this.renderer.setDrawingBufferSize(w, h, 1);
    this.dirty = true;
  }

  install(chunk, data) {
    const packed = data.position instanceof Int16Array;
    if (packed && !this.packedMaterial) {
      this.packedMaterial = decodePackedPositions(cityMaterial(this.textureOffset, this.coarse));
      this.packedDepthMaterial = decodePackedPositions(new T.MeshDepthMaterial());
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.BufferAttribute(data.position, 3));
    geometry.setAttribute('normal', new T.BufferAttribute(data.normal, 3, true));
    geometry.setAttribute('color', new T.BufferAttribute(data.tint, 3, true));
    geometry.setAttribute('surface', new T.BufferAttribute(data.surface, 1));
    geometry.setIndex(new T.BufferAttribute(data.index, 1));
    const bounds = data.bounds;
    geometry.boundingBox = new T.Box3(new T.Vector3(bounds[0], bounds[1], bounds[2]),
      new T.Vector3(bounds[3], bounds[4], bounds[5]));
    geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(new T.Sphere());
    const mesh = new T.Mesh(geometry, packed ? this.packedMaterial : this.material);
    if (packed) mesh.customDepthMaterial = this.packedDepthMaterial;
    const cy = chunk.cy ?? 0;
    mesh.userData = { cx: chunk.cx, cy, cz: chunk.cz, lamps: data.lamps };
    // Subsurface regions have no direct sunlight. Keep their geometry out of
    // the shadow pass while retaining the same opacity and aperture at both LODs.
    mesh.castShadow = cy >= 0;
    mesh.receiveShadow = true;
    this.position(mesh);
    this.city.add(mesh);
    chunk.mesh = mesh;
    invalidateShadow(this, mesh);
    this.dirty = true;
  }

  position(mesh) {
    const { cx, cy, cz } = mesh.userData;
    mesh.position.set((cx - this.cx) * WIDTH, (cy - this.cy) * BAND_HEIGHT, (cz - this.cz) * WIDTH);
  }

  drop(chunk) {
    if (!chunk.mesh) return;
    invalidateShadow(this, chunk.mesh);
    this.city.remove(chunk.mesh);
    chunk.mesh.geometry.dispose();
    chunk.mesh = null;
    this.dirty = true;
  }

  pose({ x, y, z, yaw, pitch }) {
    const cx = Math.floor(x / WIDTH), cy = bandAt(y), cz = Math.floor(z / WIDTH);
    this.worldY = y;
    if (cx !== this.cx || cy !== this.cy || cz !== this.cz) {
      this.cx = cx;
      this.cy = cy;
      this.cz = cz;
      this.textureOffset.set(textureOrigin(cx), textureOrigin(cy, BAND_HEIGHT), textureOrigin(cz));
      for (const mesh of this.city.children) this.position(mesh);
      this.shadowFocus.x = Infinity;
      this.dirty = true;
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
    const lights = this.vaultLights, distances = this.lampDistances;
    const far = 13 ** 2;
    distances.fill(far);
    if ((this.worldY ?? p.y) < 0) {
      for (const mesh of this.city.children) {
        const lamps = mesh.userData.lamps;
        if (!lamps?.length) continue;
        for (let i = 0; i < lamps.length; i += 3) {
          const y = lamps[i + 1], dy = p.y - y;
          if (Math.abs(dy) > 2.15) continue;
          const x = lamps[i] + mesh.position.x, z = lamps[i + 2] + mesh.position.z;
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
      lights[i].intensity = 10.5 * (1 - T.MathUtils.smoothstep(distances[i], 9 ** 2, far));
    }
  }

  draw(now) {
    if (!this.dirty) {
      this.lastDraw = this.samples = this.total = 0;
      return;
    }
    const p = this.camera.position;
    this.lightVault(p);
    const deep = this.worldY < -14;
    this.sky.visible = !deep;
    this.sun.intensity = deep ? .38 : 2.64;
    this.scene.background.copy(deep ? this.deepFog : this.daylight);
    this.scene.fog.color.copy(this.scene.background);
    this.scene.fog.near = deep ? 16 : this.dayNear;
    this.scene.fog.far = deep ? 76 : this.dayFar;
    this.sky.position.copy(p);
    const focus = this.shadowFocus;
    if (!deep && (Math.abs(focus.x - p.x) > 6 || Math.abs(focus.y - p.y) > 4 || Math.abs(focus.z - p.z) > 6)) {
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
    this.dirty = false;
    // A streaming upload or resize can redraw a still scene without representing frame cadence.
    const moving = this.poseChanged, previousDraw = this.lastDraw;
    this.poseChanged = false;
    this.lastDraw = moving ? now : 0;
    const elapsed = now - previousDraw;
    if (!moving || !previousDraw || elapsed <= 0) {
      this.samples = this.total = 0;
      return;
    }
    // Slow continuous frames must count too. Cap one-off stalls and step down
    // sooner than we recover to avoid bouncing between buffer sizes.
    this.total += Math.min(120, elapsed);
    if (++this.samples < 10 || (this.samples < 44 && this.total / this.samples <= 32)) return;
    const mean = this.total / this.samples;
    this.samples = this.total = 0;
    const next = cadenceScale(mean, this.scale, this.cap);
    if (next !== this.scale) { this.scale = next; this.sizeBuffer(); }
  }

  dispose() {
    for (const mesh of this.city.children) mesh.geometry.dispose();
    this.material.dispose();
    this.packedMaterial?.dispose();
    this.packedDepthMaterial?.dispose();
    this.sky.geometry.dispose();
    this.sky.material.dispose();
    this.sun.shadow.dispose();
    this.renderer.dispose();
  }
}
