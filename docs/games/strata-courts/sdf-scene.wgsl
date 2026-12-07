struct Shape { c:vec4f, h:vec4f }
struct Frame { eye:vec4f, right:vec4f, up:vec4f, front:vec4f, ring:vec4i, size:vec4u, ripple:array<vec4f,4>, options:vec4f, worldChunk:vec4i }
@group(0) @binding(0) var<uniform> cam:Frame;
@group(0) @binding(1) var<storage,read> table:array<u32>;
@group(0) @binding(2) var<storage,read> shapes:array<Shape>;
@group(0) @binding(4) var tiles:texture_3d<u32>;
@group(0) @binding(5) var chunks:texture_3d<i32>;
const INF=1e20;const BEVEL=.018;
fn ix(p:vec3u,n:u32)->u32{return p.x+n*(p.y+n*p.z);}
fn modulo(v:vec3i,n:i32)->vec3i{return ((v%n)+n)%n;}
// ring.xyz is reduced modulo lcm(9,65536) on the CPU. A positive multiple
// keeps signed local rays on the correct side of the wrap with one unsigned mod.
fn chunkTex(cc:vec3i)->vec4i{return textureLoad(chunks,(vec3u(cc+cam.ring.xyz+589824)%9u).xzy,0);}
fn chunkValid(c:vec4i,cc:vec3i)->bool{return all(c.xyz==((cc+cam.ring.xyz)&vec3i(65535)))&&c.w>0;}
fn tileAt(g:vec3i)->u32{return textureLoad(tiles,(vec3u(g+cam.ring.xyz*8+4718592)%72u).xzy,0).x;}
fn worldToLattice(p:vec3f)->vec3f{return p*.25+.5;}
fn latticeToWorld(g:vec3f)->vec3f{return g*4.-2.;}
fn worldToCell(p:vec3f)->vec3i{return vec3i(floor(worldToLattice(p)));}
fn cellOrigin(g:vec3i)->vec3f{return latticeToWorld(vec3f(g));}
fn tileId(w:u32)->u32{return max(w&1023u,1u)-1u;}
fn tileTurn(w:u32)->u32{return (w>>10u)&3u;}
fn tileMirror(w:u32)->bool{return (w&4096u)!=0u;}
fn tileMicro(w:u32)->u32{return w>>13u;}
fn spin(v:vec3f,w:u32)->vec3f{
  let r=tileTurn(w);let odd=(r&1u)!=0u;let u=select(v,v.zyx,odd);
  return vec3f(select(u.x,-u.x,((r>=2u)!=tileMirror(w))),u.y,select(u.z,-u.z,(r==1u||r==2u)));
}
fn turn(p:vec3f,w:u32)->vec3f{return 2.+spin(p-2.,w);}
fn inverseWord(w:u32)->u32{return select(((4u-tileTurn(w))&3u)<<10u,w,tileMirror(w));}
fn ray(uv:vec2f)->vec3f{return normalize(cam.front.xyz+cam.right.xyz*((uv.x*2.-1.)*cam.right.w)+cam.up.xyz*((1.-2.*uv.y)*cam.up.w));}
fn dressed(s:Shape,w:u32)->Shape{return s;}
fn sdBox(b:vec3f)->f32{return length(max(b,vec3f(0.)))+min(max(b.x,max(b.y,b.z)),0.);}
fn sdSection(d:vec2f)->f32{return length(max(d,vec2f(0.)))+min(max(d.x,d.y),0.);}
fn smoothUnion(a:f32,b:f32,k:f32)->f32{let e=max(k-abs(a-b),0.);return min(a,b)-e*e/(4.*k);}
fn realFaces(s:Shape,q:vec3f)->vec3<bool>{return select((s.c.xyz+s.h.xyz<vec3f(3.999999)),(s.c.xyz-s.h.xyz>vec3f(.000001)),q<vec3f(0.));}
fn slabFlat(s:Shape,q:vec3f)->bool{let e=(abs(q)>s.h.xyz-BEVEL)&realFaces(s,q);return !any(e&e.yzx);}
fn treadD(y:f32,z:f32,base:f32)->f32{
  let run=4./12.;let rise=2./12.;let k=4.-z;let j=clamp(round((k*run+(y-base-rise)*rise)/(run*run+rise*rise)),0.,11.);
  var d=INF;for(var m=max(0.,j-1.);m<=min(11.,j+1.);m+=1.){
    let uv=vec2f(k-m*run,y-base-(m+1.)*rise);d=min(d,length(uv-vec2f(clamp(uv.x,0.,run),0.)));
    if(m>0.){d=min(d,length(uv-vec2f(0.,clamp(uv.y,-rise,0.))));}}
  let top=base+(clamp(floor(k/run),0.,11.)+1.)*rise;return select(-d,d,y>top);
}
fn density(s:Shape,q:vec3f,weld:vec3<bool>)->f32{
  let h=s.h.xyz;let b=select(abs(q)-h,vec3f(-INF),weld);let outer=sdBox(b);let p=s.c.xyz+q;let arg=s.h.w;let k=u32(s.c.w);
  if(k==0u||k==9u){let d=select(vec3f(-INF),b,realFaces(s,q));return max(outer,(max(d.x+d.y,max(d.y+d.z,d.x+d.z))+BEVEL)*.707106781);}
  if(k==19u||k==20u){let a=select(q.xz,q.zx,k==20u);let half=select(h.z,h.x,k==20u);let R=abs(arg);
    let depth=select(sign(arg)*a.y,abs(a.y),half>.25)-half+.18;
    return max(outer,min(depth,R-length(vec2f(a.x,max(0.,q.y-h.y+.16+R)))));}
  if(k==8u){return max(outer,arg-length(q.xz));}
  if(k==15u||k==16u){let len=length(vec3f(q.x,q.y+h.y,q.z));let shell=max(len-arg,arg-.22-len);
    return max(outer,max(shell,select(-INF,.56-length(q.xz),k==16u)));}
  if(k==7u){return outer;}if(k==17u){return max(p.y,max(b.x,b.z));}
  if(k==3u){let r=length(q.xz);let ends=u32(arg);var d=sdSection(vec2f(r-.42,b.y));
    if((ends&1u)!=0u){d=min(d,sdBox(vec3f(b.x,max(b.y,q.y+h.y-.24),b.z)));}
    if((ends&2u)!=0u){let y=clamp(q.y,h.y-.26,h.y);let f=-smoothUnion(0.,-.55*(y-h.y+.19),.035);
      d=min(d,sdSection(vec2f((r-sqrt(.42*.42+.84*f))/1.15,max(h.y-.26-q.y,q.y-h.y))));}return d;
  }
  if(k==4u||k==18u){let slope=p.y-arg-.5*(4.-p.z);var top=(slope-.96)*.89442719;if(k==4u){top=treadD(p.y,p.z,arg);}return max(outer,max(top,(-slope-.36)*.89442719));}
  if(k==11u){let a=abs(fract(p.xz)-.5)-.39;return max(outer,-max(max(a.x,a.y),q.y+h.y-.30));}
  let zx=k==2u||k==6u||k==13u;let axes=select(q.xz,q.zx,zx);let rise=max(0.,q.y-h.y+select(.16,.32,k==12u||k==13u)+arg);let radius=length(vec2f(axes.x,rise));
  if(k==12u||k==13u){let depth=abs(axes.y);let half=select(h.z,h.x,zx);var d=INF;
    for(var j=0u;j<3u;j++){let f=f32(j);d=min(d,max(max(select(-INF,half*f/3.-depth,j>0u),depth-half*(f+1.)/3.),arg+.1*f-radius));}return max(outer,d);}
  var d=arg-radius;if(k==10u||k==14u){d=max(d,arg-length(vec2f(q.z,rise)));}if(k==14u){d=max(d,.98-max(abs(q.x),abs(q.z)));}return max(outer,d);
}
struct Hit {t:f32,op:u32,word:u32,q:vec3f,cell:vec3i}
fn surfaceMaterial(h:Hit)->u32{let k=shapes[h.op].c.w;return select(select(0u,1u,k==3.),2u,k==7.);}
override TRACK_TRACE:bool=false;
var<private> traceFlags:u32;var<private> traceSteps:u32;var<private> traceEntry:f32;
fn under(v:f32,d:f32)->vec2f{if(d==0.){return select(vec2f(INF,-INF),vec2f(-INF,INF),v<=0.);}let t=-v/d;return select(vec2f(t,INF),vec2f(-INF,t),d>0.);}
fn intersectSpan(a:vec2f,b:vec2f)->vec2f{return vec2f(max(a.x,b.x),min(a.y,b.y));}
fn sliceSpan(q:f32,d:f32,h:f32)->vec2f{return intersectSpan(under(q-h,d),under(-h-q,-d));}
fn earliest(ab:vec2f)->f32{return select(INF,ab.x,ab.x<=ab.y);}
fn archSpan(p:vec2f,v:vec2f,r:f32,inner:bool)->vec2f{
  let miss=vec2f(INF,-INF);let vv=dot(v,v);if(vv==0.){let u=vec2f(p.x,max(p.y,0.));return select(miss,vec2f(-INF,INF),dot(u,u)<r*r);}
  if(v.x==0.&&abs(p.x)>=r){return miss;}var ab=intersectSpan(sliceSpan(p.x,v.x,r),under(p.y,v.y));
  let det=p.x*v.y-p.y*v.x;let disc=r*r*vv-det*det;
  if(disc>0.){let root=sqrt(disc);let disk=(-dot(p,v)+vec2f(-root,root))/vv;if(ab.x>ab.y){return disk;}ab=vec2f(min(ab.x,disk.x),max(ab.y,disk.y));}return ab;
}
fn ballSpan(p:vec3f,v:vec3f,r:f32,open:bool)->vec2f{
  let a=dot(v,v);let miss=vec2f(INF,-INF);
  if(a==0.){let d=length(p);return select(miss,vec2f(-INF,INF),select(d<=r,d<r,open));}
  let t=-dot(p,v)/a;let rad=length(fma(v,vec3f(t),p));let delta=(r-rad)*(r+rad)/a;
  if(delta<0.){return miss;}let h=sqrt(delta);return vec2f(t-h,t+h);
}
fn leaveHole(t:f32,h:vec2f)->f32{return select(t,h.y,t>h.x&&t<h.y);}
fn quadratic(a:f32,b:f32,c:f32,ab:vec2f)->f32{
  if(ab.x>ab.y){return INF;}if(fma(fma(a,ab.x,b),ab.x,c)<=0.){return ab.x;}
  if(abs(a)<1e-12){return earliest(intersectSpan(ab,under(c,b)));}let disc=b*b-4.*a*c;if(disc<0.){return INF;}
  let q=-.5*(b+select(-1.,1.,b>=0.)*sqrt(disc));let x=q/a;let y=select(c/q,x,q==0.);let l=min(x,y);let h=max(x,y);
  return select(select(INF,h,h>=ab.x&&h<=ab.y),l,l>=ab.x&&l<=ab.y);
}
// A bevel clips only pairs of real faces. Each of the three axis pairs is
// static: no run-time component indexing or nested induction in hit shaders.
fn clipBevelPair(span:vec2f,q:vec2f,v:vec2f,h:vec2f,lo:vec2<bool>,hi:vec2<bool>)->vec2f{
  var ab=span;
  if(lo.x&&lo.y){ab=intersectSpan(ab,under(-q.x-q.y-h.x-h.y+BEVEL,-v.x-v.y));}
  if(hi.x&&lo.y){ab=intersectSpan(ab,under( q.x-q.y-h.x-h.y+BEVEL, v.x-v.y));}
  if(lo.x&&hi.y){ab=intersectSpan(ab,under(-q.x+q.y-h.x-h.y+BEVEL,-v.x+v.y));}
  if(hi.x&&hi.y){ab=intersectSpan(ab,under( q.x+q.y-h.x-h.y+BEVEL, v.x+v.y));}
  return ab;
}
fn section(s:Shape,q:vec3f,v:vec3f,span:vec2f)->f32{
  let k=u32(s.c.w);let h=s.h.xyz;let arg=s.h.w;let p=q+s.c.xyz;
  if(k==0u||k==9u){if(slabFlat(s,fma(v,vec3f(span.x),q))){return span.x;}var ab=span;
    let lo=s.c.xyz-h>vec3f(.000001);let hi=s.c.xyz+h<vec3f(3.999999);
    ab=clipBevelPair(ab,q.xy,v.xy,h.xy,lo.xy,hi.xy);
    ab=clipBevelPair(ab,q.xz,v.xz,h.xz,lo.xz,hi.xz);
    ab=clipBevelPair(ab,q.yz,v.yz,h.yz,lo.yz,hi.yz);return earliest(ab);
  }
  if(k==19u||k==20u){let a=select(q.xz,q.zx,k==20u);let dv=select(v.xz,v.zx,k==20u);let half=select(h.z,h.x,k==20u);let R=abs(arg);let sg=sign(arg);
    let atEntry=fma(dv,vec2f(span.x),a);let y=max(0.,fma(v.y,span.x,q.y-h.y+.16+R));
    if(select(sg*atEntry.y,abs(atEntry.y),half>.25)<=half-.18||dot(vec2f(atEntry.x,y),vec2f(atEntry.x,y))>=R*R){return span.x;}
    let arch=archSpan(vec2f(a.x,q.y-h.y+.16+R),vec2f(dv.x,v.y),R,true);
    var t=leaveHole(span.x,intersectSpan(arch,under(half-.18-sg*a.y,-sg*dv.y)));
    if(half>.25){t=leaveHole(t,intersectSpan(arch,under(half-.18+sg*a.y,sg*dv.y)));}return select(INF,t,t<=span.y);}
  if(k==8u){let t=leaveHole(span.x,ballSpan(vec3f(q.x,0,q.z),vec3f(v.x,0,v.z),arg,true));return select(INF,t,t<=span.y);}
  if(k==15u||k==16u){let u=q+vec3f(0,h.y,0);let outer=intersectSpan(span,ballSpan(u,v,arg,false));if(outer.x>outer.y){return INF;}
    let inner=ballSpan(u,v,arg-.22,true);var t=leaveHole(outer.x,inner);
    if(k==16u){t=leaveHole(leaveHole(t,ballSpan(vec3f(q.x,0,q.z),vec3f(v.x,0,v.z),.56,true)),inner);}
    return select(INF,t,t<=outer.y);
  }
  if(k==7u||k==17u){return span.x;}
  if(k==3u){let ends=u32(arg);let A=dot(v.xz,v.xz);let B=2.*dot(q.xz,v.xz);let C=dot(q.xz,q.xz)-.42*.42;
    var t=quadratic(A,B,C,span);if((ends&1u)!=0u){t=min(t,earliest(intersectSpan(span,under(q.y+h.y-.24,v.y))));}
    if((ends&2u)==0u){return t;}
    // In the small collar the difference of the two squared radial quadrics is
    // linear in y. Polynomial smooth-min therefore remains a closed quadratic.
    let u=.55*(q.y-h.y+.19);let du=.55*v.y;let x=u+.035;let f=.42/(2.*.035);
    let blend=intersectSpan(span,sliceSpan(u,du,.035));t=min(t,quadratic(A-f*du*du,B-2.*f*x*du,C-f*x*x,blend));
    return min(t,quadratic(A,B-.84*du,C-.84*u,intersectSpan(span,under(.035-u,-du))));
  }
  if(k==11u){
    // Local 2-D regular-grid DDA: the first pocket exit hits a rib or its
    // ceiling. A nonzero .22 m separating rib rules out any second empty cell.
    let pocket=floor(fma(v.xz,vec2f(span.x),p.xz))+.5;let u=p.xz-pocket;
    let hole=intersectSpan(intersectSpan(sliceSpan(u.x,v.x,.39),sliceSpan(u.y,v.z,.39)),under(q.y+h.y-.30,v.y));
    let t=leaveHole(span.x,hole);return select(INF,t,t<=span.y);
  }
  if(k==4u||k==18u){let slope=p.y-(arg+.5*(4.-p.z));let d=v.y+.5*v.z;let ab=intersectSpan(span,under(-slope-.36,-d));
    if(k==18u){return earliest(intersectSpan(ab,under(slope-.96,d)));}if(ab.y<ab.x){return INF;}
    let run=4./12.;let rise=2./12.;let steps=clamp(floor((4.-fma(vec2f(v.z),ab,vec2f(p.z)))/run),vec2f(0.),vec2f(11.));var t=INF;
    for(var j=min(steps.x,steps.y);j<=max(steps.x,steps.y);j+=1.){
      let z=intersectSpan(under(4.-(j+1.)*run-p.z,-v.z),under(p.z-4.+j*run,v.z));
      t=min(t,earliest(intersectSpan(intersectSpan(ab,z),under(p.y-arg-(j+1.)*rise,v.y))));}return t;
  }
  let zx=k==2u||k==6u||k==13u;let axes=select(q.xz,q.zx,zx);let dirs=select(v.xz,v.zx,zx);
  let sy=q.y-h.y+select(.16,.32,k==12u||k==13u)+arg;let uv=vec2f(axes.x,sy);let rd=vec2f(dirs.x,v.y);
  // A throat is convex. If both endpoints lie in the same smallest bore,
  // the entire clipped ray is air, regardless of stepped rings or a second cut.
  let p0=fma(rd,vec2f(span.x),uv);let p1=fma(rd,vec2f(span.y),uv);
  let e0=dot(vec2f(p0.x,max(0.,p0.y)),vec2f(p0.x,max(0.,p0.y)));let e1=dot(vec2f(p1.x,max(0.,p1.y)),vec2f(p1.x,max(0.,p1.y)));
  let r2=arg*arg;if(max(e0,e1)<r2){return INF;}
  if(k==12u||k==13u){var best=INF;let half=select(h.z,h.x,zx);
    if(e0>=(arg+.2)*(arg+.2)){return span.x;}
    for(var j=0u;j<3u;j++){let f=f32(j);let hole=archSpan(uv,rd,arg+.10*f,true);
      for(var signum=-1.;signum<=1.;signum+=2.){let depth=axes.y*signum;let dv=dirs.y*signum;
        let cut=intersectSpan(intersectSpan(span,under(half*f/3.-depth,-dv)),under(depth-half*(f+1.)/3.,dv));
        let t=leaveHole(cut.x,hole);if(t<=cut.y){best=min(best,t);}}}return best;
  }
  if(k!=10u&&k!=14u&&e0>=r2){return span.x;}
  let hx=archSpan(uv,rd,arg,true);var t=leaveHole(span.x,hx);
  if(k==10u||k==14u){let hz=archSpan(vec2f(q.z,sy),vec2f(v.z,v.y),arg,true);t=leaveHole(leaveHole(t,hz),hx);
    if(k==14u){let shaft=intersectSpan(sliceSpan(q.x,v.x,.98),sliceSpan(q.z,v.z,.98));t=leaveHole(leaveHole(leaveHole(t,shaft),hx),hz);}}
  return select(INF,t,t<=span.y);
}
fn candidates(end:u32,lo:vec3f,hi:vec3f)->u32{
  let a=vec3u(clamp(lo,vec3f(0.),vec3f(3.)));let b=vec3u(clamp(hi,vec3f(0.),vec3f(3.)));
  let ix3=b*(b+1u)/2u+a;return table[end+ix3.x]&table[end+10u+ix3.y]&table[end+20u+ix3.z];
}
fn certifiedBlock(mask:u32,lo:vec3f,hi:vec3f)->bool{
  let low=(lo<=vec3f(.02))&(hi>=vec3f(.02));let high=(lo<=vec3f(3.98))&(hi>=vec3f(3.98));
  let crossed=select(vec3u(0),vec3u(1,4,16),low)|select(vec3u(0),vec3u(2,8,32),high);
  return (mask&(64u|crossed.x|crossed.y|crossed.z))!=0u;
}
// Skip the largest provably empty node. Ties advance all crossed axes (also
// at signed chunk corners); never epsilon-advance across a thin boundary.
fn gridTrace(ro:vec3f,rd:vec3f,far:f32,solid:bool,stopMissing:bool,anyHit:bool)->Hit{
  let track=TRACK_TRACE&&!solid&&!stopMissing;if(track){traceFlags=0u;traceSteps=0u;traceEntry=0.;}
  let moving=rd!=vec3f(0.);let inv=1./select(vec3f(1.),rd,moving);var t=0.;let lattice=worldToLattice(ro);
  var g=vec3i(select(floor(lattice),ceil(lattice)-1.,rd<vec3f(0.)));var entered=vec3<bool>(false);
  var cacheCC=vec3i(0x7fffffffi);var occupiedOctants=-1;var ringBase=vec3u(0);
  for(var i=0u;i<256u&&t<=far;i++){
    let cc=g>>vec3u(3);if(any(cc!=cacheCC)){
      // The physical page has already been wrapped and tag-checked. Reuse its
      // address for all child tiles; do not evaluate another signed ring wrap.
      ringBase=(vec3u(cc+cam.ring.xyz+589824)%9u).xzy;let tag=textureLoad(chunks,ringBase,0);
      occupiedOctants=select(-1,tag.w&255,chunkValid(tag,cc));cacheCC=cc;}
    let resident=occupiedOctants>=0;if(!resident&&stopMissing){return Hit(-max(.001,t),0u,0u,vec3f(0),g);}
    var width=8;var node=cc;var word=0u;
    if(occupiedOctants>0){width=4;node=g>>vec3u(2);let o=vec3u(node)&vec3u(1);
      if((u32(occupiedOctants)&(1u<<(o.x+2u*o.z+4u*o.y)))!=0u){width=1;node=g;word=textureLoad(tiles,ringBase*8u+(vec3u(g).xzy&vec3u(7u)),0).x;}}
    let base=node*width;let origin=cellOrigin(base);let span=f32(4*width);
    let local=select(clamp(fma(rd,vec3f(t),ro-origin),vec3f(0.),vec3f(span)),select(vec3f(span),vec3f(0.),rd>vec3f(0.)),entered);
    let edge=origin+select(vec3f(0.),vec3f(span),rd>vec3f(0.));let edges=select(vec3f(INF),(edge-ro)*inv,moving);let exitT=min(edges.x,min(edges.y,edges.z));let stop=min(far,exitT)-t;
    if(track){traceSteps++;if(stop>0.){traceFlags|=select(1u,0u,resident)|select(0u,2u,word>=2u);}}
    if(tileId(word)>0u){let id=tileId(word)*4u;let start=table[id];let end=start+table[id+1u];let u=turn(local,word);let v=spin(rd,word);
      let metadata=table[id+2u];let tail=fma(v,vec3f(stop),u);let low=min(u,tail);let high=max(u,tail);
      if(anyHit&&(metadata&0x80000000u)!=0u&&certifiedBlock(metadata,low,high)){return Hit(0.,0u,word,vec3f(0),vec3i(0));}
      var bits=select((1u<<(end-start))-1u,0xffffffffu,end-start==32u);
      if((metadata&0x80000000u)!=0u&&end-start>=6u){bits=candidates(end,low,high);}
      let activeAxis=v!=vec3f(0.);let iv=spin(inv,word);var best=stop;var found=0u;
      while(bits!=0u){let m=start+firstTrailingBit(bits);bits&=bits-1u;let op=table[m];let s=shapes[op];if(solid&&s.c.w==7.){continue;}
        let q=u-s.c.xyz;let h=s.h.xyz;if(any((abs(q)>h)&!activeAxis)){continue;}
        let a=(-h-q)*iv;let b=(h-q)*iv;let lo=select(vec3f(-INF),min(a,b),activeAxis);let hi=select(vec3f(INF),max(a,b),activeAxis);
        let ab=vec2f(max(0.,max(lo.x,max(lo.y,lo.z))),min(best,min(hi.x,min(hi.y,hi.z))));if(ab.y<ab.x){continue;}
        let d=section(s,q,v,ab);if(anyHit&&d<=ab.y){return Hit(0.,0u,word,vec3f(0),vec3i(0));}if(d<best||(found==0u&&d==best)){best=d;found=op+1u;if(d==0.){break;}}}
      if(found!=0u){if(track){traceEntry=best;}return Hit(t+best,found-1u,word,fma(v,vec3f(best),u-shapes[found-1u].c.xyz),g);}}
    if(exitT>=far){break;}t=exitT;var inside=g;
    // In a unit cell clamp(lo, base, base) is exactly g on every axis. Only
    // coarse empty nodes need a float reconstruction to recover their exit cell.
    if(width>1){let at=worldToLattice(fma(rd,vec3f(t),ro));inside=clamp(vec3i(select(floor(at),ceil(at)-1.,rd<vec3f(0.))),base,base+width-1);}
    entered=edges==vec3f(exitT);g=select(inside,select(base-1,base+width,rd>vec3f(0.)),entered);
  }return Hit(far,0u,0u,vec3f(0),vec3i(0));
}
fn trace(ro:vec3f,rd:vec3f,far:f32,solid:bool)->Hit{return gridTrace(ro,rd,far,solid,false,false);}
fn traceTransport(ro:vec3f,rd:vec3f,far:f32,solid:bool)->Hit{return gridTrace(ro,rd,far,solid,true,false);}
fn shadowTrace(ro:vec3f,rd:vec3f,far:f32)->f32{let h=gridTrace(ro,rd,far,true,true,true);return select(min(0.,h.t),1.,h.word!=0u);}
fn occupied(w:u32,u:vec3f,water:bool)->bool{
  if(tileId(w)==0u){return false;}let id=tileId(w)*4u;let start=table[id];let end=start+table[id+1u];
  for(var i=start;i<end;i++){let s=shapes[table[i]];let q=u-s.c.xyz;if((s.c.w==7.)!=water||any(abs(q)>s.h.xyz+.00016)){continue;}
    if(density(s,q,vec3<bool>(false))<=.00016){return true;}}return false;
}
fn clipAxes(s:Shape,q:vec3f,edge:vec3<bool>)->vec3<bool>{return abs(abs(q)-s.h.xyz)<vec3f(.0008);}
fn clipJoin(h:Hit,p:vec3f,u:vec3f,reverse:u32,water:bool,i:u32,edge:bool)->u32{
  var side=vec3f(0.);if(!edge){side[i]=select(-1.,1.,h.q[i]>0.);return select(1u,2u,occupied(h.word,p+.0012*side,water));}
  side[i]=select(-1.,1.,p[i]>2.);let step=spin(side,reverse);let g=h.cell+vec3i(step);let cc=g>>vec3u(3);
  if(!chunkValid(chunkTex(cc),cc)){return 5u;}let w=tileAt(g);let next=clamp(u-3.9988*step,vec3f(0.),vec3f(4.));return select(4u,3u,occupied(w,turn(next,w),water));
}
// Secondary transport needs only a stable surface orientation, never six SDF
// evaluations or a neighbour-cell weld. Use the same primitive gradients as
// normal(); at ambiguous clipping edges choose the incident-facing cap.
fn nicheNormal(s:Shape,q:vec3f)->vec3f{
  let zx=s.c.w==20.;let a=select(q.xz,q.zx,zx);let half=select(s.h.z,s.h.x,zx);let R=abs(s.h.w);
  let sg=select(sign(s.h.w),sign(a.y),half>.25);let rise=max(0.,q.y-s.h.y+.16+R);
  if(sg*a.y-half+.18<=R-length(vec2f(a.x,rise))){return select(vec3f(0,0,sg),vec3f(sg,0,0),zx);}
  return normalize(-select(vec3f(a.x,rise,0),vec3f(0,rise,a.x),zx));
}
fn sphericalNormal(s:Shape,q:vec3f)->vec3f{
  let u=q+vec3f(0,s.h.y,0);let r=length(u);let shell=max(r-s.h.w,s.h.w-.22-r);
  if(s.c.w==8.||(s.c.w==16.&&.56-length(q.xz)>=shell)){return normalize(vec3f(-q.x,0,-q.z));}
  return normalize(u)*select(-1.,1.,r>=s.h.w-.11);
}
fn fastNormal(h:Hit,rd:vec3f)->vec3f{
  let s=shapes[h.op];let k=u32(s.c.w);let q=h.q;let p=q+s.c.xyz;let half=s.h.xyz;
  if(k==17u){return vec3f(0,1,0);}let reverse=inverseWord(h.word);let v=spin(rd,h.word);
  let gap=abs(abs(q)-half);let b=abs(q)-half;let cap=select(vec3f(INF),gap,(gap<vec3f(.0008))&(sign(q)*v<vec3f(0.)));
  var a=select(select(2u,1u,cap.y<=cap.z),0u,cap.x<=min(cap.y,cap.z));var g=vec3f(0.);
  if(cap[a]<INF){g[a]=sign(q[a]);return spin(g,reverse);}
  if(k==19u||k==20u){return spin(nicheNormal(s,q),reverse);}if(k==8u||k==15u||k==16u){return spin(sphericalNormal(s,q),reverse);}
  if(k==0u||k==9u){let f=select(vec3f(-INF),b,realFaces(s,q));
    let pair=vec3f(f.y+f.z,f.x+f.z,f.x+f.y);let omit=select(select(2u,1u,pair.y>=pair.z),0u,pair.x>=max(pair.y,pair.z));
    g=sign(q);g[omit]=0.;}
  else if(k==3u){let u=.55*(q.y-half.y+.19);let df=clamp(.5+u/.07,0.,1.);
    g=vec3f(q.x,select(0.,-.231*df,(u32(s.h.w)&2u)!=0u),q.z);
    if((u32(s.h.w)&1u)!=0u&&abs(q.y+half.y-.24)<.0008&&length(q.xz)>.42){g=vec3f(0,1,0);}}
  else if(k==4u||k==18u){let slope=p.y-s.h.w-.5*(4.-p.z);
    if(slope<-.35){g=vec3f(0,-1,-.5);}else if(k==18u){g=vec3f(0,1,.5);}else{
      let z=(4.-p.z)*3.;let top=(p.y-s.h.w)*6.;g=select(vec3f(0,1,0),vec3f(0,0,1),abs(z-round(z))<abs(top-round(top)));}}
  else if(k==11u){let uv=fract(p.xz)-.5;let delta=abs(uv)-.39;
    g=select(select(vec3f(-sign(uv.x),0,0),vec3f(0,0,-sign(uv.y)),delta.y>delta.x),vec3f(0,-1,0),q.y+half.y-.30>=max(delta.x,delta.y));}
  else{let zx=k==2u||k==6u||k==13u||((k==10u||k==14u)&&abs(q.z)<abs(q.x));let sy=max(0.,q.y-half.y+select(.16,.32,k==12u||k==13u)+s.h.w);
    g=-select(vec3f(q.x,sy,0),vec3f(0,sy,q.z),zx);
    if(k==12u||k==13u){let depth=select(q.z,q.x,zx);let u=abs(depth)*3./select(half.z,half.x,zx);let ring=round(u);
      if(ring>0.&&ring<3.&&abs(u-ring)<.001&&length(g)<s.h.w+.1*ring-.0005){g=select(vec3f(0,0,sign(depth)),vec3f(sign(depth),0,0),zx);}}
    if(k==14u&&.98-max(abs(q.x),abs(q.z))>=s.h.w-length(g)){g=select(vec3f(-sign(q.x),0,0),vec3f(0,0,-sign(q.z)),abs(q.z)>abs(q.x));}}
  if(dot(g,g)<1e-12){return -rd;}return spin(normalize(g),reverse);
}
fn normal(h:Hit,rd:vec3f)->vec3f{
  let s=shapes[h.op];let q=h.q;let e=vec2f(.0002,0);let reverse=inverseWord(h.word);let p=q+s.c.xyz;
  if(s.c.w==17.){return vec3f(0,1,0);}let edge=min(p,4.-p)<vec3f(.0008);let clip=clipAxes(s,q,edge);
  if((s.c.w==7.||((s.c.w==0.||s.c.w==9.)&&slabFlat(s,q)))&&h.t>.0012){
    let axis=select(vec3f(0.),sign(q),clip);let n=spin(axis,reverse);if(dot(axis,axis)==1.&&dot(n,rd)<-.0001){return n;}}
  let k=u32(s.c.w);
  if(!any(clip)){
    if(k==19u||k==20u){return spin(nicheNormal(s,q),reverse);}if(k==8u||k==15u||k==16u){return spin(sphericalNormal(s,q),reverse);}
    if(k==3u&&q.y>s.h.y*(-1.)+.24&&q.y<s.h.y-.26){return spin(normalize(vec3f(q.x,0,q.z)),reverse);}
    if(k==1u||k==2u||k==5u||k==6u||k==10u||k==14u){let zx=k==2u||k==6u||((k==10u||k==14u)&&abs(q.z)<abs(q.x));let sy=max(0.,q.y-s.h.y+.16+s.h.w);
      if(k==14u&&.98-max(abs(q.x),abs(q.z))>=s.h.w-length(vec2f(min(abs(q.x),abs(q.z)),sy))){return spin(select(vec3f(-sign(q.x),0,0),vec3f(0,0,-sign(q.z)),abs(q.z)>abs(q.x)),reverse);}
      return spin(normalize(-select(vec3f(q.x,sy,0),vec3f(0,sy,q.z),zx)),reverse);}
    if(k==11u){let uv=fract(p.xz)-.5;let delta=abs(uv)-.39;let top=q.y+s.h.y-.30;
      if(top>=max(delta.x,delta.y)){return vec3f(0,-1,0);}return spin(select(vec3f(-sign(uv.x),0,0),vec3f(0,0,-sign(uv.y)),delta.y>delta.x),reverse);}
  }
  var weld=vec3<bool>(false);if(any(clip)){let u=turn(p,reverse);for(var i=0u;i<3u;i++){if(clip[i]){let join=clipJoin(h,p,u,reverse,s.c.w==7.,i,edge[i]);weld[i]=join==2u||join==3u;}}}
  let g=vec3f(density(s,q+e.xyy,weld)-density(s,q-e.xyy,weld),density(s,q+e.yxy,weld)-density(s,q-e.yxy,weld),density(s,q+e.yyx,weld)-density(s,q-e.yyx,weld));
  let n=spin(g,reverse);return select(-rd,normalize(n),dot(n,n)>1e-14);
}
