import { BAND_BOTTOM, BAND_HEIGHT, WIDTH } from '../foldlight/grid.js';
import { EAVE_HEIGHT, PLANK_DEPTH, RAIL, paperLantern } from './palace-geometry.js';
import { rigidWriter } from './palace-solids.js';

const UP=[0,1,0];
const normals=[[0,0,-1],[1,0,0],[0,0,1],[-1,0,0],UP,[0,-1,0]];

const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const near=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<1e-7);

// Clip already transformed structural surfaces. Do not invent a wall where a
// district ends: the adjacent district clips the very same surface at that plane.
function clippedPolygon(poly,lo,hi) {
  for(let k=0;k<3;k++) for(const [sign,plane] of [[1,lo[k]],[-1,hi[k]]]) {
    if(!poly.length) return [];
    const out=[];
    for(let i=0;i<poly.length;i++) {
      const a=poly[(i+poly.length-1)%poly.length],b=poly[i],va=(a[k]-plane)*sign,vb=(b[k]-plane)*sign;
      if((va<0)!==(vb<0)) {
        const t=va/(va-vb);out.push(a.map((n,j)=>j===k?plane:n+(b[j]-n)*t));
      }
      if(vb>=0) out.push(b);
    }
    poly=out.filter((p,i)=>!near(p,out[(i+out.length-1)%out.length]));
  }
  return poly;
}

function partWriter(mesh,p,origin) {
  const lo=[0,BAND_BOTTOM,0],hi=[WIDTH,BAND_BOTTOM+BAND_HEIGHT,WIDTH];
  const c=Math.round(Math.cos(p.yaw)),s=Math.round(Math.sin(p.yaw)),k=Math.round(Math.cos(p.roll)),m=Math.round(Math.sin(p.roll));
  const axes=[[c*k,m,-s*k],[-c*m,k,s*m],[s,0,c]];
  const center=[p.x,p.y,p.z].map((v,i)=>v-origin[i]);
  const vector=v=>center.map((_,i)=>v.reduce((n,t,j)=>n+t*axes[j][i],0));
  const pos=v=>vector(v).map((w,i)=>w+center[i]);
  function panel(verts,normal,material,shade,ray=false,walk=false) {
    const n=vector(normal),poly=clippedPolygon(verts.map(pos),lo,hi);
    for(let i=1;i<poly.length-1;i++) {
      const t=[poly[0],poly[i],poly[i+1]],a=t[1].map((v,j)=>v-t[0][j]),b=t[2].map((v,j)=>v-t[0][j]);
      if(Math.hypot(a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])<1e-7) continue;
      mesh.quad(t,material,shade,n);
      if(ray){mesh.skin(t);mesh.macroSkin(t);}
      if(walk && n[1]>.08) mesh.roofFooting([[t,n]]);
    }
  }
  function box(x,y,z,X,Y,Z,mat,shade,{macro=true,walk=true}={}) {
    if(X<=x||Y<=y||Z<=z) return;
    const a=pos([x,y,z]),b=pos([X,Y,Z]);
    const min=a.map((v,i)=>Math.min(v,b[i])),max=a.map((v,i)=>Math.max(v,b[i]));
    const L=min.map((v,i)=>clamp(v,lo[i],hi[i])),H=max.map((v,i)=>clamp(v,lo[i],hi[i]));
    if(H.some((v,i)=>v-L[i]<.001)) return;
    let mask=0;
    for(let d=0;d<6;d++){
      const i=normals[d].findIndex(x=>x!==0),sign=normals[d][i];
      if(sign<0?min[i]>=lo[i]-1e-7:max[i]<=hi[i]+1e-7) mask|=1<<d;
    }
    mesh.block(...L,...H,mat,shade,mask);mesh.obstruction(...L,...H);
    if(macro) mesh.macroBox(...L,...H);
    if(walk && max[1]<=hi[1]+1e-7) mesh.floor(L[0],L[2],H[0],H[2],H[1]);
  }
  function lantern(x,y,z,mount,S,hanging=true) {
    // Install each fixture wholly in one district; straddling ornamental
    // sockets stay empty, avoiding half fixtures and duplicate point lights.
    const a=pos([x-.20,Math.min(y-.05,mount),z-.20]),b=pos([x+.20,Math.max(y+.6,mount),z+.20]);
    if(a.some((v,i)=>Math.min(v,b[i])<lo[i]||Math.max(v,b[i])>=hi[i])) return;
    const writer=rigidWriter(mesh,center,vector);
    paperLantern(writer,center[0]+x,center[1]+y,center[2]+z,.93,hanging,center[1]+mount,S);
  }
  return {box,panel,lantern};
}

