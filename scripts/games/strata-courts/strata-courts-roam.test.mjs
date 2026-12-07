import assert from 'node:assert/strict';
import test from 'node:test';
import {counterDelta,countCheck,neighborhood,pose,walkRoute} from './strata-courts-roam-route.mjs';

test('smooth supported walk covers real district frontier and separate camera-origin handoff',()=>{
  const land={raycast:(...p)=>p[4]===-1?{distance:.33}:{distance:12},clear:()=>true,waterSurface:()=>undefined};
  const route=walkRoute(land,{cx:0,cy:0,cz:0,spawn:{x:8,y:4,z:8}}),frames=Array.from({length:60},(_,i)=>pose(route,i/59,640,360,i));
  assert.equal(new Set(frames.map(f=>f.chunk.join())).size,2);assert.equal(new Set(frames.map(f=>f.residency.join())).size,2);
  assert.equal(new Set(frames.map(f=>f.position.join())).size,60);assert.ok(Math.abs(frames[0].yaw-frames.at(-1).yaw)>.6);
  const a=new Set(neighborhood(frames[0].residency).map(c=>c.join())),b=new Set(neighborhood(frames.at(-1).residency).map(c=>c.join()));
  assert.equal(a.size,27);assert.equal(b.size,27);assert.equal([...a].filter(k=>!b.has(k)).length,9);assert.equal([...b].filter(k=>!a.has(k)).length,9);
  assert.ok(frames.every(f=>f.chunk.every((c,k)=>Math.abs(f.position[k]-(c*32+f.eye[k]))<1e-8)));
  assert.throws(()=>walkRoute({...land,clear:()=>false},{cx:0,cy:0,cz:0,spawn:{x:8,y:4,z:8}}),/No supported/);
});
test('global cumulative counters must match true page events without invalidations or stale history',()=>{
  const old={pageInstalls:27,pageDrops:0,cacheClears:2,historyInvalidations:3};const now={...old,pageInstalls:36,pageDrops:9};
  const ev={installs:Array(9).fill('in'),drops:Array(9).fill('out')};const d={historyReprojected:true};
  assert.equal(countCheck(counterDelta(old,now),ev,d),true);
  for(const changed of [{pageDrops:null},{pageInstalls:27},{cacheClears:3},{historyInvalidations:4},{pageInstalls:-1}])assert.equal(countCheck(counterDelta(old,{...now,...changed}),ev,d),false);
  assert.equal(countCheck(counterDelta(undefined,now),ev,d),false);assert.equal(countCheck(counterDelta(old,now),ev,{historyReprojected:false}),false);
});
