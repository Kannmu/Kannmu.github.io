import assert from 'node:assert/strict';
import test from 'node:test';
import { ARCH_SPRING, FLIGHT_GUARD, KIT_DECK, KIT_MODULES, KIT_WATER, SOCKET, WINDOW_SILL, archRadius } from '../../docs/games/strata-courts/kit-catalog.js';
import { distance, modules } from '../../docs/games/strata-courts/sdf-kit.js';
import { FACE, OPPOSITE, packTile } from '../../docs/games/strata-courts/world-native-grid.js';
import { COMPOUNDS, MOTIFS, STATES, fits } from '../../docs/games/strata-courts/world-native-rules.js';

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
    const grade=(4-KIT_DECK)/(4-.72),tread=KIT_DECK+(4-z)*grade;
    if(tread+FLIGHT_GUARD<3.98){
      assert.ok(distance(stair,.46,tread+FLIGHT_GUARD-.01,z)<0);
      assert.ok(distance(stair,.46,tread+FLIGHT_GUARD+.01,z)>0);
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
