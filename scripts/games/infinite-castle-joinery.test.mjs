import assert from 'node:assert/strict';
import {test} from 'node:test';

import {FRAME, FLIGHT, HANDRAIL, WALK_HALF} from '../../docs/games/infinite-castle/sdf-joinery.js';
import {orientations, shapes, shapeWord, assembleRows} from '../../docs/games/infinite-castle/sdf-assembly.js';
import {modules,local,global} from '../../docs/games/infinite-castle/sdf-lattice.js';
import {primitives,spans,primitiveDistance,moduleDistance} from '../../docs/games/infinite-castle/sdf-shape.js';
import {Pages} from '../../docs/games/infinite-castle/sdf-pages.js';

const parts=id=>primitives.slice(spans[id][0],spans[id][0]+spans[id][1]);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);

test('bridge chamfer rejects the hard corner without losing its stone pedestal',()=>{
  const p=parts(6), x=1.135,z=1.135;
  const column=p.find(a=>a[0]>1&&a[2]>1&&a[16]===2&&a[3]===4);
  const stone=p.find(a=>a[0]>1&&a[2]>1&&a[16]===7);
  assert.ok(primitiveDistance(column,x,-.98,z)>0);
  near(primitiveDistance(stone,x,-1.318,z),0);
});

test('continuous cap rail keeps its top, both post shoulders and only one corner owner',()=>{
  for(const p of [[0,-.471,1.790],[0,-.520,1.836],[0,-.520,1.744],[1.790,-.510,1.790]]){
    assert.equal(parts(41).filter(a=>primitiveDistance(a,...p)<-1e-8).length,1,p.join());
    assert.ok(moduleDistance(41,...p)<0);
  }
  const frames=parts(41).filter(a=>a[3]===FRAME);
  assert.equal(frames.length,3);
  near(primitiveDistance(frames[0],0,-1.605,1.76),0);
  assert.ok(primitiveDistance(frames[0],0,-1.605,0)>1.7);
  assert.ok(primitiveDistance(frames[0],2.5,-1.605,2.5)<-.10);
});

test('flight records describe the original sixteen treads and both WALK throat rails',()=>{
  const p=parts(34), flight=p.find(a=>a[3]===FLIGHT&&a[0]<0);
  for(let i=0;i<16;i++){
    const z=-2.25+(i+.5)*4.5/16,top=-1.5+(i+.5)*3/16;
    near(primitiveDistance(flight,-.82,top,z),0);
    assert.ok(primitiveDistance(flight,-.82,top-.05,z)<0);
  }
  for(const id of [34,35]){
    near(moduleDistance(id,WALK_HALF,-1.605,-2.8),0);
    assert.ok(moduleDistance(id,WALK_HALF+.01,-1.605,-2.8)>0);
    for(const x of [-1.36,1.36])assert.ok(moduleDistance(id,x,-.55,-2.99)<0);
    assert.ok(parts(id).some(a=>a[3]===HANDRAIL));
  }
});

test('assembly keeps well and stair vertical holes open and seals stacked hall volumes',()=>{
  const hall=modules.findIndex(m=>m.family==='hall');
  const lower=shapeWord(hall,hall,0)&65535,upper=shapeWord(hall,0,hall)&65535;
  assert.ok(shapes[lower].cap&&shapes[upper].base);
  for(const y of [2.26,2.7,2.999])assert.ok(moduleDistance(lower,0,y,0)<0);
  for(const y of [-2.999,-2.3,-1.72])assert.ok(moduleDistance(upper,0,y,0)<0);
  for(const id of [34,35,41])assert.equal(shapeWord(id,id,id)&65535,id);
});

test('packet and multi-page boundary assembly are independent of page arrival order',()=>{
  const hall=modules.findIndex(m=>m.family==='hall'),w=(hall|(3<<6)|(194<<11)|(7731<<19))>>>0;
  function load(order){const p=Object.create(Pages.prototype);p.cache=new Map();p.onPage=()=>{};
    for(const y of order)p.accept([0,y,0],new Uint32Array(512).fill(w));return p;}
  const a=load([-1,0]),b=load([0,-1]);
  for(const y of [-8,-1,0,7])assert.equal(a.geometry(2,y,4),b.geometry(2,y,4));
  const packet=assembleRows(new Uint32Array(512).fill(w));
  assert.equal(packet.byteLength,4096);assert.equal(packet[1],w);
  assert.equal(packet[0]>>>16,3);
  assert.equal(new Set(orientations.map(String)).size,24);
  for(const basis of orientations)assert.deepEqual(local(basis,global(basis,[1,2,3])),[1,2,3]);
});

test('subpixel profile strata resolve thin horizontal and vertical slats across phase',()=>{
  const axes=[[],[]];for(let v=0;v<64;v++)for(let u=0;u<64;u++){
    axes[0].push(64*u+((37*v+19*u)&63));axes[1].push(64*v+((29*u+13*v)&63));
  }
  for(const axis of axes){assert.equal(new Set(axis).size,4096);
    for(let i=0;i<64;i++){const c=(i+.5)*6/64-3;
      const covered=axis.filter(k=>Math.abs((k+.5)*6/4096-3-c)<.01).length/4096;
      assert.ok(Math.abs(covered-.02/6)<.001);assert.ok(Math.abs(Math.round(covered*255)/255-.02/6)<.001);
    }
  }
});
