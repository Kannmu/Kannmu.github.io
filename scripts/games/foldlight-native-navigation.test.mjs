import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NativeLand,NativeExplorer,EYE } from '../../docs/games/foldlight/spatial-native.js';
import { generateDistrict } from '../../docs/games/foldlight/world-native.js';
import { FACE,cellIndex } from '../../docs/games/foldlight/world-native-grid.js';
const build=(seed,cx,cy,cz,detail=true)=>({...generateDistrict(seed,cx,cz,cy,{home:false}),detail});
const move=(walker,n,side=0)=>{for(let i=0;i<n;i++) walker.update(1/120,{side,forward:1,run:false});};

test('cold map, detailed upgrade and physically walking across a real negative district gate agree',()=>{
  const land=new NativeLand(),a=land.install(build('0',-1,-1,-1)),b=land.install(build('0',0,-1,-1,false));
  const x=-2,z=-10,foot=-31.75,walker=new NativeExplorer(land,{x,z,y:foot+EYE,yaw:-Math.PI/2,pitch:0});
  assert.ok(a.map.get(-8)[47].ports&2);
  assert.ok(b.map.get(-8)[40].ports&8);
  assert.equal(walker.grounded,true);
  move(walker,120);
  assert.ok(walker.x<0 && walker.x>-.25);
  const upgraded=land.install({...b,detail:true});assert.ok(upgraded.floorBins?.length && upgraded.boxBins?.length);
  move(walker,120);assert.ok(walker.x>2 && walker.grounded);assert.ok(Math.abs(walker.footY-foot)<.001);
});

test('matching generated flight and landing can be walked up across a vertical chunk boundary',()=>{
  const seed='sun-court',land=new NativeLand(),lo=land.install(build(seed,-1,-7,0)),hi=land.install(build(seed,-1,-6,0));
  const low=lo.map.get(-49)[5*8+1],high=hi.map.get(-48)[5*8+1];
  assert.equal(low.role,'stair');assert.equal(high.role,'landing');assert.equal(low.style,high.style);
  const [dx,,dz]=FACE[low.turn],x=-32+6,z=22,foot=-196+.25;
  const walker=new NativeExplorer(land,{x:x-dx*4,z:z-dz*4,y:foot+EYE,yaw:-low.turn*Math.PI/2,pitch:0});
  assert.ok(walker.grounded);move(walker,260);
  assert.ok(Math.abs(walker.footY-(foot+4))<.001,`${walker.footY} vs ${foot+4}`);
  assert.ok((walker.x-x)*dx+(walker.z-z)*dz>2.3);assert.ok(walker.grounded);
  walker.yaw+=Math.PI;walker.stop();move(walker,240);
  assert.ok(Math.abs(walker.footY-foot)<.001);assert.ok(walker.grounded);
});

test('the default spawn reaches another actual floor through the loaded negative-X district',()=>{
  const land=new NativeLand(),p=generateDistrict('0',0,0);
  land.install({...p,detail:true});
  for(const [x,y] of [[-1,0],[-1,-1],[0,-1]]) land.install(build('0',x,y,0));
  const w=new NativeExplorer(land,{...p.spawn,y:p.spawn.y+EYE,pitch:0});
  // Shortest observed route to the landing, then through it and down the same
  // flight. The last target deliberately lies beyond the foot of the stairs.
  const path=[[-1,2],[-1,1],[-2,1],[-3,1],[-3,2],[-4,2],[-4,3],[-5,3],[-5,4],[-6,4],[-7,4],[-7,6]];
  for(const [x,z] of path) {
    const tx=x*4+2,tz=z*4+2;
    for(let n=0;Math.hypot(w.x-tx,w.z-tz)>.04;n++) {
      assert.ok(n<900,'a doorway or flight blocked the route');
      w.yaw=Math.atan2(w.x-tx,w.z-tz);
      move(w,1);
    }
    w.stop();
  }
  assert.ok(w.grounded && Math.abs(w.footY+3.75)<.001);
});

test('spawn survey never modifies the WFC solution or returns an obstructed pose',()=>{
  for(const seed of ['0','sun-court','night']) {
    const p=generateDistrict(seed,0,0),background=generateDistrict(seed,0,0,0,{home:false});
    assert.deepEqual(p.tiles,background.tiles);assert.equal(background.spawn,null);
    const land=new NativeLand(),c=land.install({...p,detail:true}),{x,y,z}=c.spawn;
    assert.ok(c.tiles[cellIndex(Math.floor(x/4),Math.floor(y/4),Math.floor(z/4))]);
    assert.ok(Math.abs(land.floor(x,z,y+.01)-y)<.001 && land.clear(x,y,z));
  }
});
