import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from '../../docs/assets/vendor/three/three.module.js';
import { CityView, playerNearPlane } from '../../docs/games/foldlight/city-view.js';
import { cityMaterial } from '../../docs/games/foldlight/city-material.js';
import { generate } from '../../docs/games/foldlight/district-mesh.js';
import { BAND_HEIGHT, LEVEL, SIZE, TILE, WIDTH } from '../../docs/games/foldlight/grid.js';
import { MeshWriter, POSITION_SCALE } from '../../docs/games/foldlight/kit-mesh.js';
import { buildGeometry, lampSitesForCell } from '../../docs/games/foldlight/kit.js';
import { MAX_Y, MIN_Y } from '../../docs/games/foldlight/world-grid.js';
import { buildWorldLight } from '../../docs/games/foldlight/world-light.js';
import { generateDistrict } from '../../docs/games/foldlight/world.js';

const seed = 'sun-court';
const unpack = code => code / POSITION_SCALE;
function renderBytes(mesh) {
  return [...Object.values(mesh).filter(ArrayBuffer.isView),
    ...(mesh.instances ?? []).flatMap(batch => [batch.transform, batch.appearance])]
    .reduce((sum, array) => sum + array.byteLength, 0);
}
const rawMesh = (district, options) => buildGeometry(district, { light: buildWorldLight(district, lampSitesForCell), ...options });

test('both worker LODs halve position bytes without changing collision or other render data', t => {
  assert.equal(1 / POSITION_SCALE, .004);
  for (const [cx, cz, cy] of [[-1, 0, 0], [0, 0, -37], [24, -23, -72]]) for (const detail of [true, false]) {
    const raw = rawMesh(generateDistrict(seed, cx, cz, cy), { detail });
    const { geometry, chunk } = generate({ seed, cx, cz, cy, detail });
    assert.ok(raw.position instanceof Float32Array);
    assert.ok(geometry.position instanceof Int16Array);
    assert.equal(geometry.position.length, raw.position.length);
    assert.equal(geometry.position.byteLength, raw.position.byteLength / 2);
    const bounds = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    let error = 0;
    for (let i = 0; i < geometry.position.length; i++) {
      const axis = i % 3, n = unpack(geometry.position[i]);
      error = Math.max(error, Math.abs(n - raw.position[i]));
      bounds[axis] = Math.min(bounds[axis], n);
      bounds[axis + 3] = Math.max(bounds[axis + 3], n);
    }
    assert.ok(error <= .5 / POSITION_SCALE + 5e-6, 'max error is half a quantization step plus Float32 rounding');
    assert.deepEqual(geometry.bounds, Float32Array.from(bounds));
    assert.ok(geometry.normal instanceof Int8Array);
    for (const field of ['normal', 'ambient', 'light', 'material', 'instances']) assert.deepEqual(geometry[field], raw[field], field);
    if (!geometry.sections) assert.deepEqual(geometry.index, raw.index);
    else assert.equal(geometry.index.length, raw.index.length);
    if (detail) {
      assert.deepEqual(chunk.floors, raw.floors);
      assert.deepEqual(chunk.boxes, raw.boxes);
    } else {
      assert.equal(chunk.floors, undefined);
      assert.equal(chunk.boxes, undefined);
    }
    const packedBytes = renderBytes(geometry);
    const rawBytes = packedBytes + raw.position.byteLength - geometry.position.byteLength;
    assert.ok(packedBytes < .8 * rawBytes);
    t.diagnostic(`cy=${cy} ${detail ? 'near' : 'far'}: ${rawBytes} -> ${packedBytes} bytes, max position error ${(error * 1000).toFixed(2)} mm`);
  }
});

function boundaryPoints(mesh, axis, plane, translation) {
  const points = new Set();
  for (let i = 0; i < mesh.position.length; i += 3) {
    if (mesh.position[i + axis] !== plane) continue;
    points.add(translation.map((delta, d) => mesh.position[i + d] + delta).join(','));
  }
  assert.ok(points.size > 0);
  return points;
}

