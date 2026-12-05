// D4 acts in the horizontal plane. An octant is x + 2*z + 4*y.
export const OUTSIDE=0, INSIDE=1, SOLID=2, WATER=3;
export const KIT_DECK=.42, KIT_WATER=.36, KIT_WATER_BED=.12;
export const ARCH_RADIUS=1.28, BROAD_RADIUS=1.52, ARCH_SHOULDER=.32, ARCH_SPRING=2.18;
export const PARAPET=.96, WALL_THICK=.32, FLIGHT_WIDTH=2.16, FLIGHT_CHEEK=.26;
export const FACE_CORNERS=[[0,1,4,5],[1,3,5,7],[2,3,6,7],[0,2,4,6],[4,5,6,7],[0,1,2,3]];
export const transformCorner=(q,r,m=0)=>{q^=m;while(r--)q=(q&4)+1-(q>>1&1)+2*(q&1);return q;};
export const transformDir=(d,r,m=0)=>d<4?((m?-d:d)+r)&3:d;
export const transformPorts=(bits,r,m=0)=>{let n=0;for(let d=0;d<4;d++)if(bits&1<<d)n|=1<<transformDir(d,r,m);return n;};
export const cornersOf=s=>Array.from({length:8},(_,q)=>s>>(q*2)&3);
export function transformSignature(s,r,m=0){let a=0;for(let q=0;q<8;q++)a|=(s>>(2*q)&3)<<(2*transformCorner(q,r,m));return a;}
export const maskFor=(c,y,f)=>[0,1,2,3].reduce((n,q)=>n|(+f(c[q+4*y])<<q),0);
const dry=a=>a===INSIDE||a===SOLID;
// INSIDE is the transition between incompatible horizontal materials. A basin
// is one storey deep, but either stone or water can open directly to the sky.
export const edgeAllows=(a,b,vertical=false)=>a===INSIDE||b===INSIDE||a===b&&(!vertical||a!==WATER)||vertical&&b===OUTSIDE;
const planes=[];for(let p=0;p<256;p++){
  const c=cornersOf(p).slice(0,4);if(new Set(c.filter(k=>k!==INSIDE)).size<=1)planes.push(p);
}
const straight=m=>[3,5,10,12].includes(m);
// Tangent of a straight bank/wall (directions 0/2 run north-south).
export const bayAxis=m=>m===5||m===10?0:1;
export function describe(signature,role='auto',dir=0){
  const c=cornersOf(signature),bottom=maskFor(c,0,dry),top=maskFor(c,1,dry),solid=maskFor(c,1,v=>v===SOLID),wet=maskFor(c,1,v=>v===WATER);
  const floorMask=(bottom|maskFor(c,1,v=>v===INSIDE))&~solid,wetMask=floorMask&wet;
  const roof=maskFor(c,1,v=>v===INSIDE);
  if(role==='auto'){
    role=!signature?'air':!bottom?(top?'corbel':'lightwell'):wetMask?'water':!floorMask?'mass':!top?(straight(floorMask)?'bridge':'terrace'):floorMask===15&&top===15?'room':floorMask===15?'hall':straight(floorMask)?'bridge':'passage';
    if(straight(roof)&&bottom){
      if(wetMask===(15^roof))role='waterhall';
      else if(solid===(15^roof))role='enfilade';
      else if(!solid&&!wet)role='loggia';
    }
  }
  const lanes=FACE_CORNERS.slice(0,4).map(([a,b])=>(floorMask>>a&1)|((floorMask>>b&1)<<1));
  const ports=lanes.reduce((p,l,d)=>p|(+!!l<<d),0);
  const up=role==='stair'?'flight':top?'bearing':'free',down=role==='landing'?'flight':bottom?'load':top?'span':'free';
  const walkPorts=role==='stair'?(ports&~(1<<dir))|16:role==='landing'?(ports&~(1<<(dir^2)))|32:ports;
  const faceCorners=FACE_CORNERS.map(bits=>bits.reduce((p,q,i)=>p|c[q]<<(2*i),0));
  const faces=Array.from(faceCorners);
  if(role==='stair'||role==='landing')faces[role==='stair'?4:5]|=(dir+1)<<8;
  const tag=(axis,form)=>{faces[axis]|=form<<8;faces[axis^2]|=form<<8;};
  if(role==='vault'){tag(0,5);tag(1,5);}
  if(role==='arcade')tag(dir&1,5);
  if(role==='loggia'||role==='waterhall'||role==='enfilade')tag(bayAxis(roof),role==='loggia'?7:role==='waterhall'?8:9);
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
  // A flight can cut into a stone flank. The forward face must still
  // have a dry approach. Keep the two-storey throat a separate socket.
  const flank=p=>p===0x66||p===0x99||p===0x11||p===0x44;
  if(sig<=orbit[4]){
    const dryPlane=p=>cornersOf(p).slice(0,4).every(dry);
    if(upper===85&&dryPlane(lower)||flank(upper)&&(lower===85||lower===upper))add('stair');
    if(lower===85&&dryPlane(upper)||flank(lower)&&(upper===85||upper===lower))add('landing');
  }
  if(canonical&&sig===0x5555){add('skylight');add('lantern');add('vault');add('arcade');}
}
if(list.length>1023||list[0].role!=='air')throw Error('Dual catalog exceeds tile ABI');
export const KIT_MODULES=Object.freeze(list.map(Object.freeze)), KIT_CATALOG=KIT_MODULES;
