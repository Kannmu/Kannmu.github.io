import assert from 'node:assert/strict';
import test from 'node:test';
import { ARCH_SPRING, FLIGHT_GUARD, KIT_DECK, KIT_MODULES, KIT_WATER, SOCKET, WINDOW_SILL, archRadius } from '../../docs/games/strata-courts/kit-catalog.js';
import { distance, modules, ops } from '../../docs/games/strata-courts/sdf-kit.js';
import { FACE, OPPOSITE, packTile } from '../../docs/games/strata-courts/world-native-grid.js';
import { generateDistrict } from '../../docs/games/strata-courts/world-native.js';
import { COMPOUNDS, MOTIFS, STATES, fits, stateForAsset } from '../../docs/games/strata-courts/world-native-rules.js';

const INSET = .001;
const facePoint = (d,s,y) => [[s,y,INSET],[4-INSET,y,s],[s,y,4-INSET],[INSET,y,s]][d];
const words = (state,micro=0) => state.variants.map(({id,turn})=>packTile(id,turn,micro));
const word = (role,style=0,turn=0) => packTile(KIT_MODULES.find(a=>a.role===role&&a.style===style).id,turn,0);

test('every rotated port clears its certified aperture and has a physical threshold',()=>{
  const types = new Set([SOCKET.ARCH,SOCKET.BROAD_ARCH,SOCKET.WIDE,SOCKET.CLOSED_FLIGHT,SOCKET.OPEN_FLIGHT,SOCKET.HALF_LEFT,SOCKET.HALF_RIGHT]);
  let observations=0;
  for(const a of STATES) for(let d=0;d<4;d++){
    const socket=a.faces[d];if(!types.has(socket))continue;
    const half=socket===SOCKET.HALF_LEFT||socket===SOCKET.HALF_RIGHT;
    const floor=half?2.25:KIT_DECK;
    const width=archRadius(socket)||1.4;
    for(const w of words(a,63)){
      // At the joining plane a stair's first riser is included in the threshold.
      for(const s of [2-width+.025,2,2+width-.025]){
        assert.ok(distance(w,...facePoint(d,s,floor+.02))>0,`blocked aperture ${w} on ${d} at ${s}`);
        assert.ok(distance(w,...facePoint(d,s,floor+1.32))>0,`blocked headroom ${w} on ${d} at ${s}`);
        assert.ok(distance(w,...facePoint(d,s,floor-.01))<0,`threshold gap ${w} on ${d} at ${s}`);
      }
      observations++;
    }
  }
  assert.ok(observations>750,observations);
});

test('each dressed arch matches the full curved head and open receivers clear the broad envelope',()=>{
  for(const s of STATES)for(let d=0;d<4;d++){
    const socket=s.faces[d],receiver=socket===SOCKET.WIDE||socket===SOCKET.OPEN_FLIGHT;
    const r=archRadius(receiver?SOCKET.BROAD_ARCH:socket);if(!r)continue;
    for(const w of words(s,63))for(let i=0;i<=64;i++){
      const angle=i*Math.PI/64,at=radius=>distance(w,...facePoint(d,2+radius*Math.cos(angle),ARCH_SPRING+radius*Math.sin(angle)));
      assert.ok(at(r-.004)>0,`intrusion ${w} ${d} ${i}`);
      if(!receiver)assert.ok(at(r+.004)<0,`unseated head ${w} ${d} ${i}`);
    }
  }
});

test('matched canal profiles keep the same water and bank cross-section under every rotation',()=>{
  let comparisons=0;
  const profiles = STATES.map(a=>a.faces.map((s,d)=>s===SOCKET.CANAL?words(a).map(w=>
    Array.from({length:81},(_,i)=>facePoint(d,i/20,KIT_WATER-.001)).map(p=>[distance(w,...p,1)<0,distance(w,...p)<0])):null));
  for(const a of STATES) for(let d=0;d<4;d++){
    const A=profiles[a.id][d];if(!A)continue;
    for(const b of STATES) if(fits(a.id,b.id,d)){
      const B=profiles[b.id][OPPOSITE[d]];
      for(const x of A) for(const y of B){assert.deepEqual(x,y,`${a.id}/${b.id} ${d}`);comparisons++;}
    }
  }
  assert.ok(comparisons>1000);
});

