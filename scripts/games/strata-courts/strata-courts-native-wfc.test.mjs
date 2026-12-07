import assert from 'node:assert/strict';
import test from 'node:test';
import {KIT_MODULES,KIT_WATER,transformSignature,FACE_CORNERS,edgeAllows} from '../../../docs/games/strata-courts/kit-catalog.js';
import {TILE_ID_MASK,OPPOSITE,cellAt,cellBase,bandAt,bandBase,packTile,tileId,tileMicro,tileMirror,tileTurn} from '../../../docs/games/strata-courts/world-native-grid.js';
import {STATES,COMPAT,ARC_ROWS,ALL,BYTE_ROWS,SPARSE_ROWS,WORDS,RULE_STATS,fits,stateForAsset,hasBit} from '../../../docs/games/strata-courts/world-native-rules.js';
import {generateDistrict,decodeTile,stateForTile} from '../../../docs/games/strata-courts/world-native.js';
import {structuralWave,prior} from '../../../docs/games/strata-courts/world-native-support.js';
import {integerCache,regionCache} from '../../../docs/games/strata-courts/world-native-cache.js';

test('world coordinates, D4 action and 16-bit cells round trip, including zero and high IDs',()=>{
  assert.ok(KIT_MODULES.length>255&&KIT_MODULES.length<=TILE_ID_MASK);
  for(let i=-35;i<=35;i++){assert.equal(cellAt(cellBase(i)),i);assert.equal(cellAt(cellBase(i)-.001),i-1);assert.equal(bandAt(bandBase(i)),i);assert.equal(bandAt(bandBase(i)-.001),i-1);}
  for(const a of KIT_MODULES)for(let t=0;t<4;t++)for(let m=0;m<2;m++){
    const w=packTile(a.id,t,7,m),s=STATES[stateForTile(w)],c=decodeTile(w,1,2,3);
    assert.equal(tileId(w),a.id);assert.equal(c.signature,transformSignature(a.signature,t,m));assert.deepEqual(c.corners,s.corners);assert.deepEqual(c.lanes,s.lanes);
    assert.equal(c.waterLevel,s.wetMask?KIT_WATER:null);
    if(w){assert.equal(tileTurn(w),t);assert.equal(tileMirror(w),m);assert.equal(tileMicro(w),7);assert.equal(s.id,stateForAsset(a.id,t,m));}
    else{assert.equal(s.role,'air');assert.deepEqual(s.corners,Array(8).fill(0));}
  }
  assert.throws(()=>decodeTile(1),RangeError);
});

test('six-way compatibility compares four actual corner values, seats and throat profiles',()=>{
  let edges=0;for(const a of STATES)for(let d=0;d<6;d++){
    const row=COMPAT[a.id][d];assert.equal(row.length,WORDS);assert.ok(row.some(Boolean),`${a.role} ${a.signature} ${d}`);if(a.role==='landing')assert.ok(a.lanes[a.dir]);
    for(let w=0;w<WORDS;w++)for(let bits=row[w];bits;bits&=bits-1){const b=STATES[32*w+31-Math.clz32(bits&-bits)],back=OPPOSITE[d];edges++;
      assert.ok(fits(b.id,a.id,back));for(let q=0;q<4;q++)assert.equal(a.corners[FACE_CORNERS[d][q]],b.corners[FACE_CORNERS[back][q]]);
      if(d<4){assert.equal(a.lanes[d],b.lanes[back]);if(a.anchorMask&1<<d)assert.ok(b.loadFoot);}
      if(d===4){assert.equal(a.contactTop,b.loadFoot);if(a.up==='flight'){assert.equal(b.down,'flight');assert.equal(a.dir,b.dir);}}
    }
  }
  assert.ok(edges>100000);for(let d=0;d<6;d++)assert.ok(fits(0,0,d));
  assert.ok(edgeAllows(2,2)&&edgeAllows(3,3));assert.ok(!edgeAllows(3,3,true));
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

test('a locked directional flight or aperture eliminates unrelated signatures and forms before observation',()=>{
  for(const role of ['stair','skylight','landing','lantern'])for(const dir of [0,1,2,3]){
    const first=STATES.find(s=>s.role===role&&(role==='stair'||role==='landing'?s.dir===dir:true));
    const d=role==='stair'||role==='skylight'?5:4,expect={stair:'landing',skylight:'lantern',landing:'stair',lantern:'skylight'}[role];
    const weights=prior([.5,.5,.5,.5]),stats={observations:0,backtracks:0,restarts:0,propagations:0};
    const g=structuralWave({origin:[0,0,0],lengths:[1,1,1],locked:(x,y,z,face)=>face===d?first.id:-1,seed:42,weights,stats});
    let r;do{r=g.next();}while(!r.done);const next=STATES[r.value[0]];assert.equal(next.role,expect);assert.equal(next.faceCorners[d],first.faceCorners[OPPOSITE[d]]);
    const candidates=STATES.filter(s=>fits(first.id,s.id,OPPOSITE[d])&&hasBit(ALL,s.id));assert.ok(candidates.includes(next));assert.ok(candidates.every(s=>s.role===expect));
    if(role==='stair'||role==='landing')assert.ok(candidates.every(s=>s.dir===dir));
  }
});

test('cache collisions cannot alias coordinates or seeds, and the region LRU evicts oldest access',()=>{
  const p=integerCache(3);p.put(-1,0,1,7);assert.equal(p.get(-1,0,1),7);p.put(2**32-1,0,1,19);assert.equal(p.get(-1,0,1),-1);
  const l=regionCache(2);l.put('a',1);l.put('b',2);l.get('a');l.put('c',3);assert.equal(l.get('b'),undefined);assert.equal(l.size,2);
  const a=generateDistrict('cache',0,0,0,{home:false}),b=generateDistrict('cache',1,0,0,{home:false}),c=generateDistrict('cache',0,0,0,{home:false});
  assert.deepEqual(a.solve.stages,[8,12,6,1]);assert.deepEqual(b.solve.stages,[4,8,5,1]);assert.ok(b.solve.boundaryHits);assert.deepEqual(c.tiles,a.tiles);assert.deepEqual(c.solve.stages,[0,0,0,0]);
});
