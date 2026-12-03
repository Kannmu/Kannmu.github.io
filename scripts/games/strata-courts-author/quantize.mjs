import { Vector3 } from 'three';

// CSG intersections straddling a half-grid tie must map to the same point.
export const quant=x=>Math.round(Math.max(0,Math.min(4,Math.round(x*1e6)/1e6))*65535/4);
export const metres=q=>Math.fround(q*4/65535);
export function oct(x,y,z){
  const inv=1/(Math.abs(x)+Math.abs(y)+Math.abs(z)||1);x*=inv;y*=inv;z*=inv;
  if(z<0){const u=x;x=(1-Math.abs(y))*(u<0?-1:1);y=(1-Math.abs(u))*(y<0?-1:1);}
  return (Math.round(127*x)&255)|((Math.round(127*y)&255)<<8);
}
// All downstream measurements use the actual published grid, not the CSG doubles.
export function finishMesh(raw){
  const pos=raw.position,ix=raw.index;
  for(let i=0;i<pos.length;i++)pos[i]=metres(quant(pos[i]));
  const key=i=>`${pos[i*3]},${pos[i*3+1]},${pos[i*3+2]}/${raw.material[i]}`;
  const adjacent=new Map(),faces=[],a=new Vector3(),b=new Vector3(),c=new Vector3();
  for(let j=0;j<ix.length;j+=3){
    const i=ix.subarray(j,j+3);a.fromArray(pos,i[0]*3);b.fromArray(pos,i[1]*3);c.fromArray(pos,i[2]*3);
    const cross=b.sub(a).cross(c.sub(a)).clone();if(cross.lengthSq()===0)continue;
    const n=cross.clone().normalize(),face={i,n,cross};faces.push(face);
    for(const v of i){const k=key(v);if(!adjacent.has(k))adjacent.set(k,[]);adjacent.get(k).push(face);}
  }
  const p=[],m=[],normal=[],index=[],reg=new Map(),sum=new Vector3(),threshold=Math.cos(38*Math.PI/180);
  for(const f of faces)for(const v of f.i){
    const k=key(v);sum.set(0,0,0);for(const n of adjacent.get(k))if(n.n.dot(f.n)>threshold)sum.add(n.cross);
    sum.normalize();const packed=sum.toArray().map(x=>Math.round(x*127));const vk=k+'/'+packed;
    let id=reg.get(vk);if(id===undefined){id=m.length;reg.set(vk,id);m.push(raw.material[v]);normal.push(...packed);p.push(...pos.subarray(v*3,v*3+3));}index.push(id);
  }
  return {position:Float32Array.from(p),normal:Int8Array.from(normal),material:Uint8Array.from(m),index:Uint32Array.from(index)};
}
