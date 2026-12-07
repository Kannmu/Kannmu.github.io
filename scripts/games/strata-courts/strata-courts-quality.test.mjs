import assert from 'node:assert/strict';
import test from 'node:test';
import { CityView, FrameQuality, resolutionCap, resolutionScale, renderBudget } from '../../../docs/games/strata-courts/city-view.js';

test('device size and DPR budgets precede every allocation',()=>{
  for(const [w,h] of [[393,852],[852,393],[430,932],[932,430],[1024,768]]){
    const cap=resolutionCap(w,h,3,true);assert.ok(cap<=1.25&&Math.max(w,h)*cap<=1024);assert.equal(resolutionScale(cap,5),cap*.55);
  }
  assert.equal(resolutionCap(360,740,3,true),1.25);assert.equal(resolutionCap(1600,900,2,false),1.2);
  assert.equal(resolutionCap(2160,3840,1,false),.5);assert.equal(resolutionCap(1600,900,2,false,800),.5);
});
test('sustained slow frames downshift to the device floor, not a single stall',()=>{
  const q=new FrameQuality(),push=(n,dt)=>{while(n--)q.observe(dt,true);};
  push(40,16);push(1,90);push(40,16);assert.equal(q.tier,0);push(250,24);assert.equal(q.tier,5);push(250,9);assert.equal(q.tier,0);
  assert.deepEqual(renderBudget(0,false),{halfLight:false,pixelTier:0});
  assert.deepEqual(renderBudget(1,false),{halfLight:true,pixelTier:0});
  assert.deepEqual(renderBudget(2,false),{halfLight:true,pixelTier:1});
  assert.deepEqual(renderBudget(5,true),{halfLight:true,pixelTier:5});
});
test('streaming view range eases, with camera right horizontal at every pitch and signed altitude',()=>{
  const view=Object.assign(Object.create(CityView.prototype),{position:[-641,129,-65],chunk:[-21,4,-3],yaw:.8,pitch:1.04,canvas:{width:640,height:480},fogFar:32,vistaTarget:32,warmup:4});
  view.setVista(100);let prev=32;for(let i=0;i<8;i++){const f=view.frame(i*16);assert.ok(prev<view.fogFar&&view.fogFar<100);prev=view.fogFar;assert.equal(f.right[1],0);assert.ok(f.up[1]>0);assert.deepEqual(f.eye,[31,1,31]);}
  view.setVista(25);view.frame(150);assert.ok(view.fogFar<prev&&view.fogFar>25);assert.equal(view.warmup,4);
});
