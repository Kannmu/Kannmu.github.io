import test from 'node:test';
import assert from 'node:assert/strict';
import { Land,N,H,TILE,LAYER,WIDTH,EYE,FORMS,coord,density,incident,applyEdits,makeSurface } from '../../docs/games/foldlight/land.js';
import { generate } from '../../docs/games/foldlight/generator.js';
import { MODULE_CATALOG,STRUCTURAL_MODULES } from '../../docs/games/foldlight/core/catalog.js';
import { CUBE_CORNERS,getMarchingSurface } from '../../docs/games/foldlight/core/marchingCubes.js';
import { spawn,Walker } from '../../docs/games/foldlight/walk.js';
import { collect,seedName,unpack,saveKey,DEFAULT_SEED } from '../../docs/games/foldlight/notebook.js';
import { chart,survey,mark } from '../../docs/games/foldlight/atlas.js';

const tiles=new Map();const key=(cx,cz)=>coord(cx,cz);
for(let cx=-1;cx<=1;cx++)for(let cz=-1;cz<=1;cz++)tiles.set(key(cx,cz),generate({seed:DEFAULT_SEED,cx,cz,edits:[]}));
function city(){const l=new Land();for(const [k,c] of tiles)l.chunks.set(k,{cx:c.cx,cz:c.cz,masks:c.base.slice()});return l;}
const axes={side:0,forward:0,turn:0,tilt:0,run:false};

test('seeded chunks reproduce in any order; all six shared faces agree, including negative coordinates',()=>{
  const l=city();assert.equal(STRUCTURAL_MODULES.length,200);assert.equal(FORMS.length,13);
  for(const {cx,cz,base} of [...tiles.values()].reverse()){
    assert.deepEqual(generate({seed:DEFAULT_SEED,cx,cz,edits:[]}).masks,base);
    for(let y=0;y<H;y++)for(let z=cz*N;z<(cz+1)*N;z++)for(let x=cx*N;x<(cx+1)*N;x++){
      const m=MODULE_CATALOG[l.cell(x,y,z)];assert.ok(STRUCTURAL_MODULES.includes(m.index));
      for(const [dx,dy,dz,side,other] of [[1,0,0,'E','W'],[0,1,0,'U','D'],[0,0,1,'S','N']]){
        const neighbor=l.cell(x+dx,y+dy,z+dz);if(neighbor!==undefined)assert.equal(m.faces[side],MODULE_CATALOG[neighbor].faces[other]);}
    }
  }
  assert.notDeepEqual(generate({seed:'另一个世界',cx:0,cz:0,edits:[]}).masks,tiles.get('0,0').base);
});

test('all 256 mask surfaces are exactly the collision isosurface; normals point out of stone',()=>{
  for(let m=0;m<256;m++){
    CUBE_CORNERS.forEach(([x,y,z],bit)=>assert.equal(density(m,x,y,z),m>>bit&1));
    const {positions:p,normals:n}=getMarchingSurface(m);
    for(let i=0;i<p.length;i+=9){const c=[0,1,2].map(j=>(p[i+j]+p[i+3+j]+p[i+6+j])/3);
      assert.ok(Math.abs(density(m,...c)-.5)<1e-6);assert.ok(density(m,...c.map((v,j)=>v+n[i+j]*.0001))<.5);}
  }
});

