import assert from 'node:assert/strict';
import {test} from 'node:test';
import {
  ATRIUM, CELL, CLOSED, COVERED_WALK, FACE, FLOOR, FLOOR_JOIN, HALL, OPEN_WALK, ROT, SHAFT, SIDE, TIMBER,
  dot, cross, local, global, modules, states, stateOf, seedNumber, socketKind, socketFitsFace, isWalkPort, topologyWord, waves, unpack,
} from '../../../public/games/infinite-castle/sdf-lattice.js';
import {assembleRows, shapeWord, shapes} from '../../../public/games/infinite-castle/sdf-assembly.js';
import {createSolveObservation, solveChunk} from '../../../public/games/infinite-castle/sdf-world.js';
import {walkComponents} from '../../../public/games/infinite-castle/sdf-world-routes.js';
import {LAMP, moduleDistance, primitives, spans} from '../../../public/games/infinite-castle/sdf-shape.js';
import {Pages, cameraFrame} from '../../../public/games/infinite-castle/sdf-pages.js';
import {Traveller} from '../../../public/games/infinite-castle/sdf-traveller.js';

const axisStride = [1, SIDE, SIDE * SIDE];

test('four yaw bases preserve world up, including a pitched camera',()=>{
  assert.equal(new Set(ROT.map(String)).size,4);
  for(const basis of ROT)assert.deepEqual(basis[1],[0,1,0]);
  for(const b of ROT){assert.equal(dot(cross(b[0],b[1]),b[2]),1);assert.deepEqual(local(b,global(b,[1,7,5])),[1,7,5]);}
  for(const yaw of [0,.71,2.1,4.7]){
    const {right,top,forward}=cameraFrame({yaw,pitch:-.27});
    assert.equal(right[1],0);
    for(const v of [right,top,forward])assert.ok(Math.abs(dot(v,v)-1)<1e-8);
    assert.ok(Math.abs(dot(top,right))+Math.abs(dot(right,forward))<1e-8);
  }
});

test('typed sockets and the assembly inspection packet round-trip every module and orientation', () => {
  assert.equal(shapes, modules);
  assert.ok(states.length < 320);
  assert.ok(modules.length > 64 && modules.length < 128);
  assert.equal(shapeWord(0), 0);
  for (const [id, module] of modules.entries()) for (let r = 0; r < ROT.length; r++) {
    const word = (topologyWord(id, r) | (213 << 11) | (7234 << 19)) >>> 0;
    const state = stateOf(word);
    assert.equal(state.family, module.family);
    assert.ok(state.ports.every(socketFitsFace));
    assert.deepEqual(unpack(word), { id, rot: r, light: 213, variation: 7234 });
    assert.equal(shapeWord(word), id | (r << 16));
    for (const [f, label] of module.ports) {
      const p = global(ROT[r], FACE[f]);
      const worldFace = FACE.findIndex(c => dot(p, c) === 1);
      assert.equal(state.ports[worldFace], label === SHAFT ? SHAFT + r : label);
    }
  }
  for (const f of [2, 3]) for (const port of [CLOSED, TIMBER, ATRIUM, FLOOR_JOIN]) assert.equal(isWalkPort(port, f), false);
  assert.ok(states.filter(s => s.family === 'gallery').every(s => s.ports.every(v => v === CLOSED || v === COVERED_WALK)));
  assert.ok(states.filter(s => s.family === 'porch').every(s => s.ports.includes(OPEN_WALK) && s.ports.includes(COVERED_WALK)));
});

