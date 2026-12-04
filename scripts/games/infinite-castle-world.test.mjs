import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ATRIUM, FACE, FLOOR, HALL, ROT, SHAFT, SIDE, TIMBER, WALK, byWord, dot, cross, local, global, states, labels, waves, unpack} from '../../docs/games/infinite-castle/sdf-lattice.js';
import {createSolveObservation, solveChunk} from '../../docs/games/infinite-castle/sdf-world.js';
import {planWalkable} from '../../docs/games/infinite-castle/sdf-world-routes.js';
import {moduleDistance} from '../../docs/games/infinite-castle/sdf-shape.js';
import {Pages, cameraFrame} from '../../docs/games/infinite-castle/sdf-pages.js';
import {Traveller} from '../../docs/games/infinite-castle/sdf-traveller.js';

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

test('rotated sockets match on internal faces and independently solved negative-coordinate chunks',()=>{
  const signatures=new Map(states.map((s,i)=>[s.word,labels[i]])),observed=new Set();
  for(const seed of [0,8745,8981265,73293]){const field=waves(seed),cells=new Map();
    for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){
      const packet=solveChunk(seed,field,x,y,z);assert.equal(packet.byteLength,2048);
      if(x===0&&z===0)assert.deepEqual(packet,solveChunk(seed,field,x,y,z));
      packet.forEach((v,i)=>{
        const word=v&255;observed.add(byWord.get(word).family);
        cells.set([x*8+(i&7),y*8+((i>>3)&7),z*8+(i>>6)].join(),signatures.get(word));
      });}
    for(const [k,s] of cells){const p=k.split(',').map(Number);for(const f of [0,2,4]){const other=cells.get(p.map((v,i)=>v+FACE[f][i]).join());if(other)assert.equal(s[f],other[f^1],`${k}, face ${f}`);}}
  }
  for(const family of ['atrium-through','timber-gate'])assert.ok(observed.has(family),`unreachable ${family}`);
});

test('shared HALL and stair sockets survive negative-coordinate replay with loaded neighbours', () => {
  const seed = 73293, page = [-1, -1, -1];
  const packet = solveChunk(seed, waves(seed), ...page);
  const borders = [];
  const stride = [1, SIDE, SIDE * SIDE];
  const stateAt = (words, i) => byWord.get(words[i] & 255);
  for (const f of [0, 2, 4]) {
    const axis = f >> 1;
    const other = solveChunk(seed, waves(seed), ...page.map((p, a) => p + FACE[f][a]));
    let openings = 0;
    for (let i = 0; i < packet.length; i++) {
      if (Math.floor(i / stride[axis]) % SIDE !== SIDE - 1) continue;
      const j = i - (SIDE - 1) * stride[axis];
      borders.push([i, f, other[j]]);
      const first = stateAt(packet, i), second = stateAt(other, j);
      const label = first.ports[f];
      assert.equal(label, second.ports[f ^ 1]);
      if (f !== 2) { openings += Number(label === HALL); continue; }
      if (label < SHAFT || label >= SHAFT + ROT.length) continue;
      openings++;
      assert.equal(first.family, 'stair-foot');
      assert.equal(second.family, 'stair-head');
      assert.equal(first.r, second.r);
      const approach = first.ports.indexOf(WALK);
      assert.equal(second.ports[approach], WALK);
      const step = FACE[approach][approach >> 1] * stride[approach >> 1];
      assert.equal(stateAt(packet, i + step).ports[approach ^ 1], WALK);
      assert.equal(stateAt(other, j + step).ports[approach ^ 1], WALK);
    }
    if (f === 2) assert.equal(openings, 1);
    else assert.ok(openings > 0);
  }
  const field = waves(seed), observation = createSolveObservation();
  const observed = solveChunk(seed, field, ...page, borders, observation);
  assert.deepEqual(observed, packet);
  assert.deepEqual([...observation.borderSockets], borders.map(([, f, word]) => stateAt([word], 0).ports[f ^ 1]));
  assert.equal(observation.wfc.columns.solves, 5);
  assert.equal(observation.wfc.initial.solves, 1);
  assert.ok(observation.wfc.initial.decisions > 0);
  assert.equal(observation.wfc.routed.solves, 1);
  assert.ok(observation.route.editedCells > 0);
  let editedSockets = 0;
  assert.equal(observation.routeEdits.length, 2 * observation.route.editedCells);
  for (let k = 0; k < observation.routeEdits.length; k += 2) {
    const [i, beforeWord] = observation.routeEdits.subarray(k, k + 2);
    const changed = stateAt([beforeWord], 0).ports.filter((port, f) => port !== stateAt(packet, i).ports[f]);
    assert.ok(changed.length > 0);
    editedSockets += changed.length;
  }
  assert.equal(observation.route.editedSockets, editedSockets);

  const replay = createSolveObservation();
  assert.deepEqual(solveChunk(seed, field, ...page, borders, replay), packet);
  assert.deepEqual(replay.wfc.columns, { solves: 0, decisions: 0, backtracks: 0, contradictions: 0 });
  assert.deepEqual(replay.wfc.initial, observation.wfc.initial);
  assert.deepEqual(replay.routeEdits, observation.routeEdits);
});

