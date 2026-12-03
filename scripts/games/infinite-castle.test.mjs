import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { Worker as NodeWorker } from 'node:worker_threads';
import { PalaceStream } from '../../docs/games/infinite-castle/stream.js';
import { BAND_HEIGHT, DIRECTIONS, LEVEL, SIZE, TILE, WIDTH, bandAt, bandBase, coord } from '../../docs/games/infinite-castle/legacy/grid.js';
import { MIN_Y, MAX_Y, adjacent, bit, index, oppositeFace, seedHash } from '../../docs/games/infinite-castle/legacy/world-grid.js';
import { EYE, Explorer, Land, prepareChunkSteps } from '../../docs/games/infinite-castle/legacy/spatial.js';
import { POSITION_SCALE } from '../../docs/games/infinite-castle/legacy/kit-mesh.js';
import { sockets } from '../../docs/games/infinite-castle/world.js';
import { Glider, traceSphere } from '../../docs/games/infinite-castle/flight.js';
import { CastleLand } from '../../docs/games/infinite-castle/collision.js';
import { buildCameraPacket } from '../../docs/games/infinite-castle/collision-packet.js';
import { buildPalaceMesh } from '../../docs/games/infinite-castle/palace-mesh.js';
import { buildVistaPacket, vistaTemplateParts, VISTA_STRIDE } from '../../docs/games/infinite-castle/vista-proxy.js';
import { macroEntry, macroVolumeParts } from '../../docs/games/infinite-castle/macro-wfc.js';
import { PalaceFixtures, unpackFixtures } from '../../docs/games/infinite-castle/fixtures.js';
import { Matrix4, Scene, ShaderMaterial, Vector3 } from '../../docs/assets/vendor/three/three.module.js';
import { voxelHeightOffset } from '../../docs/games/infinite-castle/district-light.js';

function packetBuffers(value, result = new Set()) {
  if (ArrayBuffer.isView(value)) result.add(value.buffer);
  else if (value && typeof value === 'object') for(const child of Object.values(value)) packetBuffers(child,result);
  return result;
}
const scope = { messages: [], postMessage(message, transfer = []) {
  const expected = packetBuffers(message);
  assert.deepEqual(new Set(transfer), expected, 'Worker must transfer every packet buffer');
  assert.equal(transfer.length, expected.size, 'aliased buffers may only be transferred once');
  this.messages.push(structuredClone(message, { transfer }));
} };
class WorkerGlobalScope {}
Object.setPrototypeOf(scope, WorkerGlobalScope.prototype);
const priorSelf = globalThis.self, priorWorkerScope = globalThis.WorkerGlobalScope;
globalThis.self = scope;
globalThis.WorkerGlobalScope = WorkerGlobalScope;
const { buildDistrict } = await import('../../docs/games/infinite-castle/district.js?worker-test');
if (priorSelf === undefined) delete globalThis.self;
else globalThis.self = priorSelf;
if (priorWorkerScope === undefined) delete globalThis.WorkerGlobalScope;
else globalThis.WorkerGlobalScope = priorWorkerScope;

function finish(steps) {
  let result;
  do result = steps.next(); while (!result.done);
  return result.value;
}
const solve = job => finish(buildDistrict(job));

const sameArray = (a, b) => assert.deepEqual(a, b);

test('shared castle gates and shafts agree across all six district faces', () => {
  const seed = seedHash('ember-terrace'), cx = -7, cz = 12, cy = 3;
  const neighbors = [[0, -1, 0, 0, 2], [1, 0, 0, 1, 3], [0, 1, 0, 2, 0], [-1, 0, 0, 3, 1],
    [0, 0, 1, 4, 5], [0, 0, -1, 5, 4]];
  for (const [dx, dz, dy, face, reciprocal] of neighbors) {
    sameArray(sockets(seed, cx, cz, cy, face), sockets(seed, cx + dx, cz + dz, cy + dy, reciprocal));
  }
});

// Macro socket reciprocity and negative-coordinate closed faces are tested
// against the generated sectors in the companion contracts suite.

const near = (a, b, tolerance = .0001) => assert.ok(Math.abs(a - b) <= tolerance, `${a} != ${b} (+/-${tolerance})`);
const addr = c => index(c.x, c.y, c.z);
const tileCentre = n => (n + .5) * TILE;

// Exercise the emitted floor strips and collision boxes via the same queries as walking.
function installCells(land, p, cells = p.cells) {
  const geometry = finish(buildPalaceMesh(cells, true));
  const chunk = finish(prepareChunkSteps({ ...p, detail: true, cells: [], geometry }));
  Object.assign(chunk, { flightFaces: geometry.flightFaces, flightBins: geometry.flightBins, flightSkip: geometry.flightSkip });
  if (land instanceof CastleLand) Object.assign(chunk, finish(buildCameraPacket(geometry)));
  land.install(chunk);
  return geometry;
}
function footing(land, x, z, y) {
  const floor = land.floor(x, z, y + .24, 0, y - .24);
  near(floor, y, .08);
  assert.ok(land.clear(x, floor + .04, z, floor + 1.8), `blocked walker at ${x},${floor},${z}`);
}

// Test the physical assembly independently of where a WFC seed places it.
// A single core must join both adjacent bands without an implicit elevator.
const cell = (x,y,z,kind,form,ports=0,dir=0) => ({x,y,z,kind,form,ports,dir,variation:4,
  mountFace:4,fixture:{type:'none'},lighting:{paper:'warm'},underside:'coffer'});