test('all internal and independently loaded faces match across negative coordinates', () => {
  const xzBorders = new Set(), yBorders = new Set(), populated = new Set(), mixedFloors = new Set();
  let highestWell = 0, multiShaftFaces = 0;
  for (const seed of [0,8745,8981265,73293]) {
    const field = waves(seed), cells = new Map();
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
      const packet = solveChunk(seed, field, x,y,z);
      assert.equal(packet.byteLength, 2048);
      packet.forEach((v, i) => {
        const state = stateOf(v);
        cells.set([x*8+(i&7), y*8+((i>>3)&7), z*8+(i>>6)].join(), state.ports);
        if (state.family !== 'hall' && state.ports.includes(FLOOR_JOIN)) mixedFloors.add(state.family);
        populated.add(state.family);
      });
    }
    const shaftCounts = new Map();
    for (const [key, ports] of cells) {
      const p = key.split(',').map(Number);
      if (ports[3] !== ATRIUM) {
        let height = 0;
        while (cells.get([p[0], p[1]+height, p[2]].join())?.[2] === ATRIUM) height++;
        highestWell = Math.max(highestWell, height);
      }
      for (const f of [0, 2, 4]) {
        const other = cells.get(p.map((v, i) => v + FACE[f][i]).join());
        if (!other) continue;
        assert.equal(ports[f], other[f ^ 1], `${key}, face ${f}`);
        if ((p[f >> 1] & (SIDE - 1)) !== SIDE - 1) continue;
        const type = socketKind(ports[f]);
        (f === 2 ? yBorders : xzBorders).add(type);
        if (f === 2 && type === SHAFT) {
          const page = p.map(v => Math.floor(v / SIDE)).join();
          shaftCounts.set(page, (shaftCounts.get(page) ?? 0) + 1);
        }
      }
    }
    multiShaftFaces += [...shaftCounts.values()].filter(n => n > 1).length;
  }
  assert.ok(multiShaftFaces > 0);
  assert.ok(highestWell >= 3);
  assert.deepEqual([...mixedFloors].sort(), ['atrium-floor', 'atrium-ring', 'timber-gate']);
  assert.deepEqual([...xzBorders].sort((a,b)=>a-b), [CLOSED, OPEN_WALK, HALL, COVERED_WALK]);
  assert.deepEqual([...yBorders].sort((a,b)=>a-b), [CLOSED, SHAFT, TIMBER, ATRIUM, FLOOR_JOIN]);
  for (const family of ['porch', 'atrium-through', 'stair-foot', 'stair-head', 'pillar']) assert.ok(populated.has(family), family);
});

test('loaded borders assert the deterministic contract, without reopening the solve or rewriting geometry', () => {
  const seed = 73293, page = [-1, -1, -1];
  const packet = solveChunk(seed, waves(seed), ...page), borders = [];
  for (let f = 0; f < FACE.length; f++) {
    const axis = f >> 1, step = FACE[f][axis], stride = axisStride[axis];
    const other = solveChunk(seed, waves(seed), ...page.map((p, a) => p + FACE[f][a]));
    for (let i = 0; i < packet.length; i++) {
      if (Math.floor(i / stride) % SIDE !== (step > 0 ? SIDE - 1 : 0)) continue;
      const j = i - step * (SIDE - 1) * stride;
      borders.push([i, f, other[j]]);
      const first = stateOf(packet[i]), second = stateOf(other[j]);
      const label = first.ports[f];
      assert.equal(label, second.ports[f ^ 1]);
      if (f !== 2 || socketKind(label) !== SHAFT) continue;
      assert.equal(first.family, 'stair-foot');
      assert.equal(second.family, 'stair-head');
      assert.equal(first.r, second.r);
      const approach = first.ports.indexOf(OPEN_WALK), shift = FACE[approach][approach >> 1] * axisStride[approach >> 1];
      assert.equal(second.ports[approach], OPEN_WALK);
      assert.equal(stateOf(packet[i + shift]).ports[approach ^ 1], OPEN_WALK);
      assert.equal(stateOf(other[j + shift]).ports[approach ^ 1], OPEN_WALK);
    }
  }
  const observation = createSolveObservation(), replay = createSolveObservation();
  assert.deepEqual(solveChunk(seed, waves(seed), ...page, [], observation), packet);
  assert.deepEqual(solveChunk(seed, waves(seed), ...page, borders.toReversed(), replay), packet);
  assert.deepEqual(separate(replay), separate(observation));
  assert.deepEqual(Object.keys(replay.wfc), ['topology']);
  assert.equal(replay.wfc.topology.solves, 1);
  assert.ok(replay.wfc.topology.decisions > 0);
  assert.deepEqual([...replay.borderSockets], borders.toReversed().map(([, f, word]) => stateOf(word).ports[f ^ 1]));
  for (const [i, f, word] of borders) assert.equal(replay.expectedSockets[6*i+f], stateOf(word).ports[f ^ 1]);
  const [i, f] = borders.find(([, f, word]) => stateOf(word).ports[f ^ 1] !== 0);
  assert.throws(() => solveChunk(seed, waves(seed), ...page, [[i, f, 0]]), /Incompatible observed socket/);
  const geometry = assembleRows(packet);
  assert.deepEqual(assembleRows(packet, packet, Uint32Array.from(packet).fill(0)), geometry);
  assert.equal(assembleRows(packet, packet, packet, geometry, 7), false);
  function separate({wfc,expectedSockets}) { return {wfc,expectedSockets}; }
});

