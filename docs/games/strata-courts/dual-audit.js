import {SIZE,cellIndex,FACE,OPPOSITE} from './world-native-grid.js';
import {faceFits} from './world-native-rules.js';
export const neighborPages=(chunks,cx,cy,cz,key)=>{const a=[];for(let y=-1;y<2;y++)for(let z=-1;z<2;z++)for(let x=-1;x<2;x++)a.push(chunks.get(key(cx+x,cz+z,cy+y))?.tiles);return a;};
const tally=()=>({checked:0,mismatches:0,invalid:0,unverified:0});
const group=()=>({faces:tally(),stairPairs:tally(),tallPairs:tally(),gravity:tally(),facadeJoints:tally()});
export function auditCorners(states,halo,stateOf){const local=group(),boundary=group();
  for(let y=0;y<SIZE;y++)for(let z=0;z<SIZE;z++)for(let x=0;x<SIZE;x++)for(let d=0;d<6;d++){
    const [dx,dy,dz]=FACE[d],X=x+dx,Y=y+dy,Z=z+dz,cx=X>>3,cy=Y>>3,cz=Z>>3,cross=!!(cx||cy||cz);if(!cross&&[0,3,5].includes(d))continue;
    const a=states[cellIndex(x,y,z)],f=a?.faces[d],g=cross?boundary:local,t=[g.faces];
    const j=cellIndex(X&7,Y&7,Z&7),page=cross?halo[cx+1+3*(cz+1+3*(cy+1))]:null;
    const b=cross?(page?stateOf(page[j]):null):states[j],back=b?.faces[OPPOSITE[d]];
    if(f>=32||back>=32)t.push(g.tallPairs);else if(f>=10||back>=10)t.push(g.stairPairs);if(f===0||back===0||f===8||back===8)t.push(g.facadeJoints);if(d>=4)t.push(g.gravity);
    for(const k of t){if(cross&&!page){k.unverified++;continue;}if(!a||!b){k.invalid++;continue;}k.checked++;
      if(k===g.gravity?(d===4?a.volume===0&&b.volume!==0:b.volume===0&&a.volume!==0):!faceFits(f,back,d))k.mismatches++;}
  }return {local,boundary};
}
