import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { generateDistrict, generateDistrictSteps, SIZE, TILE, LEVEL, WIDTH } from '../../docs/games/foldlight/world.js';
import { planVolume, moduleOptions } from '../../docs/games/foldlight/world-plan.js';
import { compatible, solveVolume, validateVolume } from '../../docs/games/foldlight/world-wfc.js';
import { MIN_Y, MAX_Y, HIGH_GATE_Y, LOW_GATE_Y, VOLUME, K, KIND_NAMES, coordinates, adjacent, index, randomFrom, seedHash } from '../../docs/games/foldlight/world-grid.js';
import { ARCH, LINTEL, LOGGIA, ROOFS } from '../../docs/games/foldlight/world-grammar.js';
import { buildGeometry } from '../../docs/games/foldlight/kit.js';
import { Land, Explorer, EYE } from '../../docs/games/foldlight/spatial.js';

const directions = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const back = (d) => (d + 2) % 4;
const at = (x, y, z) => `${x},${y},${z}`;
const key = ({ x, y, z }) => at(x, y, z);
const floor = ({ kind }) => !['roof', 'solid', 'canal', 'landing', 'canopy'].includes(kind);
const inside = (coord) => coord >= 0 && coord < SIZE;
const port = (cell, dir) => Boolean(cell?.ports & (1 << dir));
const cellMap = (d) => new Map(d.cells.map((cell) => [key(cell), cell]));
const sockets = (district, dir) => district.gates.filter((g) => g.dir === dir).map(({ x, y, z }) => [y, dir % 2 ? z : x]);

function checkedGraph(district) {
  const cells = cellMap(district);
  const graph = new Map(district.cells.filter(floor).map((cell) => [key(cell), []]));
  assert.equal(cells.size, district.cells.length, 'one occupant per cell');
  const gates = new Set(district.gates.map((g) => `${key(g)}:${g.dir}`));
  for (const cell of district.cells) {
    const { x, y, z, kind, dir, ports, rails } = cell;
    assert.ok(Number.isInteger(y) && y >= MIN_Y && y <= MAX_Y);
    assert.ok(Number.isInteger(x) && inside(x) && Number.isInteger(z) && inside(z));
    assert.equal(ports & rails, 0, 'no rail across a doorway');
    for (const [d, [dx, dz]] of directions.entries()) {
      const outside = !inside(x + dx) || !inside(z + dz);
      const opened = port(cell, d);
      if (outside) {
        assert.equal(opened, gates.has(`${key(cell)}:${d}`));
      if (opened) assert.ok(y === 0 && kind === 'street' || y === HIGH_GATE_Y && kind === 'terrace' || y === LOW_GATE_Y && kind === 'gallery');
        continue;
      }
      const next = cells.get(at(x + dx, y, z + dz));
      assert.equal(opened, port(next, back(d)), `matched local opening at ${key(cell)} facing ${d}`);
      if (opened && floor(cell) && floor(next)) graph.get(key(cell)).push(key(next));
    }
    if (kind === 'landing') {
      const step = cells.get(at(x, y - 1, z));
      assert.equal(step?.kind, 'stair');
      assert.equal(step.dir, dir);
      assert.equal(ports, 1 << dir);
      assert.equal(rails, 15 & ~(1 << dir) & ~(1 << back(dir)));
    } else if (kind === 'stair') {
      const [dx, dz] = directions[dir];
      const lower = cells.get(at(x - dx, y, z - dz));
      const head = cells.get(at(x, y + 1, z));
      const upper = cells.get(at(x + dx, y + 1, z + dz));
      assert.ok(lower && floor(lower) && port(lower, dir), 'accessible stair foot');
      assert.equal(ports, 1 << back(dir));
      assert.equal(head?.kind, 'landing');
      assert.equal(head.dir, dir);
      assert.ok(upper && floor(upper) && port(upper, back(dir)), 'accessible stair top');
      graph.get(key(cell)).push(key(upper));
      graph.get(key(upper)).push(key(cell));
    } else if (kind === 'core') {
      assert.equal(rails, 0);
      for (const delta of [-1, 1]) {
        const other = cells.get(at(x, y + delta, z));
        if (other?.kind === 'core') graph.get(key(cell)).push(key(other));
      }
    } else if (kind === 'solid' || kind === 'canal' || kind === 'roof') assert.equal(ports, 0);
    if (kind === 'bridge') {
      assert.equal(ports, (1 << dir) | (1 << back(dir)));
      assert.ok([undefined, 'court', 'canal'].includes(cells.get(at(x, y - 1, z))?.kind), 'bridge spans air, an open court or water');
      assert.equal(cells.has(at(x, y + 1, z)), false, 'bridge sees the open sky');
    }
  }
  return { graph, cells };
}

