import assert from 'node:assert/strict';
import test from 'node:test';
import {generateDistrict,generateDistrictSteps,stateForTile} from '../../../docs/games/strata-courts/world-native.js';
import {STATES,fits,hasBit,SAFE_SKELETON,LIGHT_CHANNEL,terminalHead,lightPivot,lightMouth} from '../../../docs/games/strata-courts/world-native-rules.js';
import {FACE,OPPOSITE,cellAt,cellIndex,coord} from '../../../docs/games/strata-courts/world-native-grid.js';
import {summarizeDistrict} from '../../../docs/games/strata-courts/world-native-summary.js';
import {walkJoin} from '../../../docs/games/strata-courts/walk-graph.js';
import {seedWord} from '../../../docs/games/strata-courts/world-native-hash.js';
import {NativeLand} from '../../../docs/games/strata-courts/spatial-native.js';
import {macroField,FOUNDATION,ROOF} from '../../../docs/games/strata-courts/world-native-macro.js';
import {generate,generateCooperatively} from '../../../docs/games/strata-courts/district-native-job.js';
import {auditCorners,neighborPages,waterFootprint,waterJoin} from '../../../docs/games/strata-courts/dual-audit.js';

const HISTORIC=['sun-court','cistern','night','birth-0','birth-1','birth-2','water','dawn','arch','basalt','steps'];
// Fixed xorshift32 stream chosen before surveying. Keep the emitted seed names
// in the diagnostic so a single unusual district can be replayed independently.
let rng=0x5ca7a202;
const RANDOM=Array.from({length:20},()=>{rng^=rng<<13;rng^=rng>>>17;rng^=rng<<5;return `survey-${(rng>>>0).toString(16).padStart(8,'0')}`;});
const SEEDS=[...HISTORIC,...RANDOM];
const N=40,plane=N*N,V=N**3,at=(x,y,z)=>x+N*z+plane*y;
const inCube=(x,y,z)=>x>=0&&y>=0&&z>=0&&x<N&&y<N&&z<N;