function replaceGlobals(t, values) {
  for (const [name, value] of Object.entries(values)) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => prior ? Object.defineProperty(globalThis, name, prior) : delete globalThis[name]);
  }
}

test('stream snapshots record worker assertions and residency without changing packed geometry', async t => {
  const scope = {}, requests = [], updates = [];
  class TestWorker {
    postMessage(data) { requests.push({worker: this, data: structuredClone(data)}); }
    terminate() {}
  }
  replaceGlobals(t, {self: scope, navigator: {hardwareConcurrency: 2}, Worker: TestWorker});
  await import('../../../public/games/infinite-castle/sdf-sector.worker.js');
  function finish(expectedPage) {
    const {worker, data} = requests.shift();
    assert.deepEqual(data.p, expectedPage);
    let reply;
    scope.postMessage = (payload, transfer) => {
      assert.equal(transfer?.[0], payload.chunk?.buffer, payload.error);
      reply = structuredClone(payload, {transfer});
    };
    scope.onmessage({data});
    assert.ok(reply?.chunk, reply?.error);
    worker.onmessage({data: reply});
  }

  const seed = 73293, center = [-1, -1, -1], left = [-2, -1, -1];
  const pages = new Pages(seed, p => updates.push(p), () => {}, assert.fail);
  t.after(() => pages.dispose());
  const idle = pages.debugSnapshot();
  assert.equal(idle.page, null);
  assert.equal(idle.stream.resident, 0);
  assert.equal(idle.stream.workers, 1);
  const centerRequest = pages.get(center);
  finish(center);
  const centerChunk = await centerRequest;
  assert.deepEqual([...centerChunk], [...solveChunk(seed, waves(seed), ...center)]);
  const opening = centerChunk.findIndex((word, i) => (i & 7) === 0 && stateOf(word).ports[1]);
  assert.ok(opening >= 0);
  const cell = [-9, -8 + ((opening >> 3) & 7), -8 + (opening >> 6)];
  const borderLabel = stateOf(centerChunk[opening]).ports[1];
  const leftRequest = pages.get(left);
  const abandonedPage = [-1, -1, -2];
  const abandoned = pages.get(abandonedPage), canceled = pages.get([-1, -1, 1]);
  pages.focus([-48, -48, -48]);
  const working = pages.debugSnapshot(cell);
  assert.equal(working.stream.working, 1);
  assert.equal(working.stream.queued, 341);
  assert.equal(working.page.state, 'working');
  assert.equal(working.page.solveMs, null);
  assert.deepEqual(working.page.borders, {total: 64, faces: [64, 0, 0, 0, 0, 0]});
  assert.deepEqual(working.slice.origin, [-4, -1, -4]);
  assert.equal(working.slice.cells.length, 49);
  assert.deepEqual(working.slice.cells.slice(22, 25), ['queued', 'working', 'resident']);
  assert.equal(working.cell.word, null);
  assert.equal(working.cell.neighbors[0].oppositePort, borderLabel);
  assert.equal(working.cell.neighbors[0].borderSocket, borderLabel);
  assert.equal(working.cell.neighbors[0].status, 'unavailable');

  pages.paused = true;
  finish(left);
  const leftChunk = await leftRequest;
  const snapshot = pages.debugSnapshot(cell), {word, geometry, family, ports, neighbors} = snapshot.cell;
  assert.deepEqual(snapshot, JSON.parse(JSON.stringify(snapshot)));
  assert.equal(snapshot.page.state, 'resident');
  assert.equal(snapshot.stream.completed, 2);
  assert.equal(snapshot.stream.working, 0);
  assert.ok(snapshot.page.solveMs >= 0 && Number.isFinite(snapshot.page.solveMs));
  assert.ok(snapshot.page.roundTripMs >= 0 && Number.isFinite(snapshot.page.roundTripMs));
  assert.deepEqual([...leftChunk], [...solveChunk(seed, waves(seed), ...left)]);
  assert.equal(word, pages.word(...cell));
  assert.equal(geometry, pages.geometry(...cell));
  assert.equal(family, stateOf(word).family);
  assert.deepEqual(ports, stateOf(word).ports);
  assert.deepEqual(neighbors[0], {face: 0, position: [-8, cell[1], cell[2]], word: centerChunk[opening],
    geometry: pages.geometry(-8, cell[1], cell[2]), family: stateOf(centerChunk[opening]).family,
    port: borderLabel, oppositePort: borderLabel, status: 'match', borderSocket: borderLabel, expectedSocket: borderLabel});
  const detached = pages.debugSnapshot(cell);
  detached.page.borders.faces[0] = 0;
  detached.page.wfc.topology.solves = 999;
  detached.stream.center[0] = 99;
  detached.cell.neighbors[0].position[0] = 99;
  detached.cell.ports[0] = 99;
  detached.slice.cells.fill('unavailable');
  assert.deepEqual(pages.debugSnapshot(cell), snapshot);
  assert.deepEqual(updates, [center, left]);
  assert.equal(requests.length, 0);

  pages.accept(center, new Uint32Array(512));
  const mismatch = pages.debugSnapshot(cell).cell.neighbors[0];
  assert.equal(mismatch.word, 0);
  assert.equal(mismatch.family, 'void');
  assert.equal(mismatch.oppositePort, 0);
  assert.equal(mismatch.status, 'mismatch');
  assert.equal(mismatch.borderSocket, borderLabel);

  pages.accept(center, centerChunk);
  const above = [-1, 0, -1];
  pages.accept(above, solveChunk(seed, waves(seed), ...above));
  assert.equal(pages.cache.get(String(center)), centerChunk);
  assert.deepEqual(updates, [center,left,center,center,above]);
  pages.cache.delete(String(above));
  pages.paused = false;
  pages.pump();
  pages.paused = true;
  pages.focus([-240, -48, -48]);
  assert.equal(await canceled, null);
  finish(abandonedPage);
  assert.ok((await abandoned) instanceof Uint32Array);
  const swept = pages.debugSnapshot(cell);
  assert.deepEqual(swept.stream.center, [-5, -1, -1]);
  assert.equal(swept.stream.resident, 1);
  assert.equal(swept.stream.completed, 2);
  assert.equal(swept.stream.discarded, 1);
  assert.equal(swept.stream.evicted, 1);
  assert.ok(swept.stream.canceled > 0);
  assert.equal(swept.slice.cells[27], 'resident');
  assert.equal(swept.cell.neighbors[0].status, 'unavailable');
  assert.equal(swept.cell.neighbors[0].word, null);
  assert.equal(swept.cell.neighbors[0].borderSocket, borderLabel);
  assert.equal(pages.debugSnapshot([-8, -8, -16]).page.state, 'unavailable');
  assert.throws(() => pages.debugSnapshot([1, 2, 3.5]), TypeError);
  assert.equal(requests.length, 0);
});

