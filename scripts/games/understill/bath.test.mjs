import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plan, origin, across, construct, offset, rotate } from '../../../public/games/understill/basin.mjs';
import { footing, walk } from '../../../public/games/understill/footing.mjs';
import { boundaries, measure } from '../../../public/games/understill/sound.mjs';
import { bake } from '../../../public/games/understill/transport.mjs';
import { radiosity } from '../../../public/games/shared/quad-radiosity.mjs';

function build(address) {
  const p=plan(address),model=construct(p);
  return {plan:p,model,ground:footing(model.quads)};
}
test('opposing moves cancel, but a circuit has oriented area',()=>{
  let a=origin;
  for(let i=0;i<1000;i++){
    const s=i%4;
    assert.deepEqual(across(across(a,s),s^2),a);
    a=across(a,s);
  }
  assert.deepEqual(a,[0,0,-250]);
});

function march(room,pos,edge,x,z) {
  const from=pos.slice();
  const next=walk(room,pos,x,z,()=>edge);
  const a=next===room?0:edge.shift[0],b=next===room?0:edge.shift[2];
  assert(Math.hypot(pos[0]+a-from[0]-x,pos[2]+b-from[2]-z)<1e-4,
    JSON.stringify({id:room.plan.id,from,pos,x,z}));
  return next;
}
test('cross both halves of every stair with collisions and reversible height change',()=>{
  const kinds=new Set();
  for(let i=0;i<48;i++){
    const room=build([i,0,0]);
    kinds.add(room.plan.kind);
    for(const g of room.plan.ports){
      const n=build(g.other),q=n.plan.ports[g.side^2];
      const edge={room:n,shift:offset(room.plan,g.side,n.plan)};
      const pos=rotate(g.side,g.u,0,-g.radius+.05);
      const move=(r,a,b)=>{
        const [x,,z]=rotate(g.side,a,0,b);
        return march(r,pos,edge,x,z);
      };
      assert.equal(move(room,0,-g.end+g.r+g.radius-.05),room);
      assert(Math.abs(pos[1]-g.base)<.00001);
      assert.equal(move(room,-g.u*2,0),n);
      assert(Math.abs(pos[1]-q.base)<.00001);
      assert.equal(move(n,0,-q.end+q.r+q.radius-.05),n);
      assert.equal(pos[1],0);
    }
  }
  assert.equal(kinds.size,12);
});
test('baked indirect light, entry, collision and time of decay',()=>{
  const room=build(origin);
  const pos=[-2.18,1.05,11.67];
  assert(Math.abs(room.ground(pos[0],pos[2],pos[1])-pos[1])<.001);
  walk(room,pos,0,-28,()=>null);
  assert(pos[2]<-3);
  assert(pos[2]>-16);
  room.index=boundaries(room);
  const hall=measure(room,[0,1.65,4]), stairs=measure(room,[-4.82,2.4,-20.4]);
  assert(hall.low>stairs.low && hall.low>hall.high);
  const atlas=bake(radiosity,room.plan,room.model.quads);
  assert.equal(atlas.texels.length,atlas.width*atlas.height*4);
  assert(atlas.texels.some((v,i)=>i%4===0&&v>90));
});
test('the rising helix passes its first tread on a different level',()=>{
  const room=build([-1,0,0]), pos=[4.9,0,-.8];
  for(let i=0;i<620;i++){
    const a=i*Math.PI/200;
    walk(room,pos,4.9*Math.cos(a)-pos[0],4.9*Math.sin(a)-pos[2],()=>null);
    if(i===400)assert(pos[1]>=8.38);
  }
  assert(pos[1]>12);
});
test('the service aisles connect all four exits in either direction',()=>{
  for(let i=0;i<80;i++){
    const room=build([i,0,0]), {w,d}=room.plan;
    for(const dir of [-1,1]){
      const x=w-.43,z=d-.43,pos=[-x*dir,0,-z];
      for(const [a,b] of [[2*x*dir,0],[0,2*z],[-2*x*dir,0],[0,-2*z]])
        march(room,pos,null,a,b);
    }
  }
});
test('a fall clears the apron, but the same wall cannot be walked through',()=>{
  const room=build(origin),p=[2.5,1.05,9.5];
  walk(room,p,0,-2,()=>null);
  assert.equal(p[1],0);
  assert(p[2]<7.6);
  walk(room,p,0,2,()=>null);
  assert(p[2]<8.8);
});
