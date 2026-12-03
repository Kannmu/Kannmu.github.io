import assert from 'node:assert/strict';
import {test} from 'node:test';
import {FACE, ROT, dot, cross, local, global, states, labels, waves, unpack} from '../../docs/games/infinite-castle/sdf-lattice.js';
import {solveChunk} from '../../docs/games/infinite-castle/sdf-world.js';
import {moduleDistance} from '../../docs/games/infinite-castle/sdf-shape.js';
import {cameraFrame} from '../../docs/games/infinite-castle/sdf-pages.js';
import {Traveller} from '../../docs/games/infinite-castle/sdf-traveller.js';

test('four yaw bases preserve world up, including a pitched camera',()=>{
  assert.equal(new Set(ROT.map(String)).size,4);
  for(const basis of ROT)assert.deepEqual(basis[1],[0,1,0]);
  for(const b of ROT){assert.equal(dot(cross(b[0],b[1]),b[2]),1);assert.deepEqual(local(b,global(b,[1,7,5])),[1,7,5]);}
  for(const yaw of [0,.71,2.1,4.7]){
    const {right,top,forward}=cameraFrame({yaw,pitch:-.27});
    assert.equal(right[1],0);
    for(const v of [right,top,forward])assert.ok(Math.abs(dot(v,v)-1)<1e-8);
    assert.ok(Math.abs(dot(top,right))+Math.abs(dot(right,forward))<1e-8);
  }
});

test('rotated sockets match on internal faces and independently solved negative-coordinate chunks',()=>{
  const signatures=new Map(states.map((s,i)=>[s.word,labels[i]]));
  for(const seed of [0,8745,8981265,73293]){const field=waves(seed),cells=new Map();
    for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){
      const packet=solveChunk(seed,field,x,y,z);assert.equal(packet.byteLength,2048);
      if(x===0&&z===0)assert.deepEqual(packet,solveChunk(seed,field,x,y,z));
      packet.forEach((v,i)=>cells.set([x*8+(i&7),y*8+((i>>3)&7),z*8+(i>>6)].join(),signatures.get(v&2047)));}
    for(const [k,s] of cells){const p=k.split(',').map(Number);for(const f of [0,2,4]){const other=cells.get(p.map((v,i)=>v+FACE[f][i]).join());if(other)assert.equal(s[f],other[f^1],`${k}, face ${f}`);}}
  }
});

test('walking rests on the same deck the SDF describes; fast flight cannot tunnel through it',()=>{
  for(const rotation of [0,1,2,3]){
    const up=[0,1,0];
    const state={word:2|(rotation<<6)};
    const pages={word(x,y,z){return (x||y||z)?0:state.word;}};
    const pos=up.map(v=>3+v*.18);const player=new Traveller(pages,{x:pos[0],y:pos[1],z:pos[2],yaw:0,pitch:0,up});
    for(let i=0;i<80;i++)player.update(1/60,{});assert.ok(player.onGround);
    const eye=[player.x,player.y,player.z],height=dot(eye.map(v=>v-3),up);assert.ok(height>-.06&&height<.18);
    player.setFly(true);const stop=player.move(eye,up.map(v=>-v*8));const q=local(ROT[unpack(state.word).rot],stop.map(v=>v-3));
    assert.ok(q[1]>-1.54);assert.ok(moduleDistance(2,...q)>.22);
  }
});