test('lateral connectors carry walking feet through real adjacent district meshes', () => {
  for(const [d,[dx,dz]] of DIRECTIONS.entries()) for(const form of ['bridge','shoji-gallery']) {
    const land=new Land();
    const [x,z]=[dx>0?SIZE-1:dx<0?0:4,dz>0?SIZE-1:dz<0?0:4];
    for(const [cx,cz,xx,zz] of [[0,0,x,z],[dx,dz,x-dx*(SIZE-1),z-dz*(SIZE-1)]]) {
      installCells(land,{cx,cy:0,cz,cells:[cell(xx,0,zz,'deck',form,bit(d)|bit(oppositeFace[d]))]});
    }
    const sx=tileCentre(x), sz=tileCentre(z);
    for(let i=0;i<=TILE;i+=.25) footing(land,sx+i*dx,sz+i*dz,0);
    assert.equal(land.trace(sx,sz,dx*TILE,dz*TILE,.08,1.8),1);
  }
});

test('tower switchbacks carry feet up through the top and bottom band boundaries', () => {
  const land=new Land(),x=4,z=4,dir=0;
  for(const cy of [-1,0,1]) {
    const cells=[];
    for(let y=MIN_Y;y<=MAX_Y;y++) cells.push(cell(x,y,z,'core','paper-shaft',1,dir));
    installCells(land,{cx:0,cz:0,cy,cells});
  }
  {
    const [dx, dz] = DIRECTIONS[dir];
    const at = (u, depth) => [tileCentre(x) + dx * (4 - depth) - dz * u, tileCentre(z) + dz * (4 - depth) + dx * u];
    // Trace the two actual lanes instead of treating a shaft as an elevator.
    for (let level = MIN_Y - 1; level <= MAX_Y; level++) {
      for (const [u, rising] of [[-1.6, false], [1.6, true]]) {
        let last;
        for (let j = 0; j <= 32; j++) {
          const depth = 1.6 + j * 5 / 32, [wx, wz] = at(u, depth);
          const base = (level + Number(rising) / 2) * LEVEL;
          const t = Math.max(0, Math.min(1, (depth - 2.4) / 3.65));
          const y = base + (rising ? 1 - t : t) * LEVEL / 2;
          footing(land, wx, wz, y);
          if (last !== undefined) assert.ok(Math.abs(y - last) < .31);
          last = y;
        }
      }
    }
  }
});

test('terminal stair tower closes the uphill run instead of exposing a phantom upper floor', () => {
  const terminal={...cell(3,MAX_Y,4,'core','paper-shaft',1),shaftTop:true};
  const p={cx:-3,cy:-2,cz:-3,cells:[terminal]},land=new Land();
  installCells(land,p);
  const { x, y, z, dir } = terminal, [dx, dz] = DIRECTIONS[dir];
  const point = (u, depth) => [p.cx*WIDTH + tileCentre(x) + dx*(4-depth) - dz*u,
    p.cz*WIDTH + tileCentre(z) + dz*(4-depth) + dx*u];
  const base = y*LEVEL + p.cy*BAND_HEIGHT;
  footing(land, ...point(-1.6, 6.7), base + LEVEL/2);
  const [ax, az] = point(1.6, 3.3);
  assert.equal(land.floor(ax, az, base+LEVEL, 0, base+1.6), undefined);

});

// The old 400m pagoda and square circulation witness were a different grammar.
// The contracts suite checks the actual five-tier pagoda, compound footprints,
// physical load graph, rendered envelopes and every adjoining macro face.

test('both generated starts stand on the real gallery; the well view opens onto unobstructed depth', () => {
  for(const name of ['lantern-court','night-bridge']) {
    const ordinary=macroEntry(name,false),well=macroEntry(name,true),land=new Land();
    const [wx,wy,wz]=well.voidTarget;
    assert.ok(well.y>ordinary.y+2*LEVEL && well.depth>32);
    // Install *actual district packets* across the vertical query, including
    // both sides of any horizontal district boundary at the rim.
    const blocks=new Set();
    for(const start of [ordinary,well]) blocks.add(`${start.cx},${start.cz}`);
    blocks.add(`${Math.floor(wx/WIDTH)},${Math.floor(wz/WIDTH)}`);
    for(const key of blocks) {
      const [cx,cz]=key.split(',').map(Number);
      for(let cy=bandAt(wy);cy<=well.cy;cy++) {
        const {chunk}=solve({seed:name,cx,cz,cy,detail:true});land.install(chunk);
      }
    }
    for(const {x,y,z,partId} of [ordinary,well]) {
      const parts=macroVolumeParts(name,[x-.1,y-.2,z-.1],[x+.1,y+.01,z+.1]);
      assert.ok(parts.some(p=>p.id===partId && p.role==='gallery'));
      footing(land,x,z,y);
    }
    assert.equal(land.floor(wx,wz,well.y,0,wy),undefined,'unexpected floor at courtyard centre');
    assert.equal(traceSphere(land,wx,well.y-.5,wz,0,wy-well.y+1,0).hit,false);
    const yaw=Math.atan2(well.x-wx,well.z-wz);
    near(Math.cos(yaw-well.yaw),1);
    const part=buildVistaPacket({seed:name,lod:2,worldX:wx,worldY:(well.y+wy)/2,worldZ:wz,step:5,height:well.y-wy});
    assert.equal(part.length,VISTA_STRIDE,'expected the hollow atrium template centred on the void');
    const template=part[8], turns=Math.round(part[6]/(Math.PI/2));
    assert.equal(template,4);near(part[7],0);
    for(const lod of [2,3]) {
      const faces=vistaTemplateParts(template,lod);
      for(let i=0;i<faces.length;i+=10) {
        const [u,,v,w,,d]=faces.subarray(i,i+6);
        assert.ok(Math.abs(u)>w/2+.18 || Math.abs(v)>d/2+.18,`LOD${lod}: floor seals courtyard shaft`);
      }
      near(Math.cos(turns*Math.PI/2-part[6]),1);
    }
  }
});

