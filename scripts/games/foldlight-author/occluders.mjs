// An occluder is a subset of the actual opaque surface at THIS LOD. In particular,
// never take a hull of disconnected geometry or use a near-LOD patch for a far LOD.
export function opaquePatches(mesh, limit=48) {
  const p=mesh.position,ix=mesh.index,edgeMap=new Map(),candidates=[];
  const point=i=>Array.from(p.subarray(3*i,3*i+3));
  const cross=(a,b,c)=>{
    const u=b.map((x,i)=>x-a[i]),v=c.map((x,i)=>x-a[i]);
    return [u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
  };
  for(let f=0;f<ix.length;f+=3){
    const vs=[ix[f],ix[f+1],ix[f+2]];
    if(vs.some(i=>mesh.material[i]!==0))continue;
    const pts=vs.map(point),normal=cross(...pts),area=Math.hypot(...normal);
    candidates.push({vertices:vs,faces:[f],area});
    // Exact equality of one Float32 coordinate is an exact planar certificate,
    // unlike a dot-product angle threshold, which can accept a creased surface.
    const axis=[0,1,2].find(d=>pts[0][d]===pts[1][d]&&pts[1][d]===pts[2][d]);
    if(axis===undefined)continue;
    for(let k=0;k<3;k++){
      const a=vs[k],b=vs[(k+1)%3],c=vs[(k+2)%3];
      const old=edgeMap.get(`${b}/${a}`);
      if(old && old.axis===axis && p[3*old.c+axis]===p[3*c+axis]){
        const quad=[a,old.c,b,c],q=quad.map(point);
        if(q.every((v,i)=>cross(v,q[(i+1)%4],q[(i+2)%4])[axis]*normal[axis]>0)){
          candidates.push({vertices:quad,faces:[f,old.f],area:area+old.area});
        }
      }
      edgeMap.set(`${a}/${b}`,{c,f,axis,area});
    }
  }
  candidates.sort((a,b)=>b.area-a.area);
  const used=new Set(),out=[];
  for(const candidate of candidates){
    if(candidate.faces.some(f=>used.has(f)))continue;
    for(const f of candidate.faces)used.add(f);
    const v=candidate.vertices;
    for(let i=0;i<4;i++) out.push(...point(v[i]??v[0]),i===0?v.length:0);
    if(out.length===limit*16)break;
  }
  return out;
}
