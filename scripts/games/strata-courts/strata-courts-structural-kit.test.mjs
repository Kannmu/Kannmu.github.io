// Probe the compiled masonry, not the labels. Distances are first solid hits in
// recipe space, so the exact same tests cover all eight GPU/CPU word transforms.
import test from 'node:test';
import assert from 'node:assert/strict';
import {KIT_MODULES as kit,KIT_DECK as D,PARAPET,orient} from '../../../docs/games/strata-courts/kit-catalog.js';
import {raycastTile} from '../../../docs/games/strata-courts/spatial-native.js';
import {recipeXZ,inverseWord} from '../../../docs/games/strata-courts/sdf-kit.js';
import {packTile} from '../../../docs/games/strata-courts/world-native-grid.js';
import {portHeight} from '../../../docs/games/strata-courts/walk-graph.js';
const find=(name,face)=>kit.find(s=>s.role===name&&(!face||face(s)));
const near=(x,y,n)=>assert.ok(x===y||Math.abs(x-y)<1e-4,`${n}: ${x} != ${y}`);
const facePoint=(d,u,depth)=>[[u,depth],[4-depth,u],[4-u,4-depth],[depth,4-u]][d];
function probe(a,turn,mirror,q,d,far=8){const w=packTile(a.id,turn,0,mirror),rev=inverseWord(w),[x,z]=recipeXZ(q[0],q[2],rev),[vx,vz]=recipeXZ(2+d[0],2+d[2],rev);
  return raycastTile(w,x,q[1],z,vx-2,d[1],vz-2,far)?.distance??Infinity;}
