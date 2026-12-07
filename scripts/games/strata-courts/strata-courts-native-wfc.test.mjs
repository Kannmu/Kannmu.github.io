import assert from 'node:assert/strict';
import test from 'node:test';
import {KIT_MODULES,KIT_WATER,orient,isCoupled} from '../../../docs/games/strata-courts/kit-catalog.js';
import {TILE_ID_MASK,OPPOSITE,cellAt,cellBase,bandAt,bandBase,packTile,tileId,tileMicro,tileMirror,tileTurn} from '../../../docs/games/strata-courts/world-native-grid.js';
import {STATES,COMPAT,ARC_ROWS,ALL,BYTE_ROWS,SPARSE_ROWS,WORDS,RULE_STATS,fits,stateForAsset,hasBit,domainFor,faceFits} from '../../../docs/games/strata-courts/world-native-rules.js';
import {generateDistrict,decodeTile,stateForTile} from '../../../docs/games/strata-courts/world-native.js';
import {structuralWave,prior} from '../../../docs/games/strata-courts/world-native-support.js';
import {integerCache,regionCache} from '../../../docs/games/strata-courts/world-native-cache.js';

test('world coordinates, D4 action and 16-bit cells round trip, including zero and high IDs',()=>{
  assert.ok(KIT_MODULES.length<=105&&STATES.length<=450);for(const id of [300,1022])for(let t=0;t<4;t++)for(let m=0;m<2;m++){const w=packTile(id,t,7,m);assert.deepEqual([tileId(w),tileTurn(w),tileMirror(w),tileMicro(w)],[id,t,m,7]);}
  for(let i=-35;i<=35;i++){assert.equal(cellAt(cellBase(i)),i);assert.equal(cellAt(cellBase(i)-.001),i-1);assert.equal(bandAt(bandBase(i)),i);assert.equal(bandAt(bandBase(i)-.001),i-1);}
  for(const a of KIT_MODULES)for(let t=0;t<4;t++)for(let m=0;m<2;m++){
    const w=packTile(a.id,t,7,m),s=STATES[stateForTile(w)],c=decodeTile(w,1,2,3);
    assert.equal(tileId(w),a.id);assert.deepEqual(c.faces,orient(a,t,m).faces);assert.deepEqual(c.faces,s.faces);assert.deepEqual(c.lanes,s.lanes);
    assert.equal(c.waterLevel,s.wetMask?KIT_WATER:null);
    if(w){assert.equal(tileTurn(w),t);assert.equal(tileMirror(w),m);assert.equal(tileMicro(w),7);assert.equal(s.id,stateForAsset(a.id,t,m));}
    else{assert.equal(s.role,'air');assert.equal(w,0);}
  }
  assert.throws(()=>decodeTile(1),RangeError);
});

test('all six directions agree with independent face comparison in both orders',()=>{
 for(const a of STATES)for(const b of STATES)for(let d=0;d<6;d++){
   const f=a.faces[d],g=b.faces[OPPOSITE[d]],ok=fits(a.id,b.id,d);assert.equal(ok,faceFits(f,g,d));assert.equal(ok,fits(b.id,a.id,OPPOSITE[d]));if(!ok)continue;
   if(f>=16)assert.equal(g,f^1);if(f===10||f===12||f===14)assert.ok(b.role.startsWith('platform_')&&!b.wetMask);if(f===8)assert.ok([8,9].includes(g));
 }
});
test('a shared landing receives exactly one arrival and one departure in every orientation',()=>{
 let tested=0;
 for(const a of STATES.filter(s=>s.sharedLanding)){
   const h=a.faces.slice(0,4);assert.deepEqual([...h].sort((a,b)=>a-b),[2,2,11,15]);
   for(let d=0;d<4;d++)if(h[d]===11||h[d]===15){
     const neighbours=STATES.filter(b=>fits(a.id,b.id,d));assert.ok(neighbours.length);
     for(const b of neighbours)assert.equal(b.role,h[d]===11?'stair_in_lo':'stair_in_hi');
     tested++;
   }
 }assert.ok(tested>=8);
});
test('six face tables project the exact set union, including air and anchored spans',()=>{
  const b=new Uint32Array(WORDS),expected=new Uint32Array(WORDS);
  assert.equal(BYTE_ROWS.length,6);
  for(let d=0;d<6;d++)for(let g=0;g<BYTE_ROWS[d].length;g+=7)for(const subset of [0,5,109,255]){
    b.fill(0);expected.fill(0);const {row,lut}=BYTE_ROWS[d][g];
    for(let bits=lut[subset];bits;bits&=bits-1){const r=SPARSE_ROWS[row[31-Math.clz32(bits&-bits)]];for(let i=0;i<r.length;i+=2)b[r[i]]|=r[i+1];}
    for(let i=0;i<8;i++){const r=ARC_ROWS[8*g+i]?.[d];if((subset&1<<i)&&r)for(let w=0;w<WORDS;w++)expected[w]|=r[w];}
    assert.deepEqual(b,expected);
  }
  assert.ok(RULE_STATS.byteTableBytes<2*1024*1024);assert.ok(fits(0,0,1));
  for(const s of STATES)for(let d=0;d<4;d++)if(s.anchorMask&1<<d)assert.ok(!hasBit(ARC_ROWS[s.id][d],0));
});

test('all legal combinations of safe horizontal requests have a single base witness',()=>{
 const vectors=STATES.filter(s=>s.basis);assert.equal(KIT_MODULES.filter(s=>s.basis).length,21);assert.equal(vectors.length,81);
 for(let air=0;air<16;air++)for(let solid=0;solid<16;solid++)if(!(air&solid))for(let sky of [false,true])for(let v=0;v<6;v++){
  const bases=STATES.filter(s=>hasBit(domainFor(v,air,solid,sky),s.id)&&!s.faces.some(isCoupled));assert.ok(bases.length);
  if(v!==2)continue;
  for(let n=0;n<16;n++){const h=Array.from({length:4},(_,d)=>air&1<<d?0:solid&1<<d||n&1<<d?1:2);assert.ok(bases.some(s=>s.faces[4]===7&&s.faces[5]===7&&h.every((f,d)=>s.faces[d]===f)));}
 }
});
test('cache collisions cannot alias coordinates or seeds, and the region LRU evicts oldest access',()=>{
  const p=integerCache(3);p.put(-1,0,1,7);assert.equal(p.get(-1,0,1),7);p.put(2**32-1,0,1,19);assert.equal(p.get(-1,0,1),-1);
  const l=regionCache(2);l.put('a',1);l.put('b',2);l.get('a');l.put('c',3);assert.equal(l.get('b'),undefined);assert.equal(l.size,2);
  const a=generateDistrict('cache',0,0,0,{home:false}),b=generateDistrict('cache',1,0,0,{home:false}),c=generateDistrict('cache',0,0,0,{home:false});
  assert.deepEqual(a.solve.stages,[8,12,6,1]);assert.deepEqual(b.solve.stages,[4,8,5,1]);assert.ok(b.solve.boundaryHits);assert.deepEqual(c.tiles,a.tiles);assert.deepEqual(c.solve.stages,[0,0,0,0]);
});
