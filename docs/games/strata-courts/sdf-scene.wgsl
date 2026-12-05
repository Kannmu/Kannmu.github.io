struct Shape { c: vec4f, h: vec4f }
struct Frame { eye:vec4f, right:vec4f, up:vec4f, front:vec4f, ring:vec4i, size:vec4u, ripple:array<vec4f,4>, options:vec4f }
@group(0) @binding(0) var<uniform> cam:Frame;
@group(0) @binding(1) var<storage,read> table:array<u32>;
@group(0) @binding(2) var<storage,read> shapes:array<Shape>;
@group(0) @binding(4) var tiles:texture_3d<u32>;
@group(0) @binding(5) var chunks:texture_3d<i32>;
const INF=10000.;const BEVEL=.024;
fn ix(p:vec3u,n:u32)->u32{return p.x+n*(p.y+n*p.z);}
fn modulo(v:vec3i,n:i32)->vec3i{return ((v%n)+n)%n;}
fn chunkTex(cc:vec3i)->vec4i{return textureLoad(chunks,modulo(cc+cam.ring.xyz,9).xzy,0);}
fn chunkValid(c:vec4i,cc:vec3i)->bool{return all(c.xyz==modulo(cc+cam.ring.xyz,65536))&&c.w>0;}
fn tileAt(g:vec3i)->u32{return textureLoad(tiles,modulo(g+cam.ring.xyz*8,72).xzy,0).x;}
fn worldToLattice(p:vec3f)->vec3f{return p*.25+.5;}
fn latticeToWorld(g:vec3f)->vec3f{return g*4.-2.;}
fn worldToCell(p:vec3f)->vec3i{return vec3i(floor(worldToLattice(p)));}
fn cellOrigin(g:vec3i)->vec3f{return latticeToWorld(vec3f(g));}
fn tileId(w:u32)->u32{return max(w&1023u,1u)-1u;}
fn tileTurn(w:u32)->u32{return (w>>10u)&3u;}
fn tileMirror(w:u32)->bool{return (w&4096u)!=0u;}
fn tileMicro(w:u32)->u32{return w>>13u;}
fn spin(v:vec3f,w:u32)->vec3f{
  var p=v;
  switch tileTurn(w) {case 1u:{p=vec3f(v.z,v.y,-v.x);}case 2u:{p=vec3f(-v.x,v.y,-v.z);}case 3u:{p=vec3f(-v.z,v.y,v.x);}default:{}}
  if(tileMirror(w)){p.x=-p.x;}return p;
}
fn turn(p:vec3f,w:u32)->vec3f{return 2.+spin(p-2.,w);}
fn inverseWord(w:u32)->u32{return select(((4u-tileTurn(w))&3u)<<10u,w,tileMirror(w));}
fn ray(uv:vec2f)->vec3f{return normalize(cam.front.xyz+cam.right.xyz*((uv.x*2.-1.)*cam.right.w)+cam.up.xyz*((1.-2.*uv.y)*cam.up.w));}
fn dressed(s:Shape,w:u32)->Shape{var p=s;if(s.c.w==3.){p.h.w+=.006*f32(tileMicro(w)&3u);}return p;}
fn sdBox(b:vec3f)->f32{return length(max(b,vec3f(0.)))+min(max(b.x,max(b.y,b.z)),0.);}
fn sdSection(d:vec2f)->f32{return length(max(d,vec2f(0.)))+min(max(d.x,d.y),0.);}
fn smoothUnion(a:f32,b:f32,k:f32)->f32{let e=max(k-abs(a-b),0.);return min(a,b)-e*e/(4.*k);}
fn bandD(r:f32,y:f32,h:f32,rad:f32)->f32{return sdSection(vec2f(r-rad,abs(y)-h)+BEVEL)-BEVEL;}
fn stairD(y:f32,z:f32,shift:f32)->f32{
  let k=4.-z;let base=shift;let run=4./25.;let rise=1./6.;
  let j=clamp(round((k*run+(y-base)*rise)/(run*run+rise*rise)),0.,24.);
  var d=INF;
  for(var m=max(0.,j-1.);m<=min(24.,j+1.);m+=1.){
    let u=k-m*run;let v=y-base-m*rise;
    d=min(d,length(vec2f(u-clamp(u,0.,run),v)));
    if(m>0.){d=min(d,length(vec2f(u,v-clamp(v,-rise,0.))));}
  }
  let top=base+clamp(floor(k*6.25),0.,24.)/6.;
  return max(select(-d,d,y>top),(base+k-.42-y)*.707106781);
}
// Signed solid shared with sdf-kit. Weld only removes interior clipping faces
// while differentiating a joined surface, never while intersecting it.
fn density(s:Shape,q:vec3f,weld:vec3<bool>)->f32{
  let h=s.h.xyz;let b=select(abs(q)-h,vec3f(-INF),weld);let outer=sdBox(b);let p=s.c.xyz+q;let arg=s.h.w;
  let k=u32(s.c.w);
  if(k==0u||k==7u){return outer;}
  if(k==3u){let r=length(q.xz);var d=bandD(r,q.y,h.y,arg);
    for(var j=0u;j<2u;j++){
      let e=select(.075,.135,j==1u);let rad=select(.32,.255,j==1u);
      d=smoothUnion(d,min(bandD(r,q.y+h.y-e,e,rad),bandD(r,q.y-h.y+e,e,rad)),BEVEL);
    }
    let beam=sdBox(vec3f(abs(q.x)-.32,abs(q.y-h.y+.055)-.055,abs(q.z)-.32)+BEVEL)-BEVEL;
    return max(smoothUnion(d,beam,BEVEL),outer);
  }
  if(k==4u){return max(outer,stairD(p.y,p.z,arg));}
  if(k==18u){let y=p.y-(arg+4.-p.z);return max(outer,max(y-.80,-y-.42)*.707106781);}
  if(k==11u){let u=select(q.x,q.z,abs(arg)>1.5)*sign(arg)+BEVEL*.5;return max(outer,smoothUnion(u,q.y+BEVEL*.5,BEVEL));}
  if(k==1u||k==2u||k==14u||k==15u){
    let rib=k>=14u;let cross=select(q.xz,q.zx,k==2u||k==15u);
    let rise=max(0.,q.y-h.y+select(.27,.26,rib)+arg);let r=length(vec2f(cross.x,rise));
    var d=arg-r;if(rib){d=max(d,r-arg-.26);}else if(h.x==2.&&h.z==2.){d=max(d,arg-length(vec2f(cross.y,rise)));}
    return max(outer,d);
  }
  let bevel=select(BEVEL,.015,k==8u);
  let boundary=select(s.c.xyz-h<=vec3f(0.),s.c.xyz+h>=vec3f(4.),q>=vec3f(0.));
  let rounded=max(outer,sdBox(b+select(vec3f(bevel),vec3f(0.),boundary))-bevel);
  if(k==13u){let t=select(vec3f(0,0,.032),vec3f(.032,0,0),h.x<h.z);let body=sdBox(b+t);
    let cap=max(rounded,s.c.y+h.y-.11-p.y);return max(rounded,smoothUnion(body,cap,BEVEL));}
  return rounded;
}
struct Hit {t:f32,op:u32,word:u32,q:vec3f,cell:vec3i}
override TRACK_TRACE:bool=false;
var<private> traceFlags:u32;
var<private> traceSteps:u32;
var<private> traceEntry:f32;
fn under(v:f32,d:f32)->vec2f{
  if(abs(d)<1e-8){return select(vec2f(INF,-INF),vec2f(-INF,INF),v<=0.);}
  let t=-v/d;return select(vec2f(t,INF),vec2f(-INF,t),d>0.);
}
fn intersectSpan(a:vec2f,b:vec2f)->vec2f{return vec2f(max(a.x,b.x),min(a.y,b.y));}
// Away from a second bevelled edge, a dressed slab coincides with its
// bounding box. Ignore clipped lattice edges just as density() does.
fn slabFlat(s:Shape,q:vec3f)->bool{
  let h=s.h.xyz;let clip=select(s.c.xyz-h<=vec3f(0.),s.c.xyz+h>=vec3f(4.),q>=vec3f(0.));
  let edge=(abs(q)>h-vec3f(BEVEL+.0008))&!clip;
  return !any(edge&edge.yzx);
}
// Interval in a half-cylinder with vertical jambs: union the circular disk
// with the downward throat. Both are convex and overlap at the spring.
fn archSpan(p:vec2f,v:vec2f,r:f32,inner:bool)->vec2f{
  let miss=vec2f(INF,-INF);let rr=r*r;let vv=dot(v,v);
  if(vv<1e-16){let d=dot(vec2f(p.x,max(p.y,0.)),vec2f(p.x,max(p.y,0.)));return select(miss,vec2f(-INF,INF),d<rr||(!inner&&d==rr));}
  if(inner&&v.x==0.&&abs(p.x)==r){return miss;}
  var ab=intersectSpan(intersectSpan(under(p.x-r,v.x),under(-p.x-r,-v.x)),under(p.y,v.y));
  let det=p.x*v.y-p.y*v.x;let disc=rr*vv-det*det;
  if(disc>=0.){let root=sqrt(disc);let disk=(-dot(p,v)+vec2f(-root,root))/vv;
    if(ab.x>ab.y){return disk;}ab=vec2f(min(ab.x,disk.x),max(ab.y,disk.y));}
  return ab;
}
fn leaveHole(t:f32,h:vec2f)->f32{return select(t,h.y,t>h.x&&t<h.y);}
fn section(s:Shape,q:vec3f,v:vec3f,span:vec2f)->f32{
  if(s.c.w==4.||s.c.w==18.){
    let p=q+s.c.xyz;let base=s.h.w;let slope=p.y-(base+4.-p.z);let dy=v.y+v.z;
    var ab=intersectSpan(span,under(-slope-.42,-dy));
    if(s.c.w==18.){ab=intersectSpan(ab,under(slope-.80,dy));return select(INF,ab.x,ab.x<=ab.y);}
    if(ab.y<ab.x){return INF;}
    let ja=clamp(floor((4.-fma(v.z,ab.x,p.z))*6.25),0.,24.);let jb=clamp(floor((4.-fma(v.z,ab.y,p.z))*6.25),0.,24.);
    var best=INF;
    for(var j=min(ja,jb);j<=max(ja,jb);j+=1.){
      let z0=4.-(j+1.)*(4./25.);let z1=4.-j*(4./25.);
      let z=intersectSpan(under(z0-p.z,-v.z),under(p.z-z1,v.z));
      let hit=intersectSpan(intersectSpan(ab,z),under(p.y-base-j/6.,v.y));
      if(hit.x<=hit.y){best=min(best,hit.x);}
    }
    return best;
  }
  if(s.c.w==0.||s.c.w==7.||(s.c.w==9.&&slabFlat(s,fma(v,vec3f(span.x),q)))){return span.x;}
  let k=u32(s.c.w);
  if(k==1u||k==2u||k==14u||k==15u){
    let rib=k>=14u;let zx=k==2u||k==15u;let r=s.h.w;
    let p=vec2f(select(q.x,q.z,zx),q.y-s.h.y+select(.27,.26,rib)+r);let d=vec2f(select(v.x,v.z,zx),v.y);
    var ab=span;if(rib){ab=intersectSpan(ab,archSpan(p,d,r+.26,false));}
    let h=archSpan(p,d,r,true);var t=leaveHole(ab.x,h);
    if(!rib&&s.h.x==2.&&s.h.z==2.){let j=archSpan(vec2f(select(q.z,q.x,zx),p.y),vec2f(select(v.z,v.x,zx),v.y),r,true);t=leaveHole(leaveHole(t,j),h);}
    return select(INF,t,t<=ab.y);
  }
  var t=span.x;
  for(var n=0u;n<96u;n++){
    let d=density(s,fma(v,vec3f(t),q),vec3<bool>(false));
    if(d<=.000024){return t;}
    t+=d;if(t>span.y){break;}
  }
  return INF;
}
fn trace(ro:vec3f,rd:vec3f,far:f32,solid:bool)->Hit{
  let track=TRACK_TRACE&&!solid;
  if(track){traceFlags=0u;traceSteps=0u;traceEntry=0.;}
  let moving=abs(rd)>vec3f(1e-8);let inv=1./select(vec3f(1.),rd,moving);var t=0.;let lattice=worldToLattice(ro);
  var g=vec3i(select(floor(lattice),ceil(lattice)-1.,rd<vec3f(0.)));var entered=vec3<bool>(false);
  for(var i=0u;i<128u&&t<far;i++){
    let cc=g>>vec3u(3);let c=chunkTex(cc);let resident=chunkValid(c,cc);var span=32.;var cell=cc;var word=0u;
    if(resident){span=16.;cell=g>>vec3u(2);let o=vec3u(cell)&vec3u(1);
      if((u32(c.w)&(1u<<(o.x+2u*o.z+4u*o.y)))!=0u){span=4.;cell=g;word=tileAt(g);}}
    let origin=vec3f(cell)*span-2.;let local=select(clamp(fma(rd,vec3f(t),ro-origin),vec3f(0.),vec3f(span)),select(vec3f(span),vec3f(0.),rd>vec3f(0.)),entered);
    let edge=origin+select(vec3f(0.),vec3f(span),rd>vec3f(0.));let edges=select(vec3f(INF),(edge-ro)*inv,moving);let exitT=min(edges.x,min(edges.y,edges.z));let stop=min(far,exitT)-t;
    if(track){traceSteps++;if(stop>0.){traceFlags|=select(1u,0u,resident)|select(0u,2u,word>=2u);}}
    if(tileId(word)>0u){let id=tileId(word)*4u;let start=table[id];let end=start+table[id+1u];let u=turn(local,word);let v=spin(rd,word);
      let movingLocal=abs(v)>vec3f(1e-8);let iv=1./select(vec3f(1.),v,movingLocal);var best=stop+.000004;var found=0u;
      for(var m=start;m<end;m++){let op=table[m];let s=shapes[op];if(solid&&s.c.w==7.){continue;}
        let q=u-s.c.xyz;let h=s.h.xyz;if(any((abs(q)>h)&!movingLocal)){continue;}
        let a=(-h-q)*iv;let b=(h-q)*iv;let lo=select(vec3f(-INF),min(a,b),movingLocal);let hi=select(vec3f(INF),max(a,b),movingLocal);
        let ab=vec2f(max(0.,max(lo.x,max(lo.y,lo.z))),min(best,min(hi.x,min(hi.y,hi.z))));if(ab.y<ab.x){continue;}
        let d=section(dressed(s,word),q,v,ab);if(d<best){best=d;found=op+1u;if(d==0.){break;}}}
      if(found!=0u){if(track){traceEntry=best;}return Hit(t+best,found-1u,word,fma(v,vec3f(best),u-shapes[found-1u].c.xyz),g);}}
    if(exitT>=far){break;}t=exitT;let width=i32(span*.25);let base=cell*width;let at=worldToLattice(fma(rd,vec3f(t),ro));
    let inside=clamp(vec3i(select(floor(at),ceil(at)-1.,rd<vec3f(0.))),base,base+width-1);
    entered=edges==vec3f(exitT);g=select(inside,select(base-1,base+width,rd>vec3f(0.)),entered);
  }
  return Hit(far,0u,0u,vec3f(0),vec3i(0));
}
fn occupied(w:u32,u:vec3f,water:bool)->bool{
  if(tileId(w)==0u){return false;}let id=tileId(w)*4u;let start=table[id];let end=start+table[id+1u];
  for(var i=start;i<end;i++){let s=shapes[table[i]];let q=u-s.c.xyz;
    if((s.c.w==7.)!=water||any(abs(q)>s.h.xyz+.00016)){continue;}
    if(density(dressed(s,w),q,vec3<bool>(false))<=.00016){return true;}}
  return false;
}
fn clipAxes(s:Shape,q:vec3f,edge:vec3<bool>)->vec3<bool>{return abs(abs(q)-s.h.xyz)<vec3f(.0008);}
fn clipJoin(h:Hit,p:vec3f,u:vec3f,reverse:u32,water:bool,i:u32,edge:bool)->u32{
  var side=vec3f(0.);if(!edge){side[i]=select(-1.,1.,h.q[i]>0.);return select(1u,2u,occupied(h.word,p+.0012*side,water));}
  side[i]=select(-1.,1.,p[i]>2.);let step=spin(side,reverse);let g=h.cell+vec3i(step);let cc=g>>vec3u(3);
  if(!chunkValid(chunkTex(cc),cc)){return 5u;}let w=tileAt(g);let next=clamp(u-3.9988*step,vec3f(0.),vec3f(4.));
  return select(4u,3u,occupied(w,turn(next,w),water));
}
fn normal(h:Hit,rd:vec3f)->vec3f{
  let s=dressed(shapes[h.op],h.word);let q=h.q;let e=vec2f(.0004,0);let reverse=inverseWord(h.word);let p=q+s.c.xyz;
  let edge=min(p,4.-p)<vec3f(.0008);let clip=clipAxes(s,q,edge);
  if((s.c.w==0.||s.c.w==7.||(s.c.w==9.&&slabFlat(s,q)))&&h.t>.0012&&!any(clip&edge)){
    let axis=select(vec3f(0.),sign(q),clip);let n=spin(axis,reverse);
    if(dot(axis,axis)==1.&&dot(n,rd)<-.0001){return n;}}
  var weld=vec3<bool>(false);if(any(clip)){let u=turn(p,reverse);
    for(var i=0u;i<3u;i++){if(clip[i]){let join=clipJoin(h,p,u,reverse,s.c.w==7.,i,edge[i]);weld[i]=join==2u||join==3u;}}}
  let g=vec3f(density(s,q+e.xyy,weld)-density(s,q-e.xyy,weld),density(s,q+e.yxy,weld)-density(s,q-e.yxy,weld),density(s,q+e.yyx,weld)-density(s,q-e.yyx,weld));
  let n=spin(g,reverse);return select(-rd,normalize(n),dot(n,n)>1e-14);
}