function reach(graph, origin, restrict = () => true) {
  const seen = new Set([origin]);
  const queue = [origin];
  for (let i = 0; i < queue.length; i++) for (const next of graph.get(queue[i])) {
    if (!seen.has(next) && restrict(next)) {
      seen.add(next);
      queue.push(next);
    }
  }
  return seen;
}

test('order independence and compatible edge sockets on all four sides at signed and far coordinates', (t) => {
  const samples = [[0, 0], [-1, -1], [-93, 517], [2 ** 40, -(2 ** 44)], [-(2 ** 32) - 8, 2 ** 32 + 17],
    ...Array.from({ length: 64 }, (_, n) => [n - 32, 27 - n * 13])];
  const seed = 'Strata Courts';
  const districts = samples.map(([x, z]) => generateDistrict(seed, x, z));
  const skyDirections = new Set(), buriedDirections = new Set();
  let sharedSky = 0, sharedBuried = 0;
  for (const district of districts.slice().reverse()) {
    const { cx, cz } = district;
    assert.deepEqual(generateDistrict(seed, cx, cz), district);
    assert.deepEqual(structuredClone(district), district);
    for (const [dir, [dx, dz]] of directions.entries()) {
      const here = sockets(district, dir);
      const grade = here.filter(([y]) => y === 0);
      assert.ok(grade.length === 1 || grade.length === 2);
      const there = generateDistrict(seed, cx + dx, cz + dz);
      assert.deepEqual(here, sockets(there, back(dir)));
      if (here.some(([y]) => y === HIGH_GATE_Y)) {
        sharedSky++;
        skyDirections.add(dir);
      }
      if (here.some(([y]) => y === LOW_GATE_Y)) {
        sharedBuried++;
        buriedDirections.add(dir);
      }
    }
  }
  assert.equal(skyDirections.size, 4);
  assert.equal(buriedDirections.size, 4);
  assert.notDeepEqual(districts[0].cells, generateDistrict(seed, 2 ** 32, 0).cells, 'no 32-bit period');
  t.diagnostic(`${samples.length * 4} matched edges, ${sharedSky} high crossings, ${sharedBuried} buried crossings`);
});

