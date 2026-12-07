import {FACE,TILE,cellBase,cellAt,cellIndex} from './world-native-grid.js';
import {KIT_DECK} from './kit-catalog.js';
import {distance} from './sdf-kit.js';
import {walkGraph} from './walk-graph.js';
export {walkPorts} from './walk-graph.js';
// Score a short list of real sight lines. Exit at the first ungenerated cell:
// open space outside the home page is neither a hit nor a reason to fetch it.
function prospect(tiles,p){
  const dx=-Math.sin(p.yaw),dz=-Math.cos(p.yaw),dy=Math.tan(p.pitch),eye=p.y+1.65;
  for(let t=.08;t<56;){const x=p.x+dx*t,y=eye+dy*t,z=p.z+dz*t,i=cellAt(x),j=cellAt(y),k=cellAt(z);
    if((i|j|k)>>>3)return 0;const X=x-cellBase(i),Y=y-cellBase(j),Z=z-cellBase(k),w=tiles[cellIndex(i,j,k)];
    const gap=Math.min(distance(w,X,Y,Z),distance(w,X,Y,Z,1));if(gap<=.002)return t;
    const edge=(u,v)=>v>0?(4-u)/v:v<0?-u/v:Infinity;
    t+=Math.max(.002,Math.min(gap*.98,edge(X,dx)+.0001,edge(Y,dy)+.0001,edge(Z,dz)+.0001,2));
  }return 0;
}
export function selectSpawn(states,tiles){
  const {mask,arcs,labels,groups}=walkGraph(states);let largest=-1;const list=[];
  for(let n=0;n<mask.length;n++)if(mask[n]){
    const i=n>>1,s=states[i],group=groups[labels[n]].size;if(group<largest||s.wetMask||s.walkPorts&48)continue;
    for(let d=0;d<4;d++){
      let j=arcs[n*6+d],depth=0,score=0;if(j<0)continue;
      if(group>largest){largest=group;list.length=0;}
      for(;j>=0&&depth<8;j=arcs[j*6+d]){const next=states[j>>1];depth++;score+=1/depth+(next.wetMask||/stair|court|arcade/.test(next.role)?2/depth:0);}
      score+=(s.role==='corridor'||s.role?.startsWith('court_'))?.75:0;
      const [dx,,dz]=FACE[d],q=31-Math.clz32(mask[n]&-mask[n]),u=mask[n]===15?0:(q&1?1:-1),v=mask[n]===15?0:(q&2?1:-1);
      list.push({score,x:(i&7)*TILE+u+.55*dx,y:cellBase(i>>6)+KIT_DECK,z:(i>>3&7)*TILE+v+.55*dz,yaw:-d*Math.PI/2});
    }
  }list.sort((a,b)=>b.score-a.score);if(!list.length)return null;
  let best=list[0],value=-Infinity;
  if(tiles)for(const p of list.slice(0,20))for(const slant of [.14,-.24,.36]){
    const pose={...p,yaw:p.yaw+slant,pitch:-.055},hit=prospect(tiles,pose);if(hit<4)continue;
    const quality=p.score+.13*Math.min(hit,24);if(quality>value){best=pose;value=quality;}
  }const {score,...pose}=best;return pose;
}
