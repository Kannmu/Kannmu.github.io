import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateDistrict, decodeTile, stateForTile } from '../../docs/games/strata-courts/world-native.js';
import { FACE, OPPOSITE, cellIndex, tileId, tileMicro, tileTurn } from '../../docs/games/strata-courts/world-native-grid.js';
import { STATES, COMPAT, fits, socketFits } from '../../docs/games/strata-courts/world-native-rules.js';
import { macroField, MACRO_COMPAT } from '../../docs/games/strata-courts/world-native-macro.js';
import { seedWord } from '../../docs/games/strata-courts/world-native-hash.js';
import { walkPorts } from '../../docs/games/strata-courts/world-native-spawn.js';
import { KIT_MODULES } from '../../docs/games/strata-courts/kit-catalog.js';

const pos=(x,y,z)=>`${x},${y},${z}`;
const visit=(district,fn)=>district.tiles.forEach((word,i)=>fn(word,(i%8)+8*district.cx,(i>>6)+8*district.cy,(i>>3&7)+8*district.cz));
function explore(field,start) {
  const key=pos(Math.floor(start.x/4),Math.floor(start.y/4),Math.floor(start.z/4));
  const queue=[key],seen=new Set(queue),levels=new Set();let edges=0;
  for(let i=0;i<queue.length;i++) {
    const [x,y,z]=queue[i].split(',').map(Number),s=STATES[stateForTile(field.get(queue[i]))];
    const mask=walkPorts(s);
    levels.add(y);
    for(let d=0;d<6;d++) if(mask & 1<<d) {
      const [dx,dy,dz]=FACE[d],k=pos(x+dx,y+dy,z+dz);
      if(!field.has(k)) continue;
      edges++;
      if(!seen.has(k)) {seen.add(k);queue.push(k);}
    }
  }
  return {cells:seen.size,levels:levels.size,loops:edges/2-seen.size+1};
}

test('compiled six-face relations are reciprocal and distinguish actual load cross-sections',()=>{
  for(const a of STATES) for(const b of STATES) for(let d=0;d<6;d++) assert.equal(fits(a.id,b.id,d),fits(b.id,a.id,OPPOSITE[d]));
  assert.ok(COMPAT.every(row=>row.length===6 && row.every(bits=>bits instanceof Uint32Array)));
  const state=(role,foot)=>STATES.find(s=>s.role===role && (foot===undefined||s.loadFoot===foot));
  const mass=state('mass'),corners=state('terrace'),room=state('room'),gallery=state('gallery'),support=state('support',0x9009);
  assert.ok(!fits(corners.id,mass.id,4));
  assert.ok(!fits(corners.id,room.id,4));
  assert.ok(fits(corners.id,support.id,4));
  assert.ok(fits(gallery.id,room.id,4));
  assert.ok(!fits(state('air').id,gallery.id,4));
});

