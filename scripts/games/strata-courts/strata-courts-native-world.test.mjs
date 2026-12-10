import assert from 'node:assert/strict';
import test from 'node:test';
import {generateDistrict,generateDistrictSteps,stateForTile} from '../../../public/games/strata-courts/world-native.js';
import {STATES,fits,hasBit,SAFE_SKELETON} from '../../../public/games/strata-courts/world-native-rules.js';
import {FACE,OPPOSITE,cellAt,cellIndex,coord} from '../../../public/games/strata-courts/world-native-grid.js';
import {summarizeDistrict} from '../../../public/games/strata-courts/world-native-summary.js';
import {walkJoin} from '../../../public/games/strata-courts/walk-graph.js';
import {seedWord} from '../../../public/games/strata-courts/world-native-hash.js';
import {macroField} from '../../../public/games/strata-courts/world-native-macro.js';
import {generate,generateCooperatively} from '../../../public/games/strata-courts/district-native-job.js';
import {auditCorners,neighborPages} from '../../../public/games/strata-courts/dual-audit.js';

const HISTORIC=['sun-court','cistern','night','birth-0','birth-1','birth-2','water','dawn','arch','basalt','steps'];
// Fixed xorshift32 stream chosen before surveying. Keep the emitted seed names
// in the diagnostic so a single unusual district can be replayed independently.
let rng=0x5ca7a202;
const RANDOM=Array.from({length:10},()=>{rng^=rng<<13;rng^=rng>>>17;rng^=rng<<5;return `survey-${(rng>>>0).toString(16).padStart(8,'0')}`;});
const SEEDS=[...HISTORIC,...RANDOM];
const N=40,plane=N*N,V=N**3,at=(x,y,z)=>x+N*z+plane*y;
const inCube=(x,y,z)=>x>=0&&y>=0&&z>=0&&x<N&&y<N&&z<N;

