import { FACE, SIZE, TILE, cellBase, cellIndex } from './world-native-grid.js';
import { FACE_CORNERS, KIT_DECK, OUTSIDE, SOLID, WATER } from './kit-catalog.js';
import { walkGraph, faceLane } from './walk-graph.js';
export { walkPorts } from './walk-graph.js';

// Walk connectivity stops at a drop; line of sight can continue through it.
// Estimate a half-bay sightline using the same oriented octants as the kit.
function prospect(states,i,d,lane,slant){
  const [dx,,dz]=FACE[d],q=FACE_CORNERS[d][lane-1],y=i>>6;
  // Cross actual half-bay boundaries in viewing order, including a jamb
  // before the diagonal quadrant behind it. Never score unknown districts.
  let x=2*(i&7)+(q&1),z=2*(i>>3&7)+(q>>1);
  const vx=dx-dz*slant,vz=dz+dx*slant,sx=Math.sign(vx),sz=Math.sign(vz),
    stepX=1/Math.abs(vx),stepZ=1/Math.abs(vz);
  let tx=stepX/2,tz=stepZ/2,travel=0,sky=0,water=0,bank=0;
  while(travel<12){
    travel=Math.min(tx,tz);
    if(tx===travel){x+=sx;tx+=stepX;}if(tz===travel){z+=sz;tz+=stepZ;}
    if(x<0||x>=2*SIZE||z<0||z>=2*SIZE)break;
    const j=cellIndex(x>>1,y,z>>1),s=states[j],octant=(x&1)+2*(z&1)+4,c=s?.corners?.[octant];
    if(c===undefined||c===SOLID||s.role==='stair')break;
    if(c===OUTSIDE||c===WATER){
      const clearance=y+1<SIZE&&states[j+SIZE*SIZE]?.corners[octant]===OUTSIDE;
      sky=Math.min(5,sky+(clearance?1:.3));
      if(c===WATER)water=Math.min(3,water+1);
    }else if(sky>1)bank=1;
  }
  return .28*Math.min(travel,10)+sky+1.4*water+bank;
}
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
        const left=prospect(states,i,d,lane,-.38),straight=prospect(states,i,d,lane,0),right=prospect(states,i,d,lane,.38);
        const slant=straight>=Math.max(left,right)?0:left>right?-.38:.38;
        const view=.4*Math.min(depth,5)+Math.log2(1+breadth)+Math.max(left,straight,right)+.16*(left+right+straight);
        if(group>bestGroup||view>bestView) {
          bestGroup=group;bestView=view;
          const [dx,,dz]=FACE[d],skew=lane===1?-1:1;
          spawn={x:(i&7)*TILE+Math.abs(dz)*skew+dx,y:cellBase(i>>6)+KIT_DECK,
            z:(i>>3&7)*TILE+Math.abs(dx)*skew+dz,yaw:-d*Math.PI/2-Math.atan(slant)};
        }
      }
    }
  }
  return spawn;
}
