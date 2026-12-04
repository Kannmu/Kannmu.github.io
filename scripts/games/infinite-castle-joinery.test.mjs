import assert from 'node:assert/strict';
import {test} from 'node:test';

import {FRAME, FLIGHT, HANDRAIL, GABLE, WALK_HALF, WALK_RAILS, SCREEN_AXIS, SCREEN_STILE, TREAD_RUN, TREAD_RISE, TREAD_HALF, boxDistance} from '../../docs/games/infinite-castle/sdf-joinery.js';
import {orientations, shapes, shapeWord, assembleRows} from '../../docs/games/infinite-castle/sdf-assembly.js';
import {modules,local,global,ROT,FACE,horizontal,FLOOR,WALK,HALL,TIMBER,ATRIUM} from '../../docs/games/infinite-castle/sdf-lattice.js';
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

test('every assembled yaw presents the same walk profile and keeps wide doors and wells clear',()=>{
  for(const [id,{sockets}] of shapes.entries())for(const basis of ROT){
    for(const f of horizontal){
      const port=sockets[f];if(port!==WALK&&port!==HALL)continue;
      const [dx,,dz]=global(basis,FACE[f]);
      const sample=(across,y)=>moduleDistance(id,...local(basis,[2.9999*dx-across*dz,y,2.9999*dz+across*dx]),1,false);
      const width=port===WALK?1.41:2.99;
      for(const x of [-width,0,width])assert.ok(sample(x,FLOOR-.01)<0,`deck ${id}:${f}`);
      assert.ok(sample(0,FLOOR+.15)>.14,`door ${id}:${f}`);
      if(port===WALK)for(const sign of [-1,1])for(const [y,hw,hy] of [[-.55,.045,.055],[-1.06,.032,.035]]){
        for(const [u,v] of [[0,0],[-.99,-.99],[.99,.99]])assert.ok(sample(sign*1.36+u*hw,y+v*hy)<0,`rail ${id}:${f}`);
        assert.ok(sample(sign*1.36,y+hy+.002)>0,`rail crown ${id}:${f}`);
      }
    }
    for(const f of [2,3]){
      const p=local(basis,[0,FACE[f][1]*2.9999,0]);
      if(sockets[f]===TIMBER)assert.ok(moduleDistance(id,...p)<0);
      if(sockets[f]===ATRIUM)assert.ok(moduleDistance(id,...p)>1);
    }
  }
});

test('guard elbows are solid with a single owner and straight rails have no breaks',()=>{
  for(const [id,m] of shapes.entries()){
    if(!['bridge','pillar'].includes(m.family)||!horizontal.some(f=>m.sockets[f]===WALK))continue;
    for(const sx of [-1,1])for(const sz of [-1,1])for(const [y,w] of [[-.55,.045],[-1.06,.032]]){
      const beams=parts(id).filter(a=>Math.abs(a[1]-y)<1e-7);
      for(const dx of [-.8,0,.8])for(const dz of [-.8,0,.8]){
        const p=[sx*1.36+dx*w,y,sz*1.36+dz*w];
        assert.equal(beams.filter(a=>primitiveDistance(a,...p)<0).length,1,`corner ${id} ${p}`);
      }
    }
  }
});

test('paper has a sill, hanging lamps reach the soffit, and each landing rail seats in its newel',()=>{
  for(const [id,m] of shapes.entries()){
    const solids=parts(id);
    for(const sheet of solids.filter(a=>a[16]===3)){
      for(const y of [FLOOR+.001,FLOOR+.089,FLOOR+.091,1.804])assert.ok(moduleDistance(id,sheet[0],y,sheet[2])<0);
    }
    if(m.family==='gallery'||m.family==='hall')for(const y of [1.065,1.55,2.034,2.036])assert.ok(moduleDistance(id,.92,y,1)<0);
    if(m.family==='stair-foot')for(const sign of [-1,1])for(const z of [2.249,2.251,2.789,2.791,2.895])assert.ok(moduleDistance(id,sign*1.36,2.45,z)<0);
  }
});