test('all window orientations have an integral solid sill and an unbroken curved head',()=>{
  let windows=0;
  for(const a of STATES) for(let d=0;d<4;d++)if(a.faces[d]===SOCKET.WINDOW){
    for(const w of words(a)){
      const at=(s,y)=>distance(w,...facePoint(d,s,y));
      assert.ok(at(2,WINDOW_SILL-.01)<0&&at(2,WINDOW_SILL+.01)>0);
      assert.ok(at(2,ARCH_SPRING+archRadius(SOCKET.WINDOW)-.01)>0);
      assert.ok(at(2,ARCH_SPRING+archRadius(SOCKET.WINDOW)+.01)<0);
      windows++;
    }
  }
  assert.ok(windows>=28);
});

test('the crown quarters share the same analytic section along every private horizontal face',()=>{
  let joints=0;
  for(const slots of COMPOUNDS[MOTIFS.indexOf('vault')]) for(let i=4;i<8;i++){
    const a=STATES[slots[i].state];
    for(const d of [1,2]){
      if(!slots[i].privateFaces[d])continue;
      const q=i&3,[dx,,dz]=FACE[d],x=Number(q===1||q===2)+dx,z=Number(q>=2)+dz;
      if(x>1||z>1)continue;
      const b=STATES[slots[4+(z?3-x:x)].state], [w]=words(a),[v]=words(b);
      assert.ok(fits(a.id,b.id,d));
      for(let s=.1;s<4;s+=.1)for(let y=1.1;y<4;y+=.1)
        assert.ok(Math.abs(distance(w,...facePoint(d,s,y))-distance(v,...facePoint(OPPOSITE[d],s,y)))<1e-9);
      joints++;
    }
  }
  assert.equal(joints,16);
});

test('the stair cheek follows a continuous slope without filling the open soffit',()=>{
  const stair=word('stair',1);
  for(const z of [.9,1.3,1.8,2.2,2.7,3.1,3.6]){
    const grade=4/(4-.72),rail=KIT_DECK+(4-z)*grade+FLIGHT_GUARD;
    const tread=KIT_DECK+(4-z)*(4-KIT_DECK)/(4-.72);
    if(rail<3.98){
      assert.ok(distance(stair,.46,rail-.01,z)<0);
      assert.ok(distance(stair,.46,rail+.01,z)>0);
    }
    if(tread>.8)assert.ok(distance(stair,.46,tread-.75,z)>0);
  }
});

test('ring beams are continuous through corners; a corbel tapers into its supported deck',()=>{
  const terrace=word('terrace');
  assert.ok(modules[((terrace&255)-1)*4+1]<15);
  for(const x of [.859,.86,.861])for(const z of [.859,.86,.861])
    assert.ok(distance(terrace,x,3.84,z)<=.002);
  assert.ok(distance(terrace,1,3.84,1)>.1);
  const corbel=word('support',3);
  assert.ok(distance(corbel,.5,1.1,.001)<0);
  assert.ok(distance(corbel,.5,3.7,3.99)>0);
  assert.ok(distance(corbel,.5,3.8,3.99)<0);
});

test('only a solid foundation and its solid support alias share a canonical field program',()=>{
  const programs=new Map();
  for(const a of KIT_MODULES){
    const start=modules[4*a.id],n=modules[4*a.id+1];
    const key=ops.slice(start,start+n).sort().join(',');
    const names=programs.get(key)??[];names.push(a.name);programs.set(key,names);
  }
  assert.deepEqual([...programs.values()].filter(names=>names.length>1),[['support-0-0','mass-0-0']]);
});

const rotate=(x,y,z,t)=>[[x,y,z],[4-z,y,x],[4-x,y,4-z],[z,y,4-x]][t];

