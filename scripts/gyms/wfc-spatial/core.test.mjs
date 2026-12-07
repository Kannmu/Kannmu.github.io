import test from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../docs/gyms/wfc-spatial/core/rng.js';
import { createWorld } from '../../../docs/gyms/wfc-spatial/core/wfc-world.js';
import { createNavGraph } from '../../../docs/gyms/wfc-spatial/core/navgraph.js';
import { EYE_HEIGHT, MAX_SUBSTEP, PLAYER_RADIUS, lineOfSight, move, raycast } from '../../../docs/gyms/wfc-spatial/core/physics.js';

const curriculum = { grid: [5, 5, 3], extent: 'bounded', topology: {
  loop_ratio: .55, dead_end_ratio: .25, atrium_ratio: .16, vertical_connectivity: .65,
}, geometry: { occlusion_density: .25, partition_density: .3 }, visual: { aliasing: .2, landmark_density: .2 } };
const same = (a, b) => assert.deepEqual(a, b);

test('seeded random streams and tile geometry are deterministic', () => {
  const a = createRng('repeatable', 42), b = createRng('repeatable', 42);
  same(Array.from({ length: 40 }, () => a.uint32()), Array.from({ length: 40 }, () => b.uint32()));
  const left = createWorld('repeatable', curriculum), right = createWorld('repeatable', curriculum);
  same(left.generatedChunkIds, ['0,0']);
  same(left.spawn, right.spawn);
  same(left.geometry.surfaces, right.geometry.surfaces);
  same(left.geometry.blockers, right.geometry.blockers);
});

test('WFC sockets agree and all generated walk cells are geodesically connected', () => {
  const world = createWorld('topology-17', curriculum), nav = createNavGraph(world);
  for (const cell of world.cells.values()) for (const id of cell.neighbors) {
    const neighbor = world.getCell(id);
    assert.ok(neighbor, `${cell.id} references missing ${id}`);
    assert.ok(neighbor.neighbors.includes(cell.id), `${cell.id} -> ${id} is one-way`);
  }
  const distances = nav.distancesFrom(world.spawn);
  assert.equal(distances.size, world.cells.size);
  assert.ok([...distances.values()].every(Number.isFinite));
  assert.ok([...nav.adjacency.values()].some(edges => edges.size > 1), 'expected optional loop edges');
  const sampled = [...world.cells.values()].filter((_, i) => i % 7 === 0).slice(0, 18);
  for (let i = 0; i + 1 < sampled.length; i++) {
    const from = sampled[i].center, target = sampled[i + 1].center;
    assert.ok(Math.abs(nav.distance(from, target) - nav.route(from, target).distance) < 1e-8);
  }
});

test('multi-storey ramp route is a walkable slope with floor transitions', () => {
  const world = createWorld('ramp-21', { ...curriculum, topology: { ...curriculum.topology, vertical_connectivity: .9 } });
  const nav = createNavGraph(world), link = world.rampLinks[0];
  assert.ok(link);
  const route = nav.route(link.a, link.b);
  assert.ok(Number.isFinite(route.distance) && route.waypoints.length >= 3);
  assert.deepEqual([route.cells[0], route.cells.at(-1)], [link.a, link.b]);
  let pose = { ...route.waypoints[0], yaw: 0, pitch: 0 }, changedFloor = false;
  for (const target of route.waypoints.slice(1)) {
    const dx = target.x - pose.x, dz = target.z - pose.z, horizontal = Math.hypot(dx, dz);
    if (horizontal < .005) continue;
    const result = move(world, { ...pose, yaw: Math.atan2(dx, -dz) * 180 / Math.PI }, { distance: horizontal, slide: true });
    assert.equal(result.kinematics.collided, false);
    changedFloor ||= result.kinematics.floor_changed;
    pose = result.pose;
  }
  assert.equal(world.cellAt(pose)?.id, link.b);
  assert.equal(pose.floor, world.getCell(link.b).floor);
  assert.ok(changedFloor);
});

