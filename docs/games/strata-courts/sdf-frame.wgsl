@group(0) @binding(9) var coneOut:texture_storage_2d<r32float,write>;
@group(0) @binding(10) var coneIn:texture_2d<f32>;
@group(0) @binding(11) var hitOut:texture_storage_2d<rg32uint,write>;
@group(0) @binding(12) var hits:texture_2d<u32>;
@group(0) @binding(13) var indirectOut:texture_storage_2d<rgba16float,write>;
@group(0) @binding(14) var history:texture_2d<f32>;
@group(0) @binding(15) var inputGI:texture_2d<f32>;
@group(0) @binding(16) var sceneOut:texture_storage_2d<r32float,write>;
@group(0) @binding(17) var scene:texture_2d<f32>;
@group(0) @binding(18) var screen:texture_storage_2d<rgba8unorm,write>;
@group(0) @binding(19) var<storage,read_write> exposure:array<f32>;
fn dims()->vec2u{return cam.size.xy;}
fn direction(p:vec2u)->vec3f{return ray((vec2f(p)+.5)/vec2f(dims()));}
@compute @workgroup_size(8,8) fn pretrace(@builtin(global_invocation_id) g:vec3u){if(any(g.xy>=(dims()+3u)/4u)){return;}
 let uv=(vec2f(g.xy*4u)+2.)/vec2f(dims());let rd=ray(uv);let slope=4.25*cam.up.w/f32(dims().y);var t=0.;
 for(var j=0u;j<32u;j++){let n=node(cam.eye.xyz+rd*t);var d=INF;if(n.word>=2u){let id=(n.word&255u)-1u;d=rough(id,turn(n.local,n.word));}
 // The entire cone segment must remain inside this acceleration node. It may
 // touch a neighbouring occupied cell even when the centre ray never enters it.
 let r=t*slope;let edges=min(n.local,vec3f(n.span)-n.local);if(min(min(edges.x,edges.y),edges.z)<r||d<=r+.015){break;}
 let pos=n.local;let drift=abs(rd)+slope;let ahead=select(pos,vec3f(n.span)-pos,rd>=vec3f(0));let e=(ahead-r)/drift;
 let step=min((d-r)/(1.+slope),min(e.x,min(e.y,e.z)));if(step<.001){break;}t=min(t+step,cam.eye.w);if(t>=cam.eye.w){break;}}
 textureStore(coneOut,g.xy,vec4f(t));}
@compute @workgroup_size(8,8) fn primary(@builtin(global_invocation_id) g:vec3u){let p=g.xy;if(any(p>=dims())){return;}let c=vec2i(p/4u);let last=vec2i(textureDimensions(coneIn))-1;var t=INF;
 for(var y=0;y<2;y++){for(var x=0;x<2;x++){t=min(t,textureLoad(coneIn,clamp(c+vec2i(x,y)-1,vec2i(0),last),0).x);}}
 let rd=direction(p);let h=march(cam.eye.xyz,rd,t,cam.eye.w,128u,false,.001);var packed=0u;
 if(h.mat!=0u){let e=clamp(h.t*cam.up.w/f32(dims().y)*.18,.0007,.009);let n=surfaceNormal(h,e);let o=vec2u(round((octEncode(n)*.5+.5)*4095.));packed=(h.mat<<24u)|(o.y<<12u)|o.x;}
 textureStore(hitOut,p,vec4u(bitcast<u32>(h.t),packed,0,0));}
