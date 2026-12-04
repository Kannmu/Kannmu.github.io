// D4 acts in the horizontal plane. An octant is x + 2*z + 4*y.
export const OUTSIDE=0, INSIDE=1, SOLID=2, WATER=3;
export const KIT_CELL=4, KIT_DECK=.42, KIT_WATER=.36, KIT_WATER_BED=.12, KIT_WATER_BANK=.42;
export const ARCH_RADIUS=1.18, BROAD_RADIUS=1.40, ARCH_SPRING=2.02, WINDOW_SILL=1.38, FLIGHT_GUARD=.91;
export const FACE_CORNERS=[[0,1,4,5],[1,3,5,7],[2,3,6,7],[0,2,4,6],[4,5,6,7],[0,1,2,3]];
export const transformCorner=(q,r,m=0)=>{q^=m;while(r--)q=(q&4)+1-(q>>1&1)+2*(q&1);return q;};
export const transformDir=(d,r,m=0)=>d<4?((m?-d:d)+r)&3:d;
export const transformPorts=(bits,r,m=0)=>{let n=0;for(let d=0;d<4;d++)if(bits&1<<d)n|=1<<transformDir(d,r,m);return n;};
export const cornersOf=s=>Array.from({length:8},(_,q)=>s>>(q*2)&3);
export function transformSignature(s,r,m=0){let a=0;for(let q=0;q<8;q++)a|=(s>>(2*q)&3)<<(2*transformCorner(q,r,m));return a;}
export const maskFor=(c,y,f)=>[0,1,2,3].reduce((n,q)=>n|(+f(c[q+4*y])<<q),0);
const dry=a=>a===INSIDE||a===SOLID;
// Every rock has a clear neighboring half-bay. Water is one basin deep;
// interior is the common junction of all four letters in every direction.
export const edgeAllows=(a,b,vertical=false)=>a===INSIDE||b===INSIDE||a===b&&(!vertical||a!==WATER);
const planes=[];for(let p=0;p<256;p++){
  const c=cornersOf(p);if([[0,1],[2,3],[0,2],[1,3]].every(([i,j])=>edgeAllows(c[i],c[j])))planes.push(p);
}
export function describe(signature,role='auto',dir=0){
  const c=cornersOf(signature),bottom=maskFor(c,0,dry),top=maskFor(c,1,dry),solid=maskFor(c,1,v=>v===SOLID),wet=maskFor(c,1,v=>v===WATER);
  const floorMask=(bottom|maskFor(c,1,v=>v===INSIDE))&~solid,wetMask=floorMask&wet;
  if(role==='auto')role=!signature?'air':signature===0x55?'lightwell':!bottom?(top?'corbel':'lightwell'):wetMask?'water':!floorMask?'mass':!top?'terrace':floorMask===15&&top===15?'room':floorMask===15?'hall':(floorMask===3||floorMask===12||floorMask===5||floorMask===10)?'bridge':'passage';
  const lanes=FACE_CORNERS.slice(0,4).map(([a,b])=>(floorMask>>a&1)|((floorMask>>b&1)<<1));
  const ports=lanes.reduce((p,l,d)=>p|(+!!l<<d),0);
  const up=role==='stair'?'flight':top?'bearing':'free',down=role==='landing'?'flight':bottom?'load':top?'span':'free';
  const walkPorts=ports|(role==='stair'?16:0)|(role==='landing'?32:0);
  const faceCorners=FACE_CORNERS.map(bits=>bits.reduce((p,q,i)=>p|c[q]<<(2*i),0));
  const faces=Array.from(faceCorners);
  if(role==='stair'||role==='landing')faces[role==='stair'?4:5]|=(dir+1)<<8;
  if(role==='vault')for(const d of [dir,(dir+2)&3])faces[d]|=5<<8;
  if(role==='skylight')faces[4]|=6<<8;
  if(role==='lantern')faces[5]|=6<<8;
  const split=(floorMask===6||floorMask===9)&&(solid|floorMask)===15;
  const floorComponents=split?[floorMask&-floorMask,floorMask&(floorMask-1)]:floorMask?[floorMask]:[];
  return {signature,corners:c,role,form:role,dir,ports,lanes,walkPorts,up,down,faces,faceCorners,floorMask,floorComponents,wetMask,loadFoot:bottom,contactTop:top,anchorMask:!bottom&&top?15:0,water:wetMask,style:0,support:bottom?'bearing':top?'abutment':'open'};
}
const list=[],anchors=new Set();
for(const lower of planes)for(const upper of planes){
  const sig=lower|(upper<<8),c=cornersOf(sig);if(![0,1,2,3].every(q=>edgeAllows(c[q],c[q+4],true)))continue;
  const orbit=Array.from({length:8},(_,i)=>transformSignature(sig,i&3,i>>2)),canonical=sig===Math.min(...orbit);
  const add=role=>{const a=describe(sig,role);if(role==='landing'&&!a.lanes[0])return;
    for(const mask of a.anchorMask?[3,5,6,9,10,12]:[0]){
      if(mask){const keyed=(r,m)=>[transformSignature(sig,r,m),a.role,role==='stair'?transformDir(0,r,m):0,transformPorts(mask,r,m)].join('/');
        if(anchors.has(keyed(0,0)))continue;for(let i=0;i<8;i++)anchors.add(keyed(i&3,i>>2));}
      list.push({...a,anchorMask:mask,id:list.length,name:`${a.role}-${sig.toString(16).padStart(4,'0')}${mask?'-'+mask:''}`});
    }
  };
  if(canonical)add('auto');
  // The receiving storey can accommodate *every* legal opposite half. A
  // choice on an edge therefore cannot force an unrelated neighboring corner.
  if(sig<=orbit[4]){if(upper===85)add('stair');if(lower===85)add('landing');}
  // A basin letter cannot stack with water, rock or sky: its next old cell
  // is interior. This throat thus guarantees an open uphill half-lane even
  // when the upper storey hasn't been observed yet. Reflection supplies NE.
  if(upper===0x57)add('stair');if(lower===0x57)add('landing');
  if(canonical){if(upper===85)add('skylight');if(lower===85)add('lantern');if(sig===0x5555){add('vault');add('arcade');}}
}
if(list.length>1023||list[0].role!=='air')throw Error('Dual catalog exceeds tile ABI');
export const KIT_MODULES=Object.freeze(list.map(Object.freeze)), KIT_CATALOG=KIT_MODULES;
