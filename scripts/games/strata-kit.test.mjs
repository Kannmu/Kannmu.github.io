import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Box3, Color, Fog, Group, Matrix4, Vector3 } from '../../docs/assets/vendor/three/three.module.js';
import { TILE, LEVEL, WIDTH, generateDistrict } from '../../docs/games/foldlight/world.js';
import { buildGeometry, buildGeometrySteps, lampSitesForCell } from '../../docs/games/foldlight/kit.js';
import { INSTANCE_TRANSFORM_STRIDE, MeshWriter, SURFACE } from '../../docs/games/foldlight/kit-mesh.js';
import { KitInstances } from '../../docs/games/foldlight/kit-instances.js';
import { emitInstanceShape, windowWall } from '../../docs/games/foldlight/kit-architecture.js';
import { buildWorldLight } from '../../docs/games/foldlight/world-light.js';
import { cityMaterial } from '../../docs/games/foldlight/city-material.js';
import { generate, packetBuffers } from '../../docs/games/foldlight/district-mesh.js';
import { CityView, FrameQuality, resolutionCap, resolutionScale } from '../../docs/games/foldlight/city-view.js';
import { LINTEL, ROOFS } from '../../docs/games/foldlight/world-grammar.js';

const cell = (kind, x, y, z, ports = 0, rails = 0, dir = 0, feature) => ({kind,x,y,z,ports,rails,dir,feature});
const district = (cells, style = 0) => ({ cells, style, seed: 'Strata kit test' });
const meshArrays = mesh => [...Object.values(mesh).filter(ArrayBuffer.isView),
  ...(mesh.instances ?? []).flatMap(({ transform, appearance }) => [transform, appearance])];
