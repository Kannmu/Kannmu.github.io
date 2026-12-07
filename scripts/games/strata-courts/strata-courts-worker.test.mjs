import assert from 'node:assert/strict';
import { test } from 'node:test';

function stubGlobal(t, name, value) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, value });
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  });
}

test('the native worker transfers one tile volume, sufficient for rendering and collision', { timeout: 5000 }, async t => {
  const pending = new Map();
  class Scope { postMessage(data, transfer = []) {
    const { resolve, reject } = pending.get(data.id);
    try {
      pending.delete(data.id);
      if (data.chunk) {
        const { tiles, indices } = data.chunk;
        assert.deepEqual(transfer, [tiles.buffer, indices.buffer]);
        assert.equal(tiles.byteLength, 1024);
        for (const field of ['cells', 'map', 'floors', 'boxes', 'floorBins', 'boxBins']) assert.equal(field in data.chunk,false,field);
      }
      const copy = structuredClone(data, { transfer });
      assert.ok(transfer.every(buffer => buffer.detached));
      resolve(copy);
    } catch (error) { reject(error); }
  } }
  const self = new Scope();
  stubGlobal(t, 'WorkerGlobalScope', Scope);
  stubGlobal(t, 'self', self);
  await import('../../../docs/games/strata-courts/district.worker.js');
  const request = data => {
    const gate = Promise.withResolvers();
    pending.set(data.id, gate);
    self.onmessage({ data });
    return gate.promise;
  };
  const { id, chunk, error } = await request({ id: 17, seed: 'sun-court', cx: 0, cz: 0, cy: 0, detail: true, home: true });
  assert.equal(error, undefined);
  assert.equal(id, 17);
  assert.ok(chunk.tiles.some(Boolean));
  const { NativeLand } = await import('../../../docs/games/strata-courts/spatial-native.js');
  const land = new NativeLand(), { spawn } = land.install(chunk);
  // A home request can return a surveyed neighbouring page. Its spawn is
  // page-local, whereas NativeLand queries take world metres (as the game does).
  const {WIDTH}=await import('../../../docs/games/strata-courts/world-native-grid.js');
  const x=chunk.cx*WIDTH+spawn.x,y=chunk.cy*WIDTH+spawn.y,z=chunk.cz*WIDTH+spawn.z;
  assert.ok(Math.abs(land.floor(x,z,y+.1)-y)<.001);
  const next = await request({ id: 18, seed: 'sun-court', cx: chunk.cx, cz: chunk.cz, cy: chunk.cy, detail: false });
  assert.deepEqual(chunk.tiles, next.chunk.tiles, 'detail and transfer do not change the WFC solution');
  const {generate}=await import('../../../docs/games/strata-courts/district-native-job.js');
  const skyJob={id:19,seed:'sun-court',cx:0,cy:3,cz:0,detail:true,home:true};
  const surveyed=await request(skyJob),direct=generate(skyJob);
  assert.equal(surveyed.error,undefined);assert.ok(surveyed.chunk.spawn);
  assert.notEqual(surveyed.chunk.cy,3,'survey must move the camera, not insert a floor in the sky');
  assert.deepEqual(surveyed.chunk.tiles,direct.tiles);assert.deepEqual(surveyed.chunk.spawn,direct.spawn);
});

test('cooperative cancellation never installs a half-solved district', async()=>{
  const {generate,generateCooperatively}=await import('../../../docs/games/strata-courts/district-native-job.js');
  const job={cx:2,cy:-1,cz:1,seed:'cooperative',detail:true};
  let slices=0;
  assert.equal(await generateCooperatively(job,()=>++slices<2),undefined);
  assert.ok(slices>=2);
  const completed=await generateCooperatively(job);
  generate({...job,seed:'evict-cooperative'});
  assert.deepEqual(completed.tiles,generate(job).tiles,'discarding speculative work cannot alter the cold solution');
});
