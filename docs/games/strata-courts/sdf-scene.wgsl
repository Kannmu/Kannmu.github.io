struct Shape { c: vec4f, h: vec4f }
struct Frame { eye:vec4f, right:vec4f, up:vec4f, front:vec4f, ring:vec4i, size:vec4u, oldEye:vec4f, oldRight:vec4f, oldUp:vec4f, oldFront:vec4f, ripple:array<vec4f,4>, options:vec4f }
@group(0) @binding(0) var<uniform> cam:Frame;
@group(0) @binding(1) var<storage,read> table:array<u32>;
@group(0) @binding(2) var<storage,read> shapes:array<Shape>;
@group(0) @binding(3) var<storage,read_write> accel:array<u32>;
@group(0) @binding(4) var tiles:texture_3d<u32>;
@group(0) @binding(5) var chunks:texture_3d<i32>;
const INF=10000.;const ATLAS=1088u;
fn sdBox(q:vec3f)->f32{return length(max(q,vec3f(0)))+min(max(q.x,max(q.y,q.z)),0.);}
fn primitive(s:Shape,p:vec3f)->f32{
 let q=p-s.c.xyz;let k=u32(s.c.w);let h=s.h.xyz;let v=s.h.w;
 let b=select(.008,0.,k==9u||k==7u);let outer=sdBox(abs(q)-h+b)-b;
 switch k{
 case 1u,2u:{return max(outer,v-length(vec2f(select(q.x,q.z,k==2u),max(p.y-2.02,0.))));}
 case 3u:{let t=min(p.y,2.*h.y-p.y);let r=.19+.018*v+.11*clamp((.36-t)/.18,0.,1.);return max(abs(q.y)-h.y,(length(q.xz)-r)*.84);}
 case 4u:{let n=select(10.,19.,h.z<1.9);let run=2.*h.z/n;let rise=(2.*h.y-v)/(n-1.);let a=h.z-q.z;
 let j=clamp(round((a*run+(p.y-v)*rise)/(run*run+rise*rise)),0.,n-1.);var ds=INF;
 for(var m=max(0.,j-1.);m<=min(n-1.,j+1.);m+=1.){let u=a-m*run;let w=p.y-v-m*rise;
 ds=min(ds,length(vec2f(u-clamp(u,0.,run),w)));if(m>0.){ds=min(ds,length(vec2f(u,w-clamp(w,-rise,0.))));}}
 return max(outer,select(-ds,ds,p.y>v+clamp(floor(a/run),0.,n-1.)*rise));}
 case 5u:{return max(max(abs(length(q)-h.x+.065)-.065,-q.y),v-length(q.xz));}
 case 6u:{return max(outer,v-length(q.xz));}
 case 10u:{let shell=max(length(vec2f(p.x-4.,p.y+.26)),length(vec2f(p.z-4.,p.y+.26)));return max(outer,abs(shell-3.87)-.13);}
 default:{return outer;}}
}
fn exact(id:u32,p:vec3f,bits:u32,solid:bool)->vec2f{
 let off=table[id*4u];var mask=bits;var res=vec2f(INF,0);
 while(mask!=0u){let b=firstTrailingBit(mask);mask&=mask-1u;let s=shapes[table[off+b]];if(solid&&s.c.w==7.){continue;}
 let d=primitive(s,p);if(d<res.x){res=vec2f(d,select(select(1.,2.,s.c.w==7.),3.,s.c.w==8.));}}
 return res;
}
fn allBits(id:u32)->u32{return (1u<<table[id*4u+1u])-1u;}
fn ix(p:vec3u,n:u32)->u32{return p.x+n*(p.y+n*p.z);}
// One invocation owns four R8 voxels, so packing needs no atomics. Lower bounds
// are rounded down; the run-time lookup also subtracts the centre-to-query offset.
@compute @workgroup_size(64) fn bake(@builtin(global_invocation_id) g:vec3u){
 let id=g.y;let a=g.x;let bits=allBits(id);var packed=0u;
 for(var i=0u;i<4u;i++){let j=a*4u+i;let p=(vec3f(vec3u(j&15u,(j>>4u)&15u,j>>8u))+.5)*.25;
 packed|=u32(clamp(floor(exact(id,p,bits,false).x*64.),0.,255.))<<(i*8u);}
 accel[id*ATLAS+a]=packed;
 if(a<64u){let p=vec3f(vec3u(a&3u,(a>>2u)&3u,a>>4u))+.5;var m=0u;
 for(var j=0u;j<table[id*4u+1u];j++){let s=shapes[table[table[id*4u]+j]];if(primitive(s,p)<=.866026+.35){m|=1u<<j;}}
 accel[id*ATLAS+1024u+a]=m;}
}
fn turn(p:vec3f,word:u32)->vec3f{switch (word>>8u)&3u {case 1u:{return vec3f(p.z,p.y,4.-p.x);}case 2u:{return vec3f(4.-p.x,p.y,4.-p.z);}case 3u:{return vec3f(4.-p.z,p.y,p.x);}default:{return p;}}}
fn rough(id:u32,p:vec3f)->f32{let v=vec3u(clamp(floor(p*4.),vec3f(0),vec3f(15)));let i=ix(v,16u);let t=accel[id*ATLAS+(i>>2u)];return f32((t>>((i&3u)*8u))&255u)/64.-length(p-(vec3f(v)+.5)*.25);}
fn maskAt(id:u32,p:vec3f)->u32{return accel[id*ATLAS+1024u+ix(vec3u(clamp(floor(p),vec3f(0),vec3f(3))),4u)];}
fn modulo(v:vec3i,n:i32)->vec3i{return ((v%n)+n)%n;}
fn chunkTex(cc:vec3i)->vec4i{return textureLoad(chunks,modulo(cc+cam.ring.xyz,9).xzy,0);}
fn chunkValid(c:vec4i,cc:vec3i)->bool{return all(c.xyz==modulo(cc+cam.ring.xyz,65536))&&c.w>0;}
fn tileAt(g:vec3i)->u32{return textureLoad(tiles,modulo(g+cam.ring.xyz*8,72).xzy,0).x;}
fn wordAt(g:vec3i)->u32{let cc=vec3i(floor(vec3f(g)/8.));if(!chunkValid(chunkTex(cc),cc)){return 0u;}return tileAt(g);}
struct Node {word:u32,span:f32,local:vec3f}
fn node(p:vec3f)->Node{let cc=vec3i(floor(p/32.));let c=chunkTex(cc);let v=p-vec3f(cc)*32.;if(!chunkValid(c,cc)){return Node(0u,32.,v);}
 let o=vec3u(floor(v/16.));if((u32(c.w)&(1u<<(o.x+2u*o.z+4u*o.y)))==0u){return Node(0u,16.,v-vec3f(o)*16.);}
 let g=vec3i(floor(p*.25));return Node(tileAt(g),4.,p-vec3f(g)*4.);}
