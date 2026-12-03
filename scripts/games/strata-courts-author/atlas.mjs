import { quant,oct } from './quantize.mjs';
const spread=v=>{let out=0;for(let b=0;b<5;b++)out|=((v>>b)&1)<<(3*b);return out;};
// Boundary membership is exact on the packed integer grid. Partial windows never seal a face.
const planes=[[2,0],[0,4],[2,4],[0,0],[1,0],[1,4]];
function ordered(mesh){
  const faces=[],areas=Array(6).fill(0),p=mesh.position,ix=mesh.index;
  for(let f=0;f<ix.length;f+=3){
    const a=ix[f]*3,b=ix[f+1]*3,c=ix[f+2]*3,mat=mesh.material[ix[f]];
    const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
    const n=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx],len=Math.hypot(...n),axis=n.map(Math.abs).indexOf(Math.max(...n.map(Math.abs)));
    const side=planes.findIndex(([d,v])=>[a,b,c].every(i=>p[i+d]===v)),face=side<0?0:1<<side;
    if(face&&mat===0)areas[side]+=len*.5;
    const mid=d=>Math.min(31,Math.floor((p[a+d]+p[b+d]+p[c+d])*32/12));
    const morton=spread(mid(0))|(spread(mid(1))<<1)|(spread(mid(2))<<2);
    const group=(face<<8)|(mat<<3)|(axis*2+Number(n[axis]<0));
    faces.push({f,n:n.map(x=>x/len),group,morton,mat,face});
  }
  faces.sort((a,b)=>a.group-b.group||a.morton-b.morton||a.f-b.f);
  return {faces,mask:areas.reduce((m,a,i)=>m|((Math.abs(a-16)<1e-8?1:0)<<i),0)};
}
export const sealedMask=mesh=>ordered(mesh).mask;
export function packAtlas(modules){
  const masks=Uint32Array.from(modules,m=>m.sealed),errors=Float32Array.from(modules.flatMap(m=>m.errors));
  let vertexBase=0,indexBase=0,pageBase=0;
  const pieces=[];
  for(const levels of [[2],[0,1]]){
    const vertices=[],indices=[],pages=[],bounds=[],cones=[],meta=[],reg=new Map(),slots=new Uint32Array(12*modules.length);
    for(const {id,lods} of modules)for(const level of levels){
      const mesh=lods[level],p=mesh.position,{faces}=ordered(mesh);
      const remap=new Uint32Array(mesh.material.length);
      for(let i=0;i<remap.length;i++){
        const j=3*i,x=quant(p[j]),y=quant(p[j+1]),z=quant(p[j+2]),o=oct(...mesh.normal.subarray(j,j+3)),a=(x|y<<16)>>>0,b=(z|o<<16)>>>0,k=`${a}/${b}`;
        let v=reg.get(k);if(v===undefined){v=vertexBase+vertices.length/2;reg.set(k,v);vertices.push(a,b);}remap[i]=v;
      }
      const first=pageBase+meta.length;let small=0,big=0;
      for(let start=0;start<faces.length;){
        let end=start+1;while(end<faces.length&&faces[start].group===faces[end].group)end++;
        while(start<end){
          const count=Math.min(64,end-start),bucket=count>32?64:count>16?32:16,lo=[4,4,4],hi=[0,0,0],axis=[0,0,0];
          pages.push(indexBase+indices.length,count*3);meta.push(faces[start].face|(faces[start].mat<<8)|(bucket<<16));if(bucket===16)small++;else big++;
          for(let k=start;k<start+count;k++){
            const {f,n}=faces[k];for(let j=0;j<3;j++){
              axis[j]+=n[j];const v=mesh.index[f+j];indices.push(remap[v]);
              for(let d=0;d<3;d++){lo[d]=Math.min(lo[d],p[3*v+d]);hi[d]=Math.max(hi[d],p[3*v+d]);}
            }
          }
          const len=Math.hypot(...axis)||1;for(let d=0;d<3;d++)axis[d]/=len;
          let dot=1;for(let k=start;k<start+count;k++){const n=faces[k].n;dot=Math.min(dot,axis[0]*n[0]+axis[1]*n[1]+axis[2]*n[2]);}
          bounds.push(...lo,count,...hi,0);cones.push(...axis,Math.max(-1,dot-1e-5));start+=count;
        }
      }
      for(const l of levels[0]===2?[0,1,2]:[level]){slots.set([first,big,small,faces.length],(id*3+l)*4);}
    }
    pieces.push([Uint32Array.from([0x34414b46,vertices.length,indices.length,meta.length,0,modules.length]),Uint32Array.from(vertices),Uint32Array.from(indices),Uint32Array.from(pages),slots,Float32Array.from(bounds),Float32Array.from(cones),Uint32Array.from(meta),masks,errors]);
    vertexBase+=vertices.length/2;indexBase+=indices.length;pageBase+=meta.length;
  }return pieces;
}
