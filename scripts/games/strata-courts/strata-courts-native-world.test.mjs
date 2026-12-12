import assert from 'node:assert/strict';
import test from 'node:test';
import {generateDistrict} from '../../../public/games/strata-courts/world-native.js';
import {NativeStream} from '../../../public/games/strata-courts/stream-native.js';
import {bandAt,coord} from '../../../public/games/strata-courts/world-native-grid.js';
import {surveyCourt} from '../../../public/games/strata-courts/court-world.js';
import {NativeLand,NativeExplorer,EYE} from '../../../public/games/strata-courts/spatial-native.js';
import {generate,generateCooperatively} from '../../../public/games/strata-courts/district-native-job.js';
const seeds=['0','sun-court','cistern','night','birth-2','水庭',...Array.from({length:16},(_,i)=>'survey-'+i)];

test('metric courts have walkable dry arrivals, bounded packets, long spans and seeded proportions',()=>{
  const scales=new Set(),kinds=new Set();
  for(const seed of seeds){
    const home=generate({seed,cx:0,cy:0,cz:0,detail:true,home:true});const p=home.spawn,land=new NativeLand();land.install(home);
    const x=32*home.cx+p.x,z=32*home.cz+p.z;
    assert.ok(Math.abs(land.floor(x,z,p.y+.15)-p.y)<.0002,seed);assert.ok(land.clear(x,p.y+.001,z),seed);
    assert.equal(land.waterSurface(x,p.y,z),undefined);
    for(let cy=-1;cy<=1;cy++)for(let cz=-2;cz<=2;cz++)for(let cx=-2;cx<=2;cx++){
      const c=generateDistrict(seed,cx,cz,cy);assert.ok(c.rows.length/8<=4096);assert.equal(c.heads.length,2048);
      for(let op=0;op<c.rows.length;op+=8){kinds.add(c.rows[op+3]);if(c.rows[op+4]>4)scales.add(c.rows[op+4].toFixed(2));}
      if(cy===1)for(let h=0;h<512;h++)if(c.heads[h*4+1])assert.ok(h<128,`unexpected high masonry, ${seed}`);
    }
  }
  assert.ok(scales.size>300);for(const k of [1,2,7,8,11,19,20,21])assert.ok(kinds.has(k));
});

test('both sides of a stream seam index the complete solids that actually cross it',()=>{
  // A ring's bounding square may cross the page entirely inside the hole.
  // Intersect the seam itself in both directions, not that bounding square.
  let cross=0,rings=0;
  for(const seed of ['cistern','sun-court'])for(const axis of [0,2]){
    const a=generateDistrict(seed,0,0,0),b=generateDistrict(seed,+(axis===0),+(axis===2),0);
    const stride=axis===0?1:8;
    for(const sign of [-1,1]){
      const [src,dst]=sign>0?[a,b]:[b,a];
      for(let n=0;n<512;n++){
        if(((n/stride)&7)!==(sign>0?7:0))continue;
        const h=n*4,g=(n-7*stride*sign)*4;
        for(let j=src.heads[h];j<src.heads[h]+src.heads[h+1];j++){
          const row=src.rows.slice(j*8,j*8+8),kind=row[3],face=sign>0?4:0;
          const d=Math.abs(row[axis]-face),r=row[4+axis];
          if(d>=r-.0001)continue;
          const ring=kind===19||kind===20||kind===21||kind===7&&row[7]>0;
          if(ring){
            const tangent=Math.abs(row[2-axis]-2);
            if(kind!==20&&Math.hypot(d,Math.max(0,tangent-2))>r)continue;
            if(kind!==7&&Math.hypot(d,tangent+2)<row[7])continue;
            rings++;
          }
          row[axis]-=4*sign;
          let found=false;
          for(let k=dst.heads[g];k<dst.heads[g]+dst.heads[g+1];k++){
            if(row.every((v,i)=>Math.abs(v-dst.rows[8*k+i])<.00002)){found=true;break;}
          }
          assert.ok(found,`missing ${seed} axis ${axis} sign ${sign} solid ${row}`);cross++;
        }
      }
    }
  }
  assert.ok(cross>100&&rings>12);
});

test('signed remote pages and cooperative replay preserve the same metric rows',async()=>{
  for(const cx of [-787,0,2**32+1]){
    const job={seed:'replay',cx,cy:0,cz:-2,detail:true};const local=generate(job),other=await generateCooperatively(job);
    assert.deepEqual(local.rows,other.rows);assert.deepEqual(local.heads,other.heads);
  }assert.throws(()=>generateDistrict('x',Infinity,1,0),RangeError);
});