fn field(n:Node,solid:bool)->vec2f{if(n.word<2u){return vec2f(INF,0.);}let id=(n.word&255u)-1u;let p=turn(n.local,n.word);
 let d=rough(id,p);if(d>.3){return vec2f(d,0.);}return min(vec2f(.345,4.),exact(id,p,maskAt(id,p),solid));}
fn exitFace(p:vec3f,rd:vec3f,span:f32)->f32{let t=select(p,vec3f(span)-p,rd>vec3f(0))/max(abs(rd),vec3f(.0000001));let a=select(vec3f(INF),t,abs(rd)>vec3f(.0000001));return min(a.x,min(a.y,a.z));}
fn ray(uv:vec2f)->vec3f{return normalize(cam.front.xyz+cam.right.xyz*((uv.x*2.-1.)*cam.right.w)+cam.up.xyz*((1.-2.*uv.y)*cam.up.w));}
// Directional lower bound: an analytic primitive cannot be hit before the ray
// enters its enclosing interval. This avoids grazing iteration tails on decks.
fn detailedRay(n:Node,rd:vec3f,solid:bool)->vec2f{
 let id=(n.word&255u)-1u;let p=turn(n.local,n.word);let v=turn(n.local+rd,n.word)-p;
 let inv=select(vec3f(1.)/max(abs(v),vec3f(1e-8)), -vec3f(1.)/max(abs(v),vec3f(1e-8)),v<vec3f(0));
 let cell=clamp(floor(p),vec3f(0),vec3f(3));var best=vec2f(exitFace(p-cell,v,1.)+.00015,0.);
 var mask=maskAt(id,p);while(mask!=0u){let b=firstTrailingBit(mask);mask&=mask-1u;let s=shapes[table[table[id*4u]+b]];if(solid&&s.c.w==7.){continue;}
 let lo=(s.c.xyz-s.h.xyz-p)*inv;let hi=(s.c.xyz+s.h.xyz-p)*inv;let aa=min(lo,hi);let bb=max(lo,hi);let a=max(aa.x,max(aa.y,aa.z));if(min(bb.x,min(bb.y,bb.z))<max(0.,a)||a>best.x){continue;}
 let d=max(a,primitive(s,p));if(d<=best.x){best=vec2f(d,select(select(1.,2.,s.c.w==7.),3.,s.c.w==8.));}}
 return best;}
struct Hit {t:f32,mat:u32,word:u32,local:vec3f}
fn march(ro:vec3f,rd:vec3f,start:f32,far:f32,limit:u32,solid:bool,eps:f32)->Hit{
 var t=start;for(var i=0u;i<limit&&t<far;i++){let p=ro+rd*t;let n=node(p);var f=vec2f(INF,0);if(n.word>=2u){let id=(n.word&255u)-1u;f.x=rough(id,turn(n.local,n.word));if(f.x<.3){f=detailedRay(n,rd,solid);}}
 let tolerance=select(eps,max(eps,.018),t>48.&&t*2.*cam.up.w/f32(cam.size.y)>.06);if(f.y>0.&&f.x<=tolerance){return Hit(t,u32(f.y),n.word,n.local);}
 t+=min(f.x,max(.0002,exitFace(n.local,rd,n.span)+.0001));}return Hit(far,0u,0u,vec3f(0));}
fn surfaceNormal(h:Hit,e:f32)->vec3f{let id=(h.word&255u)-1u;let p=turn(h.local,h.word);let mask=maskAt(id,p);
 let a=vec3f(1,-1,-1);let b=vec3f(-1,-1,1);let c=vec3f(-1,1,-1);let d=vec3f(1);var n=vec3f(0);
 for(var j=0u;j<4u;j++){let v=array<vec3f,4>(a,b,c,d)[j];n+=v*exact(id,turn(h.local+v*e,h.word),mask,false).x;}
 return normalize(n+vec3f(0,.00000001,0));}
fn octEncode(n:vec3f)->vec2f{let p=n.xy/(abs(n.x)+abs(n.y)+abs(n.z));return select((1.-abs(p.yx))*select(vec2f(-1),vec2f(1),p>=vec2f(0)),p,n.z>=0.);}
fn octDecode(p:vec2f)->vec3f{var n=vec3f(p,1.-abs(p.x)-abs(p.y));let t=max(-n.z,0.);n=vec3f(n.xy+select(vec2f(t),vec2f(-t),n.xy>=vec2f(0)),n.z);return normalize(n);}