const at = (mesh, index) => mesh.position.subarray(index * 3, index * 3 + 3);
const minus = (a, b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const row = function* (array, stride) { for (let i = 0; i < array.length; i += stride) yield array.subarray(i, i + stride); };
const ties = (a,b) => Math.abs(a-b) < 1e-5;

test('resolution preserves full 4K and phone pixels where they fit and has a sharpness floor', () => {
  assert.equal(resolutionCap(3840, 2160, 1, false, 8192), 1);
  assert.equal(resolutionCap(390, 844, 3, true, 8192), 3);
  assert.equal(resolutionCap(1600, 1200, 2, false, 2048), 1.28);
  assert.equal(resolutionScale(1, 3), 1);
  assert.equal(resolutionScale(.8, 3), .8);
  assert.equal(resolutionScale(2, 1), 1.84);
});

test('adaptive resolution ignores isolated stalls and recovers after a sustained fast window', () => {
  const quality = new FrameQuality();
  let now = 1;
  const push = (n, frame) => { for (let i = 0; i < n; i++) quality.observe(now += frame, true); };
  push(24, 16); push(1, 140); push(24, 16);
  assert.equal(quality.tier, 0);
  quality.reset(); push(20, 42);
  assert.equal(quality.tier, 1);
  push(60, 28); assert.equal(quality.tier, 1);
  quality.reset(); push(90, 16); assert.equal(quality.tier, 1);
  push(30, 16); assert.equal(quality.tier, 0);
});

test('a queued resize and a quality change can only resize before a completed draw', () => {
  const camera = { position: new Vector3(), updateProjectionMatrix() {} };
  const canvas = { width: 300, height: 150, clientWidth: 800, clientHeight: 450 };
  const events = [];
  const daylight = new Color(0xd6e0e8);
  const view = Object.assign(Object.create(CityView.prototype), {
    canvas, camera, bufferLimit: 8192, worldY: 0, coarse: false, daylight, deepFog: new Color(0x454c54),
    scene: { background: daylight.clone(), fog: new Fog(daylight, 74, 176) }, dayNear: 74, dayFar: 176,
    sky: {}, city: { children: [] }, environmentSky: 0,
    lighting: { time: { value: 0 }, skyEnabled: { value: false } },
    visibilityFrom: new Vector3(Infinity, 0, 0), shadowFocus: new Vector3(), quality: new FrameQuality(),
    renderer: { shadowMap: {}, setDrawingBufferSize(w, h) { events.push('size'); Object.assign(canvas, { width: w, height: h }); },
      render() { events.push('render'); } },
  });
  view.resize();
  assert.deepEqual(events, []);
  view.draw(1);
  assert.deepEqual(events, ['size', 'render']);
  events.length = 0;
  view.quality.observe = () => { view.quality.tier = 1; return true; };
  view.cap = 2;
  view.draw(2);
  view.dirty = true;
  view.draw(3);
  assert.deepEqual(events, ['size', 'render']);
  assert.equal(view.dirty, true);
  view.draw(4);
  assert.deepEqual(events, ['size', 'render', 'size', 'render']);
});

function hit(mesh, origin, direction, reach) {
  // Double-sided Moller-Trumbore detects any stray stone in the swept opening.
  for (let i = 0; i < mesh.index.length; i += 3) {
    const a = at(mesh, mesh.index[i]), b = at(mesh, mesh.index[i+1]), c = at(mesh, mesh.index[i+2]);
    const e1 = minus(b,a), e2 = minus(c,a), p = cross(direction,e2), det = dot(e1,p);
    if (Math.abs(det) < 1e-8) continue;
    const t = minus(origin,a), u = dot(t,p) / det;
    if (u < -1e-7 || u > 1 + 1e-7) continue;
    const q = cross(t,e1), v = dot(direction,q) / det;
    if (v < -1e-7 || u + v > 1 + 1e-7) continue;
    const distance = dot(e2,q) / det;
    if (distance > 1e-7 && distance < reach) return true;
  }
  return false;
}

function blocked(mesh, x, z, foot, height = 1.62) {
  for (const [x0,y0,z0,x1,y1,z1] of row(mesh.boxes,6)) {
    if (x > x0 && x < x1 && z > z0 && z < z1 && foot + .015 < y1 && foot + height > y0) return true;
  }
  return false;
}

test('masonry portal is a mesh opening with clear jamb spacing and ceiling collision', () => {
  const input = district([cell('room',1,0,1,5),cell('street',1,0,0,4),cell('street',1,0,2,1)]);
  for (const detail of [true, false]) {
    const m = buildGeometry(input,{detail,collision:true});
    for (const stripe of [-1.25,0,1.25]) {
      assert.equal(hit(m,[12+stripe,1.60,7],[0,0,1],2),false);
      assert.equal(blocked(m,12+stripe,8.30,0),false);
    }
    assert.equal(hit(m,[10.28,1.60,7],[0,0,1],2),true);
    assert.equal(hit(m,[12,3.70,7],[0,0,1],2),true);
    assert.equal(hit(m,[12,2.50,12],[0,1,0],2),true);
    assert.equal(blocked(m,10.28,8.30,0),true);
    assert.equal(blocked(m,12,12,3.7,0.7),true);
    assert.equal(blocked(m,12,12,0),false);
  }
});

test('true stair treads, one ascending collision slope and unobstructed heads in all four directions', () => {
  const axes = [[0,0,-1],[1,0,0],[0,0,1],[-1,0,0]];
  for (let dir=0;dir<4;dir++) {
    const axis = axes[dir], rails = 15 & ~(1 << dir) & ~(1 << ((dir+2)&3));
    const m = buildGeometry(district([cell('stair',1,0,1,1 << ((dir+2)&3),rails,dir),
      cell('landing',1,1,1,1<<dir,rails,dir)]));
    assert.equal(m.floors.length,35);
    const [left,right,entry,ramp,exit] = [...row(m.floors,7)];
    assert.ok(ties(left[4],-.022) && ties(right[4],-.022), 'both side plinths are solid');
    assert.ok([entry,ramp,exit].every(f => f[6] === dir));
    assert.ok(ties(entry[4],0) && ties(entry[5],0));
    assert.ok(ties(ramp[4],0) && ties(ramp[5],LEVEL));
    assert.ok(ties(exit[4],LEVEL) && ties(exit[5],LEVEL));
    assert.equal(hit(m,[12-axis[2]*3,.06,12+axis[0]*3],[0,-1,0],.20),true,'grade closes beside a stair');
    assert.equal(hit(m,[3,0,3],[0,-1,0],LEVEL*2+1),true,'bedrock closes sightlines below the city');
    const treadHeights = new Set();
    let risers = 0;
    for (let i=0;i<m.position.length/3;i++) {
      const point = at(m,i), normal = m.normal.subarray(i*3,i*3+3);
      if (normal[1] === 127 && ties(Math.abs(point[dir & 1 ? 2 : 0] - 12), 1.78) && point[1] >= 0) treadHeights.add(point[1]);
      if (dot(axis,normal) === -127 && point[1] < LEVEL) risers++;
    }
    const heights = [...treadHeights].sort((a,b) => a-b);
    assert.equal(heights.length,21);
    for(let i=1;i<heights.length;i++) assert.ok(heights[i]-heights[i-1] >= .20 && heights[i]-heights[i-1] <= .22);
    assert.ok(risers >= 80);
    for(let t=.03;t<1;t+=.09) {
      const foot = LEVEL * Math.max(0, Math.min(1, (t * TILE - .46) / (TILE - .92)));
      assert.equal(blocked(m,12+axis[0]*(t-.5)*TILE,12+axis[2]*(t-.5)*TILE,foot),false);
    }
  }
});

test('raised bridge has a real supporting arch but leaves both lower court axes open', () => {
  const m = buildGeometry(district([cell('court',1,0,1,15),cell('bridge',1,1,1,10,5,1)]));
  assert.equal(hit(m,[12,1.5,7],[0,0,1],10),false);
  assert.equal(hit(m,[7,1.5,12],[1,0,0],10),false);
  assert.equal(hit(m,[8.62,1.5,7],[0,0,1],10),true);
  assert.equal(hit(m,[12,3.75,7],[0,0,1],10),true);
  assert.equal(blocked(m,12,10,0),false);
  assert.equal(blocked(m,8.62,9.72,0),true);
});

test('adjacent canal tiles share a water lane instead of a dividing curb', () => {
  const m = buildGeometry(district([cell('canal',1,0,1),cell('canal',2,0,1)]));
  assert.equal(hit(m,[15.5,-.10,12],[1,0,0],1),false);
  assert.equal(hit(m,[16,-.02,12],[0,-1,0],.45),true);
  assert.equal(blocked(m,16.20,12,-.4),false);
  assert.equal(blocked(m,16.20,8.25,-.4),true);
  assert.ok([...row(m.floors,7)].some(f => ties(f[4],-.70) && f[2] === 16), 'the visible canal bed catches a falling player');
});

test('basements have real walls, lids and corners; only a marked light well sees the sky', () => {
  const y = -LEVEL;
  for (const detail of [true, false]) {
    for (const kind of ['court', 'gallery', 'room']) {
      const m = buildGeometry(district([cell(kind,1,-1,1)]), {detail,collision:true});
      for (const h of [.075, 1.65, 3.75]) {
        for (const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1],[.707,.707],[-.707,-.707]]) {
          assert.ok(hit(m,[12,y+h,12],[dx,0,dz],6), `${kind} must not leak at height ${h}`);
        }
      }
      assert.equal(hit(m,[12,y+1.65,12],[0,1,0],LEVEL),true);
      assert.equal(hit(m,[12,y+1.65,12],[0,-1,0],LEVEL),true);
      assert.equal(blocked(m,8.25,12,y),true);
    }
    const well = buildGeometry(district([{ ...cell('court',1,-1,1),openSky:true },cell('bridge',1,1,1,5,10,0)]), {detail});
    assert.equal(hit(well,[9,y+1.65,12],[0,1,0],12),false,'open sky at the side of the bridge');
    assert.equal(hit(well,[12,1,12],[1,0,0],8),false,'no unsupported pier hangs down from the bridge');
    assert.equal(hit(well,[12,2.4,12],[0,1,0],2.5),true,'the bridge still has a continuous deck');
  }
});