test('arched bridge bears on both real spring piers; roof loads reach four undercroft bases',()=>{
  const arch=find('bridge_arch'),deck=find('arch_bridge_deck'),court=find('undercroft');assert.equal(deck.loadFoot,15);assert.equal(court.floorMask,0);assert.equal(court.contactTop,15);
  for(let turn=0;turn<4;turn++)for(const mirror of [0,1]){
    const ray=(a,q,v,max)=>probe(a,turn,mirror,q,v,max);
    for(const z of [-1.12,-.80,0,.81,1.21])near(ray(arch,[2,0,2+z],[0,1,0]),4-.16-1.35+Math.sqrt(1.35**2-z*z),'circular bridge soffit');
    for(const x of [.2,3.8])for(const z of [.2,3.8])for(const y of [.01,.45,2,3.99])for(const a of [arch,court])near(ray(a,[x,y,z],[0,1,0],.001),0,'continuous corner  load');
    near(ray(court,[2,.03,2],[0,1,0],3.96),Infinity,'no fake floor or ceiling in column arcade');
    near(ray(arch,[.01,1.65,2],[1,0,0],3.98),Infinity,'crosswise arch is open');
    near(ray(deck,[.19,3,2],[0,-1,0]),3-D-PARAPET,'parapet top');near(ray(deck,[2,3,2],[0,-1,0]),3-D,'bridge deck');
  }
});
test('blind niches retain their solid back from either side of the wall',()=>{
  const blind=kit.find(a=>a.volume===2&&a.section==='arcade'&&a.faces[0]===27);
  for(let t=0;t<4;t++)for(const m of [0,1]){
    const ray=(a,x,y)=>probe(a,t,m,[x,y,0],[0,0,1],.60);
    near(ray(blind,2,1.6),.18,'niche recess');near(ray(blind,.4,1.6),0,'uncut jamb');near(probe(blind,t,m,[2,1.6,.59],[0,0,-1]),.19,'corridor-facing 18 cm recess');
    const inner=kit.find(a=>a.section==='open_hall'&&a.faces[0]===1);near(probe(inner,t,m,[2,1.6,.41],[0,0,-1]),.19,'indoor 18 cm recess');
    near(probe(inner,t,m,[2,1.6,.01],[0,0,1]),0,'closed back of room wall');
    near(probe(blind,t,m,[2,1.6,.29],[0,0,1]),0,'untouched solid core');
  }
});
test('ordinary terrace masonry meets its base even on every floorless upper bay',()=>{
  let count=0;for(const a of kit.filter(a=>!a.floorMask))for(let d=0;d<4;d++)if(a.faces[d]===28){
    const [x,z]=facePoint(d,2,.18);for(const y of [.01,.27,D-.01,D+.01,D+PARAPET-.02])near(probe(a,0,0,[x,y,z],[0,1,0],.001),0,'continuous terrace skin');count++;}
  assert.ok(count>0);
});
test('two-storey loggia has two full-height portals, a continuous centre pier and an open colonnaded rail',()=>{
  const lo=find('loggia_lo'),hi=find('loggia_hi');
  for(let turn=0;turn<4;turn++)for(const mirror of [0,1]){
    const ray=(a,x,y)=>probe(a,turn,mirror,[x,y,.04],[0,0,1],.54);
    for(const x of [1,3]){near(ray(lo,x,2.4),Infinity,'lower void');near(ray(hi,x,2.4),Infinity,'upper void');
      near(probe(hi,turn,mirror,[x,1.4,.29],[0,1,0]),3.70-.32-1.4,'round archivolt crown');}
    for(const a of [lo,hi])near(ray(a,2,2.4),0,'engaged centre pier');
    for(const x of [.64,1.31,2.69,3.36])near(probe(lo,turn,mirror,[x,D+.40,0],[0,0,1]),.065,'rail upright');
    for(const x of [.95,1.51,2.45,3.05])near(ray(lo,x,D+.40),Infinity,'light between rail uprights');
    near(ray(lo,1,D+PARAPET-.05),0,'unbroken rail');
  }
});
test('skylight passes exactly 0.9 by 4 metres; both sides of the slit are solid',()=>{
  const a=find('skylight_hall',s=>s.faces.slice(0,4).every(f=>f===2));
  for(let t=0;t<4;t++)for(const m of [0,1])for(const z of [.001,.24,2,3.76,3.999]){
    for(const x of [1.551,2,2.449])near(probe(a,t,m,[x,3.2,z],[0,1,0]),Infinity,'open slit');
    for(const x of [1.52,2.48])near(probe(a,t,m,[x,3.2,z],[0,1,0]),.34,'solid roof');
    near(probe(a,t,m,[2,3.8,z],[1,0,0]),.45,'slit half width');
  }
});
test('one WFC observation propagates both complete wings and all four landings',async()=>{
  const {STATES,accepts}=await import('../../../docs/games/strata-courts/world-native-rules.js');
  const {structuralWave,prior}=await import('../../../docs/games/strata-courts/world-native-support.js');
  const idx=(x,y,z)=>x+5*z+30*y,prelocked=new Int16Array(60).fill(-1),stats={observations:0,backtracks:0,completions:0,propagations:0,restarts:0};
  prelocked[idx(2,0,3)]=STATES.find(s=>s.wide&&s.flight===1&&s.dir===0&&s.wideSide===1).id;
  const it=structuralWave({lengths:[5,2,6],origin:[0,0,0],seed:4390,locked:()=>-1,prelocked,volumeAt:()=>2,weights:prior({styleBand:()=>146}),stats});
  let res;do{res=it.next();}while(!res.done);const tile=(x,y,z)=>STATES[res.value[idx(x,y,z)]];
  for(const x of [2,3]){for(const z of [2,3])for(const y of [0,1]){
    const s=tile(x,y,z);assert.equal(s.flight,1+Number(z===2)+2*y);assert.equal(s.wideSide,x===2?1:3);assert.ok(accepts(s,tile(x===2?3:2,y,z),s.wideSide));
    if(!y){assert.ok(accepts(s,tile(x,1,z),4));assert.equal(tile(x,1,z).loadFoot&~s.contactTop,0);}}
    assert.equal(tile(x,0,4).section,'platform');assert.equal(tile(x,1,1).section,'platform');}
  assert.ok(stats.propagations>0&&stats.observations>0);
});
test('closed and pierced domes sit on a masonry spring course and four continuous piers',()=>{
  for(const a of [find('dome'),find('dome_oculus')])for(let t=0;t<4;t++)for(const m of [0,1]){
    assert.equal(a.loadFoot,15);assert.equal(a.contactTop,0);assert.equal(a.floorMask,0);
    for(const x of [.15,3.85])for(const z of [.15,3.85])for(const y of [.01,1.719,1.721,1.99])near(probe(a,t,m,[x,y,z],[0,1,0],.001),0,'corner below ring');
    for(const r of [1.81,1.93])for(const theta of [.12,.62,1.24,2.1]){const x=2+r*Math.cos(theta),z=2+r*Math.sin(theta);
      for(const y of [1.995,2.005])near(probe(a,t,m,[x,y,z],[0,1,0],.001),0,'shell bears on entire rim');}
  }
});
test('sloping lateral graph lanes coincide with actual treads in the two wide stair wings',()=>{
  for(const a of kit.filter(a=>a.wide&&a.flight<=2))for(let t=0;t<4;t++)for(const m of [0,1]){
    const w=packTile(a.id,t,0,m),s=orient(a,t,m),d=s.wideSide;
    for(const lane of [0,1]){const u=1.6+.8*lane,[x,z]=d===0||d===1?facePoint(d,u,.02):facePoint(d,4-u,.02);
      const height=portHeight(s,d,lane),hit=raycastTile(w,x,height+.02,z,0,-1,0,.04);near(hit?.distance,.02,'lateral graph height');}
  }
});
