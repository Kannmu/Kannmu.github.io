import assert from 'node:assert/strict';
import {test} from 'node:test';

import {sectionFor, DECK_DEPTH, FLIGHT, HANDRAIL, RUN_HALF, STAIR_RAIL_RISE, WALK_HALF,
  WALK_RAILS, TREAD_RISE, TREAD_RUN, TREAD_HALF, WELL_HALF} from '../../../public/games/infinite-castle/sdf-joinery.js';
import {orientations, shapes, shapeWord, assembleRows} from '../../../public/games/infinite-castle/sdf-assembly.js';
import {modules,local,global,cross,ROT,FACE,horizontal,FLOOR,WALK,COVERED_WALK,HALL,SHAFT,TIMBER,ATRIUM,FLOOR_JOIN} from '../../../public/games/infinite-castle/sdf-lattice.js';
import {primitives,spans,moduleDistance,LAMP,PAPER,WOOD,BRASS,TILE} from '../../../public/games/infinite-castle/sdf-shape.js';
import {TURNED, operandCount, primitiveKind, solidDistance} from '../../../public/games/infinite-castle/sdf-kernel.js';
import {Pages} from '../../../public/games/infinite-castle/sdf-pages.js';

const profileIn=(p,u,v)=>{
  if(p.kind==='rect')return Math.min(u-p.u0,p.u1-u,v-p.v0,p.v1-v);
  const t=Math.abs(u)/p.half;
  const crown=p.center+.16-.60*t+.21*t*t+.012*(1-Math.cos(2*Math.PI*u/p.pitch));
  const ridge=p.ridgeRise*Math.max(0,1-(u/p.ridgeHalf)**2)**2;
  return Math.min(p.half-Math.abs(u),v-crown+p.thickness,crown+p.thickness+ridge-v);
};
function* roots(id){
  const [start,count]=spans[id];
  for(let i=start;i<start+count;){yield i;i+=1+operandCount(primitives[i]);}
}
const materialAt=(id,p)=>[...roots(id)].filter(i=>solidDistance(primitives,i,...p)<-1e-8).map(i=>primitives[i][16]);
const family=(name,predicate=()=>true)=>shapes.findIndex(m=>m.family===name&&predicate(m));
const side=(f,u,v,d)=>global([cross(FACE[2],FACE[f]),FACE[2],FACE[f]],[u,v,d]);

function checkSection(id,f,u,v,label){
  const p=horizontal.includes(f)?side(f,u,v,3-.0001):[u,FACE[f][1]*(3-.0001),v];
  const section=sectionFor(label);
  const d=moduleDistance(id,...p,.25,false);
  const margin=section.reduce((max,p)=>Math.max(max,profileIn(p,u,v)),-Infinity);
  if(Math.abs(margin)>.001)assert.equal(d<0,margin>0,`${id}:${f} (${u}, ${v}) d=${d}`);
}

test('closed shell is inset and assembled faces match their typed profiles',()=>{
  for(const [id,m] of shapes.entries())for(let f=0;f<6;f++){
    const label=m.sockets[f];
    const lateral=horizontal.includes(f);
    for(const u of [-2.681,-2.61,-2.49,-2.44,-2.39,-2.149,-1.37,-.539,0,.49,1.37,2.149,2.39,2.44,2.49,2.61,2.681])
      for(const v of lateral?[-2.75,-1.61,-1.44,-1.06,-.55,0,1.22,2.05,2.32,2.4,2.55,2.68,2.77]:[-2.61,-2.44,-2.39,-1.79,-.56,-.49,-.27,0,.70,1.43,2.40,2.44,2.61])
        checkSection(id,f,u,v,label);
    for(const p of sectionFor(label))if(p.kind==='rect')checkSection(id,f,(p.u0+p.u1)*.5,(p.v0+p.v1)*.5,label);
  }
});

test('every porch builds a roof above its covered walk and leaves the open end clear',()=>{
  const centreRoof=sectionFor(COVERED_WALK).at(-1).center+.16;
  let count=0;
  for(const [id,{family,sockets}] of shapes.entries()){
    if(family!=='porch')continue;
    count++;
    for(const f of horizontal){
      if(sockets[f]===WALK)assert.ok(moduleDistance(id,...side(f,0,centreRoof,2.997),.3,false)>.20);
      if(sockets[f]===COVERED_WALK){
        assert.ok(moduleDistance(id,...side(f,0,centreRoof,2.997),.3,false)<0);
        assert.equal(materialAt(id,side(f,0,centreRoof,2.997)).length,1);
      }
      if(sockets[f]===WALK||sockets[f]===COVERED_WALK){
        assert.ok(moduleDistance(id,...side(f,0,FLOOR-DECK_DEPTH*.5,2.999),.3,false)<0);
        for(const [y] of WALK_RAILS)assert.ok(moduleDistance(id,...side(f,1.36,y,2.999),.3,false)<0);
        assert.ok(moduleDistance(id,...side(f,0,.3,2.999),.3,false)>.29);
      }
    }
  }
  assert.ok(count>=4);
});

