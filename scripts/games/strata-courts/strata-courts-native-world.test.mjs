import assert from 'node:assert/strict';
import test from 'node:test';
import {generateDistrict} from '../../../public/games/strata-courts/world-native.js';
import {NativeLand} from '../../../public/games/strata-courts/spatial-native.js';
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
      if(cy===1)assert.equal(c.rows.length,0);
    }
  }
  assert.ok(scales.size>300);for(const k of [1,2,7,8,11,19,20,21])assert.ok(kinds.has(k));
});

test('analytic objects crossing a page keep the same centre and cross section',()=>{
  const a=generateDistrict('cistern',0,0,0),b=generateDistrict('cistern',1,0,0);let cross=0;
  for(let n=7;n<512;n+=8){const h=n*4,g=(n-7)*4;for(let j=a.heads[h];j<a.heads[h]+a.heads[h+1];j++){
    const row=a.rows.slice(j*8,j*8+8);if(row[0]+row[4]<4.0001)continue;
    row[0]-=4;let found=false;for(let k=b.heads[g];k<b.heads[g]+b.heads[g+1];k++)if(row.every((v,i)=>Math.abs(v-b.rows[8*k+i])<.00002)){found=true;break;}
    assert.ok(found,`missing cross-page solid ${row}`);cross++;
  }}assert.ok(cross>20);
});

test('signed remote pages and cooperative replay preserve the same metric rows',async()=>{
  for(const cx of [-787,0,2**32+1]){
    const job={seed:'replay',cx,cy:0,cz:-2,detail:true};const local=generate(job),other=await generateCooperatively(job);
    assert.deepEqual(local.rows,other.rows);assert.deepEqual(local.heads,other.heads);
  }assert.throws(()=>generateDistrict('x',Infinity,1,0),RangeError);
});

test('walk up five consecutive metric flights with the production capsule',async()=>{
  const {surveyCourt}=await import('../../../public/games/strata-courts/court-world.js');
  const {NativeExplorer,EYE}=await import('../../../public/games/strata-courts/spatial-native.js');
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
  const {surveyCourt}=await import('../../../public/games/strata-courts/court-world.js');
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