test('movement sweeps small blockers without tunneling and permits escape from overlap', () => {
  const world = createWorld('collision-9', { ...curriculum, grid: [3, 3, 1], geometry: { occlusion_density: 0, partition_density: 0 }, visual: { landmark_density: 0 } });
  const cell = [...world.cells.values()].find(c => c.floor === 0 && c.kind === 'standard_room');
  assert.ok(cell);
  const start = { ...cell.center, yaw: 90, pitch: 0 };
  const obstacle = { x: start.x + 2, y: start.y, z: start.z, radius: .12, height: .38 };
  const result = move(world, start, { distance: 5, beacons: [obstacle] });
  assert.equal(result.kinematics.collided, true);
  assert.ok(result.kinematics.actual_dist < 2 && result.kinematics.actual_dist > 1.5);
  assert.ok(result.kinematics.collision_normal);
  const escape = move(world, { ...start, x: obstacle.x, z: obstacle.z }, { distance: 1, beacons: [obstacle] });
  assert.ok(escape.kinematics.actual_dist > .9);
  assert.equal(PLAYER_RADIUS, .22);
});

test('raycast reports earliest segment-local hit, physical distance and exact box identity', () => {
  const world = createWorld('ray-4', curriculum);
  const beacon = { id: 0xe00001, x: world.spawn.x + .75, y: world.spawn.y + .1, z: world.spawn.z, radius: .12, height: .38 };
  const from = { x: world.spawn.x - .75, y: world.spawn.y + .2, z: world.spawn.z };
  const to = { x: world.spawn.x + 2, y: world.spawn.y + .2, z: world.spawn.z };
  const hit = raycast(world, from, to, [beacon]);
  assert.ok(hit);
  assert.equal(hit.instanceId, beacon.id);
  assert.ok(hit.t > 0 && hit.t < 1);
  assert.ok(Math.abs(hit.distance - hit.t * Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z)) < 1e-9);
  assert.equal(lineOfSight(world, from, to, [beacon]), false);
  assert.ok(EYE_HEIGHT > 1.5);
});

test('unbounded chunks keep deterministic IDs when rebuilt from generated chunk IDs', () => {
  const config = { ...curriculum, grid: [3, 3, 2], extent: 'unbounded' };
  const grown = createWorld('chunks-6', config);
  grown.ensureChunks(['1,0', '0,1', '-1,0', '0,-1']);
  const restored = createWorld('chunks-6', config, grown.generatedChunkIds);
  same(restored.generatedChunkIds, grown.generatedChunkIds);
  const ids = world => world.geometry.surfaces.map(f => [f.cellId, f.semantic, f.instanceId, f.vertices]);
  same(ids(restored), ids(grown));
  const centers = [...grown.cells.values()].filter(c => c.floor === 0 && !c.rampLink);
  assert.ok(centers.length > 3);
});

test('remote positive and negative chunk hashes are independent of growth order', () => {
  const config = { ...curriculum, grid: [3, 3, 1], extent: 'unbounded' };
  const forward = createWorld('far-chunks', config);
  forward.ensureChunks(['1000000,-1000000']);
  forward.ensureChunks(['-1000000,1000000']);
  const reverse = createWorld('far-chunks', config);
  reverse.ensureChunks(['-1000000,1000000']);
  reverse.ensureChunks(['1000000,-1000000']);
  const signature = world => world.geometry.surfaces.map(face => [face.cellId, face.semantic, face.instanceId]);
  same(signature(reverse), signature(forward));
  assert.ok(forward.geometry.surfaces.every(face => Number.isInteger(face.instanceId) && face.instanceId > 0 && face.instanceId <= 0xdfffff));
  assert.ok(MAX_SUBSTEP <= .05);
});

test('unbounded growth closes a frontier before opening a generated neighbor', () => {
  const world = createWorld('frontier-3', { ...curriculum, grid: [3, 3, 2], extent: 'unbounded' });
  const frontier = world.geometry.blockers.find(b => b.kind === 'frontier' && b.minY > 0);
  assert.ok(frontier);
  const neighborChunk = frontier.minZ < 1 ? '0,-1' : frontier.maxZ > 17 ? '0,1' : frontier.minX < 1 ? '-1,0' : '1,0';
  const revision = world.revision;
  world.ensureChunks([neighborChunk]);
  assert.ok(world.revision > revision);
  assert.ok(!world.geometry.blockers.some(b => b.kind === 'frontier' && b.cellId === frontier.cellId && b.instanceId === frontier.instanceId));
  assert.ok(world.cells.size > 10);
});