test('gallery rail profiles keep square ends while the exposed stock is rounded',()=>{
  const id=family('gallery'),f=horizontal.find(f=>shapes[id].sockets[f]===COVERED_WALK);
  const [cap,hy,w]=WALK_RAILS[0];
  for(const d of [0,.5,1.3,1.9,2.4,2.8,2.99])
    assert.ok(moduleDistance(id,...side(f,0,FLOOR+2.20,d),.2,false)>.19);
  assert.ok(moduleDistance(id,...side(f,1.36+w-.001,cap+hy-.001,2.68),.2,false)>0);
  assert.ok(moduleDistance(id,...side(f,1.36+w-.001,cap+hy-.001,2.98),.2,false)<0);
  assert.ok([...roots(id)].some(i=>primitiveKind(primitives[i])===TURNED&&primitives[i][16]===BRASS));
});

test('covered elbow soffits meet the central plate without altering the port profile',()=>{
  const covered=m=>horizontal.filter(f=>m.sockets[f]===COVERED_WALK);
  const id=family('gallery',m=>{const arms=covered(m);return arms.length===2&&(arms[0]>>1)!==(arms[1]>>1);});
  assert.ok(id>=0);
  for(const f of covered(shapes[id])){
    for(const d of [0,1.3,WALK_HALF-.01,WALK_HALF,WALK_HALF+.01,2.1,2.75])
      assert.ok(moduleDistance(id,...side(f,0,2.18,d),.2,false)<=1e-8);
    assert.ok(moduleDistance(id,...side(f,0,2.18,2.999),.2,false)>.02);
  }
});

test('the ridge cap continues through every covered socket and stays within the cell',()=>{
  const p=sectionFor(COVERED_WALK).at(-1),y=p.center+.16+p.thickness+p.ridgeRise*.5;
  for(const [id,m] of shapes.entries())for(const f of horizontal){
    if(m.sockets[f]!==COVERED_WALK)continue;
    assert.deepEqual(materialAt(id,side(f,0,y,2.999)),[TILE]);
    assert.deepEqual(materialAt(id,side(f,p.ridgeHalf*2,y,2.999)),[]);
    checkSection(id,f,0,y,COVERED_WALK);
  }
  assert.ok(p.center+.184+p.thickness+p.ridgeRise<3);
});

test('roof valleys and shoji slats have a single material owner',()=>{
  const id=family('gallery',({sockets})=>horizontal.filter(f=>sockets[f]===COVERED_WALK).length>2);
  assert.ok(id>=0);
  for(const v of [.25,.8,1.45,2.05])for(const offset of [-.01,.01]){
    const p=sectionFor(COVERED_WALK).at(-1);
    const u=v-Math.abs(offset),t=u/p.half;
    const y=p.center+.16-.60*t+.21*t*t+.012*(1-Math.cos(2*Math.PI*u/p.pitch));
    assert.equal(materialAt(id,[v,y,v+offset]).length,1);
  }
  const closed=family('gallery',({sockets})=>horizontal.some(f=>!sockets[f]));
  const f=horizontal.find(f=>!shapes[closed].sockets[f]);
  const at=(u,y,v)=>materialAt(closed,side(f,u,y,v));
  assert.deepEqual(at(0,.29,1.335),[PAPER]);
  assert.deepEqual(at(0,.29,1.300),[WOOD]);
  assert.deepEqual(at(0,.29,1.370),[WOOD]);
});

test('court well stays open, and the inset interstorey join closes the plenum',()=>{
  const well=family('atrium-through'),lower=family('hall',m=>m.sockets[2]===FLOOR_JOIN),upper=family('hall',m=>m.sockets[3]===FLOOR_JOIN);
  for(const y of [-2.999,-1.605,.2,2.999])assert.ok(moduleDistance(well,0,y,0,.5,false)>.49);
  assert.ok(moduleDistance(well,0,-1.605,WELL_HALF+.2,.5,false)<0);
  for(const [id,sign] of [[lower,1],[upper,-1]]){
    assert.ok(moduleDistance(id,0,sign*2.999,0,.5,false)<0);
    assert.ok(moduleDistance(id,2.37,sign*2.999,2.37,.5,false)<0);
    assert.ok(moduleDistance(id,2.52,sign*2.999,0,.5,false)>0);
  }
});

