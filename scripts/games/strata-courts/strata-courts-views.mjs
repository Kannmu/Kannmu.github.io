// Generate fixed diagnostic cameras from metric court landmarks in signed districts.
import { surveyCourt } from '../../../public/games/strata-courts/court-world.js';
import { EYE } from '../../../public/games/strata-courts/spatial-native.js';
const seeds=process.argv.slice(2);
if(!seeds.length)seeds.push('sun-court','cistern');
const modes=['lit','geometry','normals','direct','indirect'];
const scenarios=seeds.map((seed,i)=>({name:`arrival-${i+1}`,seed,modes,inspect:true}));
const families=new Set();
let branch=false;
for(const seed of seeds)for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){
  const court=surveyCourt(seed,i,j);
  if(!branch&&court.sideFlights.length){
    record('crypt-return',...court.sideFlights[0]);branch=true;
  }
  if(families.has(court.family))continue;
  families.add(court.family);
  function record(name,stand,target){
    const position=stand.slice();position[1]+=EYE;
    const [dx,dy,dz]=target.map((x,k)=>x-position[k]);
    scenarios.push({name,seed,position,yaw:Math.atan2(-dx,-dz),pitch:Math.atan2(dy,Math.hypot(dx,dz)),modes,inspect:true});
  }
  record(court.family,court.entrance,court.pool??court.altar);
  if(court.family==='atrium'){
    record('daylight-stair',court.descent[1],court.descent[0]);
    record('undercroft',court.lower[0],court.cistern);
    record('under-bridge',court.lower[1],court.cistern);
    record('arcade-return',court.vista,court.entrance);
    record('procession',court.belvedere[1],court.processional[1]);
    if(court.lantern)record('lantern',court.head,court.lantern);
    record('roofscape',court.terrace,court.gallery);
  }
  if(court.family==='terrace')record('stair-light',...court.flights[1]);
  if(court.family==='nave')record('water-axis',court.bank,court.altar);
}
if(families.size<4)throw Error('Survey did not encounter all hydraulic sections');
console.log(JSON.stringify({schemaVersion:1,scenarios},null,2));
