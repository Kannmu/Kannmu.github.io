import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rayIndex } from '../../../public/games/shared/ray-index.mjs';
import { decayField, imagePaths } from '../../../public/games/shared/room-response.mjs';
function box(r,open=false){
  const triangles=[];
  for(let i=0;i<3;i++)for(const d of [-r,r]){
    if(open && i===1 && d>0)continue;
    for(const [a,b] of [[-r,-r],[r,-r],[r,r],[r,r],[-r,r],[-r,-r]]){
      const p=[a,b];p.splice(i,0,d);triangles.push(...p);
    }
  }
  return rayIndex(triangles);
}
test('image method recovers the six first returns of a cube',()=>{
  const paths=imagePaths(box(4),[0,0,1],[0,0,0]);
  assert.equal(paths.length,6);
  assert.deepEqual(paths.map(p=>Math.round(p.distance**2)),[49,65,65,65,65,81]);
});
test('reflected energy decays faster in a small or open room',()=>{
  const measure=(...args)=>decayField(box(...args),[0,0,0]);
  const bath=measure(6);
  assert.equal(bath.escape,0);
  assert(bath.low>bath.high && bath.high>0);
  assert(measure(3).low<bath.low);
  assert(measure(6,true).low<bath.low);
});