test('one continuous six-bay hall has an unobstructed floor beneath its shared canopy', () => {
  const cx=0,cy=0,cz=0,land=new Land(),hall=[];
  for(let x=2;x<5;x++) for(let z=2;z<4;z++) {
    const mask=(x>2?8:0)|(x<4?2:0)|(z>2?1:0)|(z<3?4:0);
    const c={...cell(x,0,z,'deck','shoji-gallery',mask),hallId:'open-hall',hallRoof:false,hallMask:mask,
      railMask:mask,roofMask:mask};
    if(x===2&&z===2) c.hallCanopy={center:[28,24],half:[12,8],ridgeAxis:1};
    hall.push(c);
  }
  const byCell=new Map(hall.map(c=>[addr(c),c]));
  installCells(land,{cx,cy,cz,cells:hall});
  let joins = 0;
  for (const c of hall) for (const d of [1, 2]) {
    const neighbor = byCell.get(adjacent(addr(c), d));
    if (!neighbor) continue;
    joins++;
    for (const [member, face] of [[c, d], [neighbor, oppositeFace[d]]]) {
      assert.ok([member.ports, member.hallMask, member.roofMask, member.railMask].every(mask => mask & bit(face)));
      assert.equal(member.hallRoof, false, 'no independent tile roofs inside a shared hall');
    }
    const [dx, dz] = DIRECTIONS[d], y = cy * BAND_HEIGHT + c.y * LEVEL;
    for (const across of [-2, 0, 2]) {
      const x = cx * WIDTH + tileCentre(c.x) - dz * across, z = cz * WIDTH + tileCentre(c.z) + dx * across;
      assert.equal(land.trace(x, z, dx * TILE, dz * TILE, y + .02, y + 2.2), 1);
      for (const along of [0, TILE / 2, TILE]) {
        const px = x + dx * along, pz = z + dz * along;
        footing(land, px, pz, y);
        const roof = traceSphere(land, px, y + 2.3, pz, 0, 2, 0, { radius: .04 });
        assert.ok(roof.hit && roof.normal[1] < -.9 && roof.fraction > .15, 'canopy missing or too low');
      }
    }
  }
  assert.equal(joins, 7);
});

test('a corner hall joins floor and roof across districts without covering its open court', () => {
  const land = new Land(), template = { y: 0, kind: 'deck', form: 'shoji-gallery', variation: 4,
    fixture: { type: 'none' }, lighting: { paper: 'warm' }, hallId: 'joined', hallRoof: false, underside: 'coffer' };
  const member = (x,z,mask) => ({...template,x,z,hallMask:mask,ports:mask,roofMask:mask,railMask:mask});
  installCells(land,{cx:0,cy:0,cz:0},[member(8,4,2)]);
  installCells(land,{cx:1,cy:0,cz:0},[member(0,4,12),member(0,5,1)]);
  const inside = [[WIDTH-1,36],[WIDTH,36],[WIDTH+1,36],[WIDTH+4,40],[WIDTH+4,41]];
  for (const [x,z] of inside) {
    footing(land,x,z,0);
    const ceiling = traceSphere(land,x,2.2,z,0,1.5,0,{radius:.025});
    assert.ok(ceiling.hit && ceiling.normal[1] < -.96);
    near(2.2 + 1.5 * ceiling.fraction, 2.96 - .18 - .025, .009);
  }
  assert.equal(traceSphere(land, WIDTH+12, 2.2, 44, 0,1.5,0,{radius:.025}).hit,false);
});

test('a sliding shoji moves its visible leaf, local light and collider together', () => {
  const land = new CastleLand(), p = { cx: 0, cz: 0, cy: 0, cells: [{ x: 2, z: 2, y: 0, kind: 'deck',
    form: 'shoji-gallery', ports: 5, variation: 5, fixture: { type: 'none' }, lighting: { paper: 'warm', exits: 0 } }] };
  const geo = installCells(land, p), chunk = land.at(tileCentre(2), tileCentre(2));
  chunk.view = { pos: new Vector3(), minD: 0, fixtures: unpackFixtures(geo.fixtures) };
  const door = chunk.view.fixtures.find(i => i.kind === 2);
  assert.ok(door);
  assert.equal(chunk.doors.length, 1);
  const original = chunk.boxes.slice(), bins = chunk.boxBins.slice();
  const previous = globalThis.matchMedia, material = new ShaderMaterial();
  globalThis.matchMedia = () => ({ matches: false });
  let fixtures;
  try {
    fixtures = new PalaceFixtures(new Scene(), material, false);
    const pose = x => new Vector3(x, door.y + 1, door.z + 1);
    const aim = (x, z) => traceSphere(land, x, door.y + 1, z + .35, 0, 0, -.7, { radius: .04 }).hit;
    const walk = (x, z) => land.trace(x, z + .22, 0, -.44, door.y + .1, door.y + 1.8) < 1;
    const check = () => {
      const matrix = new Matrix4();
      fixtures.batches[2].mesh.getMatrixAt(0, matrix);
      const box = chunk.doors[0].box;
      const center = [0, 1, 2].map(k => (box[k] + box[k + 3]) / 2);
      const lights = [];
      fixtures.lights((x, y, z) => lights.push([x, y, z]));
      assert.equal(lights.length, 1);
      for (let k = 0; k < 3; k++) near(lights[0][k], center[k]);
      near(matrix.elements[12], center[0]); near(matrix.elements[14], center[2]);
      assert.ok(aim(center[0], center[2]) && walk(center[0], center[2]));
      return center;
    };
    const sample = x => {
      const observer = pose(x);
      land.updateDoors(.1, observer, true);
      fixtures.sample([chunk], observer); fixtures.update(.1, true);
      return check();
    };
    const closed = sample(door.x + 12), open = sample(door.x);
    assert.ok(Math.hypot(open[0]-closed[0], open[2]-closed[2]) >= 1);
    assert.equal(aim(closed[0], closed[2]), false);
    assert.equal(walk(closed[0], closed[2]), false);
    assert.deepEqual(sample(door.x + 12), closed);
    assert.deepEqual(chunk.boxes, original);
    assert.deepEqual(chunk.boxBins, bins, 'moving leaves must not update static collision bins');
  } finally {
    fixtures?.dispose(); material.dispose();
    if (previous === undefined) delete globalThis.matchMedia; else globalThis.matchMedia = previous;
  }
});

