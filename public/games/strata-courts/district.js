import {survey, PITCH, RISE} from './survey.js';

// Directions are expressed per metre of height. Project along the solar
// axis onto y=0. This is a candidate index, not a sampled shadow map.
export const SUN=[.68,1,-.48], RADIUS=4, TILE=.85;
const STRIDE=24;
const dot=([x,y,z],[a,b,c])=>x*a+y*b+z*c;
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const scaled=(a,k)=>a.map(x=>x*k);

// Preorder bounds with escape links. The leaf payload is a chart number.
// A miss skips an entire subtree without a traversal stack or fixed cutoff.
function hierarchy(boxes) {
  const tree=new Float32Array((2*boxes.length-1)*8);
  let head=0;
  function split(lo,hi) {
    const p=head;head+=8;
    let x=Infinity,y=x,z=x,X=-x,Y=-x,Z=-x;
    for(let i=lo;i<hi;i++) {
      const b=boxes[i];
      x=Math.min(x,b[0]);y=Math.min(y,b[1]);z=Math.min(z,b[2]);
      X=Math.max(X,b[3]);Y=Math.max(Y,b[4]);Z=Math.max(Z,b[5]);
    }
    tree[p]=x-.0001;tree[p+1]=y-.0001;tree[p+2]=z-.0001;
    tree[p+4]=X+.0001;tree[p+5]=Y+.0001;tree[p+6]=Z+.0001;
    if(hi===lo+1) tree[p+7]=boxes[lo][6]+1;
    else {
      const axis=X-x>Y-y ? X-x>Z-z?0:2 : Y-y>Z-z?1:2;
      const pivot=axis===0?x+X:axis===1?y+Y:z+Z;
      let mid=lo;
      for(let i=lo;i<hi;i++) {
        const b=boxes[i];
        if(b[axis]+b[axis+3]<pivot){boxes[i]=boxes[mid];boxes[mid++]=b;}
      }
      if(mid===lo || mid===hi) mid=(lo+hi)>>1;
      split(lo,mid);split(mid,hi);
    }
    tree[p+3]=head/8;
  }
  split(0,boxes.length);
  return tree;
}

function sunlight(boxes,charts) {
  let lo=Infinity,hi=-Infinity,extent=0;
  for(const b of boxes) {
    lo=Math.min(lo,b[1]);hi=Math.max(hi,b[4]);
    extent=Math.max(extent,-b[0],-b[2],b[3],b[5]);
  }
  // Project the whole solar cone conservatively. A slope difference at
  // angular radius 0.00466 is bounded by 0.0081 for this axis.
  const pad=(hi-lo)*.0082+.001;
  const half=Math.ceil((extent+.7*Math.max(-lo,hi)+pad)/TILE)+1;
  const width=half*2,n=width*width;
  const starts=new Uint32Array(n+1), spans=[];
  for(let k=0;k<charts.length;k+=STRIDE) {
    const cos=charts[k+12]*SUN[0]+charts[k+13]+charts[k+14]*SUN[2];
    if(cos<-.007) continue;
    const range=(i,s)=>{
      const a=charts[k+i]-s*charts[k+1],
        b=charts[k+4+i]-s*charts[k+5], c=charts[k+8+i]-s*charts[k+9];
      return [Math.floor((a+Math.min(0,b,c,b*charts[k+3]+c)-pad)/TILE)+half,
        Math.floor((a+Math.max(0,b,c,b*charts[k+3]+c)+pad)/TILE)+half];
    };
    const [x,X]=range(0,SUN[0]),[z,Z]=range(2,SUN[2]);
    spans.push({x,X,z,Z,id:k/STRIDE,y:charts[k+1]+charts[k+9]});
    for(let i=z;i<=Z;i++)for(let j=x;j<=X;j++) starts[i*width+j]++;
  }
  let count=n+1;
  for(let k=0;k<=n;k++) { count+=starts[k];starts[k]=count; }
  const grid=new Uint32Array(count);
  spans.sort((a,b)=>a.y-b.y);
  for(const {x,X,z,Z,id} of spans) for(let i=z;i<=Z;i++)for(let j=x;j<=X;j++) grid[--starts[i*width+j]]=id;
  grid.set(starts);
  return {grid,width};
}

// All cells are evaluated in their own local survey so that a shift of
// floating origin cannot change topology, node order or transport history.
export function district(seed,oi=0,oj=0,radius=RADIUS) {
  const world=survey(seed,oi,oj),cells=[];
  for(let z=-radius;z<=radius;z++)for(let x=-radius;x<=radius;x++) {
    const i=x+oi,j=z+oj;
    cells.push({i,j,key:`${i}/${j}`,d:x*x+z*z});
  }
  cells.sort((a,b)=>a.d-b.d);
  let total=0;
  for(const cell of cells) {
    const {i,j}=cell;
    cell.raw=survey(seed,i,j).build(i,j);
    total+=cell.raw.length/12;
  }
  const charts=new Float32Array(total*STRIDE),boxes=[];
  let addr=0,k=0;
  for(const cell of cells) {
    const {i,j,raw}=cell;
    const dx=PITCH*(i-oi),dz=PITCH*(j-oj),dy=(world.site(i,j).height-world.datum)*RISE;
    cell.start=addr; cell.first=k/STRIDE;
    for(let p=0;p<raw.length;p+=12) {
      const x=raw[p]+dx,y=raw[p+1]+dy,z=raw[p+2]+dz,r=raw[p+3];
      const a=[raw[p+4],raw[p+5],raw[p+6]], b=[raw[p+8],raw[p+9],raw[p+10]];
      const w=Math.hypot(...a),h=Math.hypot(...b),c=cross(a,b), area=Math.hypot(...c);
      const normal=scaled(c,1/area),u=scaled(cross(b,normal),1/area),v=scaled(cross(normal,a),1/area);
      // Squared distance to each edge is sampled linearly in sqrt(distance).
      const nx=Math.max(1,Math.ceil(w/.78)), ny=Math.max(1,Math.ceil(h/.78));
      charts.set([x,y,z,r,...a,nx,...b,ny,...normal,addr,...u,dot(normal,SUN),...v,0],k);
      const bounds=[x,y,z,x,y,z,k/STRIDE];
      for(let t=0;t<3;t++) {
        bounds[t]+=Math.min(0,a[t],b[t],b[t]+r*a[t]);
        bounds[t+3]+=Math.max(0,a[t],b[t],b[t]+r*a[t]);
      }
      boxes.push(bounds);
      addr+=(nx+1)*(ny+1);k+=STRIDE;
    }
    cell.count=addr-cell.start;cell.last=k/STRIDE;
    delete cell.raw;
  }
  const owner=new Uint32Array(addr);
  for(let k=0;k<charts.length;k+=STRIDE) owner.fill(k/STRIDE,charts[k+15],charts[k+STRIDE+15]??addr);
  const {grid,width}=sunlight(boxes,charts);
  return {oi,oj,datum:world.datum,cells,charts,owner,grid,width,tree:hierarchy(boxes)};
}