test('perimeter screens seat in their shared half stiles without blocking a HALL opening',()=>{
  let count=0;
  for(const [id,m] of shapes.entries()){
    if(m.family!=='hall'&&!m.family.startsWith('atrium-'))continue;
    for(const face of horizontal){
      if(m.sockets[face]===HALL)continue;
      for(const edge of horizontal){
        if((edge>>1)===(face>>1))continue;
        for(const turn of ROT){
          const side=global(turn,FACE[face]),across=global(turn,FACE[edge]);
          const sample=(u,y,v)=>moduleDistance(id,...local(turn,side.map((s,i)=>s*v+across[i]*u+(i===1?y:0))),1,false);
          for(const y of [-1.499,-1.41,.61,1.802]){
            assert.ok(sample(2.9999,y,2.915)<0,`unsealed screen edge ${id}:${face}:${edge}`);
            assert.ok(sample(2.89,y,2.915)<0,`unseated screen ${id}:${face}:${edge}`);
          }
          if(m.sockets[edge]===HALL)assert.ok(sample(2.9999,.61,2.78)>.05,`obstructed HALL edge ${id}:${edge}`);
          count++;
        }
      }
    }
  }
  assert.ok(count>1000);
});

test('sixteen treads meet under each riser and the rear newels bear on the landing',()=>{
  const foot=parts(34),head=parts(35);
  for(const sign of [-1,1])for(let j=1;j<16;j++){
    const z=sign*(2.25-j*4.5/16),top=FLOOR+(sign>0?3:0)+(j-.5)*3/16;
    const module=top<3?foot:head,y=top-(module===foot?0:6)-.006;
    for(const delta of [-.0001,.0001]){
      assert.ok(module.some(a=>a[16]===1&&primitiveDistance(a,sign*.82,y,z+delta)<0),`riser gap ${sign}:${j}`);
    }
  }
  for(const sign of [-1,1]){
    const dx=sign*1.36;
    assert.ok(moduleDistance(34,dx,1.32,2.895)<0);
    assert.ok(moduleDistance(34,dx,1.10,2.895)>.15);
    assert.ok(moduleDistance(35,dx,-2.9,2.895)>.15);
  }
});

