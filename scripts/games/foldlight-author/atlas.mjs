import { opaquePatches } from './occluders.mjs';

// Spatially cluster triangles with similar geometric normals. No geometry changes:
// only triangle order changes so a meshlet has a tighter bound and normal cone.
function orderedFaces(mesh) {
  const faces=[],p=mesh.position,ix=mesh.index;
  const spread=v=>{let out=0;for(let b=0;b<5;b++)out|=((v>>b)&1)<<(3*b);return out;};
  for(let f=0;f<ix.length;f+=3){
    const a=ix[f]*3,b=ix[f+1]*3,c=ix[f+2]*3;
    const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2];
    const vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
    const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx,inv=1/Math.hypot(x,y,z);
    const axis=Math.abs(x)>=Math.abs(y)&&Math.abs(x)>=Math.abs(z)?0:Math.abs(y)>=Math.abs(z)?1:2;
    const code=2*axis+Number([x,y,z][axis]<0);
    const mid=d=>Math.min(31,Math.max(0,Math.floor((p[a+d]+p[b+d]+p[c+d])*32/12)));
    const morton=spread(mid(0))|(spread(mid(1))<<1)|(spread(mid(2))<<2);
    faces.push({f,nx:x*inv,ny:y*inv,nz:z*inv,key:(code<<15)|morton});
  }
  return faces.sort((a,b)=>a.key-b.key);
}
// Coincident vertices with identical normals and materials are shared across the
// entire catalog, including all LODs and architectural siblings.
export function packAtlas(modules, preview) {
  const vertices=[], indices=[], pages=[], bounds=[], cones=[], registry=new Map(), slots=new Uint32Array(12*modules.length);
  const occluders=[],ranges=new Uint32Array(6*modules.length);
  for(const {id,lods} of modules) for(const l of preview?[2]:[0,1,2]){
    const mesh=lods[l], bits=new Uint32Array(mesh.position.buffer), remap=new Uint32Array(mesh.material.length);
    for(let i=0;i<remap.length;i++){
      const p=3*i, attributes=(mesh.normal[p]&255)|((mesh.normal[p+1]&255)<<8)|((mesh.normal[p+2]&255)<<16)|(mesh.material[i]<<24);
      const key=`${bits[p]},${bits[p+1]},${bits[p+2]},${attributes}`;
      let ix=registry.get(key);
      if(ix===undefined){ix=vertices.length/4;registry.set(key,ix);vertices.push(bits[p],bits[p+1],bits[p+2],attributes);}
      remap[i]=ix;
    }
    const first=pages.length/2, sorted=orderedFaces(mesh), faces=sorted.length;
    let small=0,big=0;
    for(let start=0;start<faces;start+=64){
      const selection=sorted.slice(start,start+64),count=selection.length, lo=[4,4,4],hi=[0,0,0];
      let ax=0,ay=0,az=0;
      pages.push(indices.length,3*count);if(count<=16)small++;else big++;
      for(const {f,nx,ny,nz} of selection){
        ax+=nx;ay+=ny;az+=nz;
        for(let k=0;k<3;k++){
          const i=mesh.index[f+k];indices.push(remap[i]);
          for(let d=0;d<3;d++){const v=mesh.position[3*i+d];lo[d]=Math.min(lo[d],v);hi[d]=Math.max(hi[d],v);}
        }
      }
      const inv=1/(Math.hypot(ax,ay,az)||1);ax*=inv;ay*=inv;az*=inv;
      const minDot=Math.min(...selection.map(n=>n.nx*ax+n.ny*ay+n.nz*az));
      bounds.push(...lo,count,...hi,0);cones.push(ax,ay,az,Math.max(-1,minDot-1e-5));
    }
    for(const slot of preview?[0,1,2]:[l]) slots.set([first,big,small,faces],(id*3+slot)*4);
    if(!preview){
      const patches=opaquePatches(mesh);
      ranges.set([occluders.length/16,patches.length/16],(3*id+l)*2);
      occluders.push(...patches);
    }
  }
  const sections=[new Uint32Array([0x32414b46,vertices.length,indices.length,pages.length,slots.length]),
    Uint32Array.from(vertices),Uint32Array.from(indices),Uint32Array.from(pages),slots,Float32Array.from(bounds),Float32Array.from(cones)];
  if(!preview) sections.push(new Uint32Array([0x31434f46,occluders.length/16]),ranges,Float32Array.from(occluders));
  return sections;
}
