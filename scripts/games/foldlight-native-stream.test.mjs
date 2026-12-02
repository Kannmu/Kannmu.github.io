import assert from 'node:assert/strict';
import test from 'node:test';
import { NativeStream } from '../../docs/games/foldlight/stream-native.js';
import { coord } from '../../docs/games/foldlight/world-native-grid.js';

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
  assert.ok(land.chunks.has('0,0'),'reset-position anchor remains available');
  stream.setPaused(true); worker.complete(); stream.pump();
  assert.equal(draws.size,1);
  stream.setPaused(false); stream.pump();
  assert.ok(draws.size>1);
  stream.dispose();
});

test('all eight chunks at an XYZ join get collision; an existing far chunk upgrades without retransferring',()=>{
  const { stream,land,draws,worker,ranges }=fixture();
  function settle() {
    for(let i=0;i<180;i++){stream.pump();if(!worker.pending)break;worker.complete();}
    assert.equal(stream.inFlight.size,0);
  }
  stream.focus(-.1,-.1,{y:-.1,extended:true}); settle();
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
  assert.ok(ranges.every(r=>r>=12 && Number.isFinite(r)));
  stream.dispose();
});
