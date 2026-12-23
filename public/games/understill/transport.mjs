import { rayIndex, firstHit } from '../shared/ray-index.mjs';

// Integrate the narrow luminaires explicitly. Otherwise on a long throw
// only one or two of the sky quadrature directions hit the diffuser.
function luminaires(quads) {
  const lamps=[],mesh=[];
  for(const q of quads) {
    const {v:[a,b,c,d],emission,n}=q;
    mesh.push(...a,...b,...c,...c,...d,...a);
    if(!emission || (q.mat!==5 && q.mat!==8))continue;
    const width=Math.hypot(...a.map((v,i)=>v-b[i])),height=Math.hypot(...a.map((v,i)=>v-d[i]));
    const pieces=Math.ceil(width/.84),area=height*width/pieces;
    for(let i=0;i<pieces;i++){
      const u=(i+.5)/pieces;
      const center=a.map((v,k)=>(v+d[k])*.5+u*(b[k]-v));
      lamps.push({center,n,area,emission});
    }
    q.emission=undefined;
  }
  const tree=rayIndex(mesh);
  return ({v:[a,b,c,d],n},u,v)=>{
    const p=a.map((t,i)=>(1-v)*((1-u)*t+u*b[i])+v*((1-u)*d[i]+u*c[i]));
    const rgb=[0,0,0];
    for(const light of lamps){
      const x=light.center[0]-p[0],y=light.center[1]-p[1],z=light.center[2]-p[2];
      const ds=x*x+y*y+z*z;
      if(ds>324 || ds<.00001)continue;
      const l=light.n;
      const cos0=x*n[0]+y*n[1]+z*n[2],cos1=-x*l[0]-y*l[1]-z*l[2];
      if(cos0<=0||cos1<=0)continue;
      const flux=light.area*cos0*cos1/(ds*(Math.PI*ds+light.area));
      if(flux<.00019)continue;
      const distance=Math.sqrt(ds);
      if(firstHit(tree,p,[x/distance,y/distance,z/distance],distance-.002,.001))continue;
      for(let k=0;k<3;k++)rgb[k]+=light.emission[k]*flux;
    }
    return rgb;
  };
}