test('historic and random 5x5x5 worlds: no deadlocks, real assemblies, safe routes and no seven-cell lattice peak',t=>{
  const phases=Array.from({length:3},()=>Array.from({length:6},()=>[0,0]));
  const counts={},heights=Array(6).fill(0),roles={},mismatches={},checked={},times=[],routes=[];
  const count=k=>counts[k]=(counts[k]??0)+1;let totalBacktracks=0,totalRestarts=0;
  for(const seed of SEEDS){
    const field=new Int16Array(V),pages=new Map();
    for(let cy=-2;cy<=2;cy++)for(let cz=-2;cz<=2;cz++)for(let cx=-2;cx<=2;cx++){
      const p=generateDistrict(seed,cx,cz,cy,{home:false,debug:true});assert.equal(p.tiles.byteLength,1024);times.push(p.generationTimings.total);
      assert.deepEqual(summarizeDistrict(p.tiles).indices,p.indices);pages.set(coord(cx,cz,cy),p);totalBacktracks+=p.solve.backtracks;totalRestarts+=p.solve.restarts;
      for(let i=0;i<512;i++){const id=stateForTile(p.tiles[i]),X=8*cx+(i&7),Y=8*cy+(i>>6),Z=8*cz+(i>>3&7),s=STATES[id];field[at(X+16,Y+16,Z+16)]=id;roles[s.section]=(roles[s.section]??0)+1;
        if(Number((X&7)!==0)+Number((Y&7)!==0)+Number((Z&7)!==0)<=1)assert.ok(hasBit(SAFE_SKELETON,id),'no open coupling on a CW vertex or edge');
      }
    }
    const state=(x,y,z)=>inCube(x,y,z)?STATES[field[at(x,y,z)]]:null;
    for(const p of pages.values()){
      const center=Array.from(p.tiles,w=>STATES[stateForTile(w)]),halo=neighborPages(pages,p.cx,p.cy,p.cz,coord),report=auditCorners(center,halo,w=>STATES[stateForTile(w)]);
      for(const group of Object.values(report))for(const [k,v] of Object.entries(group)){mismatches[k]=(mismatches[k]??0)+v.mismatches+v.invalid;checked[k]=(checked[k]??0)+v.checked;}
    }
    for(let y=0;y<N;y++)for(let z=0;z<N;z++)for(let x=0;x<N;x++){
      const s=state(x,y,z),dir=s.dir,[dx,,dz]=FACE[dir];
      if(s.role==='cloister'&&s.faces.slice(0,4).includes(0)&&s.axis!==null)count('vaultedCloisters');
      if(s.role==='loggia_lo'&&state(x,y+1,z)?.role==='loggia_hi')count('twoStoreyFacades');
      for(const f of s.faces.slice(0,4))if(f===0||f>=27&&f<=30)count('facade'+f);
      if(s.section==='nave_lo'&&!s.terminal){let complete=true,bays=1;
        for(const sign of [-1,1]){let n=1,q;while((q=state(x+sign*n*dx,y,z+sign*n*dz))?.section==='nave_lo'&&!q.terminal)n++;
          bays+=n;complete&&=q?.terminal===true&&state(x+sign*n*dx,y+1,z+sign*n*dz)?.terminal===true;}
        if(complete){count('naveBaysBetweenTallPortals');if(bays>=4)count('fourBayNave');}
      }
      if(s.section==='cistern_lo'&&state(x,y+1,z)?.uncapped&&state(x,y+2,z)?.section==='cistern_oculus'){count('vaultsWithOculus');if(s.pier)count('keyedPierOculi');}
      if(s.section==='atrium_lo'){let n=1;while(state(x,y+n,z)?.section==='atrium_mid')n++;const cap=state(x,y+n,z);if(cap){assert.equal(cap.section,'atrium_hi');assert.ok(n+1>=2&&n+1<=5);heights[n+1]++;}}
      if(s.flight===1){const next=state(x+dx,y,z+dz),head=state(x+dx,y+1,z+dz),over=state(x,y+1,z),foot=state(x-dx,y,z-dz),exit=state(x+2*dx,y+1,z+2*dz);
        if(next&&head&&over&&foot&&exit){assert.deepEqual([next.flight,over.flight,head.flight],[2,3,4]);assert.ok((foot.loadFoot||foot.bridgeLanding)&&(exit.loadFoot||exit.bridgeLanding));if(foot.bridgeLanding||exit.bridgeLanding)count('bridgesJoinedToStairs');assert.ok(walkJoin(s,next,dir)&&walkJoin(next,head,4)&&walkJoin(head,exit,dir)&&walkJoin(s,foot,OPPOSITE[dir]));count(s.outdoor?'anchoredOutdoorFlights':'indoorFlights');}}
      // Autocorrelation of the solved *material*, not a hash of the unrelated
      // micro-decoration bits. Survey all three signed axes over the same cube.
      for(let d=0;d<3;d++)for(let lag=5;lag<=10;lag++){const q=state(x+(d===0?lag:0),y+(d===1?lag:0),z+(d===2?lag:0));if(!q)continue;const pair=phases[d][lag-5];pair[0]+=Number(q.volume===s.volume);pair[1]++;}
    }
    // Spawn is selected on existing geometry; the origin district itself is
    // allowed to be completely air. Check its actual dry connected component.
    const home=generate({seed,cx:0,cy:0,cz:0,detail:true,home:true}),p=home.spawn;
    const x0=16+8*home.cx+cellAt(p.x),y0=16+8*home.cy+cellAt(p.y+.001),z0=16+8*home.cz+cellAt(p.z),start=state(x0,y0,z0);
    assert.ok(start?.floorMask&&!start.wetMask&&!start.flight,`${seed}: unsupported spawn`);
    const seen=new Uint8Array(V),queue=[at(x0,y0,z0)],levels=new Set();seen[queue[0]]=1;
    for(let i=0;i<queue.length;i++){const n=queue[i],x=n%N,y=Math.floor(n/plane),z=Math.floor(n/N)%N,s=STATES[field[n]];levels.add(y);
      for(let d=0;d<6;d++){const [dx,dy,dz]=FACE[d],X=x+dx,Y=y+dy,Z=z+dz,q=state(X,Y,Z),j=at(X,Y,Z);if(q&&!seen[j]&&fits(s.id,q.id,d)&&walkJoin(s,q,d)){seen[j]=1;queue.push(j);}}
    }routes.push([seed,queue.length,levels.size]);assert.ok(queue.length>1,JSON.stringify(routes.at(-1)));
    // Cold regeneration after another seed evicted the entire world cache.
    const original=pages.get(coord(-2,1,-1));generateDistrict('reset-seed',1,0,0,{home:false});assert.deepEqual(generateDistrict(seed,-2,1,-1,{home:false}).tiles,original.tiles);
  }
  assert.equal(totalRestarts,0);assert.ok(Object.values(mismatches).every(v=>v===0),JSON.stringify(mismatches));
  for(const k of ['bridgeAnchors','stairPairs','tallPairs','bearing','roofSeats','banks','ledgeGuards'])assert.ok(checked[k]>0,k);
  for(const k of ['vaultedCloisters','naveBaysBetweenTallPortals','vaultsWithOculus','keyedPierOculi','anchoredOutdoorFlights','indoorFlights','twoStoreyFacades','fourBayNave','bridgesJoinedToStairs'])assert.ok(counts[k]>0,k);
  assert.ok(heights.slice(2).every(n=>n>0));
  assert.ok(counts.facade27>counts.facade0&&counts.facade28>counts.facade0,'continuous exterior cannot revert to one window per bay');
  const autocorrelation=phases.map(axis=>axis.map(([same,total])=>Number((same/total).toFixed(5))));
  const peak7=autocorrelation.map(r=>r[2]-(r[1]+r[3])/2);assert.ok(peak7.every(p=>p<.02),JSON.stringify(autocorrelation));
  times.sort((a,b)=>a-b);t.diagnostic(JSON.stringify({seeds:SEEDS.length,chunks:times.length,cells:times.length*512,checked,mismatches,roles,counts,atriumHeights:heights.slice(2),autocorrelation,peak7,totalBacktracks,totalRestarts,routes,p50_ms:times[Math.floor(times.length*.5)],p95_ms:times[Math.floor(times.length*.95)]}));
});