test('tile edges and switchback landings retain identical encoded coordinates between chunks and LODs', () => {
  const one = (cell, detail) => buildGeometry({ seed, cy: 1, cells: [{ dir: 1, ports: 0, ...cell }] }, { detail, packed: true });
  for (const detail of [true, false]) {
    const street = { kind: 'street', y: 1, z: 3 };
    assert.deepEqual(boundaryPoints(one({ ...street, x: WIDTH / TILE - 1 }, detail), 0, WIDTH * POSITION_SCALE, [0, 0, 0]),
      boundaryPoints(one({ ...street, x: 0 }, !detail), 0, 0, [WIDTH * POSITION_SCALE, 0, 0]));
    const core = { kind: 'core', x: 0, z: 0 };
    const lower = boundaryPoints(one({ ...core, y: MAX_Y }, detail), 1, Math.round((MAX_Y + 1) * LEVEL * POSITION_SCALE), [0, 0, 0]);
    const upper = boundaryPoints(one({ ...core, y: MIN_Y }, !detail), 1, MIN_Y * LEVEL * POSITION_SCALE, [0, Math.round(BAND_HEIGHT * POSITION_SCALE), 0]);
    // Both faces contain the east landing corners; other core wall details differ.
    assert.ok([...lower].filter(point => upper.has(point)).length >= 2);
  }
});

