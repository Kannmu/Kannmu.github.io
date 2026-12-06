import {geometry,markID} from './render.js';
import {PITCH,LEVEL} from './world.js';

// A private, compact truth atlas for a finite chunk. A bit is set iff its
// voxel has positive-volume intersection with a solid. For sheared boxes the
// extrema in Y are taken over the actual overlapping XZ rectangle.
const cell=.6, bit=(bytes,i)=>{bytes[i>>>3]|=1<<(i&7);};
function packed(bytes){let text='';for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(text);}
function intersects(a,v,b){let lo=0,hi=1;
  for(let i=0;i<3;i++){
    const o=i===1?a[1]-b[6]*(a[0]-b[0])-b[7]*(a[2]-b[2]):a[i];
    const d=i===1?v[1]-b[6]*v[0]-b[7]*v[2]:v[i],min=b[i]-b[i+3]/2,max=b[i]+b[i+3]/2;
    if(Math.abs(d)<1e-9){if(o<min||o>max)return false;continue;}
    let t0=(min-o)/d,t1=(max-o)/d;if(t0>t1)[t0,t1]=[t1,t0];lo=Math.max(lo,t0);hi=Math.min(hi,t1);if(lo>hi)return false;
  }return hi>1e-6&&lo<1-1e-6;
}
// Reuse a per-column bounding-volume hierarchy for every room/marker ray.
// This keeps large multi-deck scenes from testing each tiny glyph individually.
function hierarchy(boxes){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(const b of boxes)for(let i=0;i<3;i++){
    const r=(b[i+3]+(i===1?Math.abs(b[6])*b[3]+Math.abs(b[7])*b[5]:0))/2;
    lo[i]=Math.min(lo[i],b[i]-r);hi[i]=Math.max(hi[i],b[i]+r);
  }
  const size=hi.map((v,i)=>v-lo[i]+1e-8),bounds=[...hi.map((v,i)=>(lo[i]+v)/2),...size,0,0];
  if(boxes.length<=8)return {bounds,boxes};
  const axis=size.indexOf(Math.max(...size)),mid=boxes.length>>1;
  boxes.sort((a,b)=>a[axis]-b[axis]);return {bounds,left:hierarchy(boxes.slice(0,mid)),right:hierarchy(boxes.slice(mid))};
}
function blocked(tree,a,v,skip){
  if(!intersects(a,v,tree.bounds))return false;
  if(tree.boxes)return tree.boxes.some(b=>b[9]!==skip && intersects(a,v,b));
  return blocked(tree.left,a,v,skip)||blocked(tree.right,a,v,skip);
}
export function atlas(c,part,cx,cz){
  const [w,d,h]=c.grid,origin=[(cx*w-.5)*PITCH,-cell,(cz*d-.5)*PITCH],dims=[10*w,6*h+2,10*d];
  const occupied=new Uint8Array(Math.ceil(dims.reduce((a,b)=>a*b)/8)),buckets=Array.from({length:w*d},()=>[]);
  const ids=[],marks=[];
  const reduced={...c,extent:'bounded'};
  for(const n of part){
    ids.push(n.id);if(n.mark)marks.push({id:markID(n,w,d,h),pos:[n.x*PITCH-1.13,n.y*LEVEL+1.43,n.z*PITCH+1.13]});
    const geom=geometry({nodes:[n]},reduced),bucket=buckets[n.x-cx*w+(n.z-cz*d)*w];
    for(let i=0;i<geom.length;i+=11){const b=geom.subarray(i,i+11),[x,y,z,dx,dy,dz,sx,sz]=b;
      bucket.push(b);
      const lower=(lo,k)=>Math.max(0,Math.floor((lo-origin[k])/cell)),upper=(hi,k)=>Math.min(dims[k]-1,Math.ceil((hi-origin[k])/cell)-1);
      for(let iz=lower(z-dz/2,2);iz<=upper(z+dz/2,2);iz++)for(let ix=lower(x-dx/2,0);ix<=upper(x+dx/2,0);ix++){
        const x0=Math.max(-dx/2,origin[0]+ix*cell-x)*sx,x1=Math.min(dx/2,origin[0]+(ix+1)*cell-x)*sx;
        const z0=Math.max(-dz/2,origin[2]+iz*cell-z)*sz,z1=Math.min(dz/2,origin[2]+(iz+1)*cell-z)*sz;
        for(let iy=lower(y-dy/2+Math.min(x0,x1)+Math.min(z0,z1),1);iy<=upper(y+dy/2+Math.max(x0,x1)+Math.max(z0,z1),1);iy++)bit(occupied,ix+dims[0]*(iz+dims[2]*iy));
      }
    }
  }
  // Omnidirectional finite-range landmark visibility, independent of camera yaw.
  // DDA traverses only columns intersected by the ray. Geometry is identical
  // to the renderer, including rails, glyphs, pillars, windows and ramp shear.
  const trees=buckets.map(hierarchy);
  const visible=new Uint8Array(Math.ceil(ids.length*marks.length/8));
  function los(n,m){const a=[n.x*PITCH,n.y*LEVEL+c.camera_height,n.z*PITCH],v=m.pos.map((s,i)=>s-a[i]);if(v[0]**2+v[1]**2+v[2]**2>c.far**2)return false;
    let ix=n.x-cx*w,iz=n.z-cz*d,tx=v[0]===0?Infinity:Math.abs(PITCH/(2*v[0])),tz=v[2]===0?Infinity:Math.abs(PITCH/(2*v[2]));const sx=Math.sign(v[0]),sz=Math.sign(v[2]),dx=tx*2,dz=tz*2;
    for(;;){if(blocked(trees[ix+iz*w],a,v,m.id))return false;
      if(Math.min(tx,tz)>=1)break;const x=tx<=tz,z=tz<=tx;if(x){ix+=sx;tx+=dx;}if(z){iz+=sz;tz+=dz;}
      if(ix<0||iz<0||ix>=w||iz>=d)break;
    }return true;
  }
  part.forEach((n,i)=>marks.forEach((m,j)=>{if(los(n,m))bit(visible,i*marks.length+j);}));
  return {chunk:[cx,cz],voxel_m:cell,origin,dims,occupied:packed(occupied),rooms:ids,landmarks:marks.map(m=>String(m.id-32)),visibility:packed(visible)};
}
