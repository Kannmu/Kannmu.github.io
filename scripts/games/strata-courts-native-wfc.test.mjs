import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { KIT_MODULES } from '../../docs/games/strata-courts/kit-catalog.js';
import { FACE, OPPOSITE, cellIndex, packTile } from '../../docs/games/strata-courts/world-native-grid.js';
import { integerCache } from '../../docs/games/strata-courts/world-native-cache.js';
import { COMPOUNDS, MOTIFS, STATES, SOCKET, fits, stateForAsset } from '../../docs/games/strata-courts/world-native-rules.js';
import { scaffold } from '../../docs/games/strata-courts/world-native-scaffold.js';
import { seedWord } from '../../docs/games/strata-courts/world-native-hash.js';
import { macroField } from '../../docs/games/strata-courts/world-native-macro.js';
import { generateDistrict, stateForTile } from '../../docs/games/strata-courts/world-native.js';
import { summarizeDistrict } from '../../docs/games/strata-courts/world-native-summary.js';

test('all released ids retain their complete ABI; appended pieces have directional private joins',()=>{
  assert.equal(createHash('sha256').update(JSON.stringify(KIT_MODULES.slice(0,113))).digest('hex'),
    'a1d9a4d5f45476de11fc05ff39bb99eab32549cc348f69faf8bcef23015149e3');
  assert.deepEqual(KIT_MODULES.slice(113,119).map(a=>a.role),['vault-bay','vault-crown','flight-low','flight-mid','flight-high','flight-cap']);
  const all=new Set();
  for(const rotated of COMPOUNDS) for(const slots of rotated) {
    const pins=new Set();
    for(let i=0;i<8;i++) for(let d=0;d<6;d++) {
      const pin=slots[i].privateFaces[d];if(!pin)continue;
      assert.ok(!all.has(pin));all.add(pin);pins.add(pin);
      const q=i&3,[dx,dy,dz]=FACE[d],x=Number(q===1||q===2)+dx,z=Number(q>=2)+dz;
      const neighbor=slots[4*((i>>2)+dy)+(z?3-x:x)];
      assert.equal(neighbor.privateFaces[OPPOSITE[d]],pin^1);
      assert.ok(fits(slots[i].state,neighbor.state,d));
    }
    assert.equal(pins.size,24);
  }
  assert.ok(!fits(stateForAsset(113,0),stateForAsset(113,2),1));
  assert.ok(!fits(stateForAsset(113,0),stateForAsset(114,3),4));
  assert.ok(!fits(stateForAsset(115,0),stateForAsset(116,2),0));
  assert.ok(!fits(stateForAsset(117,2),stateForAsset(118,0),4));
});

test('every real window and every exposed corbel face accepts only an exterior volume',()=>{
  const view=new Set(['air','terrace','court','water']);let windows=0,brackets=0;
  for(const a of STATES) for(let d=0;d<4;d++) {
    if(a.faces[d]!==SOCKET.WINDOW && !(a.scenic&(1<<d))) continue;
    if(a.anchor>=0) brackets++;else windows++;
    for(const b of STATES) if(fits(a.id,b.id,d)) assert.ok(view.has(b.role)||b.openPier,`${a.role}/${b.role} on ${d}`);
  }
  assert.ok(windows>100); assert.equal(brackets,12);
  for(const a of STATES.filter(s=>s.skylight)) for(const b of STATES) assert.equal(fits(a.id,b.id,4),b.role==='air');
});