test('all walkable modules and ground gates remain connected across distinct spatial skeletons', (t) => {
  assert.equal(WIDTH, SIZE * TILE);
  const skeletons = new Set(), occupiedLevels = new Set(), walkableLevels = new Set(), footprints = new Set(), forms = new Set();
  let shallow = 0, deep = 0, usableThird = 0, crowns = 0, roofCounts = 0;
  for (let i = 0; i < 384; i++) {
    const district = generateDistrict(`court:${i}`, i - 192, -7 * i);
    const { graph, cells } = checkedGraph(district);
    const spawn = at(Math.floor(district.spawn.x / TILE), district.spawn.y / LEVEL, Math.floor(district.spawn.z / TILE));
    const plaza = key(district.center);
    const followed = reach(graph, plaza, (id) => cells.get(id).y === 0 && cells.get(id).kind !== 'stair');
    assert.equal(cells.get(plaza).kind, 'court');
    assert.equal(cells.get(spawn).kind, 'court');
    assert.ok(followed.has(spawn));
    for (const gate of district.gates.filter(({ y }) => y === 0)) {
      assert.ok(followed.has(key(gate)), 'the public district remains linked at grade');
    }
    assert.equal(reach(graph, spawn).size, graph.size, `${district.skeleton}: every floor belongs to the walking network`);
    assert.ok(district.cells.filter((cell) => cell.kind === 'stair').length >= 3);
    assert.ok(district.cells.some(({ y, kind }) => y >= 2 && (kind === 'terrace' || kind === 'tower')));
    const tall = district.cells.filter(({ y }) => y >= 3);
    if (tall.some(({ kind }) => kind === 'solid')) assert.ok(tall.some(floor), 'high masses have a usable route, not only solid cores');
    assert.equal(cells.get(key(district.landmarkCell))?.feature, district.landmarkId);
    if (district.skeleton === 'watercourt') assert.ok(district.cells.filter(({ kind }) => kind === 'canal').length >= 4);
    if (district.skeleton === 'lightwell') {
      assert.ok(district.cells.some(({ kind, x, y, z }) => kind === 'court' && y === -1 && !cells.has(at(x, 0, z))), 'sunken court opens to grade');
      assert.equal(district.landmarkCell.y, -2);
    }
    for (const cell of district.cells) {
      occupiedLevels.add(cell.y);
      if (cell.kind !== 'core' && floor(cell)) walkableLevels.add(cell.y);
      if (cell.form) forms.add(cell.form);
      if (cell.openSky) assert.ok(cell.y < 0 && district.skeleton === 'lightwell');
    }
    shallow += Number(district.cells.some(({ y }) => y === -1) && !district.cells.some(({ y }) => y === -2));
    deep += Number(district.cells.some(({ y }) => y === -2));
    usableThird += Number(district.cells.some((c) => c.y === 3 && floor(c)));
    crowns += Number(district.cells.some((c) => c.y === 4 && floor(c)));
    roofCounts += district.cells.filter(({ kind }) => kind === 'roof').length;
    skeletons.add(district.skeleton);
    footprints.add(district.cells.filter((c) => c.y > 0 && floor(c)).map((c) => `${key(c)}:${c.kind}:${c.ports}`).join('|'));
  }
  assert.deepEqual([...skeletons].sort(), ['garden', 'lightwell', 'ridge', 'watercourt']);
  assert.deepEqual([...walkableLevels].sort((a, b) => a - b), [-2, -1, 0, 1, 2, 3, 4]);
  assert.ok(shallow > 60 && deep > 60, `shallow/deep variety: ${shallow}/${deep}`);
  assert.ok(usableThird > 200 && crowns >= 10, `third/fourth floor variety: ${usableThird}/${crowns}`);
  assert.ok(roofCounts > 384 * 10);
  assert.ok(footprints.size > 374);
  assert.deepEqual([...forms].sort(), ROOFS.map(([form]) => form).sort());
  t.diagnostic(`${footprints.size} unique upper layouts, ${shallow} shallow crypts, ${deep} deep wells, ${usableThird}/${crowns} usable third/fourth storeys; occupied y=${[...occupiedLevels].sort((a, b) => a - b)}`);
});

test('six-face propagation selects structural alternatives and rejects incompatible frontage', () => {
  const mod = (kind, weight = 1, ports = 0) => ({ kind, dir: 0, weight, ports });
  assert.equal(compatible({ ports: 2, typed: 2, frontage: ARCH }, { ports: 8, typed: 8, frontage: LOGGIA }, 1, 1), false);
  assert.equal(compatible({ ports: 2, typed: 2, frontage: ARCH }, { ports: 8, typed: 8, frontage: ARCH }, 1, 1), true);
  assert.equal(compatible({ ports: 2, typed: 2, frontage: LINTEL }, { ports: 8, typed: 8, frontage: LINTEL }, 1, 1), true);
  assert.equal(compatible({ ports: 2, typed: 2, frontage: LINTEL }, { ports: 8, typed: 8, frontage: ARCH }, 1, 1), false);
  const origin = index(4, 1, 4);
  let choices = 0;
  for (let n = 1; n <= 64; n++) {
    const slots = Array.from({ length: VOLUME }, () => [mod(K.air)]);
    const lower = index(4, 0, 4);
    slots[lower] = [mod(K.street), mod(K.room, 25)];
    slots[origin] = [mod(K.air), mod(K.tower, 10, 15)];
    for (const [dir, [dx, dz]] of directions.entries()) {
      slots[index(4 + dx, 0, 4 + dz)] = [mod(K.room)];
      slots[index(4 + dx, 1, 4 + dz)] = [mod(K.air), mod(K.gallery, 5, 1 << back(dir))];
    }
    const cap = index(4, 2, 4);
    slots[cap] = [mod(K.air), mod(K.roof, 10)];
    const result = solveVolume(slots, randomFrom(n));
    assert.ok(validateVolume(result.modules));
    assert.equal(result.recovered, false);
    if (result.modules[origin].kind === K.tower) {
      choices++;
      assert.equal(result.modules[lower].kind, K.room);
      for (const [dx, dz] of directions) assert.equal(result.modules[index(4 + dx, 1, 4 + dz)].kind, K.gallery);
    } else assert.equal(result.modules[cap].kind, K.air);
  }
  assert.ok(choices > 45 && choices < 64, `weighted structural alternatives: ${choices}/64 towers`);
});