test('both sides of a buried district edge share a clear aperture and closed shoulders', () => {
  const a = district([cell('gallery',8,-1,1,2)],1), b = district([cell('gallery',0,-1,1,8)],2);
  const y = -LEVEL;
  for (const detail of [true,false]) {
    const west = buildGeometry(a,{detail,collision:true}), east = buildGeometry(b,{detail:!detail,collision:true});
    for (const offset of [-1.25, 0, 1.25]) {
      assert.equal(hit(west,[WIDTH-1,y+1.65,12+offset],[1,0,0],2),false);
      assert.equal(hit(east,[-1,y+1.65,12+offset],[1,0,0],2),false);
    }
    for (const h of [.09, 1.65, 3.70]) {
      assert.equal(hit(west,[WIDTH-1,y+h,9],[1,0,0],2),true);
      assert.equal(hit(east,[-1,y+h,9],[1,0,0],2),true);
    }
  }
});

test('typed lintels and roof variants have geometric silhouettes, not color-only swaps', () => {
  const input = district([{...cell('room',1,0,1,2),typed:2,frontage:LINTEL},
    {...cell('room',2,0,1,8),typed:8,frontage:LINTEL}]);
  const wall = buildGeometry(input);
  assert.equal(hit(wall,[14,2.5,12],[1,0,0],4),false);
  assert.equal(hit(wall,[14,2.8,12],[1,0,0],4),true);
  for (const [form] of ROOFS) {
    const fixture = district([{...cell('roof',1,1,1),form,variant:1}]);
    const near = buildGeometry(fixture), far = buildGeometry(fixture,{detail:false});
    assert.equal(near.bounds[4],far.bounds[4],`height changes at LOD for ${form}`);
    assert.equal(hit(near,[12,LEVEL-.7,12],[0,1,0],1),true);
  }
});

