import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { Worker } from 'node:worker_threads';
import { BAND_HEIGHT } from '../../docs/games/infinite-castle/legacy/grid.js';
import { buildLightingPacket } from '../../docs/games/infinite-castle/district-light.js';
import { encodeModuleCells, moduleSdfAtlas, ModuleSdfIndex } from '../../docs/games/infinite-castle/module-sdf.js';
import { signedBox } from '../../docs/games/infinite-castle/distance-field.js';
import { CastleLights, buildClusters } from '../../docs/games/infinite-castle/cluster-lights.js';

function finish(iterator) {
  let step;
  do step = iterator.next(); while (!step.done);
  return step.value;
}
const empty = () => ({index:new Uint16Array(), palette:new Uint8Array(), position:new Int16Array(), lamps:new Float32Array()});

test('macro radiance packets retain structural occupancy and emissive paper', () => {
  const packet = finish(buildLightingPacket({...empty(),
    position: Int16Array.of(0,0,0, 1000,500,0, 0,0,1000),
    palette: Uint8Array.of(34,34,34), index: Uint16Array.of(0,1,2),
    macroBoxes: Float32Array.of(8,0,2, 9,3,3),
    boxes: Float32Array.of(8,0,2, 9,3,3, 10,0,2, 11,3,3),
    fixtures: Float32Array.of(12.5,0,2.5, 2,0),
    timberInstances: Float32Array.of(10.5,1.5,2.5, .15,.15,3, 17),
  }));
  const cells = new Map(), vox = packet.lightVoxels;
  for (let j=0; j<vox.length; j+=4) cells.set(vox.subarray(j,j+3).join(), vox[j+3]);
  assert.equal(cells.get('8,1,2'), 1);
  assert.equal(cells.has('10,1,2'), false, 'thin rail baked into macro occlusion');
  assert.equal(cells.has('12,1,2'), false, 'moving leaf baked into macro occlusion');
  assert.equal(cells.get('1,0,1'), 2, 'emissive paper is not a bulkhead');
  assert.deepEqual(Object.keys(packet), ['lightVoxels']);
});

test('module atlas keeps signed interiors and directional reflectance with compact pose indices', () => {
  const first = moduleSdfAtlas();
  assert.strictEqual(first, moduleSdfAtlas());
  assert.ok(first.modules >= 30 && first.modules <= 50);
  assert.equal(first.lobes.length, (first.modules + 1) * 24);
  assert.ok(first.lobes.some(v => v > .4));
  assert.ok(first.data.some((v, i) => i % 4 === 0 && v < 128));
  assert.equal(signedBox(0, 0, 0, 1, 2, 3), -1);
  assert.equal(signedBox(4, 2, 3, 1, 2, 3), 3);
  const a = encodeModuleCells([{ x:0, y:-2, z:0, form:'shoji-gallery', mountFace:2, ports:5, lighting:{paper:'dim'} }]);
  assert.equal(a.byteLength, 1296);
  assert.ok(a[0] & 63);
  assert.equal((a[0] >> 6) & 7, 2);
  assert.equal((a[0] >> 9) & 15, 5);
  assert.equal(a[0] & 8192, 0);
});

test('SDF texture updates only changed pages across negative rebases', () => {
  const index = new ModuleSdfIndex(), writes = [], moved = [];
  const chunk = {cx:-1, cy:0, cz:0}, data = Uint16Array.of(123);
  const update = x => index.update([x,0,0], (p,d) => writes.push([p,d[0]]), p => moved.push(p));
  index.install(chunk,data);
  update(0); update(0); update(-1);
  assert.deepEqual(writes, [[[45,0,0],123]]);
  assert.deepEqual(moved, [[0,0,0],[5,0,0]]);
  index.drop(chunk); update(-1);
  assert.deepEqual(writes.at(-1), [[45,0,0],0]);
});

test('district packets rasterize a 12cm wall at the same absolute metre in adjoining bands', () => {
  for (const cy of [-1,0,1]) {
    const packet=finish(buildLightingPacket({...empty(),
      macroBoxes:Float32Array.of(0,33.94-cy*BAND_HEIGHT,0,1,34.06-cy*BAND_HEIGHT,1),
    }, cy));
    const heights=[];
    for (let i=0; i<packet.lightVoxels.length; i+=4) {
      const [x,y,z,flags]=packet.lightVoxels.subarray(i,i+4);
      assert.deepEqual([x,z,flags],[0,0,1]);
      heights.push(y + Math.floor(cy*BAND_HEIGHT));
    }
    assert.deepEqual(heights.sort((a,b)=>a-b), [33,34]);
  }
});

test('cold clustering Worker transfers all four buffers; sentinel and 16-bit ids survive transport', async () => {
  const url = new URL('../../docs/games/infinite-castle/cluster-lights.worker.js', import.meta.url).href;
  const worker = new Worker(`
    const {parentPort,workerData}=require('node:worker_threads');
    globalThis.self={postMessage(data,transfer){
      const complete=['ids','edges','data','origin'].every(k=>transfer.includes(data[k].buffer));
      parentPort.postMessage({data,complete},transfer);
    }};
    import(workerData).then(()=>parentPort.on('message', data=>self.onmessage({data})));
  `,{eval:true,workerData:url});
  async function cluster(source,id) {
    const wait=once(worker,'message');
    worker.postMessage({source,id,x:0,y:0,z:0},[source.buffer]);
    const [{data,complete}]=await wait;
    assert.equal(data.error, undefined); assert.equal(data.id,id); assert.ok(complete);
    return data;
  }
  try {
    const first=await cluster(Float32Array.of(0,0,0,1),1);
    const center=4*((16*16+8)*32+16);
    assert.deepEqual([...first.ids.subarray(center,center+4)], [0,65535,65535,65535]);
    assert.equal(first.ids[0],65535);
    const points=[];
    for(let z=-44;z<=44;z+=8) for(let x=-44;x<=44;x+=8) for(const y of [-20,0,20]) points.push(x,y,z,1);
    const many=await cluster(Float32Array.from(points),2);
    assert.equal(many.count,432);
    assert.ok(many.ids.some(id=>id>=256 && id<many.count));
  } finally { await worker.terminate(); }
});

test('sub-cell camera motion does not reassign lights; cell crossing and actual source changes do', () => {
  const previous=globalThis.Worker, sent=[];
  globalThis.Worker=class {postMessage(packet){sent.push(packet);} terminate(){}};
  const lights=new CastleLights();
  let enabled=true;
  const fixture={lights(offer){if(enabled) offer(1,0,1,1);}};
  const update=x=>lights.update({x,y:0,z:0},[],fixture);
  try {
    update(.01); update(1); update(3.99);
    assert.equal(sent.length,1);
    update(4.01); assert.equal(sent.length,2);
    enabled=false; lights.invalidate(); update(4.02); update(4.1); assert.equal(sent.length,3);
    enabled=true; lights.invalidate(); update(4.2); assert.equal(sent.length,4);
    lights.worker.onmessage({data:{id:sent[1].id,...buildClusters(sent[1])}});
    assert.equal(lights.version,0,'stale worker result published over later camera/source state');
    lights.worker.onmessage({data:{id:sent[3].id,...buildClusters(sent[3])}});
    assert.equal(lights.version,1); assert.equal(lights.count,1);
    lights.invalidate(); update(4.3);
    assert.equal(sent.length,4,'a no-op invalidation must not rebuild unchanged lights');
  } finally { lights.dispose(); if(previous===undefined) delete globalThis.Worker; else globalThis.Worker=previous; }
});