test('a walker crosses flat and sloped diagonal bridges in both directions without phantom flooring', () => {
  for (const sloped of [true,false]) {
    const cx=1,cz=-2,seed='diagonal geometry';
    const bridge={id:'span',from:[20,0,20],to:[52,sloped?LEVEL:0,52],width:2.4,platformHalf:3.24};
    const heads=[{...cell(2,0,2,'deck','court',15),railMask:15,bridgeSpan:bridge},
      {...cell(6,Number(sloped),6,'deck','court',15),railMask:15}];
    const land=new Land();installCells(land,{cx,cy:0,cz,cells:heads});
    const { from, to } = bridge;
    const dx = to[0] - from[0], dz = to[2] - from[2], run = Math.hypot(dx, dz);
    assert.ok(Math.min(Math.abs(dx), Math.abs(dz)) > 2 * TILE);
    assert.equal(Math.abs(to[1] - from[1]) >= LEVEL - .001, sloped);
    const mx = cx * WIDTH + (from[0] + to[0]) / 2, mz = cz * WIDTH + (from[2] + to[2]) / 2;
    const my = (from[1] + to[1]) / 2;
    for (const lane of [-.6, 0, .6]) {
      const x = mx - lane * dz / run, z = mz + lane * dx / run;
      footing(land, x, z, my);
      const hit = traceSphere(land, x, my + 1, z, 0, -2, 0, { radius: .05 });
      assert.ok(hit.hit && hit.normal[1] > .95);
      near(my + 1 - hit.fraction * 2, my + .05 / hit.normal[1], .016);
    }
    for (const side of [-1, 1]) {
      const x = mx - side * 3 * dz / run, z = mz + side * 3 * dx / run;
      assert.equal(land.floor(x, z, my + .18, 0, my - .18), undefined);
      assert.equal(traceSphere(land, x, my + .5, z, 0, -1, 0, { radius: .05 }).hit, false);
    }
    for (const [a, b] of [[from, to], [to, from]]) {
      const tx = cx * WIDTH + b[0], tz = cz * WIDTH + b[2];
      const walker = new Explorer(land, { x: cx * WIDTH + a[0], y: a[1] + EYE, z: cz * WIDTH + a[2],
        yaw: Math.atan2(a[0] - b[0], a[2] - b[2]), pitch: 0 }, { recoverFromFall: false });
      for (let frame = 0; frame < 600 && Math.hypot(tx - walker.x, tz - walker.z) > .28; frame++) {
        walker.update(1 / 60, { side: 0, forward: 1, turn: 0, tilt: 0, run: true });
        assert.ok(!walker.recovered && !walker.pending && walker.footY >= Math.min(a[1], b[1]) - .09);
      }
      assert.ok(walker.grounded && Math.hypot(tx - walker.x, tz - walker.z) <= .28, `${seed}: stopped at ${walker.x}, ${walker.z}`);
      near(walker.footY, b[1], .08);
    }
  }
});

test('entry waits for the complete collision ring and last omnidirectional proxy to install', () => {
  const s=new PalaceStream('lantern-court',new Land(),false,()=>{},assert.fail,'');
  const pose={x:WIDTH/2,y:0,z:WIDTH/2,yaw:0};
  try {
    const installed=new Set();
    s.view={vista:{pending:0,isReady:key=>installed.has(key)},drop(){},dropProxy(){}};
    s.setPreview(true);s.focus(pose);
    const fine=[...s.wanted.values()].filter(j=>j.detail), far=[...s.vistaWanted.keys()];
    assert.ok(fine.length>1 && far.length>0, 'preview must request real collision neighbours and scenery');
    s.focus({...pose,yaw:Math.PI,pitch:1.3});
    for(const job of fine) assert.ok(s.wanted.get(job.key)?.detail, 'turn evicted a collision reserve');
    assert.ok(far.every(k=>s.vistaWanted.has(k)),'turn evicted the warmup shell');
    for(const job of s.wanted.values()) if(job.detail) s.land.install({...job});
    s.updateWarmupReady(); assert.equal(s.entryReady,false,'collision alone opened entry');
    for(const key of s.vistaWanted.keys()) {s.proxies.set(key,{key});installed.add(key);}
    const missing=fine[0]; s.land.drop(missing.key);
    s.updateWarmupReady(); assert.equal(s.entryReady,false,'proxy-only collision neighbour opened entry');
    s.land.install({...missing,detail:false});
    s.updateWarmupReady(); assert.equal(s.entryReady,false,'outline must not count as a collision district');
    s.land.install({...missing});
    const key=far.at(-1), delivered=s.proxies.get(key);
    s.proxies.delete(key);s.vistaReady.set(key,delivered);
    s.updateWarmupReady();assert.equal(s.entryReady,false,'queued, uninstalled last proxy opened entry');
    installed.delete(key);
    s.local=true; // No more worker replies; only the render upload can unblock entry.
    let mayUpload=false;
    s.view.installProxy=job=>{assert.equal(job.key,key);s.view.vista.pending=1;};
    s.view.vista.advance=()=>{
      if(mayUpload && s.view.vista.pending){installed.add(key);s.view.vista.pending=0;}
    };
    s.scheduled=true;
    assert.equal(s.pump(),true,'deferred upload must request the next frame, without another worker packet');
    assert.equal(s.entryReady,false,'deferred GPU install opened entry');
    assert.ok(s.proxies.has(key));
    mayUpload=true;s.pump();
    assert.equal(s.entryReady,true,'last GPU completion alone must automatically unlock entry');
  } finally {s.dispose();}
});