test('the last observation completes a legal wave instead of invoking the witness', () => {
  const air = {kind: K.air, ports: 0, dir: 0, weight: 1};
  const east = {kind: K.room, ports: 2, dir: 0, weight: 1};
  const west = {...east, ports: 8};
  const slots = Array.from({length: VOLUME}, () => [air]);
  slots[index(3, 0, 4)] = [air, east];
  slots[index(4, 0, 4)] = [west, air];
  const result = solveVolume(slots, randomFrom(1), 1);
  assert.equal(result.recovered, false);
  assert.ok(validateVolume(result.modules));

  const edge = index(SIZE - 1, 0, 4);
  const boundary = (i, d) => i === edge && d === 1 ? {kind: K.room} : undefined;
  const flat = Array.from({length: VOLUME}, () => air);
  flat[edge] = {...east, typed: 2, frontage: LINTEL};
  assert.equal(validateVolume(flat, boundary), false);
  flat[edge] = east;
  assert.equal(validateVolume(flat, boundary), true);
});

test('full solutions and intentionally exhausted legal witnesses preserve all six faces', (t) => {
  let optionalStairs = 0;
  for (let i = 0; i < 320; i++) {
    const s = seedHash(`recovery:${i}`);
    const rng = randomFrom(s);
    const plan = planVolume(s, -i, i * 13, rng, i % 4);
    const options = moduleOptions(plan.slots);
    const result = solveVolume(options, rng);
    const witness = solveVolume(options, rng, i % 2);
    assert.equal(witness.recovered, true);
    assert.ok(validateVolume(witness.modules), 'matched witness');
    assert.ok(validateVolume(result.modules), 'matched solved volume');
    const required = witness.modules.filter((module) => module.kind === K.stair).length;
    assert.ok(required >= 3);
    assert.equal(witness.modules[plan.center].kind, K.court);
    const cells = witness.modules.flatMap(({ kind, ports, dir }, slot) => kind === K.air ? [] : [{
      ...coordinates[slot], kind: KIND_NAMES[kind], ports, dir,
      rails: kind === K.stair || kind === K.landing ? 15 & ~(1 << dir) & ~(1 << back(dir)) : 0,
    }]);
    const gates = plan.gateCells.flatMap((slot) => directions.flatMap((_, dir) =>
      adjacent(slot, dir) < 0 && (witness.modules[slot].ports & (1 << dir)) ? [{ ...coordinates[slot], dir }] : []));
    const { graph } = checkedGraph({ cells, gates });
    assert.equal(reach(graph, key(coordinates[plan.spawn])).size, graph.size, 'witness keeps every floor reachable');
    optionalStairs += result.modules.filter((module) => module.kind === K.stair).length - required;
  }
  assert.ok(optionalStairs > 60);
  t.diagnostic(`${optionalStairs} extra stairs via optional topological modules`);
});