const distStats=a=>{a.sort((x,y)=>x-y);return {n:a.length,min:a[0],p50:a[a.length>>1],p95:a[Math.floor(a.length*.95)],max:a.at(-1)};};
function surveyArchitecture(seed,state,record,pages){
  const land=new NativeLand();for(const p of pages.values())land.install({...p,detail:true});
  const clear=(x,y,z,dx,dy,dz)=>!land.raycast(x,y,z,dx,dy,dz,Math.hypot(dx,dy,dz),true);
  const macro=macroField(seedWord(seed)),visited=new Uint8Array(V),nodes=new Map();
  for(let z=0;z<N;z++)for(let x=0;x<N;x++){const site=macro.nodeAt(x-16,z-16);nodes.set(site.i+':'+site.j,site);
    for(let y=FOUNDATION+16;y<=ROOF+16;y++){
      const s=state(x,y,z),start=at(x,y,z),p=waterFootprint(s);assert.equal(Boolean(p),Boolean(s.wetMask));
      if(!p||visited[start])continue;let closed=true,box=[Infinity,Infinity,-Infinity,-Infinity];const todo=[[x,z]];visited[start]=1;
      for(let j=0;j<todo.length;j++){const [a,b]=todo[j],cur=state(a,y,b),w=waterFootprint(cur);
        box=[Math.min(box[0],a*4+w.x0),Math.min(box[1],b*4+w.z0),Math.max(box[2],a*4+w.x1),Math.max(box[3],b*4+w.z1)];
        for(let d=0;d<4;d++){const [dx,,dz]=FACE[d],X=a+dx,Z=b+dz,ne=state(X,y,Z),i=at(X,y,Z);if(!ne){closed=false;continue;}if(!visited[i]&&waterJoin(cur,ne,d)){visited[i]=1;todo.push([X,Z]);}}}
      if(closed){assert.ok(todo.length>1,`isolated ${seed}/${x}/${y}/${z}`);const span=Math.max(box[2]-box[0],box[3]-box[1]);assert.ok(span>=12&&span<=32,`${seed} wet span ${span}`);record.spans.push(span);}else record.croppedWater++;
    }}
  const sites=[...nodes.values()];for(const n of sites){const X=16+n.x,Z=16+n.z;if(X<6||Z<6||X>=N-6||Z>=N-6)continue;
    for(let y=FOUNDATION;y<=ROOF+1;y++)assert.equal(state(X,y+16,Z).section,'air',`${seed} blocked daylight axis ${X}/${y}/${Z}`);
    let wide=0;for(let y=ROOF;y>FOUNDATION;y--){let area=0;for(let b=-2;b<=2;b++)for(let a=-2;a<=2;a++){const s=state(X+a,y+16,Z+b);area+=Number(s.volume===0||s.volume===6);}if(area<4)break;wide++;}
    record.heights[wide]=(record.heights[wide]??0)+1;
    record.spacing.push(4*Math.sqrt(Math.min(...sites.filter(s=>s!==n).map(s=>(s.x-n.x)**2+(s.z-n.z)**2))));}
  // Independent three-dimensional route validation on the ACTUAL packed tiles.
  // Every interior bay takes a decreasing horizontal edge; each root must have
  // a clear vertical ray all the way above the roof, including at the base.
  for(let z=6;z<N-6;z++)for(let x=6;x<N-6;x++)for(let y=FOUNDATION;y<=ROOF;y++){
    const X=x-16,Z=z-16,s=state(x,y+16,z),d=macro.lightStep(X,y,Z);if(s.volume===1)continue;
    if(terminalHead(s)&&(macro.apertureAt(X,y,Z)&16)){
      // A leaf relays no other's light. Its unoccupied crown is coupled to an
      // open chamber below; a traversed tread is joined to a non-exempt keyed
      // physical platform. Neither an isolated cap nor an unanchored ramp can
      // turn this exception into a dark component.
      if(s.flight){const [u,,v]=FACE[s.dir],dist=s.flight%2===0?2:1,base=y-(s.flight>2?1:0),p=state(x-u*dist,base+16,z-v*dist);
        assert.ok(p&&(p.loadFoot||p.bridgeLanding)&&p.section==='platform'&&!terminalHead(p),`uncertified flight mouth ${seed}`);record.leafFlights++;
      }else{let base=y-1;while(base>FOUNDATION&&!state(x,base+16,z).floorMask)base--;const p=state(x,base+16,z);assert.ok(p.floorMask&&!terminalHead(p));
        const high=4*y-2+Math.min(.85,lightPivot(s)),low=4*base-2+lightPivot(p);assert.ok(clear(4*X,high,4*Z,0,low-high,0),'coupled head must really communicate with the chamber below');record.leafCrowns++;}
      continue;
    }
    if(d<0){const rise=(ROOF+1-y)*4;assert.ok(clear(4*X,4*y+.14,4*Z,0,rise,0),`blocked vertical ${seed}/${X}/${y}/${Z}`);record.verticalChannels++;continue;}
    const [dx,,dz]=FACE[d];let a=X,b=Z,k=0;for(let step;(step=macro.lightStep(a,y,b))>=0;){a+=FACE[step][0];b+=FACE[step][2];assert.ok(++k<32,'strictly decreasing power distance must terminate');}
    assert.ok(macro.clearAt(a,y,b));
    const q=state(x+dx,y+16,z+dz),mouth=lightMouth(s.faces[d]),pivot=lightPivot(s);assert.equal(mouth,lightMouth(q.faces[d^2]));
    const wy=4*y-2;assert.ok(clear(4*X,wy+pivot,4*Z,2*dx,mouth-pivot,2*dz)&&clear(4*X+2*dx,wy+mouth,4*Z+2*dz,2*dx,lightPivot(q)-mouth,2*dz),`blocked relay ${seed}/${X}/${y}/${Z}/${d}/${s.role}`);record.horizontalChannels++;
  }
  for(let z=7;z<N-7;z++)for(let x=7;x<N-7;x++)for(let y=FOUNDATION+16;y<=ROOF+16;y++){
    const s=state(x,y,z);if(!s.floorMask||s.wetMask)continue;const X=x-16,Y=y-16,Z=z-16,n=macro.nodeAt(X,Z);record.cover.push(4*Math.hypot(n.x-X,n.z-Z));
    if(Y>0||s.flight)continue;const eye=Y*4+.10;
    for(let d=0;d<4;d++){const [dx,,dz]=FACE[d];if(macro.volumeAt(X+dx,Y,Z+dz)!==0)continue;record.frontage++;
      if(s.faces[d]===27)record.blind++;else if(clear(X*4,eye,Z*4,dx*3.8,0,dz*3.8))record.openFront++;}
    if((3*x+7*z+5*y)%5)continue;
    const dx=4*(n.x-X),dz=4*(n.z-Z),dy=(ROOF+1)*4-eye;record.eyes++;
    if(clear(4*X,eye,4*Z,dx,0,dz))record.seeShaft++;
    if(clear(4*X,eye,4*Z,dx,dy,dz)||clear(4*X,eye,4*Z,0,dy,0))record.seeSky++;}
}