test('stream snapshots observe worker input, CPU sockets, and residency without changing any work', async t => {
  const scope = {}, requests = [];
  let dispatches = 0;
  class TestWorker {
    postMessage(data) { dispatches++; requests.push({ worker: this, data: structuredClone(data) }); }
    terminate() {}
  }
  for (const [name, value] of Object.entries({ self: scope, navigator: { hardwareConcurrency: 2 }, Worker: TestWorker })) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => prior ? Object.defineProperty(globalThis, name, prior) : delete globalThis[name]);
  }
  await import('../../docs/games/infinite-castle/sdf-sector.worker.js');
  function finish(expectedPage) {
    const { worker, data } = requests.shift();
    assert.deepEqual(data.p, expectedPage);
    let reply;
    scope.postMessage = (payload, transfer) => {
      assert.equal(transfer?.[0], payload.chunk?.buffer, payload.error);
      reply = structuredClone(payload, { transfer });
    };
    scope.onmessage({ data });
    assert.ok(reply?.chunk, reply?.error);
    worker.onmessage({ data: reply });
    return reply;
  }

  const seed = 73293, center = [-1, -1, -1], left = [-2, -1, -1];
  const pages = new Pages(seed, () => {}, () => {}, assert.fail);
  t.after(() => pages.dispose());
  const idle = pages.debugSnapshot();
  assert.deepEqual(idle, {
    stream: { center: null, resident: 0, queued: 0, working: 0, workers: 1,
      completed: 0, discarded: 0, evicted: 0, canceled: 0, failed: 0 },
    page: null, slice: { origin: null, side: 7, cells: [] }, cell: null,
  });
  const centerRequest = pages.get(center), first = finish(center), centerChunk = await centerRequest;
  assert.deepEqual([...centerChunk], [...solveChunk(seed, waves(seed), ...center)]);
  const [routeIndex, beforeWord] = first.observation.routeEdits;
  const routeCell = [routeIndex & 7, (routeIndex >> 3) & 7, routeIndex >> 6].map((v, k) => v + 8 * center[k]);
  const route = pages.debugSnapshot(routeCell).cell.route;
  const before = byWord.get(beforeWord & 255), after = byWord.get(centerChunk[routeIndex] & 255);
  assert.deepEqual(route, { beforeWord, changedFaces: [0, 1, 2, 3, 4, 5].filter(f => before.ports[f] !== after.ports[f]) });

  const opening = centerChunk.findIndex((word, i) => (i & 7) === 0 && byWord.get(word & 255).ports[1]);
  assert.ok(opening >= 0);
  const cell = [-9, -8 + ((opening >> 3) & 7), -8 + (opening >> 6)];
  const borderLabel = byWord.get(centerChunk[opening] & 255).ports[1];
  const leftRequest = pages.get(left);
  const abandonedPage = [-1, -1, -2];
  const abandoned = pages.get(abandonedPage), canceled = pages.get([-1, -1, 1]);
  pages.focus([-48, -48, -48]);
  const working = pages.debugSnapshot(cell);
  assert.equal(working.stream.working, 1);
  assert.equal(working.stream.queued, 341);
  assert.equal(working.page.state, 'working');
  assert.equal(working.page.solveMs, null);
  assert.deepEqual(working.page.borders, { total: 64, faces: [64, 0, 0, 0, 0, 0] });
  assert.deepEqual(working.slice.origin, [-4, -1, -4]);
  assert.equal(working.slice.cells.length, 49);
  assert.deepEqual(working.slice.cells.slice(22, 25), ['queued', 'working', 'resident']);
  assert.equal(working.cell.word, null);
  assert.equal(working.cell.neighbors[0].oppositePort, borderLabel);
  assert.equal(working.cell.neighbors[0].borderSocket, borderLabel);
  assert.equal(working.cell.neighbors[0].status, 'unavailable');
  assert.equal(dispatches, 2);

  pages.paused = true;
  finish(left);
  const leftChunk = await leftRequest;
  const snapshot = pages.debugSnapshot(cell), { word, geometry, family, ports, neighbors } = snapshot.cell;
  assert.deepEqual(snapshot, JSON.parse(JSON.stringify(snapshot)));
  assert.equal(snapshot.page.state, 'resident');
  assert.equal(snapshot.stream.completed, 2);
  assert.equal(snapshot.stream.working, 0);
  assert.ok(snapshot.page.solveMs >= 0 && Number.isFinite(snapshot.page.solveMs));
  assert.ok(snapshot.page.roundTripMs >= 0 && Number.isFinite(snapshot.page.roundTripMs));
  assert.deepEqual([...leftChunk], [...solveChunk(seed, waves(seed), ...left)]);
  assert.equal(word, pages.word(...cell));
  assert.equal(geometry, pages.geometry(...cell));
  assert.equal(family, byWord.get(word & 255).family);
  assert.deepEqual(ports, byWord.get(word & 255).ports);
  assert.deepEqual(neighbors[0], { face: 0, position: [-8, cell[1], cell[2]], word: centerChunk[opening],
    geometry: pages.geometry(-8, cell[1], cell[2]), family: byWord.get(centerChunk[opening] & 255).family,
    port: borderLabel, oppositePort: borderLabel, status: 'match', borderSocket: borderLabel });
  const detached = pages.debugSnapshot(cell);
  detached.page.borders.faces[0] = 0;
  detached.page.wfc.initial.solves = 999;
  detached.stream.center[0] = 99;
  detached.cell.neighbors[0].position[0] = 99;
  detached.cell.ports[0] = 99;
  detached.slice.cells.fill('unavailable');
  assert.deepEqual(pages.debugSnapshot(cell), snapshot);
  assert.equal(dispatches, 2);

  pages.accept(center, new Uint32Array(512));
  const mismatch = pages.debugSnapshot(cell).cell.neighbors[0];
  assert.equal(mismatch.word, 0);
  assert.equal(mismatch.family, 'void');
  assert.equal(mismatch.oppositePort, 0);
  assert.equal(mismatch.status, 'mismatch');
  assert.equal(mismatch.borderSocket, borderLabel);

  pages.accept(center, centerChunk);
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
  assert.equal(dispatches, 3);
});

