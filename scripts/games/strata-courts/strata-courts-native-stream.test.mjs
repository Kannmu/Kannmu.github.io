import assert from 'node:assert/strict';
import test from 'node:test';
import { NativeStream } from '../../../public/games/strata-courts/stream-native.js';
import { coord } from '../../../public/games/strata-courts/world-native-grid.js';

function fixture() {
  const land = { chunks: new Map(), install(chunk) {
    this.chunks.set(coord(chunk.cx,chunk.cz,chunk.cy),chunk); return chunk;
  }, drop(key) { this.chunks.delete(key); } };
  const draws = new Map(), ranges = [];
  const view = { install(c) { draws.set(coord(c.cx,c.cz,c.cy), c.tiles); },
    drop(c) { draws.delete(coord(c.cx,c.cz,c.cy)); }, setVista(r) { ranges.push(r); } };
  const worker = { postMessage(job) { assert.ok(!this.pending); this.pending = job; },
    complete() { const job=this.pending; this.pending=null;
      this.onmessage({data:{id:job.id,chunk:{...job,tiles:new Uint16Array(512)}}}); }, terminate() {} };
  const stream = new NativeStream({seed:'test',worker},land,view,()=>{},e=>{throw e;},true);
  stream.install({cx:0,cy:0,cz:0,tiles:new Uint16Array(512),detail:true});
  return { land, draws, stream, worker, ranges };
}

test('only the core is installed before first draw; an obsolete worker reply cannot resurrect a chunk',()=>{
  const { land, draws, stream, worker }=fixture();
  assert.equal(land.chunks.size,1);
  assert.equal(worker.pending,undefined);
  stream.focus(0,0,{y:0}); stream.pump();
  const first=worker.pending;
  stream.focus(-800,320,{y:-96}); worker.complete(); stream.pump();
  assert.ok(!land.chunks.has(first.key));
  assert.ok(!land.chunks.has('0,0'),'the old spawn does not retain a slot');
  stream.setPaused(true); worker.complete(); stream.pump();
  assert.equal(draws.size,0);
  stream.setPaused(false); stream.pump();
  assert.equal(draws.size,1);
  stream.dispose();
});

test('all eight chunks at an XYZ join get collision; an existing far chunk upgrades without retransferring',()=>{
  const { stream,land,draws,worker,ranges }=fixture();
  function settle() {
    for(let i=0;i<180;i++){stream.pump();if(!worker.pending)break;worker.complete();}
    assert.equal(stream.inFlight.size,0);
  }
  stream.focus(-2.1,-2.1,{y:-2.1,extended:true}); settle();
  for(const x of [-1,0])for(const y of [-1,0])for(const z of [-1,0]){
    assert.ok(land.chunks.get(coord(x,z,y))?.detail);
  }
  assert.deepEqual([...land.chunks.keys()].sort(),[...draws.keys()].sort());
  const far=[...land.chunks.values()].find(c=>!c.detail);
  assert.ok(far);
  const key=coord(far.cx,far.cz,far.cy);
  stream.focus((far.cx+.5)*32,(far.cz+.5)*32,{y:(far.cy+.5)*32, extended:true}); stream.pump();
  assert.equal(land.chunks.get(key).detail,true);
  assert.equal(land.chunks.get(key).tiles,draws.get(key));
  assert.notEqual(worker.pending?.key,key);
   assert.ok(ranges.every(r=>r>=0 && Number.isFinite(r)));
  stream.dispose();
});

test('separately budgets nearby and distant slots even at signed world positions',()=>{
  for (const coarse of [false,true]) {
    const {stream} = fixture(); stream.coarse=coarse;
    for (const [x,z,y] of [[0,0,0],[-750,331,188],[3200,-4444,-92]]) {
      stream.focus(x,z,{y,extended:true});
      const jobs=[...stream.wanted.values()], sky=jobs.filter(j=>j.skyline);
      assert.ok(jobs.length <= (coarse?28:80));
      assert.ok(sky.length === (coarse?6:18));
      assert.ok(sky.every(j=>!j.detail));
      assert.ok(sky.some(j=>j.cy!==Math.floor(y/32)));
    }
    stream.dispose();
  }
});

test('vista advances after three-dimensional coverage and prioritizes actual fall velocity',()=>{
  const {stream,land,ranges,worker}=fixture();
  stream.focus(14,14,{y:14,extended:true});
  const initial=ranges.at(-1);
  for(const [x,y,z] of [[-1,0,0],[1,0,0],[0,1,0],[0,0,-1],[0,0,1]]) land.install({cx:x,cz:z,cy:y});
  stream.updateVista(); assert.equal(ranges.at(-1),initial);
  land.install({cx:0,cz:0,cy:-1});
  stream.updateVista(); assert.equal(ranges.at(-1), Math.floor(Math.hypot(16,16)/4)*4);
  stream.focus(16,16,{y:2,vy:-15,extended:true});
  const firstVertical=[...stream.wanted.values()].find(c=>c.cy!==0);
  assert.equal(firstVertical.cy,-1);assert.ok(firstVertical.detail);
  stream.dispose();
});

test('turning in place reprioritizes the forward neighborhood without displacing collision pages',()=>{
  const {stream}=fixture();
  stream.focus(14,14,{y:14,yaw:0,extended:true});
  const rank=z=>[...stream.wanted.keys()].indexOf(coord(0,z));
  assert.ok(rank(-1)<rank(1));assert.ok(stream.wanted.get(coord(0,0)).detail);
  stream.focus(14,14,{y:14,yaw:Math.PI,extended:true});
  assert.ok(rank(1)<rank(-1));assert.ok(stream.wanted.get(coord(0,0)).detail);
  stream.dispose();
});

test('certified vista shrinks towards missing data and measures from the eye',()=>{
  const {stream,ranges}=fixture();
  stream.focus(14,14,{y:14,eyeY:14});assert.equal(ranges.at(-1),16);
  stream.focus(14,14,{y:14,eyeY:15.6});assert.equal(ranges.at(-1),12);
  stream.focus(-2,14,{y:14,eyeY:15.6});assert.equal(ranges.at(-1),0);
  stream.dispose();
});