test('typed outputs transfer with correct winding and scalar contact, light and material channels', () => {
  const scene = district([cell('court',1,0,1,15,0,0,'fountain'),cell('room',2,0,1),cell('roof',2,1,1),
    cell('canal',1,0,2,0,0,0,'basin'),cell('gallery',2,-1,2,15,0,0,'vault')],0);
  const options = { light: buildWorldLight(scene, lampSitesForCell) };
  const g = buildGeometry(scene, options);
  assert.ok(g.position instanceof Float32Array && g.normal instanceof Int8Array);
  assert.ok(g.index instanceof Uint16Array);
  for (const attr of [g.ambient, g.light, g.material]) {
    assert.ok(attr instanceof Uint8Array);
    assert.equal(attr.length * 3, g.position.length);
  }
  assert.ok(!Object.hasOwn(g, 'surface') && !Object.hasOwn(g, 'tint'));
  for (let i = 0; i < g.index.length; i += 3) {
    const j = g.index[i], a = at(g,j), b = at(g,g.index[i+1]), c = at(g,g.index[i+2]);
    assert.ok(a.every(Number.isFinite) && b.every(Number.isFinite) && c.every(Number.isFinite));
    const measured = cross(minus(b,a),minus(c,a));
    assert.ok(dot(measured,g.normal.subarray(j*3,j*3+3))>1e-9,`bad winding or area at triangle ${i/3}`);
  }
  for (const [x0,y0,z0,x1,y1,z1] of row(g.boxes,6)) assert.ok(x0 < x1 && y0 < y1 && z0 < z1);
  const buffers = meshArrays(g).map(a => a.buffer);
  const copied = structuredClone(g,{ transfer: buffers });
  assert.ok(buffers.every(b => b.byteLength === 0));
  assert.deepEqual(copied, buildGeometry(scene, options));
});

test('arched apertures preserve their through opening, solid sill and collision in both LODs', () => {
  const frame = (u, y, v) => [u, y, v];
  for (const detail of [true, false]) {
    const writer = new MeshWriter(detail, true, 1);
    windowWall(writer, frame, 0, TILE, 0, LEVEL - .26, .05, .58, 0);
    const g = writer.finish();
    const through = (x, y, reach = 2) => hit(g, [x, y, -.5], [0, 0, 1], reach);
    assert.equal(through(2, 2.67), false, 'arch heart remains open');
    assert.equal(hit(g, [2, 2.67, .9], [0, 0, -1], 2), false, 'opening is clear from the back too');
    assert.equal(through(2.62, 2.67), true, 'arch shoulders have real mass');
    assert.equal(through(2, .75), true, 'sill is solid');
    assert.equal(hit(g, [2, 1.55, .4], [1, 0, 0], 1), true, 'reveal extends into the wall');
    assert.equal(blocked(g, 2, .32, 0), true, 'window is not a new walkable portal');
    assert.equal(blocked(g, 2, .32, 1.25, 1.30), false, 'no collision pane blocks the actual opening');
    assert.equal(blocked(g, 2.62, .32, 2.60, .12), true, 'collision follows the real shoulder');
  }
});

