// A height grid stores every reachable floor in a cell, ordered independently.
// The bake already includes body radius and head clearance. Heights are centimetres.
export function layeredFloor(buffer, { cellsPerMetre = 10, step = .26 } = {}) {
  const [width,height,ox,oy,layers] = new Int32Array(buffer,0,5);
  const cells = new Uint16Array(buffer,20);
  if (width<1 || height<1 || layers<1 || width*height*layers!==cells.length)
    throw new RangeError('Invalid floor grid');
  function sample(x,y,z) {
    const u=Math.floor(x*cellsPerMetre+ox), v=Math.floor(y*cellsPerMetre+oy);
    if (u<0 || u>=width || v<0 || v>=height) return;
    const first=(v*width+u)*layers;
    let best=step+.000001, floor;
    for(let k=0;k<layers;k++) {
      const h=cells[first+k]/100;
      if(!h)break;
      const d=Math.abs(z-h);
      if(d<best){best=d;floor=h;}
    }
    return floor;
  }
  // Short axis-separated sweeps cannot skip a wall or cut through a diagonal corner.
  function move(p,dx,dy) {
    const count=Math.ceil(Math.hypot(dx,dy)*cellsPerMetre*2);
    for(let i=0;i<count;i++){
      const x=p[0]+dx/count, y=p[1]+dy/count;
      const a=sample(x,p[1],p[2]);
      if(a!==undefined){p[0]=x;p[2]=a;}
      const b=sample(p[0],y,p[2]);
      if(b!==undefined){p[1]=y;p[2]=b;}
    }
  }
  return {sample,move};
}
