// Survey real solved architecture for reference comparisons. No ray fixtures,
// no hand-placed structures, no seed-specific coordinates, no changes to tiles.
import { generate } from '../../../public/games/strata-courts/district-native-job.js';
import { TILE, SIZE, FACE, tileId, cellBase } from '../../../public/games/strata-courts/world-native-grid.js';
import { decodeTile } from '../../../public/games/strata-courts/world-native-codec.js';
import { NativeLand, EYE } from '../../../public/games/strata-courts/spatial-native.js';
import { KIT_MODULES, KIT_DECK, NAVE_COFFER, NAVE_PORTAL, STAIR_FOOT_IN } from '../../../public/games/strata-courts/kit-catalog.js';
import { SHAPE } from '../../../public/games/strata-courts/sdf-kit.js';

const seed=process.argv[2]??'sun-court', other=process.argv[3]??'cistern';
const modes=['lit','geometry','normals','direct','indirect','raw-gi','radiance-cache','variance'];
const scenarios=[{name:'spawn',seed,modes,inspect:true},{name:'second-spawn',seed:other,modes,inspect:true}];
const best=new Map();
function survey(seed){
  const home=generate({seed,cx:0,cy:0,cz:0,home:true,detail:true});
  const land=new NativeLand(),places=[];
  for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++)for(let x=-1;x<=1;x++){
    const near=generate({seed,cx:home.cx+x,cy:home.cy+y,cz:home.cz+z,detail:true});land.install(near);
    for(let i=0;i<512;i++)if(near.tiles[i]){
      const gx=SIZE*near.cx+(i&7),gy=SIZE*near.cy+(i>>6),gz=SIZE*near.cz+(i>>3&7);
      places.push({c:decodeTile(near.tiles[i],gx,gy,gz),g:[gx,gy,gz]});
    }
  }
  const assetAt=(x,y,z)=>KIT_MODULES[tileId(land.word(x,y,z,false))];
  const hit=(p,yaw,pitch,r=40,optical=true)=>land.raycast(...p,-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch),r,true,false,optical);
  function record(name,position,yaw,pitch,g,score){
    if(!best.has(name)||best.get(name).score<score)best.set(name,{score,scene:{name,seed,position,yaw,pitch,cell:g,modes,inspect:true}});
  }
  // The lens must see the relevant architecture, not just stand inside a cell
  // with the right name and look out of it. A few diagnostic rays suffice for
  // ranking: production captures still use the real renderer and G-buffer.
  for(const {c,g} of places){
    const pool=c.section==='cistern_lo',nave=c.section==='nave_lo',court=c.section==='atrium_lo'||c.section==='bridge'||c.airMask&&c.floorMask&&!c.wetMask,
      platform=c.section==='platform'&&!c.outdoor;
    if(!pool&&!nave&&!court&&!platform||c.flight)continue;
    const [gx,gy,gz]=g, x=gx*TILE+.1,z=gz*TILE-.08;
    const floor=land.floor(x,z,cellBase(gy)+KIT_DECK+.12,0,cellBase(gy)-.1);
    if(floor===undefined||!land.clear(x,floor+.001,z))continue;
    const pos=[x,floor+EYE,z];
    // An optically sealed hall is valid architecture, but not a reference
    // photograph of a sunlit pool. Check actual sky paths at visible points.
    const lightAt=p=>{
      let sky=0;for(const dir of [[0,1,0],[-.42,.78,.46],[.45,1,.28],[-.32,1,-.38]]){
        const h=land.raycast(...p,...dir,28,true);if (!h)sky++;else if(h.unknown && h.distance>10)sky+=.5;
      }return sky;
    };
    let oculus=0;
    if(pool)for(let k=-2;k<=2;k++)for(let j=-2;j<=2;j++) {
      if(assetAt(gx+j,gy+2,gz+k)?.section==='cistern_oculus')oculus=Math.max(oculus,1/(1+.3*Math.hypot(j,k)));
    }
    const dirs=nave?c.faces.slice(0,4).flatMap((f,d)=>f===NAVE_COFFER||f===NAVE_PORTAL?[d]:[]):platform?
      c.faces.slice(0,4).flatMap((f,d)=>f===STAIR_FOOT_IN?[d]:[]):[0,1,2,3];
    for(const d of dirs){
      const pitch=platform?.16:nave?.15:pool?.10:-.10, yaw=-d*Math.PI/2+(court?.27:.055);
      const middle=hit(pos,yaw,pitch);if((middle?.distance??40)<5)continue;
      const [dx,,dz]=FACE[d];let span=0;
      if(nave)while(span<9&&assetAt(gx+dx*span,gy,gz+dz*span)?.section==='nave_lo')span++;
      if(nave&&span<2)continue;
      let pillars=0,steps=0,bridges=0,vault=0,coffer=0,water=0,frame=0,unknown=0;
      const levels=new Set(),depths=[];
      for(const az of [-.61,-.35,0,.35,.61])for(const alt of [-.38,-.16,.0,.22,.46]){
        const h=hit(pos,yaw+az,pitch+alt);if(!h||h.unknown){unknown++;continue;}
        const a=KIT_MODULES[tileId(h.word)];depths.push(h.distance);levels.add(h.gy);
        pillars+=Number(h.kind===SHAPE.MONOLITH_PIER);steps+=Number(h.kind===SHAPE.STAIR_GENTLE);
        bridges+=Number(a.section==='bridge');vault+=Number(h.kind===SHAPE.GROIN_VAULT || h.kind===SHAPE.OCULUS_VAULT);
        coffer+=Number(h.kind===SHAPE.COFFERED_SLAB);water+=Number(h.kind===SHAPE.WATER);
        frame+=Number(h.distance<5 && (Math.abs(az)>.3||alt>.4));
      }
      if(depths.length<6)continue;
      const perspective=.25*Math.min(30,middle?.distance??40)+.2*(Math.max(...depths)-Math.min(...depths))+.18*frame-.28*unknown;
      const t=Math.max(.02,Math.min(11,(middle?.distance??40)-.05));
      const forward=[-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)];
      const daylight=lightAt(pos)+lightAt(pos.map((v,k)=>v+forward[k]*t));
      const litFocus=7*daylight;
      if(nave)record('nave',pos,yaw,pitch,g,span*6+coffer*1.1+perspective+litFocus);
      if(pool)record('pool',pos,yaw,pitch,g,Math.min(water,7)*1.3+Math.min(pillars,4)*2+Math.min(vault,6)*1.2+perspective+18*oculus+litFocus);
      if(court)record('court',pos,yaw,pitch,g,2*levels.size+1.5*Math.min(steps,4)+2.5*Math.min(bridges,3)-.45*unknown+perspective);
      if(platform&&steps)record('stairs',pos,yaw,pitch,g,steps*2.7+perspective+litFocus);
    }
  }
}
for(const key of new Set([seed,other]))survey(key);
for(const key of ['pool','court','nave','stairs']){
  if(!best.has(key))throw Error(`No surveyed ${key} in the two neighbourhoods; try additional seeds`);
  scenarios.push(best.get(key).scene);
}
process.stdout.write(JSON.stringify({schemaVersion:1,scenarios},null,2)+'\n');
