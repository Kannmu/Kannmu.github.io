import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { KIT_MODULES, hasWindow } from '../../docs/games/strata-courts/kit-catalog.js';
import { FACE, OPPOSITE, cellIndex, packTile } from '../../docs/games/strata-courts/world-native-grid.js';
import { integerCache } from '../../docs/games/strata-courts/world-native-cache.js';
import { ALL, CERTIFICATE, COMPOUNDS, MOTIFS, STATES, SOCKET, fits, hasBit, stateForAsset } from '../../docs/games/strata-courts/world-native-rules.js';
import { scaffold } from '../../docs/games/strata-courts/world-native-scaffold.js';
import { seedWord } from '../../docs/games/strata-courts/world-native-hash.js';
import { macroField } from '../../docs/games/strata-courts/world-native-macro.js';
import { generateDistrict, stateForTile } from '../../docs/games/strata-courts/world-native.js';
import { summarizeDistrict } from '../../docs/games/strata-courts/world-native-summary.js';

test('all released ids retain their complete ABI; appended pieces have directional private joins',()=>{
  assert.equal(createHash('sha256').update(JSON.stringify(KIT_MODULES.slice(0,122))).digest('hex'),
    '34b78a9b6433818e70cf682f168e275dcbdd13494f3997d56d17848f3236faa5');
  assert.deepEqual(KIT_MODULES.slice(113,119).map(a=>a.role),['vault-bay','vault-crown','flight-low','flight-mid','flight-high','flight-cap']);
  assert.equal(STATES.length,197);
  assert.equal(CERTIFICATE,126);
  for(const state of STATES) {
    const privateRole=state.role.startsWith('vault-')||state.role.startsWith('flight-');
    assert.equal(hasBit(ALL,state.id),!privateRole);
  }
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

test('rotated lookouts and blind rooms use real window sockets, not ordinary walls',()=>{
  for(const a of KIT_MODULES) for(let turn=0;turn<4;turn++) {
    const state=STATES[stateForAsset(a.id,turn)];
    for(let d=0;d<4;d++) assert.equal(state.faces[d]===SOCKET.WINDOW,hasWindow(a,(d-turn)&3),`${a.name} turn ${turn}, face ${d}`);
  }
  const asset=(role,style=0)=>KIT_MODULES.find(a=>a.role===role&&a.style===style);
  const hall=stateForAsset(asset('hall',1).id,0),mass=stateForAsset(asset('mass').id,0);
  assert.equal(STATES[hall].faces[1],SOCKET.WALL);
  assert.equal(STATES[hall].faces[2],SOCKET.WINDOW);
  assert.ok(fits(hall,mass,1));
  assert.ok(!fits(hall,mass,2));
  assert.ok(fits(hall,0,2));
  for(const role of ['stair','landing']) {
    const state=stateForAsset(asset(role).id,0);
    assert.equal(STATES[state].faces[1],SOCKET.WALL);
    assert.ok(fits(state,mass,1));
  }
  const blind=KIT_MODULES.find(a=>a.role==='room'&&!a.ports);
  assert.ok(STATES[stateForAsset(blind.id,0)].faces.every(socket=>socket===SOCKET.WINDOW));
  assert.ok(!hasWindow(asset('terrace'),2));
});

test('every real window and every exposed corbel face accepts only an exterior volume',()=>{
  const view=new Set(['air','terrace','court','water']);let windows=0,brackets=0;
  for(const a of STATES) for(let d=0;d<4;d++) {
    const window=a.faces[d]===SOCKET.WINDOW,scenic=Boolean(a.scenic&(1<<d));
    if(!window&&!scenic) continue;
    if(window) windows++;
    if(scenic&&a.anchor>=0) brackets++;
    assert.ok(fits(a.id,0,d));
    for(const b of STATES) if(fits(a.id,b.id,d)) assert.ok(view.has(b.role)||b.openPier,`${a.role}/${b.role} on ${d}`);
  }
  assert.equal(windows,28); assert.equal(brackets,12);
  for(const a of STATES.filter(s=>s.skylight)) for(const b of STATES) assert.equal(fits(a.id,b.id,4),b.role==='air');
});

test('single-port enclosed bays cannot pair off; only compound cores are pinned',()=>{
  const single=STATES.filter(s=>['room','hall','arcade','gallery'].includes(s.role)&&s.ports&&!(s.ports&(s.ports-1)));
  for(const a of single){
    const d=Math.log2(a.ports);
    for(const b of single)if(b.ports===1<<OPPOSITE[d])assert.equal(fits(a.id,b.id,d),false);
    assert.ok(STATES.some(b=>b.ports&&(b.ports&(b.ports-1))&&fits(a.id,b.id,d)));
  }
  const seed=seedWord('unpinned routes'),model=scaffold(seed,macroField(seed));
  let pins=0;
  for(let x=-16;x<16;x++)for(let z=-16;z<16;z++){
    const pinned=Boolean(model.pinned(x,0,z));
    assert.equal(pinned,Boolean(model.layout(x,0,z)));
    pins+=+pinned;
  }
  assert.ok(pins>0&&pins<32*32/8);
});

test('occupancy octants match worker tile order on all three axes',()=>{
  const tiles=new Uint16Array(512);assert.equal(summarizeDistrict(tiles).octants,0);
  for(let oct=0;oct<8;oct++){
    const i=cellIndex((oct&1)*4,(oct>>2)*4,(oct>>1&1)*4);tiles[i]=2;
    const {indices,octants}=summarizeDistrict(tiles);assert.deepEqual([...indices],[i]);assert.equal(octants,1<<oct);tiles[i]=0;
  }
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