test('four LODs preserve eight collision neighbors, middle depth bands and the distant horizon', () => {
  for (const coarse of [false, true]) {
    const stream = new PalaceStream('ember-well', new Land(), coarse, () => {}, assert.fail, '');
    try {
      const pose = { x: WIDTH, y: bandBase(1), z: 0, yaw: .4, pitch: .6, fly: true };
      const reserve = [];
      for (const cx of [0, 1]) for (const cz of [-1, 0]) for (const cy of [0, 1]) reserve.push(coord(cx, cz, cy));
      for (const tier of [0, 3]) for (const yaw of [.4, .4 + Math.PI]) {
        stream.view = { tier };
        stream.focus({ ...pose, yaw });
        for (const key of reserve) assert.ok(stream.wanted.get(key)?.detail, `lost collision at ${key}`);
        const all = [...stream.wanted.values(), ...stream.vistaWanted.values()];
        assert.deepEqual(new Set(all.map(j => j.lod)), new Set([0, 1, 2, 3]));
        assert.ok(stream.wanted.size <= (coarse ? 26 : 40));
        const byLod = lod => all.filter(j => j.lod === lod);
        assert.ok(byLod(0).length <= 9 && byLod(0).every(j => j.detail && !j.proxy));
        assert.ok(byLod(1).every(j => !j.detail && !j.proxy && j.distance <= 220));
        assert.ok(byLod(1).some(j => j.distance > 146));
        for (const [lod, lo, hi] of [[2,0,652],[3,555,1600]]) {
          const jobs = byLod(lod);
          assert.ok(jobs.length && jobs.every(j => j.proxy && !j.detail));
          for(const j of jobs) {
            const gaps=[j.worldX-pose.x,j.worldY-pose.y,j.worldZ-pose.z].map(Math.abs);
            const half=[j.step/2,j.height/2,j.step/2];
            const nearest=Math.hypot(...gaps.map((v,k)=>Math.max(0,v-half[k])));
            const farthest=Math.hypot(...gaps.map((v,k)=>v+half[k]));
            assert.ok(nearest<=hi+1e-5 && farthest>=lo-1e-5,`LOD${lod}: job nowhere near its shell`);
          }
          assert.ok(jobs.some(j => j.distance > hi * .9), `LOD${lod} horizon lost`);
          assert.ok(jobs.some(j => j.worldY > pose.y + 2 * BAND_HEIGHT), 'vertical visibility lost');
          if (lod === 3) assert.ok(jobs.some(j => j.distance > 1500 && buildVistaPacket({ ...j, seed: stream.seedWord }).length), 'no actual horizon instances');
        }
      }
    } finally { stream.dispose(); }
  }
});

test('completed and in-flight proxy packets share a cap; stale results are discarded', () => {
  const s = new PalaceStream('night-bridge', new Land(), false, () => {}, assert.fail, '');
  try {
    s.view = {};
    s.focus({ x: 0, y: 1, z: 0 });
    const batches = [s.takeVista(), s.takeVista(), s.takeVista()];
    assert.ok(batches.every(b => b.vistaBatch.length === 8));
    assert.ok(batches.every(b=>b.vistaBatch.every(j=>s.vistaWanted.has(j.key)&&j.proxy)));
    assert.equal(new Set(batches.flatMap(b => b.vistaBatch.map(j => j.key))).size, 24);
    const response = b => ({ vistaPackets: b.vistaBatch.map(buildVistaPacket) });
    s.receive(batches[0], response(batches[0]));
    assert.equal(s.vistaReady.size, 8);
    assert.equal(s.takeVista(), undefined);
    s.focus({ x: -4200, y: 900, z: 1300 });
    for (const b of batches.slice(1)) s.receive(b, response(b));
    assert.equal(s.vistaActive.size, 0);
    assert.equal(s.vistaReady.size, 0);
    assert.equal(s.takeVista().vistaBatch.length, 8);
  } finally { s.dispose(); }
});

test('in-flight middle packets cannot overflow the byte budget or block a required collision upgrade', () => {
  const s = new PalaceStream('night-bridge', new Land(), false, () => {}, assert.fail, '');
  try {
    s.view = { install() {}, drop() {} };
    s.local = true; // Drive arrivals explicitly, without launching a fallback job.
    s.byteBudget = 100;
    const jobs = [0, 1].map(cx => ({ key: coord(cx, 0, 0), cx, cy: 0, cz: 0, detail: false, lod: 1 }));
    for (const job of jobs) s.wanted.set(job.key, job);
    const packet = (job, size) => ({ chunk: { cx: job.cx, cy: 0, cz: 0, detail: job.detail }, geometry: { data: new Uint8Array(size) } });
    const a = s.take(), b = s.take();
    s.receive(a, packet(a, 64)); s.receive(b, packet(b, 61));
    while (s.ready.length) s.pump();
    assert.equal(s.land.chunks.size, 1);
    assert.equal(s.residentBytes, 64);
    assert.equal(s.take(), undefined, 'do not repeatedly request a known over-budget parcel');
    const upgrade = { ...a, detail: true, lod: 0 };
    s.wanted.set(a.key, upgrade);
    const next = s.take();
    assert.ok(next.detail);
    s.receive(next, packet(next, 120));
    s.pump();
    assert.equal(s.residentBytes, 120);
    const retry = s.take();
    assert.equal(retry.key, b.key);
    s.receive(retry, packet(retry, 61)); s.pump();
    assert.equal(s.land.chunks.size, 2);
    assert.equal(s.residentBytes, 181);
  } finally { s.dispose(); }
  assert.equal(s.residentBytes, 0);
});

