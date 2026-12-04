import { FACE, TILE, cellBase } from './world-native-grid.js';
import { KIT_DECK } from './kit-catalog.js';
import { walkGraph, faceLane } from './walk-graph.js';
export { walkPorts } from './walk-graph.js';

// Select a view without generating, locking or editing any additional cells.
export function selectSpawn(states) {
  const {mask,arcs,labels,groups}=walkGraph(states);
  const scores=groups.map(g=>g.size*g.levels*(1+Math.log2(1+g.exits)));
  let bestGroup=-1, bestView=-1, spawn=null;
  for(let n=0;n<mask.length;n++) if(mask[n]) {
    const i=n>>1,s=states[i],group=scores[labels[n]];
    if(group<bestGroup||s.walkPorts&48) continue;
    for(let d=0;d<4;d++) {
      const lanes=faceLane(mask[n]&~s.wetMask,d)&s.lanes[d];
      for (let lane=1;lane<=2;lane*=2){
        if(!(lanes&lane))continue;
        let j=arcs[n*6+d],depth=0,breadth=0,visible=lane;
        while(j>=0) {
          depth++;
          for(const side of [(d+1)&3,(d+3)&3]) if(arcs[j*6+side]>=0) breadth+=1/depth;
          if(states[j>>1].wetMask) breadth+=1/depth;
          visible&=faceLane(mask[j],d)&states[j>>1].lanes[d];
          j=visible?arcs[j*6+d]:-1;
        }
        if(!depth)continue;
        const view=depth+Math.log2(1+breadth);
        if(group>bestGroup||view>bestView) {
          bestGroup=group;bestView=view;
          const [dx,,dz]=FACE[d],skew=lane===1?-1:1;
          spawn={x:(i&7)*TILE+Math.abs(dz)*skew+dx,y:cellBase(i>>6)+KIT_DECK,
            z:(i>>3&7)*TILE+Math.abs(dx)*skew+dz,yaw:-d*Math.PI/2};
        }
      }
    }
  }
  return spawn;
}
