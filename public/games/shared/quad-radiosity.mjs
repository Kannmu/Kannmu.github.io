// Diffuse finite-element transport for a bounded soup of opaque convex quads.
// Sweep parallel rays in both directions. Sampling projected area already
// accounts for cosine foreshortening; the two neighbouring hits on a ray
// see one another iff their coated sides face inwards. Store that link once
// and use it reciprocally in all Jacobi iterations.
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const length = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const unit = a => a.map(x => x / Math.hypot(...a));

// Optional irradiance(quad, u, v) integrates small sources at cell centres.
// A source sampled this way should not also be supplied as emission.
export function radiosity(quads, { sky, sun, direction, irradiance, pitch = .6, rays = 40, bounces = 5 }) {
  let cells = 0, radius = 0;
  const grids = quads.map(({v:[a,b,c,d]}) => {
    const width = Math.ceil(Math.max(length(a,b),length(d,c))/pitch);
    const height = Math.ceil(Math.max(length(a,d),length(b,c))/pitch);
    for (const p of [a,b,c,d]) radius = Math.max(radius,Math.hypot(...p));
    if (!height || !width) throw RangeError('Zero length patch');
    const start = cells;
    cells += width*height;
    return { start, width, height };
  });
  const count = new Uint32Array(cells), open = new Uint32Array(cells),
    solar = new Float32Array(cells), links = [];
  let edgeCount = 0;
  // Uninterrupted half-lines to the sky make up the environment term.
  // The separate, denser solar pass supplies just the first *outgoing*
  // bounce. The client can rasterize sharp direct shadows independently.
  function sweep(d,spacing,beam,jitter) {
    const tangent = Math.abs(d[1])>.999999 ? [1,0,0] : unit([d[2],0,-d[0]]);
    const across = [d[1]*tangent[2], d[2]*tangent[0]-d[0]*tangent[2], -d[1]*tangent[0]];
    const side = Math.ceil(2*radius/spacing)+4;
    const head = new Int32Array(side*side);
    let capacity = head.length, size = 0;
    let ids = new Int32Array(capacity), depths = new Float32Array(capacity), next = new Int32Array(capacity);
    const x = new Float64Array(4), y = new Float64Array(4), z = new Float64Array(4);
    function triangle(i,j,k,grid,front) {
      const ax=x[i], ay=y[i], az=z[i];
      const bx=x[j]-ax, by=y[j]-ay, bz=z[j]-az;
      const cx=x[k]-ax, cy=y[k]-ay, cz=z[k]-az;
      const det=bx*cy-by*cx;
      if(Math.abs(det)<1e-8) return;
      const x0=Math.ceil(Math.min(ax,x[j],x[k])), x1=Math.floor(Math.max(ax,x[j],x[k]));
      const y0=Math.ceil(Math.min(ay,y[j],y[k])), y1=Math.floor(Math.max(ay,y[j],y[k]));
      const {start,width,height}=grid;
      for(let t=y0;t<=y1;t++) for(let s=x0;s<=x1;s++) {
        const u=((s-ax)*cy-(t-ay)*cx)/det;
        if(u<0 || u>1) continue;
        const v=((t-ay)*bx-(s-ax)*by)/det;
        if(v<0 || u+v>1 || (i===2 && u===0)) continue;
        const h=az+u*bz+v*cz;
        const col=Math.min(width-1,Math.floor((i===0?u+v:1-u-v)*width));
        const row=Math.min(height-1,Math.floor((i===0?v:1-v)*height));
        const id=start+row*width+col, pixel=t*side+s;
        count[id]++;
        if(++size===capacity) {
          capacity*=2;
          const grow = a => { const b=new a.constructor(capacity); b.set(a); return b; };
          ids=grow(ids); depths=grow(depths); next=grow(next);
        }
        ids[size]=front*(id+1);
        depths[size]=h;
        let previous=0, node=head[pixel];
        while(node && depths[node]>h) { previous=node; node=next[node]; }
        if(previous) next[previous]=size;
        else head[pixel]=size;
        next[size]=node;
      }
    }
    for(let i=0;i<quads.length;i++) {
      const {v,n}=quads[i];
      for(let j=0;j<4;j++) {
        x[j]=dot(v[j],tangent)/spacing+side*.5+jitter;
        y[j]=dot(v[j],across)/spacing+side*.5+.391;
        z[j]=dot(v[j],d);
      }
      const front=dot(n,d)>0?1:-1;
      triangle(0,1,2,grids[i],front);
      triangle(2,3,0,grids[i],front);
    }
    for(let i=0;i<head.length;i++) {
      let node=head[i];
      if(!node) continue;
      if(ids[node]>0) open[ids[node]-1]++;
      if(beam) continue;
      while(next[node]) {
        const a=ids[node];
        node=next[node];
        const b=ids[node];
        if(a>=0 || b<=0) continue;
        const offset=edgeCount & 65535;
        if(!offset) links.push(new Uint32Array(131072));
        const batch=links[links.length-1];
        batch[offset*2]=-a-1;
        batch[offset*2+1]=b-1;
        edgeCount++;
      }
    }
  }
  const light = unit(direction);
  sweep(light,pitch*.19,true,.213);
  for(let i=0;i<grids.length;i++) {
    const { start,width,height }=grids[i], cosine=Math.max(0,dot(unit(quads[i].n),light));
    for(let k=start;k<start+width*height;k++) solar[k]=cosine*open[k]/Math.max(1,count[k]);
  }
  count.fill(0); open.fill(0);
  for(let i=0;i<rays;i++) {
    const y=(i+.5)/rays, r=Math.sqrt(1-y*y), a=i*2.39996322973;
    sweep([r*Math.cos(a),y,r*Math.sin(a)],pitch*.43,false,(i*.75488+.113)%1);
  }
  const rgb=new Float32Array(cells*3), flux=new Float32Array(cells*3), incident=new Float32Array(cells*3);
  for(let step=0;step<=bounces;step++) {
    incident.fill(0);
    if(step) for(let j=0;j<links.length;j++) {
      const batch=links[j], end=Math.min(65536,edgeCount-j*65536)*2;
      for(let k=0;k<end;k+=2) {
        const a=3*batch[k], b=3*batch[k+1];
        for(let c=0;c<3;c++) {
          incident[a+c]+=flux[b+c];
          incident[b+c]+=flux[a+c];
        }
      }
    }
    for(let j=0;j<grids.length;j++) {
      const {start,width,height}=grids[j], {albedo, emission}=quads[j];
      for(let k=start;k<start+width*height;k++) {
        const weight=1/Math.max(1,count[k]);
        const area = !step && irradiance ? irradiance(quads[j],
          ((k-start)%width+.5)/width, (Math.floor((k-start)/width)+.5)/height) : null;
        for(let c=0;c<3;c++) {
          const i=3*k+c;
          const e=(step?incident[i]:open[k]*sky[c])*weight+(area ? area[c] : 0);
          rgb[i]+=e;
          flux[i]=albedo[c]*(e+(step?0:solar[k]*sun[c])) + (!step && emission ? emission[c] : 0);
        }
      }
    }
  }
  return { grids, rgb };
}