test('stream dispatch counts earlier slots before filling the bounded package queue', () => {
  const priorWorker = globalThis.Worker;
  const navigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const posted = [];
  class FakeWorker {
    constructor() {}
    postMessage(job) { posted.push(job); }
    terminate() {}
  }
  globalThis.Worker = FakeWorker;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { hardwareConcurrency: 8 } });
  let stream;
  try {
    stream = new PalaceStream('lantern-court', { chunks: new Map(), drop() {} }, false, () => {}, () => {}, '');
    stream.focus({ x: WIDTH / 2, y: 0, z: WIDTH / 2, yaw: 0 });
    const readyJob = stream.wanted.values().next().value;
    stream.ready.push({ job: readyJob, chunk: {}, geometry: {} });
    stream.active.add(readyJob.key);
    stream.pump();
    assert.equal(stream.workers.length, 4);
    assert.equal(posted.length, 1, JSON.stringify(posted.map(job => [job.id, job.key])));
    assert.ok(posted.every(job => job.detail), 'collision reserves must dispatch before scenery');
    stream.scheduled = true;
    stream.pump();
    assert.equal(posted.length, 1, 'pre-view packages in flight plus ready must stay <= 2');
  } finally {
    stream?.dispose();
    if (priorWorker === undefined) delete globalThis.Worker;
    else globalThis.Worker = priorWorker;
    if (navigatorDescriptor) Object.defineProperty(globalThis, 'navigator', navigatorDescriptor);
    else delete globalThis.navigator;
  }
});

test('pausing the stream cooperatively cancels every active worker job', () => {
  const priorWorker = globalThis.Worker;
  const navigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const sent = [];
  class FakeWorker {
    postMessage(message) { sent.push(message); }
    terminate() {}
  }
  globalThis.Worker = FakeWorker;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { hardwareConcurrency: 8 } });
  let stream;
  try {
    stream = new PalaceStream('lantern-court', { chunks: new Map(), drop() {} }, false, () => {}, () => {}, '');
    stream.focus({ x: WIDTH / 2, y: 0, z: WIDTH / 2, yaw: 0 });
    stream.pump();
    const active = stream.workers.map(slot => slot.job).filter(Boolean);
    assert.ok(active.length > 0);
    stream.setPaused(true);
    assert.ok(active.every(job => job.cancelled));
    assert.ok(sent.some(message => message.cancel === active[0].id));
    stream.setPaused(false);
  } finally {
    stream?.dispose();
    if (priorWorker === undefined) delete globalThis.Worker;
    else globalThis.Worker = priorWorker;
    if (navigatorDescriptor) Object.defineProperty(globalThis, 'navigator', navigatorDescriptor);
    else delete globalThis.navigator;
  }
});

test('renderer queues layout changes and resizes before drawing in the same callback', async () => {
  const {PalaceView} = await import('../../docs/games/infinite-castle/view.js');
  const events = [];
  const canvas = { width: 300, height: 150, clientWidth: 800, clientHeight: 450 };
  const camera = { aspect: 1, fov: 52, far: 0, position: { x: 0, y: 0, z: 0 },
    updateProjectionMatrix() {} };
  const view = Object.assign(Object.create(PalaceView.prototype), {
    canvas, camera, coarse: false, range: 176, tier: 0, qualityDelay: 0,
    fogRange: { value: 0 }, glowRange: 86, glow: { uniforms: { uPixels: { value: 0 }, uGlowRange: { value: 0 } } },
    sky: { material: { uniforms: { uLens: { value: { set() {} } } } } },
    renderer: { setDrawingBufferSize(w, h) { events.push('resize'); canvas.width = w; canvas.height = h; },
      render() { events.push('render'); } },
    scene: {}, localDirty: true, dirty: true, sampleCamera: { distanceToSquared: () => 0 },
    fixtures: { update: () => false }, sample() {}, light() {}, adapt() {},
  });
  view.resize();
  assert.deepEqual(events, []);
  view.draw(1, false);
  assert.deepEqual(events, ['resize', 'render']);
});

test('worker cancellation yields to new messages and never publishes obsolete geometry', async () => {
  const priorPixelRatio = globalThis.devicePixelRatio;
  globalThis.self = scope;
  globalThis.WorkerGlobalScope = WorkerGlobalScope;
  globalThis.devicePixelRatio = 1;
  try {
    const job = { id: 912, seed: 'lantern-court', cx: 0, cz: 0, cy: 0, detail: true };
    const before = scope.messages.length;
    const running = scope.onmessage({ data: job });
    setTimeout(() => { void scope.onmessage({ data: { cancel: job.id } }); }, 0);
    await running;
    const message = scope.messages.slice(before).find(item => item.id === job.id);
    assert.deepEqual(message, { id: job.id, cancelled: true });
  } finally {
    if (priorSelf === undefined) delete globalThis.self;
    else globalThis.self = priorSelf;
    if (priorWorkerScope === undefined) delete globalThis.WorkerGlobalScope;
    else globalThis.WorkerGlobalScope = priorWorkerScope;
    if (priorPixelRatio === undefined) delete globalThis.devicePixelRatio;
    else globalThis.devicePixelRatio = priorPixelRatio;
  }
});