test('deep and tall modules fit the actual render bounds; progressive output is unchanged', () => {
  const input = district([cell('room', 1, -2, 1), cell('canal', 2, -2, 1),
    cell('stair', 1, -1, 2, 1, 10, 2), cell('landing', 1, 0, 2, 4, 10, 2),
    cell('tower', 4, 29, 4, 0, 0), cell('roof', 4, 30, 4)]);
  const steps = buildGeometrySteps(input);
  let yields = 0;
  let complete = steps.next();
  for (; !complete.done; complete = steps.next()) yields++;
  assert.ok(yields > 1, 'meshing should yield across multiple chunks of work');
  const g = complete.value;
  assert.deepEqual(g, buildGeometry(input));
  assert.equal(hit(g, [3, -2 * LEVEL, 3], [0, -1, 0], 1.01), true, 'bedrock sits under the deepest playable level');

  const chunk = { cx: 0, cz: 0, detail: true };
  const view = { cx: 0, cy: 0, cz: 0, position: CityView.prototype.position, city: new Group(),
    material: cityMaterial(), ornamentMaterial: cityMaterial({}, false, true), renderer: { shadowMap: {} } };
  CityView.prototype.install.call(view, chunk, g);
  const parts = chunk.mesh.foldlightParts;
  const { boundingSphere, boundingBox } = parts.find(part => !part.isInstancedMesh).geometry;
  for (const part of parts) assert.ok(chunk.mesh.userData.bounds.containsBox(part.boundingBox ?? part.geometry.boundingBox));
  assert.ok(boundingBox.max.y > 30 * LEVEL);
  assert.ok(boundingBox.min.y < -2 * LEVEL - .85);
  for (const [x, y, z] of row(g.position, 3)) {
    const { center, radius } = boundingSphere;
    assert.ok(Math.hypot(x - center.x, y - center.y, z - center.z) <= radius + 1e-5);
  }
  CityView.prototype.drop.call(view, chunk);
  view.instances?.dispose();
  view.material.dispose();
  view.ornamentMaterial.dispose();
});

test('baked vault light sources sit inside their rendered lanterns on each floor and in both LODs', () => {
  const input = district([cell('gallery', 1, -2, 1, 0, 0, 0, 'vault'),
    cell('gallery', 1, -1, 1, 0, 0, 0, 'vault'), cell('gallery', 1, 0, 1, 0, 0, 0, 'vault')]);
  const sites = input.cells.flatMap(floor => {
    const sources = lampSitesForCell(floor);
    assert.equal(sources.length, 2);
    assert.ok(sources.every(([, y, , strength]) => Math.floor(y / LEVEL) === floor.y && strength === 15));
    return sources;
  });
  const light = buildWorldLight(input, lampSitesForCell);
  const templates = new KitInstances(), material = cityMaterial();
  const batches = [];
  for (const detail of [true, false]) {
    const g = buildGeometry(input, { detail, light });
    const batch = g.instances.find(({ id }) => id === 'lamp');
    assert.ok(batch && !batch.fade, 'collision-bearing fixtures keep their full silhouette');
    const lamps = templates.create(batch, material);
    batches.push(lamps);
    assert.equal(lamps.count, sites.length);
    assert.equal(g.material.some(value => (value & 15) === SURFACE.EMISSIVE), false, 'the lanterns are not duplicated in the static mesh');
    const p = lamps.geometry.getAttribute('position'), m = lamps.geometry.getAttribute('packedMaterial');
    const bounds = new Box3(), mat = new Matrix4(), point = new Vector3();
    for (let i = 0; i < p.count; i++) if ((m.getX(i) & 15) === SURFACE.EMISSIVE) bounds.expandByPoint(point.fromBufferAttribute(p, i));
    assert.ok(!bounds.isEmpty());
    const unmatched = sites.map(([x, y, z]) => new Vector3(x, y, z));
    for (let i = 0; i < lamps.count; i++) {
      lamps.getMatrixAt(i, mat);
      const worldGlow = bounds.clone().applyMatrix4(mat), center = worldGlow.getCenter(point);
      const match = unmatched.findIndex(source => source.distanceTo(center) < 1e-5);
      assert.notEqual(match, -1, 'each baked source is at the center of a distinct glowing box');
      unmatched.splice(match, 1);
    }
    assert.equal(unmatched.length, 0);
  }
  assert.equal(batches[0].geometry, batches[1].geometry, 'the GPU template is shared across LODs');
  for (const batch of batches) batch.dispose();
  templates.dispose();
  material.dispose();
});

