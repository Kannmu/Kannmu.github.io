import assert from 'node:assert/strict';
import test from 'node:test';
import {KIT_MODULES,KIT_WATER,orient,isCoupled,GALLERY_GUARD,HIGH_OPEN} from '../../../docs/games/strata-courts/kit-catalog.js';
import {TILE_ID_MASK,OPPOSITE,cellAt,cellBase,bandAt,bandBase,packTile,tileId,tileMicro,tileMirror,tileTurn} from '../../../docs/games/strata-courts/world-native-grid.js';
import {STATES,COMPAT,ARC_ROWS,ALL,BYTE_ROWS,SPARSE_ROWS,WORDS,RULE_STATS,fits,stateForAsset,hasBit,domainFor,faceFits,accepts,SAFE_SKELETON,extensionFor,EXTENSION_OPEN,EXTENSION_OUTWARD} from '../../../docs/games/strata-courts/world-native-rules.js';
import {generateDistrict,decodeTile,stateForTile} from '../../../docs/games/strata-courts/world-native.js';
import {structuralWave,prior} from '../../../docs/games/strata-courts/world-native-support.js';
import {integerCache,regionCache} from '../../../docs/games/strata-courts/world-native-cache.js';

test('world coordinates, D4 action and 16-bit cells round trip, including zero and high IDs',()=>{
  assert.ok(KIT_MODULES.length<TILE_ID_MASK&&STATES.length<32768);for(const id of [300,1022])for(let t=0;t<4;t++)for(let m=0;m<2;m++){const w=packTile(id,t,7,m);assert.deepEqual([tileId(w),tileTurn(w),tileMirror(w),tileMicro(w)],[id,t,m,7]);}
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

test('all six compiled projections exactly match oriented support, course and headroom contracts',()=>{
 let guards=0,spans=0,stairs=0;
 for(const a of STATES)for(const b of STATES)for(let d=0;d<6;d++){
   const back=OPPOSITE[d],f=a.faces[d],g=b.faces[back],ok=fits(a.id,b.id,d);
   if(ok!==accepts(a,b,d)||ok!==fits(b.id,a.id,back))assert.fail(`${a.name}:${d} ${b.name}`);
   if(!ok)continue;
   if(d===4){assert.equal(b.loadFoot&~a.contactTop,0);if(a.requiresSky)assert.equal(b.section,'air');}
   if(d<4){const p=!!(a.ports&1<<d),q=!!(b.ports&1<<back);
     if(p!==q){assert.equal(p?g:f,GALLERY_GUARD);guards++;}
     if(f===HIGH_OPEN)assert.ok(g===HIGH_OPEN&&!p&&!q);
     if(a.anchorMask&1<<d){assert.ok([8,9,161,163].includes(g));spans++;}
     if(f===10){assert.equal(g,11);assert.equal(a.flight,1);assert.equal(b.flight,2);assert.equal(a.dir,b.dir);assert.equal(a.outdoor,b.outdoor);stairs++;}
   }
 }assert.ok(guards&&spans&&stairs);
});
test('dry shared landings receive an upper exit and a lower foot in every orientation',()=>{
  let tested=0;for(const a of STATES.filter(s=>s.sharedLanding)){
    assert.deepEqual(a.faces.slice(0,4).toSorted((a,b)=>a-b),[2,2,13,15]);
    for(let d=0;d<4;d++)if(a.faces[d]===13||a.faces[d]===15){const neighbors=STATES.filter(b=>fits(a.id,b.id,d));assert.ok(neighbors.length);for(const b of neighbors)assert.equal(b.flight,a.faces[d]===13?4:1);tested++;}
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

test('every neutral six-sided skeleton is extendable for each dry/wet/exterior/solid request',()=>{
  assert.equal(RULE_STATS.safeExtensions,5*256*16);assert.equal(RULE_STATS.verticalMaterialPairs,42);
  assert.ok(!EXTENSION_OUTWARD[4][0][2].some(Boolean),'true air cannot certify a loaded floor above');
  assert.ok(EXTENSION_OUTWARD[4][6][2].some(Boolean),'undercroft has an actual bearing stack');
  for(const s of STATES.filter(s=>s.section==='cistern_vault'||s.section==='cistern_oculus')){
    assert.equal(s.wetMask,0);assert.ok(hasBit(domainFor(2,s.airMask,0,true),s.id));assert.ok(!hasBit(domainFor(5,s.airMask,0,true),s.id));}
  for(const s of STATES)if(hasBit(SAFE_SKELETON,s.id)){
    assert.equal(s.faces.some(isCoupled),false);assert.equal(s.roofSpan,0);
    for(let d=0;d<6;d++)assert.ok(ARC_ROWS[s.id][d].some((w,i)=>w&SAFE_SKELETON[i]));
  }
  for(const v of [0,1,2,5,6])for(let n=0;n<256;n++){
    let air=0,solid=0,wet=0;for(let d=0;d<4;d++){const b=n>>2*d&3;if(b===1)air|=1<<d;if(b===2)solid|=1<<d;if(b===3)wet|=1<<d;}
    for(const sky of [false,true])assert.ok(domainFor(v,air,solid,sky,wet).some((w,i)=>w&SAFE_SKELETON[i]));
  }
});
test('constructive witnesses accept simultaneous real outward requests, not just one possible neighbour',()=>{
  const materials=[0,1,2,5,6]; let witnessed=0;
  for(const v of materials)for(let context=0;context<256;context++){
    const near=Array.from({length:4},(_,d)=>materials[context>>(d*2)&3]);
    const mask=value=>near.reduce((bits,n,d)=>bits | (Number(n===value)<<d),0);
    const air=mask(0),solid=mask(1),wet=mask(5),domain=domainFor(v,air,solid,false,wet);
    for(let requests=0;requests<16;requests++){
      const id=extensionFor(v,air,solid,wet,requests);
      assert.ok(hasBit(domain,id)&&hasBit(SAFE_SKELETON,id));
      for(let d=0;d<4;d++){
        const allowed=EXTENSION_OUTWARD[OPPOSITE[d]][near[d]][v],open=EXTENSION_OPEN[d][v][near[d]],legal=COMPAT[id][d];
        for(let i=0;i<WORDS;i++){
          const locks=allowed[i] & (requests & 1<<d ? open[i] : ~open[i]);
          if(locks & ~legal[i])assert.fail(`unmet lock for material ${v}, neighbourhood ${context}, mask ${requests}, face ${d}`);
        }
      }
      witnessed++;
    }
  }
  assert.equal(witnessed,20480);
});

test('cache collisions cannot alias coordinates or seeds, and the region LRU evicts oldest access',()=>{
  const p=integerCache(3);p.put(-1,0,1,7);assert.equal(p.get(-1,0,1),7);p.put(2**32-1,0,1,19);assert.equal(p.get(-1,0,1),-1);
  const l=regionCache(2);l.put('a',1);l.put('b',2);l.get('a');l.put('c',3);assert.equal(l.get('b'),undefined);assert.equal(l.size,2);
  const a=generateDistrict('cache',0,0,0,{home:false}),b=generateDistrict('cache',1,0,0,{home:false}),c=generateDistrict('cache',0,0,0,{home:false});
  assert.deepEqual(a.solve.stages,[8,12,6,1]);assert.deepEqual(b.solve.stages,[4,8,5,1]);assert.ok(b.solve.boundaryHits);assert.deepEqual(c.tiles,a.tiles);assert.deepEqual(c.solve.stages,[0,0,0,0]);
});
