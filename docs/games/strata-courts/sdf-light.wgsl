// Directional, collision-free irradiance: three packed pairs per resident tile.
@group(0) @binding(6) var<storage,read_write> irradiance:array<u32>;
@group(0) @binding(7) var<storage,read_write> batch:array<vec4u>;
@group(0) @binding(8) var<storage,read> jobs:array<vec4i>;
const SUN=vec3f(-.417,.837,.354);
fn gridIndex(g:vec3i)->u32{let cc=vec3i(floor(vec3f(g)/8.));return 3u*(512u*ix(vec3u(modulo(cc+cam.ring.xyz,9)),9u)+ix(vec3u(modulo(g,8)),8u));}
fn ambient(g:vec3i,n:vec3f)->f32{if(wordAt(g)<2u){return 0.;}let i=gridIndex(g);var f=0.;for(var k=0u;k<3u;k++){let a=unpack2x16float(irradiance[i+k]);f+=n[k]*n[k]*select(a.x,a.y,n[k]>0.);}return f;}
fn shadow(ro:vec3f,rd:vec3f,far:f32,soft:f32)->f32{var t=.013;var vis=1.;for(var j=0u;j<56u&&t<far;j++){
 let n=node(ro+rd*t);var d=INF;if(n.word>=2u){let id=(n.word&255u)-1u;let p=turn(n.local,n.word);d=rough(id,p);
 if(t<1.5||d<.3){d=min(.345,exact(id,p,maskAt(id,p),true).x);if(t<1.5&&d>=.34){d=max(d,rough(id,p));}}
 if(d<.002){return 0.;}let along=select(t,min(t,max(.02,far-t)),soft<10.);vis=min(vis,soft*d/along);if(d<.3){d=max(d,detailedRay(n,rd,true).x);}}
 t+=min(d,max(.0002,exitFace(n.local,rd,n.span)+.0001));}return select(0.,clamp(vis,0.,1.),t>=far);}
fn lampAt(p:vec3f)->vec3f{let g=vec3i(floor(p*.25));var best=vec3f(0,-100,0);var dist=80.;
 for(var z=-1;z<=1;z++){for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){let cell=g+vec3i(x,y,z);let w=wordAt(cell);if(w<2u){continue;}if(table[((w&255u)-1u)*4u+2u]==0u){continue;}
 let v=vec3f(cell)*4.+vec3f(2,3.713,2)-p;let dd=dot(v,v);if(v.y>0.&&dd<dist){dist=dd;best=v;}}}}return best;}
fn areaLamp(p:vec3f,n:vec3f)->f32{let v=lampAt(p);if(v.y<0.){return 0.;}let r=length(v);let l=v/r;let nl=dot(n,l);if(nl<=0.){return 0.;}
 // Irradiance from a rectangle is the projected solid angle of its spherical polygon.
 let cell=vec3i(floor((p+v)*.25));let half=select(vec2f(.65,.17),vec2f(.17,.65),(wordAt(cell)&256u)!=0u);
 let u=vec3f(half.x,0,0);let w=vec3f(0,0,half.y);var sum=vec3f(0);
 let corners=array<vec3f,4>(normalize(v-u-w),normalize(v+u-w),normalize(v+u+w),normalize(v-u+w));
 for(var i=0u;i<4u;i++){let a=corners[i];let b=corners[(i+1u)&3u];let c=cross(a,b);let len=length(c);sum+=c*(atan2(len,dot(a,b))/max(.00001,len));}
 let fade=1.-smoothstep(4.,6.,max(abs(v.x),max(abs(v.y-1.713),abs(v.z))));return abs(dot(n,sum))*.5*6.8*fade*shadow(p+n*.012,l,max(.01,r-.04),5.);}
fn occlusion(p:vec3f,n:vec3f)->f32{let radii=array<f32,5>(.08,.22,.55,1.20,2.50);var occ=0.;
 for(var i=0u;i<5u;i++){let r=radii[i];let pos=p+n*r;let a=node(pos);var d=r;
 // Include the hit tile when a sample crosses a socket boundary.
 let g=vec3i(floor((p-n*.003)*.25));let w=wordAt(g);if(w>=2u){let id=(w&255u)-1u;let q=turn(pos-vec3f(g)*4.,w);d=min(r,exact(id,q,allBits(id),true).x);}
 if(a.word>=2u&&any(vec3i(floor(pos*.25))!=g)){let id=(a.word&255u)-1u;let q=turn(a.local,a.word);d=min(d,exact(id,q,allBits(id),true).x);}
 occ+=clamp(1.-d/r,0.,1.)*(.25-.033*f32(i));}return clamp(1.-occ,.24,1.);}
fn direct(p:vec3f,n:vec3f,v:vec3f)->f32{let nl=max(dot(n,SUN),0.);var sun=0.;if(nl>0.){let nv=max(.001,dot(n,v));let lv=dot(SUN,v)-nl*nv;
 let oren=.85+.22*max(0.,lv)/max(.08,max(nl,nv));let h=normalize(v+SUN);let nh=max(0.,dot(n,h));let a=.16;let term=nh*nh*(a-1.)+1.;let fres=.035+.965*pow(1.-max(0.,dot(v,h)),5.);
 sun=(nl*oren+.012*fres*a/max(.001,term*term))*shadow(p+n*.012,SUN,48.,22.);}
 return 1.65*sun+areaLamp(p,n);}
fn sky(rd:vec3f)->f32{return .31+.36*max(rd.y,0.);}
fn bounce(ro:vec3f,rd:vec3f)->f32{let h=march(ro,rd,.012,16.,20u,true,.02);if(h.mat==0u){return .12*max(rd.y,0.);}
 if(h.mat==3u){return 1.8;}let p=ro+rd*h.t;let n=surfaceNormal(h,.006);let g=vec3i(floor((p-n*.003)*.25));let nl=max(dot(n,SUN),0.);var l=0.;if(nl>0.){l=nl*shadow(p+n*.025,SUN,24.,16.);}return .46*l+.57*ambient(g,n)+.18*areaLamp(p,n);}
@compute @workgroup_size(8) fn probe(@builtin(global_invocation_id) g:vec3u){let j=jobs[g.x];let cell=j.xyz;let w=wordAt(cell);var a=vec3f(0);var b=vec3f(0);var wa=vec3f(.001);var wb=wa;
 if(w>=2u){let p=vec3f(cell)*4.+vec3f(2,1.76,2);let angle=f32(cam.size.z%31u)*2.39996;
 for(var i=0u;i<8u;i++){let y=(f32(i)+.5)*.25-1.;let phi=angle+f32(i)*2.39996;let rd=vec3f(cos(phi)*sqrt(1.-y*y),y,sin(phi)*sqrt(1.-y*y));let l=bounce(p,rd);let u=max(rd,vec3f(0));let v=max(-rd,vec3f(0));a+=v*l;b+=u*l;wa+=v;wb+=u;}}
 a/=wa;b/=wb;let idx=gridIndex(cell);var packed=vec3u(0);for(var k=0u;k<3u;k++){let old=unpack2x16float(irradiance[idx+k]);let f=select(.3,1.,irradiance[idx+k]==0u);packed[k]=pack2x16float(mix(old,vec2f(a[k],b[k]),f));}batch[g.x]=vec4u(packed,idx);}
@compute @workgroup_size(8) fn commitProbe(@builtin(global_invocation_id) g:vec3u){let b=batch[g.x];for(var k=0u;k<3u;k++){irradiance[b.w+k]=b[k];}}