test('near and outline keep the same load-bearing skeleton while rendering repeated kit pieces as instances', () => {
  const cells = [cell('room', 1, 0, 1, 2), cell('room', 2, 0, 1, 8),
    cell('roof', 1, 1, 1), cell('roof', 2, 1, 1), cell('terrace', 3, 1, 1, 0, 5)];
  const input = { ...district(cells), cx: 0, cz: 0, cy: 0 };
  const light = buildWorldLight(input, lampSitesForCell);
  const near = buildGeometry(input, { detail: true, light, collision: true });
  const outline = buildGeometry(input, { detail: false, light, collision: true });
  for (const mesh of [near, outline]) {
    assert.equal(hit(mesh, [12, 1.7, 12], [1, 0, 0], 8), false, 'the masonry portal stays open');
    assert.equal(hit(mesh, [12, 3.8, 12], [1, 0, 0], 8), true, 'the lintel remains');
    assert.equal(hit(mesh, [12, 2.5, 12], [0, 1, 0], 2), true, 'the deck remains');
    assert.equal(blocked(mesh, 16, 12, 0), false);
    assert.equal(blocked(mesh, 16, 9.5, 0), true);
    assert.equal(hit(mesh, [28, LEVEL + .94, 7.5], [0, 0, 1], 1), true, 'the top rail remains');
    assert.equal(blocked(mesh, 28, 8.2, LEVEL), true, 'the rail blocks independently of decorative instances');
  }
  const instanceSize = mesh => mesh.instances?.find(({ id }) => id === 'baluster')?.transform.length ?? 0;
  assert.ok(instanceSize(near) > INSTANCE_TRANSFORM_STRIDE);
  assert.ok(instanceSize(outline) <= instanceSize(near));
});

test('generated styles keep bounded district mesh budgets and useful far silhouettes', t => {
  const templateTriangles = new Map();
  function triangles(geometry) {
    let count = geometry.index.length / 3;
    // Sharing template buffers saves transfer bytes, not the triangles drawn for each instance.
    for (const { id, transform } of geometry.instances ?? []) {
      if (!templateTriangles.has(id)) {
        const writer = new MeshWriter(false, false, 1);
        emitInstanceShape(writer, id);
        templateTriangles.set(id, writer.finish().index.length / 3);
      }
      count += templateTriangles.get(id) * transform.length / INSTANCE_TRANSFORM_STRIDE;
    }
    return count;
  }
  const measure = packet => packetBuffers(packet).reduce((sum, buffer) => sum + buffer.byteLength, 0);
  const styles = new Map();
  for (let x = -12; styles.size < 4 && x < 12; x++) {
    const d = generateDistrict('Strata Courts',x,0);
    styles.set(d.style, d);
  }
  assert.equal(styles.size, 4);
  const overBudget = [];
  for (const d of styles.values()) {
    const submit = detail => generate({ seed: d.seed, cx: d.cx, cz: d.cz, detail }, { *get() { return d; } });
    const start = performance.now(), near = submit(true), nearMs = performance.now() - start;
    const farStart = performance.now(), far = submit(false), farMs = performance.now() - farStart;
    const nearBytes = measure(near), farBytes = measure(far);
    const nearTriangles = triangles(near.geometry), farTriangles = triangles(far.geometry);
    const stats = JSON.stringify({ style: d.style, cells: d.cells.length, near: { triangles: nearTriangles, bytes: nearBytes, ms: +nearMs.toFixed(1) },
      far: { triangles: farTriangles, bytes: farBytes, ms: +farMs.toFixed(1) } });
    t.diagnostic(stats);
    assert.ok(near.chunk.boxes.length > 0 && near.chunk.floors.length > 0);
    assert.equal(far.chunk.boxes, undefined);
    assert.equal(far.chunk.floors, undefined);
    if (nearTriangles >= 108_000 || nearBytes >= 4_600_000 ||
      farTriangles >= 37_500 || farBytes >= 1_450_000 || farBytes >= nearBytes * .43) overBudget.push(stats);
    assert.ok(far.geometry.position.length / 3 > 10000, stats);
  }
  assert.equal(overBudget.length, 0, `District mesh budgets exceeded:\n${overBudget.join('\n')}`);
});
