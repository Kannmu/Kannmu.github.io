import { BufferGeometry, BufferAttribute, Vector3, DoubleSide, Ray } from 'three';
import { MeshBVH, SAH } from 'three-mesh-bvh';
export function geometryQueries(lod){
  const geometry=new BufferGeometry();geometry.setAttribute('position',new BufferAttribute(lod.position,3));geometry.setIndex(new BufferAttribute(lod.index,1));
  return new MeshBVH(geometry,{strategy:SAH,indirect:true,maxLeafSize:8});
}
export function measure(lods,envelope){
  const out=new Int8Array(32**3);if(!lods[0].index.length){out.fill(127);return {field:out,errors:[0,0,0]};}
  const trees=lods.map(geometryQueries),physical=geometryQueries(envelope),point=new Vector3(),nearest={point:new Vector3()},ray=new Ray(new Vector3(),new Vector3(1,0,0));
  for(let z=0;z<32;z++)for(let y=0;y<32;y++){
    const py=y*4/31,pz=z*4/31;
    ray.origin.set(-1,py+(y===31?-1:1)*3.1e-8,pz+(z===31?-1:1)*7.3e-8);
    const hits=physical.raycast(ray,DoubleSide).map(hit=>hit.point.x).sort((a,b)=>a-b);
    for(let x=0,passed=0;x<32;x++){
      point.set(x*4/31,py,pz);while(passed<hits.length&&hits[passed]<point.x)passed++;
      physical.closestPointToPoint(point,nearest);out[x+32*(y+32*z)]=Math.round(Math.min(2,nearest.distance)*63.5)*(passed%2?-1:1);
    }
  }
  const deviation=(src,dst)=>{
    let max=0;const g=lods[src],p=g.position;
    const test=()=>{trees[dst].closestPointToPoint(point,nearest);max=Math.max(max,nearest.distance);};
    for(let i=0;i<p.length;i+=3){point.fromArray(p,i);test();}
    for(let j=0;j<g.index.length;j+=3){const [a,b,c]=g.index.subarray(j,j+3);for(let d=0;d<3;d++)point.setComponent(d,(p[3*a+d]+p[3*b+d]+p[3*c+d])/3);test();}
    return max;
  };
  const e=lods.map((_,l)=>l?Math.max(deviation(0,l),deviation(l,0)):0);e[2]=Math.max(e[1],e[2]);return {field:out,errors:e};
}
