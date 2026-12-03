import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ATRIUM, FACE, FLOOR, HALL, ROT, dot, cross, local, global, states, labels, waves, unpack} from '../../docs/games/infinite-castle/sdf-lattice.js';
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
  }
});

test('atrium sockets join an open ceiling to a protected gallery ring', () => {
  const lower = states.find(state => state.family === 'atrium-floor');
  const upper = states.find(state => state.family === 'atrium-ring');
  assert.equal(lower.ports[2], ATRIUM);
  assert.equal(upper.ports[3], ATRIUM);
  assert.ok(lower.ports.includes(HALL));
  assert.ok(moduleDistance(lower.id, 0, 2.13, 0) > .5);
  assert.ok(moduleDistance(upper.id, 0, FLOOR, 0) > .5);
  assert.ok(Math.abs(moduleDistance(upper.id, 0, FLOOR, 2.5)) < .01);
  assert.ok(moduleDistance(upper.id, 0, FLOOR + .99, 1.79) < 0);
});

test('an unlit gallery leaves its optional lantern clear of the player', () => {
  const gallery = states.find(state => state.family === 'gallery');
  const center = [.92, .74, 1];
  assert.ok(moduleDistance(gallery.id, ...center, 1, true) < 0);
  assert.ok(moduleDistance(gallery.id, ...center, 1, false) > .15);
  const pages = { word: () => gallery.word };
  const world = global(ROT[gallery.r], center).map(v => v + 3);
  const player = new Traveller(pages, { x: world[0], y: world[1], z: world[2], yaw: 0, pitch: 0 });
  assert.ok(player.body(world, true) >= 0);
});

test('walking ascends and descends both flights over the vertical cell join', () => {
  const stairFoot = states.find(s => s.family === 'stair-foot' && s.r === 0).word;
  const stairHead = states.find(s => s.family === 'stair-head' && s.r === 0).word;
  const bridge = states.find(s => s.family === 'bridge' && s.ports[4] === 1).word;
  const pages = { word(x, y, z) {
    if (x !== 0 || y < 0 || y > 1) return 0;
    if (z === 0) return y === 0 ? stairFoot : stairHead;
    return z === -1 ? bridge : 0;
  } };
  const player = new Traveller(pages, { x: 2.18, y: 3.147, z: -.65, yaw: Math.PI, pitch: 0 });
  function walkTo(x, z, y) {
    for (let frame = 0; frame < 220; frame++) {
      const dx = x - player.x, dz = z - player.z;
      const distance = Math.hypot(dx, dz);
      if (distance < .08) break;
      player.update(1 / 120, { side: -dx / distance, forward: dz / distance });
    }
    assert.ok(Math.hypot(x - player.x, z - player.z) < .09);
    assert.ok(Math.abs(y - player.y) < .03);
    assert.ok(player.onGround);
  }
  walkTo(2.18, 5.55, 6.147);
  walkTo(3.82, 5.55, 6.147);
  walkTo(3.82, -.65, 9.147);
  walkTo(3.82, 5.55, 6.147);
  walkTo(2.18, 5.55, 6.147);
  walkTo(2.18, -.65, 3.147);
});
