import assert from 'node:assert/strict';
import test from 'node:test';
import { CityView, FrameQuality, resolutionCap, resolutionScale } from '../../docs/games/strata-courts/city-view.js';

// DPR, orientation and the adapter each impose an independent upper bound.
test('mobile pixel budgets apply in portrait and landscape before texture allocation', () => {
  for (const [width,height] of [[393,852],[852,393],[430,932],[932,430],[1024,768]]) {
    const cap = resolutionCap(width,height,3,true);
    assert.ok(cap <= 1.5);
    assert.ok(Math.max(width,height)*cap <= 1280);
    assert.equal(resolutionScale(cap,5),cap*.55);
  }
  assert.equal(resolutionCap(393,852,3,true),1.5);
  assert.equal(resolutionCap(360,740,1,true),1);
  assert.equal(resolutionCap(1600,900,2,false,2048),1.28);
  assert.equal(resolutionCap(2160,3840,1,false),2/3);
});

test('sustained 24 ms frames reduce resolution, isolated stalls do not', () => {
  const q = new FrameQuality();
  let now = 1;
  function push(n, dt) { for(let i=0;i<n;i++) q.observe(now+=dt,true); }
  push(40,16); push(1,90); push(40,16);
  assert.equal(q.tier,0);
  push(120,24);
  assert.ok(q.tier > 0);
  push(650,16);
  assert.equal(q.tier,0);
});

test('fog moves continuously toward streamed coverage without restarting lighting convergence',()=>{
  const view = Object.assign(Object.create(CityView.prototype), {
    position:[0,0,0],origin:[0,0,0],yaw:0,pitch:0,raster:{width:640,height:480},
    fogFar:32,vistaTarget:32,frameTime:0,warmup:4,
  });
  view.setVista(100);
  let last=32;
  for(let n=1;n<=12;n++) {
    const distance=view.frame(n*16).fogFar;
    assert.ok(distance>last && distance<100);
    last=distance;
  }
  assert.equal(view.warmup,4);
  view.setVista(25.6);
  const next=view.frame(208).fogFar;
  assert.ok(next>25.6 && next<last && last-next<8);
});