// The body envelope is an architectural constraint, not a solid collision box.
// Each 8 m bay owns two jambs, a clear doorway and a continuous timber lintel.
function body(w,p,S,shade) {
  const hx=p.sx/2,h=p.sy/2,hz=p.sz/2,post=.126,datum=Math.min(h*2,EAVE_HEIGHT)-h;
  for(const x of [-hx+post,hx-post]) for(const z of [-hz+post,hz-post])
    w.box(x-post,-h,z-post,x+post,h,z+post,S.lacquer,shade);
  for(let d=0;d<4;d++) {
    const alongX=(d&1)===0,length=2*(alongX?hx:hz),sign=d===0||d===3?-1:1,depth=alongX?hz:hx;
    const place=(a,y,b,Y,t,material,macro=true)=>{
      const at=sign*(depth-t/2);
      if(alongX) w.box(a,y,at-t/2,b,Y,at+t/2,material,shade,{macro});
      else w.box(at-t/2,y,a,at+t/2,Y,b,material,shade,{macro});
    };
    const start=-length/2+post*2,end=length/2-post*2,bays=Math.max(1,Math.ceil((end-start)/8));
    place(start,datum-.19,end,datum,.28,S.lacquer);
    if(h-datum>.24) place(start,h-.24,end,h,.28,S.beam);
    for(let i=0;i<bays;i++) {
      const a=start+i*(end-start)/bays,b=start+(i+1)*(end-start)/bays,mid=(a+b)/2,gap=Math.min(1.50,(b-a)*.30);
      const screen=(l,r)=>{
        if(r-l<.14) return;
        place(l,-h,r,-h+.28,.17,S.lacquer);place(l,-h+.28,r,datum-.19,.092,S.paper);
        if(h-datum>.4) place(l,datum,r,h-.24,.11,S.lattice);
      };
      screen(a,mid-gap);screen(mid+gap,b);
      if((i+d)%2===0) {
        const u=mid+gap-.32,v=sign*(depth-.40),mount=datum-.19;
        const from=Math.min(v-.055,sign*(depth-.12)),to=Math.max(v+.055,sign*(depth-.12));
        if(alongX) w.box(u-.046,mount,from,u+.046,mount+.060,to,S.lacquer,shade,{macro:false,walk:false});
        else w.box(from,mount,u-.046,to,mount+.060,u+.046,S.lacquer,shade,{macro:false,walk:false});
        w.lantern(alongX?u:v,mount-.68,alongX?v:u,mount,S);
      }
      if(i) place(a-post,-h,a+post,h,.26,S.lacquer);
      for(const u of [mid-gap,mid+gap]) place(u-.064,-h,u+.064,datum-.19,.22,S.beam);
    }
  }
}