test('macro is four bounded continuous fields, finite stepped roof grades and a downward hydro bias',()=>{
  const grades=new Set();let wetBelow=0,wetAbove=0,steps=0;
  for(const seed of SEEDS){const field=macroField(seedWord(seed));for(let x=-16;x<16;x+=2)for(let z=-16;z<16;z+=2){
    const f=field.styleField(x,1,z),g=field.styleField(x+.001,1,z);assert.equal(f.length,4);assert.ok(f.every((v,k)=>v>=0&&v<=1&&Math.abs(v-g[k])<.001));
    assert.equal(field.volumeAt(x,20,z),0);assert.notEqual(field.volumeAt(x,-20,z),0);
    let h=19;while(field.volumeAt(x,h,z)===0)h--;grades.add(h);
    let j=19;while(field.volumeAt(x+1,j,z)===0)j--;if(Math.abs(h-j)>=2)steps++;
    wetAbove+=field.styleField(x,16,z)[2];wetBelow+=field.styleField(x,-16,z)[2];
  }}assert.ok(grades.size>=10&&steps>0);assert.ok(wetBelow>wetAbove*1.35);
});

test('default entry streams district (0,0,-2) with a deterministic, compatible seam on every side',async()=>{
  // Without ?seed= the live worker gets the string '0'. The title can render
  // normally before the extended stream requests this negative-Z page.
  const job={seed:'0',cx:0,cy:0,cz:-2,detail:true};
  const center=generate(job);
  assert.equal(center.tiles.length,512);
  assert.ok(center.tiles.some(Boolean),'a failed solve must not be published as an empty district');
  generateDistrict('evict-before-default-replay',0,0,0,{home:false});
  const pages=new Map();
  for(const [dx,dy,dz] of FACE){
    const p=generate({...job,cx:job.cx+dx,cy:job.cy+dy,cz:job.cz+dz});
    pages.set(coord(p.cx,p.cz,p.cy),p);
  }
  const replay=await generateCooperatively({...job,detail:false});
  assert.deepEqual(replay.tiles,center.tiles,'request order, LOD and Worker fallback must not change the solution');
  const decode=w=>STATES[stateForTile(w)];
  const audit=auditCorners(Array.from(center.tiles,decode),neighborPages(pages,job.cx,job.cy,job.cz,coord),decode);
  for(const group of Object.values(audit))for(const [kind,tally] of Object.entries(group)){
    assert.equal(tally.invalid,0,kind); assert.equal(tally.mismatches,0,kind);
  }
  assert.equal(audit.boundary.faces.checked,6*8*8);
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
