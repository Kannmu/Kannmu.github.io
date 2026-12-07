import assert from 'node:assert/strict';
import test from 'node:test';
import {generateDistrict,generateDistrictSteps,stateForTile} from '../../../docs/games/strata-courts/world-native.js';
import {STATES,fits} from '../../../docs/games/strata-courts/world-native-rules.js';
import {FACE,OPPOSITE,cellAt,cellIndex,tileId} from '../../../docs/games/strata-courts/world-native-grid.js';
import {summarizeDistrict} from '../../../docs/games/strata-courts/world-native-summary.js';
import {KIT_MODULES} from '../../../docs/games/strata-courts/kit-catalog.js';
import {faceLane} from '../../../docs/games/strata-courts/walk-graph.js';
const key=(x,y,z)=>`${x},${y},${z}`;

test('independent signed neighborhoods share corners, real seats and foot routes across six faces',t=>{
  let faces=0,seams=0,seats=0,airPairs=0,waterPairs=0,stonePairs=0;const roles={},ids=new Set(),routes=[],times=[];
  for(const seed of ['sun-court','cistern','night']){
    const field=new Map(),pages=[];let home;
    for(let y=-1;y<2;y++)for(let z=-1;z<2;z++)for(let x=1;x>=-1;x--){
      const p=generateDistrict(seed,x,z,y,{home:!x&&!y&&!z,debug:true});times.push(p.generationTimings.total);assert.equal(p.tiles.byteLength,1024);pages.push(p);
      if(p.spawn)home=p.spawn;
      for(let i=0;i<512;i++){const w=p.tiles[i],s=STATES[stateForTile(w)];field.set(key(8*x+(i&7),8*y+(i>>6),8*z+(i>>3&7)),s);roles[s.role]=(roles[s.role]??0)+1;ids.add(tileId(w));}
      assert.deepEqual(summarizeDistrict(p.tiles).indices,p.indices);
    }
    for(const [k,s] of field){const [x,y,z]=k.split(',').map(Number);
      for(let d=0;d<6;d++){const [dx,dy,dz]=FACE[d],v=field.get(key(x+dx,y+dy,z+dz));if(!v)continue;
        assert.ok(fits(s.id,v.id,d),`${seed} ${k}:${d}`);if(d>=3)faces++;
        if(d<4){assert.equal(s.lanes[d],v.lanes[OPPOSITE[d]]);if(s.anchorMask&1<<d){assert.ok(v.loadFoot);seats++;}if(!s.signature&&!v.signature)airPairs++;}
        if(d===4){assert.equal(s.contactTop,v.loadFoot);if(s.up==='flight')assert.equal(v.role,'landing');}
        if(Math.floor(x/8)!==Math.floor((x+dx)/8)||Math.floor(y/8)!==Math.floor((y+dy)/8)||Math.floor(z/8)!==Math.floor((z+dz)/8))seams++;
      }
      for(const q of [0,2,4,6]){if(s.corners[q]===2&&s.corners[q+1]===2)stonePairs++;if(s.corners[q]===3&&s.corners[q+1]===3)waterPairs++;}
    }
    assert.ok(home);const x0=cellAt(home.x),y0=cellAt(home.y+.001),z0=cellAt(home.z),start=key(x0,y0,z0);
    const q=Number(home.x>=4*x0)+2*Number(home.z>=4*z0),part=field.get(start).floorComponents.find(m=>m&1<<q);assert.ok(part);
    const seen=new Set([start+'/'+part]),queue=[[x0,y0,z0,part]],levels=new Set();
    for(let i=0;i<queue.length;i++){
      const [x,y,z,mask]=queue[i],s=field.get(key(x,y,z));levels.add(y);
      for(let d=0;d<6;d++)if(s.walkPorts&1<<d){const [dx,dy,dz]=FACE[d],n=key(x+dx,y+dy,z+dz),other=field.get(n),back=OPPOSITE[d];
        if(!other||!(other.walkPorts&1<<back))continue;
        for(const target of other.floorComponents){const through=d<4?(faceLane(mask,d)&faceLane(target,back)):mask&target,k=n+'/'+target;
          if(!through||seen.has(k))continue;seen.add(k);queue.push([x+dx,y+dy,z+dz,target]);}
      }
    }
    routes.push([seen.size,levels.size]);assert.ok(seen.size>512&&levels.size>2);
    for(const p of pages.reverse())assert.deepEqual(generateDistrict(seed,p.cx,p.cz,p.cy,{home:false}).tiles,p.tiles);
  }
  for(const s of ['air','water','stair','landing','vault','arcade','passage','lightwell','bridge','room','corbel','skylight','lantern'])assert.ok(roles[s]>0,s);
  assert.ok(airPairs&&waterPairs&&stonePairs&&seats&&seams,JSON.stringify({airPairs,waterPairs,stonePairs,seats,seams}));assert.ok(ids.size>50);times.sort((a,b)=>a-b);
  t.diagnostic(JSON.stringify({districts:81,cells:81*512,faces,seams,seats,airPairs,stonePairs,waterPairs,assets:ids.size,catalog:KIT_MODULES.length,roles,routes,p50_ms:times[40],p95_ms:times[76]}));
});

test('historic empty interfaces, distant signed worlds, and interleaved incremental solves',()=>{
  for(const [seed,x,y,z] of [['birth-0',0,0,0],['birth-1',0,0,0],['birth-2',0,0,0],['cistern',0,-1,0],['sun-court',0,1,0],['large',2**32,-(2**32),2**32+1]]){
    const a=generateDistrict(seed,x,z,y,{home:false}),b=generateDistrict(seed,x+1,z,y,{home:false});
    for(let j=0;j<8;j++)for(let k=0;k<8;k++)assert.ok(fits(stateForTile(a.tiles[cellIndex(7,j,k)]),stateForTile(b.tiles[cellIndex(0,j,k)]),1));
    generateDistrict('eviction',x,z,y,{home:false});assert.deepEqual(a.tiles,generateDistrict(seed,x,z,y,{home:false}).tiles);
  }
  const g=generateDistrictSteps('interleave',1,-1,0,{home:false}),h=generateDistrictSteps('independent',0,0,1,{home:false});let a,b,slices=0;
  do{a=g.next();b=h.next();slices++;}while(!a.done);assert.ok(slices>20);assert.deepEqual(a.value.tiles,generateDistrict('interleave',1,-1,0,{home:false}).tiles);
  assert.throws(()=>generateDistrict('bad',Infinity,0,0),RangeError);
});