struct Surface {t:f32,mat:u32,n:vec3f}
fn loadHit(p:vec2u)->Surface{let h=textureLoad(hits,p,0);let q=h.y;return Surface(bitcast<f32>(h.x),q>>24u,octDecode(vec2f(vec2u(q&4095u,(q>>12u)&4095u))/4095.*2.-1.));}
fn gather(tex:texture_2d<f32>,uv:vec2f,depth:f32,n:vec3f)->vec2f{let uvp=uv*vec2f(textureDimensions(tex))-.5;let base=vec2i(floor(uvp));let f=fract(uvp);var total=vec2f(0);
 for(var y=0;y<2;y++){for(var x=0;x<2;x++){let q=base+vec2i(x,y);if(any(q<vec2i(0))||any(q>=vec2i(textureDimensions(tex)))){continue;}let a=textureLoad(tex,q,0);let d=abs(a.y-depth);let norm=max(0.,dot(n,octDecode(a.zw)));let w=select(1.-f.x,f.x,x==1)*select(1.-f.y,f.y,y==1)*smoothstep(.85,.99,norm)*(1.-smoothstep(.035,.12+.008*depth,d));total+=vec2f(a.x,1)*w;}}return total;}
@compute @workgroup_size(8,8) fn indirect(@builtin(global_invocation_id) g:vec3u){let hdim=(dims()+1u)/2u;if(any(g.xy>=hdim)){return;}
 let p=min(g.xy*2u+1u,dims()-1u);let h=loadHit(p);let rd=direction(p);let pos=cam.eye.xyz+rd*h.t;let no=octEncode(h.n);var l=0.;
 if(h.mat==1u||h.mat==2u){let old=pos-cam.oldEye.xyz;let z=dot(old,cam.oldFront.xyz);let uv=vec2f(.5)+vec2f(dot(old,cam.oldRight.xyz)/cam.oldRight.w,-dot(old,cam.oldUp.xyz)/cam.oldUp.w)*(.5/max(.001,z));var hist=vec2f(0);
 if(z>0.&&cam.oldEye.w>0.&&all(uv>=vec2f(0))&&all(uv<=vec2f(1))){hist=gather(history,uv,length(old),h.n);}
 let skip=cam.options.y>0.&&((g.x+g.y+cam.size.z)&1u)==0u&&hist.y>.05;
 if(skip){l=hist.x/hist.y;}else{let idx=(g.x&15u)+16u*(g.y&15u);let blue=f32(table[cam.size.w+idx])/256.;let second=f32(table[cam.size.w+((idx*17u+103u)&255u)])/256.;let seq=f32(cam.size.z%256u);
 let phi=6.283185*fract(blue+seq*.618034);let u=fract(second+seq*.754878);let tangent=normalize(cross(h.n,select(vec3f(0,1,0),vec3f(1,0,0),abs(h.n.y)>.9)));let rd2=h.n*sqrt(1.-u)+(tangent*cos(phi)+cross(h.n,tangent)*sin(phi))*sqrt(u);
 let gcell=vec3i(floor((pos+h.n*.01)*.25));let baseline=ambient(gcell,h.n);let sample=bounce(pos+h.n*.018,rd2);l=baseline*.65+clamp(sample,0.,.04+baseline*1.7)*.35;if(hist.y>.02){l=mix(l,hist.x/hist.y,.78*min(hist.y,1.));}}}
 textureStore(indirectOut,g.xy,vec4f(l,h.t,no));}
fn filterGI(p:vec2u,step:i32){let size=vec2i(textureDimensions(inputGI));let centre=textureLoad(inputGI,p,0);let n=octDecode(centre.zw);var sum=Light(centre.x)*Light(2.);var weight=Light(2.);
 for(var i=0u;i<4u;i++){let off=array<vec2i,4>(vec2i(1,0),vec2i(-1,0),vec2i(0,1),vec2i(0,-1))[i];let a=textureLoad(inputGI,clamp(vec2i(p)+off*step,vec2i(0),size-1),0);let w=Light(smoothstep(.88,.996,dot(octDecode(a.zw),n))*(1.-smoothstep(.02,.10+.008*centre.y,abs(a.y-centre.y))));sum+=Light(a.x)*w;weight+=w;}
 textureStore(indirectOut,p,vec4f(f32(sum/weight),centre.yzw));}