test('collision permits physical ascents, descents, doorways and three levels of crossings', (t) => {
  const stairDirections = new Set(), stairLevels = new Set(), crossedLevels = new Set();
  let stairRuns = 0, doors = 0, crossings = 0;
  for (let i = 0; i < 12; i++) {
    const seed = `walk-collision:${i}`;
    const district = generateDistrict(seed, 0, 0);
    const land = new Land();
    const put = (d) => land.put({ ...d, detail: true, geometry: buildGeometry(d, { detail: true, collision: true }) });
    put(district);
    const cells = cellMap(district);
    for (const cell of district.cells.filter((c) => floor(c) && !['stair', 'core'].includes(c.kind))) {
      for (const [dir, [dx, dz]] of directions.entries()) {
        const other = cells.get(at(cell.x + dx, cell.y, cell.z + dz));
        if (!port(cell, dir) || !other || !floor(other) || ['stair', 'core'].includes(other.kind)) continue;
        const explorer = new Explorer(land, { x: (cell.x + 0.5) * TILE + dx * 3, y: cell.y * LEVEL + EYE, z: (cell.z + 0.5) * TILE + dz * 3 });
        for (let s = 0; s < 25; s++) assert.ok(explorer.walk(dx * 0.08, dz * 0.08), `${seed}: closed portal at ${key(cell)} facing ${dir}`);
        doors++;
      }
    }
    for (const cell of district.cells.filter(({ kind }) => kind === 'stair')) {
      stairDirections.add(cell.dir);
      stairLevels.add(cell.y);
      const [dx, dz] = directions[cell.dir];
      const foot = { x: (cell.x + 0.5) * TILE - dx * (TILE / 2 + 0.8), z: (cell.z + 0.5) * TILE - dz * (TILE / 2 + 0.8) };
      for (const up of [true, false]) {
        const sign = up ? 1 : -1;
        const y = (cell.y + Number(!up)) * LEVEL + EYE;
        const run = up ? 0 : TILE + 1.6;
        const explorer = new Explorer(land, { x: foot.x + dx * run, y, z: foot.z + dz * run });
        for (let s = 0; s < 120; s++) {
          assert.ok(explorer.walk(sign * dx * 0.08, sign * dz * 0.08), `${seed}: stair ${key(cell)} ${up ? 'up' : 'down'} blocked at ${s}`);
        }
        assert.ok(Math.abs(explorer.y - (cell.y + Number(up)) * LEVEL - EYE) < 0.01);
        stairRuns++;
      }
    }
    for (const [dir, [dx, dz]] of directions.entries()) {
      put(generateDistrict(seed, dx, dz));
      for (const gate of district.gates.filter((gate) => gate.dir === dir)) {
        const y = gate.y * LEVEL + EYE;
        const explorer = new Explorer(land, { x: (gate.x + 0.5) * TILE + dx * 3.2, y, z: (gate.z + 0.5) * TILE + dz * 3.2 });
        for (let s = 0; s < 20; s++) assert.ok(explorer.walk(dx * 0.08, dz * 0.08), `${seed}: blocked gate ${key(gate)}`);
        assert.equal(land.at(explorer.x, explorer.z)?.cx, dx);
        assert.equal(land.at(explorer.x, explorer.z)?.cz, dz);
        assert.ok(Math.abs(explorer.y - y) < 0.01);
        crossedLevels.add(gate.y);
        crossings++;
      }
    }
  }
  assert.deepEqual([...stairDirections].sort(), [0, 1, 2, 3]);
  assert.deepEqual([...stairLevels].sort((a, b) => a - b), [-2, -1, 0, 1, 2, 3]);
  assert.deepEqual([...crossedLevels].sort((a, b) => a - b), [LOW_GATE_Y, 0, HIGH_GATE_Y]);
  t.diagnostic(`${stairRuns} stair runs, ${doors} doorways, ${crossings} district crossings`);
});

test('cooperative generation has the same witness, portals and silhouettes as synchronous generation', () => {
  const iter = generateDistrictSteps('cooperative houses', -15, 29);
  let yields = 0;
  for (let step = iter.next(); ; step = iter.next()) {
    if (step.done) {
      assert.deepEqual(step.value, generateDistrict('cooperative houses', -15, 29));
      assert.ok(yields >= 5);
      break;
    }
    yields++;
  }
});

test('streaming bursts remain inexpensive at large signed coordinates', (t) => {
  const start = performance.now();
  const count = 600;
  let recovered = 0;
  const timings = [];
  for (let i = 0; i < count; i++) {
    const before = performance.now();
    const district = generateDistrict('stream', -(2 ** 39) + i * 84697, 2 ** 42 - i * 7397);
    timings.push(performance.now() - before);
    assert.ok(district.cells.length > 80);
    recovered += Number(district.recovered);
  }
  const elapsed = performance.now() - start;
  const p95 = timings.sort((a, b) => a - b)[Math.floor(count * 0.95)];
  t.diagnostic(`${count} districts in ${elapsed.toFixed(1)} ms (${(elapsed / count).toFixed(2)} ms each, p95 ${p95.toFixed(2)} ms), ${recovered} recovered`);
  assert.ok(elapsed < count * 8, 'generous regression ceiling: 8 ms per district');
  assert.ok(recovered < 6);
});