test('gate diverts the timber spine without narrowing its HALL passage',()=>{
  const id=family('timber-gate',m=>m.sockets[2]===TIMBER&&m.sockets[3]===TIMBER);
  const pillar=family('pillar',m=>m.sockets[2]===TIMBER&&m.sockets[3]===TIMBER);
  for(const sign of [-1,1])for(const x of [-.53,-.42,0,.42,.53])for(const z of [-.43,-.30,0,.30,.43]){
    const p=[x,sign*2.999,z];
    assert.equal(moduleDistance(id,...p,.25,false)<0,moduleDistance(pillar,...p,.25,false)<0);
  }
  for(const x of [-2.99,-1.3,0,1.3,2.99])for(const y of [FLOOR+.15,.3,1.6])
    assert.ok(moduleDistance(id,x,y,0,.15,false)>.14);
});

test('stair treads and sloping rails are real geometry in both cells',()=>{
  const foot=family('stair-foot'),head=family('stair-head');
  for(const sign of [-1,1])for(let i=0;i<16;i++){
    const z=sign*(RUN_HALF-(i+.5)*TREAD_RUN),y=FLOOR+(sign>0?3:0)+(i+.5)*TREAD_RISE;
    const treadY=y-TREAD_HALF*.5,treadCell=treadY>3?head:foot,tdy=treadY>3?treadY-6:treadY;
    assert.ok(moduleDistance(treadCell,sign*.82,tdy,z,.25,false)<0);
    assert.ok(moduleDistance(y>3?head:foot,sign*.82,y-(y>3?6:0)+.018,z,.25,false)>0);
    const rail=y+STAIR_RAIL_RISE,railCell=rail>3?head:foot,rdy=rail>3?rail-6:rail;
    assert.ok(moduleDistance(railCell,sign*.12,rdy,z,.25,false)<0);
  }
  assert.ok(TREAD_HALF<=TREAD_RISE/2);
  for(const id of [foot,head]){
    assert.ok([...roots(id)].some(i=>primitiveKind(primitives[i])===FLIGHT));
    assert.ok([...roots(id)].some(i=>primitiveKind(primitives[i])===HANDRAIL));
    checkSection(id,id===foot?2:3,.82,-.10,SHAFT);
  }
});

test('turned lantern stays optional without changing its light centre',()=>{
  for(const name of ['bridge','gallery','hall']){
    const id=family(name),centre=[.92,.74,1.0];
    const capsule=[...roots(id)].find(i=>primitives[i][16]===LAMP);
    assert.equal(primitiveKind(primitives[capsule]),TURNED);
    assert.deepEqual(materialAt(id,centre),[LAMP]);
    assert.ok(moduleDistance(id,...centre,.25,true)<0);
    assert.ok(moduleDistance(id,...centre,.25,false)>0);
  }
});

test('BVH preserves the same CSG and fixture semantics as an unculled scan',()=>{
  let seed=51;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296-.5)*6.15;
  for(const [id] of shapes.entries()){
    const indices=[...roots(id)];
    for(let i=0;i<40;i++){
      const p=[random(),random(),random()],fixtures=!!(i&1);
      const reference=indices.reduce((d,j)=>fixtures||!(primitives[j][3]&2)?Math.min(d,solidDistance(primitives,j,...p)):d,1);
      assert.ok(Math.abs(moduleDistance(id,...p,1,fixtures)-reference)<1e-7,`${id}: ${p}`);
    }
  }
});

test('shape packets preserve the selected topology and orientation independently of page arrival',()=>{
  const id=modules.findIndex(m=>m.family==='hall'),word=(id|(3<<9)|(194<<11)|(7731<<19))>>>0;
  function load(order){const p=Object.create(Pages.prototype);p.cache=new Map();p.onPage=()=>{};
    for(const y of order)p.accept([0,y,0],new Uint32Array(512).fill(word));return p;}
  const a=load([-1,0]),b=load([0,-1]);
  for(const y of [-8,-1,0,7])assert.equal(a.geometry(2,y,4),b.geometry(2,y,4));
  const packet=assembleRows(new Uint32Array(512).fill(word));
  assert.equal(packet.byteLength,4096);assert.equal(packet[1],word);
  assert.equal(packet[0],shapeWord(word));
  assert.equal(new Set(orientations.map(String)).size,24);
  for(const basis of [...ROT,...orientations])assert.deepEqual(local(basis,global(basis,[1,2,3])),[1,2,3]);
});