test('gallery gable ends contact both slopes without protruding above the roof',()=>{
  for(const [id,m] of shapes.entries()){
    if(m.family!=='gallery'||m.cap)continue;
    const solids=parts(id),gable=solids.filter(a=>a[3]===GABLE);
    const tile=solids.filter(a=>a[16]===4);
    assert.equal(gable.length,2);
    for(const end of gable)for(const z of [-2.16,-1,0,1,2.16]){
      const top=end[1]+end[11]-end[18]*Math.abs(z);
      assert.ok(primitiveDistance(end,end[0],top-.005,z)<0);
      assert.ok(primitiveDistance(end,end[0],top+.005,z)>0);
      assert.ok(tile.some(a=>primitiveDistance(a,end[0],top-.005,z)<0),`loose gable ${id}:${z}`);
    }
  }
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

test('gallery screen ends have one solid stile at closed returns, including every cap/base',()=>{
  for(const [id,m] of shapes.entries())if(m.family==='gallery'){
    for(const sx of [-1,1])for(const sz of [-1,1]){
      if(m.sockets[Number(sx<0)]&&m.sockets[4+Number(sz<0)])continue;
      for(const y of [-1.44,-.11,.60,1.61])for(const dx of [-.06,0,.06])for(const dz of [-.06,0,.06]){
        const p=[sx*(SCREEN_AXIS+dx),y,sz*(SCREEN_AXIS+dz)];
        const stiles=parts(id).filter(a=>a[16]===1&&Math.abs(a[7]-SCREEN_STILE)<1e-8&&primitiveDistance(a,...p)<0);
        assert.equal(stiles.length,1,`corner ${id}:${p}`);
      }
    }
  }
});

test('the bracket root seats in the column rib on every WALK arm',()=>{
  for(const [id,m] of modules.entries())if(m.family==='pillar')for(const f of horizontal){
    if(m.sockets[f]!==WALK)continue;
    for(const reach of [.544,.546,.553,.559,.561])for(const y of [FLOOR-.33,FLOOR-.55]){
      const [dx,,dz]=FACE[f];assert.ok(moduleDistance(id,dx*reach,y,dz*reach)<0,`loose bracket ${id}:${f}`);
    }
  }
});

test('landing lips guard the drop, preserve the active lane, and return both inner rails',()=>{
  const foot=modules.findIndex(m=>m.family==='stair-foot'),head=modules.findIndex(m=>m.family==='stair-head');
  for(const [id,side] of [[foot,1],[head,-1]])for(const [y] of WALK_RAILS){
    for(const u of [.01,.4,.82,1.306,1.310,1.314,1.33])assert.ok(moduleDistance(id,side*u,y,-2.30)<0);
    assert.ok(moduleDistance(id,-side*.82,y,-2.30)>.24);
  }
  for(const sign of [-1,1])for(let j=0;j<=64;j++){
    const t=j/64,z=sign*(2.25-4.5*t),y=FLOOR+(sign>0?3:0)+3*t+.95;
    assert.ok(moduleDistance(y>3?head:foot,sign*.12,y>3?y-6:y,z)<1e-8);
  }
  for(const x of [-.11,0,.11])assert.ok(moduleDistance(foot,x,FLOOR+3+.95,2.25)<0);
});

test('atrium bearing patches match every relative yaw and leave the lightwell open',()=>{
  const ids=modules.map((_,i)=>i),lower=ids.filter(i=>modules[i].sockets[2]===ATRIUM),upper=ids.filter(i=>modules[i].sockets[3]===ATRIUM);
  for(const a of lower)for(const b of upper)for(const rot of ROT){
    for(const x of [-2.76,-2.64,2.64,2.76])for(const z of [-2.76,-2.64,2.64,2.76]){
      assert.ok(moduleDistance(a,x,2.999,z)<0);
      assert.ok(moduleDistance(b,...local(rot,[x,-2.999,z]))<0);
    }
    assert.ok(moduleDistance(a,0,2.999,0)>1.5);
    assert.ok(moduleDistance(b,0,-2.999,0)>1.5);
  }
  const middle=ids.find(i=>modules[i].family==='atrium-through');
  for(let y=-3;y<=3;y+=.25)assert.ok(moduleDistance(middle,0,y,0)>1.5);
});

test('the timber gate takes the same column section, but clears a full-height passage',()=>{
  const column=modules.findIndex(m=>m.family==='pillar'),gate=modules.findIndex(m=>m.family==='timber-gate');
  for(const rot of ROT)for(const y of [-2.999,2.999])for(let ix=-12;ix<=12;ix++)for(let iz=-12;iz<=12;iz++){
    const p=[ix*.047,y,iz*.047];
    near(moduleDistance(gate,...local(rot,p),.15),moduleDistance(column,...p,.15));
  }
  for(let x=-3;x<=3;x+=.25)for(const y of [-1.20,.1,1.50])assert.ok(moduleDistance(gate,x,y,0,.25)>.24);
  assert.ok(moduleDistance(column,0,.1,0)<0);
});

test('bounded tread distance agrees with exhaustive boxes, including risers and end grain',()=>{
  let seed=731;const draw=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296-.5);
  for(const a of primitives.filter(a=>a[3]===FLIGHT))for(let n=0;n<3000;n++){
    const x=draw()*3,y=draw()*9,z=n%3?draw()*12:((n%a[19])-a[19]/2)*TREAD_RUN*a[18];let reference=Infinity;
    for(let i=0;i<a[19];i++){
      const j=i-(a[19]-1)/2;
      reference=Math.min(reference,boxDistance(Math.abs(x)-a[7],Math.abs(y-j*TREAD_RISE)-TREAD_HALF,Math.abs(z-j*a[18]*TREAD_RUN)-TREAD_RUN/2));
    }
    near(primitiveDistance(a,a[0]+x,a[1]+y,a[2]+z),reference);
  }
});

test('spatial cuts preserve unculled SDF minima with and without optional fixtures',()=>{
  let seed=51;const coordinate=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296-.5)*6.4;
  for(const [id,m] of shapes.entries()){
    if(m.family.startsWith('stair'))continue; // Physics deliberately substitutes ramps here.
    const all=parts(id);
    for(let i=0;i<40;i++){
      const p=[coordinate(),coordinate(),coordinate()],fixtures=!!(i&1);
      const reference=all.reduce((d,a)=>fixtures||!(a[3]&2)?Math.min(d,primitiveDistance(a,...p)):d,1);
      near(moduleDistance(id,...p,1,fixtures),reference);
    }
  }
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