test('a border fold changes all incident cells, remains supported, rebuilds and reverses exactly',()=>{
  const l=city();let v;
  outer:for(let z=-N+1;z<N;z++)for(let y=1;y<H;y++)if(l.canFlip([0,y,z])){v=[0,y,z];break outer;}
  assert.ok(v);const before=incident(...v).map(({x,y,z})=>l.cell(x,y,z));
  const changed=l.flip(v);assert.ok(changed.length>=2);assert.equal(l.edits.size,1);
  incident(...v).forEach(({x,y,z,bit},i)=>{assert.equal(l.cell(x,y,z),before[i]^(1<<bit));assert.ok(STRUCTURAL_MODULES.includes(l.cell(x,y,z)));});
  for(const c of changed){const reloaded=applyEdits(tiles.get(key(c.cx,c.cz)).base,c.cx,c.cz,l.edits);assert.deepEqual(reloaded,c.masks);const mesh=makeSurface(c.masks);assert.equal(mesh.cells.length,mesh.position.length/9);}
  assert.ok(l.flip(v).length);assert.equal(l.edits.size,0);
  for(const [k,c] of l.chunks)assert.deepEqual(c.masks,tiles.get(k).base);
  assert.ok(!l.canFlip([0,H,0]));assert.ok(!l.canFlip([-N,1,-N]));assert.ok(!l.canFlip(v,{x:v[0]*TILE,y:v[1]*LAYER+1,z:v[2]*TILE}));
});

test('collisions use the visible slope; a walker climbs, jumps, lands and cannot enter unloaded terrain',()=>{
  const l=new Land(),masks=new Uint8Array(N*N*H);l.chunks.set('0,0',{cx:0,cz:0,masks});
  // The diagonal tetrahedral split gives mask 6 a ramp and mask 9 a ledge.
  masks[2*N+2]=6;const z=2.53*TILE,x=2.8*TILE;const floor=l.floor(x,z);assert.ok(floor>0&&floor<LAYER);
  assert.ok(l.solid(x,floor-.01,z));assert.ok(!l.solid(x,floor+.01,z));
  const w=new Walker(l,{x:2.48*TILE,y:EYE,z,yaw:0,pitch:0});
  for(let i=0;i<24;i++)w.update(1/60,{...axes,side:1});assert.ok(w.y>EYE+.1);assert.ok(Math.abs(w.y-EYE-l.floor(w.x,w.z))<.05);
  masks[2*N+2]=9;w.place({x:2.7*TILE,y:EYE,z,yaw:0,pitch:0});
  for(let i=0;i<45;i++)w.update(1/60,{...axes,side:-1});assert.ok(w.x>2.5*TILE);assert.equal(w.y,EYE);
  w.place({x:30,y:EYE,z:30,yaw:0,pitch:0});w.update(.05,axes);w.jump();for(let i=0;i<12;i++)w.update(1/60,axes);assert.ok(w.y>EYE+.55);
  for(let i=0;i<70;i++)w.update(1/60,axes);assert.ok(Math.abs(w.y-EYE)<.01);
  for(let i=0;i<600;i++)w.update(1/60,{...axes,side:1,run:true});assert.ok(w.x<WIDTH-.20&&w.x>WIDTH-1);assert.equal(l.canStand(-1,0,0),false);
});

test('a local book restores prints, edits, named places, surveyed terrain and safe poses per world',()=>{
  const l=city(),p=spawn(l),b=unpack(null);assert.ok(l.canStand(p.x,p.y-EYE,p.z));
  const m=STRUCTURAL_MODULES.find(i=>MODULE_CATALOG[i].feature==='ridge');assert.ok(collect(b,m,p));assert.equal(collect(b,m,p),false);
  survey(b,l,0,0);survey(b,l,-1,-1);survey(b,l,999,999);assert.equal(Object.keys(b.charts).length,2);assert.equal(b.charts['-1,-1'],chart(l,-1,-1));
  assert.ok(mark(b,'石桥',p));b.edits=['-1,2,0'];b.history=['-1,2,0'];b.pose=b.prints.ridge.pose;b.sun='dusk';
  assert.deepEqual(unpack(JSON.stringify(b)),b);assert.equal(unpack('{').pose,null);assert.equal(unpack('{"v":1,"pose":{"x":1e90}}').pose,null);
  assert.equal(seedName('  石头  '),'石头');assert.equal(seedName(' '),DEFAULT_SEED);assert.notEqual(saveKey('A'),saveKey('B'));
});