test('walking rests on the same deck the SDF describes; fast flight cannot tunnel through it',()=>{
  const bridge = modules.findIndex(module => module.family === 'bridge');
  for(const rotation of [0,1,2,3]){
    const up=[0,1,0];
    const word=topologyWord(bridge,rotation);
    const pages={word(x,y,z){return (x||y||z)?0:word;}};
    const pos=up.map(v=>3+v*.18);const player=new Traveller(pages,{x:pos[0],y:pos[1],z:pos[2],yaw:0,pitch:0,up});
    for(let i=0;i<80;i++)player.update(1/60,{});assert.ok(player.onGround);
    const eye=[player.x,player.y,player.z],height=dot(eye.map(v=>v-3),up);assert.ok(height>-.06&&height<.18);
    player.setFly(true);const stop=player.move(eye,up.map(v=>-v*8));
    const q=local(ROT[rotation],stop.map(v=>v-3));
    assert.ok(q[1]>FLOOR);
  }
});

test('atrium sockets join an open ceiling to a protected gallery ring', () => {
  const lower = states.find(state => state.family === 'atrium-floor');
  const upper = states.find(state => state.family === 'atrium-ring');
  assert.equal(lower.ports[2], ATRIUM);
  assert.equal(upper.ports[3], ATRIUM);
  assert.ok(lower.ports.includes(HALL));
  assert.ok(moduleDistance(lower.id, 0, 2.13, 0) > .5);
  assert.ok(moduleDistance(upper.id, 0, FLOOR, 0) > .5);
  assert.ok(Math.abs(moduleDistance(upper.id, 0, FLOOR, 2.5)) < .01);
  assert.ok(moduleDistance(upper.id, 0, FLOOR + .99, 1.79) < 0);
});