// Radiance transfer runs off the display thread. One texture atlas per chamber;
// the incident term excludes the sun's first hit (resolved at shadow-map resolution).
export function bake(radiosity, room, faces, quick=false) {
  const {w,d,h,sky,sun,light:direction,water}=room;
  const pitch = Math.max(.32, Math.sqrt((w*d*8+(w+d)*h*7)/39000))*(quick?1.65:1);
  const quads=faces.filter(q=>!q.detail).map(q=>{
    const y=q.v.reduce((s,v)=>s+v[1]*.25,0);
    if(y>=water) return q.emission?{...q}:q;
    return {...q,albedo:q.albedo.map((v,i)=>v*Math.exp((y-water)*[1.9,.32,.22][i]))};
  });
  // Neutral return from the other leg of each passage, never open sky.
  for(const {join:[x,y,z],r,height,side,dir} of room.ports){
    const p=side%2?[r,0,0]:[0,0,r];
    const a=[x-p[0],y,z-p[2]], b=[x+p[0],y,z+p[2]];
    const sign=side>=2?-dir:dir;
    quads.push({v:[a,b,[b[0],y+height,b[2]],[a[0],y+height,a[2]]],
      n:side%2?[0,0,sign]:[sign,0,0],albedo:[.45,.48,.47],emission:[.12,.12,.11]});
  }
  const irradiance=luminaires(quads);
  const {grids,rgb}=radiosity(quads,{pitch,sky,sun,direction,irradiance,rays:quick?22:72,bounces:quick?4:8});
  const stride=512;
  let x=0,y=0,row=0;
  for(const g of [...grids].sort((a,b)=>b.height-a.height)) {
    if(x+g.width+2>stride){y+=row; row=x=0;}
    g.x=x+1;g.y=y+1;
    x+=g.width+2; row=Math.max(row,g.height+2);
  }
  // Cross-patch reconstruction, including narrow arch facets. Reject samples
  // behind the tangent plane or with a different facing to avoid bleeding.
  const height=y+row, texels=new Uint8Array(stride*height*4);
  const bins=new Map(), cells=[];
  const hash=(i,j,k)=>(i*2048+j)*2048+k;
  const size=pitch*1.55;
  for(let k=0;k<quads.length;k++) {
    const {n,v:[a,b,c,d]}=quads[k],g=grids[k];
    const {width:W,height:H,start}=g;
    for(let j=0;j<H;j++) for(let i=0;i<W;i++){
      const u=(i+.5)/W, v=(j+.5)/H;
      const p=a.map((t,i)=>(1-v)*((1-u)*t+u*b[i])+v*((1-u)*d[i]+u*c[i]));
      const [x,y,z]=p.map(t=>Math.floor(t/size)),code=hash(x,y,z);
      const sample={p,n,x,y,z,index:3*(start+j*W+i),out:4*((g.y+j)*stride+g.x+i)};
      if(!bins.has(code)) bins.set(code,[]);
      bins.get(code).push(sample);
      cells.push(sample);
    }
  }
  for(const {p,n,x,y,z,out} of cells) {
    let r=0,g=0,b=0,total=0;
    for(let i=x-1;i<=x+1;i++) for(let j=y-1;j<=y+1;j++) for(let k=z-1;k<=z+1;k++) {
      const group=bins.get(hash(i,j,k));
      if(!group)continue;
      for(const a of group){
        const X=a.p[0]-p[0],Y=a.p[1]-p[1],Z=a.p[2]-p[2];
        const f=1-(X*X+Y*Y+Z*Z)/(size*size);
        if(f<=0 || Math.abs(X*n[0]+Y*n[1]+Z*n[2])>.13*pitch ||
           a.n[0]*n[0]+a.n[1]*n[1]+a.n[2]*n[2]<.875)continue;
        const w=f*f;
        total+=w;
        r+=w*rgb[a.index]; g+=w*rgb[a.index+1]; b+=w*rgb[a.index+2];
      }
    }
    texels[out]=Math.min(255,Math.round(Math.sqrt(r/total)*146));
    texels[out+1]=Math.min(255,Math.round(Math.sqrt(g/total)*146));
    texels[out+2]=Math.min(255,Math.round(Math.sqrt(b/total)*146));
    texels[out+3]=255;
  }
  for(const {x,y,width:W,height:H} of grids){
    for(let j=-1;j<=H;j++) for(let i=-1;i<=W;i++) {
      if(i>=0&&i<W&&j>=0&&j<H) continue;
      const t=4*((y+Math.max(0,Math.min(H-1,j)))*stride+x+Math.max(0,Math.min(W-1,i)));
      texels.copyWithin(4*((y+j)*stride+x+i),t,t+4);
    }
  }
  // The gutter of each cylindrical facet continues into its neighbour.
  // Filtering across an edge now sees the two adjacent irradiance samples.
  const ends=new Map();
  for(let k=0;k<quads.length;k++) {
    if(!quads[k].arc)continue;
    const g=grids[k],v=quads[k].v;
    for(const i of [0,1]){
      const key=[...v[i],...v[3-i]].map(x=>Math.round(x*1000)).join('/');
      const other=ends.get(key);
      const x=g.x+(i?g.width-1:0),sign=i?1:-1;
      if(other && other.h===g.height){
        for(let j=0;j<g.height;j++){
          const a=((g.y+j)*stride+x)*4,b=((other.y+j)*stride+other.x)*4;
          texels.copyWithin(a+4*sign,b,b+4);
          texels.copyWithin(b+4*other.sign,a,a+4);
        }
      } else ends.set(key,{x,sign,y:g.y,h:g.height});
    }
  }
  return {grids,width:stride,height,texels};
}

if(typeof WorkerGlobalScope!=='undefined') {
  const solver=import('../shared/quad-radiosity.mjs'+location.search);
  self.onmessage=async ({data:{room,faces,quick}})=>{
    const result=bake((await solver).radiosity,room,faces,quick);
    self.postMessage({id:room.id,result},[result.texels.buffer]);
  };
}
