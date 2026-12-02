import assert from 'node:assert/strict';
import test from 'node:test';
import { BAND_HEIGHT, BAND_LEVELS, DIRECTIONS, LEVEL, SIZE, TILE, WIDTH, bandBase, coord } from '../../docs/games/foldlight/grid.js';
import { generateDistrict, generateDistrictSteps, skyBandPresent, TOP_BAND } from '../../docs/games/foldlight/world.js';
import { MIN_Y, MAX_Y, oppositeFace, seedHash, index } from '../../docs/games/foldlight/world-grid.js';
import { buildWorldLight } from '../../docs/games/foldlight/world-light.js';
import { MACRO_PROTOTYPES, macroBiasSteps } from '../../docs/games/foldlight/world-macro.js';
import { districtJobs } from '../../docs/games/foldlight/district-stream.js';
import { EYE, Explorer, Land } from '../../docs/games/foldlight/spatial.js';
import { generate } from '../../docs/games/foldlight/district-mesh.js';
import { faceFrame } from '../../docs/games/foldlight/kit-shell.js';

const key = ({x, y, z}) => `${x},${y},${z}`;
const edges = [[0,-1,0],[1,0,0],[0,1,0],[-1,0,0],[0,0,1],[0,0,-1]];
const haloSide = (c, d) => [c.z === -1,c.x === SIZE,c.z === SIZE,c.x === -1,c.y === MAX_Y + 1,c.y === MIN_Y - 1][d];

test('canonical contact strips and halo data agree on all six faces in opposite load orders', t => {
  const seed = 'signed facade assembly';
  const requests = [[0,0,0],[-63,271,-2],[17,-3,-1204],[-(2 ** 39),2 ** 42,0],[0,0,TOP_BAND]];
  const prior = new Map(requests.map(args => [args.join('/'), generateDistrict(seed, ...args)]));
  let contacts = 0;
  for (const [cx, cz, cy] of requests.reverse()) {
    const here = prior.get([cx, cz, cy].join('/'));
    for (const [d, [dx,dz,dy]] of edges.entries()) {
      if (cy + dy > TOP_BAND) continue;
      const step = generateDistrict(seed, cx + dx, cz + dz, cy + dy);
      const halo = here.halo.filter(c => haloSide(c,d)).map(c => ({ ...c, x: c.x - dx * SIZE,
        z: c.z - dz * SIZE, y: c.y - dy * BAND_LEVELS }));
      assert.deepEqual(halo, step.faces[oppositeFace[d]], `${cx},${cy},${cz} face ${d}`);
      contacts += halo.length;
    }
    assert.deepEqual(generateDistrict(seed, cx, cz, cy), here);
    assert.deepEqual(structuredClone(here), here);
  }
  assert.notDeepEqual(generateDistrict(seed, 0, 0).cells, generateDistrict(seed, 2 ** 32, 0).cells);
  t.diagnostic(`${contacts} exact neighbor descriptors`);
});

test('nine macro cells interpolate equal weights on both sides of a patch edge', () => {
  const word = seedHash('fine macro fields');
  const solve = (x, z) => {
    const steps = macroBiasSteps(word, x, z, 0);
    let result;
    do { result = steps.next(); } while (!result.done);
    return result.value;
  };
  const west = solve(-1, -2), east = solve(0, -2), north = solve(-1, -3);
  for (const patch of [west, east, north]) assert.equal(patch.tiles.length, 9);
  assert.notDeepEqual(west.at(1, 1), west.at(6, 6));
  for (const height of [0,2.4,6,8]) {
    assert.deepEqual(west.at(SIZE - .5,height), east.at(-.5,height));
    assert.deepEqual(north.at(height,SIZE - .5), west.at(height,-.5));
  }
});

test('a generated below-grade court receives direct skylight through its compound void', () => {
  const district = generateDistrict('lightwells-19',0,-20);
  const courts = district.cells.filter(c => c.kind === 'court' && c.y === -1 && c.openSky && c.compound?.kind === 'atrium');
  assert.ok(courts.length >= 4);
  const { light } = buildWorldLight(district).environment;
  for (const {x,y,z} of courts) assert.equal(light[index(x,y,z)] & 15, 15);
});