test('an unlit gallery leaves its optional lantern clear of the player', () => {
  const gallery = states.find(state => state.family === 'gallery');
  const [start, count] = spans[gallery.id];
  const lamp = primitives.slice(start, start + count).find(p => p[16] === LAMP && (p[3] & 2));
  assert.ok(lamp);
  const center = [lamp[0] - .09, lamp[1], lamp[2] - .09];
  assert.ok(moduleDistance(gallery.id, ...center, 1, true) < 0);
  assert.ok(moduleDistance(gallery.id, ...center, 1, false) > .245);
  const pages = { word: () => gallery.word };
  const world = global(ROT[gallery.r], center).map(v => v + 3);
  const player = new Traveller(pages, { x: world[0], y: world[1], z: world[2], yaw: 0, pitch: 0 });
  assert.ok(player.body(world, true) >= 0);
});

test('walking ascends and descends both flights over the vertical cell join', () => {
  const stairFoot = states.find(s => s.family === 'stair-foot' && s.r === 0).word;
  const stairHead = states.find(s => s.family === 'stair-head' && s.r === 0).word;
  const bridge = states.find(s => s.family === 'bridge' && s.ports[4] === 1).word;
  const pages = { word(x, y, z) {
    if (x !== 0 || y < 0 || y > 1) return 0;
    if (z === 0) return y === 0 ? stairFoot : stairHead;
    return z === -1 ? bridge : 0;
  } };
  const player = new Traveller(pages, { x: 2.18, y: 3.147, z: -.65, yaw: Math.PI, pitch: 0 });
  function walkTo(x, z, y) {
    for (let frame = 0; frame < 220; frame++) {
      const dx = x - player.x, dz = z - player.z;
      const distance = Math.hypot(dx, dz);
      if (distance < .08) break;
      player.update(1 / 120, { side: -dx / distance, forward: dz / distance });
    }
    assert.ok(Math.hypot(x - player.x, z - player.z) < .09);
    assert.ok(Math.abs(y - player.y) < .03);
    assert.ok(player.onGround);
  }
  walkTo(2.18, 5.55, 6.147);
  walkTo(3.82, 5.55, 6.147);
  walkTo(3.82, -.65, 9.147);
  walkTo(3.82, 5.55, 6.147);
  walkTo(2.18, 5.55, 6.147);
  walkTo(2.18, -.65, 3.147);
});

test('normal and well entrances are on connected walk networks across seeds', async t => {
  class TestWorker {
    postMessage({seed, p, id}) {
      queueMicrotask(() => this.onmessage({data: {p, id, chunk: solveChunk(seed, waves(seed), ...p)}}));
    }
    terminate() {}
  }
  replaceGlobals(t, {navigator: {hardwareConcurrency: 2}, Worker: TestWorker});
  for (const seed of [seedNumber('lantern-court'), seedNumber('moon'), seedNumber('castle 水'), 8981265, 73293]) {
    for (const well of [false, true]) {
      let solved = 0;
      const pages = new Pages(seed, () => solved++, () => {}, assert.fail);
      pages.focus = () => {}; // Test only entry search, not its later prefetch.
      const pose = await pages.entry(well);
      const cell = [pose.x,pose.y,pose.z].map(v=>Math.floor(v/CELL));
      const page = cell.map(v=>Math.floor(v/SIDE));
      const [x,y,z] = cell.map(v=>v&(SIDE-1));
      const i = x+y*SIDE+z*SIDE**2;
      const chunk = pages.cache.get(String(page));
      const component = walkComponents(chunk).find(c=>c.cells.includes(i));
      assert.ok(solved <= 8 && component.cells.length >= 50, `${seed}, well=${well}`);
      assert.ok(component.stairs >= 1 && component.levels >= 2);
      assert.ok(component.exits.some(([j, f]) => f !== 2 && f !== 3));
      const state = stateOf(chunk[i]);
      if (well) {
        assert.equal(state.ports[3], ATRIUM);
        const camera = cameraFrame(pose), cx=(cell[0]+.5)*CELL, cz=(cell[2]+.5)*CELL;
        assert.ok((cx-pose.x)*camera.forward[0]+(cz-pose.z)*camera.forward[2]>2);
      } else {
        assert.ok(state.family === 'bridge' || state.family === 'porch');
      }
      const player = new Traveller(pages, pose);
      for (let n=0;n<40;n++) player.update(1/60,{});
      assert.ok(player.onGround && Math.abs(player.y-pose.y)<.06, `${seed}, standing well=${well}`);
      pages.dispose();
    }
  }
});
