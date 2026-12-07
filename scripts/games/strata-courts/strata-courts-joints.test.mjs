import assert from 'node:assert/strict';
import test from 'node:test';
import { KIT_MODULES, KIT_DECK as D, KIT_WATER, KIT_WATER_BED } from '../../../docs/games/strata-courts/kit-catalog.js';
import { distance, primitiveDistance, modules, ops, primitives, recipeXZ, inverseWord, BEVEL, smoothUnion, stairTop } from '../../../docs/games/strata-courts/sdf-kit.js';
import { packTile } from '../../../docs/games/strata-courts/world-native-grid.js';
const program=a=>ops.subarray(modules[4*a.id],modules[4*a.id]+modules[4*a.id+1]);
const words=a=>Array.from({length:8},(_,d)=>packTile(a.id,d&3,7,d>>2));
const at=(w,x,y,z,water=0)=>{const [u,v]=recipeXZ(x,z,inverseWord(w));return distance(w,u,y,v,water);};
const role=name=>KIT_MODULES.find(a=>a.role===name);

test('all D4 programs retain their corner masses, dry thresholds, water footprints and load patches',()=>{
  let bearing=0,wet=0,walk=0;
  for(const a of KIT_MODULES)for(const w of words(a))for(let q=0;q<4;q++){
    const x=(q&1)?3:1,z=q&2?3:1,bit=1<<q;
    if(a.corners[q]===2)assert.ok(at(w,x,.04,z)<0,a.name);
    if(a.corners[q+4]===2)assert.ok(at(w,x,3.2,z)<0,a.name);
    if(a.wetMask&bit){assert.ok(at(w,x,KIT_WATER-.001,z,1)<0&&at(w,x,KIT_WATER_BED-.002,z)<0&&at(w,x,(KIT_WATER+KIT_WATER_BED)*.5,z)>0,a.name);wet++;}
    else assert.ok(at(w,x,KIT_WATER-.001,z,1)>0,a.name);
    if(a.floorMask&bit&&!(a.wetMask&bit)&&!['stair','landing'].includes(a.role)){
      assert.ok(at(w,x,D-.02,z)<0,`${a.name} ${q}`);walk++;
    }
    const px=x===1?.41:3.59,pz=z===1?.41:3.59;
    if(a.loadFoot&bit){assert.ok(at(w,px,.002,pz)<0,`foot ${a.name} ${q}`);bearing++;}
    if(a.contactTop&bit){assert.ok(at(w,px,3.998,pz)<0,`bearing ${a.name} ${q}`);bearing++;}
  }
  assert.ok(bearing>5000&&walk>1200&&wet>300);
});
test('each declared anchor crosses the actual bearing patch on its signed D4 face',()=>{
  let samples=0;
  for(const a of KIT_MODULES)if(a.anchorMask)for(const w of words(a))for(let d=0;d<4;d++){
    if(!(a.anchorMask&(1<<d)))continue;
    for(const tangent of [.47,.57,.67,3.33,3.43,3.53])for(const y of [D-.28,D-.24,D-.19]){
      const u=.003,v=4-u,[x,z]=[[tangent,u],[v,tangent],[tangent,v],[u,tangent]][d];
      assert.ok(at(w,x,y,z)<-.002,`unseated ${a.name} mask ${a.anchorMask}, face ${d}`);
      samples++;
    }
  }
  assert.ok(samples>=8*2*6*3);
});
test('whole columns, caps, lights and wetted patches stay inside each owner with bounded program cost',()=>{
  for(const a of KIT_MODULES){const programOps=program(a),kinds=Array.from(programOps,op=>primitives[op*8+3]);
    const columns=Array.from(programOps).filter(op=>primitives[op*8+3]===3);
    assert.ok(columns.length<=1,`clustered supports in ${a.name}`);
    if(a.signature===0x5555)assert.equal(columns.length,0,`open room requires a span: ${a.name}`);
    for(const op of columns){const i=8*op,x=primitives[i],z=primitives[i+2],base=primitives[i+1]-primitives[i+5],top=primitives[i+1]+primitives[i+5];
      assert.ok(top-base>3.2,`short exposed post in ${a.name}`);
      assert.ok(distance(packTile(a.id),x,base-.002,z)<0&&distance(packTile(a.id),x,top+.002,z)<0,`unseated column in ${a.name}`);
    }
    assert.ok(programOps.length<=24);const emitter=Array.from(programOps).filter(op=>primitives[op*8+3]===8);
    assert.deepEqual(emitter,modules[a.id*4+2]?[modules[a.id*4+2]-1]:[]);assert.equal(modules[a.id*4+3],Number(kinds.includes(7)));
    for(const op of programOps){const i=op*8;for(let axis=0;axis<3;axis++){
      assert.ok(primitives[i+axis]-primitives[i+4+axis]>=0&&primitives[i+axis]+primitives[i+4+axis]<=4);
    }if(primitives[i+3]===3){assert.ok(primitives[i]-primitives[i+4]>0&&primitives[i+2]+primitives[i+6]<4);}}
  }
  assert.ok(modules.byteLength+ops.byteLength+primitives.byteLength<90000);
});
test('dressed slab corner and concave wall foot have real centimetre-scale zero sets',()=>{
  assert.ok(BEVEL>=.015&&BEVEL<=.03);assert.equal(smoothUnion(0,0,BEVEL),-BEVEL/4);
  const a=role('lantern'),n=Array.from(program(a)).find(i=>primitives[i*8+3]===9),i=n*8;
  const x=primitives[i]+primitives[i+4],y=primitives[i+1]+primitives[i+5];
  const r=BEVEL,t=r*(1-Math.SQRT1_2),z=primitives[i+2];
  assert.ok(primitiveDistance(n,x-.0001,y-.0001,z)>.008);
  assert.ok(Math.abs(primitiveDistance(n,x-t,y-t,z))<1e-8);
  const c=Array.from(ops).find(op=>primitives[op*8+3]===11),k=c*8;
  assert.notEqual(c,undefined);const [cx,cy,cz]=primitives.slice(k,k+3),v=primitives[k+7];
  const near=BEVEL*.18,side=(near-BEVEL/2)*Math.sign(v),dx=Math.abs(v)>1.5?0:side,dz=Math.abs(v)>1.5?side:0;
  assert.ok(primitiveDistance(c,cx+dx,cy-BEVEL/2+near,cz+dz)<0);
});
test('continuous vault, paired arches, lantern and oculus have distinct physical sections',()=>{
  const vault=packTile(role('vault').id),arc=packTile(KIT_MODULES.find(a=>a.role==='arcade'&&a.signature===0x5555).id);
  const shaft=packTile(KIT_MODULES.find(a=>a.role==='lantern'&&a.signature===0x5555).id),sky=packTile(KIT_MODULES.find(a=>a.role==='skylight'&&a.signature===0x5555).id);
  assert.ok(distance(vault,.12,2.7,.12)<0&&distance(arc,.2,2.7,.12)>0);
  assert.ok(distance(vault,.14,D+1.8,1)>0&&distance(vault,.14,D+1.8,3)>0);
  assert.ok(distance(arc,.20,2.7,1.9)<0&&distance(arc,2,3.5,1.9)>0);
  assert.ok(distance(vault,2,3.71,2)>0&&distance(vault,2,3.74,2)<0);
  assert.ok(distance(shaft,2,D-.08,2)>0&&distance(sky,2,D-.08,2)<0);
  assert.ok(distance(sky,2,3.9,.45)<0&&distance(sky,2,3.9,2)>0);
});
test('all 25 treads share one staircase equation through the horizontal band boundary',()=>{
  const a=KIT_MODULES.find(a=>a.role==='stair'&&a.signature===0x5555),b=KIT_MODULES.find(a=>a.role==='landing'&&a.signature===0x5555);
  for(let turn=0;turn<4;turn++)for(let m=0;m<2;m++)for(let j=0;j<25;j++){
    const z=4-(j+.5)*.16,y=stairTop(z);const field=h=>at(packTile((h>=4?b:a).id,turn,0,m),2,h>=4?h-4:h,z);
    assert.ok(field(y-.001)<0&&field(y+.001)>0,`tread ${j} ${turn}/${m}`);
    assert.ok(field(y-.56)>0,`open soffit ${j}`);
  }
});