test('walk up five consecutive metric flights with the production capsule',async()=>{
  for(const seed of ['sun-court','cistern']){
    const court=surveyCourt(seed,0,0),land=new NativeLand();
    for(let cy=-1;cy<=0;cy++)for(let cx=-1;cx<=2;cx++)for(let cz=-1;cz<=2;cz++)
      land.install({...generateDistrict(seed,cx,cz,cy),detail:true});
    const [x,y,z]=court.flights[0][0],player=new NativeExplorer(land,{x,y:y+EYE,z,yaw:0,pitch:0});
    for(const flight of court.flights)for(const [tx,ty,tz] of flight){
      const dx=tx-player.x,dz=tz-player.z,n=Math.ceil(Math.hypot(dx,dz)/.1);
      for(let i=0;i<n;i++)player.walk(dx/n,dz/n);
      assert.ok(Math.hypot(player.x-tx,player.footY-ty,player.z-tz)<.05,`${seed} destination ${[tx,ty,tz]}, actual ${[player.x,player.footY,player.z]}`);
    }
  }
});

test('bridge portals admit a standing capsule on the deck and along both landings',async()=>{
  for(const seed of seeds){
    const court=surveyCourt(seed,0,0),[[x,y,z],[X,,Z]]=court.bridge,land=new NativeLand();
    for(let cx=-1;cx<=2;cx++)for(let cz=-1;cz<=2;cz++)land.install({...generateDistrict(seed,cx,cz),detail:true});
    for(let k=0;k<=96;k++){
      const u=x+(X-x)*k/96,v=z+(Z-z)*k/96;
      assert.ok(land.clear(u,y+.001,v),`${seed} ${court.family} obstructed at ${[u,y,v]}`);
      assert.ok(Math.abs(land.floor(u,v,y+.04)-y)<.001,`${seed} missing deck at ${[u,y,v]}`);
    }
  }
});

// Exercise actual signed pages, not an abstract list of neighbouring rooms.
test('a district walk crosses shared sills, climbs out of the crypt and finds both roof and open sky',()=>{
  const seed='sun-court',land=new NativeLand(),families=new Set();let stairs=0;
  function load(p){for(let y=-1;y<=0;y++)for(let z=bandAt(p[2]-.5);z<=bandAt(p[2]+.5);z++)for(let x=bandAt(p[0]-.5);x<=bandAt(p[0]+.5);x++){
    const key=y?`${x},${z},${y}`:`${x},${z}`;if(!land.chunks.has(key))land.install({...generateDistrict(seed,x,z,y),detail:true});
  }}
  function traverse(a,b){
    const n=Math.ceil(Math.hypot(a[0]-b[0],a[2]-b[2])/.14);
    const player=new NativeExplorer(land,{x:a[0],y:a[1]+EYE,z:a[2],yaw:0,pitch:0});
    for(let k=0;k<n;k++){
      load(a.map((v,j)=>v+(b[j]-v)*(k+1)/n));player.walk((b[0]-a[0])/n,(b[2]-a[2])/n);
    }
    assert.ok(Math.hypot(player.x-b[0],player.footY-b[1],player.z-b[2])<.05,`blocked: ${a} to ${b}`);
  }
  for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++){
    const c=surveyCourt(seed,i,j);families.add(c.family);
    for(const [a,b] of c.thresholds){load(a);traverse(a,b);}
    for(const route of [c.bridge,c.lower,c.belvedere,c.processional,c.turn,c.ring,...c.sideFlights]){
      if(!route)continue;
      load(route[0]);traverse(...route);
    }
    if(!c.descent)continue;
    const [rim,foot]=c.descent;load(foot);traverse(foot,rim);stairs++;
    const [x,y,z]=c.entrance;load(c.entrance);assert.ok(land.raycast(x,y+EYE,z,0,1,0,25),'vestibule is enclosed');
    const [u,v,w]=c.lightwell;load(c.lightwell);assert.equal(land.raycast(u,v+.12,w,0,1,0,28),undefined,'unbroken light shaft');
    assert.equal(c.pool,null);const [px,py,pz]=c.cistern;load(c.cistern);
    assert.ok(land.waterSurface(px,py,pz)>py,'true submerged bed');
  }
  assert.deepEqual(families,new Set(['atrium','rotunda','nave','terrace']));assert.ok(stairs>=8);
});