test('packed coordinates stay on the GPU path; camera and shadow cull in meters', () => {
  const { geometry: { sections, ...geometry }, chunk } = generate({ seed, cx: -(2 ** 35), cz: 2 ** 40, cy: 0, detail: false });
  const camera = new T.OrthographicCamera(-58, 58, 58, -58, 1, 180);
  camera.position.set(WIDTH / 2, 55, WIDTH / 2);
  camera.lookAt(WIDTH / 2, 0, WIDTH / 2);
  camera.updateMatrixWorld();
  const frustum = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const shadowMap = { needsUpdate: false };
  const view = { cx: chunk.cx, cz: chunk.cz, cy: chunk.cy, interior: { value: 0 }, city: new T.Group(),
    renderer: { shadowMap }, sun: { shadow: { map: {}, getFrustum: () => frustum } },
    material: cityMaterial(), ornamentMaterial: cityMaterial({}, false, true), position: CityView.prototype.position };
  CityView.prototype.install.call(view, chunk, geometry);
  const mesh = chunk.mesh.foldlightParts[0];
  view.city.updateMatrixWorld(true);
  assert.equal(mesh.geometry.getAttribute('position').array, geometry.position, 'same signed worker array goes to WebGL');
  assert.equal(mesh.geometry.getAttribute('position').normalized, false);
  const normal = mesh.geometry.getAttribute('normal');
  assert.equal(normal.array, geometry.normal);
  assert.equal(normal.normalized, true);
  const ambient = mesh.geometry.getAttribute('ambient');
  assert.equal(ambient.array, geometry.ambient);
  assert.equal(ambient.normalized, true);
  for (const [name, field] of [['packedLight', 'light'], ['packedMaterial', 'material']]) {
    const attr = mesh.geometry.getAttribute(name);
    assert.equal(attr.array, geometry[field]);
    assert.equal(attr.itemSize, 1);
    assert.equal(attr.normalized, false);
  }
  assert.equal(mesh.geometry.getAttribute('color'), undefined);
  assert.equal(mesh.geometry.getAttribute('surface'), undefined);
  assert.deepEqual([...mesh.geometry.boundingBox.min.toArray(), ...mesh.geometry.boundingBox.max.toArray()], [...geometry.bounds]);
  assert.equal(frustum.intersectsObject(mesh), true);
  assert.equal(mesh.intersectsFrustum(frustum), true);
  mesh.userData.inHaze = false;
  assert.equal(mesh.intersectsFrustum(frustum), true, 'camera haze cannot remove a caster from the light frustum');
  assert.equal(mesh.intersectsFrustum(frustum.clone()), false, 'the same bounds are excluded from the color pass');
  assert.equal(shadowMap.needsUpdate, true);
  for (const [material, shader] of [[mesh.material, T.ShaderLib.standard], [mesh.customDepthMaterial, T.ShaderLib.depth]]) {
    const compiled = { ...shader, uniforms: {} };
    material.onBeforeCompile(compiled, {});
    assert.ok(compiled.vertexShader.includes(`transformed /= ${POSITION_SCALE.toFixed(1)};`));
    assert.match(material.customProgramCacheKey(), /:packed$/);
    if (shader === T.ShaderLib.standard) {
      assert.match(compiled.vertexShader, /mod\(lightByte, 16\.0\).*floor\(lightByte \/ 16\.0\)/);
      assert.match(compiled.vertexShader, /flat out vec2 vCityMaterial/);
      assert.match(compiled.fragmentShader, /flat in vec2 vCityMaterial/);
    }
  }
  const base = mesh.material;
  CityView.prototype.inspectMesh.call(view, mesh, true);
  assert.equal(mesh.material.side, T.DoubleSide);
  const shader = { ...T.ShaderLib.standard, uniforms: {} };
  mesh.material.onBeforeCompile(shader, {});
  assert.match(shader.fragmentShader, /if \(!gl_FrontFacing\)/);
  assert.match(shader.fragmentShader, /float reference = q\.z - bias;/, 'reverse the reference bias with the depth comparison');
  assert.match(shader.fragmentShader, /citySunVisibility = receiveShadow \? cityShadow\(/);
  assert.equal(mesh.children[0].material.wireframe, true);
  assert.equal(mesh.children[0].geometry, mesh.geometry);
  CityView.prototype.inspectMesh.call(view, mesh, false);
  assert.equal(mesh.children[0].visible, false);
  assert.equal(mesh.material, base);
  shadowMap.needsUpdate = false;
  view.cx += 13;
  view.position(chunk.mesh);
  view.city.updateMatrixWorld(true);
  assert.equal(frustum.intersectsObject(mesh), false);
  CityView.prototype.drop.call(view, chunk);
  assert.equal(shadowMap.needsUpdate, false, 'dropping offscreen packed geometry leaves the cached shadow intact');
  const skyline = { cx: view.cx, cy: view.cy, cz: view.cz, skyline: true };
  CityView.prototype.install.call(view, skyline, geometry);
  assert.ok(skyline.mesh.foldlightParts.every(part => !part.castShadow));
  assert.equal(shadowMap.needsUpdate, false, 'skyline geometry never invalidates the nearby shadow map');
  CityView.prototype.drop.call(view, skyline);
  view.instances?.dispose();
});

test('vista range is capped and falls back to the preview range', () => {
  const view = Object.assign(Object.create(CityView.prototype), { dayFar: 146, maxDayFar: 270 });
  view.setVista(999);
  assert.equal(view.vistaFar, 270);
  assert.equal(view.dirty, true);
  view.sceneChanged = view.dirty = false;
  view.setVista(270);
  assert.equal(view.dirty, false, 'same fog range does not request another draw');
  view.setVista(0);
  assert.equal(view.vistaFar, 146);
  assert.equal(view.sceneChanged, true);
});

test('grade sections share GPU buffers and only reorder complete triangles', () => {
  // Dense facades supply all four quadrants without depending on a particular WFC layout.
  const district = { seed, cx: 0, cz: 0, cy: 0, cells: Array.from({ length: 5 * SIZE ** 2 }, (_, i) =>
    ({ kind: 'room', x: i % SIZE, y: Math.floor(i / SIZE ** 2), z: Math.floor(i / SIZE) % SIZE, ports: 0, dir: 0 }))
    .filter(c => !((c.x + c.z) & 1)) };
  const { geometry, chunk } = generate({ seed, cx: 0, cz: 0, detail: true }, { *get() { return district; } });
  const raw = rawMesh(district, { detail: true, packed: true });
  const { sections, index, position } = geometry;
  assert.equal(sections?.length, 32, 'one section per populated quadrant');
  assert.equal(index.length, raw.index.length);
  const cursor = Int32Array.from({ length: 4 }, (_, q) => sections[q * 8]);
  const split = WIDTH * POSITION_SCALE * 1.5;
  for (let i = 0; i < raw.index.length; i += 3) {
    const [a, b, c] = [raw.index[i] * 3, raw.index[i + 1] * 3, raw.index[i + 2] * 3];
    const q = Number(position[a] + position[b] + position[c] >= split) |
      (Number(position[a + 2] + position[b + 2] + position[c + 2] >= split) << 1);
    for (let j = 0; j < 3; j++) if (index[cursor[q]++] !== raw.index[i + j]) assert.fail(`changed triangle ${i / 3}`);
  }
  const view = { cx: 0, cy: 0, cz: 0, city: new T.Group(), position: CityView.prototype.position,
    material: cityMaterial(), ornamentMaterial: cityMaterial({}, false, true), renderer: { shadowMap: { needsUpdate: false } } };
  CityView.prototype.install.call(view, chunk, geometry);
  const parts = chunk.mesh.foldlightParts.filter(part => !part.isInstancedMesh);
  assert.equal(parts.length, 4);
  const shared = parts[0].geometry;
  for (const [q, part] of parts.entries()) {
    const g = part.geometry, offset = sections[q * 8], count = sections[q * 8 + 1];
    assert.equal(cursor[q], offset + count);
    assert.deepEqual(g.drawRange, { start: offset, count });
    for (const name of ['position', 'normal', 'ambient', 'packedLight', 'packedMaterial']) {
      assert.ok(g.getAttribute(name));
      assert.equal(g.getAttribute(name), shared.getAttribute(name));
    }
    assert.equal(g.getIndex(), shared.getIndex());
    assert.ok(g.boundingBox.getSize(new T.Vector3()).x < WIDTH * .75);
    assert.equal(part.castShadow, true);
  }
  CityView.prototype.drop.call(view, chunk);
  assert.equal(view.city.children.length, 0);
  view.instances?.dispose();
});

test('near-plane corners cannot extend beyond the eye clearance', () => {
  for (const [fov, aspect] of [[53, 16 / 10], [53, 32 / 9], [82, 9 / 16]]) {
    const near = playerNearPlane(fov, aspect), tangent = Math.tan(fov * Math.PI / 360);
    assert.ok(near > .05 && near < .14);
    assert.ok(near * Math.hypot(1, tangent, tangent * aspect) + .02 < .15);
  }
});

test('packed writer refuses overflow instead of wrapping a render vertex', () => {
  const writer = new MeshWriter(false, false, 1, true);
  assert.throws(() => writer.box(140, 0, 0, 141, 1, 1), /outside packed range/);
});

test('the shared packed writer stays opt-in for Foldlight lighting and instances', () => {
  // Infinite Castle uses this constructor shape and writes its own palette/lamp metadata.
  const writer = new MeshWriter(true, true, 1, true);
  writer.materials = new Uint8Array(24).fill(25);
  writer.lamps.push(1, 2, 3, 1);
  writer.box(0, 0, 0, 2, 1, 2);
  writer.floor(0, 0, 2, 2, 1);
  writer.obstruction(0, 0, 0, 2, 1, 2);
  const mesh = writer.finish();
  assert.ok(mesh.position instanceof Int16Array && mesh.normal instanceof Int8Array && mesh.index instanceof Uint16Array);
  assert.ok(writer.materials.every(code => code === 25));
  assert.ok(mesh.ambient.every(value => value === 255));
  assert.deepEqual([...mesh.bounds], [0, 0, 0, 2, 1, 2]);
  assert.deepEqual([...mesh.floors], [0, 0, 2, 2, 1, 1, 0]);
  assert.deepEqual([...mesh.boxes], [0, 0, 0, 2, 1, 2]);
  assert.deepEqual([...mesh.lamps], [1, 2, 3, 1]);
  for (const field of ['light', 'material', 'instances', 'waterBounds']) assert.equal(Object.hasOwn(mesh, field), false);
});
