// Install the handler synchronously: a first message can arrive while a
// module worker is still awaiting its cache-versioned dependencies.
const suffix=new URL(import.meta.url).search;
const ready=Promise.all([
  import('../shared/ray-index.mjs'+suffix),
  import('../shared/quad-radiosity.mjs'+suffix),
]);
// Linear reflectances. Submerged paving returns considerably less red light.
const white = [.76,.755,.69];
const surfaces = [white, [.33,.67,.68], [.77,.71,.6], [.07,.31,.35], [.55,.55,.55], [0,0,0], white, [.69,.68,.63], [0,0,0]];
const norm = v => v.map(t=>t/Math.hypot(...v));
const delta = (a,b) => a.map((v,i)=>v-b[i]);
const cross = ([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];

export async function bake({ cells, air, aperture, sun }) {
  const [{rayIndex},{radiosity}]=await ready;
  const a=air.amber;
  const sky = [1.17+.77*a,1.54-.25*a,1.94-1.11*a].map(v=>v*(1-air.dusk*.63));
  const beam = [4.85+a,4.27-air.heat*.7-a,3.12-air.heat-a*1.35]
    .map(v=>aperture==='night'?0:v*(1-air.dusk*.89));
  const lamp = [16+14*a,19-6*a,17-13*a];
  const patches = [];
  for(const {faces,dx,dz} of cells) for(const f of faces) {
    const { v:[a,b,c,d],mat } = f;
    const n = cross(delta(c,a),delta(d,b));
    f.flip = dot(n,f.n)<0;
    f.n=norm(n).map(x=>f.flip?-x:x);
    if(mat===4) continue;
    f.albedo = mat===1 && a[1]>0 ? white : surfaces[mat];
    if(mat===5) f.emission=lamp;
    if(mat===8) f.emission=[.16,.24,.25];
    // Transport in common coordinates; return separate, rebased BVHs
    // and meshes for the audio and visibility traversals.
    const v=f.v.map(([x,y,z])=>[x+dx,y,z+dz]);
    patches.push({v,n:f.n,albedo:f.albedo,emission:f.emission,face:f});
  }
  const { grids, rgb } = radiosity(patches, { sun:beam, sky, direction:sun, pitch:.59, rays:44, bounces:6 });
  patches.forEach((p,i)=>{ p.face.grid=grids[i]; });
  return cells.map(({faces})=>encode(faces,rgb,beam,rayIndex));
}

function encode(faces,rgb,beam,rayIndex) {
  // Close the remaining doorways only in the solar depth pass. Without
  // the caps sun can enter through the far side of the adjoining tunnel.
  const surfaces=faces.filter(f=>f.mat!==8), caps=faces.filter(f=>f.mat===8);
  let vertices = 0, indices = 0;
  for(const f of surfaces) {
    const {width:w,height:h}=f.grid ?? {width:1,height:1};
    vertices+=(w+1)*(h+1); indices+=6*w*h;
  }
  // The lattice stores area averages. Integrate adjacent cells onto shared
  // mesh vertices, keeping discontinuities at folds and material changes.
  const data=new Float32Array((vertices+4*caps.length)*12), index=new Uint32Array(indices+6*caps.length);
  // Share angular and irradiance samples at tessellation seams, never
  // across a sharp edge. The thin spandrels above arches benefit most.
  const seams=new Map();
  let write=0, idx=0;
  for(const f of surfaces) {
    const [a,b,c,d]=f.v, {width:w,height:h,start}=f.grid ?? {width:1,height:1};
    const l=Math.hypot(...delta(b,a)), t=Math.hypot(...delta(d,a));
    for(let j=0;j<=h;j++) for(let i=0;i<=w;i++) {
      const u=i/w, v=j/h, k=write/12;
      for(let p=0;p<3;p++) data[write++]=(1-v)*(a[p]*(1-u)+b[p]*u)+v*(d[p]*(1-u)+c[p]*u);
      for(const n of f.n) data[write++]=n;
      for(let p=0;p<3;p++) {
        let sum=0, weight=0;
        if(f.grid) for(let y=Math.max(0,j-2);y<Math.min(h,j+2);y++) for(let x=Math.max(0,i-2);x<Math.min(w,i+2);x++) {
          const a=(x===i||x===i-1?1:.21)*(y===j||y===j-1?1:.21);
          sum+=a*rgb[3*(start+x+y*w)+p]; weight+=a;
        }
        data[write++]=weight ? sum/weight : .45;
      }
      if(i===0 || j===0 || i===w || j===h) {
        const base=k*12;
        const key=[f.mat,...[0,1,2].map(p=>Math.round(data[base+p]*1000))].join(':');
        let cluster=seams.get(key);
        if(!cluster) seams.set(key,cluster=[]);
        cluster.push(base);
      }
      data[write++]=f.mat;
      data[write++]=f.curved?f.u+u*l:0;
      data[write++]=f.curved?v*t:0;
      if(i<w && j<h) {
        const r=k+1, s=k+w+1;
        index[idx++]=k; index[idx++]=f.flip?s:r; index[idx++]=s+1;
        index[idx++]=k; index[idx++]=s+1; index[idx++]=f.flip?r:s;
      }
    }
  }
  for(const cluster of seams.values()) {
    if(cluster.length===1) continue;
    for(const i of cluster) {
      const matches=cluster.filter(j=>data[i+3]*data[j+3]+data[i+4]*data[j+4]+data[i+5]*data[j+5]>.84);
      if(matches.length<2) continue;
      for(let p=3;p<9;p++) {
        const mean=matches.reduce((s,j)=>s+data[j+p],0)/matches.length;
        for(const j of matches) data[j+p]=mean;
      }
    }
  }
  for(const f of caps){
    const a=write/12;
    for(const v of f.v) {data.set(v,write);write+=12;}
    index.set([a,a+1,a+2,a,a+2,a+3],idx); idx+=6;
  }
  const triangles=[];
  for(const {v:[a,b,c,d],mat} of surfaces) {
    if(mat!==4) triangles.push(...a,...b,...c,...a,...c,...d);
  }
  return { data, index, indices, beam, tree:rayIndex(triangles) };
}

if(typeof WorkerGlobalScope!=='undefined' && self instanceof WorkerGlobalScope) self.onmessage = async event => {
  const result=await bake(event.data);
  self.postMessage(result,result.flatMap(r=>[r.data.buffer,r.index.buffer,r.tree.nodes.buffer,r.tree.faces.buffer]));
};