test('six-face visibility is measured per connected component, not from walking or occupancy alone',()=>{
  const tiles=new Uint16Array(512),mass=packTile(KIT_MODULES.find(a=>a.role==='mass').id,0,0);
  const empty=summarizeDistrict(tiles);
  assert.equal(empty.connectivity,32767);assert.ok(empty.portalCells.every(m=>m===63));assert.deepEqual([...empty.bounds],[0,0,0,0,0,0]);
  for(let y=0;y<8;y++)for(let z=0;z<8;z++) tiles[cellIndex(3,y,z)]=mass;
  const slab=summarizeDistrict(tiles);
  assert.equal(slab.indices.length,64);assert.deepEqual([...slab.bounds],[3,0,0,4,8,8]);
  assert.deepEqual([...slab.indices],Array.from({length:512},(_,i)=>i).filter(i=>tiles[i]));
  assert.equal(slab.portalCells[cellIndex(3,3,3)],0);
  assert.equal(slab.portalCells[cellIndex(0,3,3)],63^2);assert.equal(slab.portalCells[cellIndex(7,3,3)],63^8);
  assert.equal(slab.connectivity,32767^(1<<6)); // (E,W) is pair 6.
  tiles[cellIndex(3,3,3)]=packTile(KIT_MODULES.find(a=>a.role==='room').id,0,0);
  assert.equal(summarizeDistrict(tiles).connectivity,32767,'a recessed, windowed room is not a full occluder');
  tiles.fill(mass); assert.equal(summarizeDistrict(tiles).connectivity,0);
});

test('split compounds refer to one seeded observation across independently regenerated signed districts',()=>{
  const seed='macro-joins',s=seedWord(seed),m=scaffold(s,macroField(s)),found=new Map();
  for(let y=-15;y<16;y++) for(let x=-32;x<33;x++) for(let z=-32;z<33;z++) {
    const t=m.layout(x,y,z); if(!t||t.level!==1||found.has(t.kind))continue;
    if(Math.floor(t.x/8)===Math.floor((t.x+1)/8)&&Math.floor(t.z/8)===Math.floor((t.z+1)/8)&&Math.floor(t.y/8)===Math.floor((t.y+1)/8))continue;
    found.set(t.kind,t);
  }
  assert.deepEqual([...found.keys()].sort(),MOTIFS.toSorted());
  for(const t of found.values()) {
    const districts=new Map();
    for(let h=1;h>=0;h--)for(let q=3;q>=0;q--){
      const x=t.x+Number(q===1||q===2),y=t.y+h,z=t.z+Number(q>=2),cx=Math.floor(x/8),cy=Math.floor(y/8),cz=Math.floor(z/8),key=[cx,cy,cz].join(',');
      if(!districts.has(key)) {
        generateDistrict('evict-seed',0,0,0,{home:false});
        districts.set(key,generateDistrict(seed,cx,cz,cy,{home:false}));
      }
      const actual=stateForTile(districts.get(key).tiles[cellIndex(x-cx*8,y-cy*8,z-cz*8)]);
      assert.equal(actual,COMPOUNDS[MOTIFS.indexOf(t.kind)][t.turn][h*4+q].state);
    }
    assert.ok(districts.size>=2);
  }
});

test('staggered 3D seats and irregular motifs retain legal support across signed levels',()=>{
  const seed=seedWord('transfer-beams'),m=scaffold(seed,macroField(seed));
  const heights=new Set();let shifted=0;
  for(let x=-3;x<=3;x++)for(let z=-3;z<=3;z++) {
    let start=null;
    for(let y=-30;y<=30;y++){
      if(m.band(x,y,z)%8===0){if(start!==null)heights.add(y-start);start=y;}
      if(m.pinned(x,y,z)) continue;
      const a=STATES[m.cert(x,y,z)],above=STATES[m.cert(x,y+1,z)];
      if(a.anchor>=0 && above.down==='load'){
        const [dx,,dz]=FACE[a.anchor],bank=STATES[m.cert(x+dx,y,z+dz)];assert.equal(bank.down,'load');
        assert.ok(fits(a.id,bank.id,a.anchor)&&fits(a.id,above.id,4));shifted++;
      }
    }
  }
  assert.ok(heights.size>=3 && Math.min(...heights)>=4);assert.ok(shifted>0);
  const c=integerCache(3);c.put(-1,0,1,7);assert.equal(c.get(-1,0,1),7);
  c.put(2**32-1,0,1,19);assert.equal(c.get(-1,0,1),-1);assert.equal(c.get(2**32-1,0,1),19);
});
