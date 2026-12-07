import assert from 'node:assert/strict';
import test from 'node:test';
import { KIT_MODULES,KIT_DECK as D,KIT_WATER } from '../../../docs/games/strata-courts/kit-catalog.js';
import { distance,primitiveDistance,modules,ops,primitives,recipeXZ,inverseWord,BEVEL,stairTop,SHAPE } from '../../../docs/games/strata-courts/sdf-kit.js';
import { packTile } from '../../../docs/games/strata-courts/world-native-grid.js';
const program=a=>ops.subarray(modules[4*a.id],modules[4*a.id]+modules[4*a.id+1]);
const words=a=>Array.from({length:8},(_,d)=>packTile(a.id,d&3,7,d>>2));
const at=(w,x,y,z,water=0)=>{const [u,v]=recipeXZ(x,z,inverseWord(w));return distance(w,u,y,v,water);};
const role=name=>KIT_MODULES.find(a=>a.role===name);

test('all catalog words share bounded f32 programs, pointers and only physically occupied optical footprints',()=>{
  const types=new Set();let longest=0;
  for(const a of KIT_MODULES){const p=program(a),kinds=Array.from(p,op=>primitives[op*8+3]);longest=Math.max(longest,p.length);
    assert.equal(kinds.filter(k=>k===3).length,a.pier?1:0);assert.equal(kinds.includes(SHAPE.SPRING_DRUM),a.section==='dome'||a.section==='dome_oculus');
    const wet=modules[a.id*4+3];assert.equal(Boolean(wet),kinds.includes(7));if(wet)assert.ok(p.includes(wet-1)&&primitives[(wet-1)*8+3]===7);
    for(const op of p){const i=8*op;types.add(primitives[i+3]);for(let axis=0;axis<3;axis++){
      assert.ok(primitives[i+axis]-primitives[i+4+axis]>=-1e-6&&primitives[i+axis]+primitives[i+4+axis]<=4.000001,a.name);}}
    for(const w of words(a)){
      if(a.section==='mass'){assert.ok(at(w,.03,.03,.03)<0&&at(w,2,2,2)<0);}
      if(wet){const op=wet-1,i=op*8;assert.ok(at(w,2,KIT_WATER-.001,2,1)<0&&at(w,2,.1,2)>0);assert.ok(at(w,2,0,2)===0);
        assert.ok(Math.abs((primitives[i+1]+primitives[i+5])-KIT_WATER)<1e-6);}
      else assert.ok(at(w,2,KIT_WATER-.001,2,1)>0,a.name);
      if(a.floorMask&&!a.wetMask&&!a.flight)assert.ok(at(w,2,D-.02,2)<0,a.name);
    }
  }
  for(const kind of Object.values(SHAPE))assert.ok(types.has(kind),`kind ${kind} not in authored programs`);
  assert.ok(longest<=24);assert.ok(modules.byteLength+ops.byteLength+primitives.byteLength<90_000);
});
test('real dry bridge patches span the correct faces under all D4 words; no optical bridge floor',()=>{
  const point=(d,u,depth)=>[[u,depth],[4-depth,u],[4-u,4-depth],[depth,4-u]][d];
  for(const a of KIT_MODULES.filter(a=>a.anchorMask))for(const w of words(a))for(let d=0;d<4;d++){
    const [x,z]=point(d,2,.003);if(a.faces[d]===3){assert.ok(at(w,x,D+.6,z)<0,`open bridge flank ${a.name}/${d}`);continue;}
    if(!(a.anchorMask&1<<d))continue;
    for(const tangent of [.47,.57,.67,3.33,3.43,3.53])for(const y of [D-.28,D-.24,D-.19]){const [u,v]=point(d,tangent,.003);assert.ok(at(w,u,y,v)<-.002,`${a.name}: ${d}`);}
    assert.ok(at(w,x,D+.5,z)>.1,`blocked anchor ${a.name}/${d}`);
  }
});
test('open oculi, coffered crowns, crossing vaults and ordinary dry roofs produce different sections',()=>{
  for(const a of KIT_MODULES.filter(a=>a.requiresSky))for(const w of words(a)){if(a.section==='dome'||a.section==='dome_oculus'){
    assert.equal(at(w,2,3.8,2)>0,a.section==='dome_oculus');assert.ok(at(w,3.20,3.50,2)<0&&at(w,3.20,3.20,2)>0);continue;
  }assert.ok(at(w,2,3.8,2)>.4);if(a.section==='cistern_oculus'){assert.ok(at(w,.6,3.95,2)<0&&at(w,.72,3.52,.72)<0);assert.ok(at(w,.6,3.76,2)>0,'crossing bore, not a flat slab');}else assert.ok(at(w,.6,3.8,2)<0);}
  const open=role('corridor'),nave=role('tall_arcade_hi'),vault=role('cistern_tall_hi');
  for(const w of words(open))assert.ok(at(w,2,3.8,2)<0);
  for(const w of words(nave)){assert.ok(at(w,2,3.48,2)<0);assert.ok(at(w,1.5,3.48,1.5)>.15);assert.ok(at(w,1.5,3.75,1.5)<0);}
  for(const w of words(vault)){assert.ok(at(w,2,3.82,2)>0&&at(w,2,3.86,2)<0);}
  assert.equal(BEVEL,.018);
});
test('signed fields and tread/soffit positions stay continuous over both horizontal and vertical stair ownership planes',()=>{
  const layouts=[1,2,3,4].map(f=>KIT_MODULES.find(a=>a.flight===f));
  for(let turn=0;turn<4;turn++)for(let m=0;m<2;m++)for(let j=0;j<24;j++){
    const half=j>=12?1:0,z=4-(j%12+.5)/3,base=D+half*2,y=stairTop(z,base),lower=layouts[half],upper=layouts[2+half];
    const field=h=>at(packTile((h>=4?upper:lower).id,turn,0,m),2,h>=4?h-4:h,z);
    assert.ok(Math.abs(y-(D+(j+1)/6))<1e-12);assert.ok(field(y-.001)<0&&field(y+.001)>0,`tread ${j}`);
    const under=base+.5*(4-z)-.36;assert.ok(field(under-.002)>0&&field(under+.002)<0,`soffit ${j}`);
  }
});
test('same shaft centre is negative on each side of its vertical joint without an intermediate capital or base',()=>{
  const a=role('cistern_pier_base'),b=role('cistern_pier_cap');const op=a=>[...program(a)].find(o=>primitives[8*o+3]===3);
  for(const r of [.30,.419,.43,.57]){
    const x=.72+r;assert.equal(primitiveDistance(op(a),x,3.999,.72)<0,r<.42);assert.equal(primitiveDistance(op(b),x,.001,.72)<0,r<.42);}
});
