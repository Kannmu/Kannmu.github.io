// Y-up, indexed triangles. Only shared edges are portals, including on stacked floors.
export function navmesh(vertices, indices, maxClimb) {
  const edges=new Map();
  const triangles=[];
  for(let i=0;i<indices.length;i+=3) {
    const ids=indices.slice(i,i+3);
    const points=Array.from(ids,k=>vertices.slice(3*k,3*k+3));
    const links=points.map((a,j)=>{
      const b=points[(j+1)%3], c=points[(j+2)%3];
      const dx=b[0]-a[0], dz=b[2]-a[2];
      const cross=dx*(c[2]-a[2])-dz*(c[0]-a[0]);
      if(!cross) throw Error('Degenerate navigation triangle');
      const weight=(x,z)=>(dx*(z-a[2])-dz*(x-a[0]))/cross;
      const key=[ids[j],ids[(j+1)%3]].sort((u,v)=>u-v).join('/');
      const edge={dx,dz,weight,y:c[1],face:i/3,next:-1};
      const peer=edges.get(key);
      if(peer) {
        if(peer.next!==-1) throw Error('Non-manifold navigation mesh');
        peer.next=edge.face;
        edge.next=peer.face;
      } else edges.set(key,edge);
      return edge;
    });
    const height=(x,z)=>links.reduce((h,e)=>h+e.weight(x,z)*e.y,0);
    const contains=(x,z)=>links.every(e=>e.weight(x,z)>=-1e-6);
    triangles.push({links,height,contains,points});
  }
  function locate(x,y,z) {
    let best=maxClimb, result;
    triangles.forEach(({contains,height},face)=>{
      if(!contains(x,z))return;
      const h=height(x,z), error=Math.abs(h-y);
      if(error<=best){best=error;result={x,y:h,z,face};}
    });
    if(!result) throw Error('Off navigation mesh');
    return result;
  }
  function sweep(p,dx,dz){
    let {x,z,face}=p;
    for(let i=0;i<24;i++) {
      const t=triangles[face];
      let first=1, exit;
      for(const e of t.links) {
        const to=e.weight(x+dx,z+dz);
        if(to>=-1e-8)continue;
        const from=Math.max(0,e.weight(x,z));
        const fraction=from/(from-to);
        if(fraction<first){first=fraction;exit=e;}
      }
      x+=dx*first;
      z+=dz*first;
      if(!exit)break;
      dx*=1-first;
      dz*=1-first;
      if(exit.next!==-1) {
        face=exit.next;
      } else {
        const u=(dx*exit.dx+dz*exit.dz)/(exit.dx**2+exit.dz**2);
        dx=u*exit.dx;
        dz=u*exit.dz;
        if(dx*dx+dz*dz<1e-14)break;
      }
    }
    const y=triangles[face].height(x,z);
    if(Math.abs(y-p.y)<=maxClimb && triangles[face].contains(x,z))Object.assign(p,{x,y,z,face});
  }
  function move(p,dx,dz) {
    const n=Math.ceil(Math.hypot(dx,dz)/.05);
    for(let i=0;i<n;i++)sweep(p,dx/n,dz/n);
  }
  return {locate,move,triangles};
}