test('macro bias and a real micro wave give varied, connected multi-level districts without a witness', t => {
  assert.ok(MACRO_PROTOTYPES.length >= 8 && MACRO_PROTOTYPES.length <= 12);
  const macros = new Set(), plans = new Set(), buriedLevels = new Set(), shafts = new Set(), landmarks = new Set();
  let atria = 0, falls = 0, graphPrunes = 0, skyways = 0;
  const clocks = [];
  for (let i = 0; i < 100; i++) {
    const seed = `court:${i}`, cx = i % 23 - 11, cz = 23 - i * 7;
    const coords = [0, -1 - i % 13, ...(skyBandPresent(seed, cx, cz) ? [TOP_BAND] : [])];
    for (const cy of coords) {
      const start = performance.now(), district = generateDistrict(seed, cx, cz, cy, { audit: true });
      if (cy === 0) clocks.push(performance.now() - start);
      assert.deepEqual(district.audit.faults, [], `${cx},${cy},${cz}`);
      assert.equal(district.recovered, false);
      assert.ok(district.macro.solve.observations > 0);
      assert.equal(district.macro.tiles.length, 9);
      if (cy <= 0) assert.ok(district.solve.observations > 0 && district.solve.graphChecks > 0);
      const map = new Map(district.cells.map(c => [key(c), c]));
      assert.equal(map.size, district.cells.length);
      for (const c of district.cells) {
        assert.equal(c.rails & c.ports, 0, 'a guard cannot occlude a port');
        if (c.compound?.kind === 'atrium' && !c.compound.dx && !c.compound.dy && !c.compound.dz) {
          for (const dx of [0,1]) for (const dy of [0,1]) for (const dz of [0,1]) {
            const part = map.get(key({x:c.x+dx,y:c.y+dy,z:c.z+dz}));
            assert.deepEqual(part?.compound, { kind:'atrium', x:c.x, y:c.y, z:c.z, dx, dy, dz });
          }
          atria++;
        }
        if (c.waterUp) {
          assert.ok(map.get(key({x:c.x,y:c.y+1,z:c.z}))?.waterDown);
          falls++;
        }
        if (cy < 0 && (c.ports || c.kind === 'landing') && c.kind !== 'core') buriedLevels.add(c.y);
        if (c.kind === 'core') shafts.add(`${c.x}/${c.z}/${c.dir}`);
      }
      if (cy === TOP_BAND && district.cells.some(c => c.kind === 'deck') && district.cells.some(c => c.kind === 'canopy')) skyways++;
      if (district.landmarkId) {
        assert.ok(district.landmarkRegion.owner && district.landmarkCandidates.length > 1);
        assert.equal(district.cells.filter(c => c.feature === district.landmarkId).length, 1);
        assert.ok(district.landmarkCandidates.some(candidate => key(candidate) === key(district.landmarkCell)));
        landmarks.add(`${district.landmarkId}/${key(district.landmarkCell)}`);
      }
      if (cy === 0) {
        macros.add(district.macro.name);
        plans.add(district.cells.map(c => `${key(c)}:${c.kind}:${c.ports}`).join(';'));
      }
      graphPrunes += district.solve.graphPrunes;
    }
  }
  assert.equal(plans.size, 100);
  assert.ok(macros.size >= 7 && buriedLevels.size >= 5);
  assert.ok(shafts.size >= 3, 'band contacts are not fixed to one corner/orientation');
  assert.ok(atria && falls && graphPrunes && skyways && landmarks.size > 1);
  clocks.sort((a,b) => a-b);
  t.diagnostic(`${macros.size} prototypes; ${atria} atria, ${falls} drops, ${skyways} skyways, ${landmarks.size} distinct landmark choices; grade solve ${clocks[50].toFixed(1)} ms p50, ${clocks[95].toFixed(1)} ms p95`);
});

test('cooperative generation returns the same solution; exhausted budgets never return a layout', () => {
  const args = ['cooperative houses', -15, 29, 0];
  const steps = generateDistrictSteps(...args);
  let step = steps.next(), yields = 0;
  while (!step.done) { yields++; step = steps.next(); }
  assert.deepEqual(step.value, generateDistrict(...args));
  assert.ok(yields >= 5);
  assert.throws(() => generateDistrict(...args, { observationBudget: 0 }), /observation-budget/);
  assert.throws(() => generateDistrict('overtime',0,0,TOP_BAND+1), /world envelope/);
});

test('real core steps cross the underground band boundary both ways', () => {
  const seed = 'sun-court', cy = -1;
  let below;
  for (let x = -2; x <= 2 && !below; x++) for (let z = -2; z <= 2 && !below; z++) {
    const district = generateDistrict(seed,x,z,cy);
    if (district.cells.some(c => c.kind === 'core')) below = district;
  }
  assert.ok(below);
  const land = new Land(), {cx, cz} = below;
  for (const band of [cy+1, cy]) land.install(generate({seed,cx,cz,cy:band,detail:true}).chunk);
  const core = below.cells.find(c => c.kind === 'core' && c.y === MAX_Y);
  const floor = bandBase(cy+1)-LEVEL;
  const point = faceFrame(cx*WIDTH+core.x*TILE,cz*WIDTH+core.z*TILE,core.dir);
  const stations = [[2.12,1.65],[2.12,6.86],[5.86,6.86],[5.86,1.65]].map(([u,v]) => point(u,floor,v));
  const [x,y,z] = stations[0];
  const body = new Explorer(land,{x,y:y+EYE,z});
  const walk = ([tx,,tz]) => {
    const dx = tx-body.x, dz = tz-body.z, n = Math.ceil(Math.hypot(dx,dz)/.064);
    for (let i=0;i<n;i++) assert.ok(body.walk(dx/n,dz/n), `blocked at ${body.x}, ${body.footY}, ${body.z}`);
    assert.ok(body.grounded);
  };
  stations.slice(1).forEach(walk);
  assert.ok(Math.abs(body.footY-floor-LEVEL)<.001);
  stations.slice(0,-1).reverse().forEach(walk);
  assert.ok(Math.abs(body.footY-floor)<.001);
  const jobs = districtJobs(x,z,false,{y:floor-3,vy:12});
  assert.ok(jobs.some(j => j.key === coord(cx,cz,cy+1) && j.detail));
});