@compute @workgroup_size(8,8) fn filter1(@builtin(global_invocation_id) g:vec3u){if(all(g.xy<(dims()+1u)/2u)){filterGI(g.xy,1);}}
@compute @workgroup_size(8,8) fn filter2(@builtin(global_invocation_id) g:vec3u){if(all(g.xy<(dims()+1u)/2u)){filterGI(g.xy,2);}}
fn waterNormal(pos:vec3f)->vec3f{var slope=vec2f(0);for(var i=0u;i<4u;i++){let r=cam.ripple[i];let age=cam.front.w-r.w;if(age<0.||age>=3.5||abs(pos.y-r.y)>.10){continue;}let d=pos.xz-r.xz;let len=length(d);let wave=len-age*1.1;slope+=d/max(.01,len)*(.10*cos(18.*wave)*exp(-9.*wave*wave-1.6*age)*(1.-smoothstep(2.7,3.5,age)));}return normalize(vec3f(slope.x,1,slope.y));}
fn reflected(ro:vec3f,rd:vec3f,far:f32)->f32{let h=march(ro,rd,.012,far,32u,true,.012);if(h.mat==0u){return sky(rd);}if(h.mat==3u){return 2.8;}let n=surfaceNormal(h,.006);return .04+.58*max(dot(n,SUN),0.)*shadow(ro+rd*h.t+n*.02,SUN,24.,18.);}
@compute @workgroup_size(8,8) fn illuminate(@builtin(global_invocation_id) g:vec3u){let p=g.xy;if(any(p>=dims())){return;}let rd=direction(p);let h=loadHit(p);var lum=sky(rd);
 if(h.mat==3u){lum=3.8;}else if(h.mat!=0u){let pos=cam.eye.xyz+rd*h.t;let n=h.n;let gi=gather(inputGI,(vec2f(p)+.5)/vec2f(dims()),h.t,n);let ao=occlusion(pos,n);let diff=direct(pos,n,-rd);
 lum=.014*ao+diff+ao*select(0.,gi.x/max(.001,gi.y),gi.y>.01)*.68;
 if(h.mat==2u){let wn=waterNormal(pos);let refl=reflect(rd,wn);let fres=.022+.978*pow(1.-clamp(dot(-rd,wn),0.,1.),5.);lum=mix(.13*(.16+diff)+.28*reflected(pos-wn*.014,refract(rd,wn,.7519),1.25),reflected(pos+wn*.014,refl,24.),fres);}
 if(cam.options.x>0.){lum=.12+.76*abs(dot(n,normalize(vec3f(.4,.8,-.25))));}}
 textureStore(sceneOut,p,vec4f(f32(Light(lum))));}
var<workgroup> logLight:array<f32,64>;
@compute @workgroup_size(8,8) fn meter(@builtin(local_invocation_id) g:vec3u,@builtin(local_invocation_index) i:u32){let p=min(vec2u((vec2f(g.xy)+.5)*vec2f(dims())/8.),dims()-1u);logLight[i]=log(max(.004,textureLoad(scene,p,0).x));workgroupBarrier();for(var s=32u;s>0u;s/=2u){if(i<s){logLight[i]+=logLight[i+s];}workgroupBarrier();}if(i==0u){let gain=clamp(.14/exp(logLight[0]/64.),.48,1.65);exposure[0]=select(mix(exposure[0],gain,.13),gain,exposure[0]==0.);}}
@compute @workgroup_size(8,8) fn present(@builtin(global_invocation_id) g:vec3u){if(any(g.xy>=dims())){return;}let x=max(0.,textureLoad(scene,g.xy,0).x*exposure[0]);let mapped=clamp(x*(1.9*x+.10)/(x*(1.75*x+.65)+.13),0.,1.);let srgb=select(1.055*pow(mapped,1./2.4)-.055,12.92*mapped,mapped<.0031308);textureStore(screen,g.xy,vec4f(vec3f(srgb),1));}