test('sphere CCD has rounded edges, handles fast diagonal motion and slides on real normals', () => {
  const land = new Land(), radius = .38;
  land.install({ cx: 0, cz: 0, cy: 0, detail: true, boxes: Float32Array.of(32, 0, 27, 32.04, 4, 33) });
  const glider = new Glider({ x: 10, y: 1, z: 28, land });
  glider.move(40, 2, 4);
  near(glider.x, 32 - radius, .001); near(glider.y, 3, .001); near(glider.z, 32, .001);
  const skim = traceSphere(land, 10, 4.30, 33.30, 44, 0, 0);
  assert.equal(skim.hit, false, 'a box inflated on each axis would falsely stop this sphere');
  const edge = traceSphere(land, 10, 4.2, 33.2, 44, 0, 0);
  assert.ok(edge.hit);
  const offset = Math.sqrt(radius ** 2 - 2 * .2 ** 2);
  near(edge.fraction, (32 - offset - 10) / 44);
  [-offset, .2, .2].forEach((v, k) => near(edge.normal[k], v / radius));
  const stop = traceSphere(land, WIDTH - 2, 12, 30, 10, 0, 0);
  near(stop.fraction, (2 - radius) / 10);
  land.install({ cx: 1, cz: 0, cy: 0, detail: false });
  near(traceSphere(land, WIDTH - 2, 12, 30, 10, 0, 0).fraction, stop.fraction);
  land.install({ cx: 1, cz: 0, cy: 0, detail: true });
  assert.equal(traceSphere(land, WIDTH - 2, 12, 30, 10, 0, 0).hit, false);
});

test('rail gaps remain open to a flying sweep without opening the walking barrier', () => {
  const land = new Land();
  const cell = { x: 4, y: 0, z: 4, kind: 'deck', form: 'court', ports: 0,
    fixture: { type: 'none' }, variation: 5, underside: 'coffer' };
  installCells(land, { cx: 0, cy: 0, cz: 0, cells: [cell] });
  const probe = y => traceSphere(land, 35.6, y, 31, 0, 0, 4, { radius: .05 });
  assert.equal(probe(.68).hit, false);
  assert.equal(probe(1).hit, true);
  assert.ok(land.trace(35.6, 31, 0, 4, .10, 1.66) < 1);
});

test('visible roof slopes agree with flight contacts, walking heights and mirrored undersides', () => {
  const land = new Land();
  const cell = { kind: 'keep', form: 'kura', orientation: 4, underside: 'mirror', lighting: { paper: 'warm' },
    variation: 4, x: 4, z: 4, y: 0, ridgeAxis: 1, clearance:{below:true}, composite:{id:'two-storey'} };
  const g = installCells(land, { cx: 0, cy: 0, cz: 0, cells: [cell] });
  const seen = new Set();
  for (let i = 0; i < g.index.length; i += 3) {
    const ids = [...g.index.subarray(i, i + 3)], id = ids[0];
    if ((g.palette[id] >> 3) !== 3) continue;
    const n = [...g.normal.subarray(3 * id, 3 * id + 3)].map(v => v / 127);
    if (Math.abs(n[1]) < .48 || Math.abs(n[1]) > .99) continue;
    const pts = ids.map(j => [...g.position.subarray(j * 3, j * 3 + 3)].map(v => v / POSITION_SCALE));
    const [x, y, z] = [0, 1, 2].map(k => pts.reduce((s, p) => s + p[k], 0) / 3);
    // Sample the large roof panels, not the small ridge fittings.
    if (Math.abs(z - tileCentre(4)) < .85 || Math.abs(x - tileCentre(4)) > 1.65) continue;
    const sign = Math.sign(y), radius = .025;
    if (Math.sign(n[1]) !== sign) continue;
    const hit = traceSphere(land, x, y + sign * 2, z, 0, -sign * 4, 0, { radius });
    assert.ok(hit.hit);
    near(y + sign * (2 - 4 * hit.fraction), y + radius / n[1], .016);
    assert.ok(hit.normal.reduce((s, v, k) => s + v * n[k], 0) > .98);
    if (sign > 0) near(land.floor(x, z, y + .18, 0, y - .18), y, .12);
    seen.add(`${sign}:${Math.sign(z - tileCentre(4))}`);
  }
  assert.equal(seen.size, 4, 'both slopes of both roofs must have been probed');
});

