import { rotate } from './basin.mjs';

// Each projected wall is a segment with a vertical interval. Check it at
// the foot and shoulder, even if an upper landing shares the same x,z.
export function footing(faces) {
  const bins = new Map(), stride=4096;
  for(const {v,n,detail,wedge} of faces) {
    if(detail)continue;
    const floor=n[1]>.9999;
    if(!floor && Math.abs(n[1])>.0001)continue;
    const xs=v.map(p=>p[0]),ys=v.map(p=>p[1]),zs=v.map(p=>p[2]);
    const l=Math.min(...xs),r=Math.max(...xs),b=Math.min(...zs),f=Math.max(...zs);
    const low=Math.min(...ys), high=Math.max(...ys);
    const [x,,z]=v[0], end=!floor && v[1][1]!==v[0][1] && v[1][0]===x && v[1][2]===z?v[3]:v[1];
    const dx=end[0]-x,dz=end[2]-z;
    const lengthSq=dx*dx+dz*dz;
    const shape={polygon:wedge?v:null,floor,l,r,b,f,low,high,x,z,dx,dz,lengthSq};
    for(let i=Math.floor(l-.3);i<=r+.3;i++)for(let j=Math.floor(b-.3);j<=f+.3;j++) {
      const k=i*stride+j;
      if(!bins.has(k)) bins.set(k,[]);
      bins.get(k).push(shape);
    }
  }
  return (x,z,feet,height=1.76,previous)=>{
    const bin=bins.get(Math.floor(x)*stride+Math.floor(z));
    if(!bin)return;
    let ground=-Infinity;
    for(const v of bin) {
      if(!v.floor || v.high>feet+.206 || v.high<=ground) continue;
      if(x<v.l-1e-5 || x>v.r+1e-5 || z<v.b-1e-5 || z>v.f+1e-5)continue;
      if(v.polygon && v.polygon.some(([X,,Z],i)=>{
        const [U,,V]=v.polygon[(i+1)%4];
        return (U-X)*(z-Z)-(V-Z)*(x-X)>1e-6;
      }))continue;
      ground=v.high;
    }
    if(!Number.isFinite(ground))return;
    for(const v of bin) {
      if(v.floor||v.high<ground+.207||v.low>ground+height||!v.lengthSq)continue;
      // Do not trap a descending player against the riser just left.
      if(v.high<=feet+.002&&v.high>ground)continue;
      const x0=x-v.x,z0=z-v.z;
      const t=Math.max(0,Math.min(1,(x0*v.dx+z0*v.dz)/v.lengthSq));
      const d2=(x0-t*v.dx)**2+(z0-t*v.dz)**2;
      if(d2>=.205**2)continue;
      if(previous){
        // After a drop the capsule may already touch the lip. Permit only
        // motion that separates it from the wall without crossing the plane.
        const a=previous[0]-v.x,b=previous[2]-v.z;
        const u=Math.max(0,Math.min(1,(a*v.dx+b*v.dz)/v.lengthSq));
        if((a-u*v.dx)**2+(b-u*v.dz)**2<=d2+1e-8 &&
           (a*v.dz-b*v.dx)*(x0*v.dz-z0*v.dx)>=0)continue;
      }
      return;
    }
    return ground;
  };
}

export function approach(p,x,z) {
  let nearest,dist=Infinity;
  for(const port of p.ports){
    const [u,,v]=rotate(-port.side,x,0,z);
    const range=Math.hypot(u-port.u,Math.max(0,v+port.radius));
    if(range<dist){dist=range;nearest=port;}
    if(-v>=port.radius && -v<=port.end+.1 && Math.abs(u)<=Math.abs(port.u)+port.r+.1)
      return {port,pass:-v>=port.end-2*port.r && u*port.dir<0,dist:0};
  }
  return {port:nearest,pass:false,dist};
}

// Test the two axes separately for contact sliding. A crossed join rebases
// the walker, its water ripples and the source locations in the same frame.
export function walk(room,position,dx,dz,adjacent,onCross=()=>{}) {
  const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.063));
  for(let i=0;i<n;i++)for(let axis=0;axis<2;axis++){
    if(!(axis?dz:dx))continue;
    let [x,y,z]=position;
    if(axis)z+=dz/n;else x+=dx/n;
    const {pass,port}=approach(room.plan,x,z);
    let next=room,edge;
    if(pass) {
      edge=adjacent(port);
      if(!edge)continue;
      next=edge.room;
      x-=edge.shift[0];y-=edge.shift[1];z-=edge.shift[2];
    }
    const floor=next.ground(x,z,y,1.76,pass?null:position);
    if(floor===undefined)continue;
    position[0]=x;position[1]=floor;position[2]=z;
    if(pass){onCross(edge);room=next;}
  }
  return room;
}