test('a pillar WALK can cross a horizontal page edge without changing the TIMBER column', () => {
  const seed = 8981265;
  const packet = solveChunk(seed, waves(seed), 0, 0, 0);
  const neighbor = solveChunk(seed, waves(seed), 0, 0, 1);
  const below = solveChunk(seed, waves(seed), 0, -1, 0);
  let connections = 0;
  for (let i = (SIDE - 1) * SIDE * SIDE; i < packet.length; i++) {
    const state = byWord.get(packet[i] & 255);
    if (state.family !== 'pillar' || state.ports[4] !== WALK) continue;
    const iBelow = i % SIDE + Math.floor(i / (SIDE * SIDE)) * SIDE * SIDE + (SIDE - 1) * SIDE;
    assert.equal(state.ports[2], TIMBER);
    assert.equal(state.ports[3], TIMBER);
    assert.equal(byWord.get(below[iBelow] & 255).ports[2], TIMBER);
    assert.equal(byWord.get(neighbor[i - (SIDE - 1) * SIDE * SIDE] & 255).ports[5], WALK);
    connections++;
  }
  assert.ok(connections > 0);
});

test('route repair links a short gap without changing exterior sockets or carving long gaps', () => {
  const end = f => states.findIndex(s => s.family === 'bridge' && s.ports[f] === WALK && s.ports.filter(Boolean).length === 1);
  function repair(size, lowDensity = -1, blocked = -1) {
    const picks = new Int32Array(size);
    const density = new Float64Array(size).fill(.2), locks = new Uint8Array(size);
    if (lowDensity >= 0) density[lowDensity] = -.5;
    if (blocked >= 0) locks[blocked] = 1;
    picks[0] = end(1);
    picks[size - 1] = end(0);
    const links = Array.from({ length: size }, (_, i) => {
      const row = [];
      if (i > 0) row.push([1, i - 1, 0]);
      if (i + 1 < size) row.push([0, i + 1, 1]);
      return row;
    });
    const ports = planWalkable({ links }, [], picks, density, locks);
    assert.deepEqual([...picks], [end(1), ...Array(size - 2).fill(0), end(0)]);
    return ports;
  }
  const endPorts = (...gap) => [labels[end(1)], ...gap.map(i => labels[i]), labels[end(0)]];
  assert.ok(repair(6).every(row => row[0] === WALK && row[1] === WALK));
  assert.deepEqual(repair(7), endPorts(0, 0, 0, 0, 0));
  assert.deepEqual(repair(3, 1), endPorts(0));
  assert.deepEqual(repair(3, -1, 1), endPorts(0));
});

test('walking rests on the same deck the SDF describes; fast flight cannot tunnel through it',()=>{
  for(const rotation of [0,1,2,3]){
    const up=[0,1,0];
    const state={word:2|(rotation<<6)};
    const pages={word(x,y,z){return (x||y||z)?0:state.word;}};
    const pos=up.map(v=>3+v*.18);const player=new Traveller(pages,{x:pos[0],y:pos[1],z:pos[2],yaw:0,pitch:0,up});
    for(let i=0;i<80;i++)player.update(1/60,{});assert.ok(player.onGround);
    const eye=[player.x,player.y,player.z],height=dot(eye.map(v=>v-3),up);assert.ok(height>-.06&&height<.18);
    player.setFly(true);const stop=player.move(eye,up.map(v=>-v*8));const q=local(ROT[unpack(state.word).rot],stop.map(v=>v-3));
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
  const center = [.92, .74, 1];
  assert.ok(moduleDistance(gallery.id, ...center, 1, true) < 0);
  assert.ok(moduleDistance(gallery.id, ...center, 1, false) > .15);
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