function gallery(w,p,S,shade) {
  const alongX=p.sx>p.sz,half=(alongX?p.sx:p.sz)/2,side=(alongX?p.sz:p.sx)/2;
  const h=p.sy/2,place=(u,y,v,U,Y,V,mat)=>alongX?w.box(u,y,v,U,Y,V,mat,shade,{macro:false}):w.box(v,y,u,V,Y,U,mat,shade,{macro:false});
  const extent=Math.max(0,half-side-.35),spans=Math.max(1,Math.ceil(2*extent/1.76));
  for(const sign of [-1,1]) {
    const v=sign*(side-RAIL.inset),top=h+RAIL.top;
    for(let i=0;i<=spans;i++) {
      const u=-extent+2*extent*i/spans,r=RAIL.post;
      place(u-r,h,v-r,u+r,top,v+r,S.lacquer);
      if(i<spans) {
        const next=-extent+2*extent*(i+1)/spans;
        place(u+r,top-RAIL.depth,v-RAIL.radius,next-r,top,v+RAIL.radius,S.lacquer);
        place(u+r,h+.39,v-.038,next-r,h+.47,v+.038,S.beam);
      }
      if(i%5===2) w.lantern(alongX?u:v,top+.13,alongX?v:u,top,S,false);
    }
  }
}

function roof(w,p,S,shade) {
  const {sx,sy,sz}=p, ring=(x,y,z)=>[[-x,y,-z],[x,y,-z],[x,y,z],[-x,y,z]];
  const base=ring(sx*.5,-sy*.5,sz*.5), mid=ring(sx*.36,-sy*.12,sz*.39),crest=ring(sx*.05,sy*.5,sz*.34);
  const low=base.map(([x,y,z])=>[x,y+Math.min(.18,sy*.08),z]);
  for(let i=0;i<4;i++) {
    const j=(i+1)&3,n=normals[i];
    w.panel([base[i],base[j],low[j],low[i]],n,S.lacquer,shade,true,true);
    for(const [a,b] of [[low,mid],[mid,crest]]) {
      const run=Math.abs(i&1?a[j][0]-b[j][0]:a[j][2]-b[j][2]),rise=b[i][1]-a[i][1];
      w.panel([a[i],a[j],b[j],b[i]],[n[0]*rise,run,n[2]*rise],S.roof,shade,true,true);
    }
  }
  w.panel(crest,UP,S.roof,shade,true,true);
  w.panel(base,[0,-1,0],S.beam,shade,true,true);
}

export function* buildMacroGeometry(mesh,parts,origin,S) {
  for(let i=0;i<parts.length;i++) {
    const p=parts[i],w=partWriter(mesh,p,origin),hx=p.sx/2,h=p.sy/2,hz=p.sz/2,shade=clamp(Math.round(2+4*p.mood),0,7);
    switch(p.role){
      case 'body': body(w,p,S,shade);break;
      case 'roof': roof(w,p,S,shade);break;
      case 'floor': case 'deck': case 'tread': case 'landing': case 'gallery': {
        const depth=Math.min(p.sy,PLANK_DEPTH);
        w.box(-hx,h-depth,-hz,hx,h,hz,S.board,shade);
        if(p.role==='gallery') gallery(w,p,S,shade);
        if(p.sy>depth+.01) {
          const alongX=hx>hz,a=alongX?hx:hz,b=alongX?hz:hx,spread=Math.min(.32,b*.18);
          for(const pos of [-b*.58,b*.58]) {
            if(alongX) w.box(-a+.06,-h,pos-spread,a-.06,h-depth,pos+spread,S.beam,shade);
            else w.box(pos-spread,-h,-a+.06,pos+spread,h-depth,a-.06,S.beam,shade);
          }
        }
        break;
      }
      case 'rail':w.box(-hx,-h,-hz,hx,h,hz,S.lacquer,shade,{macro:false});break;
      case 'post':w.box(-hx,-h,-hz,hx,h,hz,S.lacquer,shade,{macro:false});break;
      case 'column':case 'girder':case 'bearing':case 'support':w.box(-hx,-h,-hz,hx,h,hz,S.beam,shade);break;
      case 'footing':w.box(-hx,-h,-hz,hx,h,hz,S.stone,shade);break;
      case 'spire':w.box(-hx,-h,-hz,hx,h,hz,S.brass,shade);break;
      default: throw new Error(`Unknown palace structural part: ${p.role}`);
    }
    if((i&7)===7) yield;
  }
}