test('independent 3D windows match in randomized order and preserve real traversal, support and variants',t=>{
  const ids=new Set(),roles={},macros=new Set(),ms=[],routes=[],columns=new Set();
  let faces=0,interdistrict=0;
  for(const seed of ['0','sun-court','night']) {
    const field=new Map(),districts=[],m=macroField(seedWord(seed));let spawn;
    for(let y=-1;y<=1;y++) for(let z=1;z>=-1;z--) for(let x=-1;x<=1;x++) {
      const start=performance.now(),p=generateDistrict(seed,x,z,y);ms.push(performance.now()-start);
      assert.equal(p.tiles.byteLength,1024);assert.ok(p.spawn);if(!x&&!y&&!z) spawn=p.spawn;
      districts.push(p);macros.add(p.macro);
      for(let d=0;d<6;d++){const [dx,dy,dz]=FACE[d];assert.ok(MACRO_COMPAT[d][m.get(x,y,z)] & 1<<m.get(x+dx,y+dy,z+dz));}
      visit(p,(w,x,y,z)=>{field.set(pos(x,y,z),w);const s=STATES[stateForTile(w)];ids.add(w?tileId(w):0);roles[s.role]=(roles[s.role]??0)+1;});
    }
    for(const p of districts.reverse()) {
      assert.deepEqual(generateDistrict(seed,p.cx,p.cz,p.cy).tiles,p.tiles);
      visit(p,(w,x,y,z)=>{
        const s=STATES[stateForTile(w)],cell=decodeTile(w,x,y,z);
        if(w) assert.equal(cell.ports,s.ports);
        if(s.role==='stair') columns.add(y);
        if(s.ports && !(s.ports & (s.ports-1))) assert.ok((walkPorts(s)&48) || KIT_MODULES[tileId(w)].lookout || s.role==='water');
        for(const d of [1,2,4]) {
          const [dx,dy,dz]=FACE[d],key=pos(x+dx,y+dy,z+dz);
          if(!field.has(key))continue;
          const b=field.get(key),v=STATES[stateForTile(b)];
          assert.ok(fits(s.id,v.id,d),`${seed}: ${x},${y},${z} face ${d}: ${s.role}/${v.role}`);
          if(d===4 && v.down==='load') assert.equal(v.loadFoot & s.contactTop,v.loadFoot);
          if(d===4 && s.role==='stair') assert.equal(cell.style,KIT_MODULES[tileId(b)].style);
          if(d<4) assert.ok(socketFits(s.faces[d],v.faces[OPPOSITE[d]]),'both half-faces accept the same physical aperture');
          if(Math.floor((x+dx)/8)!==p.cx || Math.floor((y+dy)/8)!==p.cy || Math.floor((z+dz)/8)!==p.cz) interdistrict++;
          faces++;
        }
      });
    }
    const route=explore(field,spawn);routes.push({seed,...route});assert.ok(route.cells>=8 && route.levels>=2 && route.loops>0);
  }
  assert.ok(ids.size>=80);assert.equal(macros.size,5);assert.ok(columns.size>=6);
  for(const kind of ['air','water','bridge','stair','landing','roof','room','mass','court']) assert.ok(roles[kind]>0);
  ms.sort((a,b)=>a-b);
  t.diagnostic(JSON.stringify({districts:ms.length,cells:ms.length*512,faces,interdistrict,ids:ids.size,roles,stairHeights:columns.size,routes,p50_ms:ms[40],p95_ms:ms[76]}));
});

test('rotated, independently loaded column quadrants agree on their shared lattice profile',()=>{
  const corners=new Map();let shared=0,crossings=0;const profiles=new Set();
  for(const cx of [0,-1])for(const cz of [0,-1]){
    const chunk=generateDistrict('seam-audit',cx,cz,0,{home:false});
    visit(chunk,(w,x,y,z)=>{
      if(!w) return;
      const a=KIT_MODULES[tileId(w)];
      if(!(['terrace','court','flight-mid'].includes(a.role)||a.role==='support'&&a.style===1))return;
      for(let j=0;j<4;j++){
        let dx=j&1,dz=j>>1;
        for(let r=0;r<tileTurn(w);r++) [dx,dz]=[1-dz,dx];
        const key=pos(x+dx,y,z+dz),profile=(tileMicro(w)>>j)&1,old=corners.get(key);
        if(old){assert.equal(old.profile,profile,key);shared++;if(old.cx!==cx||old.cz!==cz)crossings++;}
        else corners.set(key,{profile,cx,cz});
        profiles.add(profile);
      }
    });
  }
  assert.ok(shared>100&&crossings>10);
  assert.equal(profiles.size,2);
});

test('large signed coordinates use the high word on all three axes and match remote neighbors',()=>{
  const p=generateDistrict('far',0,0,0);
  for(const [x,y,z] of [[2**32,0,-1],[-1,-(2**32),0],[0,2,2**32]]) {
    const a=generateDistrict('far',x,z,y),b=generateDistrict('far',x+1,z,y);
    assert.notDeepEqual(a.tiles,p.tiles);
    for(let j=0;j<8;j++)for(let k=0;k<8;k++)assert.ok(fits(stateForTile(a.tiles[cellIndex(7,j,k)]),stateForTile(b.tiles[cellIndex(0,j,k)]),1));
  }
});
