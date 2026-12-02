import { BufferGeometry, BufferAttribute, Vector3, DoubleSide, Ray } from 'three';
import { MeshBVH, SAH } from 'three-mesh-bvh';

export function geometryQueries(lod) {
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new BufferAttribute(lod.position,3));
  geometry.setIndex(new BufferAttribute(lod.index,1));
  // indirect prevents BVH triangle ordering from mutating the output archive.
  return new MeshBVH(geometry,{strategy:SAH,indirect:true,maxLeafSize:8});
}
export function brick(lod) {
  const data=new ArrayBuffer(32**3*2), out=new DataView(data);
  if(!lod.index.length) {new Uint16Array(data).fill(0x7bff);return new Uint16Array(data);}
  const tree=geometryQueries(lod),point=new Vector3(),nearest={point:new Vector3()},ray=new Ray(new Vector3(),new Vector3(1,0,0));
  for(let z=0;z<32;z++) for(let y=0;y<32;y++) {
    const py=(y+.5)/8,pz=(z+.5)/8;
    // Infinitesimal transverse offset avoids sampling a triangle edge on an axis-aligned row.
    ray.origin.set(-1,py+.000000031,pz+.000000073);
    const hits=tree.raycast(ray,DoubleSide).map(hit=>hit.point.x).sort((a,b)=>a-b);
    for(let x=0,passed=0;x<32;x++) {
      point.set((x+.5)/8,py,pz);
      while(passed<hits.length && hits[passed]<point.x) passed++;
      tree.closestPointToPoint(point,nearest);
      out.setFloat16(2*(x+32*(y+32*z)),nearest.distance*(passed%2?-1:1),true);
    }
  }
  return new Uint16Array(data);
}