test('every certified bearing and foot is occupied on its own side of the plane',()=>{
  for(const a of KIT_MODULES)for(let t=0;t<4;t++)for(const micro of [0,63]){
    const w=packTile(a.id,t,micro);
    for(const [bits,y] of [[a.contactTop,4-INSET],[a.loadFoot,INSET]])for(let j=0;j<16;j++)if(bits&(1<<j)){
      const p=rotate((j&3)+.5,y,(j>>2)+.5,t);
      assert.ok(distance(w,...p)<0,`${a.name} turn ${t}, load sample ${p}`);
    }
  }
});

test('flight and receiver generate one sloping guard through the horizontal cut',()=>{
  for(const lower of KIT_MODULES.filter(a=>['stair','flight-high'].includes(a.role))){
    const full=lower.role==='stair', upper=KIT_MODULES.find(a=>a.role===(full?'landing':'flight-cap')&&a.style===lower.style);
    const nose=full?(lower.style<2?.72:.44):0,base=full?KIT_DECK:2.25,grade=(4+KIT_DECK-base)/(4-nose);
    for(let t=0;t<4;t++)for(const x of [.46,3.54])for(let z=nose+.02;z<3.99;z+=.037){
      const top=base+grade*(4-z)+FLIGHT_GUARD;
      const near=(y)=>distance(packTile((y<4?lower:upper).id,t,0),...rotate(x,y<4?y:y-4,z,t));
      // At the last .28 m the closed approach's jamb intentionally embeds the cheek.
      assert.ok(near(top-.003)<0,`${lower.name}: unsupported guard at ${t},${z}`);
      if(!full||(lower.style&1)||z<3.72)assert.ok(near(top+.003)>0,`${lower.name}: ${t} ${z} ${top}`);
      if(top>4+.01)assert.ok(near(4-INSET)<0&&near(4+INSET)<0);
    }
  }
});

test('wading sockets meet the entry tread on stone and contain the water behind it',()=>{
  const a=KIT_MODULES.find(a=>a.water&&a.ports);
  for(let t=0;t<4;t++)for(const x of [.62,2,3.38]){
    const w=packTile(a.id,t,0),at=(y,z,wet=0)=>distance(w,...rotate(x,y,z,t),wet);
    assert.ok(at(KIT_DECK-.002,INSET)<0&&at(KIT_DECK+.002,INSET)>0);
    assert.ok(at(KIT_WATER-.001,INSET,1)>0&&at(KIT_WATER-.001,.6,1)<0);
    assert.ok(at(KIT_WATER-.001,.399)<0&&at(KIT_WATER-.001,.401,1)<0);
  }
});

test('new continuous and intersecting vaults preserve their WFC faces and emerge from the solver',()=>{
  const seen=new Set();
  for(const a of KIT_MODULES.filter(a=>a.form)){
    const original=KIT_MODULES.find(b=>!b.form&&b.role===a.role&&b.ports===a.ports&&b.style===a.style);
    const cross=a.form==='groin-vault';
    for(let t=0;t<4;t++){
      assert.equal(stateForAsset(a.id,t),stateForAsset(original.id,t));
      const w=packTile(a.id,t,0),at=(x,y,z)=>distance(w,...rotate(x,y,z,t));
      for(const x of [.95,1.3,1.8,2,2.6])for(const z of [.12,1.12,2.3,3.86]){
        const radial=cross?Math.min(Math.abs(x-2),Math.abs(z-2)):Math.abs(x-2);
        const ceiling=ARCH_SPRING+Math.sqrt(archRadius(SOCKET.ARCH)**2-radial**2);
        assert.ok(at(x,ceiling-.002,z)>0&&at(x,ceiling+.002,z)<0,`${a.name}: ${x} ${z}`);
      }
      assert.equal(at(.05,1.6,2)>0,cross);
      assert.ok(at(.08,1.6,.08)<0);
    }
  }
  for(let x=-2;x<=2;x++)for(let z=-2;z<=2;z++)for(const w of generateDistrict('sun-court',x,z,0,{home:false}).tiles){
    const form=KIT_MODULES[(w&255)-1]?.form;if(form)seen.add(form);
  }
  assert.deepEqual([...seen].sort(),['barrel-vault','groin-vault']);
});