test('packed geometry stays within original wire and drawn triangle budgets; lamps have actual sources', () => {
  const job = { seed: 'night-bridge', cx: -1, cz: 1, cy: 1, detail: false };
  const first = solve(job), second = solve(job);
  assert.deepEqual(first.chunk.spawn, second.chunk.spawn);
  for (const key of ['position', 'normal', 'palette', 'index', 'lamps', 'fixtures']) {
    assert.ok(ArrayBuffer.isView(first.geometry[key]), `${key} must be transferable`);
    sameArray(first.geometry[key], second.geometry[key]);
  }
  assert.ok(first.geometry.position instanceof Int16Array);
  const IndexArray = first.geometry.position.length / 3 <= 65_536 ? Uint16Array : Uint32Array;
  assert.ok(first.geometry.index instanceof IndexArray);
  assert.ok(first.geometry.timberInstances.length > 0);
  assert.equal(first.geometry.timberInstances.length % 7, 0);
  const instanceTriangles = first.geometry.timberInstances.length / 7 * 12;
  assert.ok(first.geometry.index.length / 3 + instanceTriangles < 45_000);
  assert.ok(Object.values(first.geometry).reduce((bytes, value) => bytes + value.byteLength, 0) < 1_500_000);
  const near = solve({ ...job, detail: true });
  sameArray(first.geometry.lamps, near.geometry.lamps);
  const { position, palette, lamps, lightVoxels } = near.geometry;
  assert.ok(lamps.length && lamps.length % 4 === 0);
  const flames = new Map(), lit = new Set(), shift = voxelHeightOffset(job.cy);
  for (let i = 0; i < lightVoxels.length; i += 4) {
    if (lightVoxels[i + 3] & 4) lit.add(lightVoxels.subarray(i, i + 3).join());
  }
  for (let i = 0; i < palette.length; i++) if ((palette[i] >>> 3) === 6) {
    const vertex = [...position.subarray(i * 3, i * 3 + 3)].map(v => v / POSITION_SCALE);
    const key = vertex.map(Math.floor).join();
    if (!flames.has(key)) flames.set(key, []);
    flames.get(key).push(vertex);
  }
  for (let i = 0; i < lamps.length; i += 4) {
    const p = [...lamps.subarray(i, i + 3)], key = p.map(Math.floor).join();
    const voxelKey = [Math.floor(p[0]), Math.floor(p[1] + shift), Math.floor(p[2])].join();
    assert.ok(lit.has(voxelKey), `lamp ${p} missing from lighting voxels`);
    assert.ok(flames.get(key)?.some(v => Math.hypot(...v.map((n, k) => n - p[k])) < .5), `no emissive lantern at ${p}`);
  }
});

test('cold Worker transfers reproducible render, collision, light and silhouette packets', async () => {
  // Keep the source Worker entry point and structured-clone boundary real; only
  // adapt its browser messaging interface to a Node thread for this suite.
  const url = new URL('../../docs/games/infinite-castle/district.js', import.meta.url).href;
  const worker = new NodeWorker(`
    const {parentPort, workerData} = require('node:worker_threads');
    globalThis.WorkerGlobalScope = class {};
    globalThis.self = new WorkerGlobalScope();
    self.postMessage = (data, transfer = []) => {
      const expected = (${packetBuffers.toString()})(data);
      const complete = expected.size === transfer.length && [...expected].every(b => transfer.includes(b));
      parentPort.postMessage({ data, complete }, transfer);
    };
    import(workerData).then(() => parentPort.on('message', data => self.onmessage({ data })));
  `, { eval: true, workerData: url });
  async function request(job) {
    const reply = once(worker, 'message');
    worker.postMessage(job);
    const [{ data, complete }] = await reply;
    assert.ok(complete, 'Worker cloned or duplicated a transferable buffer');
    assert.equal(data.error, undefined);
    assert.equal(data.id, job.id);
    return data;
  }
  function compare(a, b) {
    assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort());
    for (const k of Object.keys(b)) {
      if (!ArrayBuffer.isView(b[k])) { assert.deepEqual(a[k], b[k], k); continue; }
      assert.equal(a[k].constructor, b[k].constructor, k);
      const bytes = x => Buffer.from(x.buffer, x.byteOffset, x.byteLength);
      assert.ok(bytes(a[k]).equals(bytes(b[k])), `Worker bytes differ for ${k}`);
    }
  }
  try {
    const job = { seed: 'night-bridge', cx: -1, cz: 1, cy: 1 };
    for(const [id,well] of [[11,false],[12,true]]) {
      const {entry}=await request({id,type:'entry',seed:job.seed,well});
      assert.deepEqual(entry,macroEntry(job.seed,well),'entry must use the same cold-worker macro solution');
    }
    for (const [detail,rayScene,id] of [[true,true,1],[false,true,2],[false,false,4]]) {
      const input = { ...job, detail, rayScene, id };
      const pending = request(input), expected = solve(input), data = await pending;
      compare(data.geometry, expected.geometry);
      compare(data.chunk, expected.chunk);
      for (const field of ['flightFaces', 'flightBins', 'flightSkip', 'floorBins', 'boxBins']) assert.equal(!!data.chunk[field]?.length, detail, field);
      assert.equal(!!data.geometry.lightBVH?.nodes.length, rayScene);
      assert.equal(!!data.geometry.lightBVH?.triangles.length, rayScene);
      assert.equal(data.geometry.lightTriangles,undefined,'raw triangles redundantly cloned to UI');
      if(detail) {
        assert.strictEqual(data.chunk.cameraPosition.buffer,data.geometry.position.buffer);
        assert.strictEqual(data.chunk.cameraIndex.buffer,data.geometry.index.buffer);
      }
      assert.ok(data.geometry.lightVoxels.length && data.geometry.lightVoxels.length % 4 === 0);
    }
    const vistaBatch = [2, 3].map(lod => {
      const step = lod === 3 ? WIDTH * 4 : WIDTH, height = lod === 3 ? BAND_HEIGHT * 8 : BAND_HEIGHT;
      return { lod, seed: seedHash(job.seed), ix: -3, iy: 5, iz: 2, step, height,
        worldX: -2.5 * step, worldY: 5.5 * height, worldZ: 2.5 * step };
    });
    const { vistaPackets } = await request({ id: 3, vistaBatch });
    assert.equal(vistaPackets.length, vistaBatch.length);
    for (const [i, p] of vistaPackets.entries()) {
      assert.ok(p instanceof Float32Array && p.length % VISTA_STRIDE === 0 && p.every(Number.isFinite));
      assert.deepEqual(p, buildVistaPacket(vistaBatch[i]));
    }
  } finally { await worker.terminate(); }
});
