import { readColumns,invalid } from './kit-columns.js';
import { KIT_MODULES } from './kit-catalog.js';
export const BVH_MAGIC=0x31434246;
export function decodeKitBVH(buffer){
  const [roots,nodes,verts,corners,mats]=readColumns(buffer,BVH_MAGIC,5);
  if(roots.length!==KIT_MODULES.length||nodes.length%12||verts.length%2||corners.length!==3*mats.length||mats.length>=0x1000000)invalid();
  // Restore the existing five-word GPU triangle (9 x u16 coordinates + material).
  const triangles=new Uint32Array(mats.length*5);
  for(let i=0;i<mats.length;i++){
    const a=2*corners[3*i],b=2*corners[3*i+1],c=2*corners[3*i+2];
    if(a>=verts.length||b>=verts.length||c>=verts.length)invalid();
    triangles[5*i]=verts[a];triangles[5*i+1]=verts[a+1]|verts[b]<<16;
    triangles[5*i+2]=(verts[b]>>>16)|verts[b+1]<<16;triangles[5*i+3]=verts[c];triangles[5*i+4]=verts[c+1]|mats[i]<<16;
  }
  return {roots,nodes,triangles};
}