test('historic and random 5x5x5 worlds: no deadlocks, real assemblies, safe routes and no seven-cell lattice peak',t=>{
  const record={leafFlights:0,leafCrowns:0,verticalChannels:0,horizontalChannels:0,spans:[],spacing:[],cover:[],heights:{},croppedWater:0,frontage:0,blind:0,openFront:0,eyes:0,seeShaft:0,seeSky:0};
  const phases=Array.from({length:3},()=>Array.from({length:20},()=>[0,0]));
  const examples={},counts={},heights=Array(6).fill(0),roles={},mismatches={},checked={},times=[],routes=[];
  const count=k=>counts[k]=(counts[k]??0)+1;let totalBacktracks=0,totalRestarts=0,totalCompletions=0;
  for(const seed of SEEDS){
    const field=new Int16Array(V),pages=new Map();
    for(let cy=-2;cy<=2;cy++)for(let cz=-2;cz<=2;cz++)for(let cx=-2;cx<=2;cx++){
      const p=generateDistrict(seed,cx,cz,cy,{home:false,debug:true});assert.equal(p.tiles.byteLength,1024);times.push(p.generationTimings.total);
      assert.deepEqual(summarizeDistrict(p.tiles).indices,p.indices);pages.set(coord(cx,cz,cy),p);totalBacktracks+=p.solve.backtracks;totalRestarts+=p.solve.restarts;totalCompletions+=p.solve.completions;
      for(let i=0;i<512;i++){const id=stateForTile(p.tiles[i]),X=8*cx+(i&7),Y=8*cy+(i>>6),Z=8*cz+(i>>3&7),s=STATES[id];field[at(X+16,Y+16,Z+16)]=id;roles[s.section]=(roles[s.section]??0)+1;
        if(['dome','dome_oculus','arch_bridge_deck','wide_stair_1','cistern_pier_oculus'].includes(s.role)){count(s.role);examples[s.role]??={seed,cell:[X,Y,Z]};}
        if(Number((X&7)!==0)+Number((Y&7)!==0)+Number((Z&7)!==0)<=1)assert.ok(hasBit(SAFE_SKELETON,id),'no open coupling on a CW vertex or edge');
      }
    }
    const state=(x,y,z)=>inCube(x,y,z)?STATES[field[at(x,y,z)]]:null;
    surveyArchitecture(seed,state,record,pages);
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
      if(s.section==='atrium_lo'){let n=1;while(state(x,y+n,z)?.section==='atrium_mid')n++;const cap=state(x,y+n,z);if(cap){assert.ok(['atrium_hi','dome','dome_oculus'].includes(cap.section));assert.ok(n+1>=2&&n+1<=5);heights[n+1]++;}}
      if(s.flight===1){const next=state(x+dx,y,z+dz),head=state(x+dx,y+1,z+dz),over=state(x,y+1,z),foot=state(x-dx,y,z-dz),exit=state(x+2*dx,y+1,z+2*dz);
        if(next&&head&&over&&foot&&exit){assert.deepEqual([next.flight,over.flight,head.flight],[2,3,4]);assert.ok((foot.loadFoot||foot.bridgeLanding)&&(exit.loadFoot||exit.bridgeLanding));if(foot.bridgeLanding||exit.bridgeLanding)count('bridgesJoinedToStairs');assert.ok(walkJoin(s,next,dir)&&walkJoin(next,head,4)&&walkJoin(head,exit,dir)&&walkJoin(s,foot,OPPOSITE[dir]));count(s.outdoor?'anchoredOutdoorFlights':'indoorFlights');}}
      // Autocorrelation of the solved *material*, not a hash of the unrelated
      // micro-decoration bits. Survey all three signed axes over the same cube.
      if(y>=FOUNDATION+16&&y<=ROOF+16)for(let d=0;d<3;d++)for(let lag=1;lag<=20;lag++){const q=state(x+(d===0?lag:0),y+(d===1?lag:0),z+(d===2?lag:0));if(!q||d===1&&y+lag>ROOF+16)continue;const pair=phases[d][lag-1];pair[0]+=Number(q.volume===s.volume);pair[1]++;}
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
  const autocorrelation=phases.map(axis=>axis.map(([same,total])=>total?Number((same/total).toFixed(5)):null));
  const peak7=autocorrelation.map(r=>r[6]-(r[5]+r[7])/2);
  t.diagnostic(JSON.stringify({coupledTerminalFlights:record.leafFlights,coupledTerminalCrowns:record.leafCrowns,verifiedHorizontalRelays:record.horizontalChannels,verifiedShaftRays:record.verticalChannels,deepFrontages:record.frontage,blindFrontages:record.blind,physicalClearFrontages:record.openFront,deepEyes:record.eyes,seeNearestShaft:record.seeShaft,seeTrueSkyTwoRays:record.seeSky}));
  t.diagnostic(JSON.stringify({waterSpanMetres:distStats(record.spans),croppedWater:record.croppedWater,nodeSpacingMetres:distStats(record.spacing),nearestVerifiedWellMetres:distStats(record.cover),wideOpeningStoreys:record.heights}));
  t.diagnostic(JSON.stringify({counts,roles,examples,autocorrelation,peak7,mismatches,restarts:totalRestarts}));
  assert.ok(record.frontage>0&&record.openFront/record.frontage>.65&&record.seeShaft>0&&record.seeSky>0,'deep solved rooms must actually have open views, not just nearby macro labels');
  assert.ok(Object.entries(record.heights).every(([k,n])=>+k>=3&&+k<=7&&n>0));
  for(const role of ['wide_stair_1','dome','dome_oculus','arch_bridge_deck'])assert.ok(counts[role]>0,role);
  assert.ok(record.spans.length&&record.spacing[0]>=24&&record.spacing.at(-1)<=44&&record.cover.at(-1)<=28);
  assert.equal(totalRestarts,0);assert.ok(Object.values(mismatches).every(v=>v===0),JSON.stringify(mismatches));
  for(const k of ['bridgeAnchors','stairPairs','tallPairs','bearing','roofSeats','banks','ledgeGuards'])assert.ok(checked[k]>0,k);
  for(const k of ['vaultedCloisters','naveBaysBetweenTallPortals','vaultsWithOculus','keyedPierOculi','anchoredOutdoorFlights','indoorFlights','twoStoreyFacades','fourBayNave','bridgesJoinedToStairs'])assert.ok(counts[k]>0,k);
  assert.ok(heights.slice(2).every(n=>n>0));
  assert.ok(counts.facade27>counts.facade0&&counts.facade28>counts.facade0,'continuous exterior cannot revert to one window per bay');
  assert.ok(peak7.every(p=>p<.02),JSON.stringify(autocorrelation));
  times.sort((a,b)=>a-b);t.diagnostic(JSON.stringify({totalBacktracks,totalRestarts,p50_ms:times[Math.floor(times.length*.5)],p95_ms:times[Math.floor(times.length*.95)],completed:totalCompletions}));t.diagnostic(JSON.stringify({seeds:SEEDS.length,chunks:times.length,cells:times.length*512,checked,mismatches,roles,counts,atriumHeights:heights.slice(2),autocorrelation,peak7,totalBacktracks,totalRestarts,routes,p50_ms:times[Math.floor(times.length*.5)],p95_ms:times[Math.floor(times.length*.95)]}));
});

test('bounded continuous four-channel field carves supported re-entrant spaces, open sky shafts and contiguous wet floors',()=>{
  const depths=new Set();let wetBelow=0,wetAbove=0,undercrofts=0;
  for(const seed of SEEDS){const field=macroField(seedWord(seed));for(let x=-16;x<16;x+=2)for(let z=-16;z<16;z+=2){
    const f=field.styleField(x,1,z),g=field.styleField(x+.001,1,z);assert.equal(f.length,4);assert.ok(f.every((v,k)=>v>=0&&v<=1&&Math.abs(v-g[k])<.001));
    assert.equal(field.volumeAt(x,ROOF+1,z),0);assert.equal(field.volumeAt(x,FOUNDATION-1,z),1);const n=field.nodeAt(x,z);depths.add(n.depth);
    for(let y=FOUNDATION;y<=ROOF;y++){assert.equal(field.volumeAt(n.x,y,n.z),0);const v=field.volumeAt(x,y,z),below=field.volumeAt(x,y-1,z);if(v)assert.notEqual(below,0,'true air is not a bearing patch');if(v===6)undercrofts++;if(v===5)assert.ok(FACE.slice(0,4).some(([dx,,dz])=>field.volumeAt(x+dx,y,z+dz)===5));}
    wetAbove+=field.styleField(x,16,z)[2];wetBelow+=field.styleField(x,-16,z)[2];
  }}assert.deepEqual([...depths].sort(),[3,4,5,6,7]);assert.ok(undercrofts>0&&wetBelow>wetAbove*1.35);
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