// Two adjacent catchment edges are at most six parcels apart. Eleven
// consecutive indices always contain a complete catchment, even off origin.
test('every surveyed watershed mixes dry halls, water naves, rotundas and stepped courts',()=>{
  for(const seed of [0,'霜','salt','crown','lantern','cistern']){
    const all=new Set(),roofs=new Set(),sills=new Set(),turns=new Set();
    for(let i=-7;i<=3;i++)for(let j=41;j<=51;j++){
      const c=surveyCourt(seed,i,j);all.add(c.family);
      const station=c.roofs.map(p=>Math.round(100*p[1]));
      assert.ok(station.length>=2&&Math.max(...station)<3000);
      roofs.add(station.join(':'));sills.add(c.flights[4][1][1].toFixed(3));
      if(c.turn)turns.add(Math.sign(c.turn[1][1]-c.processional[1][1]));
      assert.ok(c.flights.every(([a,b])=>b[1]-a[1]>3));
    }
    assert.deepEqual(all,new Set(['atrium','rotunda','nave','terrace']));
    assert.ok(roofs.size>115&&sills.size>95,'vary the actual section, not the material');
    assert.ok(turns.size,`no turning stair in ${seed}`);
  }
});

test('an oversized barrel continues through the 30 m page seam; both sides hit the same stone shell',()=>{
  const seed='lantern',[x,y,z]=surveyCourt(seed,221,495).naveCrown;
  assert.ok(y>31,'the entire rib at the apex must be in the upper band');
  const cx=bandAt(x),cz=bandAt(z),land=new NativeLand();
  for(const cy of [0,1])land.install(generate({seed,cx,cy,cz,detail:true}));
  const inner=land.raycast(x,26,z,0,1,0,12),outer=land.raycast(x,36,z,0,-1,0,12);
  assert.equal(inner.kind,25);assert.equal(outer.kind,inner.kind);
  assert.ok(Math.abs(36-outer.distance-y)<1e-5);
  assert.ok(Math.abs(10-outer.distance-inner.distance-.92)<1e-5);
  for(const mobile of [false,true])for(const extended of [false,true]){
    const stream=new NativeStream({seed},land,{},()=>{},assert.fail,mobile);
    stream.focus(x,z,{y:0,eyeY:EYE,extended});
    assert.ok(stream.wanted.has(coord(cx,cz,1)),`missing roof: mobile ${mobile}, extended ${extended}`);
  }
});

// These landings sit below the deepest part of the basins, not below
// their rims. Walk both ways with the same player; no height resets.
test('the crypt returns have standing room under the pool bed in both directions',()=>{
  for(const [seed,i,j] of [['terrace',-5,0],['terrace',5,-3],['night',5,-1],['3',5,-1]]){
    const c=surveyCourt(seed,i,j),land=new NativeLand();
    assert.ok(c.sideFlights.length>0);
    for(const [a,b] of c.sideFlights){
      for(let cx=bandAt(Math.min(a[0],b[0])-.5);cx<=bandAt(Math.max(a[0],b[0])+.5);cx++)
        for(let cz=bandAt(Math.min(a[2],b[2])-.5);cz<=bandAt(Math.max(a[2],b[2])+.5);cz++)
          for(const cy of [-1,0])land.install(generate({seed,cx,cy,cz,detail:true}));
      const player=new NativeExplorer(land,{x:a[0],y:a[1]+EYE,z:a[2],yaw:0,pitch:0});
      for(const [x,y,z] of [b,a]){
        const dx=x-player.x,dz=z-player.z,n=Math.ceil(Math.hypot(dx,dz)/.1);
        for(let k=0;k<n;k++)player.walk(dx/n,dz/n);
        assert.ok(Math.hypot(player.x-x,player.footY-y,player.z-z)<.04,`${seed} ${i},${j}: ${[x,y,z]}`);
        assert.ok(land.clear(x,y+.001,z));
      }
    }
  }
});

test('a continuous walk from a dry vaulted interior to the deep pool crosses daylight and two storeys',()=>{
  const seed='sun-court',c=surveyCourt(seed,0,0),land=new NativeLand();
  for(let cx=-1;cx<=1;cx++)for(let cz=-1;cz<=1;cz++)for(const cy of [-1,0])
    land.install(generate({seed,cx,cy,cz,detail:true}));
  const [x,y,z]=c.entrance,[rim,foot]=c.descent;
  const player=new NativeExplorer(land,{x,y:y+EYE,z,yaw:0,pitch:0});
  const route=[[x,0,14.8],[rim[0],0,14.8],rim,foot,[foot[0],foot[1],-16.42],
    [7.5,foot[1],-16.42],[7.5,foot[1],-2.96],c.lower[1],c.cistern];
  for(const [tx,ty,tz] of route){
    const dx=tx-player.x,dz=tz-player.z,n=Math.ceil(Math.hypot(dx,dz)/.08);
    for(let k=0;k<n;k++)player.walk(dx/n,dz/n);
    assert.ok(Math.hypot(player.x-tx,player.footY-ty,player.z-tz)<.06,`blocked before ${[tx,ty,tz]}`);
  }
  assert.ok(land.waterSurface(player.x,player.footY,player.z)>player.footY+.3);
});
